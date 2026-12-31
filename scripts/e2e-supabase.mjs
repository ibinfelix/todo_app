// Runs the Playwright suite against the local Supabase stack (`npx supabase start` first).
// Reads the local URL + anon key from `supabase status`; nothing is written to disk.
import { execSync, spawnSync } from 'node:child_process';

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((l) => /^([A-Z_]+)="?([^"]*)"?$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
if (!env.API_URL || !env.ANON_KEY) {
  console.error('Local Supabase is not running: npx supabase start');
  process.exit(1);
}
const r = spawnSync('npx', ['playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, E2E_BACKEND: 'supabase', VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_ANON_KEY: env.ANON_KEY },
});
process.exit(r.status ?? 1);
