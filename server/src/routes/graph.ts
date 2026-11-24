import { Router } from 'express';
import type { DataRepository } from '../repository/dataRepository.js';

export function graphRouter(repo: DataRepository, imageUrlBase: string): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(repo.getGraph(imageUrlBase));
  });

  return router;
}
