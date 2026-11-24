# Memory — relationships project

- [npm registry override](memory/npm-registry-override.md) — server/.npmrc and web/.npmrc pin to public npm; corporate Artifactory proxy breaks installs here
- [data model alignment](memory/data-model-knowledge-graph.md) — model was migrated from Cluster-based to knowledge-graph NodeType; clusters.json is gone
- [frontend stack](memory/frontend-stack.md) — React Flow + ELK chosen; bespoke SVG/drag design was rejected
- [reactflow provider pattern](memory/reactflow-provider-pattern.md) — ReactFlowProvider must wrap KnowledgeGraph in GraphView for useReactFlow() hooks to work
