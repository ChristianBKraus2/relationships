// Copy the Python transform sidecar into dist/ after tsc (design_transform.md §7).
// Excludes the venv, downloaded model, and caches.
import { cpSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src', 'transform', 'py');
const dest = join(root, 'dist', 'transform', 'py');

if (!existsSync(src)) {
  process.exit(0);
}

cpSync(src, dest, {
  recursive: true,
  filter: (path) => {
    const normalized = path.replace(/\\/g, '/');
    return !/\/(\.venv|models|__pycache__)(\/|$)/.test(normalized);
  },
});

console.log(`Copied transform sidecar -> ${dest}`);
