import { describe, it, expect, beforeAll } from 'vitest';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import type { Config } from '../src/config.js';

const validDir = fileURLToPath(new URL('./fixtures/valid', import.meta.url));

const config: Config = {
  port: 0,
  dataDir: validDir,
  imageUrlBase: 'http://localhost:3001/images',
  corsOrigin: '*',
  strictData: true,
  enableReload: false,
};

let app: Express;
beforeAll(async () => {
  app = await createApp(config);
});

describe('GET /api/graph', () => {
  it('returns entities with new fields plus both lookup tables', async () => {
    const res = await request(app).get('/api/graph').expect(200);
    expect(res.body.organizationTypes.map((t: { type: string }) => t.type)).toContain('Authority');
    expect(res.body.locationTypes.map((t: { type: string }) => t.type)).toContain('City');

    const alice = res.body.entities.find((e: { name: string }) => e.name === 'Alice');
    expect(alice.subType).toBe('Journalist');
    expect(alice.age).toBe(34);
    expect(alice.image).toBe('http://localhost:3001/images/alice.jpg');
  });
});

describe('new type-table endpoints', () => {
  it('GET /api/organization-types', async () => {
    const res = await request(app).get('/api/organization-types').expect(200);
    expect(res.body.map((t: { type: string }) => t.type)).toEqual(['Authority', 'Secret', 'Informal']);
  });

  it('GET /api/location-types', async () => {
    const res = await request(app).get('/api/location-types').expect(200);
    expect(res.body.map((t: { type: string }) => t.type)).toEqual(['Place', 'Village', 'City']);
  });
});

describe('GET /api/health', () => {
  it('reports counts for the new tables', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.integrityOk).toBe(true);
    expect(res.body.counts.organizationTypes).toBe(3);
    expect(res.body.counts.locationTypes).toBe(3);
  });
});

describe('GET /api/entities/:id', () => {
  it('returns a single entity with the new fields', async () => {
    const res = await request(app)
      .get('/api/entities/11111111-1111-4111-8111-111111111111')
      .expect(200);
    expect(res.body.name).toBe('Alice');
    expect(res.body.attributes).toEqual([{ key: 'Nationality', value: 'British' }]);
  });

  it('404s for an unknown id', async () => {
    await request(app)
      .get('/api/entities/99999999-9999-4999-8999-999999999999')
      .expect(404);
  });
});
