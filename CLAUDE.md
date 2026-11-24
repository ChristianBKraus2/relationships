# Relationships — Knowledge Graph Viewer

A knowledge-graph application: a Node.js/Express backend serving JSON-persisted
graph data, and a React + React Flow frontend that renders entity cards connected
by relationship lines on a draggable canvas.

## Project Layout

```
relationships/
├── data/                   # Persisted graph data (JSON) + images
│   ├── entities.json       # Nodes: id, type, name, description, image
│   ├── relationships.json  # Edges: from, to, type, unidirectional
│   ├── node_types.json     # NodeType color table (Person/Organization/Location)
│   ├── relationship_types.json
│   └── images/             # JPEG + PNG entity images (gitignored)
├── server/                 # Express backend (TypeScript)
│   └── src/
│       ├── domain/         # types.ts, schemas.ts (Zod), errors.ts
│       ├── repository/     # jsonStore.ts, dataRepository.ts
│       ├── routes/         # entities, relationships, nodeTypes, relationshipTypes, graph
│       ├── app.ts          # Express app factory
│       ├── config.ts       # Env-driven config
│       └── index.ts        # Entry point
├── web/                    # React frontend (not yet implemented)
└── design/                 # Design documents
    ├── design.md           # Product spec (data model, UI requirements)
    ├── design_backend.md   # Backend implementation design
    └── design_frontend.md  # Frontend implementation design (React Flow + ELK)
```

## Data Model (Knowledge Graph)

- **Node** (`Entity`): `id` (UUID), `type` (Person | Organization | Location),
  `name`, `description`, `image` (filename or null)
- **Edge** (`Relationship`): `from`, `to` (UUID), `type` (string key), `unidirectional` (bool)
- **NodeType**: `type` (PK), `colorR/G/B` — drives card header + border color
- **RelationshipType**: `type` (PK), `colorR/G/B` — drives edge line color

Color is owned by the type table, not the individual node/edge.

## Running the Backend

```bash
cd server
npm run dev        # tsx watch — hot reload, port 3001
npm run build      # compile to dist/
npm start          # run compiled build
npm test           # vitest
```

Environment variables (all optional, see `server/src/config.ts`):

| Var | Default | Meaning |
|-----|---------|---------|
| `PORT` | `3001` | HTTP listen port |
| `DATA_DIR` | `../data` | Path to data folder |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin |
| `STRICT_DATA` | `true` | Abort on referential integrity violations |
| `ENABLE_RELOAD` | `false` | Expose `POST /api/reload` |

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/graph` | Full graph (primary endpoint for the UI) |
| GET | `/api/entities` | All entities |
| GET | `/api/entities/:id` | One entity |
| GET | `/api/relationships` | All relationships |
| GET | `/api/node-types` | All node types (with `color.hex`) |
| GET | `/api/node-types/:type` | One node type |
| GET | `/api/relationship-types` | All relationship types (with `color.hex`) |
| GET | `/api/health` | Liveness + data-load stats |
| GET | `/images/<file>` | Static image files |

## npm Registry

`server/.npmrc` pins the registry to public npm (`https://registry.npmjs.org`) so
installs work independently of the corporate Artifactory proxy.

## Key Conventions

- One JSON file per table in `data/`; arrays at the top level.
- `Entity.image` is a bare filename; the API rewrites it to
  `http://localhost:3001/images/<filename>` before returning.
- Color components stored as `colorR/G/B` (0–255); API adds `color.hex`.
- Referential integrity validated at startup; `STRICT_DATA=false` logs
  violations as warnings instead of exiting.
- TypeScript strict mode; ESM modules throughout (`"type": "module"`).

## Running the Frontend

```bash
cd web
npm run dev    # Vite dev server, port 5173
npm run build  # tsc + vite build → dist/
```

Environment variables (optional):

| Var | Default | Meaning |
|-----|---------|---------|
| `VITE_API_BASE_URL` | `http://localhost:3001` | Backend origin |

## Frontend Architecture

Stack: React 18 + TypeScript + Vite + `@xyflow/react` (React Flow) + `elkjs` + TanStack Query.

```
web/src/
├── api/            # client.ts (fetch wrapper), graph.ts (typed fetchGraph)
├── model/          # types.ts, constants.ts (CARD_WIDTH/HEIGHT), transform.ts
├── hooks/          # useGraph.ts (React Query), useLayoutedElements.ts (ELK)
├── components/     # GraphView, KnowledgeGraph, EntityCard, FloatingEdge
└── styles/         # global.css, *.module.css
```

Key design decisions:
- **EntityCard** — custom RF node (`type: 'entityCard'`), 300×400 px, header + border in node-type color.
- **FloatingEdge** — custom RF edge (`type: 'floating'`), straight line center-to-center clipped to node border; `markerEnd` arrow for unidirectional.
- **ELK layout** — `layered` algorithm, `direction: RIGHT`, runs once on mount via `useLayoutedElements`; `fitView` follows.
- **ReactFlowProvider** wraps `KnowledgeGraph` in `GraphView` so `useReactFlow()` works inside the same component that renders `<ReactFlow>`.

## Running Both Together

```bash
# Terminal 1
cd server && npm run dev   # http://localhost:3001

# Terminal 2
cd web && npm run dev      # http://localhost:5173
```
