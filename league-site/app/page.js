import Link from 'next/link';
import { data, league, latestSeason, mName, teamName, record, fmt, ordinal } from '@/lib/data';
import { Who, CsvLink } from '@/components/ui';
import StoryList from '@/components/StoryList';
import TradeCard from '@/components/TradeCard';

export default function Home() {
  const seasons = data.seasons;
  const cur = latestSeason;
  const titleCount = {};
  for (const s of seasons) if (s.champion) titleCount[s.champion] = (titleCount[s.champion] || 0) + 1;
  const recentTrades = [...data.trades].sort((a, b) => b.ts - a.ts).slice(0, 3);
  // one of each kind, newest weeks first, so the feed isn't all bench blunders
  const pickVaried = (list, n) => {
    const out = [], kinds = new Set();
    for (const s of list) if (!kinds.has(s.kind)) { kinds.add(s.kind); out.push(s); }
    for (const s of list) if (out.length < n && !out.includes(s)) out.push(s);
    return out.slice(0, n);
  };
  const curStories = pickVaried(data.stories.filter((s) => s.s === cur.season && s.wk).sort((a, b) => b.wk - a.wk || b.weight - a.weight), 4);
  const topStories = pickVaried(data.stories, 4);
  const totalGames = data.games.length;
  const mostTitles = Object.entries(titleCount).sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      <div className="page-head">
        <h1>{league.name}</h1>
        <p className="lede">
          {seasons.length} season{seasons.length === 1 ? '' : 's'}, {totalGames} games, {data.trades.length} trades.
          {mostTitles && mostTitles[1] > 1 ? ` ${mName(mostTitles[0])} leads with ${mostTitles[1]} titles.` : ''}
        </p>
        <div className="rafters" aria-label="Champions by season">
          {seasons.map((s) =>
            s.champion ? (
              <Link key={s.season} href={`/seasons/${s.season}`} className="banner">
                <span className="yr num">{s.season}</span>
                <span className="nm">{mName(s.champion)}</span>
                <span className="tm">{teamName(s.season, s.champion)}</span>
              </Link>
            ) : (
              <Link key={s.season} href={`/seasons/${s.season}`} className="banner open">
                <span className="yr num">{s.season}</span>
                <span className="nm">Title up for grabs</span>
                <span className="tm">{s.lastComplete ? `Through week ${s.lastComplete}` : 'Not started'}</span>
              </Link>
            ),
          )}
        </div>
      </div>

      <div className="grid-2">
        <section style={{ marginTop: 0 }}>
          <div className="section-head">
            <h2>{cur.season} standings</h2>
            <Link href={`/seasons/${cur.season}`} className="small">Full season</Link>
          </div>
          <div className="panel tight scroll">
            <table>
              <thead>
                <tr><th>#</th><th>Team</th><th className="r">Record</th><th className="r">PF</th></tr>
              </thead>
              <tbody>
                {cur.standings.map((r) => (
                  <tr key={r.uid}>
                    <td className="muted">{r.finish ? ordinal(r.finish) : r.seed}</td>
                    <td><Who uid={r.uid} s={cur.season} size={28} /></td>
                    <td className="r">{record(r)}</td>
                    <td className="r">{fmt(r.pf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ marginTop: 0 }}>
          <div className="section-head">
            <h2>Lately</h2>
            <Link href="/storylines" className="small">All storylines</Link>
          </div>
          <StoryList stories={curStories.length ? curStories : topStories} />
        </section>
      </div>

      <section>
        <div className="section-head">
          <h2>Biggest moments in league history</h2>
        </div>
        <StoryList stories={topStories} />
      </section>

      <section>
        <div className="section-head">
          <h2>Latest trades</h2>
          <Link href="/trades" className="small">Every trade, graded</Link>
        </div>
        <div className="trade-list">
          {recentTrades.length ? recentTrades.map((t) => <TradeCard key={t.id} t={t} />) : <div className="empty">No trades yet.</div>}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Take the data with you</h2>
        </div>
        <div className="filters">
          <CsvLink file="standings.csv" label="Standings CSV" />
          <CsvLink file="games.csv" label="Every game CSV" />
          <CsvLink file="trades.csv" label="Trades CSV" />
          <CsvLink file="head-to-head.csv" label="Head-to-head CSV" />
          <CsvLink file="managers.csv" label="Managers CSV" />
        </div>
      </section>
    </>
  );
}
