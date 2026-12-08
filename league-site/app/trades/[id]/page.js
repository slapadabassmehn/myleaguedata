import Link from 'next/link';
import { notFound } from 'next/navigation';
import { data, trade as getTrade, mName, fmt, tradeDate, player } from '@/lib/data';
import { Grade, Avatar } from '@/components/ui';
import TradeWeb from '@/components/TradeWeb';
import TradeCard from '@/components/TradeCard';

export function generateStaticParams() {
  return data.trades.map((t) => ({ id: t.id }));
}
export async function generateMetadata({ params }) {
  const { id } = await params;
  const t = getTrade(id);
  return { title: t ? `Trade: ${t.sides.map((s) => mName(s.uid)).join(' and ')} (${t.s})` : 'Trade' };
}

export default async function TradePage({ params }) {
  const { id } = await params;
  const t = getTrade(id);
  if (!t) notFound();
  const tree = data.trees[id];
  const earlier = data.trades.filter((x) => x.ts < t.ts && data.trees[x.id] && JSON.stringify(data.trees[x.id]).includes(`"tradeId":"${id}"`));
  const verdict = (() => {
    if (!t.winnerLater) return 'Too early to call. Not enough games have been played since this trade.';
    const w = t.result.find((r) => r.uid === t.winnerLater);
    const others = t.result.filter((r) => r.uid !== t.winnerLater);
    const sameNow = t.winnerNow === t.winnerLater;
    return `${mName(t.winnerLater)} won this one in hindsight by ${fmt(t.marginLater, 0)} starting points${others.length === 1 ? ` over ${mName(others[0].uid)}` : ''}.` +
      (t.winnerNow ? (sameNow ? ' They also won it that season.' : ` But ${mName(t.winnerNow)} got more out of it that season.`) : '') +
      (w.pending ? ' Some picks haven’t been used yet, so this can still change.' : '');
  })();

  return (
    <>
      <div className="page-head">
        <div className="crumbs"><Link href="/trades">Trades</Link> / <Link href={`/seasons/${t.s}`}>{t.s}</Link></div>
        <h1>{t.sides.map((s) => mName(s.uid)).join(' and ')}</h1>
        <p className="lede">Traded {tradeDate(t)}, week {t.wk} of the {t.s} season. {verdict}</p>
      </div>

      <TradeCard t={t} />

      <div className="grid-3" style={{ marginTop: 24 }}>
        {t.result.map((r) => (
          <div className="panel" key={r.uid}>
            <div className="who" style={{ marginBottom: 12 }}><Avatar uid={r.uid} size={28} /><b>{mName(r.uid)}</b></div>
            <table>
              <tbody>
                <tr><td>Win-now grade</td><td className="r"><Grade g={r.gradeNow} /></td></tr>
                <tr><td className="muted small">Starting points in {t.windowSeason ?? t.s}</td><td className="r">{fmt(r.now)}</td></tr>
                <tr><td className="muted small">Wins those points decided</td><td className="r">{r.decisive}</td></tr>
                <tr><td>Hindsight grade</td><td className="r"><Grade g={r.gradeLater} /></td></tr>
                <tr><td className="muted small">Points from what they received</td><td className="r">{fmt(r.direct)}</td></tr>
                <tr><td className="muted small">Including everything it turned into</td><td className="r">{fmt(r.total)}{r.pending ? '*' : ''}</td></tr>
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <section>
        <h2>The trade web</h2>
        <p className="muted" style={{ marginTop: -4 }}>
          Start on the left and follow each piece. Picks show who they were used on, and anything flipped in a later trade branches into what came back.
          Numbers are starting points scored for that manager.
        </p>
        <TradeWeb trade={t} tree={tree} />
      </section>

      {earlier.length > 0 && (
        <section>
          <h2>How this trade started</h2>
          <p className="muted" style={{ marginTop: -4 }}>This trade is a branch of an earlier trade web.</p>
          <ul>
            {earlier.map((x) => (
              <li key={x.id}><Link href={`/trades/${x.id}`}>{x.sides.map((s) => mName(s.uid)).join(' and ')}, {tradeDate(x)}</Link></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
