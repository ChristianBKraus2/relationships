"""Portrait transform sidecar (design_transform.md §6).

Reads a single JSON job on stdin, processes each image with MediaPipe (face
landmarks) + OpenCV (crop/scale/encode), and emits one JSON result line per image
on stdout. Logs and fatal errors go to stderr; exit code is 0 even when some images
are skipped, non-zero only on a fatal start-up failure.
"""

from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import mediapipe as mp

from geometry import compute_crop, fit_to_image

# Canonical MediaPipe Face Mesh landmark indices.
LEFT_EYE_OUTER, LEFT_EYE_INNER = 33, 133
RIGHT_EYE_INNER, RIGHT_EYE_OUTER = 362, 263
FOREHEAD_TOP = 10
CHIN = 152

IMAGE_EXTS = (".jpg", ".jpeg", ".png")

# Fallback detection (design_transform.md §6.1): the full-frame pass misses faces
# that are small within a busy scene. When it finds nothing, retry on these
# sub-windows (x0,y0,x1,y1 as fractions) at a lower confidence, then map the
# landmarks back to full-image coordinates.
FALLBACK_CONFIDENCE = 0.25
FALLBACK_WINDOWS = (
    (0.00, 0.00, 1.00, 0.55),  # upper half
    (0.20, 0.05, 0.80, 0.50),  # upper-center
    (0.25, 0.15, 0.75, 0.65),  # center
    (0.00, 0.10, 0.55, 0.70),  # left
    (0.45, 0.10, 1.00, 0.70),  # right
    (0.25, 0.35, 0.75, 0.90),  # lower-center
)


def emit(file: str, status: str, reason: str | None = None) -> None:
    line = {"file": file, "status": status}
    if reason is not None:
        line["reason"] = reason
    print(json.dumps(line), flush=True)


def fail(message: str) -> None:
    print(message, file=sys.stderr, flush=True)
    sys.exit(1)


def make_landmarker(model_path: str, min_detection_confidence: float = 0.5, num_faces: int = 2):
    base_options = mp.tasks.BaseOptions(model_asset_path=model_path)
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=base_options,
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_faces=num_faces,
        min_face_detection_confidence=min_detection_confidence,
    )
    return mp.tasks.vision.FaceLandmarker.create_from_options(options)


def detect_faces(landmarker, image_bgr):
    rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    return landmarker.detect(mp_image).face_landmarks


def landmark_points(lm, ox: float, oy: float, cw: float, ch: float):
    """Eye midpoint, forehead-top y and chin y in full-image pixels, given the
    window origin (ox, oy) and size (cw, ch) the landmarks are normalized to."""

    def px(i: int) -> float:
        return ox + lm[i].x * cw

    def py(i: int) -> float:
        return oy + lm[i].y * ch

    eye_x = (px(LEFT_EYE_OUTER) + px(LEFT_EYE_INNER) + px(RIGHT_EYE_OUTER) + px(RIGHT_EYE_INNER)) / 4
    eye_y = (py(LEFT_EYE_OUTER) + py(LEFT_EYE_INNER) + py(RIGHT_EYE_OUTER) + py(RIGHT_EYE_INNER)) / 4
    return eye_x, eye_y, py(FOREHEAD_TOP), py(CHIN)


def detect_with_fallback(name: str, image_bgr, primary, fallback):
    """Return (status, points). status is 'ok' | 'no_face' | 'multiple_faces';
    points is (eye_x, eye_y, y_brow_top, y_chin) in full-image pixels when 'ok'."""
    h, w = image_bgr.shape[:2]

    faces = detect_faces(primary, image_bgr)
    if len(faces) > 1:
        return "multiple_faces", None
    if len(faces) == 1:
        return "ok", landmark_points(faces[0], 0, 0, w, h)

    # No face on the full frame — retry on focused sub-windows.
    for (rx0, ry0, rx1, ry1) in FALLBACK_WINDOWS:
        ox0, oy0, ox1, oy1 = int(rx0 * w), int(ry0 * h), int(rx1 * w), int(ry1 * h)
        sub = image_bgr[oy0:oy1, ox0:ox1]
        if sub.size == 0:
            continue
        sub_faces = detect_faces(fallback, sub)
        if sub_faces:
            ch_, cw_ = sub.shape[:2]
            print(
                f"[facecrop] {name}: detected via fallback window "
                f"({rx0:.2f},{ry0:.2f},{rx1:.2f},{ry1:.2f})",
                file=sys.stderr,
                flush=True,
            )
            return "ok", landmark_points(sub_faces[0], ox0, oy0, cw_, ch_)

    return "no_face", None


def render(image_bgr, rect, out_w: int, out_h: int, background) -> "np.ndarray":
    """Extract the (possibly out-of-bounds) rect, padding with the background, then
    resize to the exact output size. ``background`` is RGB; the canvas is BGR."""
    x0 = int(round(rect.x))
    y0 = int(round(rect.y))
    cw = max(1, int(round(rect.w)))
    ch = max(1, int(round(rect.h)))

    canvas = np.empty((ch, cw, 3), dtype=np.uint8)
    canvas[:] = (background[2], background[1], background[0])  # RGB -> BGR

    h, w = image_bgr.shape[:2]
    sx0, sy0 = max(x0, 0), max(y0, 0)
    sx1, sy1 = min(x0 + cw, w), min(y0 + ch, h)
    if sx1 > sx0 and sy1 > sy0:
        dx0, dy0 = sx0 - x0, sy0 - y0
        canvas[dy0 : dy0 + (sy1 - sy0), dx0 : dx0 + (sx1 - sx0)] = image_bgr[
            sy0:sy1, sx0:sx1
        ]

    interp = cv2.INTER_AREA if cw > out_w else cv2.INTER_CUBIC
    return cv2.resize(canvas, (out_w, out_h), interpolation=interp)


def write_output(path: str, image, out_format: str, quality: int) -> bool:
    ext = os.path.splitext(path)[1].lower()
    if ext in (".jpg", ".jpeg"):
        params = [cv2.IMWRITE_JPEG_QUALITY, quality]
    elif ext == ".png":
        params = []
    else:
        # Unknown extension: fall back to the configured output format.
        params = [cv2.IMWRITE_JPEG_QUALITY, quality] if out_format == "jpeg" else []
    return bool(cv2.imwrite(path, image, params))


def process_one(name, job, primary, fallback) -> None:
    in_path = os.path.join(job["inputDir"], name)
    out_path = os.path.join(job["outputDir"], name)
    output = job["output"]
    targets = job["targets"]

    image_bgr = cv2.imread(in_path, cv2.IMREAD_COLOR)
    if image_bgr is None:
        emit(name, "skipped", "unreadable")
        return

    status, points = detect_with_fallback(name, image_bgr, primary, fallback)
    if status != "ok":
        emit(name, "skipped", status)
        return

    eye_x, eye_y, y_brow_top, y_chin = points
    try:
        rect = compute_crop(
            eye_x=eye_x,
            eye_y=eye_y,
            y_brow_top=y_brow_top,
            y_chin=y_chin,
            out_w=output["width"],
            out_h=output["height"],
            head_frac=targets["headFrac"],
            eye_line_frac=targets["eyeLineFrac"],
            crown_alpha=targets["crownAlpha"],
        )
        h, w = image_bgr.shape[:2]
        rect = fit_to_image(rect, w, h)
        out_image = render(
            image_bgr, rect, output["width"], output["height"], output["background"]
        )
        if not write_output(out_path, out_image, output["format"], output["quality"]):
            emit(name, "skipped", "crop_failed")
            return
    except Exception as exc:  # noqa: BLE001 — any per-image failure is a skip
        print(f"[facecrop] {name}: {exc}", file=sys.stderr, flush=True)
        emit(name, "skipped", "crop_failed")
        return

    emit(name, "ok")


def list_inputs(input_dir: str, files) -> list[str]:
    if files is not None:
        return list(files)
    return [
        n for n in sorted(os.listdir(input_dir)) if n.lower().endswith(IMAGE_EXTS)
    ]


def main() -> None:
    try:
        job = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        fail(f"invalid job JSON: {exc}")

    model_path = job.get("modelPath")
    if not model_path or not os.path.exists(model_path):
        fail(f"model not found: {model_path}")

    os.makedirs(job["outputDir"], exist_ok=True)

    try:
        primary = make_landmarker(model_path)
        fallback = make_landmarker(
            model_path, min_detection_confidence=FALLBACK_CONFIDENCE, num_faces=1
        )
    except Exception as exc:  # noqa: BLE001
        fail(f"failed to initialize MediaPipe: {exc}")

    for name in list_inputs(job["inputDir"], job.get("files")):
        process_one(name, job, primary, fallback)


if __name__ == "__main__":
    main()
