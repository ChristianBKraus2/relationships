import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import ELK from 'elkjs/lib/elk.bundled.js';
import { CARD_WIDTH, CARD_HEIGHT } from '../model/constants.js';

const elk = new ELK();

const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.spacing.nodeNode': '80',
  'elk.layered.spacing.nodeNodeBetweenLayers': '120',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
};

/**
 * Returns a function that runs ELK layout on the current RF nodes/edges
 * and updates node positions in-place. Must be called inside a ReactFlowProvider.
 */
export function useLayoutedElements() {
  const { getNodes, getEdges, setNodes, fitView } = useReactFlow();

  return useCallback(async () => {
    const nodes = getNodes();
    const edges = getEdges();

    if (nodes.length === 0) return;

    const elkGraph = {
      id: 'root',
      layoutOptions: ELK_OPTIONS,
      children: nodes.map((n) => ({
        id: n.id,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
      })),
    };

    const layouted = await elk.layout(elkGraph);

    setNodes(
      nodes.map((n) => {
        const elkNode = layouted.children?.find((c) => c.id === n.id);
        return elkNode?.x !== undefined && elkNode?.y !== undefined
          ? { ...n, position: { x: elkNode.x, y: elkNode.y } }
          : n;
      }),
    );

    // Let React re-render with updated positions before fitting the view
    requestAnimationFrame(() => {
      fitView({ padding: 0.12 });
    });
  }, [getNodes, getEdges, setNodes, fitView]);
}
