# CLAUDE.md — Todo Matrix

## 0. Source of truth (read first, every session)
- **`docs/SRS.md` is the locked source of truth (v1.1).** If code, tests, this file, a comment or a request conflict with the SRS, the SRS wins. Stop and ask.
- `docs/PLAN.md` = schedule, stack, test protocol, traceability matrix.
- `docs/ADR-001-hosting.md` = the hosting decision: **GitHub Pages (static front end) + Supabase (auth, Postgres + RLS, realtime).** Hosting-specific code lives only in `src/storage/SupabaseAdapter.ts`, `src/auth/SupabaseAuthProvider.ts`, `supabase/` and `.github/workflows/`.

## 1. Scope boundaries (hard rules)
1. **Build only what the SRS specifies.** No extra features, settings, screens, "nice touches" or speculative abstractions. If something seems missing, propose a Change Request (SRS §9) and wait.
2. **Never edit `docs/SRS.md`** except to apply a Change Request the product owner has explicitly approved in conversation (add a change-log row, bump the version, update the affected rows and the PLAN matrix).
3. Out-of-scope list (SRS §7) is final: no email, attachments, comments, native apps, push-when-closed, Google sync (until M6 via a CR).
4. **No external services other than GitHub Pages and Supabase** (ADR-001). No analytics, trackers or runtime CDNs. **Secrets:** only the Supabase URL and anon key reach the client, via `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` from `.env.local` (git-ignored) or Actions secrets. The service-role key never enters the repo, the bundle or a chat. Every table has RLS enabled, with policy tests.
5. **New dependencies** only with a reason added to PLAN.md §2 in the same commit. Prefer the platform and the existing deps.
6. If a requirement is ambiguous, pick the simplest reading that satisfies its acceptance criteria, note it in the commit message, and mention it in the end-of-day report. If two readings would change what the user sees, ask.

## 2. Workflow — recursive testing (mandatory)
For every requirement (see PLAN.md §5 for detail):
1. Write failing tests first, titled `[REQ-ID] …`. Confirm they fail for the right reason.
2. Implement the minimum to pass.
3. Run the **full** suite: `npm run verify`.
4. If anything is red: find the root cause, fix, re-run the full suite. Loop until green.
5. UI requirement: take Playwright screenshots at 390 px and 1280 px and check them against §4 below.
6. Update the PLAN.md §6 matrix row (test file + status).
7. Commit with the REQ-IDs in the message, e.g. `feat(PRI-2): drag between quadrants sets flags`.

**Never:** skip, `.only`, `.skip`, weaken, or delete a test to get green; mark a requirement done while any test is red; claim something works without having run the command and seen the output.

End of each sprint: full regression → tag `m<N>` → write `docs/acceptance/day-N.md` (steps for the owner + automated results) → report status per REQ-ID → ask the owner to run the acceptance check. **Publishing or deploying needs the owner's explicit OK each time.**

## 3. Commands
| Command | Does |
|---|---|
| `npm run dev` | Dev server (run it in an InTerm pill, not a background shell) |
| `npm run build` | Static production build → `dist/` (GitHub Pages sub-path) |
| `npm test` | Vitest unit tests |
| `npm run e2e` | Playwright (desktop Chromium + Mobile Chrome 390 px) |
| `npm run verify` | typecheck + lint + unit + e2e. **The definition of green.** |
| `npm run test:db` | RLS/auth/realtime tests against Supabase (`npx supabase start`; env from `npx supabase status -o env`) |
| `npm run e2e:supabase` | The full Playwright suite against the local Supabase stack (plus the offline CAP-5 test). Run before a sprint ends. |

## 4. UI rules (SRS §5, enforced in review)
- Greyscale surfaces and text with one muted accent. **Color appears only as dots ≤ 8 px.** No colored card backgrounds, headers, banners or chunks.
- Quadrant dots: Q1 `#C2554D`, Q2 `#4A7BB7`, Q3 `#C9A227`, Q4 `#8A8F98`. Priority is shown by dot shape (filled / thick ring / thin ring / none), not hue.
- Every dot has a text label or `aria-label`. Color is never the only signal.
- One system sans-serif, sizes 12/14/18, weights 400/600, 8 px grid, thin line icons, at most one subtle shadow.
- Mobile first: works at 360 px, touch targets ≥ 40 px, all drag and drop works with touch and has a keyboard alternative.
- Design tokens live in `src/app.css`. Don't put hard-coded colors in components.

## 5. Code rules
- **i18n:** no hard-coded user-facing strings. Every string goes in both `src/i18n/en.json` and `src/i18n/es.json` in the same commit.
- **Persistence only through `src/storage/Storage.ts`.** Domain code (`src/domain/`) is pure: no I/O, no adapter imports.
- **Security:** render all user and shared data as text. Never use `{@html}` or `innerHTML` with data. Validate stored, imported and remote data with zod. Passwords are never stored, logged or exported by the client: Supabase hashes them server-side, and LocalAuthProvider (dev/tests only) uses PBKDF2 ≥ 210k. No secrets in the repo or bundle. Treat shared data as untrusted.
- **Sharing rights** (SHR-3) are enforced in domain functions, not just hidden in the UI.
- Keep files focused. Match the existing structure (PLAN.md §3). No dead code or commented-out blocks.
- TypeScript strict. No `any` without a one-line reason.

## 6. Git
- **Never add `Co-Authored-By` or any other co-sign or attribution trailer to commits.** Commits are authored by the configured git user only.
- Commit per requirement or logical step, with REQ-IDs in the message. Don't commit secrets, `.env`, or local settings.
- Work on `main` only if the owner says so. Otherwise use a branch per sprint (`sprint-1`, …).

## 7. Reporting
At the end of a work session or sprint, report: REQ-IDs done (tests green), in progress, blocked (with the reason), any ambiguity calls you made, and the exact `npm run verify` result. Report failures honestly, with the output.
