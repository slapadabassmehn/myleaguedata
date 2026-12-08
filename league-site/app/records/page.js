import Link from 'next/link';
import { data, mName, fmt, player, typeLabel } from '@/lib/data';
import { CsvLink } from '@/components/ui';

export const metadata = { title: 'Record book' };

function GameTable({ title, rows, mode = 'score' }) {
  return (
    <div>
      <h3>{title}</h3>
      <div className="panel tight scroll">
        <table>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="muted" style={{ width: 28 }}>{i + 1}</td>
                <td>
                  <b>{mName(r.u)}</b> <span className="muted small">vs {mName(r.ou)}</span>
                  <div className="small"><Link href={`/seasons/${r.s}/week/${r.wk}#g${r.gid}`}>{r.s}, {r.type === 'reg' ? `week ${r.wk}` : typeLabel[r.type].toLowerCase()}</Link></div>
                </td>
                <td className="r num" style={{ fontSize: '1.4rem' }}>{mode === 'margin' ? `+${fmt(r.p - r.op)}` : fmt(r.p)}</td>
                <td className="r muted small" style={{ width: 70 }}>{mode === 'margin' ? `${fmt(r.p)}–${fmt(r.op)}` : `vs ${fmt(r.op)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SimpleTable({ title, rows, cols }) {
  return (
    <div>
      <h3>{title}</h3>
      <div className="panel tight scroll">
        <table>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="muted" style={{ width: 28 }}>{i + 1}</td>
                {cols.map((c, j) => <td key={j} className={c.r ? 'r' : ''}>{c.f(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Records() {
  const R = data.records;
  return (
    <>
      <div className="page-head">
        <h1>Record book</h1>
        <p className="lede">The best and worst of everything, across every season.</p>
      </div>
      <div className="section-head"><h2>Single games</h2><CsvLink file="games.csv" label="Every game CSV" /></div>
      <div className="grid-2">
        <GameTable title="Highest scores" rows={R.highScore} />
        <GameTable title="Lowest scores" rows={R.lowScore} />
        <GameTable title="Biggest blowouts" rows={R.blowouts} mode="margin" />
        <GameTable title="Closest games" rows={R.closest} mode="margin" />
        <GameTable title="Most points in a loss" rows={R.highLoss} />
        <GameTable title="Fewest points in a win" rows={R.lowWin} />
      </div>

      <section>
        <h2>Players</h2>
        <SimpleTable
          title="Best single-game performances"
          rows={R.playerGames}
          cols={[
            { f: (r) => <>{player(r.pid).n} <span className="muted small">{player(r.pid).pos}</span></> },
            { f: (r) => <span className="muted small">for {mName(r.u)}, <Link href={`/seasons/${r.s}/week/${r.wk}`}>{r.s} week {r.wk}</Link></span> },
            { r: true, f: (r) => <span className="num" style={{ fontSize: '1.4rem' }}>{fmt(r.pts)}</span> },
          ]}
        />
      </section>

      <section>
        <h2>Seasons</h2>
        <div className="grid-2">
          <SimpleTable title="Best regular seasons" rows={R.bestSeasons} cols={[
            { f: (r) => <><b>{mName(r.u)}</b> <Link className="muted small" href={`/seasons/${r.s}`}>{r.s}</Link></> },
            { r: true, f: (r) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ''}` }, { r: true, f: (r) => <span className="muted">{fmt(r.pf)} PF</span> },
          ]} />
          <SimpleTable title="Most points per game" rows={R.mostPf} cols={[
            { f: (r) => <><b>{mName(r.u)}</b> <Link className="muted small" href={`/seasons/${r.s}`}>{r.s}</Link></> },
            { r: true, f: (r) => <span className="num" style={{ fontSize: '1.3rem' }}>{fmt(r.ppg)}</span> },
          ]} />
          <SimpleTable title="Fewest points per game" rows={R.leastPf} cols={[
            { f: (r) => <><b>{mName(r.u)}</b> <Link className="muted small" href={`/seasons/${r.s}`}>{r.s}</Link></> },
            { r: true, f: (r) => <span className="num" style={{ fontSize: '1.3rem' }}>{fmt(r.ppg)}</span> },
          ]} />
          <SimpleTable title="Sharpest lineup setting (share of max points started)" rows={R.bestManaged} cols={[
            { f: (r) => <><b>{mName(r.u)}</b> <Link className="muted small" href={`/seasons/${r.s}`}>{r.s}</Link></> },
            { r: true, f: (r) => `${fmt(r.pct)}%` },
          ]} />
          <SimpleTable title="Sloppiest lineup setting" rows={R.worstManaged} cols={[
            { f: (r) => <><b>{mName(r.u)}</b> <Link className="muted small" href={`/seasons/${r.s}`}>{r.s}</Link></> },
            { r: true, f: (r) => `${fmt(r.pct)}%` },
          ]} />
        </div>
      </section>

      <section>
        <h2>Streaks</h2>
        <div className="grid-2">
          <SimpleTable title="Longest winning streaks" rows={R.winStreaks} cols={[
            { f: (r) => <b>{mName(r.u)}</b> }, { f: (r) => <span className="muted small">{r.from} to {r.to}</span> },
            { r: true, f: (r) => <span className="num" style={{ fontSize: '1.4rem' }}>{r.n}</span> },
          ]} />
          <SimpleTable title="Longest losing streaks" rows={R.lossStreaks} cols={[
            { f: (r) => <b>{mName(r.u)}</b> }, { f: (r) => <span className="muted small">{r.from} to {r.to}</span> },
            { r: true, f: (r) => <span className="num" style={{ fontSize: '1.4rem' }}>{r.n}</span> },
          ]} />
        </div>
        <p className="note">Streaks run across seasons and include playoff games but not consolation games.</p>
      </section>
    </>
  );
}
