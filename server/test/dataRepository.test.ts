import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { DataRepository } from '../src/repository/dataRepository.js';
import { DataIntegrityError } from '../src/domain/errors.js';

const validDir = fileURLToPath(new URL('./fixtures/valid', import.meta.url));
const invalidDir = fileURLToPath(new URL('./fixtures/invalid', import.meta.url));
const IMG = 'http://localhost:3001/images';

describe('DataRepository — valid data', () => {
  it('loads cleanly with correct counts and integrity', async () => {
    const repo = new DataRepository(validDir, true);
    await repo.load();
    const stats = repo.getStats();

    expect(stats.integrityOk).toBe(true);
    expect(stats.violations).toEqual([]);
    expect(stats.entities).toBe(3);
    expect(stats.relationships).toBe(2);
    expect(stats.organizationTypes).toBe(3);
    expect(stats.locationTypes).toBe(3);
  });

  it('exposes the new entity fields and rewrites image paths', async () => {
    const repo = new DataRepository(validDir, true);
    await repo.load();
    const graph = repo.getGraph(IMG);

    const alice = graph.entities.find((e) => e.name === 'Alice');
    expect(alice).toBeDefined();
    expect(alice!.subType).toBe('Journalist');
    expect(alice!.age).toBe(34);
    expect(alice!.attributes).toEqual([{ key: 'Nationality', value: 'British' }]);
    expect(alice!.image).toBe(`${IMG}/alice.jpg`);

    const org = graph.entities.find((e) => e.type === 'Organization');
    expect(org!.age).toBeNull();
    expect(org!.image).toBeNull();
  });

  it('defaults missing optional fields (attributes → [], age/subType → null)', async () => {
    const repo = new DataRepository(validDir, true);
    await repo.load();
    const org = repo.getGraph(IMG).entities.find((e) => e.type === 'Organization')!;
    expect(org.attributes).toEqual([]);
    expect(org.age).toBeNull();
  });

  it('includes both new lookup tables in the graph payload', async () => {
    const repo = new DataRepository(validDir, true);
    await repo.load();
    const graph = repo.getGraph(IMG);
    expect(graph.organizationTypes.map((t) => t.type)).toContain('Authority');
    expect(graph.locationTypes.map((t) => t.type)).toContain('City');
  });

  it('decorates node/relationship types with a hex color', async () => {
    const repo = new DataRepository(validDir, true);
    await repo.load();
    const person = repo.getNodeTypeByType('Person');
    expect(person!.color.hex).toBe('#4169e1');
  });
});

describe('DataRepository — integrity violations', () => {
  it('throws in strict mode', async () => {
    const repo = new DataRepository(invalidDir, true);
    await expect(repo.load()).rejects.toBeInstanceOf(DataIntegrityError);
  });

  it('flags unknown subType and age-on-non-person in lenient mode', async () => {
    const repo = new DataRepository(invalidDir, false);
    await repo.load();
    const { violations, integrityOk } = repo.getStats();

    expect(integrityOk).toBe(false);
    expect(violations.some((v) => v.includes('unknown Organization subType'))).toBe(true);
    expect(violations.some((v) => v.includes('age set but is not a Person'))).toBe(true);
  });
});
