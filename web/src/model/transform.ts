import { MarkerType, type Node, type Edge } from '@xyflow/react';
import type { GraphResponse, EntityNodeData, FloatingEdgeData } from './types.js';
import { CARD_WIDTH, CARD_HEIGHT } from './constants.js';

export type EntityNode = Node<EntityNodeData, 'entityCard'>;
export type FloatingEdge = Edge<FloatingEdgeData, 'floating'>;

/** Canonical React Flow edge id for a relationship — shared with the filter logic. */
export function edgeId(from: string, to: string, type: string): string {
  return `${from}--${to}--${type}`;
}

export function transformGraph(graph: GraphResponse): {
  nodes: EntityNode[];
  edges: FloatingEdge[];
} {
  const nodeTypeMap = new Map(graph.nodeTypes.map((t) => [t.type, t]));
  const relTypeMap = new Map(graph.relationshipTypes.map((t) => [t.type, t]));

  const nodes: EntityNode[] = graph.entities.map((entity) => ({
    id: entity.id,
    type: 'entityCard' as const,
    position: { x: 0, y: 0 }, // ELK will overwrite
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    data: {
      entity,
      nodeType: nodeTypeMap.get(entity.type) ?? {
        type: entity.type,
        colorR: 150,
        colorG: 150,
        colorB: 150,
        color: { r: 150, g: 150, b: 150, hex: '#969696' },
      },
    },
  }));

  const edges: FloatingEdge[] = graph.relationships.flatMap((rel) => {
    // Skip if either endpoint is missing (defensive)
    const relType = relTypeMap.get(rel.type);
    if (!relType) return [];
    return [
      {
        id: edgeId(rel.from, rel.to, rel.type),
        source: rel.from,
        target: rel.to,
        type: 'floating' as const,
        data: { relationshipType: relType, unidirectional: rel.unidirectional },
        markerEnd: rel.unidirectional
          ? { type: MarkerType.ArrowClosed, color: relType.color.hex }
          : undefined,
      },
    ];
  });

  return { nodes, edges };
}
