// Synthetic Sleeper league used to test the pipeline offline (MOCK=1).
// It mimics the shape of real Sleeper API responses: 10 teams, a dynasty
// league that renews each season, trades with picks, rookie drafts,
// median scoring off, 6-team playoffs, and one manager change.

let seed = 1337;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = rnd();
  while (!v) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const FIRST = ['Jalen','Tyler','Marcus','Derrick','Caleb','Jordan','Bijan','Amon','Puka','Garrett','Brock','Kyren','Davante','Tee','Rashee','Jahmyr','Drake','Malik','Zay','Chris','Isiah','Javonte','Rome','Xavier','Keenan','Trey','DeVonta','Jaylen','Breece','Nico','Sam','Kenneth','Dalton','Evan','Cole','Tank','Ladd','Brian','Hollywood','Dontayvion'];
const LAST = ['Hurts','Lockett','Harrison','Henry','Williams','Love','Robinson','St. Brown','Nacua','Wilson','Purdy','Williams','Adams','Higgins','Rice','Gibbs','London','Nabers','Flowers','Olave','Pacheco','Carter','Odunze','Worthy','Allen','McBride','Smith','Waddle','Hall','Collins','LaPorta','Walker','Kincaid','Engram','Kmet','Dell','McConkey','Thomas','Brown','Wicks'];
const NFL = ['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX','KC','LV','LAC','LAR','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SF','SEA','TB','TEN','WAS'];
const POS_MEAN = { QB: [17, 5], RB: [10, 5], WR: [10, 5], TE: [7, 3.5], K: [8, 1.5], DEF: [7, 2] };

const players = {};
const quality = {};
let nextPid = 1000;
function makePlayer(pos, rookie = false) {
  const pid = String(nextPid++);
  players[pid] = {
    player_id: pid,
    first_name: pick(FIRST),
    last_name: pick(LAST),
    position: pos,
    fantasy_positions: [pos],
    team: pick(NFL),
  };
  const [m, s] = POS_MEAN[pos];
  quality[pid] = Math.max(2, m + gauss() * s - (rookie ? 2 : 0));
  return pid;
}
for (const t of NFL) {
  players[t] = { player_id: t, first_name: t, last_name: 'Defense', position: 'DEF', fantasy_positions: ['DEF'], team: t };
  quality[t] = Math.max(3, 7 + gauss() * 2);
}
const pool = { QB: [], RB: [], WR: [], TE: [], K: [] };
for (const [pos, n] of [['QB', 36], ['RB', 70], ['WR', 90], ['TE', 36], ['K', 20]]) for (let i = 0; i < n; i++) pool[pos].push(makePlayer(pos));

const USERS = [
  ['u1', 'masm', 'Rosemount Riveters'], ['u2', 'GridironGreg', 'Greg Who?'], ['u3', 'tdTina', 'Tina Turnovers'],
  ['u4', 'BenchWarmerBill', 'Bill Me Later'], ['u5', 'kwame_k', 'Kwame Time'], ['u6', 'SackMaster', 'Sack Lunch'],
  ['u7', 'puntgod', 'Fourth & Forever'], ['u8', 'JessFF', 'Jess Another Win'], ['u9', 'dynastyDan', 'Dan Marino Sauce'],
  ['u10', 'lou_n', 'Lou Gehrig Did It'], ['u11', 'newguyNate', 'Nate Expectations'],
];
const ROSTER_POSITIONS = ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'FLEX', 'SUPER_FLEX', 'K', 'DEF', ...Array(13).fill('BN')];
const SEASONS = [2023, 2024, 2025, 2026];
const CURRENT = 2026;
const LAST_SCORED = 13;
const leagueId = (s) => (s === CURRENT ? '1315876306482630656' : `9000000000000${s}`);

const store = {}; // path -> response
const put = (p, v) => (store[p] = v);

// roster ownership through time
const owners = { 1: 'u1', 2: 'u2', 3: 'u3', 4: 'u4', 5: 'u5', 6: 'u6', 7: 'u7', 8: 'u8', 9: 'u9', 10: 'u10' };
const rosters = {};
for (let r = 1; r <= 10; r++) rosters[r] = new Set();
// pick ownership: key `${season}-${round}-${origRid}` -> rid
const pickOwner = {};
const ensurePicks = (season) => {
  for (let rd = 1; rd <= 4; rd++) for (let r = 1; r <= 10; r++) {
    const k = `${season}-${rd}-${r}`;
    if (!(k in pickOwner)) pickOwner[k] = r;
  }
};

let ts = Date.UTC(2023, 7, 20);
const tick = (days = 1) => (ts += days * 86400000 + ri(0, 3600000));

function snakeDraft(season, lid, rounds, poolIds, orderRids, type) {
  const draftId = `${lid}-d${type}`;
  const slotToRoster = {};
  orderRids.forEach((rid, i) => (slotToRoster[i + 1] = rid));
  const picks = [];
  const avail = [...poolIds].sort((a, b) => quality[b] - quality[a] + gauss() * 2);
  let no = 1;
  for (let rd = 1; rd <= rounds; rd++) {
    const order = type === 'startup' && rd % 2 === 0 ? [...orderRids].reverse() : orderRids;
    order.forEach((origRid) => {
      const slot = orderRids.indexOf(origRid) + 1;
      const holder = type === 'startup' ? origRid : pickOwner[`${season}-${rd}-${origRid}`];
      const pid = avail.splice(Math.min(avail.length - 1, ri(0, 2)), 1)[0];
      rosters[holder].add(pid);
      const p = players[pid];
      picks.push({
        round: rd, pick_no: no++, draft_slot: slot, roster_id: holder, picked_by: owners[holder], player_id: pid,
        is_keeper: null, metadata: { first_name: p.first_name, last_name: p.last_name, position: p.position, team: p.team },
      });
    });
  }
  put(`/draft/${draftId}/picks`, picks);
  put(`/draft/${draftId}`, { draft_id: draftId, season: String(season), status: 'complete', type: type === 'startup' ? 'snake' : 'linear', slot_to_roster_id: slotToRoster, settings: { rounds } });
  return { draft_id: draftId, season: String(season), status: 'complete', type: type === 'startup' ? 'snake' : 'linear', slot_to_roster_id: slotToRoster, settings: { rounds }, start_time: tick(0) };
}

function chooseStarters(rid) {
  const pl = [...rosters[rid]];
  const used = new Set();
  const elig = { QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'], FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] };
  const starters = [];
  for (const slot of ROSTER_POSITIONS.filter((s) => s !== 'BN')) {
    const cand = pl.filter((p) => !used.has(p) && elig[slot].includes(players[p].position))
      .sort((a, b) => quality[b] + gauss() * 3 - quality[a]);
    const c = cand[0] || '0';
    used.add(c);
    starters.push(c);
  }
  return starters;
}

function playWeek(lid, week, pairings) {
  const out = [];
  for (let rid = 1; rid <= 10; rid++) {
    const starters = chooseStarters(rid);
    const pp = {};
    for (const p of rosters[rid]) pp[p] = Math.round(Math.max(-2, quality[p] + gauss() * quality[p] * 0.55 + (rnd() < 0.03 ? 20 : 0)) * 100) / 100;
    const sp = starters.map((p) => (p === '0' ? 0 : pp[p]));
    const pts = Math.round(sp.reduce((a, b) => a + b, 0) * 100) / 100;
    out.push({ roster_id: rid, matchup_id: pairings ? pairings[rid] ?? null : null, points: pts, custom_points: null, starters, starters_points: sp, players: [...rosters[rid]], players_points: pp });
  }
  put(`/league/${lid}/matchups/${week}`, out);
  return Object.fromEntries(out.map((m) => [m.roster_id, m.points]));
}

function roundRobin(week) {
  const teams = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const r = (week - 1) % 9;
  const rot = [teams[0], ...teams.slice(1).slice(r), ...teams.slice(1).slice(0, r)];
  const m = {};
  for (let i = 0; i < 5; i++) { m[rot[i]] = i + 1; m[rot[9 - i]] = i + 1; }
  return m;
}

function makeTrade(season, lid, leg, txs, minPickSeason) {
  const a = ri(1, 10);
  let b = ri(1, 10);
  while (b === a) b = ri(1, 10);
  const adds = {}, drops = {}, dps = [];
  for (const [from, to] of [[a, b], [b, a]]) {
    const n = ri(1, 2);
    const list = [...rosters[from]];
    for (let i = 0; i < n && list.length > 15; i++) {
      const p = list.splice(ri(0, list.length - 1), 1)[0];
      if (adds[p]) continue;
      adds[p] = to; drops[p] = from;
    }
    if (rnd() < 0.55) {
      const own = Object.entries(pickOwner).filter(([k, v]) => v === from && +k.split('-')[0] >= minPickSeason);
      if (own.length) {
        const [k] = pick(own);
        const [s, rd, orig] = k.split('-').map(Number);
        dps.push({ season: String(s), round: rd, roster_id: orig, previous_owner_id: from, owner_id: to });
        pickOwner[k] = to;
      }
    }
  }
  if (!Object.keys(adds).length && !dps.length) return;
  for (const [p, to] of Object.entries(adds)) { rosters[drops[p]].delete(p); rosters[to].add(p); }
  txs.push({
    transaction_id: `${lid}${leg}${txs.length}${ri(100, 999)}`, type: 'trade', status: 'complete', leg, created: tick(0.3), status_updated: ts,
    roster_ids: [a, b], consenter_ids: [a, b], creator: owners[a], adds: Object.keys(adds).length ? adds : null, drops: Object.keys(drops).length ? drops : null,
    draft_picks: dps, waiver_budget: rnd() < 0.15 ? [{ sender: a, receiver: b, amount: ri(1, 20) }] : [], settings: null, metadata: null,
  });
}

function waiver(season, lid, leg, txs) {
  const r = ri(1, 10);
  const owned = new Set(Object.values(rosters).flatMap((s) => [...s]));
  const fa = Object.keys(players).filter((p) => !owned.has(p) && players[p].position !== 'DEF');
  if (!fa.length) return;
  const add = pick(fa);
  const drop = [...rosters[r]].sort((x, y) => quality[x] - quality[y])[0];
  rosters[r].delete(drop); rosters[r].add(add);
  txs.push({ transaction_id: `${lid}w${leg}${txs.length}`, type: rnd() < 0.5 ? 'waiver' : 'free_agent', status: 'complete', leg, created: tick(0.2), roster_ids: [r], adds: { [add]: r }, drops: { [drop]: r }, draft_picks: [], waiver_budget: [] });
}

let prevStandingsOrder = null;
SEASONS.forEach((season, si) => {
  const lid = leagueId(season);
  if (season === 2025) owners[7] = 'u11'; // manager change
  ensurePicks(season); ensurePicks(season + 1); ensurePicks(season + 2);
  const txByLeg = {};
  const drafts = [];
  // age players
  for (const p of Object.keys(quality)) quality[p] = Math.max(1.5, quality[p] + gauss() * 1.6);
  if (si === 0) {
    const all = [...pool.QB, ...pool.RB, ...pool.WR, ...pool.TE, ...pool.K, ...NFL];
    drafts.push(snakeDraft(season, lid, 22, all, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'startup'));
  } else {
    // offseason trades in the new league, before the rookie draft
    const off = (txByLeg[1] = []);
    for (let i = 0; i < 4; i++) makeTrade(season, lid, 1, off, season);
    const rookies = [];
    for (const [pos, n] of [['QB', 5], ['RB', 14], ['WR', 16], ['TE', 5]]) for (let i = 0; i < n; i++) rookies.push(makePlayer(pos, true));
    drafts.push(snakeDraft(season, lid, 4, rookies, prevStandingsOrder, 'rookie'));
    // trim rosters
    for (let r = 1; r <= 10; r++) while (rosters[r].size > 26) {
      const drop = [...rosters[r]].sort((x, y) => quality[x] - quality[y])[0];
      rosters[r].delete(drop);
      off.push({ transaction_id: `${lid}cut${r}${rosters[r].size}`, type: 'free_agent', status: 'complete', leg: 1, created: tick(0.01), roster_ids: [r], adds: null, drops: { [drop]: r }, draft_picks: [], waiver_budget: [] });
    }
  }
  put(`/league/${lid}/drafts`, drafts);

  const lastWeek = season === CURRENT ? LAST_SCORED + 1 : 17;
  const rec = {};
  for (let r = 1; r <= 10; r++) rec[r] = { w: 0, l: 0, t: 0, pf: 0, pa: 0 };
  const weekScores = {};
  for (let week = 1; week <= lastWeek; week++) {
    tick(7);
    const txs = (txByLeg[week] ||= []);
    if (rnd() < 0.6 && week <= 12) makeTrade(season, lid, week, txs, season + 1);
    if (rnd() < 0.3 && week <= 12) makeTrade(season, lid, week, txs, season + 1);
    for (let i = 0; i < 3; i++) waiver(season, lid, week, txs);
    const reg = week <= 14;
    const pair = reg ? roundRobin(week) : null;
    const pts = playWeek(lid, week, pair);
    weekScores[week] = pts;
    if (reg && week <= (season === CURRENT ? LAST_SCORED : 14)) {
      const groups = {};
      for (const [rid, m] of Object.entries(pair)) (groups[m] ||= []).push(+rid);
      for (const [x, y] of Object.values(groups)) {
        rec[x].pf += pts[x]; rec[x].pa += pts[y]; rec[y].pf += pts[y]; rec[y].pa += pts[x];
        if (pts[x] > pts[y]) { rec[x].w++; rec[y].l++; } else if (pts[y] > pts[x]) { rec[y].w++; rec[x].l++; } else { rec[x].t++; rec[y].t++; }
      }
    }
  }
  for (let leg = 0; leg <= 18; leg++) put(`/league/${lid}/transactions/${leg}`, txByLeg[leg] || []);

  const seeds = Object.keys(rec).map(Number).sort((a, b) => rec[b].w - rec[a].w || rec[b].pf - rec[a].pf);
  prevStandingsOrder = [...seeds].reverse();
  const win = (r, a, b) => (weekScores[r][a] >= weekScores[r][b] ? [a, b] : [b, a]);
  let wb = [], lb = [];
  if (season !== CURRENT) {
    const [s1, s2, s3, s4, s5, s6] = seeds;
    const [w1, l1] = win(15, s3, s6), [w2, l2] = win(15, s4, s5);
    const [w3, l3] = win(16, s1, w2), [w4, l4] = win(16, s2, w1);
    const [w5, l5] = win(17, w3, w4), [w6, l6] = win(17, l3, l4), [w7, l7] = win(17, l1, l2);
    wb = [
      { r: 1, m: 1, t1: s3, t2: s6, w: w1, l: l1 }, { r: 1, m: 2, t1: s4, t2: s5, w: w2, l: l2 },
      { r: 2, m: 3, t1: s1, t2: w2, w: w3, l: l3, t2_from: { w: 2 } }, { r: 2, m: 4, t1: s2, t2: w1, w: w4, l: l4, t2_from: { w: 1 } },
      { r: 2, m: 5, t1: l1, t2: l2, w: w7, l: l7, t1_from: { l: 1 }, t2_from: { l: 2 }, p: 5 },
      { r: 3, m: 6, t1: w3, t2: w4, w: w5, l: l5, t1_from: { w: 3 }, t2_from: { w: 4 }, p: 1 },
      { r: 3, m: 7, t1: l3, t2: l4, w: w6, l: l6, t1_from: { l: 3 }, t2_from: { l: 4 }, p: 3 },
    ];
    const [b7, b8, b9, b10] = seeds.slice(6);
    const [x1, y1] = win(15, b7, b10), [x2, y2] = win(15, b8, b9);
    const [x3, y3] = win(16, y1, y2);
    lb = [{ r: 1, m: 1, t1: b7, t2: b10, w: x1, l: y1 }, { r: 1, m: 2, t1: b8, t2: b9, w: x2, l: y2 }, { r: 2, m: 3, t1: y1, t2: y2, w: x3, l: y3, p: 1 }];
  } else {
    const [s1, s2, s3, s4, s5, s6] = seeds;
    wb = [{ r: 1, m: 1, t1: s3, t2: s6, w: null, l: null }, { r: 1, m: 2, t1: s4, t2: s5, w: null, l: null }];
  }
  put(`/league/${lid}/winners_bracket`, wb);
  put(`/league/${lid}/losers_bracket`, lb);

  put(`/league/${lid}/users`, Object.values(owners).map((uid) => {
    const u = USERS.find((x) => x[0] === uid);
    return { user_id: uid, display_name: u[1], avatar: null, metadata: { team_name: season === 2024 && uid === 'u3' ? 'Tina Two-Point' : u[2] } };
  }));
  put(`/league/${lid}/rosters`, Object.keys(rosters).map((r) => ({
    roster_id: +r, owner_id: owners[r], co_owners: null, players: [...rosters[r]], starters: [],
    settings: { wins: rec[r].w, losses: rec[r].l, ties: rec[r].t, fpts: Math.floor(rec[r].pf), fpts_decimal: Math.round((rec[r].pf % 1) * 100), fpts_against: Math.floor(rec[r].pa), fpts_against_decimal: Math.round((rec[r].pa % 1) * 100) },
  })));
  put(`/league/${lid}`, {
    league_id: lid, name: 'The Rosemount Dynasty League', season: String(season), sport: 'nfl', avatar: null,
    status: season === CURRENT ? 'in_season' : 'complete', total_rosters: 10,
    previous_league_id: si === 0 ? null : leagueId(SEASONS[si - 1]),
    roster_positions: ROSTER_POSITIONS,
    settings: { playoff_week_start: 15, playoff_teams: 6, num_teams: 10, type: 2, playoff_round_type: 0, league_average_match: 0, last_scored_leg: season === CURRENT ? LAST_SCORED : 17, leg: season === CURRENT ? LAST_SCORED + 1 : 17 },
    scoring_settings: { rec: 1 },
  });
});

put('/state/nfl', { season: String(CURRENT), season_type: 'regular', week: LAST_SCORED + 1, display_week: LAST_SCORED + 1, leg: LAST_SCORED + 1 });
put('/players/nfl', players);

const get = async (p) => (p in store ? JSON.parse(JSON.stringify(store[p])) : null);
export const api = {
  state: () => get('/state/nfl'),
  league: (id) => get(`/league/${id}`),
  users: (id) => get(`/league/${id}/users`),
  rosters: (id) => get(`/league/${id}/rosters`),
  matchups: (id, w) => get(`/league/${id}/matchups/${w}`),
  transactions: (id, l) => get(`/league/${id}/transactions/${l}`),
  winners: (id) => get(`/league/${id}/winners_bracket`),
  losers: (id) => get(`/league/${id}/losers_bracket`),
  drafts: (id) => get(`/league/${id}/drafts`),
  draft: (d) => get(`/draft/${d}`),
  draftPicks: (d) => get(`/draft/${d}/picks`),
  players: () => get('/players/nfl'),
};
export const MOCK_LEAGUE_ID = leagueId(CURRENT);
