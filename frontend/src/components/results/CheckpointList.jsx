import CheckpointRow from './CheckpointRow.jsx';
import CheckpointDetail from './CheckpointDetail.jsx';

/** @param {{route: object|null, selectedIndex: number|null, onSelect: (index:number)=>void, loadLb: number}} props */
export default function CheckpointList({ route, selectedIndex, onSelect, loadLb }) {
  if (!route) return <p className="text-sm text-slate-600">Checkpoint details are unavailable until weather analysis completes.</p>;
  const checkpoints = [...(route.checkpoints ?? [])].sort((left, right) => left.index - right.index);
  const selectedCheckpoint = checkpoints.find((checkpoint) => checkpoint.index === selectedIndex) ?? null;

  return (
    <section className="space-y-3" aria-label="Selected route checkpoints">
      {checkpoints.length ? (
        <ol className="space-y-2">
          {checkpoints.map((checkpoint) => (
            <CheckpointRow
              key={checkpoint.index}
              checkpoint={checkpoint}
              selected={checkpoint.index === selectedIndex}
              onSelect={() => onSelect(checkpoint.index)}
            />
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">No checkpoints were returned for this route.</p>
      )}
      {selectedCheckpoint && <CheckpointDetail checkpoint={selectedCheckpoint} loadLb={loadLb} />}
    </section>
  );
}
