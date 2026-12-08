import Link from 'next/link';
import { data, managerList, mName, fmt } from '@/lib/data';
import TradeCard from '@/components/TradeCard';
import TradeBrowser from '@/components/TradeBrowser';
import { CsvLink, Who } from '@/components/ui';

export const metadata = { title: 'Trades' };

export default function Trades() {
  const items = data.trades.map((t) => ({ id: t.id, s: t.s, ts: t.ts, uids: t.sides.map((s) => s.uid), marginLater: t.marginLater, marginNow: t.marginNow, treeTrades: t.treeTrades }));
  const cards = Object.fromEntries(data.trades.map((t) => [t.id, <TradeCard key={t.id} t={t} />]));
  const managers = managerList.map((m) => ({ uid: m.uid, name: m.name }));
  const seasons = [...new Set(data.trades.map((t) => t.s))].sort((a, b) => b - a);
  const traders = [...managerList].filter((m) => m.trades).sort((a, b) => b.tradeNet - a.tradeNet);

  return (
    <>
      <div className="page-head">
        <h1>Trades</h1>
        <p className="lede">
          Every trade gets two grades. <b>Win-now</b> counts the starting points the incoming players scored for their new team that season.
          <b> Hindsight</b> follows everything received for as long as it stayed, including draft picks and whatever those pieces were later flipped for.
        </p>
      </div>

      {traders.length > 0 && (
        <section style={{ marginTop: 0, marginBottom: 40 }}>
          <div className="section-head">
            <h2>Best and worst traders</h2>
            <CsvLink file="trades.csv" />
          </div>
          <div className="panel tight scroll">
            <table>
              <thead><tr><th>Manager</th><th className="r">Trades</th><th className="r">Won</th><th className="r">Lost</th><th className="r" title="Hindsight starting points gained versus trade partners, summed over all trades">Net points</th></tr></thead>
              <tbody>
                {traders.map((m) => (
                  <tr key={m.uid}>
                    <td><Who uid={m.uid} size={26} sub={m.seasons.at(-1)?.team} /></td>
                    <td className="r">{m.trades}</td>
                    <td className="r">{m.tradeWins}</td>
                    <td className="r">{m.tradeLosses}</td>
                    <td className="r" style={{ color: m.tradeNet >= 0 ? 'var(--field)' : 'var(--loss)', fontWeight: 700 }}>{m.tradeNet >= 0 ? '+' : ''}{fmt(m.tradeNet, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <TradeBrowser items={items} cards={cards} managers={managers} seasons={seasons} />
      <p className="note" style={{ marginTop: 24 }}>* Includes draft picks that haven’t been used yet, so this grade can still change.</p>
    </>
  );
}
