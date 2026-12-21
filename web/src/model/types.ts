// ---------------------------------------------------------------------------
// API response types — mirror the backend's GraphResponse shape exactly.
// ---------------------------------------------------------------------------

export interface ColorInfo {
  r: number;
  g: number;
  b: number;
  hex: string;
}

/** Free-form labelled value, shown only in the detail view. */
export interface Attribute {
  key: string;
  value: string;
}

export interface Entity {
  id: string;
  type: string;
  name: string;
  description: string;
  image: string | null; // full URL e.g. http://localhost:3001/images/foo.jpg
  subType: string | null;
  age: number | null;
  attributes: Attribute[];
}

export interface Relationship {
  from: string;
  to: string;
  type: string;
  unidirectional: boolean;
}

export interface NodeTypeResponse {
  type: string;
  colorR: number;
  colorG: number;
  colorB: number;
  color: ColorInfo;
}

export interface RelationshipTypeResponse {
  type: string;
  colorR: number;
  colorG: number;
  colorB: number;
  color: ColorInfo;
}

export interface OrganizationType {
  type: string;
}

export interface LocationType {
  type: string;
}

export interface GraphResponse {
  entities: Entity[];
  relationships: Relationship[];
  nodeTypes: NodeTypeResponse[];
  relationshipTypes: RelationshipTypeResponse[];
  organizationTypes: OrganizationType[];
  locationTypes: LocationType[];
}

// ---------------------------------------------------------------------------
// React Flow custom node / edge data shapes.
// Must extend Record<string, unknown> for RF's generic constraint.
// ---------------------------------------------------------------------------

export interface EntityNodeData extends Record<string, unknown> {
  entity: Entity;
  nodeType: NodeTypeResponse;
  selected?: boolean;
}

export interface FloatingEdgeData extends Record<string, unknown> {
  relationshipType: RelationshipTypeResponse;
  unidirectional: boolean;
}
