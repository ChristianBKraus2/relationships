import { z } from 'zod';

const colorComponent = z.number().int().min(0).max(255);

export const AttributeSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
});

export const EntitySchema = z.object({
  id: z.string().uuid(),
  type: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  image: z.string().min(1).nullable(),
  subType: z.string().min(1).nullable().default(null),
  age: z.number().int().min(0).nullable().default(null),
  attributes: z.array(AttributeSchema).default([]),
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

export const OrganizationTypeSchema = z.object({ type: z.string().min(1) });
export const LocationTypeSchema = z.object({ type: z.string().min(1) });

export const EntitiesFileSchema = z.array(EntitySchema);
export const RelationshipsFileSchema = z.array(RelationshipSchema);
export const NodeTypesFileSchema = z.array(NodeTypeSchema);
export const RelationshipTypesFileSchema = z.array(RelationshipTypeSchema);
export const OrganizationTypesFileSchema = z.array(OrganizationTypeSchema);
export const LocationTypesFileSchema = z.array(LocationTypeSchema);
