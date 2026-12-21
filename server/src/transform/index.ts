import { join } from 'node:path';
import { loadTransformConfig, type TransformConfig } from './config.js';
import { runSidecar } from './sidecar.js';
import type {
  NormalizationTargets,
  SidecarJob,
  SidecarResultLine,
  SkipReason,
} from './protocol.js';

export type { NormalizationTargets, SkipReason } from './protocol.js';
export {
  TransformSetupError,
  SidecarError,
} from './sidecar.js';
export { loadTransformConfig, type TransformConfig } from './config.js';

export interface TransformOptions {
  /** Output width in px (default 592). */
  width?: number;
  /** Output height in px (default 476). */
  height?: number;
  /** Output encoding (default 'jpeg'). */
  format?: 'jpeg' | 'png';
  /** JPEG quality 1–100 (default 90; ignored for PNG). */
  quality?: number;
  /** Override any of the pinned normalization targets. */
  targets?: Partial<NormalizationTargets>;
}

/** The outcome for a single image — identical to a sidecar result line. */
export type ImageOutcome = SidecarResultLine;

export interface TransformResult {
  total: number;
  ok: string[];
  skipped: { file: string; reason: SkipReason }[];
}

/** Build the sidecar job from config + caller options (pure; testable). */
export function buildJob(
  cfg: TransformConfig,
  files: string[] | null,
  opts: TransformOptions,
): SidecarJob {
  return {
    inputDir: cfg.originalsDir,
    outputDir: cfg.imagesDir,
    files,
    output: {
      width: opts.width ?? cfg.defaults.width,
      height: opts.height ?? cfg.defaults.height,
      format: opts.format ?? cfg.defaults.format,
      quality: opts.quality ?? cfg.defaults.quality,
      background: cfg.defaults.background,
    },
    targets: { ...cfg.defaults.targets, ...(opts.targets ?? {}) },
    modelPath: cfg.modelPath,
  };
}

/** Fold the per-image result lines into a batch summary (pure; testable). */
export function aggregateResults(lines: SidecarResultLine[]): TransformResult {
  const ok: string[] = [];
  const skipped: { file: string; reason: SkipReason }[] = [];
  for (const line of lines) {
    if (line.status === 'ok') {
      ok.push(line.file);
    } else {
      skipped.push({ file: line.file, reason: line.reason ?? 'crop_failed' });
    }
  }
  return { total: lines.length, ok, skipped };
}

function scriptPath(cfg: TransformConfig): string {
  return join(cfg.pyDir, 'facecrop.py');
}

/**
 * Process every image in `data/images_original`, writing centered, normalized
 * portraits of the same filename into `data/images`. Resolves with a summary;
 * rejects only on a fatal (setup/sidecar) error — per-image problems are `skipped`.
 */
export async function transformAll(
  opts: TransformOptions = {},
): Promise<TransformResult> {
  const cfg = loadTransformConfig();
  const lines = await runSidecar(
    cfg.pythonPath,
    scriptPath(cfg),
    buildJob(cfg, null, opts),
  );
  return aggregateResults(lines);
}

/** Process a single named file from `data/images_original`. */
export async function transformImage(
  filename: string,
  opts: TransformOptions = {},
): Promise<ImageOutcome> {
  const cfg = loadTransformConfig();
  const lines = await runSidecar(
    cfg.pythonPath,
    scriptPath(cfg),
    buildJob(cfg, [filename], opts),
  );
  return (
    lines.find((l) => l.file === filename) ?? {
      file: filename,
      status: 'skipped',
      reason: 'unreadable',
    }
  );
}
