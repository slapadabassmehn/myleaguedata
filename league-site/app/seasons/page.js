import Link from 'next/link';
import { data, mName, teamName, fmt, record } from '@/lib/data';
import { Who, CsvLink } from '@/components/ui';

export const metadata = { title: 'Seasons' };

export default function Seasons() {
  const seasons = [...data.seasons].reverse();
  return (
    <>
      <div className="page-head">
        <h1>Seasons</h1>
        <p className="lede">Every year of the league: who won, who finished last, and who scored the most.</p>
      </div>
      <div className="section-head">
        <span />
        <CsvLink file="standings.csv" label="All standings CSV" />
      </div>
      <div className="panel tight scroll">
        <table>
          <thead>
            <tr>
              <th>Season</th><th>Champion</th><th>Runner-up</th><th>Best record</th><th>Most points</th><th>Last place</th>
            </tr>
          </thead>
          <tbody>
            {seasons.map((s) => {
              const best = s.standings[0];
              const most = [...s.standings].sort((a, b) => b.pf - a.pf)[0];
              const last = s.champion ? s.standings.find((r) => r.finish === s.standings.length) : s.standings.at(-1);
              return (
                <tr key={s.season}>
                  <td><Link href={`/seasons/${s.season}`} className="num" style={{ fontSize: '1.6rem' }}>{s.season}</Link>
                    {!s.champion && <div className="muted small">{s.lastComplete ? `In progress, wk ${s.lastComplete}` : 'Not started'}</div>}
                  </td>
                  <td>{s.champion ? <Who uid={s.champion} s={s.season} size={28} /> : <span className="muted">TBD</span>}</td>
                  <td>{s.runnerUp ? <Who uid={s.runnerUp} s={s.season} size={28} /> : <span className="muted">TBD</span>}</td>
                  <td>{best ? <>{mName(best.uid)} <span className="muted">{record(best)}</span></> : '—'}</td>
                  <td>{most ? <>{mName(most.uid)} <span className="muted">{fmt(most.pf)}</span></> : '—'}</td>
                  <td>{last ? mName(last.uid) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
