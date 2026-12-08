'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const KINDS = [
  ['explosion', 'Big games that decided matchups'],
  ['bench', 'Points left on the bench'],
  ['revenge', 'Revenge games'],
  ['mvp', 'Title game MVPs'],
  ['fleece', 'Lopsided trades'],
  ['unlucky', 'Bad schedule luck'],
  ['lucky', 'Good schedule luck'],
];

export default function StoryBrowser({ stories, managers, seasons }) {
  const sp = useSearchParams();
  const [kind, setKind] = useState('');
  const [season, setSeason] = useState(sp.get('season') || '');
  const [who, setWho] = useState('');
  const [limit, setLimit] = useState(40);
  const list = useMemo(
    () => stories.filter((s) => (!kind || s.kind === kind) && (!season || String(s.s) === season) && (!who || s.uids?.includes(who))),
    [stories, kind, season, who],
  );
  const present = new Set(stories.map((s) => s.kind));
  return (
    <>
      <div className="filters">
        <label>Type
          <select value={kind} onChange={(e) => { setKind(e.target.value); setLimit(40); }}>
            <option value="">Everything</option>
            {KINDS.filter(([k]) => present.has(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>Season
          <select value={season} onChange={(e) => { setSeason(e.target.value); setLimit(40); }}>
            <option value="">All seasons</option>
            {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>Manager
          <select value={who} onChange={(e) => { setWho(e.target.value); setLimit(40); }}>
            <option value="">Everyone</option>
            {managers.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
          </select>
        </label>
        <span className="muted small" style={{ alignSelf: 'end', paddingBottom: 10 }}>{list.length} found, biggest first</span>
      </div>
      {list.length === 0 ? <div className="empty">Nothing matches. Try another season or manager.</div> : (
        <div className="stories">
          {list.slice(0, limit).map((st) => (
            <article className="story" key={st.id}>
              <div className="when"><b>{st.s}</b>{st.wk ? `Week ${st.wk}` : 'Season'}</div>
              <div>
                <h3>{st.title}</h3>
                <p>{st.text}</p>
                <div className="links">
                  {st.wk && st.gid != null ? <Link href={`/seasons/${st.s}/week/${st.wk}#g${st.gid}`}>See the box score</Link> : null}
                  {st.tradeId ? <Link href={`/trades/${st.tradeId}`}>See the trade</Link> : null}
                  {!st.wk && !st.tradeId ? <Link href={`/seasons/${st.s}`}>See the {st.s} season</Link> : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {list.length > limit && (
        <div style={{ marginTop: 20 }}><button type="button" className="btn" onClick={() => setLimit(limit + 40)}>Show 40 more</button></div>
      )}
    </>
  );
}
