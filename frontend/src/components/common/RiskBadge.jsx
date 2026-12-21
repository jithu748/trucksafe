import { riskLevel } from '../../config/risk.js';

/** @param {{level: string, size?: 'sm'|'md'}} props */
export default function RiskBadge({ level, size = 'md' }) {
  const metadata = riskLevel(level);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 font-semibold ${size === 'sm' ? 'py-0.5 text-xs' : 'py-1 text-sm'} ${metadata.name === 'Unknown' ? 'border-dashed' : 'border-transparent'}`}
      style={{ backgroundColor: metadata.color, color: metadata.textColor, borderColor: metadata.name === 'Unknown' ? '#6b7280' : undefined }}
    >
      {metadata.glyph === 'octagon' ? (
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
          <path d="M5 1h6l4 4v6l-4 4H5l-4-4V5z" />
          <path d="M7.25 4h1.5v5h-1.5zm0 6.25h1.5v1.5h-1.5z" fill="#fff" />
        </svg>
      ) : (
        <span aria-hidden="true" className="min-w-3 text-center">{metadata.glyph}</span>
      )}
      <span>{metadata.name}</span>
    </span>
  );
}
