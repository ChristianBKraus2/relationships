import { useEffect, useRef, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { EntityCard } from './EntityCard.js';
import { FloatingEdge } from './FloatingEdge.js';
import { useLayoutedElements } from '../hooks/useLayoutedElements.js';
import type { EntityNode, FloatingEdge as FloatingEdgeType } from '../model/transform.js';

const nodeTypes: NodeTypes = { entityCard: EntityCard };
const edgeTypes: EdgeTypes = { floating: FloatingEdge };

interface KnowledgeGraphProps {
  initialNodes: EntityNode[];
  initialEdges: FloatingEdgeType[];
}

/**
 * Wraps <ReactFlow>. Must be rendered inside a <ReactFlowProvider>
 * so that useReactFlow() (used by useLayoutedElements) works here.
 */
export function KnowledgeGraph({ initialNodes, initialEdges }: KnowledgeGraphProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);
  const layoutElements = useLayoutedElements();
  const layoutRan = useRef(false);

  // Expose setNodes to layoutElements via the RF store (useReactFlow.getNodes/setNodes)
  // — the hook reads from the RF store, which is populated once <ReactFlow> renders.
  // We trigger layout once after the first render.
  useEffect(() => {
    if (layoutRan.current) return;
    layoutRan.current = true;
    void layoutElements();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — run once on mount

  // Keep setNodes in scope for the layout hook's setNodes call
  void setNodes;

  const rfStyle = useMemo(
    () => ({ width: '100%', height: '100%' }),
    [],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      style={rfStyle}
      minZoom={0.1}
      proOptions={{ hideAttribution: false }}
    >
      <Background />
      <Controls />
    </ReactFlow>
  );
}
