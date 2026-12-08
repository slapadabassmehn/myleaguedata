import raw from '@/data/league.json';

export const data = raw;
export const league = raw.league;

const order = Object.values(raw.managers).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
// One stable colour per manager, used in the trade web and charts.
const PALETTE = ['#1f6b47', '#b8432f', '#2d5fa8', '#c9971c', '#7a3e9d', '#0f8a8a', '#d0681f', '#5a6b2e', '#b0306a', '#4a5560', '#3f8fd1', '#8c6a3a', '#2e9e5b', '#9a2f2f'];
export const managerColor = Object.fromEntries(order.map((m, i) => [m.uid, PALETTE[i % PALETTE.length]]));
export const managerList = order;

export const mgr = (uid) => raw.managers[uid] || { uid, name: 'Unknown', avatar: null, seasons: [] };
export const mName = (uid) => mgr(uid).name;
export const player = (pid) => raw.players[pid] || { n: `Player ${pid}`, pos: '', team: '' };
export const season = (s) => raw.seasons.find((x) => x.season === +s);
export const teamName = (s, uid) => season(s)?.standings.find((r) => r.uid === uid)?.team || mName(uid);
export const game = (id) => raw.games[id];
export const trade = (id) => raw.trades.find((t) => t.id === id);

export const fmt = (n, d = 1) => (n == null ? '—' : Number(n).toFixed(d));
export const record = (r) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ''}`;
export const pct = (r) => {
  const g = r.w + r.l + (r.t || 0);
  return g ? ((r.w + (r.t || 0) / 2) / g).toFixed(3).replace(/^0/, '') : '—';
};
export const ordinal = (n) => (n == null ? '—' : n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] || 'th'));
export const avatarUrl = (a) => (a ? `https://sleepercdn.com/avatars/thumbs/${a}` : null);
export const playerImg = (pid) => (/^[A-Z]{2,3}$/.test(pid) ? `https://sleepercdn.com/images/team_logos/nfl/${pid.toLowerCase()}.png` : `https://sleepercdn.com/content/nfl/players/thumb/${pid}.jpg`);
export const gradeTone = (g) => (!g || g === '—' ? 'none' : g[0] === 'A' ? 'a' : g[0] === 'B' ? 'b' : g[0] === 'C' ? 'c' : 'f');
export const typeLabel = { reg: 'Regular season', playoff: 'Playoffs', final: 'Championship', third: '3rd place game', cons: 'Consolation' };
export const weekLabel = (g) => (g.type === 'reg' ? `Week ${g.wk}` : g.type === 'final' ? 'Championship' : g.type === 'third' ? '3rd place' : g.type === 'cons' ? `Consolation, wk ${g.wk}` : `Playoffs, wk ${g.wk}`);
export const tradeDate = (t) => new Date(t.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const completedSeasons = raw.seasons.filter((s) => s.champion);
export const latestSeason = raw.seasons[raw.seasons.length - 1];
