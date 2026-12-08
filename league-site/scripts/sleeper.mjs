// Thin Sleeper API client with retries and a small concurrency limit.
// Docs: https://docs.sleeper.com
const BASE = 'https://api.sleeper.app/v1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(path, { retries = 4 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(BASE + path, { headers: { accept: 'application/json' } });
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status} for ${path}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      lastErr = e;
      await sleep(400 * 2 ** i);
    }
  }
  throw lastErr;
}

export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

export const api = {
  state: () => get('/state/nfl'),
  league: (id) => get(`/league/${id}`),
  users: (id) => get(`/league/${id}/users`),
  rosters: (id) => get(`/league/${id}/rosters`),
  matchups: (id, week) => get(`/league/${id}/matchups/${week}`),
  transactions: (id, leg) => get(`/league/${id}/transactions/${leg}`),
  winners: (id) => get(`/league/${id}/winners_bracket`),
  losers: (id) => get(`/league/${id}/losers_bracket`),
  drafts: (id) => get(`/league/${id}/drafts`),
  draft: (draftId) => get(`/draft/${draftId}`),
  draftPicks: (draftId) => get(`/draft/${draftId}/picks`),
  players: () => get('/players/nfl'),
};
