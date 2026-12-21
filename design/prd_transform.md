# PRD — Portrait Transform (Face-Centered Cropping)

This document defines the **product requirements** for a tool that turns ordinary
photos into uniform, face-centered portrait images. It describes *what* the tool
does and *why*; the *how* (which external programs do the vision work, module
layout, invocation details) lives in a companion
[design_transform.md](design_transform.md).

The tool belongs to the Relationships project (see [design.md](design.md)) as a
separate, self-contained part — a new TypeScript package at `server/src/transform`
that orchestrates **external programs** to do the actual image and face work.
Entity cards show a portrait image per entity, and those portraits look best when
faces are consistently sized and centered. The tool produces exactly such images
and can therefore feed the project's entity images — but it is useful on its own
for any batch of photos.

## 1. Motivation

People collect portrait-style photos from many sources — phone cameras in
particular — and these vary wildly: the face sits off-center, is far too small or
large in frame, and every shot has a different aspect ratio and resolution. Using
them side by side (as entity portraits, or as a set of passport-style pictures)
looks inconsistent.

The user wants to point the tool at a photo, or a whole folder of photos, and get
back images where **every face is centered and the same relative size**, at a
**fixed output pixel size** — the look of a passport photo — without uploading
private photos anywhere and without per-image AI cost.

## 2. Goals and non-goals

**Goals**
- Produce portrait images with the face **centered and normalized** (uniform head
  size and vertical position across a set), at a **fixed output resolution**.
- Work on a **single image** or an **entire folder** in one run.
- Run **fully offline** on the user's machine — no cloud upload, no per-image
  tokens or API cost.
- Be usable as a **library with a programmatic API**, called by the main program.

**Non-goals**
- This tool does **not** certify biometric / official passport compliance. A
  centered, uniform crop is a *portrait*, not an officially accepted ID photo;
  legal dimension, background, and expression rules are out of scope (see §8).
- No facial recognition / identity matching — only face **location and size**
  detection for framing.
- No image retouching (skin, lighting, background replacement) beyond what framing
  and scaling require.
- **No end-user UI in this scope.** The tool is a library; any user-facing
  interface (and the "operable without programming knowledge" experience the
  original plan imagined) is **deferred** to whatever later calls the library.

## 3. Functional requirements

### 3.1 Input

- Read photos from the input folder **`data/images_original`** (and/or a single
  named image). This folder holds the untouched source photos.
- Support common phone-camera formats (**JPEG and PNG** at minimum), including
  large images (e.g. 12–48 MP).
- Reading input never modifies the originals.

### 3.2 Face detection and normalization

For each image the tool:

1. **Detects the face** and determines its position and size. Detection is
   best-effort: if the whole-frame pass finds no face (e.g. the face is small within
   a busy scene), it **retries on focused sub-regions** before giving up. (If no
   face is found even then, the image is reported — see §3.4 — not silently
   mis-cropped.)
2. **Centers** the face horizontally and positions it at a consistent vertical
   place in the frame.
3. **Normalizes head size** so the face occupies the **same relative proportion**
   of the frame across all processed images.
4. **Aligns on the eyes** so the eye line sits at a consistent height, giving a
   uniform result across a set.
5. **Computes the crop rectangle** around that centered, normalized face and
   **scales** it to the configured output resolution.

This is the "center **and** normalize" behavior the user chose (over mere
centering): a batch of different photos comes out looking like one consistent set.

**Normalization targets.** To make results reproducible, every output places the
head at fixed proportions of the output frame. The proportions are adapted from
passport conventions (eyes in the upper ~40%) but intentionally **zoomed out** —
head ~45% of height rather than a strict passport 50–69% — so more of the
surroundings around the face is shown, within the landscape 592 × 476 card frame:

| Target | Value (fraction of frame) | At 592 × 476 |
|--------|---------------------------|--------------|
| Head height (crown → chin) | **45%** of height | ≈ 214 px |
| Top margin (frame top → crown) | **12%** of height | ≈ 57 px |
| Eye line (from top edge) | **40%** of height | ≈ 190 px |
| Face center (horizontal) | **50%** of width (centered) | 296 px |

These are internally consistent: with the crown near 12% and a 45% head height the
chin lands around 57% from the top (leaving room for neck/shoulders), and the eye
line falls at ~40%. The targets scale with any configured output size and are
adjustable per call. (They produce a portrait framing, not a certified biometric
photo — see §8.)

When the face is near an edge and the ideal crop would extend past the original
image, the crop is **shifted** to stay within the image, and if the image is too
small to contain it, **shrunk** (zoomed in) to fit — so the output always uses real
pixels, never a padded border, while still matching the configured size.

### 3.3 Output

- Every output image has the **exact configured pixel size**. The default is
  **592 × 476** (width × height) — a **landscape** ratio (~1.24:1) chosen to match
  the card's image slot (~296 × 238 px; see [design.md](design.md) for card
  layout), so the portrait fills the card without the top or bottom of the
  normalized face being cropped away by the card's `cover` fit.
- Output format is configurable; **JPEG** is the default, **PNG** available.
- Outputs are written to **`data/images`** — the project's entity-image folder that
  the app serves — leaving the originals in `data/images_original` untouched.
- The **filename is preserved**: an output keeps the same name as its source in
  `data/images_original` (only the folder differs). An existing file of the same
  name in `data/images` is overwritten.

### 3.4 Error reporting

- Images where **no face** (or more than one ambiguous face) is detected are
  **reported to the user** and skipped, rather than producing a bad crop.
- A batch run completes the images it can and ends with a summary of how many
  succeeded and which were skipped and why.

### 3.5 Offline operation

- After installation, the tool requires **no internet connection** and sends **no
  image data off the machine**. Private photos stay local.

## 4. Configuration

The user can set, at least:

| Setting | Default | Notes |
|---------|---------|-------|
| Output width (px) | 592 | landscape, matches the card image slot (~296 × 238 px @2×) |
| Output height (px) | 476 | |
| Output format | JPEG | JPEG or PNG |
| Input folder | `data/images_original` | source photos (untouched) |
| Output folder | `data/images` | project entity-image folder served by the app |

Face-centering and head-size normalization are **always on** (that is the point of
the tool); they are not optional toggles.

## 5. Shape — a library

This scope delivers a **library** at `server/src/transform` with a **programmatic
API**, called by the main program — not a standalone app, web view, or CLI. The API
lets a caller run the batch (read `data/images_original` → write `data/images`) or a
single image, with the output size/format and normalization targets as parameters,
and returns the per-image **result/error summary** from §3.4 to the caller.

Any end-user interface is **deferred** (§2 non-goals); when one is built later, it
sits on top of this library.

## 6. Constraints

- **Language & location: TypeScript, in a new package at `server/src/transform`.**
  The tool is written in TypeScript, consistent with the rest of the project, and
  lives in its own package under the server tree.
- **The TypeScript orchestrates; external programs do the vision work.** Face
  detection and landmarking are performed by **MediaPipe**, and cropping, scaling
  and encoding by **OpenCV** — invoked and coordinated by the TypeScript layer,
  which handles folder reading, batching, parameters, filename preservation, and
  the result/error summary, not the image/face algorithms themselves. Both run
  **locally**, so the offline and zero-cost constraints below still hold.
- **Offline, zero per-image cost** (restated from §3.5 as a hard constraint).
- Originals are never altered.

## 7. Open questions (for the design phase)

- *(none outstanding)* — the design is captured in
  [design_transform.md](design_transform.md). Crown estimation (MediaPipe lands on
  the face, not the top of the head) is resolved there as a documented, tunable
  constant.

## Resolved decisions

These were previously open and are now settled:

- **Shape: a library.** A programmatic API at `server/src/transform` called by the
  main program; no end-user UI in scope (deferred — §5).
- **Invocation & installation: a local Python sidecar.** The TypeScript library
  spawns a bundled Python helper (child process) that runs MediaPipe + OpenCV,
  exchanging a JSON job/result. Python dependencies are pinned and installed into a
  project-local virtual environment by a one-time setup step; after setup the tool
  runs fully offline. Full mechanism lives in `design_transform.md`.
- **Filenames are preserved** — the tool reads from `data/images_original` and
  writes the same filename into `data/images`; no renaming. (A same-named file in
  `data/images` is overwritten.)
- **Technical tools are fixed** — **MediaPipe** for face detection/landmarking and
  **OpenCV** for crop/scale/encode (§6).
- **Normalization targets are pinned** — head height 45% of frame (zoomed out for
  context), top margin 12%, eye line at 40% from the top, face horizontally
  centered (§3.2); crops that would overrun the image are shifted/shrunk to stay on
  real pixels, never padded.

## 8. Important limitation (must be surfaced to the user)

The images this tool produces are **uniform, centered portrait crops — not
officially certified biometric passport photos**. Official ID documents impose
additional biometric rules (exact head dimensions, background, lighting, expression,
accessories). Meeting those is explicitly out of scope; if the user needs images
for official documents, the relevant biometric specification must be checked
separately.

## 9. Acceptance criteria

- Given photos in `data/images_original` (or a single named photo), the tool
  produces output images in `data/images` under the **same filename**, at the exact
  configured size (default 592 × 476, landscape to match the card slot), in the
  chosen format (JPEG default), leaving the originals untouched.
- Across a processed set, faces are centered and have a consistent relative head
  size and eye-line position (center-and-normalize behavior).
- Images with no reliably detected face are reported and skipped, and a batch run
  ends with a success/skip summary.
- The tool runs fully offline with no per-image token or API cost.
- The tool is operable without programming knowledge.
- The tool is implemented in TypeScript.
