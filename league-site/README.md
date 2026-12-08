# League Almanac

A history site for the Sleeper fantasy league `1315876306482630656`. It covers every season back to the league's first, plus:

- **Seasons**: standings, max-points and all-play records, playoff brackets, draft boards, and box scores for every week with full lineups.
- **Managers**: Sleeper usernames, every team name they've used, finishes by season, rivals, franchise players and trade record.
- **Head to head**: pick any two managers to see every meeting. You can share the link.
- **Trades**: every trade gets two grades.
  - *Win-now* counts the starting points the incoming players scored for their new team in the season of the trade.
  - *Hindsight* follows everything received for as long as it stayed on the roster. That includes the players picks were used on, and whatever any piece was later flipped for.
- **Trade web**: each trade page has a tree that starts at the trade and follows every player and pick through later drafts and trades.
- **Storylines**: found automatically. Examples: career games that sank a team, stars left on the bench in close losses, revenge games against an old team, title game MVPs, lopsided trades, and schedule luck.
- **Record book**, plus CSV downloads of standings, games, trades and head-to-head records.

## How it works

`scripts/build-data.mjs` runs before every build. It pulls all seasons from the public Sleeper API by following `previous_league_id`, does all the math, and writes `data/league.json` and `public/exports/*.csv`. Next.js then builds every page as static HTML, so the site is fast and needs no database.

## Deploy to Vercel

1. Push this folder to a new GitHub repo.
2. In Vercel, choose **Add New > Project** and import the repo. The defaults are right: Next.js framework, `npm run build`.
3. Deploy. The first build takes a minute or two while it downloads the league data.

To use a different league, set the environment variable `LEAGUE_ID` in Vercel.

### Keeping it current

The data refreshes on every deploy. To refresh automatically during the season:

1. In Vercel, go to **Project Settings > Git > Deploy Hooks** and create a hook for `main`.
2. In GitHub, go to **Settings > Secrets and variables > Actions** and add the hook URL as `VERCEL_DEPLOY_HOOK`.

`.github/workflows/refresh.yml` will then rebuild the site every Tuesday and Friday morning. You can also run it by hand from the Actions tab.

## Run locally

```bash
npm install
npm run dev          # fetches league data the first time, then starts the site
npm run data         # re-fetch the data
npm run data:mock    # use a made-up league instead (no internet needed)
```

## Notes on the numbers

- "Starting points" means points a player scored while in that manager's starting lineup. Bench points don't count toward trade grades.
- A traded player's value stops counting when he leaves the roster (traded, dropped or released). If he was traded, the web keeps following what came back.
- Grades need a minimum amount of data. Trades with very few points on either side show "—" until more games are played.
- Weeks in progress are left out until Sleeper marks them as scored.
