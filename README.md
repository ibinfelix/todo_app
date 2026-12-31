# Todo Matrix

A personal to-do app that combines quick notes, tasks and the Eisenhower matrix.
Ideas go into an inbox, get curated and prioritised, become tasks in a quadrant and a category,
and can be scheduled on a calendar. Lists and single items can be shared with other users.

- Requirements (source of truth): [`docs/SRS.md`](docs/SRS.md)
- Plan, test protocol and traceability: [`docs/PLAN.md`](docs/PLAN.md)
- Hosting decision: [`docs/ADR-001-hosting.md`](docs/ADR-001-hosting.md)
- Rules for working on the code: [`CLAUDE.md`](CLAUDE.md)

## How it runs

- **Front end:** a static Svelte 5 + TypeScript build, served by GitHub Pages.
- **Back end:** Supabase (login, Postgres with Row Level Security, live updates).
- **Offline:** changes are saved on the device first and uploaded when there is a connection.
  A service worker keeps the app itself available offline.
- **No Supabase configured?** The app falls back to a device-local mode (everything stays in this
  browser). It is used for development and the default test run.

## Develop

```bash
npm install
npm run dev            # http://localhost:5173 (device-local mode unless .env.local has Supabase keys)
npm run verify         # typecheck + lint + unit + browser tests: the definition of green
```

Optional, with Docker running:

```bash
npx supabase start -x storage-api,imgproxy,studio,edge-runtime,logflare,vector,postgres-meta,supavisor,mailpit
npm run test:db        # RLS / auth / realtime tests (SUPABASE_URL + SUPABASE_ANON_KEY from `npx supabase status -o env`)
npm run e2e:supabase   # the whole browser suite against local Supabase, incl. offline and two-user tests
npm run e2e:firefox    # the browser suite in Firefox (npx playwright install firefox, once)
```

To use your own Supabase project while developing, put these in `.env.local` (git-ignored):

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

Only the URL and the anon key ever reach the browser. The anon key is public by design; the
service-role key must never be put in this repo, the build or a chat.

## Deploy (owner)

1. Create a Supabase project. In **Authentication → Providers → Email**, turn **Confirm email off**.
2. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. In the GitHub repo, **Settings → Secrets and variables → Actions**, add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. **Settings → Pages → Source: GitHub Actions.**
5. Merge to `main`. The workflow runs the full test suite, then publishes to
   `https://<user>.github.io/<repo>/`. A second workflow pings the database every 3 days so the
   free tier does not pause.

Password reset (AUTH-7) is manual: the owner sets a new password for the user in the Supabase
dashboard (**Authentication → Users**), because no email is ever sent.

## Browsers

Android Chrome and desktop Chrome, Edge and Firefox are tested automatically.
iOS Safari is best-effort (NFR-8). Known gaps there:

- Reminders only appear as in-app messages; web notifications need the app added to the home screen
  (iOS 16.4+), and even then only while it is open.
- Long-press drag works, but iOS may show its text-selection magnifier on a slow press.
- Safari can evict offline data for sites that have not been opened for several weeks.
