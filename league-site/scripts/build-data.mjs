// Pulls every season of the league from Sleeper and computes everything the
// site shows. Output: data/league.json (+ CSV exports in public/exports).
//
//   LEAGUE_ID=... node scripts/build-data.mjs     (real data)
//   MOCK=1 node scripts/build-data.mjs            (synthetic league, offline)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_LEAGUE_ID = '1315876306482630656';
const MOCK = !!process.env.MOCK;

const { api, pool } = MOCK
  ? { ...(await import('./mock.mjs')), pool: (await import('./sleeper.mjs')).pool }
  : await import('./sleeper.mjs');
const LEAGUE_ID = MOCK ? (await import('./mock.mjs')).MOCK_LEAGUE_ID : process.env.LEAGUE_ID || DEFAULT_LEAGUE_ID;

const r2 = (x) => Math.round(x * 100) / 100;
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10] || 'th');
const log = (...a) => console.log('[data]', ...a);

// ---------------------------------------------------------------- fetch
log(`league ${LEAGUE_ID}${MOCK ? ' (mock)' : ''}`);
const state = (await api.state()) || {};
const leagues = [];
for (let id = LEAGUE_ID; id && id !== '0'; ) {
  const L = await api.league(id);
  if (!L) break;
  leagues.push(L);
  id = L.previous_league_id;
}
if (!leagues.length) throw new Error(`League ${LEAGUE_ID} not found on Sleeper`);
leagues.sort((a, b) => +a.season - +b.season);
log(`seasons: ${leagues.map((l) => l.season).join(', ')}`);

const raw = {};
await pool(leagues, 2, async (L) => {
  const id = L.league_id;
  const s = +L.season;
  const [users, rosters, winners, losers, drafts] = await Promise.all([
    api.users(id), api.rosters(id), api.winners(id), api.losers(id), api.drafts(id),
  ]);
  const weeks = Array.from({ length: 18 }, (_, i) => i + 1);
  const matchups = await pool(weeks, 6, (w) => api.matchups(id, w));
  const txs = await pool([0, ...weeks], 6, (leg) => api.transactions(id, leg));
  const draftFull = await pool(drafts || [], 2, async (d) => {
    const [detail, picks] = await Promise.all([api.draft(d.draft_id), api.draftPicks(d.draft_id)]);
    return { ...d, ...(detail || {}), picks: picks || [] };
  });
  raw[s] = { L, users: users || [], rosters: rosters || [], winners: winners || [], losers: losers || [], drafts: draftFull, matchups, txs };
  log(`  ${s}: fetched`);
});
const playersDb = (await api.players()) || {};
log(`players db: ${Object.keys(playersDb).length}`);

// ---------------------------------------------------------------- basics
const SEASONS = leagues.map((l) => +l.season);
const current = leagues[leagues.length - 1];
const rosterPositions = current.roster_positions || [];
const usedPlayers = new Set();
const playerMeta = {}; // fallback from draft picks

const managers = {}; // uid -> {uid, name, avatar}
const rosterUser = {}; // s -> rid -> uid
const teamNames = {}; // s -> uid -> name

for (const s of SEASONS) {
  const { users, rosters } = raw[s];
  rosterUser[s] = {};
  teamNames[s] = {};
  const byId = Object.fromEntries(users.map((u) => [u.user_id, u]));
  for (const r of rosters) {
    const uid = r.owner_id || `orphan-${r.roster_id}`;
    rosterUser[s][r.roster_id] = uid;
    const u = byId[uid];
    const name = u?.display_name || `Team ${r.roster_id}`;
    managers[uid] = { uid, name, avatar: u?.avatar || managers[uid]?.avatar || null };
    teamNames[s][uid] = u?.metadata?.team_name || `Team ${name}`;
  }
}
const ru = (s, rid) => rosterUser[s]?.[rid] ?? (rid != null ? `orphan-${rid}` : null);

// completed weeks per season
const seasonInfo = {};
for (const s of SEASONS) {
  const { L, matchups } = raw[s];
  const st = L.settings || {};
  const hasPts = (w) => (matchups[w - 1] || []).some((m) => (m.points || 0) !== 0);
  let lastComplete = 0;
  if (L.status === 'complete') {
    for (let w = 1; w <= 18; w++) if (hasPts(w)) lastComplete = w;
  } else if (L.status === 'in_season' || L.status === 'post_season') {
    const scored = st.last_scored_leg ?? (String(state.season) === L.season ? (state.week || 1) - 1 : 0);
    for (let w = 1; w <= Math.min(18, scored); w++) if (hasPts(w)) lastComplete = w;
  }
  seasonInfo[s] = {
    playoffStart: st.playoff_week_start || 0,
    roundType: st.playoff_round_type || 0,
    median: !!st.league_average_match,
    lastComplete,
    status: L.status,
  };
}

// global timeline of completed weeks
const G = [];
for (const s of SEASONS) for (let w = 1; w <= seasonInfo[s].lastComplete; w++) G.push([s, w]);
const gIdx = Object.fromEntries(G.map(([s, w], i) => [`${s}-${w}`, i]));
const idxAtOrAfter = (s, w) => {
  const i = G.findIndex(([gs, gw]) => gs > s || (gs === s && gw >= Math.max(1, w)));
  return i === -1 ? G.length : i;
};

// ---------------------------------------------------------------- positions & optimal lineups
const posOf = (pid) => {
  const p = playersDb[pid];
  if (p) return p.fantasy_positions?.length ? p.fantasy_positions : [p.position];
  if (playerMeta[pid]) return [playerMeta[pid].position];
  if (/^[A-Z]{2,3}$/.test(pid)) return ['DEF'];
  return [];
};
const ELIG = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'], DL: ['DL', 'DE', 'DT'], LB: ['LB'], DB: ['DB', 'CB', 'S'],
  FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['WR', 'RB'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'],
  IDP_FLEX: ['DL', 'DE', 'DT', 'LB', 'DB', 'CB', 'S'],
};
const SLOTS = rosterPositions.filter((p) => ELIG[p]).sort((a, b) => ELIG[a].length - ELIG[b].length);
function optimal(playersPoints) {
  const avail = Object.entries(playersPoints || {}).map(([pid, pts]) => ({ pid, pts: pts || 0, pos: posOf(pid) })).sort((a, b) => b.pts - a.pts);
  const used = new Set();
  let total = 0;
  for (const slot of SLOTS) {
    const c = avail.find((p) => !used.has(p.pid) && p.pos.some((x) => ELIG[slot].includes(x)));
    if (c) { used.add(c.pid); total += c.pts; }
  }
  return { total: r2(total), set: used };
}

// ---------------------------------------------------------------- weekly team data
const TW = {}; // `${s}-${w}` -> uid -> {pts, starters:[[pid,pts]], bench:[[pid,pts]], opt, optSet, roster:Set}
const byPlayer = {}; // pid -> [{i, s, w, u, pts, st}]
for (const [i, [s, w]] of G.entries()) {
  const key = `${s}-${w}`;
  TW[key] = {};
  for (const m of raw[s].matchups[w - 1] || []) {
    const uid = ru(s, m.roster_id);
    const pp = m.players_points || {};
    const starters = (m.starters || []).filter((p) => p && p !== '0');
    const stSet = new Set(starters);
    const bench = (m.players || []).filter((p) => !stSet.has(p));
    const opt = optimal(pp);
    TW[key][uid] = {
      pts: r2(m.custom_points ?? m.points ?? 0),
      mid: m.matchup_id,
      starters: starters.map((p) => [p, r2(pp[p] ?? 0)]),
      bench: bench.map((p) => [p, r2(pp[p] ?? 0)]).sort((a, b) => b[1] - a[1]),
      opt: opt.total,
      optSet: opt.set,
      roster: new Set(m.players || []),
    };
    for (const pid of m.players || []) {
      usedPlayers.add(pid);
      (byPlayer[pid] ||= []).push({ i, s, w, u: uid, pts: r2(pp[pid] ?? 0), st: stSet.has(pid) });
    }
  }
}

// ---------------------------------------------------------------- games
const games = [];
function roundWeeks(s, r, maxR) {
  const { playoffStart: ps, roundType } = seasonInfo[s];
  if (roundType === 2) return [ps + 2 * (r - 1), ps + 2 * (r - 1) + 1];
  if (roundType === 1 && r === maxR) return [ps + r - 1, ps + r];
  return [ps + r - 1];
}
for (const s of SEASONS) {
  const info = seasonInfo[s];
  const regEnd = info.playoffStart ? info.playoffStart - 1 : 18;
  for (let w = 1; w <= Math.min(regEnd, info.lastComplete); w++) {
    const groups = {};
    for (const m of raw[s].matchups[w - 1] || []) if (m.matchup_id != null) (groups[m.matchup_id] ||= []).push(m);
    for (const pair of Object.values(groups)) {
      if (pair.length !== 2) continue;
      const [x, y] = pair;
      const a = { u: ru(s, x.roster_id), r: x.roster_id, p: r2(x.custom_points ?? x.points ?? 0) };
      const b = { u: ru(s, y.roster_id), r: y.roster_id, p: r2(y.custom_points ?? y.points ?? 0) };
      games.push({ s, wk: w, type: 'reg', a, b, w: a.p > b.p ? a.u : b.p > a.p ? b.u : null });
    }
  }
  if (!info.playoffStart) continue;
  for (const [bracket, isW] of [[raw[s].winners, true], [raw[s].losers, false]]) {
    const maxR = Math.max(0, ...bracket.map((m) => m.r));
    for (const m of bracket) {
      if (typeof m.t1 !== 'number' || typeof m.t2 !== 'number' || m.w == null) continue;
      const wks = roundWeeks(s, m.r, maxR);
      if (wks.some((w) => w > info.lastComplete)) continue;
      const sum = (rid) => r2(wks.reduce((acc, w) => acc + (TW[`${s}-${w}`]?.[ru(s, rid)]?.pts || 0), 0));
      const a = { u: ru(s, m.t1), r: m.t1, p: sum(m.t1) };
      const b = { u: ru(s, m.t2), r: m.t2, p: sum(m.t2) };
      let type = 'cons';
      if (isW) type = m.p === 1 ? 'final' : m.p === 3 ? 'third' : m.p ? 'cons' : 'playoff';
      games.push({ s, wk: wks[0], wks, type, round: m.r, a, b, w: ru(s, m.w) });
    }
  }
}
games.sort((x, y) => x.s - y.s || x.wk - y.wk);
games.forEach((g, i) => {
  g.id = i;
  g.margin = r2(Math.abs(g.a.p - g.b.p));
});
const isPlayoff = (g) => g.type === 'playoff' || g.type === 'final' || g.type === 'third';
const typeLabel = { reg: 'Regular season', playoff: 'Playoffs', final: 'Championship', third: '3rd place game', cons: 'Consolation' };

// ---------------------------------------------------------------- standings
const seasons = [];
for (const s of SEASONS) {
  const info = seasonInfo[s];
  const rows = {};
  for (const uid of Object.values(rosterUser[s])) rows[uid] = { uid, team: teamNames[s][uid], w: 0, l: 0, t: 0, pf: 0, pa: 0, maxPf: 0, apW: 0, apL: 0, mW: 0, mL: 0 };
  const regEnd = info.playoffStart ? info.playoffStart - 1 : 18;
  for (let w = 1; w <= Math.min(regEnd, info.lastComplete); w++) {
    const tw = TW[`${s}-${w}`];
    const scores = Object.entries(tw).map(([u, t]) => [u, t.pts]);
    const sorted = scores.map((x) => x[1]).sort((a, b) => a - b);
    const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    for (const [u, p] of scores) {
      if (!rows[u]) continue;
      rows[u].maxPf += tw[u].opt;
      for (const [u2, p2] of scores) if (u2 !== u) { if (p > p2) rows[u].apW++; else if (p < p2) rows[u].apL++; }
      if (info.median) { if (p > med) rows[u].mW++; else rows[u].mL++; }
    }
  }
  for (const g of games.filter((g) => g.s === s && g.type === 'reg')) {
    for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) {
      const r = rows[me.u];
      if (!r) continue;
      r.pf += me.p; r.pa += op.p;
      if (g.w === me.u) r.w++; else if (g.w === null) r.t++; else r.l++;
    }
  }
  const standings = Object.values(rows).map((r) => ({
    ...r, pf: r2(r.pf), pa: r2(r.pa), maxPf: r2(r.maxPf),
    w: r.w + r.mW, l: r.l + r.mL,
  }));
  standings.sort((a, b) => b.w + b.t / 2 - (a.w + a.t / 2) || b.pf - a.pf);
  standings.forEach((r, i) => (r.seed = i + 1));

  // playoff placement
  const wb = raw[s].winners;
  const playoffTeams = new Set(wb.flatMap((m) => [m.t1, m.t2]).filter((x) => typeof x === 'number').map((rid) => ru(s, rid)));
  const finish = {};
  for (const m of wb) if (m.p && m.w != null && m.l != null) { finish[ru(s, m.w)] = m.p; finish[ru(s, m.l)] = m.p + 1; }
  const complete = info.status === 'complete' && Object.values(finish).includes(1);
  if (complete) {
    let next = 1;
    const taken = new Set(Object.values(finish));
    const rest = standings.filter((r) => !(r.uid in finish));
    // playoff teams without a placement game rank ahead of non-playoff teams
    rest.sort((a, b) => (playoffTeams.has(b.uid) - playoffTeams.has(a.uid)) || a.seed - b.seed);
    for (const r of rest) { while (taken.has(next)) next++; finish[r.uid] = next; taken.add(next); }
  }
  for (const r of standings) {
    r.playoffs = playoffTeams.has(r.uid);
    r.finish = complete ? finish[r.uid] : null;
  }
  const champ = complete ? standings.find((r) => r.finish === 1)?.uid : null;

  // draft
  let draft = null;
  const drafts = raw[s].drafts.filter((d) => d.status === 'complete' && d.picks?.length);
  if (drafts.length) {
    const d = drafts.sort((a, b) => (b.start_time || 0) - (a.start_time || 0))[0];
    for (const p of d.picks) if (p.player_id && p.metadata) playerMeta[p.player_id] ||= p.metadata;
    draft = {
      id: d.draft_id, type: d.type, rounds: d.settings?.rounds || Math.max(...d.picks.map((p) => p.round)),
      picks: d.picks.map((p) => {
        usedPlayers.add(p.player_id);
        const origRid = d.slot_to_roster_id?.[p.draft_slot];
        return { rd: p.round, no: p.pick_no, slot: p.draft_slot, pid: p.player_id, u: p.picked_by || ru(s, p.roster_id), orig: origRid != null ? ru(s, origRid) : null };
      }),
    };
  }
  seasons.push({
    season: s, leagueId: raw[s].L.league_id, name: raw[s].L.name, status: info.status, lastComplete: info.lastComplete,
    playoffStart: info.playoffStart, median: info.median, champion: champ,
    runnerUp: complete ? standings.find((r) => r.finish === 2)?.uid : null,
    standings, draft,
    bracket: {
      winners: raw[s].winners.map((m) => ({ r: m.r, m: m.m, p: m.p || null, t1: ru(s, m.t1), t2: ru(s, m.t2), w: m.w != null ? ru(s, m.w) : null })),
      losers: raw[s].losers.map((m) => ({ r: m.r, m: m.m, p: m.p || null, t1: ru(s, m.t1), t2: ru(s, m.t2), w: m.w != null ? ru(s, m.w) : null })),
    },
  });
}
const seasonOf = Object.fromEntries(seasons.map((x) => [x.season, x]));

// ---------------------------------------------------------------- players helpers
function pName(pid) {
  const p = playersDb[pid];
  if (p) return p.position === 'DEF' ? `${p.team || pid} D/ST` : `${p.first_name} ${p.last_name}`;
  const m = playerMeta[pid];
  if (m) return `${m.first_name} ${m.last_name}`;
  if (/^[A-Z]{2,3}$/.test(pid)) return `${pid} D/ST`;
  return `Player ${pid}`;
}
const mName = (uid) => managers[uid]?.name || 'Unknown';

// ---------------------------------------------------------------- transactions
const trades = [];
const dropEvents = {}; // `${uid}|${pid}` -> [ts]
for (const s of SEASONS) {
  const seen = new Set();
  for (const legTx of raw[s].txs) for (const t of legTx || []) {
    if (seen.has(t.transaction_id) || t.status !== 'complete') continue;
    seen.add(t.transaction_id);
    const leg = Math.max(1, t.leg || 1);
    if (t.type !== 'trade') {
      for (const [pid, rid] of Object.entries(t.drops || {})) (dropEvents[`${ru(s, rid)}|${pid}`] ||= []).push({ ts: t.created, s, leg });
      continue;
    }
    const sides = {};
    const side = (uid) => (sides[uid] ||= { uid, team: teamNames[s][uid], gets: { players: [], picks: [], faab: 0 }, gives: { players: [], picks: [], faab: 0 } });
    for (const rid of t.roster_ids || []) side(ru(s, rid));
    for (const [pid, rid] of Object.entries(t.adds || {})) {
      usedPlayers.add(pid);
      side(ru(s, rid)).gets.players.push(pid);
      const from = t.drops?.[pid];
      if (from != null) side(ru(s, from)).gives.players.push(pid);
    }
    for (const dp of t.draft_picks || []) {
      const key = `${dp.season}-${dp.round}-${dp.roster_id}`;
      const origUid = ru(+dp.season in rosterUser ? +dp.season : s, dp.roster_id);
      const pk = { key, season: +dp.season, round: dp.round, origRid: dp.roster_id, origUid };
      side(ru(s, dp.owner_id)).gets.picks.push(pk);
      side(ru(s, dp.previous_owner_id)).gives.picks.push(pk);
    }
    for (const wb of t.waiver_budget || []) {
      side(ru(s, wb.receiver)).gets.faab += wb.amount;
      side(ru(s, wb.sender)).gives.faab += wb.amount;
    }
    trades.push({ id: String(t.transaction_id), s, wk: leg, ts: t.created || 0, sides: Object.values(sides) });
  }
}
trades.sort((a, b) => a.ts - b.ts);

// pick resolution
const pickResolution = {}; // key -> {pid, no, uid, draftTs, season}
for (const s of SEASONS) {
  for (const d of raw[s].drafts) {
    if (d.status !== 'complete' || !d.slot_to_roster_id) continue;
    const ridToSlot = Object.fromEntries(Object.entries(d.slot_to_roster_id).map(([slot, rid]) => [rid, +slot]));
    for (const p of d.picks) {
      const origRid = d.slot_to_roster_id[p.draft_slot];
      if (origRid == null) continue;
      const key = `${s}-${p.round}-${origRid}`;
      const prev = pickResolution[key];
      const ts = d.last_picked || d.start_time || 0;
      if (prev && prev.draftTs > ts) continue;
      pickResolution[key] = { pid: p.player_id, no: p.pick_no, rd: p.round, uid: p.picked_by || ru(s, p.roster_id), draftTs: ts, season: s, ridToSlot };
    }
  }
}
const pickLabel = (pk) => {
  const res = pickResolution[pk.key];
  const base = `${pk.season} ${ord(pk.round)}`;
  const orig = mName(pk.origUid);
  return res ? `${base} (#${res.rd}.${String(((res.no - 1) % Object.keys(rosterUser[pk.season] || {}).length || 0) + 1).padStart(2, '0')}, ${orig})` : `${base} (${orig})`;
};

// ---------------------------------------------------------------- tenure & trade trees
function tenure(pid, uid, startIdx, grace = 3) {
  const weeks = [];
  let started = false;
  let i = startIdx;
  for (; i < G.length; i++) {
    const [s, w] = G[i];
    const t = TW[`${s}-${w}`]?.[uid];
    if (!t) continue;
    if (t.roster.has(pid)) {
      started = true;
      const e = byPlayer[pid]?.find((x) => x.i === i && x.u === uid);
      weeks.push([i, e?.pts || 0, !!e?.st]);
    } else if (started) break;
    else if (i - startIdx >= grace) break;
  }
  const active = started && i >= G.length;
  return { weeks, active };
}
const sumT = (weeks, pred = () => true) => {
  let pts = 0, starts = 0;
  for (const [i, p, st] of weeks) if (st && pred(i)) { pts += p; starts++; }
  return { pts: r2(pts), starts };
};
const spanOf = (weeks) => (weeks.length ? `${G[weeks[0][0]][0]} wk ${G[weeks[0][0]][1]} – ${G[weeks.at(-1)[0]][0]} wk ${G[weeks.at(-1)[0]][1]}` : null);

const nextTradeGiving = (uid, match, afterTs) =>
  trades.find((t) => t.ts > afterTs && t.sides.some((sd) => sd.uid === uid && match(sd.gives)));
const nextDrop = (uid, pid, afterTs) => (dropEvents[`${uid}|${pid}`] || []).filter((e) => e.ts > afterTs).sort((a, b) => a.ts - b.ts)[0];

function assetsOf(gets) {
  return [
    ...gets.players.map((pid) => ({ kind: 'player', pid })),
    ...gets.picks.map((pk) => ({ kind: 'pick', pk })),
    ...(gets.faab ? [{ kind: 'faab', amount: gets.faab }] : []),
  ];
}

// Build the tree of what an asset became for `uid` after acquiring it at (afterTs, startIdx).
function assetNode(asset, uid, afterTs, startIdx, ctx, depth = 0) {
  if (asset.kind === 'faab') return { kind: 'faab', label: `$${asset.amount} FAAB`, uid, value: 0, own: 0, children: [] };
  if (asset.kind === 'pick') {
    const { pk } = asset;
    const res = pickResolution[pk.key];
    const node = { kind: 'pick', label: pickLabel(pk), uid, value: 0, own: 0, children: [] };
    const t2 = nextTradeGiving(uid, (g) => g.picks.some((p) => p.key === pk.key), afterTs);
    if (t2 && (!res || t2.ts < res.draftTs || res.uid !== uid)) return tradedOut(node, t2, uid, ctx, depth);
    if (res && (res.uid === uid || !t2)) {
      const child = assetNode({ kind: 'player', pid: res.pid, drafted: true }, res.uid, res.draftTs, idxAtOrAfter(res.season, 1), ctx, depth + 1);
      child.via = `Drafted ${res.rd}.${String(((res.no - 1) % Object.keys(rosterUser[res.season]).length) + 1).padStart(2, '0')}`;
      node.outcome = { type: 'drafted', text: `Became ${pName(res.pid)}` };
      node.children.push(child);
      node.value = child.value;
      return node;
    }
    node.outcome = { type: 'pending', text: 'Pick not used yet' };
    node.pending = true;
    return node;
  }
  // player
  const { pid } = asset;
  const ten = tenure(pid, uid, startIdx);
  const own = sumT(ten.weeks);
  const node = { kind: 'player', pid, label: pName(pid), uid, own: own.pts, starts: own.starts, weeks: ten.weeks.length, span: spanOf(ten.weeks), value: own.pts, children: [] };
  if (ten.active) { node.outcome = { type: 'active', text: 'Still on the roster' }; return node; }
  const t2 = nextTradeGiving(uid, (g) => g.players.includes(pid), afterTs);
  const drop = nextDrop(uid, pid, afterTs);
  if (t2 && (!drop || t2.ts <= drop.ts)) return tradedOut(node, t2, uid, ctx, depth);
  if (drop) { node.outcome = { type: 'dropped', text: `Dropped ${drop.s} wk ${drop.leg}` }; return node; }
  if (!ten.weeks.length) { node.outcome = { type: 'none', text: 'Never played for them' }; return node; }
  node.outcome = { type: 'gone', text: 'Left the roster' };
  return node;
}
function tradedOut(node, t2, uid, ctx, depth) {
  const sd = t2.sides.find((x) => x.uid === uid);
  const key = `${t2.id}|${uid}`;
  const others = t2.sides.filter((x) => x.uid !== uid).map((x) => x.uid);
  node.outcome = { type: 'traded', tradeId: t2.id, s: t2.s, wk: t2.wk, text: `Traded to ${others.map(mName).join(' & ')}` };
  ctx.trades.add(t2.id);
  if (ctx.seen.has(key)) { node.outcome.dup = true; return node; }
  ctx.seen.add(key);
  if (depth > 12) return node;
  const startIdx = idxAtOrAfter(t2.s, t2.wk);
  node.children = assetsOf(sd.gets).map((a) => assetNode(a, uid, t2.ts, startIdx, ctx, depth + 1));
  node.value = r2(node.value + node.children.reduce((a, c) => a + c.value, 0));
  node.pending = node.children.some((c) => c.pending);
  return node;
}
const hasPending = (n) => n.pending || n.children?.some(hasPending);

function grade(share) {
  if (share == null) return '—';
  const scale = [[0.75, 'A+'], [0.67, 'A'], [0.61, 'A-'], [0.57, 'B+'], [0.53, 'B'], [0.5, 'B-'], [0.47, 'C+'], [0.43, 'C'], [0.39, 'C-'], [0.33, 'D'], [0, 'F']];
  return scale.find(([t]) => share >= t)[1];
}

const tradeTrees = {};
for (const t of trades) {
  const startIdx = idxAtOrAfter(t.s, t.wk);
  const windowSeason = startIdx < G.length ? G[startIdx][0] : null;
  const ctx = { seen: new Set(), trades: new Set([t.id]) };
  const roots = [];
  for (const sd of t.sides) {
    const nodes = assetsOf(sd.gets).map((a) => assetNode(a, sd.uid, t.ts, startIdx, ctx));
    // immediate: what the received assets produced for them in the trade's season
    let now = 0;
    let decisive = 0;
    const inWindow = (i) => G[i][0] === windowSeason;
    const weekly = {};
    for (const a of assetsOf(sd.gets)) {
      let pid = null, idx = startIdx;
      if (a.kind === 'player') pid = a.pid;
      if (a.kind === 'pick') {
        const res = pickResolution[a.pk.key];
        if (res && res.uid === sd.uid && res.season === windowSeason) { pid = res.pid; idx = idxAtOrAfter(res.season, 1); }
      }
      if (!pid) continue;
      const ten = tenure(pid, sd.uid, idx);
      for (const [i, p, st] of ten.weeks) if (st && inWindow(i)) { now += p; weekly[i] = (weekly[i] || 0) + p; }
    }
    for (const [i, p] of Object.entries(weekly)) {
      const [s, w] = G[i];
      const g = games.find((g) => g.s === s && (g.wks ? g.wks[0] : g.wk) === w && (g.a.u === sd.uid || g.b.u === sd.uid));
      if (g && g.w === sd.uid && g.margin < p) decisive++;
    }
    const direct = nodes.reduce((acc, n) => acc + (n.kind === 'pick' ? (n.children[0]?.own || 0) : n.own || 0), 0);
    const total = nodes.reduce((acc, n) => acc + n.value, 0);
    roots.push({ uid: sd.uid, team: sd.team, now: r2(now), decisive, direct: r2(direct), total: r2(total), pending: nodes.some(hasPending), nodes });
  }
  const n = roots.length;
  const sumNow = roots.reduce((a, r) => a + r.now, 0);
  const sumTot = roots.reduce((a, r) => a + r.total, 0);
  for (const r of roots) {
    const shareNow = sumNow >= 15 ? (r.now / sumNow) * (n / 2) : null;
    const shareTot = sumTot >= 25 ? (r.total / sumTot) * (n / 2) : null;
    r.gradeNow = grade(shareNow);
    r.gradeLater = grade(shareTot);
    r.shareNow = shareNow == null ? null : r2(shareNow);
    r.shareLater = shareTot == null ? null : r2(shareTot);
  }
  t.windowSeason = windowSeason;
  t.result = roots.map(({ nodes, ...rest }) => rest);
  t.treeTrades = ctx.trades.size;
  const byTot = [...roots].sort((a, b) => b.total - a.total);
  const byNow = [...roots].sort((a, b) => b.now - a.now);
  t.winnerLater = sumTot >= 25 ? byTot[0].uid : null;
  t.winnerNow = sumNow >= 15 ? byNow[0].uid : null;
  t.marginLater = r2(byTot[0].total - (byTot[1]?.total || 0));
  t.marginNow = r2(byNow[0].now - (byNow[1]?.now || 0));
  tradeTrees[t.id] = roots.map((r) => ({ uid: r.uid, team: r.team, total: r.total, nodes: r.nodes }));
}
const tradeById = Object.fromEntries(trades.map((t) => [t.id, t]));

// ---------------------------------------------------------------- storylines
const stories = [];
const typeWeight = { final: 100, playoff: 60, third: 25, reg: 10, cons: 3 };
const tn = (s, uid) => teamNames[s]?.[uid] || mName(uid);
const gameWeekKey = (g) => `${g.s}-${g.wks ? g.wks[0] : g.wk}`;
const when = (g) => (g.type === 'reg' ? `Week ${g.wk}, ${g.s}` : `${typeLabel[g.type]}, ${g.s}`);

// per-player season averages when started + career highs
const seasonAvg = {}; // `${pid}-${s}` -> {sum, n}
const careerHigh = {}; // pid -> {pts, s, w, u}
for (const [pid, arr] of Object.entries(byPlayer)) for (const e of arr) {
  if (!e.st) continue;
  const k = `${pid}-${e.s}`;
  (seasonAvg[k] ||= { sum: 0, n: 0 });
  seasonAvg[k].sum += e.pts; seasonAvg[k].n++;
  if (!careerHigh[pid] || e.pts > careerHigh[pid].pts) careerHigh[pid] = { pts: e.pts, s: e.s, w: e.w, u: e.u };
}
const avgExcl = (pid, s, pts) => {
  const a = seasonAvg[`${pid}-${s}`];
  if (!a || a.n < 2) return null;
  return (a.sum - pts) / (a.n - 1);
};

for (const g of games) {
  if (g.type === 'cons' || !g.w) continue;
  const wkKey = gameWeekKey(g);
  const win = g.w === g.a.u ? g.a : g.b;
  const lose = g.w === g.a.u ? g.b : g.a;
  const tw = TW[wkKey];
  const W = tw?.[win.u], Lz = tw?.[lose.u];
  if (!W || !Lz) continue;
  const weight = typeWeight[g.type];
  const elim = isPlayoff(g) && g.type !== 'third' ? (g.type === 'final' ? ' and the title with it' : ' and their season with it') : '';

  // the explosion that sank a team
  let best = null;
  for (const [pid, pts] of W.starters) {
    const avg = avgExcl(pid, g.s, pts);
    if (avg == null || pts < 22 || pts < avg * 1.6) continue;
    const excess = pts - avg;
    if (excess > g.margin && (!best || excess > best.excess)) best = { pid, pts, avg, excess };
  }
  if (best) {
    const ch = careerHigh[best.pid];
    const isCareer = ch && ch.s === g.s && ch.w === (g.wks ? g.wks[0] : g.wk) && ch.u === win.u;
    stories.push({
      kind: 'explosion', s: g.s, wk: g.wk, gid: g.id, uids: [win.u, lose.u], pids: [best.pid],
      weight: weight + best.excess,
      title: isCareer ? `${pName(best.pid)}'s career game sank ${tn(g.s, lose.u)}` : `${pName(best.pid)} went off at the worst possible time for ${tn(g.s, lose.u)}`,
      text: `${pName(best.pid)} put up ${best.pts.toFixed(1)} for ${tn(g.s, win.u)}, ${best.excess.toFixed(1)} over his ${g.s} average${isCareer ? ' and the best game he ever had in this league' : ''}. ${mName(lose.u)} lost by ${g.margin.toFixed(1)}${elim}.`,
    });
  }

  // bench blunder
  if (Lz.opt > win.p && Lz.pts < win.p && !g.wks?.[1]) {
    const startSet = new Set(Lz.starters.map((x) => x[0]));
    const culprit = Lz.bench.find(([pid]) => Lz.optSet.has(pid) && !startSet.has(pid));
    if (culprit && culprit[1] > 5) {
      stories.push({
        kind: 'bench', s: g.s, wk: g.wk, gid: g.id, uids: [lose.u, win.u], pids: [culprit[0]],
        weight: weight + (Lz.opt - win.p),
        title: `${mName(lose.u)} left ${pName(culprit[0])} on the bench`,
        text: `${pName(culprit[0])} scored ${culprit[1].toFixed(1)} on ${mName(lose.u)}'s bench in a ${g.margin.toFixed(1)}-point loss to ${tn(g.s, win.u)}. Their best possible lineup would have scored ${Lz.opt.toFixed(1)} and won${elim ? `. Instead they lost${elim}` : ''}.`,
      });
    }
  }

  // revenge game
  const wkNo = g.wks ? g.wks[0] : g.wk;
  for (const [pid, pts] of W.starters) {
    if (pts < 20) continue;
    const t = trades.find((t) => (t.s < g.s || (t.s === g.s && t.wk < wkNo)) && t.sides.some((sd) => sd.uid === lose.u && sd.gives.players.includes(pid)));
    if (t && pts > g.margin) {
      stories.push({
        kind: 'revenge', s: g.s, wk: g.wk, gid: g.id, uids: [win.u, lose.u], pids: [pid], tradeId: t.id,
        weight: weight * 0.8 + pts / 2,
        title: `Revenge game: ${pName(pid)} beat the team that traded him`,
        text: `${mName(lose.u)} traded ${pName(pid)} away in ${t.s}. He scored ${pts.toFixed(1)} against them for ${tn(g.s, win.u)} in a ${g.margin.toFixed(1)}-point win.`,
      });
      break;
    }
  }
}

// championship MVPs
for (const g of games.filter((g) => g.type === 'final')) {
  const W = TW[gameWeekKey(g)]?.[g.w];
  if (!W) continue;
  const [pid, pts] = [...W.starters].sort((a, b) => b[1] - a[1])[0] || [];
  if (!pid) continue;
  const lose = g.a.u === g.w ? g.b.u : g.a.u;
  stories.push({
    kind: 'mvp', s: g.s, wk: g.wk, gid: g.id, uids: [g.w, lose], pids: [pid], weight: 150,
    title: `${pName(pid)} was the ${g.s} title game MVP`,
    text: `${mName(g.w)} beat ${mName(lose)} ${Math.max(g.a.p, g.b.p).toFixed(1)}–${Math.min(g.a.p, g.b.p).toFixed(1)} for the ${g.s} championship. ${pName(pid)} led the way with ${pts.toFixed(1)}.`,
  });
}

// luck
for (const se of seasons) {
  if (!se.lastComplete) continue;
  for (const r of se.standings) {
    const games_ = r.w + r.l + r.t;
    if (games_ < 6) continue;
    const ap = r.apW / Math.max(1, r.apW + r.apL);
    const act = (r.w + r.t / 2) / games_;
    const diff = act - ap;
    if (Math.abs(diff) >= 0.18) {
      const exp = Math.round(ap * games_);
      stories.push({
        kind: diff < 0 ? 'unlucky' : 'lucky', s: se.season, uids: [r.uid], weight: 20 + Math.abs(diff) * 100,
        title: diff < 0 ? `${mName(r.uid)} got robbed by the schedule in ${se.season}` : `${mName(r.uid)} rode the schedule in ${se.season}`,
        text: `Against everyone each week, ${tn(se.season, r.uid)} would have won ${(ap * 100).toFixed(0)}% of their games, about ${exp}–${games_ - exp}. They actually went ${r.w}–${r.l}${r.t ? `–${r.t}` : ''}.`,
      });
    }
  }
}

// fleeces
for (const t of trades) {
  if (!t.winnerLater || t.result.length !== 2) continue;
  const [w, l] = [...t.result].sort((a, b) => b.total - a.total);
  const lSide = t.sides.find((x) => x.uid === l.uid);
  if (!lSide.gets.players.length && !lSide.gets.picks.length) continue;
  if (w.total < 80 || w.total < l.total * 2.2) continue;
  stories.push({
    kind: 'fleece', s: t.s, wk: t.wk, tradeId: t.id, uids: [w.uid, l.uid], weight: 30 + (w.total - l.total) / 10,
    title: `${mName(w.uid)} fleeced ${mName(l.uid)} (${t.s})`,
    text: `What ${mName(w.uid)} got in this trade, and everything it turned into, has produced ${w.total.toFixed(0)} starting points. ${mName(l.uid)}'s side has produced ${l.total.toFixed(0)}.`,
  });
}
stories.sort((a, b) => b.weight - a.weight);
stories.forEach((st, i) => (st.id = i));

// ---------------------------------------------------------------- records
const scoreRows = games.flatMap((g) => [[g, g.a, g.b], [g, g.b, g.a]]).filter(([g]) => !g.wks?.[1]);
const top = (arr, fn, n = 5) => [...arr].sort(fn).slice(0, n);
const gameRec = ([g, me, op]) => ({ gid: g.id, s: g.s, wk: g.wk, type: g.type, u: me.u, p: me.p, ou: op.u, op: op.p });
const playerGames = Object.entries(byPlayer).flatMap(([pid, arr]) => arr.filter((e) => e.st).map((e) => ({ pid, ...e })));

function streaks() {
  const out = [];
  for (const uid of Object.keys(managers)) {
    const gs = games.filter((g) => g.type !== 'cons' && (g.a.u === uid || g.b.u === uid));
    let cur = null;
    for (const g of gs) {
      const res = g.w === uid ? 'W' : g.w == null ? 'T' : 'L';
      if (cur && cur.res === res) { cur.n++; cur.end = g; } else { if (cur) out.push(cur); cur = { uid, res, n: 1, start: g, end: g }; }
    }
    if (cur) out.push(cur);
  }
  return out.map((x) => ({ u: x.uid, res: x.res, n: x.n, from: `${x.start.s} wk ${x.start.wk}`, to: `${x.end.s} wk ${x.end.wk}` }));
}
const allStreaks = streaks();
const seasonRows = seasons.flatMap((se) => se.standings.map((r) => ({ ...r, s: se.season, games: r.w + r.l + r.t }))).filter((r) => r.games >= 6);
const records = {
  highScore: top(scoreRows, (a, b) => b[1].p - a[1].p).map(gameRec),
  lowScore: top(scoreRows.filter(([g, me]) => me.p > 0), (a, b) => a[1].p - b[1].p).map(gameRec),
  blowouts: top(scoreRows.filter(([g, me]) => g.w === me.u), (a, b) => b[0].margin - a[0].margin).map(gameRec),
  closest: top(scoreRows.filter(([g, me]) => g.w === me.u), (a, b) => a[0].margin - b[0].margin).map(gameRec),
  highLoss: top(scoreRows.filter(([g, me]) => g.w && g.w !== me.u), (a, b) => b[1].p - a[1].p).map(gameRec),
  lowWin: top(scoreRows.filter(([g, me]) => g.w === me.u), (a, b) => a[1].p - b[1].p).map(gameRec),
  playerGames: top(playerGames, (a, b) => b.pts - a.pts, 10).map((e) => ({ pid: e.pid, pts: e.pts, s: e.s, wk: e.w, u: e.u })),
  winStreaks: top(allStreaks.filter((x) => x.res === 'W'), (a, b) => b.n - a.n),
  lossStreaks: top(allStreaks.filter((x) => x.res === 'L'), (a, b) => b.n - a.n),
  bestSeasons: top(seasonRows, (a, b) => b.w / b.games - a.w / a.games || b.pf - a.pf).map((r) => ({ u: r.uid, s: r.s, w: r.w, l: r.l, t: r.t, pf: r.pf })),
  mostPf: top(seasonRows, (a, b) => b.pf / b.games - a.pf / a.games).map((r) => ({ u: r.uid, s: r.s, pf: r.pf, ppg: r2(r.pf / r.games) })),
  leastPf: top(seasonRows, (a, b) => a.pf / a.games - b.pf / b.games).map((r) => ({ u: r.uid, s: r.s, pf: r.pf, ppg: r2(r.pf / r.games) })),
  bestManaged: top(seasonRows.filter((r) => r.maxPf > 0), (a, b) => b.pf / b.maxPf - a.pf / a.maxPf).map((r) => ({ u: r.uid, s: r.s, pct: r2((r.pf / r.maxPf) * 100) })),
  worstManaged: top(seasonRows.filter((r) => r.maxPf > 0), (a, b) => a.pf / a.maxPf - b.pf / b.maxPf).map((r) => ({ u: r.uid, s: r.s, pct: r2((r.pf / r.maxPf) * 100) })),
};

// ---------------------------------------------------------------- managers
const mgrOut = {};
for (const uid of Object.keys(managers)) {
  const mySeasons = seasons.filter((se) => se.standings.some((r) => r.uid === uid)).map((se) => {
    const r = se.standings.find((r) => r.uid === uid);
    return { s: se.season, team: r.team, w: r.w, l: r.l, t: r.t, pf: r.pf, pa: r.pa, maxPf: r.maxPf, seed: r.seed, finish: r.finish, playoffs: r.playoffs, champ: se.champion === uid, apW: r.apW, apL: r.apL, of: se.standings.length };
  });
  if (!mySeasons.length) continue;
  const myGames = games.filter((g) => g.a.u === uid || g.b.u === uid);
  const reg = myGames.filter((g) => g.type === 'reg');
  const po = myGames.filter(isPlayoff);
  const rec = (gs) => ({ w: gs.filter((g) => g.w === uid).length, l: gs.filter((g) => g.w && g.w !== uid).length, t: gs.filter((g) => !g.w).length });
  // players: starting points scored for this manager
  const pmap = {};
  for (const [pid, arr] of Object.entries(byPlayer)) for (const e of arr) if (e.u === uid && e.st) {
    (pmap[pid] ||= { pid, pts: 0, starts: 0, seasons: new Set() });
    pmap[pid].pts += e.pts; pmap[pid].starts++; pmap[pid].seasons.add(e.s);
  }
  const topPlayers = Object.values(pmap).sort((a, b) => b.pts - a.pts).slice(0, 12).map((p) => ({ pid: p.pid, pts: r2(p.pts), starts: p.starts, seasons: [...p.seasons].sort() }));
  const h2h = {};
  for (const g of myGames) {
    const opp = g.a.u === uid ? g.b.u : g.a.u;
    const me = g.a.u === uid ? g.a : g.b;
    const op = g.a.u === uid ? g.b : g.a;
    (h2h[opp] ||= { opp, w: 0, l: 0, t: 0, pf: 0, pa: 0 });
    if (g.w === uid) h2h[opp].w++; else if (!g.w) h2h[opp].t++; else h2h[opp].l++;
    h2h[opp].pf += me.p; h2h[opp].pa += op.p;
  }
  const h2hArr = Object.values(h2h).map((x) => ({ ...x, pf: r2(x.pf), pa: r2(x.pa) }));
  const enough = h2hArr.filter((x) => x.w + x.l + x.t >= 3);
  const pct = (x) => (x.w + x.t / 2) / (x.w + x.l + x.t);
  const myTrades = trades.filter((t) => t.sides.some((s) => s.uid === uid));
  const tradeResults = myTrades.map((t) => t.result.find((r) => r.uid === uid));
  const names = [];
  for (const s of mySeasons) if (names.at(-1)?.team !== s.team) names.push({ team: s.team, from: s.s, to: s.s }); else names.at(-1).to = s.s;
  mgrOut[uid] = {
    ...managers[uid],
    seasons: mySeasons,
    teamNames: names,
    reg: rec(reg), playoffs: rec(po),
    pf: r2(reg.reduce((a, g) => a + (g.a.u === uid ? g.a.p : g.b.p), 0)),
    pa: r2(reg.reduce((a, g) => a + (g.a.u === uid ? g.b.p : g.a.p), 0)),
    titles: mySeasons.filter((s) => s.champ).map((s) => s.s),
    finals: games.filter((g) => g.type === 'final' && (g.a.u === uid || g.b.u === uid)).length,
    playoffApps: mySeasons.filter((s) => s.playoffs).length,
    topPlayers, h2h: h2hArr,
    nemesis: enough.length ? [...enough].sort((a, b) => pct(a) - pct(b))[0].opp : null,
    victim: enough.length ? [...enough].sort((a, b) => pct(b) - pct(a))[0].opp : null,
    trades: myTrades.length,
    tradeWins: tradeResults.filter((r, i) => myTrades[i].winnerLater === uid).length,
    tradeLosses: tradeResults.filter((r, i) => myTrades[i].winnerLater && myTrades[i].winnerLater !== uid).length,
    tradeNet: r2(myTrades.reduce((acc, t) => {
      const mine = t.result.find((r) => r.uid === uid).total;
      const others = t.result.filter((r) => r.uid !== uid);
      return acc + mine - others.reduce((a, r) => a + r.total, 0) / Math.max(1, others.length);
    }, 0)),
  };
}

// ---------------------------------------------------------------- lineups (week pages)
const lineups = {};
for (const [key, teams] of Object.entries(TW)) {
  lineups[key] = {};
  for (const [uid, t] of Object.entries(teams)) lineups[key][uid] = { pts: t.pts, opt: t.opt, st: t.starters, bn: t.bench.slice(0, 16) };
}

// ---------------------------------------------------------------- players slim
for (const s of seasons) for (const p of s.draft?.picks || []) usedPlayers.add(p.pid);
const players = {};
for (const pid of usedPlayers) {
  if (!pid) continue;
  const p = playersDb[pid];
  const m = playerMeta[pid];
  players[pid] = { n: pName(pid), pos: p?.position || m?.position || (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : ''), team: p?.team || m?.team || '' };
}

// ---------------------------------------------------------------- write
const out = {
  generatedAt: new Date().toISOString(),
  mock: MOCK,
  league: {
    id: current.league_id, name: current.name, avatar: current.avatar, season: +current.season,
    status: current.status, rosterPositions, teams: current.total_rosters,
    scoring: current.scoring_settings?.rec === 1 ? 'PPR' : current.scoring_settings?.rec === 0.5 ? 'Half PPR' : current.scoring_settings?.rec ? `${current.scoring_settings.rec} PPR` : 'Standard',
    type: current.settings?.type === 2 ? 'Dynasty' : current.settings?.type === 1 ? 'Keeper' : 'Redraft',
  },
  managers: mgrOut,
  seasons,
  games,
  lineups,
  trades: trades.map(({ sides, ...t }) => ({
    ...t,
    sides: sides.map((sd) => ({
      uid: sd.uid, team: sd.team,
      gets: { players: sd.gets.players, picks: sd.gets.picks.map((pk) => ({ ...pk, label: pickLabel(pk), became: pickResolution[pk.key]?.pid || null })), faab: sd.gets.faab },
    })),
  })),
  trees: tradeTrees,
  stories,
  records,
  players,
};
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/league.json'), JSON.stringify(out));

// CSV exports
const csv = (rows) => rows.map((r) => r.map((v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\n') + '\n';
const exp = path.join(ROOT, 'public/exports');
fs.mkdirSync(exp, { recursive: true });
fs.writeFileSync(path.join(exp, 'standings.csv'), csv([
  ['season', 'manager', 'team', 'wins', 'losses', 'ties', 'points_for', 'points_against', 'max_points', 'seed', 'final_finish', 'made_playoffs'],
  ...seasons.flatMap((se) => se.standings.map((r) => [se.season, mName(r.uid), r.team, r.w, r.l, r.t, r.pf, r.pa, r.maxPf, r.seed, r.finish ?? '', r.playoffs ? 'yes' : 'no'])),
]));
fs.writeFileSync(path.join(exp, 'games.csv'), csv([
  ['season', 'week', 'type', 'team_a', 'points_a', 'team_b', 'points_b', 'winner', 'margin'],
  ...games.map((g) => [g.s, g.wk, typeLabel[g.type], mName(g.a.u), g.a.p, mName(g.b.u), g.b.p, g.w ? mName(g.w) : 'tie', g.margin]),
]));
fs.writeFileSync(path.join(exp, 'trades.csv'), csv([
  ['date', 'season', 'week', 'manager', 'received', 'win_now_points', 'win_now_grade', 'hindsight_points', 'hindsight_grade'],
  ...out.trades.flatMap((t) => t.sides.map((sd) => {
    const r = t.result.find((x) => x.uid === sd.uid);
    const got = [...sd.gets.players.map(pName), ...sd.gets.picks.map((p) => p.label), ...(sd.gets.faab ? [`$${sd.gets.faab} FAAB`] : [])].join('; ');
    return [new Date(t.ts).toISOString().slice(0, 10), t.s, t.wk, mName(sd.uid), got, r.now, r.gradeNow, r.total, r.gradeLater];
  })),
]));
fs.writeFileSync(path.join(exp, 'managers.csv'), csv([
  ['manager', 'seasons', 'reg_wins', 'reg_losses', 'reg_ties', 'points_for', 'points_against', 'playoff_wins', 'playoff_losses', 'titles', 'playoff_appearances', 'trades'],
  ...Object.values(mgrOut).map((m) => [m.name, m.seasons.length, m.reg.w, m.reg.l, m.reg.t, m.pf, m.pa, m.playoffs.w, m.playoffs.l, m.titles.length, m.playoffApps, m.trades]),
]));
const pairs = [];
for (const m of Object.values(mgrOut)) for (const h of m.h2h) pairs.push([m.name, mName(h.opp), h.w, h.l, h.t, h.pf, h.pa]);
fs.writeFileSync(path.join(exp, 'head-to-head.csv'), csv([['manager', 'opponent', 'wins', 'losses', 'ties', 'points_for', 'points_against'], ...pairs]));

log(`done: ${seasons.length} seasons, ${games.length} games, ${trades.length} trades, ${stories.length} storylines`);
