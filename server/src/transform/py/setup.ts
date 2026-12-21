/**
 * One-time setup for the portrait-transform Python sidecar (design_transform.md §7).
 *
 *   npm run transform:setup
 *
 * Creates a project-local venv, installs the pinned MediaPipe/OpenCV/numpy deps, and
 * downloads the MediaPipe face-landmarker model. After this the tool runs offline.
 *
 * Run via tsx (this file is excluded from the tsc build).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pyDir = fileURLToPath(new URL('.', import.meta.url));
const isWin = process.platform === 'win32';
const venvDir = join(pyDir, '.venv');
const venvPython = join(venvDir, isWin ? 'Scripts' : 'bin', isWin ? 'python.exe' : 'python');
const modelsDir = join(pyDir, 'models');
const modelPath = join(modelsDir, 'face_landmarker.task');
const requirements = join(pyDir, 'requirements.txt');

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/**
 * Probe an interpreter (command + optional args, e.g. `py -3.13`) for its version.
 */
function versionOf(argv: string[]): [number, number] | null {
  const probe = spawnSync(argv[0], [...argv.slice(1), '--version'], {
    encoding: 'utf-8',
  });
  if (probe.status !== 0) return null;
  const match = `${probe.stdout ?? ''}${probe.stderr ?? ''}`.match(
    /Python (\d+)\.(\d+)/,
  );
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
}

/**
 * Find a usable Python (3.10–3.14) as an argv prefix. Prefers 3.13 (the newest
 * well-supported version) over the machine default, which may be a riskier 3.14.
 * Override with TRANSFORM_SETUP_PYTHON=<path-or-command>.
 */
function findSystemPython(): string[] {
  const candidates: string[][] = [];
  const override = process.env['TRANSFORM_SETUP_PYTHON'];
  if (override) candidates.push([override]);
  if (process.platform === 'win32') {
    candidates.push(['py', '-3.13'], ['py', '-3.12'], ['py', '-3.11'], ['py', '-3.10'], ['py', '-3.14']);
  }
  candidates.push(['python3'], ['python']);

  for (const argv of candidates) {
    const version = versionOf(argv);
    if (version && version[0] === 3 && version[1] >= 10 && version[1] <= 14) {
      console.log(`Using ${argv.join(' ')} (Python ${version[0]}.${version[1]}).`);
      return argv;
    }
  }
  throw new Error(
    'A system Python 3.10–3.14 is required on PATH (e.g. `py -3.13`), ' +
      'or set TRANSFORM_SETUP_PYTHON to its path.',
  );
}

async function main(): Promise<void> {
  if (!existsSync(venvPython)) {
    const python = findSystemPython();
    console.log('Creating virtualenv ...');
    execFileSync(python[0], [...python.slice(1), '-m', 'venv', venvDir], {
      stdio: 'inherit',
    });
  } else {
    console.log('Reusing existing virtualenv.');
  }

  console.log('Installing Python dependencies ...');
  execFileSync(venvPython, ['-m', 'pip', 'install', '--upgrade', 'pip'], {
    stdio: 'inherit',
  });
  execFileSync(venvPython, ['-m', 'pip', 'install', '-r', requirements], {
    stdio: 'inherit',
  });

  if (!existsSync(modelPath)) {
    mkdirSync(modelsDir, { recursive: true });
    console.log('Downloading face_landmarker.task ...');
    const response = await fetch(MODEL_URL);
    if (!response.ok) {
      throw new Error(`Model download failed: HTTP ${response.status}`);
    }
    writeFileSync(modelPath, Buffer.from(await response.arrayBuffer()));
  } else {
    console.log('Model already present.');
  }

  console.log('\nTransform setup complete. The tool now runs offline.');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
