import type { GraphResponse } from '../model/types.js';
import { MAX_NEIGHBORHOOD_DISTANCE, type FilterState } from '../model/filters.js';
import styles from '../styles/FilterPanel.module.css';

interface FilterPanelProps {
  graph: GraphResponse;
  filters: FilterState;
  onChange: (next: FilterState) => void;
  hasSelection: boolean;
}

export function FilterPanel({ graph, filters, onChange, hasSelection }: FilterPanelProps) {
  const toggleInSet = (set: Set<string>, value: string): Set<string> => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  const setNeighborhood = (patch: Partial<FilterState['neighborhood']>) =>
    onChange({ ...filters, neighborhood: { ...filters.neighborhood, ...patch } });

  return (
    <aside className={styles.panel}>
      <h2 className={styles.title}>Filters</h2>

      {/* Neighborhood ------------------------------------------------ */}
      <section className={styles.section}>
        <label className={styles.toggleRow}>
          <input
            type="checkbox"
            checked={filters.neighborhood.enabled}
            disabled={!hasSelection}
            onChange={(e) => setNeighborhood({ enabled: e.target.checked })}
          />
          <span>Nearest neighbors only</span>
        </label>
        {!hasSelection ? (
          <p className={styles.hint}>Select an entity to use this filter.</p>
        ) : null}
        <div className={styles.sliderRow}>
          <input
            type="range"
            min={0}
            max={MAX_NEIGHBORHOOD_DISTANCE}
            step={1}
            value={filters.neighborhood.distance}
            disabled={!hasSelection || !filters.neighborhood.enabled}
            onChange={(e) => setNeighborhood({ distance: Number(e.target.value) })}
          />
          <span className={styles.sliderValue}>
            {filters.neighborhood.distance} hop
            {filters.neighborhood.distance === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      {/* Node type --------------------------------------------------- */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Node type</h3>
        {graph.nodeTypes.map((nt) => (
          <label key={nt.type} className={styles.checkRow}>
            <input
              type="checkbox"
              checked={filters.nodeTypes.has(nt.type)}
              onChange={() =>
                onChange({ ...filters, nodeTypes: toggleInSet(filters.nodeTypes, nt.type) })
              }
            />
            <span className={styles.swatch} style={{ background: nt.color.hex }} />
            <span>{nt.type}</span>
          </label>
        ))}
        <p className={styles.hint}>None selected = show all.</p>
      </section>

      {/* Relationship type ------------------------------------------- */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Relationship type</h3>
        {graph.relationshipTypes.map((rt) => (
          <label key={rt.type} className={styles.checkRow}>
            <input
              type="checkbox"
              checked={filters.relationshipTypes.has(rt.type)}
              onChange={() =>
                onChange({
                  ...filters,
                  relationshipTypes: toggleInSet(filters.relationshipTypes, rt.type),
                })
              }
            />
            <span className={styles.swatch} style={{ background: rt.color.hex }} />
            <span>{rt.type}</span>
          </label>
        ))}
        <p className={styles.hint}>None selected = show all.</p>
      </section>
    </aside>
  );
}
