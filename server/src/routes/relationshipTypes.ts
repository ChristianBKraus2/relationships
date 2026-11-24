import { Router } from 'express';
import type { DataRepository } from '../repository/dataRepository.js';
import { NotFoundError } from '../domain/errors.js';

export function relationshipTypesRouter(repo: DataRepository): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(repo.getAllRelationshipTypes());
  });

  router.get('/:type', (req, res, next) => {
    const relType = repo.getRelationshipTypeByType(req.params['type']!);
    if (!relType) {
      return next(new NotFoundError(`RelationshipType not found: ${req.params['type']}`));
    }
    res.json(relType);
  });

  return router;
}
