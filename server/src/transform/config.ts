import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { DEFAULT_TARGETS, type NormalizationTargets } from './protocol.js';

/** Directory of this module — `.../transform/` in src, `.../transform/` in dist. */
const transformDir = fileURLToPath(new URL('.', import.meta.url));

export interface TransformConfig {
  /** Source photos (read-only input). */
  originalsDir: string;
  /** Output folder — the app's served entity images. */
  imagesDir: string;
  /** Python interpreter — the project-local venv by default (design §7). */
  pythonPath: string;
  /** MediaPipe face-landmarker model file. */
  modelPath: string;
  /** Folder holding the Python sidecar scripts. */
  pyDir: string;
  defaults: {
    width: number;
    height: number;
    format: 'jpeg' | 'png';
    quality: number;
    background: [number, number, number];
    targets: NormalizationTargets;
  };
}

function venvPython(pyDir: string): string {
  return process.platform === 'win32'
    ? join(pyDir, '.venv', 'Scripts', 'python.exe')
    : join(pyDir, '.venv', 'bin', 'python');
}

/**
 * Resolve transform paths and defaults. Input/output live under the same
 * `DATA_DIR` the rest of the backend uses (via the server config), so a
 * `DATA_DIR` override is honored here too.
 */
export function loadTransformConfig(): TransformConfig {
  const { dataDir } = loadConfig();
  const pyDir = join(transformDir, 'py');

  const originalsDir =
    process.env['TRANSFORM_ORIGINALS_DIR'] ?? join(dataDir, 'images_original');
  const imagesDir =
    process.env['TRANSFORM_IMAGES_DIR'] ?? join(dataDir, 'images');
  const pythonPath = process.env['TRANSFORM_PYTHON'] ?? venvPython(pyDir);
  const modelPath =
    process.env['TRANSFORM_MODEL'] ??
    join(pyDir, 'models', 'face_landmarker.task');

  return {
    originalsDir,
    imagesDir,
    pythonPath,
    modelPath,
    pyDir,
    defaults: {
      width: 592,
      height: 476,
      format: 'jpeg',
      quality: 90,
      background: [255, 255, 255],
      targets: DEFAULT_TARGETS,
    },
  };
}
