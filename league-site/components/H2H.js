'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

const TYPE = { reg: 'Week', playoff: 'Playoffs', final: 'Championship', third: '3rd place', cons: 'Consolation' };
const f1 = (n) => Number(n).toFixed(1);

function Face({ m, size = 56 }) {
  if (m.avatar) return <img className="avatar" src={m.avatar} alt="" width={size} height={size} style={{ width: size, height: size, background: m.color }} />;
  return <span className="avatar" style={{ width: size, height: size, background: m.color, fontSize: size * 0.4 }}>{m.name[0].toUpperCase()}</span>;
}

export default function H2H({ managers, games, teams }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const a = sp.get('a') || managers[0]?.uid;
  const b = sp.get('b') || managers.find((m) => m.uid !== a)?.uid;
  const [scope, setScope] = [sp.get('scope') || 'all', (v) => set({ scope: v })];
  const byId = Object.fromEntries(managers.map((m) => [m.uid, m]));

  function set(next) {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(next)) q.set(k, v);
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  }

  const list = useMemo(() => {
    return games
      .filter((g) => (g.a === a && g.b === b) || (g.a === b && g.b === a))
      .filter((g) => scope === 'all' || (scope === 'reg' ? g.t === 'reg' : g.t !== 'reg' && g.t !== 'cons'))
      .map((g) => {
        const flip = g.a !== a;
        return { ...g, my: flip ? g.bp : g.ap, their: flip ? g.ap : g.bp };
      })
      .sort((x, y) => y.s - x.s || y.wk - x.wk);
  }, [games, a, b, scope]);

  const A = byId[a], B = byId[b];
  const wA = list.filter((g) => g.w === a).length;
  const wB = list.filter((g) => g.w === b).length;
  const ties = list.filter((g) => !g.w).length;
  const ptsA = list.reduce((s, g) => s + g.my, 0);
  const ptsB = list.reduce((s, g) => s + g.their, 0);
  const bigA = [...list].filter((g) => g.w === a).sort((x, y) => y.my - y.their - (x.my - x.their))[0];
  const bigB = [...list].filter((g) => g.w === b).sort((x, y) => y.their - y.my - (x.their - x.my))[0];
  // current streak
  let streak = null;
  for (const g of list) {
    if (!g.w) break;
    if (!streak) streak = { u: g.w, n: 1 };
    else if (streak.u === g.w) streak.n++;
    else break;
  }
  const playoffMeetings = list.filter((g) => g.t !== 'reg' && g.t !== 'cons');

  const csv = () => {
    const rows = [['season', 'week', 'type', A?.name, B?.name, 'winner'], ...list.map((g) => [g.s, g.wk, TYPE[g.t], g.my, g.their, g.w ? byId[g.w].name : 'tie'])];
    const text = rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const el = document.createElement('a');
    el.href = url;
    el.download = `h2h-${A?.name}-vs-${B?.name}.csv`;
    el.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="filters">
        <label>Manager
          <select value={a} onChange={(e) => set({ a: e.target.value })}>
            {managers.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
          </select>
        </label>
        <label>Opponent
          <select value={b} onChange={(e) => set({ b: e.target.value })}>
            {managers.filter((m) => m.uid !== a).map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
          </select>
        </label>
        <label>Games
          <span className="seg" role="group" aria-label="Which games">
            {[['all', 'All'], ['reg', 'Regular season'], ['post', 'Playoffs']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={scope === k} onClick={() => setScope(k)}>{l}</button>
            ))}
          </span>
        </label>
      </div>

      {A && B && (
        <>
          <div className="versus">
            <div className="side">
              <Face m={A} />
              <Link className="nm" href={`/managers/${A.uid}`}>{A.name}</Link>
              <span className="big num" style={{ color: wA > wB ? 'var(--field)' : undefined }}>{wA}</span>
            </div>
            <div className="dash num">–</div>
            <div className="side right">
              <Face m={B} />
              <Link className="nm" href={`/managers/${B.uid}`}>{B.name}</Link>
              <span className="big num" style={{ color: wB > wA ? 'var(--field)' : undefined }}>{wB}</span>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="empty">{A.name} and {B.name} haven’t played each other{scope !== 'all' ? ' in these games' : ''} yet.</div>
          ) : (
            <>
              <div className="stats" style={{ marginTop: 0 }}>
                <div className="stat"><span className="v num">{list.length}</span><span className="k">Meetings{ties ? `, ${ties} tied` : ''}</span></div>
                <div className="stat"><span className="v num">{f1(ptsA / list.length)}</span><span className="k">{A.name} per game</span></div>
                <div className="stat"><span className="v num">{f1(ptsB / list.length)}</span><span className="k">{B.name} per game</span></div>
                <div className="stat"><span className="v num">{playoffMeetings.length}</span><span className="k">Playoff meetings</span></div>
                {streak && <div className="stat"><span className="v num">{streak.n}</span><span className="k">Straight wins for {byId[streak.u].name}</span></div>}
              </div>

              <div className="grid-2" style={{ marginTop: 28 }}>
                {[[A, bigA, 'my', 'their'], [B, bigB, 'their', 'my']].map(([M, g, me, op]) => (
                  <div className="panel" key={M.uid}>
                    <h3>{M.name}’s biggest win</h3>
                    {g ? (
                      <p style={{ margin: 0 }}>
                        <span className="num" style={{ fontSize: '2rem' }}>{f1(g[me])}–{f1(g[op])}</span><br />
                        <Link href={`/seasons/${g.s}/week/${g.wk}#g${g.id}`}>{g.s}, {g.t === 'reg' ? `week ${g.wk}` : TYPE[g.t].toLowerCase()}</Link>
                      </p>
                    ) : <p className="muted" style={{ margin: 0 }}>Hasn’t beaten {M.uid === A.uid ? B.name : A.name} yet.</p>}
                  </div>
                ))}
              </div>

              <section>
                <div className="section-head">
                  <h2>Every meeting</h2>
                  <button type="button" className="btn" onClick={csv}>Download CSV</button>
                </div>
                <div className="panel tight scroll">
                  <table>
                    <thead><tr><th>Season</th><th>Game</th><th>{A.name}’s team</th><th className="r">{A.name}</th><th className="r">{B.name}</th><th>Winner</th></tr></thead>
                    <tbody>
                      {list.map((g) => (
                        <tr key={g.id}>
                          <td>{g.s}</td>
                          <td><Link href={`/seasons/${g.s}/week/${g.wk}#g${g.id}`}>{g.t === 'reg' ? `Week ${g.wk}` : TYPE[g.t]}</Link></td>
                          <td className="muted small">{teams[`${g.s}-${a}`]}</td>
                          <td className="r num" style={{ fontSize: '1.2rem', color: g.w === a ? 'var(--field)' : undefined }}>{f1(g.my)}</td>
                          <td className="r num" style={{ fontSize: '1.2rem', color: g.w === b ? 'var(--field)' : undefined }}>{f1(g.their)}</td>
                          <td>{g.w ? byId[g.w].name : 'Tie'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
