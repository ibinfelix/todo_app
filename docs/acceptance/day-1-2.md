# Acceptance — Sprints 1 & 2 (M1 Capture loop, M2 Prioritize)

**Build:** branch `sprint-2` (`609b0e6`). **Mode:** device-local (Supabase not yet connected).
**Automated:** `npm run verify` green: typecheck, lint, 44 unit tests, 57 e2e tests (desktop Edge + Pixel 7 emulation), 3 platform-specific skips.

## Run it
`npm install` then `npm run dev`, and open the printed URL (on your phone: same Wi-Fi, `npm run dev -- --host`).

## 5-minute checklist (owner)
| # | Step | Expect | REQ | ✓ |
|---|---|---|---|---|
| 1 | Create an account (username + password only) | Lands in Inbox; no email asked | AUTH-1 | ☐ |
| 2 | Settings → Español, then back | All text switches instantly | AUTH-6 | ☐ |
| 3 | Tap **+**, type 3 ideas pressing Enter each time | Input stays open; newest on top | CAP-1, CAP-4 | ☐ |
| 4 | Open an idea, add notes and a 3-entry checklist, tick one | Card shows 1/3 | CAP-2, CAP-3 | ☐ |
| 5 | Set P1, pick category Work, press "Make it a task" | Leaves Inbox; P1 dot + Work dot on card | CUR-2, CAT-3, CUR-5 | ☐ |
| 6 | Matrix: long-press a task and drag it into **Do** | Red dot appears on the card | PRI-2, PRI-4, NFR-2 | ☐ |
| 7 | Board (layout switch): drag an idea to Curated | Moves and stays after reload | CUR-6 | ☐ |
| 8 | Lists: add a category, recolor, archive it | Behaves; archived list appears | CAT-2 | ☐ |
| 9 | Quick view "Do (Q1)", then add a Work filter and Save view | Only matching tasks; view listed | FLT-1, FLT-2, FLT-4 | ☐ |
| 10 | Discard an idea, press Undo | It comes back | CUR-3 | ☐ |

## Known gaps (tracked)
- Offline capture is unit-tested; its in-browser check needs the Supabase backend (CAP-5).
- Supabase auth, RLS and realtime tests are written but **not yet run** (Docker stopped; no project keys yet).
- Calendar shows a placeholder until Sprint 3.
