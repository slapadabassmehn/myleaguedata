'use client';
import { useState, useMemo } from 'react';

export default function TradeBrowser({ items, cards, managers, seasons }) {
  const [who, setWho] = useState('');
  const [season, setSeason] = useState('');
  const [sort, setSort] = useState('new');
  const list = useMemo(() => {
    const l = items.filter((t) => (!who || t.uids.includes(who)) && (!season || String(t.s) === season));
    const by = {
      new: (a, b) => b.ts - a.ts,
      later: (a, b) => b.marginLater - a.marginLater,
      now: (a, b) => b.marginNow - a.marginNow,
      web: (a, b) => b.treeTrades - a.treeTrades || b.ts - a.ts,
    }[sort];
    return [...l].sort(by);
  }, [items, who, season, sort]);
  return (
    <>
      <div className="filters">
        <label>Manager
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {managers.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
          </select>
        </label>
        <label>Season
          <select value={season} onChange={(e) => setSeason(e.target.value)}>
            <option value="">All seasons</option>
            {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="new">Newest first</option>
            <option value="later">Most lopsided in hindsight</option>
            <option value="now">Most lopsided that season</option>
            <option value="web">Biggest trade webs</option>
          </select>
        </label>
        <span className="muted small" style={{ alignSelf: 'end', paddingBottom: 10 }}>{list.length} trade{list.length === 1 ? '' : 's'}</span>
      </div>
      <div className="trade-list">
        {list.length ? list.map((t) => <div key={t.id}>{cards[t.id]}</div>) : <div className="empty">No trades match. Try a different manager or season.</div>}
      </div>
    </>
  );
}
