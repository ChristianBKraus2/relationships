import { describe, it, expect } from 'vitest';
import type { Entity, GraphResponse, RelationshipTypeResponse } from './types.js';
import { buildRelationshipList } from './relationshipList.js';

function entity(id: string, name: string): Entity {
  return {
    id,
    type: 'Person',
    name,
    description: '',
    image: null,
    subType: null,
    age: null,
    attributes: [],
  };
}

function relType(type: string, hex: string): RelationshipTypeResponse {
  return { type, colorR: 0, colorG: 0, colorB: 0, color: { r: 0, g: 0, b: 0, hex } };
}

const A = entity('A', 'Alice');
const B = entity('B', 'Bureau');
const C = entity('C', 'City');

const graph: GraphResponse = {
  entities: [A, B, C],
  // Incoming to B: A -memberOf-> B. Outgoing from B: B -locatedIn-> C.
  relationships: [
    { from: 'A', to: 'B', type: 'memberOf', unidirectional: true },
    { from: 'B', to: 'C', type: 'locatedIn', unidirectional: true },
  ],
  nodeTypes: [],
  relationshipTypes: [relType('memberOf', '#4682b4'), relType('locatedIn', '#9370db')],
  organizationTypes: [],
  locationTypes: [],
};

describe('buildRelationshipList', () => {
  it('includes both incoming and outgoing relationships, one row each', () => {
    const rows = buildRelationshipList(B, graph);
    expect(rows).toHaveLength(2);
  });

  it('sorts by relationship type then other name, and resolves the other entity', () => {
    const rows = buildRelationshipList(B, graph);
    // "locatedIn" < "memberOf" alphabetically
    expect(rows[0]).toMatchObject({ relType: 'locatedIn', otherId: 'C', otherName: 'City' });
    expect(rows[1]).toMatchObject({ relType: 'memberOf', otherId: 'A', otherName: 'Alice' });
  });

  it('attaches the relationship-type color', () => {
    const rows = buildRelationshipList(B, graph);
    expect(rows.find((r) => r.relType === 'memberOf')!.color).toBe('#4682b4');
  });

  it('returns an empty list for an entity with no relationships', () => {
    const lonely = entity('Z', 'Zoe');
    expect(buildRelationshipList(lonely, { ...graph, entities: [...graph.entities, lonely] })).toEqual([]);
  });
});
