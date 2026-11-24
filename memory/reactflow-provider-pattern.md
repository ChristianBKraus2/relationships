---
name: reactflow-provider-pattern
description: ReactFlowProvider must wrap KnowledgeGraph in GraphView; useReactFlow() needs to be inside the provider, not outside ReactFlow
metadata:
  type: project
---

`<ReactFlow>` creates its own store/context internally, but `useReactFlow()` hooks called in the **same component** that renders `<ReactFlow>` won't work unless that component is already inside a `<ReactFlowProvider>`.

Pattern used in this project:

```
GraphView (renders <ReactFlowProvider>)
  └── KnowledgeGraph (useReactFlow() works here ✓)
        └── <ReactFlow> (uses the same store from ReactFlowProvider)
```

**Why:** `KnowledgeGraph` calls `useLayoutedElements()` which calls `useReactFlow()` to access `getNodes`, `setNodes`, and `fitView`. Without the outer `ReactFlowProvider`, this would fail.

**How to apply:** Any component that both renders `<ReactFlow>` AND calls `useReactFlow()` (or any hook that depends on it) needs an ancestor `<ReactFlowProvider>`.
