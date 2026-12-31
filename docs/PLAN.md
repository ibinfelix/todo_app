# Delivery Plan — Todo Matrix MVP

Source of truth: `docs/SRS.md` v1.1 (LOCKED). This plan schedules SRS requirements and adds none of its own.

## 1. Overview
- **Team:** product owner plus Claude Code, which works on its own: it writes the code and tests, runs them, fixes them, and reports.
- **Cadence:** 5 one-day sprints. Each day ends with a milestone and a ≤ 5-minute acceptance check by the product owner.
- **Hosting:** decided (ADR-001 Option B): GitHub Pages + Supabase.

## 2. Stack & dependencies
| Concern | Choice | Reason |
|---|---|---|
| UI framework | Svelte 5 + TypeScript | Small bundle, fast to build, reactive stores suit offline-first state. |
| Build | Vite (`base` = `/<repo>/`), hash routing | NFR-9 static bundle for GitHub Pages. |
| Backend | `@supabase/supabase-js` | Auth, Postgres + Row Level Security, Realtime (ADR-001 B). |
| Deploy | GitHub Actions → GitHub Pages; scheduled keep-alive ping | NFR-9, SRS §6. |
| DB schema | SQL migrations in `supabase/migrations/` + RLS policy tests (pgTAP-style SQL run via Supabase CLI, or API-level tests) | SHR-3, SHR-7. |
| Drag and drop | `svelte-dnd-action` | Touch support (NFR-2), keyboard accessibility. |
| Recurrence | `rrule` | RFC 5545 RRULE parse and expand (SCH-2). |
| ICS parse | `ical.js` | Robust import (ICS-2). The writer is hand-written for control (ICS-1). |
| Local DB | `idb` | IndexedDB outbox and cache (CAP-5). |
| Validation | `zod` | Schema validation of all stored and imported data (NFR-6). |
| Unit tests | Vitest + @testing-library/svelte | Fast loop. |
| E2E tests | Playwright (Chromium + Mobile Chrome emulation; WebKit best-effort) | Multi-context multi-user tests, screenshots. |
| Accessibility tests | `@axe-core/playwright` (dev only) | NFR-4: automated WCAG 2.1 AA checks (contrast, names, roles) on every view in e2e. |
| ICS validation in tests | An RFC 5545 checker in the test utils (folding, CRLF, required properties) | ICS-1. |

Any new dependency must be added to this table with a reason (CLAUDE.md rule).

## 3. Architecture summary
```
src/
  domain/      item.ts, category.ts, share.ts, stage.ts, quadrant.ts, recurrence.ts  (pure logic, no I/O)
  storage/     Storage.ts (interface), MemoryAdapter.ts, IndexedDBAdapter.ts, SupabaseAdapter.ts, outbox.ts, sync.ts
  auth/        AuthProvider.ts (interface), LocalAuthProvider.ts (PBKDF2, dev/tests), SupabaseAuthProvider.ts, session.ts
  ics/         writeIcs.ts, readIcs.ts
  i18n/        index.ts, en.json, es.json
  stores/      items, categories, filters, session, sync-status
  ui/          components/ (Card, Dot, QuickAdd, DetailPanel, FilterBar, …)
               views/ (Inbox, Pipeline, Matrix, CalendarWeek, CalendarMonth, Agenda, ListView, Settings, Login)
  app.css      design tokens (UI-1..5)
tests/
  unit/        *.test.ts  (tagged [REQ-ID])
  e2e/         *.spec.ts  (tagged [REQ-ID]); fixtures/fake-db-server.ts (test-only)
supabase/      migrations/*.sql (schema + RLS), tests/ (policy tests)
.github/workflows/  deploy.yml (Pages), keepalive.yml
docs/          SRS.md, PLAN.md, ADR-001-hosting.md, acceptance/day-N.md
```
The **Storage interface** is the only seam to persistence. Domain logic never imports an adapter directly.

## 4. Milestones & sprints

### M0 — Platform verified (Day 1, first 2 h)
Runs the ADR-001 revised spike for Option B (placeholder-email signup, RLS isolation/share/revoke, realtime, Pages deploy on Android). **Needs from the owner:** the GitHub remote and the Supabase URL + anon key. Until then, Sprint 1 proceeds on the Local/Memory/IndexedDB providers, and the spike runs as soon as the keys arrive. **Exit:** all spike steps pass, or ADR-001 is re-opened.

### Sprint 1 (Day 1) → **M1 Capture loop**
| Task | REQ |
|---|---|
| `git init`, Vite + Svelte + TS scaffold, Pages-ready build, Vitest + Playwright set up, `npm run verify`, deploy workflow | NFR-9, NFR-10 |
| Design tokens + `Dot` component + theme (light/dark) | UI-1..5 |
| i18n store + en/es dictionaries + locale date formatting | AUTH-6, NFR-5 |
| Storage interface, MemoryAdapter, IndexedDBAdapter, SupabaseAdapter + schema/RLS migration | C-5 |
| Sign up / log in / log out / change password (Local + Supabase providers) | AUTH-1..5, AUTH-7 |
| Quick capture + Inbox + note body + checklist | CAP-1..4, CAP-6 |
| Offline outbox + sync indicator | CAP-5, NFR-7 |
| Mobile shell (bottom bar, floating +) and desktop shell (sidebar, detail panel) | UI-6, UI-7 |
**Acceptance (owner, 5 min):** sign up on phone and desktop, capture 5 ideas (one offline), add a checklist, switch to ES.

### Sprint 2 (Day 2) → **M2 Prioritize**
| Task | REQ |
|---|---|
| Detail panel with autosave, P1–P4 selector | CUR-1, CUR-2 |
| Discard (undo) / archive / merge | CUR-3, CUR-4 |
| Pipeline board with drag and drop + promote | CUR-5, CUR-6 |
| Eisenhower matrix, Unsorted tray, drag and drop, order, keyboard moves | PRI-1..5 |
| Categories: defaults, manage, assign, list view | CAT-1..4 |
| Quick views, filter bar, filters across layouts, saved views | FLT-1..4 |
**Acceptance:** curate 5 ideas into tasks, drag them across quadrants on the phone, filter by Q1 + Work.

### Sprint 3 (Day 3) → **M3 Calendar**
| Task | REQ |
|---|---|
| Date/time scheduling, stage auto-transition, complete + undo | SCH-1, SCH-7 |
| Recurrence presets and custom, next-occurrence on completion | SCH-2 |
| Reminders (Notification API + toast fallback) | SCH-3 |
| Week view (slots, all-day row, drag, resize), Month view, mobile agenda | SCH-4..6 |
| ICS writer + reader + import preview + upsert by UID + round trip | ICS-1..3 |
| JSON export/import | DAT-1, DAT-2 |
**Acceptance:** schedule a weekly task by drag, export `.ics`, import it into the phone calendar, see the alarm.

### Sprint 4 (Day 4) → **M4 Multi-user**
| Task | REQ |
|---|---|
| Username directory, invite to item, invite to category | SHR-1, SHR-2 |
| Rights enforcement (owner vs member) in domain + UI | SHR-3 |
| Revoke, shared markers, members list | SHR-4, SHR-5 |
| Concurrent edit merge (field LWW, checklist merge by id), "updated by" note | SHR-6 |
| Isolation tests across all views, search and export | SHR-7 |
| Two-user e2e suite (two browser contexts against a local Supabase via CLI/Docker if available, otherwise the shared fake DB) + RLS API tests | NFR-10 |
**Acceptance:** two accounts (two devices): invite to a list, both edit, revoke, confirm it disappears.

### Sprint 5 (Day 5) → **M5 MVP v1.0**
| Task | REQ |
|---|---|
| Responsive sweep 360–1920, touch drag on real Android | NFR-1, NFR-2 |
| Accessibility audit (axe in Playwright), keyboard paths, contrast | NFR-4 |
| Performance: 1,000-item fixture, bundle size, load time | NFR-3 |
| Security sweep: no data `innerHTML`, schema validation everywhere | NFR-6 |
| iOS Safari smoke run (WebKit), document the gaps | NFR-8 |
| Full regression, production publish (with owner OK), README, final acceptance | all |
**Acceptance:** run the full journey (idea → calendar → .ics) on the phone, plus a sharing round trip.

### M6 — Post-MVP (not scheduled)
ICS-4 Google Calendar two-way sync via connector; ICS-5 if the hosting allows it; polish. Each needs a CR if it changes v1.0 scope.

## 5. Testing protocol ("recursive testing")
**Database tests:** `npx supabase start` (Docker) then `npm run test:db` with `SUPABASE_URL`/`SUPABASE_ANON_KEY` from `npx supabase status -o env`. They verify auth, RLS isolation/sharing/rights and realtime against a real Supabase. Run them whenever `supabase/` or a Supabase adapter changes. `npm run e2e:supabase` runs the whole Playwright suite against the same local stack (the default `npm run e2e` uses the device-local backend); it includes the offline test (CAP-5).

For every requirement, in order:
1. **Red:** write the test(s) first, named `[REQ-ID] behavior…`. Confirm they fail.
2. **Green:** implement the minimum to pass.
3. **Full suite:** `npm run verify` = typecheck + lint + unit + e2e (Chromium desktop + Mobile Chrome 390 px).
4. **Fix loop:** on any failure, debug the root cause, fix, re-run the full suite. Repeat until green. Never skip, weaken or delete a test to get green.
5. **Visual check:** for UI requirements, take Playwright screenshots at 390 and 1280 px, review them against UI-1..7 (dots ≤ 8 px, no color blocks), and save them to `tests/e2e/__screenshots__/`.
6. **Trace:** update the matrix status (§6).
7. **Commit:** `feat(CAP-3): checklist inside item`. Each commit lists its REQ-IDs.

End of each sprint: full regression, tag `m<N>`, publish a preview build, write `docs/acceptance/day-N.md` (steps plus results), and ask the product owner to run the acceptance check. Issues they report become fixes against existing REQ-IDs, or Change Requests if they are new scope.

### Definition of Done (per requirement)
- [ ] Every acceptance criterion in the SRS row is covered by automated tests tagged with the ID
- [ ] `npm run verify` is green
- [ ] Screenshots reviewed (UI requirements)
- [ ] All strings in en + es
- [ ] Works at 390 px with touch
- [ ] Matrix row updated

## 6. Traceability matrix
Status: ☐ not started · ◐ in progress · ☑ done (tests green). The test files are filled in during implementation.

| REQ | Pri | Sprint | Test file(s) | Status |
|---|---|---|---|---|
| AUTH-1 | M | 1 | unit/auth, e2e/sprint1 | ☑ |
| AUTH-2 | M | 1 | unit/auth, e2e/sprint1 | ☑ |
| AUTH-3 | M | 1 | unit/auth, e2e/sprint1 | ☑ |
| AUTH-4 | M | 1 | unit/auth | ☑ |
| AUTH-5 | M | 1 | unit/auth, e2e/sprint1 | ☑ |
| AUTH-6 | M | 1 | unit/i18n, e2e/sprint1 | ☑ |
| AUTH-7 | S | 1 | e2e/sprint1 | ☑ |
| CAP-1 | M | 1 | unit/item, e2e/sprint1 | ☑ |
| CAP-2 | M | 1 | e2e/sprint1 | ☑ |
| CAP-3 | M | 1 | unit/item, e2e/sprint1 | ☑ |
| CAP-4 | M | 1 | e2e/sprint1 | ☑ |
| CAP-5 | M | 1 | unit/storage, e2e/offline (e2e:supabase) | ☑ |
| CAP-6 | M | 1 | e2e/sprint1 | ☑ |
| CUR-1 | M | 2 | e2e/sprint2 | ☑ |
| CUR-2 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| CUR-3 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| CUR-4 | S | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| CUR-5 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| CUR-6 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| PRI-1 | M | 2 | e2e/sprint2 | ☑ |
| PRI-2 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| PRI-3 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| PRI-4 | M | 2 | unit/item, e2e/sprint2 | ☑ |
| PRI-5 | M | 2 | e2e/sprint2 (matrix + board) | ☑ |
| CAT-1 | M | 2 | unit/sprint2-domain, e2e/sprint2 (EN + ES) | ☑ |
| CAT-2 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| CAT-3 | M | 2 | e2e/sprint2 (panel + sidebar drag) | ☑ |
| CAT-4 | M | 2 | e2e/sprint2 | ☑ |
| FLT-1 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| FLT-2 | M | 2 | unit/sprint2-domain, e2e/sprint2 | ☑ |
| FLT-3 | M | 2 | e2e/sprint2 | ☑ |
| FLT-4 | S | 2 | e2e/sprint2 | ☑ |
| SCH-1 | M | 3 | unit/sprint3-domain, e2e/sprint3 | ☑ |
| SCH-2 | M | 3 | unit/sprint3-domain, e2e/sprint3 | ☑ |
| SCH-3 | M | 3 | unit/sprint3-domain, e2e/sprint3 (toast path; OS notification manual) | ☑ |
| SCH-4 | M | 3 | e2e/sprint3 | ☑ |
| SCH-5 | M | 3 | e2e/sprint3 | ☑ |
| SCH-6 | M | 3 | e2e/sprint3 (mobile) | ☑ |
| SCH-7 | M | 3 | unit/sprint3-domain, e2e/sprint3 | ☑ |
| ICS-1 | M | 3 | unit/ics, e2e/sprint3 | ☑ |
| ICS-2 | M | 3 | unit/ics, e2e/sprint3 | ☑ |
| ICS-3 | M | 3 | unit/ics | ☑ |
| ICS-4 | L | M6 | | ☐ |
| ICS-5 | L | M6 | | ☐ |
| DAT-1 | M | 3 | unit/backup, e2e/sprint3 | ☑ |
| DAT-2 | S | 3 | unit/backup, e2e/sprint3 | ☑ |
| SHR-1 | M | 4 | unit/sharing, db, e2e/sprint4 | ☑ |
| SHR-2 | M | 4 | unit/sharing, db, e2e/sprint4 | ☑ |
| SHR-3 | M | 4 | unit/sharing, db, e2e/sprint4 | ☑ |
| SHR-4 | M | 4 | unit/sharing, db, e2e/sprint4 | ☑ |
| SHR-5 | M | 4 | unit/sharing, e2e/sprint4 | ☑ |
| SHR-6 | M | 4 | unit/sharing (merge), e2e/sprint4 (e2e:supabase) | ☑ |
| SHR-7 | M | 4 | unit/sharing, db (RLS), e2e/sprint4 | ☑ |
| UI-1..7 | M | 1 (tokens), all | e2e/hardening (UI-2..7), screenshots per sprint | ☑ |
| NFR-1 | M | 5 (+ each sprint at 390 px) | e2e/hardening (no h-scroll 360–1920, touch ≥ 40 px) | ☑ |
| NFR-2 | M | 2, 5 | e2e/sprint2+3 (CDP touch drag, Pixel 7 emulation); real Android device: owner acceptance | ◐ |
| NFR-3 | M | 5 | e2e/perf (130 KB gz bundle; 1,000 items: views ≤ 400 ms, search 13 ms) | ☑ |
| NFR-4 | M | 2, 5 | e2e/hardening (axe WCAG 2.1 AA, visible focus), keyboard moves | ☑ |
| NFR-5 | M | 1 | unit/i18n, e2e/sprint1 | ☑ |
| NFR-6 | M | all, 5 | e2e/sprint1 (XSS), e2e/platform (secrets + HTML sinks), lint no-at-html | ☑ |
| NFR-7 | M | 1, 4 | unit/storage (atomic commit, stale refresh), e2e/offline | ☑ |
| NFR-8 | M | 5 | e2e/platform + full suite in Firefox (npm run e2e:firefox), Edge/Chromium; iOS best-effort (README) | ☑ |
| NFR-9 | M | 1 | e2e/platform (sub-path + hash routing), deploy.yml | ☑ |
| NFR-10 | M | all | unit/traceability (every M requirement has a tagged test) | ☑ |

## 7. Risks
| Risk | Impact | Mitigation |
|---|---|---|
| Supabase keys / GitHub remote not yet provided | Spike and deploy delayed | Build on Local/IndexedDB providers. Supabase work is isolated behind the interfaces. |
| Supabase rejects placeholder emails | AUTH blocked on prod | Fallback: Edge Function signup via the admin API (ADR-001). |
| Supabase Free project pauses after ~1 week idle | App down | Keep-alive workflow every 3 days. |
| Free GitHub Pages needs a public repo | Code is public | No secrets in the repo. The anon key is public by design and RLS protects the data. |
| Scope is large for 5 days | Late features | Should items (AUTH-7, CUR-4, FLT-4, DAT-2) are cut first, in that order. Must items move to Day 5. |
| Touch drag and drop flakiness on Android | Core UX | Keyboard and menu alternatives (PRI-5). Test on a real device on Day 2. |
| Reminders unreliable when the page is closed | Missed reminders | Documented. `.ics` VALARM export (SCH-3). |
