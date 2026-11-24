import { Router } from 'express';
import type { DataRepository } from '../repository/dataRepository.js';
import { NotFoundError } from '../domain/errors.js';

export function entitiesRouter(repo: DataRepository, imageUrlBase: string): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(repo.getAllEntities(imageUrlBase));
  });

  router.get('/:id', (req, res, next) => {
    const entity = repo.getEntityById(req.params['id']!, imageUrlBase);
    if (!entity) {
      return next(new NotFoundError(`Entity not found: ${req.params['id']}`));
    }
    res.json(entity);
  });

  return router;
}
