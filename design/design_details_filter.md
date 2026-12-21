# Design — Extended Attributes, Detail View & Filtering

This document details the implementation of the features specified in
[prd_details_filter.md](prd_details_filter.md). It extends the existing designs
([design_backend.md](design_backend.md),
[design_frontend.md](design_frontend.md)) and follows their conventions. Scope is
read-only, consistent with v1.

## 1. Data model

### 1.1 Entity — new fields

```ts
interface Entity {
  id: string;                 // UUID (unchanged)
  type: NodeType;             // Person | Organization | Location (unchanged)
  name: string;               // unchanged
  description: string;        // unchanged
  image: string | null;       // unchanged
  subType: string | null;     // NEW — profession / OrganizationType / LocationType
  age: number | null;         // NEW — integer years; Person only
  attributes: Attribute[];    // NEW — ordered free-form key/value pairs, default []
}

interface Attribute {
  key: string;                // display label, e.g. "Nationality"
  value: string;              // display value, e.g. "British"
}
```

- **`subType`** semantics depend on `type`:
  - `Person` — free-form string (profession); not validated against any table.
  - `Organization` — references an `OrganizationType.type`, or `null`.
  - `Location` — references a `LocationType.type`, or `null`.
- **`age`** — integer ≥ 0; non-null only when `type === "Person"`.
- **`attributes`** — an **ordered array** (not a map) so display order is
  author-controlled and the open set of labels stays explicit. Keys unique within
  an entity. Detail-only. Default `[]`.

Backwards compatibility: missing `subType`/`age` default to `null`, missing
`attributes` to `[]`, so the current `entities.json` loads unchanged.

### 1.2 New lookup tables

Modeled like the existing `NodeType`/`RelationshipType` tables but **without
color** (color stays owned by `NodeType`).

`data/organization_types.json` — `OrganizationType[]`:

```ts
interface OrganizationType { type: string; }   // primary key
```
Seed: `Authority`, `Secret`, `Informal`.

`data/location_types.json` — `LocationType[]`:

```ts
interface LocationType { type: string; }        // primary key
```
Seed: `Place`, `Village`, `City`.

Both are open lookup tables (append rows by hand, as with the existing type
tables). Person professions need no table (free text).

### 1.3 Validation & referential integrity

Added to the load-time checks ([design_backend.md](design_backend.md) §5.2), under
the same `STRICT_DATA` policy:

1. **Shape** — `age` is a non-negative integer or null; `attributes` is an array of
   `{key, value}` with unique, non-empty keys.
2. **subType referential integrity**:
   - `Organization` → `subType` is null or an existing `OrganizationType.type`.
   - `Location` → `subType` is null or an existing `LocationType.type`.
   - `Person` → any string or null (no table check).
3. **age guard** — `age` is null/absent unless `type === "Person"`.

## 2. API changes

### 2.1 Entity response shape

```jsonc
{
  "id": "6f1c…",
  "type": "Person",
  "name": "Alice",
  "description": "…",
  "image": "/images/alice.jpg",
  "subType": "Journalist",
  "age": 34,
  "attributes": [
    { "key": "Nationality", "value": "British" },
    { "key": "Codename",    "value": "Sparrow" }
  ]
}
```

### 2.2 New endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/organization-types` | All organization sub-types |
| GET | `/api/location-types` | All location sub-types |

Consistent with the existing `/api/node-types` / `/api/relationship-types`
endpoints (but the responses carry no `color`).

### 2.3 `/api/graph` payload

Gains the two new tables so the UI can populate filter controls from one request:

```jsonc
{
  "entities": [ /* Entity[] with subType/age/attributes */ ],
  "relationships": [ /* Relationship[] */ ],
  "nodeTypes": [ /* NodeType[] */ ],
  "relationshipTypes": [ /* RelationshipType[] */ ],
  "organizationTypes": [ /* OrganizationType[] */ ],
  "locationTypes": [ /* LocationType[] */ ]
}
```

### 2.4 Filtering is client-side

All filtering (neighborhood BFS, node-type, relationship-type) runs in the browser
on this single payload. No new query endpoints — the backend keeps its "load once,
serve the aggregate from cache" shape.

## 3. Card changes (`EntityCard`)

Card stays 300×400 px; `CARD_WIDTH`/`CARD_HEIGHT` unchanged.

```
┌───────────────────────────────────┐  ← border in node-type color
│ Header: name            subType    │  ← subType right-aligned in header
├───────────────────────────────────┤
│              <img>                │  ← upper body, object-fit: cover
├───────────────────────────────────┤
│ Age: 34                           │  ← NEW thin line below image (Person w/ age)
├───────────────────────────────────┤
│ Description                       │  ← lower body, overflow: auto
└───────────────────────────────────┘
```

- **subType** — right of the header, same header color scheme, secondary weight.
  Name truncates (ellipsis) before subType is crowded; subType hidden when null.
- **age** — single thin row directly below the image, above the description, shown
  only when `age != null`; the row collapses otherwise. The image region gives up
  the row's height when present so the 300×400 footprint is unchanged.
- Additional attributes are never rendered here.
- Add a click handler to set selection and a selected visual state (emphasized
  border).

## 4. Detail view (`DetailPanel`)

Left-docked, collapsible panel; pure presentation driven by the selected entity.

Contents top-to-bottom: header (name + subType, node-type colored), larger image,
age (when present), full scrollable description, additional attributes as a
label/value list in stored order, then the relationship list.

**Relationship list** — built by a helper `buildRelationshipList(entityId, graph)`:

- Collect every relationship where the entity is `from` or `to` — **one row per
  stored relationship** (a two-way pair is not collapsed).
- For each, resolve the *other* entity and the relationship type (for its color).
- Sort by relationship type, then by the other entity's name.
- Render each row as `‹type› → ‹other name›`, the type label tinted with
  `relationshipType.color.hex`. Direction reads `→ other` relative to the selected
  entity for both uni- and bidirectional edges (a UI convention; data unchanged).
- Row click sets `selectedEntityId` to the other entity.

## 5. Filter (`FilterPanel`) and visibility

Right-docked, collapsible panel owning the filter state; writes to shared UI state
(§6). Filters combine with **AND**.

- **Neighborhood** — toggle + slider for max distance *d*. Distance is a
  breadth-first search from `selectedEntityId` over an **undirected** view of the
  edges (direction ignored for "nearest neighbors"). `d = 0` → just the selected
  node. Inactive (control disabled) when nothing is selected. Slider range is
  **0–3**; there is no unlimited setting — the whole graph is seen by leaving the
  neighborhood filter switched off.
- **Node type** — multi-select over `{Person, Organization, Location}`. Convention:
  none selected ⇒ all shown (no node-type restriction).
- **Relationship type** — multi-select over `relationshipTypes`. An entity is
  visible only if it has at least one relationship of a selected type; edges of
  other types are hidden. None selected ⇒ all shown (no relationship-type
  restriction).

### 5.1 Applying visibility

- Visibility is applied via React Flow's **`hidden` flag** on nodes and edges — the
  nodes/edges arrays are not rebuilt, so positions are preserved and toggling is
  cheap.
- **ELK is not re-run** on filter/selection changes (consistent with v1: ELK runs
  on load only). Cards keep their positions.
- An edge is visible iff both endpoints are visible **and** (when the
  relationship-type filter is active) its type is selected.
- Optional: a "fit to visible" action calls `fitView` on the visible node ids. Not
  required for v1.

## 6. Frontend architecture

Stack unchanged (React Flow + ELK + TanStack Query).

### 6.1 State

New client UI state (local/context, not server state):

```ts
selectedEntityId: string | null;
filters: {
  neighborhood: { enabled: boolean; distance: number };
  nodeTypes: Set<NodeType>;
  relationshipTypes: Set<string>;
};
```

The graph still comes from `useGraph()`. A memoized selector
`useVisibleGraph(graph, selectedEntityId, filters)` computes the per-node/edge
`hidden` flags (and runs the neighborhood BFS), recomputing only when its inputs
change.

### 6.2 Components

```
<GraphView>
  ├── <DetailPanel>          // NEW — left; selected entity + relationship list
  ├── <ReactFlowProvider>
  │     └── <KnowledgeGraph> // applies `hidden`; sets selection on node click
  └── <FilterPanel>          // NEW — right; owns filter state
```

Three-column layout (left panel, canvas, right panel); both panels collapsible and
the canvas fully usable (drag/zoom/pan) with both open.

### 6.3 Files (indicative)

```
web/src/
├── model/
│   ├── types.ts            # + subType, age, attributes; + OrganizationType, LocationType
│   └── filters.ts          # NEW — filter types + BFS / visibility helpers
├── hooks/
│   └── useVisibleGraph.ts  # NEW — derive hidden flags from filters + selection
├── components/
│   ├── DetailPanel.tsx     # NEW
│   ├── FilterPanel.tsx     # NEW
│   └── EntityCard.tsx      # + subType / age / selection
```

## 7. Decisions

- **`subType`** is the field name; `type` stays NodeType.
- **Org/Location sub-type tables carry no color**; Person professions are free text.
- **`attributes`** is an ordered array, detail-only, default `[]`.
- **Filtering is client-side** on the existing `/api/graph` payload.
- **Neighborhood distance** uses undirected BFS; slider range **0–3**, with "all"
  expressed by leaving the filter off.
- **Visibility via `hidden` flags; ELK not re-run** on filter/selection change.
- **Empty node-type or relationship-type selection ⇒ show all.**
- **Relationship-type filter hides** entities with no connection of a selected type.
- **Detail relationship list** shows one row per stored relationship.

(Open product-level questions are tracked in [prd_details_filter.md](prd_details_filter.md) §6.)
