# Acceptance check — Sprints 3–5 (calendar, sharing, hardening)

About 10 minutes. Use two browser windows (one normal, one private) to act as two people.
Run it on the deployed site, or locally with `npm run dev` after the owner OKs a deploy.

## Calendar and scheduling (Sprint 3)
1. Make a task, open it, set **today** at **10:00**. The end time fills in as 10:30, and the item moves to *Scheduled*.
2. Set **Repeat → Weekly**, then press **Complete**. The date jumps a week ahead; the completed copy is kept in *Done*.
3. Add a reminder **At time** on a task due in the next minute. Within about 30 seconds a notification (or an in-app message) appears.
4. Open **Calendar → Week**. Drag a task from *Unscheduled tasks* onto Thursday at 14:00. Drag its bottom edge down to make it longer.
5. Switch to **Month** and drag an event to another day: its time stays the same.
6. On a phone, **Calendar** shows a day-by-day agenda. Long-press an event and drag it to the next day.
7. **Settings → Export everything (.ics)** and open the file in Google Calendar or Outlook. Re-import the same file in the app: it says "0 new, N updated".
8. **Settings → Download backup (.json)**. Log in as someone else and **Restore backup**: the items appear.

## Sharing (Sprint 4)
9. Window A: open a task, **Invite** the username from window B. B sees it under **Shared with me**, can edit and check off items, but has no *Discard* button and cannot change the category.
10. Window A: **Manage categories → Share list: Work**, invite B. Any task A puts in *Work* (old or new) appears for B.
11. Both windows open the same item. B adds a checklist entry: A sees it appear with "Updated by @B". A adds one too: both entries are kept.
12. A removes B (✕ next to the name). B loses the item within a few seconds.

## Hardening (Sprint 5)
13. Turn on airplane mode, capture an idea, reload the page: the app opens and the idea is there ("Offline · 1 pending"). Turn the network back on: the indicator clears.
14. Try the app at phone width and with the keyboard only (Tab, arrows, 1–4 on the matrix, 1–5 on the board).

## Automated results (this sprint end)
- `npm run verify`: typecheck 0 errors / 0 warnings, lint clean, **81/81 unit**, **99 browser passed, 19 skipped** (platform-specific).
- `npm run test:db` (local Supabase): **7/7**.
- `npm run e2e:supabase`: **102 passed, 16 skipped**, including the offline and two-user tests.
- `npm run e2e:firefox`: **52 passed, 6 skipped** (touch tests are Chromium-only).
- With 1,000 items: views render in ≤ 400 ms, search responds in ~13 ms; the bundle is 130 KB gzipped.

## Known gaps
- Not yet tried on a physical Android phone (touch drag is tested in an emulated Pixel 7).
- Not yet run against the owner's real Supabase project; everything above ran on a local Supabase.
- iOS: see README → Browsers.
- Google Calendar two-way sync (ICS-4) and a live calendar feed (ICS-5) are post-MVP (M6).
