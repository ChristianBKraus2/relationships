import { apiFetch } from './client.js';
import type { GraphResponse } from '../model/types.js';

export async function fetchGraph(): Promise<GraphResponse> {
  return apiFetch<GraphResponse>('/api/graph');
}
