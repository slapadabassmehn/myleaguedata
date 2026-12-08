// Used by `npm run dev`: build data once if it doesn't exist yet.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
if (!fs.existsSync(new URL('../data/league.json', import.meta.url))) {
  execSync('node scripts/build-data.mjs', { stdio: 'inherit' });
}
