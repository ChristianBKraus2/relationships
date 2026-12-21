import { useEffect, useRef, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  type NodeTypes,
  type EdgeTypes,
  type NodeMouseHandler,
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
  visibleNodeIds: Set<string>;
  visibleEdgeIds: Set<string>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/**
 * Wraps <ReactFlow>. Must be rendered inside a <ReactFlowProvider>
 * so that useReactFlow() (used by useLayoutedElements) works here.
 */
export function KnowledgeGraph({
  initialNodes,
  initialEdges,
  visibleNodeIds,
  visibleEdgeIds,
  selectedId,
  onSelect,
}: KnowledgeGraphProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const layoutElements = useLayoutedElements();
  const layoutRan = useRef(false);

  // Run ELK layout once after the first render.
  useEffect(() => {
    if (layoutRan.current) return;
    layoutRan.current = true;
    void layoutElements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — run once on mount

  // Apply visibility + selection to nodes (functional update preserves ELK positions).
  useEffect(() => {
    setNodes((cur) =>
      cur.map((n) => ({
        ...n,
        hidden: !visibleNodeIds.has(n.id),
        data: { ...n.data, selected: n.id === selectedId },
      })),
    );
  }, [visibleNodeIds, selectedId, setNodes]);

  // Apply visibility to edges.
  useEffect(() => {
    setEdges((cur) => cur.map((e) => ({ ...e, hidden: !visibleEdgeIds.has(e.id) })));
  }, [visibleEdgeIds, setEdges]);

  const handleNodeClick: NodeMouseHandler = (_event, node) => {
    onSelect(node.id);
  };

  const rfStyle = useMemo(() => ({ width: '100%', height: '100%' }), []);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={handleNodeClick}
      onPaneClick={() => onSelect(null)}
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
