import Link from 'next/link';

export default function StoryList({ stories }) {
  if (!stories.length) return <div className="empty">No storylines yet. They show up once games have been played.</div>;
  return (
    <div className="stories">
      {stories.map((st) => (
        <article className="story" key={st.id}>
          <div className="when">
            <b>{st.s}</b>
            {st.wk ? `Week ${st.wk}` : 'Season'}
          </div>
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
  );
}
