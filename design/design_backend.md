# Backend Design

This document details the backend for the relationships application. It refines
the "Persistency" and "Server" sections of [design.md](design.md) into a concrete
implementation design. Scope is the **first version**: expose the structured data
and the images to the React UI. Read-only is sufficient for the first prototype,
but the design leaves a clear path to write support.

## 1. Goals & Scope

In scope for v1:

- Serve the four data tables (`Entity`/node, `Relationship`/edge, `NodeType`,
  `RelationshipType`) as JSON over HTTP.
- Serve entity images as static files.
- Persist structured data as one JSON file per table in a `data/` folder.
- Simple, dependency-light, runs locally alongside the React dev server.

Explicitly out of scope for v1 (but designed for):

- Writing/editing data through the API.
- Authentication / multi-user support.
- A real database.

## 2. Technology Stack

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Runtime | Node.js (LTS, ≥ 20) | Same ecosystem as the React UI; one toolchain. |
| Language | TypeScript | Shared types between server and (later) UI; safer refactors. |
| HTTP framework | Express 4 | Minimal, ubiquitous, trivial static-file + JSON routing. |
| Validation | Zod | Validate JSON files on load; single source of truth for types. |
| Testing | Vitest + supertest | Fast, TS-native, HTTP integration tests. |

Rationale for not using a database in v1: the data set is small (hand-curated
entities and relationships), the design explicitly calls for JSON files, and
file-based storage keeps the prototype dependency-free and easy to inspect / edit
by hand.

## 3. Directory Layout

```
relationships/
├── data/                       # persisted structured data (git-tracked or gitignored per taste)
│   ├── entities.json
│   ├── relationships.json
│   ├── node_types.json
│   ├── relationship_types.json
│   └── images/                 # entity images (JPEG or PNG), served statically
│       ├── <filename>.jpg
│       ├── <filename>.png
│       └── ...
├── server/
│   ├── src/
│   │   ├── index.ts            # bootstrap: create app, listen
│   │   ├── app.ts              # build Express app (testable, no listen)
│   │   ├── config.ts           # env-driven config (port, data dir)
│   │   ├── domain/
│   │   │   ├── types.ts        # TS types for nodes, edges, and the two type tables
│   │   │   └── schemas.ts      # Zod schemas matching the data model
│   │   ├── repository/
│   │   │   ├── jsonStore.ts    # generic load/parse/validate of a JSON table
│   │   │   └── dataRepository.ts  # typed accessors + referential checks
│   │   └── routes/
│   │       ├── entities.ts
│   │       ├── relationships.ts
│   │       ├── nodeTypes.ts
│   │       ├── relationshipTypes.ts
│   │       └── graph.ts        # aggregate endpoint (see §6)
│   ├── test/
│   ├── package.json
│   └── tsconfig.json
└── design/
```

The `data/` folder lives outside `server/` so the same data can later be shared
with other tooling, and so the server directory stays purely code.

## 4. Data Model (backend view)

The data model mirrors [design.md](design.md). Field names are normalized to
`camelCase` in the JSON/API representation, which is idiomatic for a JS/React
client.

### 4.1 Entity / Node (`data/entities.json`)

```ts
type NodeType = "Person" | "Organization" | "Location";

interface Entity {
  id: string;          // UUID, primary key
  type: NodeType;      // -> NodeType.type; determines display color
  name: string;
  description: string;
  image: string | null; // image filename (independent of the id), e.g. "alice.jpg"; null if none
}
```

JSON file is an array: `Entity[]`. "Entity" and "node" are used interchangeably;
the file/endpoint names keep the `entities` term for continuity.

The node's display color is **not** stored on the node — it is derived from its
`type` via the `NodeType` table. A clan/group is simply a node of type
`Organization`; it carries its own name/description/image like any other node and
needs no special-casing.

### 4.2 Relationship (`data/relationships.json`)

```ts
interface Relationship {
  from: string;            // UUID -> Entity.id
  to: string;              // UUID -> Entity.id
  type: string;            // -> RelationshipType.type
  unidirectional: boolean; // true = directed (arrow at target); false = bidirectional
}
```

JSON file is an array: `Relationship[]`. The composite key is
`(from, to, type)`.

### 4.3 NodeType (`data/node_types.json`)

```ts
interface NodeType {
  type: string;   // primary key: "Person" | "Organization" | "Location"
  colorR: number; // 0–255
  colorG: number; // 0–255
  colorB: number; // 0–255
}
```

JSON file is an array: `NodeType[]`. Seeded with the three known node types, but
structurally an open lookup table — new node types can be added by appending a
row (and referencing it from a node's `type`).

### 4.4 RelationshipType (`data/relationship_types.json`)

```ts
interface RelationshipType {
  type: string;   // primary key, e.g. "friend", "parent"
  colorR: number; // 0–255
  colorG: number; // 0–255
  colorB: number; // 0–255
}
```

JSON file is an array: `RelationshipType[]`.

### 4.5 Color representation

Internally stored as three ints per the design. The API returns colors **both**
as the raw components and as a convenience hex string so the UI can apply them
directly without recomputing:

```jsonc
{ "type": "Person", "color": { "r": 44, "g": 120, "b": 200, "hex": "#2c78c8" } }
```

(See §6 for the exact response shapes.)

## 5. Persistence Layer

### 5.1 Loading strategy

- On startup the server reads each JSON file once, validates it with Zod, and
  caches the parsed arrays in memory. The data set is small, so an in-memory
  cache gives O(1) reads and trivial aggregation.
- Each table is also indexed by its key into a `Map` for fast lookups
  (`entitiesById`, `nodeTypesByType`, `relationshipTypesByType`).
- A file-not-found or empty file is treated as an **empty table** (`[]`), not an
  error, so the app boots with partial data during early development.

### 5.2 Validation & referential integrity

At load time the repository validates:

1. **Shape** — each record matches its Zod schema (types, color components in
   0–255, non-empty ids).
2. **Uniqueness** — `Entity.id`, `NodeType.type`, `RelationshipType.type` are
   unique; `(from, to, type)` is unique for relationships.
3. **Referential integrity** —
   - every `Entity.type` references an existing `NodeType.type`;
   - every `Relationship.from` / `.to` references an existing `Entity.id`;
   - every `Relationship.type` references an existing `RelationshipType.type`.

Integrity violations are collected and reported. Policy is configurable via
`STRICT_DATA` (default **on** in production-like runs): strict mode refuses to
start and logs every violation; lenient mode logs warnings and drops the
offending records so the prototype still renders. This surfaces data-entry
mistakes early (the data is hand-edited JSON).

### 5.3 Reload

- `GET /api/health` reports whether data loaded cleanly and the last load time.
- `POST /api/reload` (dev convenience) re-reads and re-validates the files
  without restarting the process. Optional; guarded behind a dev flag.
- v1 does not watch the filesystem; a manual reload or restart is enough for a
  hand-edited data set.

### 5.4 Write path (future)

Not implemented in v1. When added, writes will go through the repository using a
read-modify-write with an atomic file replace (write to a temp file in the same
directory, then `rename`) to avoid partial writes, plus a process-level mutex to
serialize concurrent writers. The in-memory cache and indexes are rebuilt after a
successful write. The API shapes in §6 are chosen so that `POST`/`PUT`/`DELETE`
can be added per resource without changing the read contract.

## 6. HTTP API

Base path: `/api`. All responses are JSON (`application/json; charset=utf-8`)
except static images. CORS is enabled for the React dev origin (configurable, see
§8).

### 6.1 Resource endpoints (v1, read-only)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/entities` | All entities. |
| GET | `/api/entities/:id` | One entity by UUID. |
| GET | `/api/relationships` | All relationships. |
| GET | `/api/node-types` | All node types (with color). |
| GET | `/api/node-types/:type` | One node type by name. |
| GET | `/api/relationship-types` | All relationship types (with color). |
| GET | `/api/graph` | Aggregate payload for the canvas (see §6.3). |
| GET | `/api/health` | Liveness + data-load status. |

### 6.2 Response shapes

Entity:

```jsonc
{
  "id": "6f1c…",
  "type": "Person",
  "name": "Alice",
  "description": "…",
  "image": "/images/alice.jpg"  // absolute path on this server, or null
}
```

NodeType / RelationshipType carry the expanded `color` object described in §4.5
alongside the raw component fields:

```jsonc
{ "type": "Person", "colorR": 44, "colorG": 120, "colorB": 200,
  "color": { "r": 44, "g": 120, "b": 200, "hex": "#2c78c8" } }
```

```jsonc
{ "type": "friend", "colorR": 200, "colorG": 60, "colorB": 60,
  "color": { "r": 200, "g": 60, "b": 60, "hex": "#c83c3c" } }
```

Relationship:

```jsonc
{ "from": "6f1c…", "to": "a9b2…", "type": "friend", "unidirectional": true }
```

### 6.3 Aggregate `/api/graph` endpoint

The canvas needs all four tables at once to draw cards and lines. Rather than
have the UI issue four requests and join client-side, `/api/graph` returns one
payload:

```jsonc
{
  "entities": [ /* Entity[] (nodes) */ ],
  "relationships": [ /* Relationship[] (edges) */ ],
  "nodeTypes": [ /* NodeType[] with color */ ],
  "relationshipTypes": [ /* RelationshipType[] with color */ ]
}
```

The individual resource endpoints remain available for later fine-grained use.
`/api/graph` is the primary endpoint the first UI prototype will call.

### 6.4 Image serving

- Images are served as static files from `data/images/` under the `/images`
  route via `express.static`. Supported image formats are **JPEG (`.jpg`,
  `.jpeg`) and PNG (`.png`)**; `express.static` sets the correct `Content-Type`
  from the file extension automatically. Each `Entity.image` holds
  the image filename (a separate string, not derived from the entity id); the
  same image may be referenced by more than one entity. `Cache-Control` is set
  to a moderate max-age with revalidation, since a filename's content could be
  replaced during editing.
- `Entity.image` in API responses is rewritten to an absolute server path
  (`/images/<filename>`) so the UI can use it directly in an `<img src>`.
- Missing image files are not fatal: the entity is returned with the path as
  stored; the UI handles a broken/absent image by rendering the card without one.

### 6.5 Error handling

Consistent error envelope:

```jsonc
{ "error": { "code": "NOT_FOUND", "message": "Entity 6f1c… not found" } }
```

| Status | When |
|--------|------|
| 200 | Success. |
| 400 | Malformed request (bad id format). |
| 404 | Unknown id / route. |
| 500 | Unexpected server error (data not loaded, etc.). |

A central Express error-handling middleware maps thrown typed errors
(`NotFoundError`, `BadRequestError`, …) to this envelope and logs 500s with a
stack trace server-side only.

## 7. Request Flow

```
GET /api/graph
  → route handler
    → dataRepository.getGraph()
      → reads in-memory caches (entities, relationships, nodeTypes, relationshipTypes)
      → decorates nodeTypes/relationshipTypes with color.hex
      → rewrites entity.image → /images/<filename>
    ← assembled payload
  ← 200 JSON
```

No per-request file I/O on the read path; all served from the in-memory cache
populated at startup.

## 8. Configuration

Driven by environment variables (with sensible defaults), read in `config.ts`:

| Var | Default | Meaning |
|-----|---------|---------|
| `PORT` | `3001` | HTTP port (kept off 3000 to avoid clashing with CRA/Vite dev server). |
| `DATA_DIR` | `../data` | Path to the data folder (resolved from the server dir). |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin (Vite default). |
| `STRICT_DATA` | `true` | Fail-fast on referential-integrity violations. |
| `ENABLE_RELOAD` | `false` | Expose `POST /api/reload`. |

## 9. Logging & Observability

- Structured request logging (method, path, status, duration) via a small
  middleware (e.g. `pino-http` or minimal custom).
- Startup log summarizing counts per table and any integrity warnings.
- `/api/health` returns `{ status, dataLoadedAt, counts, integrityOk }`.

## 10. Testing

- **Unit** — `jsonStore` (load/parse/validate, empty-file handling),
  `dataRepository` (indexing, referential checks, color decoration, image-path
  rewrite).
- **Integration** — supertest against the Express app using a fixture `DATA_DIR`
  with a small valid graph plus deliberately broken fixtures (node with an unknown
  `type`, duplicate id, out-of-range color) to assert strict/lenient behavior.
- Fixtures live under `server/test/fixtures/`.

## 11. Local Development & Run

```bash
cd server
npm install
npm run dev     # tsx/ts-node watch, loads ../data
# server on http://localhost:3001, images on http://localhost:3001/images
```

The React app (separate package) calls `http://localhost:3001/api/graph` in dev;
in a later combined build the server can additionally serve the built React
bundle statically.

## 12. Resolved Decisions & Remaining Items

Resolved (per review):

- **Image naming** — `Entity.image` is an independent filename string (not
  derived from the entity id); files are JPEG (`.jpg`/`.jpeg`) or PNG (`.png`),
  served from `data/images/`.
- **Color range** — 0–255 per RGB component, validated as such.
- **Node type owns color** — a node's display color is derived from its `type`
  via the `NodeType` table, not stored per node. Groups/clans are ordinary nodes
  of type `Organization` (no cluster-as-entity special case).

Remaining:

- **Write support timing** — deferred; §5.4 sketches the approach so v1 choices
  don't block it.
```