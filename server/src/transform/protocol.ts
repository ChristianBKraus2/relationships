/**
 * Wire-format contract shared between the TypeScript orchestrator and the Python
 * sidecar (see design_transform.md §5). These types mirror the JSON exchanged over
 * the child process's stdin (job) and stdout (one result line per image).
 */

export interface NormalizationTargets {
  /** crown→chin head height as a fraction of output height. */
  headFrac: number;
  /** top edge→crown as a fraction of output height (nominal; see design §6.3). */
  topMarginFrac: number;
  /** eye line from the top edge as a fraction of output height. */
  eyeLineFrac: number;
  /** crown estimate factor above the top forehead landmark (design §6.2). */
  crownAlpha: number;
}

export interface OutputSpec {
  width: number;
  height: number;
  format: 'jpeg' | 'png';
  /** JPEG quality 1–100 (ignored for PNG). */
  quality: number;
  /** RGB pad color for out-of-bounds crops. */
  background: [number, number, number];
}

export type SkipReason =
  | 'no_face'
  | 'multiple_faces'
  | 'unreadable'
  | 'crop_failed';

/** The JSON job written to the sidecar's stdin. */
export interface SidecarJob {
  inputDir: string;
  outputDir: string;
  /** Specific filenames to process, or null to process every image in inputDir. */
  files: string[] | null;
  output: OutputSpec;
  targets: NormalizationTargets;
  modelPath: string;
}

/** One JSONL result line emitted on the sidecar's stdout. */
export interface SidecarResultLine {
  file: string;
  status: 'ok' | 'skipped';
  reason?: SkipReason;
}

/** Pinned normalization targets, derived from passport conventions (PRD §3.2). */
export const DEFAULT_TARGETS: NormalizationTargets = {
  headFrac: 0.45,
  topMarginFrac: 0.12,
  eyeLineFrac: 0.4,
  crownAlpha: 0.3,
};
