import Link from 'next/link';
import { notFound } from 'next/navigation';
import { data, mgr, mName, record, pct, fmt, ordinal, player, managerColor, weekLabel } from '@/lib/data';
import { Avatar, Trophy, Who } from '@/components/ui';
import FinishChart from '@/components/FinishChart';
import TradeCard from '@/components/TradeCard';
import StoryList from '@/components/StoryList';

export function generateStaticParams() {
  return Object.keys(data.managers).map((id) => ({ id }));
}
export async function generateMetadata({ params }) {
  const { id } = await params;
  return { title: mgr(id).name };
}

export default async function ManagerPage({ params }) {
  const { id } = await params;
  const m = data.managers[id];
  if (!m) notFound();
  const myGames = data.games.filter((g) => g.a.u === id || g.b.u === id);
  const mine = (g) => (g.a.u === id ? g.a : g.b);
  const theirs = (g) => (g.a.u === id ? g.b : g.a);
  const best = [...myGames].sort((a, b) => mine(b).p - mine(a).p)[0];
  const worst = [...myGames].filter((g) => mine(g).p > 0).sort((a, b) => mine(a).p - mine(b).p)[0];
  const trades = data.trades.filter((t) => t.sides.some((s) => s.uid === id)).sort((a, b) => b.ts - a.ts);
  const stories = data.stories.filter((s) => s.uids?.includes(id)).slice(0, 6);
  const h2h = [...m.h2h].sort((a, b) => b.w + b.l + b.t - (a.w + a.l + a.t));
  const cur = m.seasons.at(-1);

  return (
    <>
      <div className="page-head">
        <div className="crumbs"><Link href="/managers">Managers</Link></div>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <Avatar uid={id} size={72} />
          <div>
            <h1>{m.name}</h1>
            <p className="muted" style={{ margin: '6px 0 0' }}>
              {cur.team}
              {m.teamNames.length > 1 && <> (formerly {m.teamNames.slice(0, -1).map((t) => t.team).reverse().filter((t) => t !== cur.team).join(', ')})</>}
            </p>
          </div>
        </div>
        <div className="stats">
          <div className="stat"><span className="v num">{record(m.reg)}</span><span className="k">Regular season</span></div>
          <div className="stat"><span className="v num">{record(m.playoffs)}</span><span className="k">Playoffs</span></div>
          <div className="stat"><span className="v num" style={{ color: m.titles.length ? 'var(--gold)' : undefined }}>{m.titles.length}</span><span className="k">{m.titles.length ? `Titles (${m.titles.join(', ')})` : 'Titles'}</span></div>
          <div className="stat"><span className="v num">{m.playoffApps}/{m.seasons.length}</span><span className="k">Playoff trips</span></div>
          <div className="stat"><span className="v num">{fmt(m.pf / Math.max(1, m.reg.w + m.reg.l + m.reg.t))}</span><span className="k">Points per game</span></div>
        </div>
      </div>

      <div className="grid-2">
        <section style={{ marginTop: 0 }}>
          <h2>Team history</h2>
          <FinishChart seasons={m.seasons} color={managerColor[id]} />
          <div className="panel tight scroll" style={{ marginTop: 12 }}>
            <table>
              <thead><tr><th>Season</th><th>Team name</th><th className="r">Record</th><th className="r">PF</th><th className="r">Finish</th></tr></thead>
              <tbody>
                {m.seasons.slice().reverse().map((s) => (
                  <tr key={s.s}>
                    <td><Link href={`/seasons/${s.s}`}>{s.s}</Link></td>
                    <td>{s.team}</td>
                    <td className="r">{record(s)}</td>
                    <td className="r">{fmt(s.pf)}</td>
                    <td className="r">{s.finish ? <>{ordinal(s.finish)} {s.champ && <Trophy />}</> : <span className="muted">Seed {s.seed}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ marginTop: 0 }}>
          <h2>Rivals</h2>
          <p className="muted small" style={{ marginTop: -6 }}>
            {m.nemesis && <>Nemesis: <Link href={`/h2h?a=${id}&b=${m.nemesis}`}>{mName(m.nemesis)}</Link>. </>}
            {m.victim && <>Favorite opponent: <Link href={`/h2h?a=${id}&b=${m.victim}`}>{mName(m.victim)}</Link>.</>}
          </p>
          <div className="panel tight scroll">
            <table>
              <thead><tr><th>Opponent</th><th className="r">Record</th><th className="r">Win %</th><th className="r">Avg margin</th></tr></thead>
              <tbody>
                {h2h.map((x) => {
                  const g = x.w + x.l + x.t;
                  const mg = (x.pf - x.pa) / Math.max(1, g);
                  return (
                    <tr key={x.opp}>
                      <td><Link href={`/h2h?a=${id}&b=${x.opp}`}>{mName(x.opp)}</Link></td>
                      <td className="r">{record(x)}</td>
                      <td className="r">{pct(x)}</td>
                      <td className="r" style={{ color: mg >= 0 ? 'var(--field)' : 'var(--loss)' }}>{mg >= 0 ? '+' : ''}{fmt(mg)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid-2">
        <section>
          <h2>Franchise players</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Most points scored while in {m.name}’s starting lineup.</p>
          <div className="panel tight scroll">
            <table>
              <thead><tr><th>Player</th><th className="r">Starts</th><th className="r">Points</th></tr></thead>
              <tbody>
                {m.topPlayers.map((p) => (
                  <tr key={p.pid}>
                    <td>{player(p.pid).n} <span className="muted small">{player(p.pid).pos}, {p.seasons.length > 1 ? `${p.seasons[0]}–${p.seasons.at(-1)}` : p.seasons[0]}</span></td>
                    <td className="r">{p.starts}</td>
                    <td className="r">{fmt(p.pts, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2>Highs and lows</h2>
          <div className="panel">
            {best && <p style={{ marginTop: 0 }}><b>Best game:</b> {fmt(mine(best).p)} against {mName(theirs(best).u)}, <Link href={`/seasons/${best.s}/week/${best.wk}#g${best.id}`}>{best.s} {weekLabel(best).toLowerCase()}</Link>.</p>}
            {worst && <p><b>Worst game:</b> {fmt(mine(worst).p)} against {mName(theirs(worst).u)}, <Link href={`/seasons/${worst.s}/week/${worst.wk}#g${worst.id}`}>{worst.s} {weekLabel(worst).toLowerCase()}</Link>.</p>}
            <p style={{ marginBottom: 0 }}>
              <b>Trading:</b> {m.trades} trade{m.trades === 1 ? '' : 's'}, won {m.tradeWins} and lost {m.tradeLosses} in hindsight.
              Net {m.tradeNet >= 0 ? '+' : ''}{fmt(m.tradeNet, 0)} starting points versus trade partners.
            </p>
          </div>
        </section>
      </div>

      {stories.length > 0 && (
        <section>
          <h2>Storylines</h2>
          <StoryList stories={stories} />
        </section>
      )}

      {trades.length > 0 && (
        <section>
          <h2>Trades</h2>
          <div className="trade-list">{trades.map((t) => <TradeCard key={t.id} t={t} />)}</div>
        </section>
      )}
    </>
  );
}
