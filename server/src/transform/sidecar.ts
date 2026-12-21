import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { SidecarJob, SidecarResultLine } from './protocol.js';

/** Fatal: the Python environment is not set up. Points at the setup script. */
export class TransformSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransformSetupError';
  }
}

/** Fatal: the sidecar failed to run or exited non-zero. */
export class SidecarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SidecarError';
  }
}

const SETUP_HINT = 'Run: npm run transform:setup';

let importChecked = false;

/**
 * Verify the interpreter, model, and Python deps before spawning. The dependency
 * import is checked once per process and cached.
 */
function preflight(pythonPath: string, modelPath: string): void {
  if (!existsSync(pythonPath)) {
    throw new TransformSetupError(
      `Python interpreter not found at ${pythonPath}. ${SETUP_HINT}`,
    );
  }
  if (!existsSync(modelPath)) {
    throw new TransformSetupError(
      `Face model not found at ${modelPath}. ${SETUP_HINT}`,
    );
  }
  if (!importChecked) {
    const check = spawnSync(pythonPath, ['-c', 'import mediapipe, cv2, numpy'], {
      encoding: 'utf-8',
    });
    if (check.status !== 0) {
      throw new TransformSetupError(
        `Python dependencies missing (mediapipe/opencv/numpy). ${SETUP_HINT}\n${
          check.stderr ?? ''
        }`.trim(),
      );
    }
    importChecked = true;
  }
}

/**
 * Spawn the Python sidecar, hand it the job on stdin, and collect one result per
 * image from stdout (JSONL). Resolves with all result lines; rejects only on a
 * fatal condition (setup missing, spawn failure, non-zero exit).
 */
export function runSidecar(
  pythonPath: string,
  scriptPath: string,
  job: SidecarJob,
): Promise<SidecarResultLine[]> {
  preflight(pythonPath, job.modelPath);

  return new Promise<SidecarResultLine[]>((resolve, reject) => {
    const child = spawn(pythonPath, [scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const results: SidecarResultLine[] = [];
    let stderr = '';
    let parseErrors = '';

    const rl = createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (trimmed === '') return;
      try {
        results.push(JSON.parse(trimmed) as SidecarResultLine);
      } catch {
        parseErrors += `${trimmed}\n`;
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      reject(new SidecarError(`Failed to start sidecar: ${err.message}`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(
          new SidecarError(
            `Sidecar exited with code ${code ?? 'null'}.\n${stderr}`.trim(),
          ),
        );
        return;
      }
      if (parseErrors !== '') {
        console.warn(
          `[transform] ignored unparseable sidecar output:\n${parseErrors}`,
        );
      }
      resolve(results);
    });

    child.stdin.write(JSON.stringify(job));
    child.stdin.end();
  });
}
