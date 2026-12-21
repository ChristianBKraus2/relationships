// Domain types — mirror the JSON file shapes exactly.
// The API layer decorates these with a computed `color.hex` before sending.

export const NODE_TYPES = ['Person', 'Organization', 'Location'] as const;
export type NodeTypeName = (typeof NODE_TYPES)[number];

/** Free-form labelled value, shown only in the detail view. */
export interface Attribute {
  key: string;
  value: string;
}

export interface Entity {
  id: string;
  type: NodeTypeName;
  name: string;
  description: string;
  image: string | null;
  subType: string | null; // profession (Person) / OrganizationType / LocationType
  age: number | null; // integer years; Person only
  attributes: Attribute[]; // detail-only free-form pairs
}

export interface Relationship {
  from: string;
  to: string;
  type: string;
  unidirectional: boolean;
}

export interface NodeType {
  type: string;
  colorR: number;
  colorG: number;
  colorB: number;
}

export interface RelationshipType {
  type: string;
  colorR: number;
  colorG: number;
  colorB: number;
}

/** Controlled vocabulary for Organization sub-types (no color). */
export interface OrganizationType {
  type: string;
}

/** Controlled vocabulary for Location sub-types (no color). */
export interface LocationType {
  type: string;
}

// API response shape: color components plus a computed hex convenience field.
export interface ColorDecorated {
  colorR: number;
  colorG: number;
  colorB: number;
  color: { r: number; g: number; b: number; hex: string };
}

export type NodeTypeResponse = Omit<NodeType, never> & ColorDecorated;
export type RelationshipTypeResponse = Omit<RelationshipType, never> & ColorDecorated;

export interface EntityResponse extends Omit<Entity, 'image'> {
  image: string | null; // rewritten to /images/<filename> by the API layer
}

export interface GraphResponse {
  entities: EntityResponse[];
  relationships: Relationship[];
  nodeTypes: NodeTypeResponse[];
  relationshipTypes: RelationshipTypeResponse[];
  organizationTypes: OrganizationType[];
  locationTypes: LocationType[];
}
