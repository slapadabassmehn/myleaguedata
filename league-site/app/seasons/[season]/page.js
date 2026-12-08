import Link from 'next/link';
import { notFound } from 'next/navigation';
import { data, season as getSeason, mName, teamName, fmt, record, ordinal, player, pct } from '@/lib/data';
import { Who, Trophy, CsvLink } from '@/components/ui';
import StoryList from '@/components/StoryList';
import TradeCard from '@/components/TradeCard';

export function generateStaticParams() {
  return data.seasons.map((s) => ({ season: String(s.season) }));
}
export async function generateMetadata({ params }) {
  const { season } = await params;
  return { title: `${season} season` };
}

function Bracket({ s, matches, games }) {
  if (!matches.length) return null;
  const rounds = [...new Set(matches.map((m) => m.r))].sort((a, b) => a - b);
  const maxR = rounds.at(-1);
  const name = (r) => (r === maxR ? 'Finals' : r === maxR - 1 ? 'Semifinals' : `Round ${r}`);
  const score = (m, uid) => {
    const g = games.find((g) => g.s === s && g.round === m.r && ((g.a.u === m.t1 && g.b.u === m.t2) || (g.a.u === m.t2 && g.b.u === m.t1)));
    if (!g) return '';
    return fmt(g.a.u === uid ? g.a.p : g.b.p);
  };
  return (
    <div className="bracket">
      {rounds.map((r) => (
        <div className="round" key={r}>
          <h3>{name(r)}</h3>
          {matches.filter((m) => m.r === r).map((m) => (
            <div className="bm" key={m.m}>
              {m.p ? <div className="tag">{m.p === 1 ? 'Championship' : `${ordinal(m.p)} place`}</div> : null}
              {[m.t1, m.t2].map((u, i) => (
                <div key={i} className={`row ${m.w && m.w === u ? 'w' : ''}`}>
                  <span>{u ? mName(u) : 'TBD'}{m.p === 1 && m.w === u ? <> <Trophy /></> : null}</span>
                  <span className="num">{u ? score(m, u) : ''}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default async function SeasonPage({ params }) {
  const { season: sp } = await params;
  const s = getSeason(sp);
  if (!s) notFound();
  const weeks = [...new Set(data.games.filter((g) => g.s === s.season).map((g) => g.wk))].sort((a, b) => a - b);
  const stories = data.stories.filter((x) => x.s === s.season).slice(0, 8);
  const trades = data.trades.filter((t) => t.s === s.season).sort((a, b) => b.ts - a.ts);
  const draft = s.draft;
  const slots = draft ? Math.max(...draft.picks.map((p) => p.slot || 0)) : 0;

  return (
    <>
      <div className="page-head">
        <div className="crumbs"><Link href="/seasons">Seasons</Link></div>
        <h1>{s.season} season</h1>
        <p className="lede">
          {s.champion
            ? <>{mName(s.champion)} won it all as {teamName(s.season, s.champion)}, beating {mName(s.runnerUp)} in the final.</>
            : s.lastComplete ? <>In progress. Results through week {s.lastComplete}.</> : <>This season hasn’t started yet.</>}
        </p>
      </div>

      <section style={{ marginTop: 0 }}>
        <div className="section-head">
          <h2>Standings</h2>
          <CsvLink file="standings.csv" />
        </div>
        <div className="panel tight scroll">
          <table>
            <thead>
              <tr>
                <th>{s.champion ? 'Finish' : 'Seed'}</th><th>Team</th><th className="r">Record</th><th className="r">PF</th><th className="r">PA</th>
                <th className="r" title="Points if the best possible lineup had been set every week">Max PF</th>
                <th className="r" title="Share of max points actually started">Lineup IQ</th>
                <th className="r" title="Record if you played every team every week">All-play</th>
              </tr>
            </thead>
            <tbody>
              {s.standings.slice().sort((a, b) => (a.finish ?? a.seed) - (b.finish ?? b.seed)).map((r) => (
                <tr key={r.uid}>
                  <td>{r.finish ? <>{ordinal(r.finish)} {r.finish === 1 && <Trophy />}</> : r.seed}
                    {r.finish && <div className="muted small">Seed {r.seed}</div>}
                  </td>
                  <td><Who uid={r.uid} s={s.season} size={28} /></td>
                  <td className="r">{record(r)}{r.playoffs && !s.champion ? <span className="chip win" style={{ marginLeft: 6 }}>Playoff spot</span> : null}</td>
                  <td className="r">{fmt(r.pf)}</td>
                  <td className="r">{fmt(r.pa)}</td>
                  <td className="r muted">{fmt(r.maxPf)}</td>
                  <td className="r">{r.maxPf ? `${((r.pf / r.maxPf) * 100).toFixed(1)}%` : '—'}</td>
                  <td className="r">{r.apW}–{r.apL} <span className="muted small">{pct({ w: r.apW, l: r.apL })}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {s.median && <p className="note">This season had a game against the league median each week, so records include those results.</p>}
      </section>

      {s.bracket.winners.length > 0 && (
        <section>
          <h2>Playoffs</h2>
          <Bracket s={s.season} matches={s.bracket.winners} games={data.games} />
          {s.bracket.losers.length > 0 && (
            <>
              <h3 style={{ marginTop: 28 }}>Consolation bracket</h3>
              <Bracket s={s.season} matches={s.bracket.losers} games={data.games} />
            </>
          )}
        </section>
      )}

      <section>
        <h2>Week by week</h2>
        {weeks.length ? (
          <div className="filters">
            {weeks.map((w) => (
              <Link key={w} className="btn" href={`/seasons/${s.season}/week/${w}`}>
                {w >= (s.playoffStart || 99) ? `Wk ${w} playoffs` : `Week ${w}`}
              </Link>
            ))}
          </div>
        ) : <div className="empty">No games played yet.</div>}
      </section>

      {stories.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Storylines from {s.season}</h2>
            <Link className="small" href={`/storylines?season=${s.season}`}>All {s.season} storylines</Link>
          </div>
          <StoryList stories={stories} />
        </section>
      )}

      {draft && (
        <section>
          <h2>{s.season} draft</h2>
          <p className="note">Gold edges mark picks made by someone other than the original owner, meaning the pick was traded.</p>
          <div className="scroll">
            <div className="board" style={{ gridTemplateColumns: `48px repeat(${slots}, minmax(96px, 1fr))` }}>
              {Array.from({ length: draft.rounds }, (_, i) => i + 1).map((rd) => (
                <div key={rd} style={{ display: 'contents' }}>
                  <div className="muted small" style={{ alignSelf: 'center' }}>Rd {rd}</div>
                  {draft.picks.filter((p) => p.rd === rd).sort((a, b) => a.slot - b.slot).map((p) => {
                    const pl = player(p.pid);
                    const traded = p.orig && p.orig !== p.u;
                    return (
                      <div key={p.no} className={`pick pos-${pl.pos} ${traded ? 'traded' : ''}`} title={traded ? `Originally ${mName(p.orig)}'s pick` : undefined}>
                        <span className="pn">{rd}.{String(p.slot).padStart(2, '0')}</span>
                        <b>{pl.n}</b>
                        <span className="muted">{mName(p.u)}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {trades.length > 0 && (
        <section>
          <h2>Trades made in {s.season}</h2>
          <div className="trade-list">{trades.map((t) => <TradeCard key={t.id} t={t} />)}</div>
        </section>
      )}
    </>
  );
}
