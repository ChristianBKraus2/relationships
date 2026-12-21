import { useMemo } from 'react';
import type { GraphResponse } from '../model/types.js';
import { computeVisibility, type FilterState, type Visibility } from '../model/filters.js';

/**
 * Derive the visible node/edge id sets from the loaded graph, the current
 * selection and the active filters. Memoized on its inputs.
 */
export function useVisibleGraph(
  graph: GraphResponse | undefined,
  selectedId: string | null,
  filters: FilterState,
): Visibility {
  return useMemo(() => {
    if (!graph) return { nodeIds: new Set<string>(), edgeIds: new Set<string>() };
    return computeVisibility(graph, selectedId, filters);
  }, [graph, selectedId, filters]);
}
