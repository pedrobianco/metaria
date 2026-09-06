import type { Block } from '@metar/desktop/shared';

function BlockCard({ block }: { block: Block }) {
  return (
    <div className="metric-card">
      <p className="metric-label">{block.title}</p>
      {'primary' in block && <p className="metric-value">{block.primary}</p>}
      {'secondary' in block && block.secondary !== undefined && <p className="muted">{block.secondary}</p>}
      {'note' in block && <p className="muted">{block.note}</p>}
      {'layers' in block && (
        <ul className="layer-list">
          {block.layers.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {'items' in block && (
        <ul className="layer-list">
          {block.items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Blocks({ blocks }: { blocks: Block[] }) {
  if (blocks.length === 0) return null;
  return (
    <div className="blocks-grid">
      {blocks.map((b) => (
        <BlockCard key={b.id} block={b} />
      ))}
    </div>
  );
}
