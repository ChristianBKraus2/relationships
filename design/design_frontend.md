# Frontend Design

This document details the React frontend for the relationships application. It
refines the "UI" section of [design.md](design.md) into a concrete implementation
design and consumes the API defined in [design_backend.md](design_backend.md).
Scope is the **first version**: display the graph (cards + relationship lines) and
allow dragging cards. No editing of data.

## 1. Goals & Scope

In scope for v1:

- Fetch the graph from the backend (`GET /api/graph`) and render it.
- One card per entity (name, image, description), colored by its node type.
- Relationship lines drawn center-to-center **behind** the cards, colored by
  relationship type, with an arrowhead at the target for unidirectional
  relationships.
- Drag a card with the left mouse button; lines follow the card live.
- Automatic initial layout via ELK, with every card fully visible.

Out of scope for v1 (designed around, not implemented):

- Creating/editing/deleting entities or relationships.
- Persisting card positions back to the server.
- Search, filtering, selection.

## 2. Technology Stack

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Framework | React 18 + TypeScript | As specified in the design; typed props/state. |
| Build / dev | Vite | Fast dev server + HMR; default origin `http://localhost:5173` matches the backend CORS default. |
| Data fetching | TanStack Query (React Query) | Caching, loading/error states, easy refetch for a single aggregate call. |
| Graph rendering | React Flow (`@xyflow/react`) | Built-in node/edge rendering, drag handling, zoom/pan, and an SVG edge layer already beneath the nodes — matches all v1 requirements out of the box. |
| Automatic layout | ELK.js (`elkjs`) via `@xyflow/react` layout utils | Hierarchical and force-directed layouts; runs in a Web Worker so it does not block the UI thread. |
| Styling | CSS Modules | Scoped styles; dynamic node-type colors via inline CSS custom properties. |
| Testing | Vitest + React Testing Library | TS-native, component tests. |

### Why React Flow + ELK

React Flow's architecture directly satisfies the product requirements:

- Nodes are HTML (`<div>`-based), edges are SVG — matching "lines behind cards."
- Built-in drag already updates edge endpoints live with no extra code.
- Floating edges (via `@xyflow/react`'s `FloatingEdge` pattern) route
  center-to-center and clip to the node border, so arrowheads land at the
  card edge rather than the hidden center.
- Zoom/pan is free, satisfying "arbitrary initial layout with every card visible"
  via `fitView`.
- ELK provides a proper graph layout algorithm replacing the hand-rolled grid,
  producing a readable initial arrangement that respects relationship structure.

## 3. Component Architecture

```
<App>
  └── <QueryClientProvider>
        └── <GraphView>                  // data loading, layout, root
              ├── loading / error / empty states
              └── <ReactFlowProvider>
                    └── <KnowledgeGraph> // wraps <ReactFlow>, owns ELK layout
                          ├── <ReactFlow nodes={…} edges={…}>
                          │     ├── <Background>   // dotted grid backdrop
                          │     ├── <Controls>     // zoom/fit buttons
                          │     └── nodeTypes={{ entityCard: <EntityCard> }}
                          └── (edge types handled inline via <FloatingEdge>)
```

Responsibilities:

- **GraphView** — calls `useGraph()` (React Query), handles loading/error/empty,
  builds lookup maps (`nodeTypesByType`, `relationshipTypesByType`), transforms
  API data into React Flow nodes/edges (see §4), triggers ELK layout.
- **KnowledgeGraph** — wraps `<ReactFlow>`, receives computed nodes/edges, calls
  `fitView` after ELK layout completes. Owns no data-fetching logic.
- **EntityCard** — a custom React Flow node component rendering the card UI
  (see §5). Registered in `nodeTypes` so React Flow renders it for every node.
- **FloatingEdge** — a custom React Flow edge component that draws a straight
  line from source-node center to target-node center, clipping to node borders,
  with a colored arrowhead marker for unidirectional relationships.

## 4. Data Transformation: API → React Flow

`GraphView` maps the `/api/graph` payload into React Flow's data structures
before passing them to `<ReactFlow>`.

### Nodes

Each `Entity` becomes a React Flow node:

```ts
{
  id: entity.id,
  type: 'entityCard',               // routes to <EntityCard> component
  position: { x: 0, y: 0 },        // placeholder; ELK overwrites before render
  data: {
    entity,                         // full Entity object
    nodeType: nodeTypesByType[entity.type],  // resolved NodeType (with color.hex)
  },
  style: {
    width: CARD_WIDTH,              // 300 — React Flow needs explicit dimensions for ELK
    height: CARD_HEIGHT,            // 400
  },
}
```

### Edges

Each `Relationship` becomes a React Flow edge:

```ts
{
  id: `${rel.from}-${rel.to}-${rel.type}`,
  source: rel.from,
  target: rel.to,
  type: 'floating',                 // routes to <FloatingEdge>
  data: {
    relationshipType: relTypesByType[rel.type],  // resolved (with color.hex)
    unidirectional: rel.unidirectional,
  },
  markerEnd: rel.unidirectional
    ? { type: MarkerType.ArrowClosed, color: relTypesByType[rel.type].color.hex }
    : undefined,
}
```

## 5. The Card — `<EntityCard>`

A React Flow custom node component. Per [design.md](design.md): **300 px wide ×
400 px tall**.

React Flow requires `<Handle>` components to define connection points; for
floating edges the handles are hidden (opacity 0, pointer-events none) but must
be present to satisfy the React Flow API.

Layout (top to bottom):

```
┌───────────────────────────┐  ← 2px border in node-type color
│  Header: entity.name      │  ← bg + text in node-type color (contrast-adjusted)
├───────────────────────────┤
│                           │
│        <img>              │  ← upper body ~55% height, object-fit: cover
│                           │
├───────────────────────────┤
│  Description              │  ← lower body ~30% height, overflow: auto
└───────────────────────────┘
```

- **Header** — `entity.name`. Background = node-type `color.hex`. Text color
  chosen for contrast via perceived-luminance check (see §8). Fixed height
  48 px.
- **Body border** — 2px solid in node-type color, satisfying "the header and the
  boundary of the body is displayed in the color of the corresponding node type."
- **Image** — served at `/images/<filename>`. `object-fit: cover` fills the
  region without distortion. If `entity.image` is `null`, or `onError` fires, a
  neutral gray placeholder fills the same space.
- **Description** — `entity.description`; overflow scrollable so long text does
  not break the fixed card height.

Color applied via a CSS custom property on the card root:
`style={{ '--node-color': nodeType.color.hex }}`.

The constants `CARD_WIDTH = 300` and `CARD_HEIGHT = 400` are defined once in
`model/constants.ts` and shared between the transformer (§4) and the card
component (§5).

## 6. Layout with ELK

ELK runs asynchronously after the graph data is first loaded (and after any
structural change). It is invoked through a `useLayoutedElements` hook.

### ELK options (v1)

```ts
const elkOptions = {
  'elk.algorithm': 'layered',       // hierarchical, suits directed relationships
  'elk.direction': 'RIGHT',         // left-to-right flow
  'elk.spacing.nodeNode': '80',     // gap between cards
  'elk.layered.spacing.nodeNodeBetweenLayers': '120',
};
```

The layered algorithm produces a clear left-to-right hierarchy for directed
graphs (e.g. `protects`, `memberOf`, `locatedIn` read naturally left-to-right).

### Flow

1. API data arrives → nodes with `position: {x:0, y:0}` and edges created.
2. `useLayoutedElements` calls `elk.layout(elkGraph)` in a Web Worker.
3. ELK returns `x`/`y` for every node → positions written back via
   `setNodes`.
4. `fitView` is called once after the layout resolves so all cards are visible
   within the viewport without manual scrolling.

After the initial layout the user can freely drag cards; React Flow owns drag
state from that point. ELK is **not** re-run on drag — only on a data reload.

## 7. Relationship Edges — `<FloatingEdge>`

React Flow's floating-edge pattern:

- Each handle is centered on its node (`50% / 50%`).
- The edge path is a straight `<line>` from source-center to target-center.
- React Flow clips the visible line start/end to the node border by computing
  the intersection of the line with the node's bounding rectangle — so the line
  appears to leave and arrive at the card edge, not from the hidden center.
- **Unidirectional** — `markerEnd` with `MarkerType.ArrowClosed`, colored to
  match the relationship type. The marker is defined per edge via React Flow's
  built-in SVG marker support.
- **Bidirectional** — no marker.
- Color — `stroke` set to `relationshipType.color.hex` via inline SVG style.

Edge SVG is rendered by React Flow in its own `<svg>` layer below the node
layer, so lines are always behind cards — no z-index management required.

Degenerate cases: missing node references are dropped before the React Flow
nodes/edges arrays are built (defensive, since the backend enforces integrity).
Self-loops are skipped in v1.

## 8. Interaction

### Dragging

Provided entirely by React Flow — no custom pointer event handling needed. The
`NodeDragHandler` callback can be used to react to drag events if position
persistence is added later.

### Zoom / Pan

React Flow provides pan (drag canvas background) and zoom (scroll wheel /
pinch) out of the box. `<Controls>` adds zoom-in, zoom-out, and fit-view
buttons. This was deferred in the previous bespoke design but comes for free.

### Fit View

`fitView` (called after ELK layout) ensures all cards are visible on first
render — directly satisfying "every card fully visible."

### Text contrast

Header text color is derived from the node-type color's W3C perceived luminance:

```ts
// relative luminance (sRGB)
const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;  // r,g,b in [0,1]
const textColor = L > 0.179 ? '#000000' : '#ffffff';
```

## 9. Data Flow

```
GraphView mount
  → useGraph()  →  GET /api/graph
      ← { entities, relationships, nodeTypes, relationshipTypes }
  → build maps: nodeTypesByType, relationshipTypesByType
  → transform to RF nodes (position 0,0) + RF edges
  → useLayoutedElements(nodes, edges, elkOptions)
      → ELK worker computes positions
      → setNodes with ELK positions
      → fitView()
  → <KnowledgeGraph nodes edges />

User drags a card
  → React Flow updates node position internally
  → FloatingEdge recomputes path live (React Flow re-renders edges on node move)
```

### States

- **Loading** — spinner while `useGraph` is fetching.
- **Layout pending** — React Flow renders with `position: {x:0,y:0}` briefly;
  `fitView` runs after ELK resolves, so a small layout-flash is acceptable.
- **Error** — message with a retry button (`refetch`).
- **Empty** — empty-state message if `entities` is empty.

## 10. Styling & Theming

- CSS Modules per component.
- Node-type color injected via `--node-color` CSS custom property; edge color
  set directly on the SVG `stroke`.
- React Flow's default stylesheet (`@xyflow/react/dist/style.css`) is imported
  globally; card styles override within the custom node component.
- Canvas background uses React Flow's `<Background variant="dots">` for spatial
  reference.

## 11. Directory Layout

```
web/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                    # React root + QueryClientProvider
    ├── App.tsx
    ├── api/
    │   ├── client.ts               # base URL, fetch helper
    │   └── graph.ts                # getGraph() + response types
    ├── model/
    │   ├── types.ts                # Entity, Relationship, NodeType, RelationshipType
    │   ├── constants.ts            # CARD_WIDTH, CARD_HEIGHT
    │   └── transform.ts            # API graph → React Flow nodes/edges
    ├── components/
    │   ├── GraphView.tsx           # data loading, layout orchestration
    │   ├── KnowledgeGraph.tsx      # <ReactFlow> wrapper
    │   ├── EntityCard.tsx          # custom RF node component
    │   └── FloatingEdge.tsx        # custom RF edge component
    ├── hooks/
    │   ├── useGraph.ts             # TanStack Query wrapper for /api/graph
    │   └── useLayoutedElements.ts  # ELK layout hook
    └── styles/
        ├── global.css
        └── *.module.css
```

## 12. Key Dependencies

| Package | Purpose |
|---------|---------|
| `@xyflow/react` | Graph canvas, node/edge rendering, drag, zoom/pan |
| `elkjs` | Graph layout algorithm |
| `web-worker` / Vite worker support | Run ELK off the main thread |
| `@tanstack/react-query` | Data fetching + caching |

## 13. Configuration

| Var | Default | Meaning |
|-----|---------|---------|
| `VITE_API_BASE_URL` | `http://localhost:3001` | Backend origin for `/api` and `/images`. |

The React dev server runs on `5173` (Vite default), which matches the backend's
default `CORS_ORIGIN`.

## 14. Decisions & Assumptions

- **React Flow + ELK** replace the bespoke SVG/HTML/drag/grid implementation
  from the previous design. All requirements (lines behind cards, edge colors,
  arrowheads, drag) are covered by the libraries.
- **Layered (hierarchical) ELK algorithm** chosen for v1; can be switched to
  `elk.algorithm: 'force'` or `'stress'` by changing one config string.
- **ELK runs only on initial load**, not on drag — drag positions are owned by
  React Flow and not persisted in v1.
- **Floating edges** (straight lines, center-anchored, border-clipped) are used
  in v1; React Flow also supports bezier/step/smooth-step edge types as
  drop-in alternatives.
- **Colors come pre-expanded with `.hex`** from the backend; the UI computes
  nothing except the header text contrast (§8).
