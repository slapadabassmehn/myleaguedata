import Link from 'next/link';
import { Avatar, Grade } from '@/components/ui';
import { mName, player, tradeDate, fmt } from '@/lib/data';

export default function TradeCard({ t }) {
  return (
    <article className="trade">
      <div className="trade-top">
        <span>{tradeDate(t)}, week {t.wk} of {t.s}</span>
        <Link href={`/trades/${t.id}`}>
          {t.treeTrades > 1 ? `Open the trade web (${t.treeTrades} linked trades)` : 'Trade details'}
        </Link>
      </div>
      <div className="trade-sides">
        {t.sides.map((sd) => {
          const r = t.result.find((x) => x.uid === sd.uid);
          return (
            <div className="trade-side" key={sd.uid}>
              <div className="who">
                <Avatar uid={sd.uid} size={28} />
                <span>
                  <Link className="t" href={`/managers/${sd.uid}`}>{mName(sd.uid)}</Link> <span className="muted small">received</span>
                </span>
              </div>
              <ul>
                {sd.gets.players.map((pid) => (
                  <li key={pid}>{player(pid).n} <span className="muted small">{player(pid).pos}</span></li>
                ))}
                {sd.gets.picks.map((pk) => (
                  <li key={pk.key}>
                    {pk.label}
                    {pk.became ? <span className="became"> → {player(pk.became).n}</span> : null}
                  </li>
                ))}
                {sd.gets.faab ? <li>${sd.gets.faab} FAAB</li> : null}
                {!sd.gets.players.length && !sd.gets.picks.length && !sd.gets.faab ? <li className="muted">Nothing</li> : null}
              </ul>
              <div className="grades">
                <span title="Starting points the incoming pieces scored for this team in the season of the trade">
                  Win-now <Grade g={r.gradeNow} /> {fmt(r.now, 0)} pts
                </span>
                <span title="Starting points from everything received, plus whatever those pieces were later flipped or drafted into">
                  Hindsight <Grade g={r.gradeLater} /> {fmt(r.total, 0)} pts{r.pending ? '*' : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}
