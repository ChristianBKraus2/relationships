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
- Drag a card with the left mouse button; lines follow the card.
- Arbitrary initial layout with every card fully visible.

Out of scope for v1 (designed around, not implemented):

- Creating/editing/deleting entities or relationships.
- Persisting card positions back to the server.
- Zoom/pan of the canvas, selection, search, filtering.

## 2. Technology Stack

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Framework | React 18 + TypeScript | As specified in the design; typed props/state. |
| Build / dev | Vite | Fast dev server + HMR; default origin `http://localhost:5173` matches the backend CORS default. |
| Data fetching | TanStack Query (React Query) | Caching, loading/error states, easy refetch; small and well-suited to a single aggregate call. |
| Rendering | HTML DOM cards over an SVG line layer | Cards are rich HTML (image + wrapped text); SVG gives crisp lines, arrowheads, and easy coordinate math. See §4. |
| Styling | CSS Modules | Scoped styles; dynamic node-type / relationship-type colors applied via inline `style`/CSS custom properties. |
| State | React local state + a small reducer/store for positions | Positions are UI-only state; no global store needed in v1 (see §6). |
| Testing | Vitest + React Testing Library | TS-native, component + interaction tests. |

No heavyweight graph/diagram library (e.g. react-flow) is pulled in for v1: the
requirements are specific and modest, and a bespoke render keeps full control over
the card/line visuals the design calls for. §11 revisits this if requirements grow.

## 3. Component Architecture

```
<App>
  └── <QueryClientProvider>
        └── <GraphView>                 // data loading + overall layout container
              ├── loading / error / empty states
              └── <Canvas graph=…>       // positioned coordinate space
                    ├── <RelationshipLayer>   // one SVG covering the canvas (z-index below cards)
                    │     └── <RelationshipLine> ×N
                    └── <CardLayer>           // absolutely-positioned HTML cards (z-index above svg)
                          └── <EntityCard> ×N
```

Responsibilities:

- **GraphView** — calls `useGraph()` (React Query), handles loading/error/empty,
  builds lookup maps (node types by `type`, relationship types by `type`), and
  computes the initial layout. Passes a normalized, render-ready model to
  `Canvas`.
- **Canvas** — owns the coordinate space and the drag interaction; holds the
  `positions` state (entity id → `{x, y}`); renders the two layers.
- **RelationshipLayer** — a single `<svg>` sized to the canvas, containing all
  lines and arrowheads. Re-renders when positions change.
- **RelationshipLine** — draws one line from source-center to target-center, in
  the relationship type's color, with an arrowhead marker if `unidirectional`.
- **CardLayer / EntityCard** — one draggable card per entity.

## 4. Rendering Approach: HTML cards + SVG lines

Two stacked layers inside the `Canvas`, sharing one coordinate system:

1. **SVG layer** (`z-index: 0`) — all relationship lines. SVG is ideal for
   vector lines and arrowheads (via `<marker>`), and handles fractional
   coordinates cleanly. One `<svg>` spanning the canvas; each line is a `<line>`
   (or `<path>` if curved later).
2. **Card layer** (`z-index: 1`) — each `EntityCard` is an absolutely-positioned
   `<div>` at `translate(x, y)`. HTML/CSS is the right tool for the card's header
   text, `<img>`, and wrapped description.

This satisfies "the line is behind the card, i.e. does not hide the card": lines
live in the lower layer; cards paint on top. Because both layers use the same
origin and units, a card's center in HTML space maps directly to line endpoints in
SVG space.

Rejected alternative: a single `<canvas>` 2D render. It would require manual text
layout, image loading, and hit-testing for drag — much more code for no benefit at
this scale.

## 5. The Card — `<EntityCard>`

Per [design.md](design.md): default size **300 px wide × 400 px tall**.

Layout (top to bottom):

```
┌───────────────────────────┐  ← 2px border in node-type color
│  Header: entity.name      │  ← header bg/text in node-type color
├───────────────────────────┤
│                           │
│        <img>              │  ← upper body: entity image
│   (object-fit: cover)     │
│                           │
├───────────────────────────┤
│  Description (scroll/clip)│  ← lower body: entity.description
│                           │
└───────────────────────────┘
```

- **Header** — `entity.name`. Background filled with the node-type color; text
  color chosen for contrast (see §8). Fixed header height (e.g. 48 px).
- **Body border** — the card's outer border uses the node-type color, satisfying
  "the header and the boundary of the body is displayed in the color of the
  corresponding node type."
- **Image** — `/images/<filename>` from the API (already an absolute server path).
  Occupies the upper body region; `object-fit: cover` to fill without distortion.
  If `entity.image` is `null` or the image fails to load, render a neutral
  placeholder and let the card show without one (the backend does not guarantee
  the file exists).
- **Description** — `entity.description` in the lower body; overflow clipped or
  scrolled so the card keeps its fixed size.

Color source: the entity's `type` → looked up in the `nodeTypes` map →
`nodeType.color.hex` (the backend already provides `.hex`). Applied via a CSS
custom property on the card root: `style={{ '--node-color': hex }}`.

The card size is defined as a constant (`CARD_WIDTH = 300`, `CARD_HEIGHT = 400`)
shared with the layout and line-geometry math so "center" is computed
consistently.

## 6. Position State & Coordinate Model

- The canvas uses a plain pixel coordinate system with origin at top-left.
- A card's stored position `(x, y)` is its **top-left** corner. Its center is
  `(x + CARD_WIDTH/2, y + CARD_HEIGHT/2)` — this is the line attachment point.
- `positions` is `Record<entityId, {x, y}>`, held in `Canvas` state (a
  `useReducer` with actions `INIT`, `MOVE`). It is UI-only and not sent to the
  server in v1.

### Initial layout

Per the design, "arbitrary order such that the complete card is visible." v1 uses
a deterministic grid so the result is stable across reloads:

- Lay cards out in a grid of `ceil(sqrt(N))` columns.
- Cell size = card size + gutter (e.g. 60 px) so no card overlaps initially and
  each is fully visible.
- The canvas sizes itself to the grid's bounding box (plus margin) so everything
  fits without scrolling tricks; the page scrolls if the grid is large.

A force-directed / relationship-aware layout is explicitly deferred (§11).

## 7. Relationship Lines — `<RelationshipLayer>` / `<RelationshipLine>`

For each relationship:

- Endpoints = center of the `from` card and center of the `to` card, read from
  `positions` (falling back to the initial layout before any drag).
- Color = `relationshipTypes[rel.type].color.hex`.
- **Unidirectional** (`unidirectional: true`) → draw an arrowhead where the line
  meets the **target** card. Implemented with an SVG `<marker>` (`marker-end`) per
  color, or a computed triangle at the target edge. To make the arrow land on the
  card's edge rather than its hidden center, the endpoint is clipped to the
  intersection of the line with the target card's rectangle (so the arrowhead is
  visible just outside/at the card border).
- **Bidirectional** (`unidirectional: false`) → plain line, no arrowhead.

Degenerate cases handled: a relationship referencing a missing entity is skipped
(the backend already enforces integrity, but the UI is defensive); a self-loop
(`from === to`) is skipped in v1.

The SVG `<line>` coordinates update whenever `positions` change, so lines track
cards during drag (see §8).

## 8. Interaction: Dragging

Per the design: press the left mouse button anywhere on a card and move; the card
follows; it stays where the button is released; lines update during or on release.

Implementation (Pointer Events, which unify mouse/touch):

1. `pointerdown` (left button only, `e.button === 0`) on a card:
   - record the pointer offset within the card (`grabDx, grabDy`) so the card
     doesn't jump to the cursor;
   - `setPointerCapture` on the card element;
   - mark this entity as the active drag target.
2. `pointermove`: compute new top-left `= pointerPos − grab offset`, dispatch
   `MOVE`. Lines re-render live because they read the same `positions`.
   - Movement is throttled to animation frames (`requestAnimationFrame`) to keep
     drag smooth with many lines.
3. `pointerup` / `pointercancel`: release capture, clear the active target. The
   card stays at its last position.

Notes:

- Live line updates (during move) are the chosen behavior; the design allows
  "either while moving or when releasing," and live feels better. If performance
  degrades with large graphs, lines can fall back to updating on release only.
- Text selection and the browser's native image drag are suppressed during a card
  drag (`user-select: none`, `draggable={false}` on the image).
- Dragged card is raised (temporary higher `z-index`) so it moves above peers.

## 9. Data Flow

```
GraphView mount
  → useGraph()  →  GET /api/graph
      ← { entities, relationships, nodeTypes, relationshipTypes }
  → build maps: nodeTypesByType, relationshipTypesByType
  → compute initial positions (grid)  → Canvas INIT
  → render Canvas
        RelationshipLayer: lines from positions + type colors
        CardLayer: EntityCard per entity + node-type colors + image URL

User drags a card
  → Canvas MOVE(entityId, x, y)
  → positions update → both layers re-render for that card’s lines + the card
```

A thin API module (`api/graph.ts`) wraps the fetch and exposes typed results;
types are shared with / mirror the backend response shapes in
[design_backend.md](design_backend.md) §6.

### States

- **Loading** — spinner / skeleton in `GraphView`.
- **Error** — message with a retry button (React Query `refetch`).
- **Empty** — if `entities` is empty, show an empty-state message rather than a
  blank canvas.

## 10. Styling & Theming

- CSS Modules per component; dynamic colors injected via inline CSS custom
  properties (`--node-color`, `--relationship-color`).
- **Contrast** — header text color is derived from the node-type color's perceived
  luminance (dark text on light colors, light text on dark) so names stay
  readable regardless of node-type color.
- Base layout (canvas background, card shadow, header font) in a small global
  stylesheet / CSS variables.

## 11. Performance & Future-Proofing

- v1 targets a modest graph (tens of entities). In-memory render of HTML cards +
  SVG lines is comfortable at that scale.
- rAF-throttled drag keeps interaction smooth.
- Memoize `EntityCard` and `RelationshipLine` so only affected elements re-render
  on a single card move (lines are memoized on their two endpoints + color).

Deferred, with hooks left in place:

- Zoom/pan (wrap layers in a transformed group / `viewBox`).
- Relationship-aware or force-directed layout.
- Persisting positions (would `PUT` to a future backend endpoint).
- Editing data (the read model and components are structured to later accept
  mutations).

## 12. Directory Layout

```
web/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                 # React root + QueryClientProvider
    ├── App.tsx
    ├── api/
    │   ├── client.ts            # base URL (http://localhost:3001), fetch helper
    │   └── graph.ts             # getGraph() + response types
    ├── model/
    │   ├── types.ts             # Entity (node), Relationship (edge), NodeType, RelationshipType
    │   └── layout.ts            # grid initial-layout, geometry (center, edge clip)
    ├── components/
    │   ├── GraphView.tsx
    │   ├── Canvas.tsx
    │   ├── RelationshipLayer.tsx
    │   ├── RelationshipLine.tsx
    │   ├── CardLayer.tsx
    │   └── EntityCard.tsx
    ├── hooks/
    │   ├── useGraph.ts
    │   └── useCardDrag.ts
    └── styles/
        └── *.module.css
```

## 13. Configuration

| Var | Default | Meaning |
|-----|---------|---------|
| `VITE_API_BASE_URL` | `http://localhost:3001` | Backend origin for `/api` and `/images`. |

The React dev server runs on `5173` (Vite default), which matches the backend's
default `CORS_ORIGIN`.

## 14. Assumptions

- **Card center is the line anchor**, with the arrowhead clipped to the target
  card's edge so it's visible (the center is hidden behind the card).
- **Initial layout** is a deterministic grid (not random), satisfying "arbitrary
  order, fully visible" while staying stable across reloads.
- **Live line updates** during drag (design permits either; chosen for feel).
- **Positions are not persisted** in v1.
- Colors come pre-expanded with `.hex` from the backend, so the UI does no RGB
  math except for header text contrast.
