import type { GraphResponse } from './types.js';
import { edgeId } from './constants.js';

/** Maximum hops selectable on the neighborhood slider (PRD §4.1). */
export const MAX_NEIGHBORHOOD_DISTANCE = 3;

export interface FilterState {
  neighborhood: { enabled: boolean; distance: number };
  nodeTypes: Set<string>; // empty ⇒ no restriction
  relationshipTypes: Set<string>; // empty ⇒ no restriction
}

export const EMPTY_FILTERS: FilterState = {
  neighborhood: { enabled: false, distance: 1 },
  nodeTypes: new Set(),
  relationshipTypes: new Set(),
};

export interface Visibility {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

/**
 * BFS over an undirected view of all relationships, returning every entity id
 * within `distance` hops of `startId` (inclusive of the start, distance 0).
 */
function neighborhood(
  graph: GraphResponse,
  startId: string,
  distance: number,
): Set<string> {
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    adjacency.get(a)!.add(b);
  };
  for (const rel of graph.relationships) {
    link(rel.from, rel.to);
    link(rel.to, rel.from);
  }

  const reached = new Set<string>([startId]);
  let frontier = [startId];
  for (let hop = 0; hop < distance; hop++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nbr of adjacency.get(id) ?? []) {
        if (!reached.has(nbr)) {
          reached.add(nbr);
          next.push(nbr);
        }
      }
    }
    if (next.length === 0) break;
    frontier = next;
  }
  return reached;
}

/**
 * Compute which entities and relationships are visible given the current
 * selection and filters. Filters combine with AND; an empty node-type or
 * relationship-type selection means "no restriction". See PRD §4.
 */
export function computeVisibility(
  graph: GraphResponse,
  selectedId: string | null,
  filters: FilterState,
): Visibility {
  // Candidate node set starts as every entity, narrowed by each active filter.
  let nodeIds = new Set(graph.entities.map((e) => e.id));

  // Node-type filter.
  if (filters.nodeTypes.size > 0) {
    nodeIds = new Set(
      [...nodeIds].filter((id) => {
        const e = graph.entities.find((x) => x.id === id);
        return e !== undefined && filters.nodeTypes.has(e.type);
      }),
    );
  }

  // Relationship-type filter: keep entities with ≥1 relationship of a chosen type.
  if (filters.relationshipTypes.size > 0) {
    const participating = new Set<string>();
    for (const rel of graph.relationships) {
      if (filters.relationshipTypes.has(rel.type)) {
        participating.add(rel.from);
        participating.add(rel.to);
      }
    }
    nodeIds = new Set([...nodeIds].filter((id) => participating.has(id)));
  }

  // Neighborhood filter: only applies when enabled AND an entity is selected.
  if (filters.neighborhood.enabled && selectedId) {
    const near = neighborhood(graph, selectedId, filters.neighborhood.distance);
    nodeIds = new Set([...nodeIds].filter((id) => near.has(id)));
  }

  // Edges: visible when both endpoints are visible and (if the relationship-type
  // filter is active) the type is selected.
  const edgeIds = new Set<string>();
  for (const rel of graph.relationships) {
    if (!nodeIds.has(rel.from) || !nodeIds.has(rel.to)) continue;
    if (filters.relationshipTypes.size > 0 && !filters.relationshipTypes.has(rel.type)) {
      continue;
    }
    edgeIds.add(edgeId(rel.from, rel.to, rel.type));
  }

  return { nodeIds, edgeIds };
}
