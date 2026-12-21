import { describe, it, expect } from 'vitest';
import type { Entity, GraphResponse } from './types.js';
import { computeVisibility, EMPTY_FILTERS, type FilterState } from './filters.js';
import { edgeId } from './constants.js';

function entity(id: string, type: string, name: string): Entity {
  return { id, type, name, description: '', image: null, subType: null, age: null, attributes: [] };
}

// A -memberOf-> B -locatedIn-> C ; D is an unconnected Person.
const graph: GraphResponse = {
  entities: [
    entity('A', 'Person', 'Alice'),
    entity('B', 'Organization', 'Bureau'),
    entity('C', 'Location', 'City'),
    entity('D', 'Person', 'Dan'),
  ],
  relationships: [
    { from: 'A', to: 'B', type: 'memberOf', unidirectional: true },
    { from: 'B', to: 'C', type: 'locatedIn', unidirectional: true },
  ],
  nodeTypes: [],
  relationshipTypes: [],
  organizationTypes: [],
  locationTypes: [],
};

function filters(patch: Partial<FilterState>): FilterState {
  return { ...EMPTY_FILTERS, ...patch };
}

describe('computeVisibility', () => {
  it('shows everything with no filters and no selection', () => {
    const v = computeVisibility(graph, null, EMPTY_FILTERS);
    expect([...v.nodeIds].sort()).toEqual(['A', 'B', 'C', 'D']);
    expect([...v.edgeIds].sort()).toEqual(
      [edgeId('A', 'B', 'memberOf'), edgeId('B', 'C', 'locatedIn')].sort(),
    );
  });

  it('node-type filter keeps only matching entities (and drops dangling edges)', () => {
    const v = computeVisibility(graph, null, filters({ nodeTypes: new Set(['Person']) }));
    expect([...v.nodeIds].sort()).toEqual(['A', 'D']);
    expect(v.edgeIds.size).toBe(0); // A–B needs B which is hidden
  });

  it('relationship-type filter keeps only participating entities and matching edges', () => {
    const v = computeVisibility(graph, null, filters({ relationshipTypes: new Set(['memberOf']) }));
    expect([...v.nodeIds].sort()).toEqual(['A', 'B']);
    expect([...v.edgeIds]).toEqual([edgeId('A', 'B', 'memberOf')]);
  });

  it('neighborhood distance 0 shows only the selected entity', () => {
    const v = computeVisibility(graph, 'A', filters({ neighborhood: { enabled: true, distance: 0 } }));
    expect([...v.nodeIds]).toEqual(['A']);
  });

  it('neighborhood distance 1 adds direct neighbors (undirected)', () => {
    const v = computeVisibility(graph, 'A', filters({ neighborhood: { enabled: true, distance: 1 } }));
    expect([...v.nodeIds].sort()).toEqual(['A', 'B']);
  });

  it('neighborhood distance 2 reaches two hops', () => {
    const v = computeVisibility(graph, 'A', filters({ neighborhood: { enabled: true, distance: 2 } }));
    expect([...v.nodeIds].sort()).toEqual(['A', 'B', 'C']);
  });

  it('neighborhood is ignored when enabled but nothing is selected', () => {
    const v = computeVisibility(graph, null, filters({ neighborhood: { enabled: true, distance: 1 } }));
    expect([...v.nodeIds].sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('combines filters with AND', () => {
    const v = computeVisibility(
      graph,
      'A',
      filters({
        neighborhood: { enabled: true, distance: 1 },
        nodeTypes: new Set(['Person', 'Organization']),
        relationshipTypes: new Set(['memberOf']),
      }),
    );
    // neighborhood{A,B} ∩ nodeType{A,B,D} ∩ relType-participants{A,B} = {A,B}
    expect([...v.nodeIds].sort()).toEqual(['A', 'B']);
  });
});
