---
name: frontend-stack
description: React Flow + ELK chosen for frontend; earlier bespoke SVG/drag/grid design was replaced
metadata:
  type: project
---

The frontend design went through two iterations:

1. **Rejected**: bespoke approach — SVG edge layer + absolutely-positioned HTML cards + custom Pointer Events drag + grid layout.
2. **Chosen**: `@xyflow/react` (React Flow) + `elkjs` (ELK layout engine).

Rationale: React Flow provides lines-behind-cards, live edge updates on drag, zoom/pan, and `fitView` for free. ELK's layered algorithm gives a relationship-aware initial layout. Both were explicitly approved by the user.

Key implementation details (see `design/design_frontend.md`):
- Custom node type `entityCard` → `EntityCard` component (300×400 px).
- Custom edge type `floating` → `FloatingEdge` (straight, center-anchored, border-clipped).
- ELK runs in a Web Worker on first load only; not re-run on drag.
- `VITE_API_BASE_URL` env var points to the backend (default `http://localhost:3001`).

**Why:** Avoids reimplementing drag, zoom, edge SVG, and arrowheads.
**How to apply:** Do not introduce a manual drag system or bespoke SVG edge layer; use React Flow's APIs. [[npm-registry-override]] applies to `web/` as well.
