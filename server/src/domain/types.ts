// Domain types — mirror the JSON file shapes exactly.
// The API layer decorates these with a computed `color.hex` before sending.

export const NODE_TYPES = ['Person', 'Organization', 'Location'] as const;
export type NodeTypeName = (typeof NODE_TYPES)[number];

export interface Entity {
  id: string;
  type: NodeTypeName;
  name: string;
  description: string;
  image: string | null;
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
}
