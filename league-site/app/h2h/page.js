import { Suspense } from 'react';
import { data, managerList, managerColor, avatarUrl, teamName } from '@/lib/data';
import H2H from '@/components/H2H';
import { CsvLink } from '@/components/ui';

export const metadata = { title: 'Head to head' };

export default function H2HPage() {
  const managers = managerList.map((m) => ({ uid: m.uid, name: m.name, avatar: avatarUrl(m.avatar), color: managerColor[m.uid], team: m.seasons.at(-1)?.team }));
  const games = data.games.map((g) => ({ id: g.id, s: g.s, wk: g.wk, t: g.type, a: g.a.u, ap: g.a.p, b: g.b.u, bp: g.b.p, w: g.w }));
  const teams = {};
  for (const s of data.seasons) for (const r of s.standings) teams[`${s.season}-${r.uid}`] = r.team;
  return (
    <>
      <div className="page-head">
        <h1>Head to head</h1>
        <p className="lede">Pick two managers to see every time they’ve played, including the playoffs.</p>
      </div>
      <Suspense fallback={<div className="empty">Loading…</div>}>
        <H2H managers={managers} games={games} teams={teams} />
      </Suspense>
      <div className="filters" style={{ marginTop: 32 }}>
        <CsvLink file="head-to-head.csv" label="Every matchup record CSV" />
        <CsvLink file="games.csv" label="Every game CSV" />
      </div>
    </>
  );
}
