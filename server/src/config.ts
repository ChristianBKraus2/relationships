import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export interface Config {
  port: number;
  dataDir: string;
  imageUrlBase: string; // e.g. http://localhost:3001/images
  corsOrigin: string;
  strictData: boolean;
  enableReload: boolean;
}

export function loadConfig(): Config {
  const port = parseInt(process.env['PORT'] ?? '3001', 10);
  const dataDir = resolve(
    __dirname,
    process.env['DATA_DIR'] ?? '../../data',
  );
  const corsOrigin = process.env['CORS_ORIGIN'] ?? 'http://localhost:5173';
  const imageUrlBase =
    process.env['IMAGE_URL_BASE'] ?? `http://localhost:${port}/images`;
  const strictData = (process.env['STRICT_DATA'] ?? 'true') !== 'false';
  const enableReload = (process.env['ENABLE_RELOAD'] ?? 'false') === 'true';

  return { port, dataDir, imageUrlBase, corsOrigin, strictData, enableReload };
}
