// Small SVG chart of where a manager finished each season (1st at the top).
export default function FinishChart({ seasons, color }) {
  const pts = seasons.map((s) => ({ s: s.s, v: s.finish ?? s.seed, live: s.finish == null, of: s.of, champ: s.champ }));
  if (!pts.length) return null;
  const n = Math.max(...pts.map((p) => p.of));
  const W = Math.max(280, pts.length * 72), H = 200, pad = { l: 34, r: 16, t: 16, b: 28 };
  const x = (i) => pad.l + (pts.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (pts.length - 1));
  const y = (v) => pad.t + ((v - 1) * (H - pad.t - pad.b)) / Math.max(1, n - 1);
  const ticks = [1, Math.ceil(n / 2), n];
  return (
    <div className="scroll">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Finish by season">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{t}</text>
          </g>
        ))}
        <polyline fill="none" stroke={color} strokeWidth="2.5" points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} />
        {pts.map((p, i) => (
          <g key={p.s}>
            <circle cx={x(i)} cy={y(p.v)} r={p.champ ? 8 : 5} fill={p.champ ? 'var(--gold)' : p.live ? 'var(--panel)' : color} stroke={p.champ ? 'var(--gold)' : color} strokeWidth="2.5" />
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{p.s}</text>
            <title>{`${p.s}: ${p.live ? 'currently seeded' : 'finished'} ${p.v} of ${p.of}`}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}
