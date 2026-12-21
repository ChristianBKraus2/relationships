import { useMemo } from 'react';
import type { Entity, GraphResponse } from '../model/types.js';
import { buildRelationshipList } from '../model/relationshipList.js';
import styles from '../styles/DetailPanel.module.css';

interface DetailPanelProps {
  entity: Entity | null;
  graph: GraphResponse;
  nodeColor: string;
  onSelect: (id: string) => void;
}

export function DetailPanel({ entity, graph, nodeColor, onSelect }: DetailPanelProps) {
  const rows = useMemo(
    () => (entity ? buildRelationshipList(entity, graph) : []),
    [entity, graph],
  );

  if (!entity) {
    return (
      <aside className={styles.panel}>
        <p className={styles.placeholder}>Select an entity to see its details.</p>
      </aside>
    );
  }

  return (
    <aside className={styles.panel}>
      <header className={styles.header} style={{ background: nodeColor }}>
        <span className={styles.name}>{entity.name}</span>
        {entity.subType ? <span className={styles.subType}>{entity.subType}</span> : null}
      </header>

      <div className={styles.content}>
        {entity.image ? (
          <img src={entity.image} alt={entity.name} className={styles.image} />
        ) : null}

        {entity.age !== null ? (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Age</span>
            <span className={styles.fieldValue}>{entity.age}</span>
          </div>
        ) : null}

        <div className={styles.field}>
          <span className={styles.fieldLabel}>Type</span>
          <span className={styles.fieldValue}>{entity.type}</span>
        </div>

        <p className={styles.description}>{entity.description}</p>

        {entity.attributes.length > 0 ? (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Attributes</h3>
            <dl className={styles.attrList}>
              {entity.attributes.map((a) => (
                <div key={a.key} className={styles.attrRow}>
                  <dt className={styles.attrKey}>{a.key}</dt>
                  <dd className={styles.attrValue}>{a.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Relationships</h3>
          {rows.length === 0 ? (
            <p className={styles.empty}>No relationships.</p>
          ) : (
            <ul className={styles.relList}>
              {rows.map((r, i) => (
                <li key={`${r.relType}-${r.otherId}-${i}`} className={styles.relRow}>
                  <span className={styles.relType} style={{ color: r.color }}>
                    {r.relType}
                  </span>
                  <span className={styles.relArrow}>→</span>
                  <button
                    type="button"
                    className={styles.relTarget}
                    onClick={() => onSelect(r.otherId)}
                  >
                    {r.otherName}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}
