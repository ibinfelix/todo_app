// NFR-8: runs the Playwright suite in desktop Firefox (`npx playwright install firefox` once).
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['playwright', 'test', '--project=firefox', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, E2E_FIREFOX: '1' },
});
process.exit(r.status ?? 1);
