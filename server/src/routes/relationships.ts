import { Router } from 'express';
import type { DataRepository } from '../repository/dataRepository.js';

export function relationshipsRouter(repo: DataRepository): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(repo.getAllRelationships());
  });

  return router;
}
