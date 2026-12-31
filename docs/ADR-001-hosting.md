# ADR-001 — Where does the app live?

| | |
|---|---|
| **Status** | **DECIDED: Option B (GitHub Pages + Supabase)**, 2026-12-30 |
| **Date** | 2026-12-30 |
| **Decider** | Product owner |
| **Affects** | SRS §2.4 C-1, §6, AUTH-7, ICS-4/5, SHR-7, SCH-3 |

## The question in plain words
The request says "public through a Claude micro-domain, no external host provider". We need to decide where the app runs and where everyone's data is kept. Every feature is built the same way whichever option wins. Only one small piece of code, the "storage adapter", changes. But each option changes what the app can promise about logins, privacy, reminders and calendar sync.

## Option A — Claude artifact (recommended)
An artifact is a web page published from Claude onto claude.ai. It gets a link and a small built-in database.

**How it works for you**
- Claude publishes the app. You get a `claude.ai/...` link.
- You share the link with the people you want to use it. They open it while signed into their own claude.ai account.
- Data lives in the artifact's database, provided by Claude. No servers, no bills, nothing to maintain.

**What's good**
- Matches the request exactly: no external host.
- Free, and running within minutes. Claude can publish new versions directly during the sprints.
- The platform already knows who each visitor is, which gives a real identity under the app's username/password.

**What to know (honest limits)**
1. **Everyone needs a claude.ai account** and must be signed in to use the app.
2. **Friends on personal accounts must be made "Editors"** of the artifact before they can save anything. Editors can also publish changes to the page itself, so only invite people you trust.
3. **The username/password login is a convenience layer, not a lock.** The real access control is the claude.ai account plus the sharing settings. Passwords are still hashed (AUTH-4).
4. **Privacy between users is enforced by the app, not the database, for shared data.** Database rules work per folder, not per item. Your private, unshared items go in a per-person private area the database itself protects. Shared items live in a common area that every user of the app could technically read. For personal use among people you trust, this is usually fine.
5. **Reminders only fire while the app is open** in a tab. Workaround: export to `.ics`, and your phone's calendar fires the reminders reliably (SCH-3).
6. **No live calendar feed link** (ICS-5) because there is no server. Export and import of `.ics` files work. Google Calendar two-way sync is possible later through each person's Claude Google Calendar connection (ICS-4).
7. **100 MB data cap.** That's millions of text tasks, so not a concern without attachments.
8. Android: works in Chrome and in the Claude app's browser. It can't be "installed" as a standalone app icon.

## Option B — Static page + hosted database (Supabase or Firebase)
**Good:** real user accounts and per-item access rules in the database, live `.ics` feed links, push reminders even when the app is closed, installable on Android.
**Bad:** **breaks "no external host provider"**. It needs accounts with those services, API keys, and free tiers that may change.

## Option C — Self-hosted (your own computer + a tunnel)
**Good:** full control, everything possible.
**Bad:** your computer must be on whenever anyone uses the app. Setup, security and uptime are on you. Fragile for a "less than a week" project.

## Comparison
| | A. Artifact | B. Hosted database | C. Self-host |
|---|---|---|---|
| Meets "no external host" | ✅ | ❌ | ⚠️ |
| Cost | Free | Free tier, then paid | Your electricity |
| Setup time | Minutes | Hours | Hours to days |
| Real per-item privacy | ⚠️ app-level for shared | ✅ | ✅ |
| Reminders when closed | ❌ (use .ics) | ✅ | ✅ |
| Live calendar feed | ❌ | ✅ | ✅ |
| Users need | claude.ai account | nothing | nothing |

## Recommendation
**Option A.** It's the only one that honors the stated constraint and fits the 5-day timeline. The app keeps all storage behind one interface (SRS C-5), so moving to B later costs about a day.

## Day-1 verification spike (if A is chosen) — milestone M0
1. Publish a minimal page that declares `db` + `user`. Write a row and read it back.
2. Add a second personal claude.ai account as **Editor**. Confirm it can read and write shared rows, and can **not** read the first user's `data/users/<id>/` rows.
3. Open it on an Android phone (Chrome). Confirm it loads and a touch drag works.
4. Confirm offline behavior: reload while offline, check what the page and database cache do.
If step 2 fails, stop and come back to this ADR before building SHR features.

## Option B vs. "hosting through GitHub" (requested comparison, 2026-12-30)
GitHub offers **GitHub Pages**, which serves *static files only* (HTML/JS/CSS). It has no database, no user accounts and no server code. So GitHub can host the **front end**, but cannot hold shared, multi-user data by itself.

| Approach | Verdict |
|---|---|
| **GitHub only**, using the repo, Gists or Issues as the "database" via the GitHub API | ❌ Rejected. Every user would need a GitHub account and token, or one shared write token would sit in the public page, where anyone could take it and wipe the data. Rate-limited, no realtime, no per-item privacy. |
| **GitHub Pages (front end) + Supabase (database + accounts)** | ✅ **Chosen.** Pages serves the app for free from the repo, deployed on each push by GitHub Actions. Supabase holds the data with real per-row security (Postgres Row Level Security), handles login, and pushes realtime updates for sharing. |
| Vercel / Netlify / Cloudflare Pages (front end) + Supabase | Equivalent to the above, but adds another account and gains nothing for a static app, since the code is on GitHub already. |
| Firebase instead of Supabase | Comparable, but Supabase's SQL plus row-level policies map more directly to owner/member rights (SHR-3, SHR-7) and are easier to test. |

**Facts that matter for this choice**
- **GitHub Pages on the Free plan requires a public repository.** A private repo needs GitHub Pro or Team. The code would be visible, which is fine because it holds no secrets: the Supabase "anon" key is designed to be public, and Row Level Security protects the data. Soft limits: 100 GB/month bandwidth, 1 GB site.
- **Supabase Free:** 500 MB database, 50k monthly active users, 2 free projects. **A Free project is paused after about a week of low activity.** Owner gets email warnings, and the project can be restored from the dashboard. Mitigation: a scheduled GitHub Actions "ping" workflow, or daily use.
- **Supabase login is built around email or phone.** There is no native username-only option. To meet "username + password, no email", the app turns the username into a placeholder address (`<username>@users.todo-matrix.invalid`) that is never shown or emailed, with **"Confirm email" turned off** in Supabase. This is verified in the M0 spike. Fallback if Supabase rejects the placeholder: create users through a small Supabase Edge Function using the admin API.
- Password hashing is done server-side by Supabase (bcrypt). The app never stores passwords (SRS AUTH-4 updated by CR-001).

## Decision
**☑ B. Static front end on GitHub Pages + Supabase (database, auth, realtime).** Decided by the product owner on 2026-12-30 (the user does not want claude.ai accounts as a requirement).
Consequences are applied to the SRS via CR-001 (C-1, AUTH-4, AUTH-7, NFR-9, §6, SHR-7).

### Revised M0 spike (Option B)
1. Create a Supabase project (owner). Put its URL and anon key in `.env.local` (git-ignored) and in the GitHub Actions secrets.
2. Sign up two users via placeholder emails with "Confirm email" off. Log in as each.
3. Row Level Security: user 1's private item is invisible to user 2. After sharing, it is visible and editable. After revoking, it is gone.
4. Realtime: an edit by user 1 appears for user 2 within ~2 s.
5. Deploy the hello build to GitHub Pages and open it on an Android phone.

**Owner actions needed:** create the GitHub repo (public, for free Pages) and the Supabase project, then give Claude the URL and anon key. Never share the service-role key.
