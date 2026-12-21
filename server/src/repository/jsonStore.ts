import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { z } from 'zod';

/**
 * Load a JSON file and validate it against a Zod schema.
 * Returns an empty array if the file does not exist.
 * Throws if the file exists but is not valid JSON or fails schema validation.
 * Returns the schema's *output* type, so `.default(...)`/transform results apply.
 */
export async function loadJsonFile<S extends z.ZodTypeAny>(
  filePath: string,
  schema: S,
): Promise<z.output<S>> {
  if (!existsSync(filePath)) {
    console.warn(`[jsonStore] File not found, treating as empty: ${filePath}`);
    return [] as z.output<S>;
  }

  const raw = await readFile(filePath, 'utf-8');
  const parsed: unknown = JSON.parse(raw);
  const result = schema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues.map(
      (i) => `  [${i.path.join('.')}] ${i.message}`,
    );
    throw new Error(
      `Schema validation failed for ${filePath}:\n${issues.join('\n')}`,
    );
  }

  return result.data;
}
