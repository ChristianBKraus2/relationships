import { useInternalNode, getStraightPath, BaseEdge, type EdgeProps } from '@xyflow/react';
import type { FloatingEdgeData } from '../model/types.js';
import type { FloatingEdge as FloatingEdgeType } from '../model/transform.js';
import { CARD_WIDTH, CARD_HEIGHT } from '../model/constants.js';

/** Find where the line from (fromX,fromY) intersects the border of the node rectangle. */
function getNodeBorderPoint(
  nodeX: number,
  nodeY: number,
  nodeW: number,
  nodeH: number,
  fromX: number,
  fromY: number,
): { x: number; y: number } {
  const cx = nodeX + nodeW / 2;
  const cy = nodeY + nodeH / 2;
  const dx = fromX - cx;
  const dy = fromY - cy;

  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: cx, y: cy };

  // Scale factor t so that (cx + t*dx, cy + t*dy) lies on the rectangle edge
  const hw = nodeW / 2;
  const hh = nodeH / 2;
  const t = Math.min(
    Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity,
  );

  return { x: cx + t * dx, y: cy + t * dy };
}

export function FloatingEdge({
  id,
  source,
  target,
  data,
  markerEnd,
}: EdgeProps<FloatingEdgeType>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) return null;

  const sw = sourceNode.measured?.width ?? CARD_WIDTH;
  const sh = sourceNode.measured?.height ?? CARD_HEIGHT;
  const tw = targetNode.measured?.width ?? CARD_WIDTH;
  const th = targetNode.measured?.height ?? CARD_HEIGHT;

  const spx = sourceNode.internals.positionAbsolute.x;
  const spy = sourceNode.internals.positionAbsolute.y;
  const tpx = targetNode.internals.positionAbsolute.x;
  const tpy = targetNode.internals.positionAbsolute.y;

  const sourceCX = spx + sw / 2;
  const sourceCY = spy + sh / 2;
  const targetCX = tpx + tw / 2;
  const targetCY = tpy + th / 2;

  const sourcePoint = getNodeBorderPoint(spx, spy, sw, sh, targetCX, targetCY);
  const targetPoint = getNodeBorderPoint(tpx, tpy, tw, th, sourceCX, sourceCY);

  const [path] = getStraightPath({
    sourceX: sourcePoint.x,
    sourceY: sourcePoint.y,
    targetX: targetPoint.x,
    targetY: targetPoint.y,
  });

  const edgeData = data as FloatingEdgeData | undefined;
  const color = edgeData?.relationshipType?.color?.hex ?? '#888888';

  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      style={{ stroke: color, strokeWidth: 2 }}
    />
  );
}
