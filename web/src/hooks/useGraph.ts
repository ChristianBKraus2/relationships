import { useQuery } from '@tanstack/react-query';
import { fetchGraph } from '../api/graph.js';

export function useGraph() {
  return useQuery({
    queryKey: ['graph'],
    queryFn: fetchGraph,
    staleTime: Infinity, // graph data only changes on explicit reload
    retry: 2,
  });
}
