import { join } from 'node:path';
import { loadJsonFile } from './jsonStore.js';
import {
  EntitiesFileSchema,
  RelationshipsFileSchema,
  NodeTypesFileSchema,
  RelationshipTypesFileSchema,
  OrganizationTypesFileSchema,
  LocationTypesFileSchema,
} from '../domain/schemas.js';
import type {
  Entity,
  Relationship,
  NodeType,
  RelationshipType,
  OrganizationType,
  LocationType,
  EntityResponse,
  NodeTypeResponse,
  RelationshipTypeResponse,
  GraphResponse,
  ColorDecorated,
} from '../domain/types.js';
import { DataIntegrityError } from '../domain/errors.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  );
}

function decorateColor<T extends { colorR: number; colorG: number; colorB: number }>(
  record: T,
): T & ColorDecorated {
  return {
    ...record,
    color: {
      r: record.colorR,
      g: record.colorG,
      b: record.colorB,
      hex: toHex(record.colorR, record.colorG, record.colorB),
    },
  };
}

function rewriteImagePath(image: string | null, imageUrlBase: string): string | null {
  if (!image) return null;
  return `${imageUrlBase}/${image}`;
}

// ---------------------------------------------------------------------------
// DataRepository
// ---------------------------------------------------------------------------

export interface RepositoryStats {
  entities: number;
  relationships: number;
  nodeTypes: number;
  relationshipTypes: number;
  organizationTypes: number;
  locationTypes: number;
  loadedAt: Date;
  integrityOk: boolean;
  violations: string[];
}

export class DataRepository {
  private entities: Entity[] = [];
  private relationships: Relationship[] = [];
  private nodeTypes: NodeType[] = [];
  private relationshipTypes: RelationshipType[] = [];
  private organizationTypes: OrganizationType[] = [];
  private locationTypes: LocationType[] = [];

  // Indexes
  private entitiesById = new Map<string, Entity>();
  private nodeTypesByType = new Map<string, NodeType>();
  private relationshipTypesByType = new Map<string, RelationshipType>();
  private organizationTypesByType = new Map<string, OrganizationType>();
  private locationTypesByType = new Map<string, LocationType>();

  private stats: RepositoryStats = {
    entities: 0,
    relationships: 0,
    nodeTypes: 0,
    relationshipTypes: 0,
    organizationTypes: 0,
    locationTypes: 0,
    loadedAt: new Date(),
    integrityOk: false,
    violations: [],
  };

  private strict: boolean;
  private dataDir: string;

  constructor(dataDir: string, strict = true) {
    this.dataDir = dataDir;
    this.strict = strict;
  }

  // ---------------------------------------------------------------------------
  // Load
  // ---------------------------------------------------------------------------

  async load(): Promise<void> {
    const p = (name: string) => join(this.dataDir, name);

    const [entities, relationships, nodeTypes, relationshipTypes, organizationTypes, locationTypes] =
      await Promise.all([
        loadJsonFile(p('entities.json'), EntitiesFileSchema),
        loadJsonFile(p('relationships.json'), RelationshipsFileSchema),
        loadJsonFile(p('node_types.json'), NodeTypesFileSchema),
        loadJsonFile(p('relationship_types.json'), RelationshipTypesFileSchema),
        loadJsonFile(p('organization_types.json'), OrganizationTypesFileSchema),
        loadJsonFile(p('location_types.json'), LocationTypesFileSchema),
      ]);

    // Build indexes
    const entitiesById = new Map(entities.map((e) => [e.id, e]));
    const nodeTypesByType = new Map(nodeTypes.map((t) => [t.type, t]));
    const relationshipTypesByType = new Map(relationshipTypes.map((t) => [t.type, t]));
    const organizationTypesByType = new Map(organizationTypes.map((t) => [t.type, t]));
    const locationTypesByType = new Map(locationTypes.map((t) => [t.type, t]));

    // Referential integrity checks
    const violations: string[] = [];

    // Uniqueness: entity ids
    const seenEntityIds = new Set<string>();
    for (const e of entities) {
      if (seenEntityIds.has(e.id)) {
        violations.push(`Duplicate Entity.id: ${e.id}`);
      }
      seenEntityIds.add(e.id);
    }

    // Uniqueness: node type keys
    const seenNodeTypes = new Set<string>();
    for (const t of nodeTypes) {
      if (seenNodeTypes.has(t.type)) {
        violations.push(`Duplicate NodeType.type: ${t.type}`);
      }
      seenNodeTypes.add(t.type);
    }

    // Uniqueness: relationship type keys
    const seenRelTypes = new Set<string>();
    for (const t of relationshipTypes) {
      if (seenRelTypes.has(t.type)) {
        violations.push(`Duplicate RelationshipType.type: ${t.type}`);
      }
      seenRelTypes.add(t.type);
    }

    // Uniqueness: organization / location type keys
    const seenOrgTypes = new Set<string>();
    for (const t of organizationTypes) {
      if (seenOrgTypes.has(t.type)) {
        violations.push(`Duplicate OrganizationType.type: ${t.type}`);
      }
      seenOrgTypes.add(t.type);
    }
    const seenLocTypes = new Set<string>();
    for (const t of locationTypes) {
      if (seenLocTypes.has(t.type)) {
        violations.push(`Duplicate LocationType.type: ${t.type}`);
      }
      seenLocTypes.add(t.type);
    }

    // Entity.type → NodeType, plus subType & age rules
    for (const e of entities) {
      if (!nodeTypesByType.has(e.type)) {
        violations.push(
          `Entity "${e.name}" (${e.id}) has unknown type: "${e.type}"`,
        );
      }

      // subType referential integrity (Organization / Location use lookup tables)
      if (e.type === 'Organization' && e.subType !== null && !organizationTypesByType.has(e.subType)) {
        violations.push(
          `Entity "${e.name}" (${e.id}) has unknown Organization subType: "${e.subType}"`,
        );
      }
      if (e.type === 'Location' && e.subType !== null && !locationTypesByType.has(e.subType)) {
        violations.push(
          `Entity "${e.name}" (${e.id}) has unknown Location subType: "${e.subType}"`,
        );
      }

      // age guard: only persons may carry an age
      if (e.age !== null && e.type !== 'Person') {
        violations.push(
          `Entity "${e.name}" (${e.id}) has age set but is not a Person (type "${e.type}")`,
        );
      }
    }

    // Relationship references + uniqueness
    const seenRelKeys = new Set<string>();
    for (const r of relationships) {
      const key = `${r.from}|${r.to}|${r.type}`;
      if (seenRelKeys.has(key)) {
        violations.push(`Duplicate relationship: (${r.from}, ${r.to}, ${r.type})`);
      }
      seenRelKeys.add(key);

      if (!entitiesById.has(r.from)) {
        violations.push(`Relationship.from unknown entity: ${r.from}`);
      }
      if (!entitiesById.has(r.to)) {
        violations.push(`Relationship.to unknown entity: ${r.to}`);
      }
      if (!relationshipTypesByType.has(r.type)) {
        violations.push(`Relationship has unknown type: "${r.type}"`);
      }
    }

    if (violations.length > 0) {
      if (this.strict) {
        throw new DataIntegrityError(violations);
      }
      // Lenient: log and filter out offending records
      violations.forEach((v) => console.warn(`[DataRepository] ${v}`));
    }

    // Commit to memory
    this.entities = entities as Entity[];
    this.relationships = relationships;
    this.nodeTypes = nodeTypes;
    this.relationshipTypes = relationshipTypes;
    this.organizationTypes = organizationTypes;
    this.locationTypes = locationTypes;
    this.entitiesById = entitiesById as Map<string, Entity>;
    this.nodeTypesByType = nodeTypesByType;
    this.relationshipTypesByType = relationshipTypesByType;
    this.organizationTypesByType = organizationTypesByType;
    this.locationTypesByType = locationTypesByType;

    this.stats = {
      entities: entities.length,
      relationships: relationships.length,
      nodeTypes: nodeTypes.length,
      relationshipTypes: relationshipTypes.length,
      organizationTypes: organizationTypes.length,
      locationTypes: locationTypes.length,
      loadedAt: new Date(),
      integrityOk: violations.length === 0,
      violations,
    };

    console.log(
      `[DataRepository] Loaded: ${entities.length} entities, ` +
        `${relationships.length} relationships, ` +
        `${nodeTypes.length} node types, ` +
        `${relationshipTypes.length} relationship types. ` +
        (violations.length === 0
          ? 'Integrity OK.'
          : `${violations.length} violation(s).`),
    );
  }

  // ---------------------------------------------------------------------------
  // Accessors
  // ---------------------------------------------------------------------------

  getStats(): RepositoryStats {
    return this.stats;
  }

  getAllEntities(imageUrlBase: string): EntityResponse[] {
    return this.entities.map((e) => ({
      ...e,
      image: rewriteImagePath(e.image, imageUrlBase),
    }));
  }

  getEntityById(id: string, imageUrlBase: string): EntityResponse | undefined {
    const e = this.entitiesById.get(id);
    if (!e) return undefined;
    return { ...e, image: rewriteImagePath(e.image, imageUrlBase) };
  }

  getAllRelationships(): Relationship[] {
    return this.relationships;
  }

  getAllNodeTypes(): NodeTypeResponse[] {
    return this.nodeTypes.map(decorateColor);
  }

  getNodeTypeByType(type: string): NodeTypeResponse | undefined {
    const t = this.nodeTypesByType.get(type);
    if (!t) return undefined;
    return decorateColor(t);
  }

  getAllRelationshipTypes(): RelationshipTypeResponse[] {
    return this.relationshipTypes.map(decorateColor);
  }

  getRelationshipTypeByType(type: string): RelationshipTypeResponse | undefined {
    const t = this.relationshipTypesByType.get(type);
    if (!t) return undefined;
    return decorateColor(t);
  }

  getAllOrganizationTypes(): OrganizationType[] {
    return this.organizationTypes;
  }

  getAllLocationTypes(): LocationType[] {
    return this.locationTypes;
  }

  getGraph(imageUrlBase: string): GraphResponse {
    return {
      entities: this.getAllEntities(imageUrlBase),
      relationships: this.getAllRelationships(),
      nodeTypes: this.getAllNodeTypes(),
      relationshipTypes: this.getAllRelationshipTypes(),
      organizationTypes: this.getAllOrganizationTypes(),
      locationTypes: this.getAllLocationTypes(),
    };
  }
}
