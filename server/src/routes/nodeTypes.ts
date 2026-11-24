import { Router } from 'express';
import type { DataRepository } from '../repository/dataRepository.js';
import { NotFoundError } from '../domain/errors.js';

export function nodeTypesRouter(repo: DataRepository): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(repo.getAllNodeTypes());
  });

  router.get('/:type', (req, res, next) => {
    const nodeType = repo.getNodeTypeByType(req.params['type']!);
    if (!nodeType) {
      return next(new NotFoundError(`NodeType not found: ${req.params['type']}`));
    }
    res.json(nodeType);
  });

  return router;
}
