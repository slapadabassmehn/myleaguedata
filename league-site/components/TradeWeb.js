// Server-rendered SVG tree: trade -> each manager's haul -> what every piece became.
import { mName, managerColor, player, fmt } from '@/lib/data';

const W = 236, H = 60, GX = 56, GY = 12;
const clip = (s, n = 30) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function toView(node) {
  const kids = (node.children || []).map(toView);
  let title = node.label;
  let sub = '';
  let val = null;
  if (node.kind === 'player') {
    title = `${node.label}${player(node.pid).pos ? ` (${player(node.pid).pos})` : ''}`;
    val = node.own;
    sub = node.via ? `${node.via}, ${node.starts} starts` : node.weeks ? `${node.starts} starts in ${node.weeks} wks` : '';
  }
  if (node.kind === 'pick') sub = 'Draft pick';
  if (node.kind === 'faab') sub = 'Waiver budget';
  const out = node.outcome;
  const outcome = out ? (out.type === 'traded' ? `${out.text}, ${out.s} wk ${out.wk}` : out.text) : '';
  return { title, sub, val, outcome, traded: out?.type === 'traded', dup: out?.dup, href: out?.type === 'traded' ? `/trades/${out.tradeId}` : null, uid: node.uid, children: kids };
}

function layout(root) {
  let leaf = 0;
  const nodes = [], edges = [];
  const walk = (n, depth, parent) => {
    n.x = depth * (W + GX);
    if (!n.children.length) { n.y = leaf * (H + GY); leaf++; }
    else {
      n.children.forEach((c) => walk(c, depth + 1, n));
      n.y = (n.children[0].y + n.children.at(-1).y) / 2;
    }
    nodes.push(n);
    if (parent) edges.push([parent, n]);
  };
  walk(root, 0, null);
  return { nodes, edges, height: Math.max(1, leaf) * (H + GY), width: (Math.max(...nodes.map((n) => n.x)) + W) };
}

export default function TradeWeb({ trade, tree }) {
  const root = {
    title: `${trade.s} trade`, sub: `Week ${trade.wk}`, val: null, outcome: '', uid: null, root: true,
    children: tree.map((side) => {
      const r = trade.result.find((x) => x.uid === side.uid);
      return {
        title: `${mName(side.uid)} got`, sub: `Grade ${r.gradeLater}, everything included`, val: side.total, outcome: '', uid: side.uid, side: true,
        children: side.nodes.map(toView),
      };
    }),
  };
  const { nodes, edges, height, width } = layout(root);
  const pad = 16;
  return (
    <>
      <div className="legend">
        {tree.map((s) => <span key={s.uid}><i style={{ background: managerColor[s.uid] }} />{mName(s.uid)}’s side</span>)}
        <span><i style={{ border: '1.5px dashed var(--muted)' }} />Later traded away (click to follow)</span>
      </div>
      <div className="web-wrap">
        <svg width={width + pad * 2} height={height + pad * 2} viewBox={`${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`} role="img" aria-label="Trade web">
          {edges.map(([a, b], i) => (
            <path key={i} d={`M${a.x + W},${a.y + H / 2} C${a.x + W + GX / 2},${a.y + H / 2} ${b.x - GX / 2},${b.y + H / 2} ${b.x},${b.y + H / 2}`}
              fill="none" stroke={managerColor[b.uid] || 'var(--chalk)'} strokeWidth={b.side ? 3 : 2} opacity="0.75" />
          ))}
          {nodes.map((n, i) => {
            const color = n.uid ? managerColor[n.uid] : 'var(--ink)';
            const body = (
              <g transform={`translate(${n.x},${n.y})`}>
                <rect width={W} height={H} rx="8" style={n.root || n.side ? { fill: color, stroke: color } : undefined} />
                {!n.root && !n.side && <rect width="4" height={H} rx="2" style={{ fill: color, stroke: 'none' }} />}
                <text x="14" y="22" style={n.root || n.side ? { fill: '#fff', fontWeight: 700 } : { fontWeight: 600 }}>{clip(n.title, n.val != null ? 24 : 32)}</text>
                <text x="14" y="38" className="sub" style={n.root || n.side ? { fill: '#ffffffcc' } : undefined}>{clip(n.sub, 34)}</text>
                {n.outcome && <text x="14" y="53" className="sub" style={{ fill: n.traded ? color : undefined }}>{clip(n.outcome + (n.dup ? ' (see above)' : ''), 36)}</text>}
                {n.val != null && <text x={W - 12} y="26" textAnchor="end" className="val" style={n.side ? { fill: '#fff' } : undefined}>{fmt(n.val, 0)}</text>}
                {n.val != null && <text x={W - 12} y="40" textAnchor="end" className="sub" style={n.side ? { fill: '#ffffffcc' } : undefined}>pts</text>}
              </g>
            );
            return (
              <g key={i} className={`web-node ${n.traded ? 'traded' : ''}`}>
                {n.href ? <a href={n.href}>{body}<title>{`${n.title}: ${n.outcome}. Open that trade.`}</title></a> : body}
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
}
