# Relationships — Knowledge Graph Viewer

A local web application for visualising personal or project relationship graphs.
Entities (people, organisations, locations) are shown as cards on an interactive
canvas; relationships between them are drawn as coloured lines with optional
directional arrows. Cards can be freely dragged; the initial layout is computed
automatically.

![Screenshot placeholder — run the app to see it live]

---

## Features

- **Knowledge-graph model** — nodes typed as *Person*, *Organisation*, or
  *Location*; edges typed with custom relationship labels (e.g. *protects*,
  *memberOf*, *locatedIn*).
- **Card canvas** — one card per entity showing name, image, and description,
  coloured by node type.
- **Relationship lines** — coloured by relationship type; unidirectional
  relationships show an arrowhead at the target.
- **Auto-layout** — ELK hierarchical layout positions cards on first load.
- **Drag** — drag any card; lines follow in real time.
- **Zoom & pan** — scroll to zoom, drag the background to pan; *Fit view* button
  resets the viewport.
- **Data as files** — all data lives in plain JSON files and images in a folder;
  no database required.

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 20 (LTS) |
| npm | ≥ 10 |

---

## Installation

```bash
# 1. Clone the repository
git clone <repo-url>
cd relationships

# 2. Install backend dependencies
cd server
npm install
cd ..

# 3. Install frontend dependencies
cd web
npm install
cd ..
```

---

## Running the App

Open **two terminals** from the project root.

**Terminal 1 — backend** (port 3001):

```bash
cd server
npm run dev
```

**Terminal 2 — frontend** (port 5173):

```bash
cd web
npm run dev
```

Then open **http://localhost:5173** in your browser.

---

## Project Structure

```
relationships/
├── data/                        # Graph data (edit these to add your own)
│   ├── entities.json            # Nodes: people, organisations, locations
│   ├── relationships.json       # Edges between nodes
│   ├── node_types.json          # Node type colour definitions
│   ├── relationship_types.json  # Relationship type colour definitions
│   └── images/                  # Entity images (JPEG or PNG)
├── server/                      # Express backend (TypeScript)
├── web/                         # React frontend (TypeScript + Vite)
└── design/                      # Architecture and design documents
```

---

## Adding Your Own Data

All data is stored as JSON files in the `data/` folder. You can edit them in any
text editor; restart the backend (or `POST /api/reload` with `ENABLE_RELOAD=true`)
to pick up changes.

### Node types (`data/node_types.json`)

Defines the colours used for each type of entity. Three types are pre-configured:

```json
[
  { "type": "Person",       "colorR": 65,  "colorG": 105, "colorB": 225 },
  { "type": "Organization", "colorR": 139, "colorG": 0,   "colorB": 0   },
  { "type": "Location",     "colorR": 34,  "colorG": 139, "colorB": 34  }
]
```

Add a new row to introduce a new type, then reference it from an entity.

### Relationship types (`data/relationship_types.json`)

```json
[
  { "type": "knows",    "colorR": 218, "colorG": 165, "colorB": 32  },
  { "type": "memberOf", "colorR": 70,  "colorG": 130, "colorB": 180 }
]
```

### Entities (`data/entities.json`)

```json
[
  {
    "id": "a unique UUID",
    "type": "Person",
    "name": "Alice",
    "description": "A short description shown on the card.",
    "image": "alice.jpg"
  }
]
```

| Field | Required | Notes |
|-------|----------|-------|
| `id` | ✓ | UUID; must be unique across all entities |
| `type` | ✓ | Must match a `type` in `node_types.json` |
| `name` | ✓ | Displayed in the card header |
| `description` | ✓ | Displayed in the card body |
| `image` | | Filename inside `data/images/` (JPEG or PNG); `null` for no image |

Place image files in `data/images/`. Supported formats: `.jpg`, `.jpeg`, `.png`.

### Relationships (`data/relationships.json`)

```json
[
  {
    "from": "<entity UUID>",
    "to": "<entity UUID>",
    "type": "knows",
    "unidirectional": true
  }
]
```

| Field | Notes |
|-------|-------|
| `from` / `to` | Must reference existing entity `id` values |
| `type` | Must match a `type` in `relationship_types.json` |
| `unidirectional` | `true` → arrow at the target; `false` → plain line |

---

## Configuration

### Backend (`server/`)

Set environment variables before `npm run dev`:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | HTTP port |
| `DATA_DIR` | `../data` | Path to the data folder |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin |
| `STRICT_DATA` | `true` | Exit on integrity errors (`false` = warn and continue) |
| `ENABLE_RELOAD` | `false` | Expose `POST /api/reload` to reload data without restart |

### Frontend (`web/`)

Create a `.env.local` file in the `web/` folder to override defaults:

```
VITE_API_BASE_URL=http://localhost:3001
```

---

## API Reference

The backend exposes a REST API at `http://localhost:3001`:

| Endpoint | Description |
|----------|-------------|
| `GET /api/graph` | Full graph payload (used by the UI) |
| `GET /api/entities` | All entities |
| `GET /api/entities/:id` | Single entity |
| `GET /api/relationships` | All relationships |
| `GET /api/node-types` | Node types with colour info |
| `GET /api/relationship-types` | Relationship types with colour info |
| `GET /api/health` | Server health and data-load status |
| `GET /images/:filename` | Serve an entity image |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend runtime | Node.js + TypeScript |
| Backend framework | Express 4 |
| Data validation | Zod |
| Frontend framework | React 18 + TypeScript |
| Build tool | Vite 6 |
| Graph canvas | React Flow (`@xyflow/react`) |
| Graph layout | ELK.js (`elkjs`) |
| Data fetching | TanStack Query |
