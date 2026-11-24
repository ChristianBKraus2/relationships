---
name: data-model-knowledge-graph
description: Data model migrated from Cluster-based coloring to knowledge-graph NodeType coloring; clusters.json removed
metadata:
  type: project
---

The original design used a `Cluster` table (UUID → RGB) where each entity had a `cluster` FK and cluster orgs were also entities sharing the same UUID. This was replaced with a knowledge-graph model:

- **Node types**: `Person`, `Organization`, `Location` — each owns its color in `data/node_types.json`.
- **Entity** now has `type: NodeTypeName` instead of `cluster: UUID`.
- `data/clusters.json` no longer exists — do not recreate it.
- Groups/organisations are ordinary `Organization` nodes; no special cluster-entity dual-row pattern.

**Why:** Cleaner separation, standard knowledge-graph vocabulary, no UUID aliasing hack.
**How to apply:** When adding entities, set `type` to one of the three node types. To add a new node type, append a row to `data/node_types.json` with RGB color.
