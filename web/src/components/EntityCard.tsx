import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { EntityNodeData } from '../model/types.js';
import type { EntityNode } from '../model/transform.js';
import styles from '../styles/EntityCard.module.css';

/** W3C perceived luminance — returns true if the color is light. */
function isLight(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.179;
}

export function EntityCard({ data }: NodeProps<EntityNode>) {
  const { entity, nodeType, selected } = data as EntityNodeData;
  const textColor = isLight(nodeType.color.hex) ? '#000000' : '#ffffff';

  return (
    <div
      className={`${styles.card} ${selected ? styles.selected : ''}`}
      style={
        {
          '--node-color': nodeType.color.hex,
          '--header-text': textColor,
        } as React.CSSProperties
      }
    >
      {/* Invisible center handles — required by React Flow; FloatingEdge ignores their position */}
      <Handle
        type="source"
        position={Position.Left}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        type="target"
        position={Position.Left}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />

      <header className={styles.header}>
        <span className={styles.name}>{entity.name}</span>
        {entity.subType ? <span className={styles.subType}>{entity.subType}</span> : null}
      </header>

      <div className={styles.body}>
        <div className={styles.imageWrap}>
          {entity.image ? (
            <img
              src={entity.image}
              alt={entity.name}
              className={styles.image}
              draggable={false}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className={styles.imagePlaceholder} />
          )}
        </div>
        {entity.age !== null ? (
          <div className={styles.age}>Age: {entity.age}</div>
        ) : null}
        <div className={styles.description}>{entity.description}</div>
      </div>
    </div>
  );
}
