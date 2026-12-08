import Link from 'next/link';
import { notFound } from 'next/navigation';
import { data, season as getSeason, mName, teamName, fmt, player, weekLabel } from '@/lib/data';
import { Avatar } from '@/components/ui';

export function generateStaticParams() {
  const seen = new Set();
  return data.games
    .map((g) => ({ season: String(g.s), week: String(g.wk) }))
    .filter((p) => (seen.has(`${p.season}-${p.week}`) ? false : seen.add(`${p.season}-${p.week}`)));
}
export async function generateMetadata({ params }) {
  const { season, week } = await params;
  return { title: `${season} week ${week}` };
}

function Lineup({ lu, posList }) {
  if (!lu) return <div className="lineup muted">No lineup data.</div>;
  const maxSt = Math.max(...lu.st.map((x) => x[1]));
  return (
    <div className="lineup">
      <ul>
        {lu.st.map(([pid, pts], i) => (
          <li key={pid + i}>
            <span><span className="pos">{posList[i] === 'SUPER_FLEX' ? 'SF' : posList[i] || player(pid).pos}</span>{player(pid).n}</span>
            <span className={pts === maxSt && pts > 0 ? 'hot' : ''}>{fmt(pts)}</span>
          </li>
        ))}
      </ul>
      {lu.bn.length > 0 && (
        <ul className="bench" style={{ marginTop: 10 }}>
          {lu.bn.slice(0, 8).map(([pid, pts]) => (
            <li key={pid}><span><span className="pos">BN</span>{player(pid).n}</span><span>{fmt(pts)}</span></li>
          ))}
        </ul>
      )}
      <p className="note" style={{ margin: '8px 0 0' }}>Best possible lineup: {fmt(lu.opt)}</p>
    </div>
  );
}

export default async function WeekPage({ params }) {
  const { season: sp, week: wp } = await params;
  const s = getSeason(sp);
  const wk = +wp;
  if (!s) notFound();
  const games = data.games.filter((g) => g.s === s.season && g.wk === wk);
  if (!games.length) notFound();
  const lineups = data.lineups[`${s.season}-${wk}`] || {};
  const posList = data.league.rosterPositions.filter((p) => !['BN', 'IR', 'TAXI'].includes(p));
  const weeks = [...new Set(data.games.filter((g) => g.s === s.season).map((g) => g.wk))].sort((a, b) => a - b);
  const i = weeks.indexOf(wk);
  const stories = data.stories.filter((x) => x.s === s.season && x.wk === wk);
  const order = { final: 0, third: 1, playoff: 2, reg: 3, cons: 4 };
  games.sort((a, b) => order[a.type] - order[b.type]);
  const scores = Object.entries(lineups).sort((a, b) => b[1].pts - a[1].pts);

  return (
    <>
      <div className="page-head">
        <div className="crumbs"><Link href="/seasons">Seasons</Link> / <Link href={`/seasons/${s.season}`}>{s.season}</Link></div>
        <h1>{s.season}, week {wk}</h1>
        {scores.length > 0 && (
          <p className="lede">
            High score: {mName(scores[0][0])} with {fmt(scores[0][1].pts)}. Low score: {mName(scores.at(-1)[0])} with {fmt(scores.at(-1)[1].pts)}.
          </p>
        )}
        <div className="filters" style={{ marginTop: 16 }}>
          {i > 0 && <Link className="btn" href={`/seasons/${s.season}/week/${weeks[i - 1]}`}>Week {weeks[i - 1]}</Link>}
          {i < weeks.length - 1 && <Link className="btn" href={`/seasons/${s.season}/week/${weeks[i + 1]}`}>Week {weeks[i + 1]}</Link>}
        </div>
      </div>

      {stories.length > 0 && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <h3>What happened</h3>
          {stories.slice(0, 4).map((st) => <p key={st.id} style={{ margin: '6px 0' }}><b>{st.title}.</b> <span className="muted">{st.text}</span></p>)}
        </div>
      )}

      <div className="matchups">
        {games.map((g) => {
          const multi = g.wks && g.wks.length > 1;
          return (
            <article className="mu" key={g.id} id={`g${g.id}`}>
              <div className="mu-head">
                {[g.a, g.b].map((side, idx) => {
                  const won = g.w === side.u;
                  const el = (
                    <div key={side.u} className={`mu-side ${idx ? 'right' : ''}`}>
                      <Avatar uid={side.u} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <Link href={`/managers/${side.u}`} className="nm">{mName(side.u)}</Link>
                        <div className="tm">{teamName(g.s, side.u)}</div>
                        <div className={`score num ${g.w && !won ? 'lost' : ''}`}>{fmt(side.p)}</div>
                      </div>
                    </div>
                  );
                  return idx === 0 ? [el, <div className="mu-mid" key="mid">{weekLabel(g)}<br />by {fmt(g.margin)}</div>] : el;
                })}
              </div>
              {!multi && (
                <details>
                  <summary>Lineups</summary>
                  <div className="lineups">
                    <Lineup lu={lineups[g.a.u]} posList={posList} />
                    <Lineup lu={lineups[g.b.u]} posList={posList} />
                  </div>
                </details>
              )}
              {multi && <p className="note" style={{ padding: '0 20px 12px' }}>Two-week round, weeks {g.wks.join(' and ')} combined.</p>}
            </article>
          );
        })}
      </div>
    </>
  );
}
