"""Pure crop-rectangle geometry for the portrait transform (design_transform.md §6).

No MediaPipe/OpenCV imports here so the math can be unit-tested in isolation.
All coordinates are in source-image pixels unless noted.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class CropRect:
    """A crop rectangle in source pixels; may extend past the image bounds."""

    x: float
    y: float
    w: float
    h: float


def estimate_crown_y(y_brow_top: float, y_chin: float, crown_alpha: float) -> float:
    """Estimate the crown (top of head) above the top forehead landmark.

    MediaPipe lands on the face, not the skull, so the crown is approximated as a
    fixed fraction of the forehead-to-chin span above the top forehead landmark.
    """
    forehead_to_chin = y_chin - y_brow_top
    return y_brow_top - crown_alpha * forehead_to_chin


def compute_crop(
    *,
    eye_x: float,
    eye_y: float,
    y_brow_top: float,
    y_chin: float,
    out_w: int,
    out_h: int,
    head_frac: float,
    eye_line_frac: float,
    crown_alpha: float,
) -> CropRect:
    """Compute the source crop rectangle for the configured output frame.

    Scale is driven by head height (crown→chin maps to ``head_frac * out_h``); the
    vertical position is anchored on the eye line (the most robust landmark), so the
    eyes land at ``eye_line_frac`` of the output height. Horizontal position centers
    the eye midpoint. The rectangle keeps the output aspect ratio (out_w : out_h).
    """
    y_crown = estimate_crown_y(y_brow_top, y_chin, crown_alpha)
    head_src = y_chin - y_crown
    if head_src <= 0:
        raise ValueError("degenerate head height")

    scale = (head_frac * out_h) / head_src
    crop_w = out_w / scale
    crop_h = out_h / scale
    origin_x = eye_x - 0.5 * crop_w
    origin_y = eye_y - eye_line_frac * crop_h
    return CropRect(origin_x, origin_y, crop_w, crop_h)


def fit_to_image(rect: CropRect, img_w: int, img_h: int) -> CropRect:
    """Keep the crop on real pixels instead of padding past the border.

    If the rect is larger than the image, **shrink** it (preserving the output
    aspect ratio, anchored on its center) until it fits; then **shift** it so it
    lies fully inside the image. The face stays centered where possible and only
    slides/zooms as much as the border forces.
    """
    w, h = rect.w, rect.h
    scale = min(1.0, img_w / w, img_h / h)
    if scale < 1.0:
        cx = rect.x + w / 2
        cy = rect.y + h / 2
        w *= scale
        h *= scale
        x = cx - w / 2
        y = cy - h / 2
    else:
        x, y = rect.x, rect.y

    x = max(0.0, min(x, img_w - w))
    y = max(0.0, min(y, img_h - h))
    return CropRect(x, y, w, h)
