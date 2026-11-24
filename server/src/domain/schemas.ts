import { z } from 'zod';

const colorComponent = z.number().int().min(0).max(255);

export const EntitySchema = z.object({
  id: z.string().uuid(),
  type: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  image: z.string().min(1).nullable(),
});

export const RelationshipSchema = z.object({
  from: z.string().uuid(),
  to: z.string().uuid(),
  type: z.string().min(1),
  unidirectional: z.boolean(),
});

export const NodeTypeSchema = z.object({
  type: z.string().min(1),
  colorR: colorComponent,
  colorG: colorComponent,
  colorB: colorComponent,
});

export const RelationshipTypeSchema = z.object({
  type: z.string().min(1),
  colorR: colorComponent,
  colorG: colorComponent,
  colorB: colorComponent,
});

export const EntitiesFileSchema = z.array(EntitySchema);
export const RelationshipsFileSchema = z.array(RelationshipSchema);
export const NodeTypesFileSchema = z.array(NodeTypeSchema);
export const RelationshipTypesFileSchema = z.array(RelationshipTypeSchema);
