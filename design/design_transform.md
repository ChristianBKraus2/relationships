# Design — Portrait Transform (Face-Centered Cropping)

This document details the implementation of the tool specified in
[prd_transform.md](prd_transform.md). It lives in the server project and follows the
conventions of [design_backend.md](design_backend.md) (ESM, TypeScript strict,
env-driven `config.ts`). The tool is a **library**, not a service or UI (PRD §5).

## 1. Architecture

Two layers with one process boundary:

```
main program
     │  import { transformAll } from 'server/src/transform'
     ▼
┌─────────────────────────────┐        child_process (one per batch)
│ TypeScript orchestrator      │  JSON job (stdin) ──►┌────────────────────────┐
│ server/src/transform         │                      │ Python sidecar          │
│  • resolve dirs/params       │  ◄── JSONL results   │ py/facecrop.py          │
│  • spawn sidecar             │      (stdout)        │  • MediaPipe landmarks  │
│  • parse results → summary   │  ◄── logs/fatal      │  • geometry (crop rect) │
└─────────────────────────────┘      (stderr)        │  • OpenCV crop/scale/enc│
                                                      └────────────────────────┘
      reads  data/images_original/*  ──►  writes  data/images/<same name>
```

The TypeScript side owns folder resolution, batching, parameters, and the
result/error summary; the Python side owns all pixel/face work (PRD §6). MediaPipe
and OpenCV are Python-first, so a local Python sidecar avoids the fragile
native-Node routes (`opencv4nodejs` node-gyp builds; MediaPipe's browser/WASM
`tasks-vision`).

## 2. Package layout

```
server/src/transform/
├── index.ts          # public API (transformAll, transformImage) + types
├── config.ts         # transform paths/defaults, derived from server config.ts
├── sidecar.ts        # spawn python, write job, parse JSONL, aggregate
├── protocol.ts       # shared request/result TS types (mirror of the JSON contract)
└── py/
    ├── facecrop.py       # entry: reads job on stdin, emits JSONL on stdout
    ├── geometry.py       # crop-rect math (pure, unit-testable)
    ├── requirements.txt  # pinned mediapipe / opencv-python-headless / numpy
    ├── setup.ts          # one-time: create .venv, pip install, fetch model
    ├── models/           # face_landmarker.task (gitignored, fetched by setup)
    └── .venv/            # project-local virtualenv (gitignored)
```

## 3. Public API (TypeScript)

```ts
export interface TransformOptions {
  width?: number;                 // default 592
  height?: number;                // default 476
  format?: 'jpeg' | 'png';        // default 'jpeg'
  quality?: number;               // JPEG quality, default 90
  targets?: Partial<NormalizationTargets>;  // override the pinned defaults
}

export interface NormalizationTargets {
  headFrac: number;      // crown→chin height / H      default 0.60
  topMarginFrac: number; // top edge→crown / H         default 0.12 (nominal, see §6.3)
  eyeLineFrac: number;   // eye line from top / H       default 0.40
  crownAlpha: number;    // crown estimate factor       default 0.30 (see §6.2)
}

export type SkipReason = 'no_face' | 'multiple_faces' | 'unreadable' | 'crop_failed';

export interface ImageOutcome {
  file: string;                    // filename (same in and out)
  status: 'ok' | 'skipped';
  reason?: SkipReason;
}

export interface TransformResult {
  total: number;
  ok: string[];
  skipped: { file: string; reason: SkipReason }[];
}

/** Process every image in data/images_original into data/images. */
export function transformAll(opts?: TransformOptions): Promise<TransformResult>;

/** Process a single named file (must exist in data/images_original). */
export function transformImage(
  filename: string,
  opts?: TransformOptions,
): Promise<ImageOutcome>;
```

The API never throws on a per-image failure — those surface as `skipped` entries.
It rejects only on a **fatal** condition (sidecar missing, model missing, bad job),
with a message pointing at `npm run transform:setup` where relevant (§7).

## 4. Configuration

`server/src/transform/config.ts` derives from the existing server
[config.ts](../server/src/config.ts) `dataDir`, adding transform-specific values.
All env vars optional.

| Value | Source / env | Default |
|-------|--------------|---------|
| `originalsDir` | `${dataDir}/images_original` | source photos |
| `imagesDir` | `${dataDir}/images` | output (served entity images) |
| `pythonPath` | `TRANSFORM_PYTHON` | the venv interpreter (§7) |
| `modelPath` | `TRANSFORM_MODEL` | `py/models/face_landmarker.task` |
| defaults | — | 592×476, JPEG q90, targets from §3 |

`originalsDir`/`imagesDir` are resolved under `dataDir` so the tool honors the same
`DATA_DIR` override as the rest of the backend.

## 5. TS ↔ Python protocol

One sidecar process per `transformAll`/`transformImage` call. The job is written as
a single JSON object to **stdin**; the sidecar streams **one JSON line per image**
to **stdout**; logs and fatal errors go to **stderr**.

**Request (stdin):**

```jsonc
{
  "inputDir":  "…/data/images_original",
  "outputDir": "…/data/images",
  "files":     ["alice.jpg"],          // null ⇒ every image file in inputDir
  "output":    { "width": 592, "height": 476, "format": "jpeg", "quality": 90,
                 "background": [255, 255, 255] },
  "targets":   { "headFrac": 0.60, "topMarginFrac": 0.12,
                 "eyeLineFrac": 0.40, "crownAlpha": 0.30 },
  "modelPath": "…/py/models/face_landmarker.task"
}
```

**Result (stdout, JSONL):**

```jsonc
{"file":"alice.jpg","status":"ok"}
{"file":"bob.png","status":"skipped","reason":"no_face"}
```

Exit code **0** even when some images were skipped (skips are normal results);
**non-zero** only for fatal start-up failures. `background` is a defensive canvas
fill (default neutral white); crops are fit to the image (§6.3) so it is not
normally visible.

## 6. Python sidecar (`facecrop.py`)

Per image: read → detect → geometry → crop/scale/encode → write.

### 6.1 Detection

- **MediaPipe Face Landmarker** (Tasks API) with `face_landmarker.task`, run in
  IMAGE mode, `num_faces = 2` so "more than one face" can be reported.
- **Two-pass detection.** The full frame is detected first at the default
  confidence. If it yields **no** face — common when the face is small within a
  busy scene — a fallback pass retries on a fixed set of sub-windows (upper half,
  center, left, right, lower-center) at a **lower detection confidence (0.25)** with
  a separate landmarker, and **maps the landmarks back** to full-image coordinates.
  The first window that hits wins; the retry is logged to stderr. This only runs
  after a full-frame miss, so already-detected images are unaffected. (Multiple
  faces on the full frame are reported as `multiple_faces` and do not trigger the
  fallback.)
- Zero faces (after the fallback) ⇒ `skipped: no_face`; two or more on the full
  frame ⇒ `skipped: multiple_faces`; an unreadable/corrupt file ⇒
  `skipped: unreadable`. OpenCV reads via `cv2.imread` (BGR); convert to RGB for
  MediaPipe.
- From the 478-point mesh we take, in source pixels:
  - **eye centers** → their midpoint `E = (ex, ey)` (iris/eye landmark groups),
  - **chin** `yChin` (landmark 152),
  - **forehead top** `yBrowTop` (landmark 10).

### 6.2 Crown estimation (resolves PRD §7 open question)

MediaPipe lands on the face, not the top of the skull, so the crown is estimated
above the top forehead landmark by a fixed fraction of the forehead→chin span:

```
f2c    = yChin - yBrowTop                 # forehead-top to chin (source px)
yCrown = yBrowTop - crownAlpha * f2c      # crownAlpha default 0.30
headSrc = yChin - yCrown = (1 + crownAlpha) * f2c
```

`crownAlpha = 0.30` approximates an average crown allowance; it is a documented,
tunable constant so results are reproducible. (It only affects vertical **scale**,
not the eye anchor — §6.3 — so error in the crown guess shifts the nominal top
margin slightly but never moves the eyes off their target line.)

### 6.3 Crop geometry

Three vertical targets (head size, top margin, eye line) over-determine a 2-DOF
placement (scale + offset). We therefore **drive scale from head height and anchor
vertical position on the eye line** — eyes are the most robust landmark — and treat
`topMarginFrac` as the *nominal* outcome for an average face rather than an
independently enforced value.

```
scale   = (headFrac * H) / headSrc        # source→output px
cropW   = W / scale                        # crop rect keeps output aspect W:H
cropH   = H / scale
# output point (0.5*W, eyeLineFrac*H) must map to source eye midpoint E:
originX = ex - 0.5   * cropW
originY = ey - eyeLineFrac * cropH
```

The source rectangle `(originX, originY, cropW, cropH)` is then resized to `W×H`
(`cv2.resize`, `INTER_AREA` for downscale / `INTER_CUBIC` for upscale). Horizontal
The source rectangle `(originX, originY, cropW, cropH)` is then **fit to the image**
(`geometry.fit_to_image`): if it is larger than the source it is **shrunk**
(preserving the output aspect ratio, anchored on its center) until it fits, then
**shifted** so it lies fully inside the image bounds. This keeps the output on real
pixels — the face only slides or zooms as much as the border forces, rather than
being padded with a background. The fitted rect is resized to `W×H` (`cv2.resize`,
`INTER_AREA` for downscale / `INTER_CUBIC` for upscale). Horizontal centering uses
the eye midpoint `ex`. `render` still fills its canvas with `background` as a
**defensive** measure against rounding, but after `fit_to_image` the crop is
in-bounds, so padding does not appear in practice. Encode to the requested format
(`cv2.imwrite` / `imencode`) under the **same filename** into `outputDir`,
overwriting any existing file (PRD §3.3). Failures here ⇒ `skipped: crop_failed`.

`geometry.py` holds this math as pure functions for unit testing independent of
MediaPipe/OpenCV.

## 7. Installation & environment

Fixed tools (PRD §6), pinned in `py/requirements.txt`: `mediapipe==0.10.35`
(ships version-independent `py3-none` wheels), `opencv-python-headless` (no GUI
deps), `numpy>=2`. The 0.10.35 bump matters: the older cp3x-tagged builds capped at
Python 3.12, whereas `py3-none` wheels install on **Python 3.10–3.14** (3.13
verified; 3.14 installs but is less battle-tested).

- **One-time setup**, wired as an npm script `transform:setup` →
  `tsx src/transform/py/setup.ts`, which:
  1. locates a system Python 3.10–3.14, **preferring `py -3.13`** on Windows over a
     possibly-riskier default (overridable via `TRANSFORM_SETUP_PYTHON`),
  2. creates `py/.venv` (`python -m venv`),
  3. `pip install -r requirements.txt` into it,
  4. downloads `face_landmarker.task` into `py/models/` if absent.
- **Interpreter resolution:** `pythonPath` points at the venv interpreter —
  `py/.venv/Scripts/python.exe` on Windows, `py/.venv/bin/python` elsewhere — so the
  tool never depends on a *global* MediaPipe/OpenCV, only on a system Python to build
  the venv. `TRANSFORM_PYTHON` overrides.
- **Offline:** only setup touches the network (wheels + the model). After setup the
  tool runs fully offline (PRD §3.5). The model file is fetched, not committed.
- **Preflight:** on first call `sidecar.ts` checks the interpreter exists and runs a
  quick `python -c "import mediapipe, cv2, numpy"`; on failure it rejects with
  "run `npm run transform:setup`".
- **Switching Python version:** a venv is bound to its creating interpreter, so to
  move between Python versions, delete `py/.venv` and re-run `transform:setup`.
- **Paths across build:** the sidecar resolves `py/` relative to `import.meta.url`
  (works under `tsx` from `src`). The `build` step copies `src/transform/py` into
  `dist/transform/py` (the `.venv`/`models` live next to the source copy and are not
  bundled).

## 8. Error handling & reporting

- Per-image problems are **results, not exceptions** — collected into
  `TransformResult.skipped` with a `SkipReason` and surfaced to the caller (PRD
  §3.4). A batch processes every file it can and returns the full summary.
- Fatal conditions (no interpreter, missing model, malformed job, sidecar crash /
  non-zero exit) reject the returned promise; `sidecar.ts` captures stderr into the
  error message.
- Consistent with the backend's `STRICT_DATA` philosophy, the *library* does not
  abort the host process; the caller decides what to do with skips.

## 9. Files added

```
server/
├── package.json                 # + "transform:setup" script; build copies py/
├── src/transform/
│   ├── index.ts  config.ts  sidecar.ts  protocol.ts
│   └── py/ facecrop.py  geometry.py  requirements.txt  setup.ts
.gitignore                       # + data/images_original/*, py/.venv/, py/models/, __pycache__/
```

(`data/images_original/*` is gitignored for the same reason as `data/images/*` —
large binaries.)

## 10. Decisions

- **Python sidecar over native Node** — MediaPipe/OpenCV are Python-first; one
  child process per batch, JSON job in / JSONL results out.
- **Project-local venv**, pinned `requirements.txt`, interpreter resolved to the
  venv; system Python only needed to create it; offline after setup.
- **Scale from head height, anchor on the eye line**; `topMarginFrac` is nominal,
  not enforced (three vertical targets, two DOF). Head height defaults to **45%**
  (zoomed out to show more context around the face).
- **Crown estimated** as `yBrowTop − 0.30·(yChin − yBrowTop)` — a documented,
  tunable constant (resolves PRD §7).
- **Two-pass detection** — full frame at default confidence, then a sub-window
  retry at 0.25 with landmarks mapped back, so small faces in busy frames are found
  before reporting `no_face`.
- **Crops that overrun the image are shrunk then shifted** (`fit_to_image`) to stay
  on real pixels, rather than padded; `background` padding remains only a defensive
  fallback.
- **Same filename in→out**, overwriting; reads `data/images_original`, writes
  `data/images`.
- **Per-image failures are results** (`skipped` + reason); only fatal setup/sidecar
  errors reject.

(Product-level scope and the deferred UI are tracked in
[prd_transform.md](prd_transform.md).)
