import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import cors from 'cors';
import { join } from 'node:path';
import type { Config } from './config.js';
import { DataRepository } from './repository/dataRepository.js';
import { entitiesRouter } from './routes/entities.js';
import { relationshipsRouter } from './routes/relationships.js';
import { nodeTypesRouter } from './routes/nodeTypes.js';
import { relationshipTypesRouter } from './routes/relationshipTypes.js';
import { organizationTypesRouter } from './routes/organizationTypes.js';
import { locationTypesRouter } from './routes/locationTypes.js';
import { graphRouter } from './routes/graph.js';
import { NotFoundError, BadRequestError } from './domain/errors.js';

export async function createApp(config: Config): Promise<express.Express> {
  const repo = new DataRepository(config.dataDir, config.strictData);
  await repo.load();

  const app = express();

  // ---------------------------------------------------------------------------
  // Middleware
  // ---------------------------------------------------------------------------
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  // Request logging
  app.use((req, _res, next) => {
    const start = Date.now();
    _res.on('finish', () => {
      console.log(
        `${req.method} ${req.path} → ${_res.statusCode} (${Date.now() - start}ms)`,
      );
    });
    next();
  });

  // Static images
  app.use(
    '/images',
    express.static(join(config.dataDir, 'images'), {
      maxAge: '1h',
      etag: true,
      lastModified: true,
    }),
  );

  // ---------------------------------------------------------------------------
  // API routes
  // ---------------------------------------------------------------------------
  app.use('/api/entities', entitiesRouter(repo, config.imageUrlBase));
  app.use('/api/relationships', relationshipsRouter(repo));
  app.use('/api/node-types', nodeTypesRouter(repo));
  app.use('/api/relationship-types', relationshipTypesRouter(repo));
  app.use('/api/organization-types', organizationTypesRouter(repo));
  app.use('/api/location-types', locationTypesRouter(repo));
  app.use('/api/graph', graphRouter(repo, config.imageUrlBase));

  // Health
  app.get('/api/health', (_req, res) => {
    const stats = repo.getStats();
    res.json({
      status: 'ok',
      dataLoadedAt: stats.loadedAt,
      counts: {
        entities: stats.entities,
        relationships: stats.relationships,
        nodeTypes: stats.nodeTypes,
        relationshipTypes: stats.relationshipTypes,
        organizationTypes: stats.organizationTypes,
        locationTypes: stats.locationTypes,
      },
      integrityOk: stats.integrityOk,
      violations: stats.violations,
    });
  });

  // Dev reload
  if (config.enableReload) {
    app.post('/api/reload', async (_req, res, next) => {
      try {
        await repo.load();
        res.json({ status: 'reloaded', stats: repo.getStats() });
      } catch (err) {
        next(err);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Error handling
  // ---------------------------------------------------------------------------
  // 404 for unknown routes
  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  // Central error handler
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: err.message } });
    } else if (err instanceof BadRequestError) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: err.message } });
    } else {
      const message = err instanceof Error ? err.message : 'Internal server error';
      console.error('[Error]', err);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message } });
    }
  });

  return app;
}
