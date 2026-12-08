import Link from 'next/link';
import { managerList, record, pct, fmt, teamName } from '@/lib/data';
import { Who, Trophy, CsvLink } from '@/components/ui';

export const metadata = { title: 'Managers' };

export default function Managers() {
  const list = [...managerList].sort((a, b) => b.titles.length - a.titles.length || (b.reg.w / Math.max(1, b.reg.w + b.reg.l)) - (a.reg.w / Math.max(1, a.reg.w + a.reg.l)));
  return (
    <>
      <div className="page-head">
        <h1>Managers</h1>
        <p className="lede">Everyone who has run a team in the league, with their Sleeper username and every team name they’ve used.</p>
      </div>
      <div className="section-head"><span /><CsvLink file="managers.csv" /></div>
      <div className="panel tight scroll">
        <table>
          <thead>
            <tr>
              <th>Manager</th><th>Team names</th><th className="r">Seasons</th><th className="r">Record</th><th className="r">Win %</th>
              <th className="r">Playoffs</th><th className="r">Titles</th><th className="r">Trades</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => {
              const last = m.seasons.at(-1);
              return (
                <tr key={m.uid}>
                  <td><Who uid={m.uid} sub={`@${m.name}`} /></td>
                  <td className="small">
                    {m.teamNames.slice().reverse().map((t, i) => (
                      <div key={i} className={i ? 'muted' : ''}>{t.team} <span className="muted">{t.from === t.to ? t.from : `${t.from}–${t.to}`}</span></div>
                    ))}
                  </td>
                  <td className="r">{m.seasons.length}</td>
                  <td className="r">{record(m.reg)}</td>
                  <td className="r">{pct(m.reg)}</td>
                  <td className="r">{m.playoffApps}</td>
                  <td className="r">{m.titles.length ? <>{m.titles.length} <Trophy /></> : '0'}</td>
                  <td className="r">{m.trades}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
