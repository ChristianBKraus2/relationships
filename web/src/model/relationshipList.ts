import type { Entity, GraphResponse, RelationshipTypeResponse } from './types.js';

export interface RelationshipRow {
  relType: string;
  color: string;
  otherId: string;
  otherName: string;
}

/**
 * Build the relationship list for an entity: one row per stored relationship
 * (incoming and outgoing), sorted by relationship type then by the other
 * entity's name. See PRD §3 / design §4.
 */
export function buildRelationshipList(
  entity: Entity,
  graph: GraphResponse,
): RelationshipRow[] {
  const entityById = new Map(graph.entities.map((e) => [e.id, e]));
  const relColor = new Map(
    graph.relationshipTypes.map((t: RelationshipTypeResponse) => [t.type, t.color.hex]),
  );

  const rows: RelationshipRow[] = [];
  for (const rel of graph.relationships) {
    const isFrom = rel.from === entity.id;
    const isTo = rel.to === entity.id;
    if (!isFrom && !isTo) continue;
    const otherId = isFrom ? rel.to : rel.from;
    const other = entityById.get(otherId);
    if (!other) continue;
    rows.push({
      relType: rel.type,
      color: relColor.get(rel.type) ?? '#888888',
      otherId,
      otherName: other.name,
    });
  }

  rows.sort(
    (a, b) =>
      a.relType.localeCompare(b.relType) || a.otherName.localeCompare(b.otherName),
  );
  return rows;
}
