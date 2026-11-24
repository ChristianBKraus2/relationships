import { useMemo } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useGraph } from '../hooks/useGraph.js';
import { transformGraph } from '../model/transform.js';
import { KnowledgeGraph } from './KnowledgeGraph.js';
import styles from '../styles/GraphView.module.css';

export function GraphView() {
  const { data, isLoading, isError, error, refetch } = useGraph();

  const { nodes, edges } = useMemo(
    () => (data ? transformGraph(data) : { nodes: [], edges: [] }),
    [data],
  );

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

  if (nodes.length === 0) {
    return (
      <div className={styles.center}>
        <p className={styles.message}>No entities found.</p>
      </div>
    );
  }

  return (
    <div className={styles.canvas}>
      {/* ReactFlowProvider gives KnowledgeGraph access to useReactFlow() */}
      <ReactFlowProvider>
        <KnowledgeGraph initialNodes={nodes} initialEdges={edges} />
      </ReactFlowProvider>
    </div>
  );
}
