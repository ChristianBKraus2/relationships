import { useMemo, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useGraph } from '../hooks/useGraph.js';
import { useVisibleGraph } from '../hooks/useVisibleGraph.js';
import { transformGraph } from '../model/transform.js';
import { EMPTY_FILTERS, type FilterState } from '../model/filters.js';
import { KnowledgeGraph } from './KnowledgeGraph.js';
import { DetailPanel } from './DetailPanel.js';
import { FilterPanel } from './FilterPanel.js';
import styles from '../styles/GraphView.module.css';

export function GraphView() {
  const { data, isLoading, isError, error, refetch } = useGraph();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);

  const { nodes, edges } = useMemo(
    () => (data ? transformGraph(data) : { nodes: [], edges: [] }),
    [data],
  );

  const visibility = useVisibleGraph(data, selectedId, filters);

  const selectedEntity = useMemo(
    () => data?.entities.find((e) => e.id === selectedId) ?? null,
    [data, selectedId],
  );

  const selectedNodeColor = useMemo(() => {
    if (!data || !selectedEntity) return '#888888';
    const nt = data.nodeTypes.find((t) => t.type === selectedEntity.type);
    return nt?.color.hex ?? '#888888';
  }, [data, selectedEntity]);

  if (isLoading) {
    return (
      <div className={styles.center}>
        <p className={styles.message}>Loading graph…</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className={styles.center}>
        <p className={`${styles.message} ${styles.error}`}>
          Failed to load graph: {(error as Error).message}
        </p>
        <button className={styles.retryButton} onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }

  if (!data || nodes.length === 0) {
    return (
      <div className={styles.center}>
        <p className={styles.message}>No entities found.</p>
      </div>
    );
  }

  return (
    <div className={styles.layout}>
      <DetailPanel
        entity={selectedEntity}
        graph={data}
        nodeColor={selectedNodeColor}
        onSelect={setSelectedId}
      />

      <div className={styles.canvas}>
        {/* ReactFlowProvider gives KnowledgeGraph access to useReactFlow() */}
        <ReactFlowProvider>
          <KnowledgeGraph
            initialNodes={nodes}
            initialEdges={edges}
            visibleNodeIds={visibility.nodeIds}
            visibleEdgeIds={visibility.edgeIds}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        </ReactFlowProvider>
      </div>

      <FilterPanel
        graph={data}
        filters={filters}
        onChange={setFilters}
        hasSelection={selectedId !== null}
      />
    </div>
  );
}
