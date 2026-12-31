# Software Requirements Specification — Todo Matrix

| | |
|---|---|
| **Version** | 1.1 |
| **Status** | **LOCKED**: source of truth. Changes only via §9 Change Control. |
| **Date** | 2026-12-30 |
| **Owner** | Product owner (the user) |
| **Hosting** | ADR-001 decided: **GitHub Pages (static front end) + Supabase (database, auth, realtime)**. *[host]* marks hosting-dependent rows. |

---

## 1. Introduction

### 1.1 Purpose
Todo Matrix is a personal, multi-user web app for productivity. It merges three tools: quick note capture (like Google Keep), task management (like Todoist) and Eisenhower prioritization (like Priority Matrix). It all happens in one minimal journey: **an idea is captured, curated, prioritized, made into a task, placed in a quadrant, categorized, scheduled, shown on a calendar, and exported to other calendars.**

### 1.2 Scope
- In scope: a responsive web app (Android first, desktop, iOS best-effort), multi-user with sharing, offline capture, `.ics` export and import.
- Out of scope for v1.0: see §7.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| **Item** | The single entity that moves through stages (an idea, then a task). |
| **Stage** | `idea` → `curated` → `task` → `scheduled` → `done`; plus `archived`. |
| **Priority** | A Todoist-style rank: P1 (highest) to P4 (lowest/none). Set during curation. |
| **Quadrant** | The Eisenhower cell, from the flags `urgent` × `important`. Q1 = urgent+important (Do), Q2 = important only (Plan), Q3 = urgent only (Delegate), Q4 = neither (Eliminate). |
| **Category** | A user-defined list label (Adhoc, Work, Personal, Chores, Wishlist, …), shown as a color dot. |
| **Owner / Member** | The creator of an item or category / a user invited to edit it. |
| **Quick view** | A preset filter reachable in one tap. |

### 1.4 Source notes (original request, kept for traceability)
web app · Android compatible · iOS nice-to-have · combine Todoist + Google Keep + Priority Matrix (Eisenhower) · journey: idea → dump → curate → priority → to-do → quadrant → category → schedule → calendar → iCal export/sync · drag and drop · minimalist, elegant, small color dots, no color blocks · simple journey · easy filtering, Eisenhower views · multi-user · shareable (invite to a task or a list) · no email; username + password login · MVP with recursive testing · public on a Claude-hosted page, no external host *(superseded by CR-001: GitHub Pages + Supabase)*.

---

## 2. Overall Description

### 2.1 User journey (canonical)
```
[Capture] → Inbox (stage=idea)
   → [Curate] edit / merge / discard / checklist / P1–P4 / category (stage=curated)
   → [Promote] becomes a to-do (stage=task)
   → [Prioritize] drag into an Eisenhower quadrant (urgent/important)
   → [Schedule] due date / time / repeat / reminder (stage=scheduled)
   → [Calendar] week/month, drag to reschedule
   → [Export] .ics   → [Complete] stage=done
```
Every step is optional after capture. An item can skip stages, for example by being scheduled straight from the inbox. When a step is skipped, the item takes on the stage of the furthest step it reached.

### 2.2 Users
Individuals using their own devices and accounts, who share selected items or lists with each other. No admin role in the app.

### 2.3 Operating environment
Android Chrome (current), desktop Chrome, Edge and Firefox (current). iOS Safari is best-effort. Screens from 360 px to 1920 px wide. Touch and mouse.

### 2.4 Constraints
- C-1: Front end is static and hosted on GitHub Pages. Data, auth and realtime run on Supabase. No other external services (CR-001).
- C-2: No email anywhere (sign-up, recovery, invites).
- C-3: Minimal visual language (§5).
- C-4: The MVP is delivered in 5 one-day sprints (`docs/PLAN.md`).
- C-5: All persistence goes through one `Storage` interface so the hosting can change without touching features.

### 2.5 Assumptions
- A-1: Personal use, small user count (fewer than 20 users, fewer than 10,000 items in total).
- A-2: Users need no third-party account. They only need an app username and password (CR-001).

---

## 3. Functional Requirements

Format: **ID**, a requirement, then *AC* (acceptance criteria, which are testable). Priority: **M** = MVP must, **S** = MVP should, **L** = later (post-MVP).

### 3.1 Authentication & account (AUTH)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| AUTH-1 | M | Sign up with username and password only. | Username 3–24 chars `[a-z0-9_.-]`, case-insensitive. Password ≥ 8 chars. No email field exists anywhere. |
| AUTH-2 | M | Usernames are unique. | Signing up with a username already taken (any case) shows "username taken", and no account is created. |
| AUTH-3 | M | Log in and log out. | Correct credentials open the app. Wrong ones show a generic error. Logout clears the session from the device. A session lasts until logout. |
| AUTH-4 | M | Passwords are never stored in plain text. | Passwords are sent only over HTTPS to the auth provider and hashed server-side (Supabase, bcrypt). The client never stores, logs or exports a password. The local test/dev auth provider uses PBKDF2-SHA256 (≥ 210,000 iterations, 16-byte salt). The internal placeholder email (`<username>@users.todo-matrix.invalid`) is never shown to users. |
| AUTH-5 | M | Change password while logged in. | Requires the current password. Afterwards the old password fails and the new one works. |
| AUTH-6 | M | Language preference EN/ES. | Switching updates all UI text without a reload. The choice persists per user. The browser language is the default on first visit. |
| AUTH-7 | S | No password recovery by email (C-2). | The login screen shows a "forgot password" note: recovery is manual, with the app owner resetting it in the Supabase dashboard *[host]*. |

### 3.2 Capture (CAP)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| CAP-1 | M | Quick capture from any screen. | A persistent "+" control (a floating button on mobile, the `N` key on desktop) opens a one-line input. Enter saves an item with stage=idea and keeps the input open for the next idea. |
| CAP-2 | M | Note body. | An item has an optional multi-line plain-text body. Line breaks are kept. Rendered as text, never as HTML. |
| CAP-3 | M | Checklist inside an item. | Add, edit, check, uncheck, reorder (drag) and delete checklist entries. The card shows progress, for example "2/5". |
| CAP-4 | M | Inbox. | The Inbox lists all stage=idea items, newest first, as compact cards. |
| CAP-5 | M | Offline capture. | With no connection, capture and edits succeed, show an "offline · N pending" indicator, and are saved once the connection returns. Nothing is lost across a page reload while offline. |
| CAP-6 | M | Fast capture. | From pressing "+" to the item being visible in the Inbox takes ≤ 300 ms locally, with the save confirmed in the background. |

### 3.3 Curation (CUR)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| CUR-1 | M | Edit any field of an item in a detail panel. | Title, body, checklist, priority, category, flags and schedule can all be edited. Changes save automatically (debounced ≤ 1 s). |
| CUR-2 | M | Set priority P1–P4. | A selector with 4 options, shown as a small dot plus label. The default is P4. It can be changed at any stage. |
| CUR-3 | M | Discard or archive. | "Discard" removes the item after an undo toast (5 s). "Archive" sets stage=archived. Archived items are hidden from all views except the "Archived" quick view. |
| CUR-4 | S | Merge ideas. | Selecting 2 or more ideas and choosing "merge" makes one item: the first title, bodies joined, checklists combined. The source items are removed. Undo is available. |
| CUR-5 | M | Promote to task. | "Make it a task", or dragging the item to the Tasks column, sets stage=task. |
| CUR-6 | M | Stage pipeline board. | A board with columns Inbox / Curated / Tasks / Scheduled / Done. Dragging a card between columns changes its stage. Order within a column is manual and persists. |

### 3.4 Eisenhower prioritization (PRI)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| PRI-1 | M | Eisenhower matrix view. | A 2×2 grid labeled Do / Plan / Delegate / Eliminate, showing items with stage ∈ {task, scheduled}. On screens under 600 px it shows as 4 collapsible sections. |
| PRI-2 | M | Drag between quadrants. | Dropping an item in a quadrant sets `urgent`/`important` to match. Undecided tasks (flags unset) appear in an "Unsorted" tray. |
| PRI-3 | M | Manual order inside a quadrant. | Drag to reorder. The order persists per quadrant. |
| PRI-4 | M | Quadrant marker everywhere. | Every task card in any view shows a quadrant dot (≤ 8 px) next to the priority dot. |
| PRI-5 | M | Keyboard alternative. | With a card focused, keys 1–4 move it to Q1–Q4 and 0 to Unsorted. This also works on the pipeline board (stages) and calendar (±1 day with arrow keys). |

### 3.5 Categories (CAT)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| CAT-1 | M | Default categories. | A new user starts with Adhoc, Work, Personal, Chores and Wishlist, each with a different dot color. |
| CAT-2 | M | Manage categories. | Create, rename, recolor (from the §5 palette) and archive categories. Archiving hides the category in pickers. Its items keep it and still show it. |
| CAT-3 | M | One category per item. | An item has 0 or 1 category. Assign it from the detail panel, or by dragging the card onto a category in the sidebar. |
| CAT-4 | M | Category list view. | Opening a category shows its items, grouped by stage. |

### 3.6 Scheduling & calendar (SCH)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| SCH-1 | M | Due date and optional time slot. | Set a date (all-day) or a date with start and end times (default length 30 min). Setting a date sets stage=scheduled. Clearing it returns stage to task. |
| SCH-2 | M | Recurrence. | Presets (daily, weekdays, weekly, monthly, yearly) plus custom (every N days/weeks/months, chosen weekdays, end: never / until date / after N times), stored as an RFC 5545 RRULE. Completing one occurrence creates the next and keeps the history. |
| SCH-3 | M | Reminders. | 0–3 reminders per item (at the time, 5/15/30/60 min before, 1 day before). While the app is open, a browser notification fires (asking permission first), or an in-app toast if permission is denied. Reminders are exported as VALARM (ICS-3). |
| SCH-4 | M | Week view. | 7 columns with time slots (06:00–23:00 visible, scrollable) plus an all-day row. Dragging an item from a side tray, or from another slot, sets or changes its time. Dragging the bottom edge resizes it. |
| SCH-5 | M | Month view. | A month grid showing up to 3 items per day, then "+N". Dragging onto a day sets an all-day date and keeps any existing time. |
| SCH-6 | M | Mobile agenda. | Under 600 px, Week becomes a scrollable day-by-day agenda list. Tapping a day header opens a date picker. |
| SCH-7 | M | Complete. | A checkbox on any card sets stage=done and records `completedAt`. Undo is available for 5 s. |

### 3.7 iCalendar (ICS)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| ICS-1 | M | Export. | Download a `.ics` file for one item, one category, the current filter, or everything. Timed items become VEVENT, all-day items become VEVENT;VALUE=DATE, undated tasks become VTODO. The file validates against RFC 5545 (UID stable per item, DTSTAMP, CRLF line endings, 75-octet folding). |
| ICS-2 | M | Import. | Pick a `.ics` file and preview the events and todos found. Confirming creates scheduled items in a chosen category. Re-importing the same UIDs updates those items instead of duplicating them. |
| ICS-3 | M | Round trip. | Exporting and then importing keeps the title, description, start/end/all-day, RRULE, VALARM triggers and checklist (as description lines). |
| ICS-4 | L | Google Calendar two-way sync through the user's Claude Google Calendar connector *[host]*. | Post-MVP (M6). |
| ICS-5 | L | Subscribable live `.ics` feed URL. | Only possible if the hosting allows server endpoints (see ADR-001). |

### 3.8 Filtering & views (FLT)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| FLT-1 | M | Quick views, one tap. | Today, Upcoming (7 days), Overdue, Inbox, Q1, Q2, Q3, Q4, each category, Shared with me, Done, Archived. Reachable from the sidebar (desktop) or a bottom bar plus sheet (mobile). |
| FLT-2 | M | Combined filters. | A filter bar with stage, priority, quadrant, category, shared/owned and a text search. Filters combine with AND. The active filters show as removable chips. |
| FLT-3 | M | Filters across layouts. | The active filter applies in the List, Pipeline, Matrix and Calendar layouts, and switching layout keeps it. |
| FLT-4 | S | Saved views. | Save the current filter with a name. Saved views appear under the quick views. |

### 3.9 Multi-user & sharing (SHR)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| SHR-1 | M | Invite to an item. | The owner enters an exact username. That user gets edit access, and the item shows under their "Shared with me". An unknown username gives an error. |
| SHR-2 | M | Invite to a category list. | Inviting a user to a category gives them edit access to all its items, current and future. |
| SHR-3 | M | Member rights. | Members can view, edit fields, check off checklist entries, complete, schedule and move items within the shared scope. Only the owner can delete, invite, revoke or change the category of a shared item. |
| SHR-4 | M | Revoke. | The owner removes a member. Within one sync cycle the member loses access and the item disappears from their views. |
| SHR-5 | M | Visibility markers. | Shared items show a small "shared" glyph. The detail panel lists the owner and members by username. Priority, quadrant, category and schedule belong to the item, so all members see the same values. |
| SHR-6 | M | Concurrent edits. | The last write wins per item. When a remote change replaces fields that are open locally, an unobtrusive "updated by @user" note appears. No silent data loss within checklists: entries merge by id. |
| SHR-7 | M | Isolation. | A user never sees another user's unshared items in any view, search or export. Enforced **in the database** by Row Level Security: a direct API query by user B for user A's unshared rows returns nothing *[host]*. |

### 3.10 Data (DAT)
| ID | Pri | Requirement | Acceptance criteria |
|---|---|---|---|
| DAT-1 | M | JSON export of all of the user's own data. | Downloads a single JSON file containing items, categories and shares, without password hashes. |
| DAT-2 | S | JSON import (restore). | Restores from a DAT-1 file into the current account and skips existing ids. |

---

## 4. Non-Functional Requirements
| ID | Requirement | Acceptance criteria |
|---|---|---|
| NFR-1 | Responsive | Works at 360, 390, 768, 1280 and 1920 px with no horizontal scroll. Touch targets ≥ 40 px. |
| NFR-2 | Touch drag and drop | Every drag in the app works with touch (long-press 250 ms to start) on Android Chrome. |
| NFR-3 | Performance | First load ≤ 2 s on a mid-range Android over 4G. Interactions ≤ 100 ms. Smooth at 1,000 items. |
| NFR-4 | Accessibility | WCAG 2.1 AA contrast. Everything works by keyboard (PRI-5). Visible focus. Dots always come with a text label or `aria-label`; color is never the only signal. |
| NFR-5 | i18n | Every user-facing string comes from `en.json`/`es.json`. Dates and times are formatted by locale. Week starts Monday (ES) or by locale. |
| NFR-6 | Security | All user and shared content is rendered as text (no `innerHTML` with data). Inputs are validated with schemas. No secrets in the client bundle. |
| NFR-7 | Reliability | No data loss on reload, offline mode or concurrent edits (CAP-5, SHR-6). |
| NFR-8 | Browsers | Android Chrome and desktop Chrome/Edge/Firefox (current) must work. iOS Safari is best-effort; known gaps are documented. |
| NFR-9 | Static build | Production output is a static bundle that works under the GitHub Pages sub-path (`/<repo>/`) with hash-based routing. It is deployed by GitHub Actions on each push to `main`. |
| NFR-10 | Testability | Every M requirement has at least one automated test tagged with its ID (`docs/PLAN.md` §5). |

## 5. UI / Visual Requirements (UI)
| ID | Requirement |
|---|---|
| UI-1 | Neutral palette: background, surface, borders and text in greyscale (light and dark themes following the system), plus one muted accent for focus and primary actions. |
| UI-2 | **Color only as dots ≤ 8 px** (priority, quadrant, category, sync state). No filled colored cards, column headers, banners or backgrounds. Selection and hover use neutral tints only. |
| UI-3 | Dot palette, muted: quadrants Q1 `#C2554D`, Q2 `#4A7BB7`, Q3 `#C9A227`, Q4 `#8A8F98`. Priorities: P1 dot filled, P2 ring-thick, P3 ring-thin, P4 none (shape, not hue). Categories: 10 muted hues to choose from. |
| UI-4 | Typography: one system sans-serif stack, 3 sizes at most (12/14/18), weights 400 and 600. |
| UI-5 | Minimal chrome: icons are thin line style. No shadows beyond 1 subtle elevation. 8 px spacing grid. |
| UI-6 | Mobile layout: bottom tab bar (Inbox · Matrix · Calendar · Lists), a floating "+" for capture, bottom sheets for detail and filters. |
| UI-7 | Desktop layout: left sidebar (quick views, categories, saved views), main area with a layout switch (List / Pipeline / Matrix / Calendar), right-side detail panel. |

## 6. Hosting-dependent behavior *[host]* (CR-001)
- **Front end:** GitHub Pages, deployed by GitHub Actions on each push to `main`. The Supabase URL and anon key are injected at build time from repository secrets. The anon key is public by design, and the service-role key is never in the repo or the bundle.
- **Auth:** Supabase Auth with email/password, where the email is a placeholder derived from the username. "Confirm email" is off, and no email is ever sent (C-2). Usernames live in a `profiles` table with a unique, case-insensitive constraint.
- **Data:** Supabase Postgres tables `profiles`, `items`, `categories`, `shares`. Row Level Security: owners have full rights, and members (via `shares`, directly or through a shared category) can select and update but not delete. Only the owner can manage shares (SHR-3, SHR-7).
- **Realtime:** Supabase Realtime pushes changes to shared items to members (SHR-4, SHR-6).
- **Offline:** an IndexedDB cache plus outbox in the client, replayed to Supabase when online (CAP-5).
- **Free-tier note:** the project pauses after about a week of inactivity. A scheduled GitHub Actions keep-alive ping runs every 3 days.

## 7. Out of Scope (v1.0)
Google Calendar sync (ICS-4, M6). Live ICS feed (ICS-5). Native or installable apps. Attachments and images. Comments. Push notifications while the app is closed. Email of any kind. Admin console. Per-user private priorities on shared items. Time tracking. Sub-tasks beyond checklists.

## 8. Glossary of quick-view rules
- Today: due today, plus overdue items not yet done.
- Upcoming: due in the next 7 days.
- Overdue: due before today, not done.
- Shared with me: items or categories where I am a member, not the owner.

## 9. Change Control
1. Any change to scope, behavior or acceptance criteria needs a **Change Request** entry below. It must have an ID, a reason and the affected REQ-IDs.
2. A change needs the product owner's **explicit approval** in conversation before it is implemented.
3. On approval: bump the version (minor for added or changed requirements, patch for clarifications), update the affected rows, and update the traceability matrix in `docs/PLAN.md`.
4. Claude Code must never edit this file except to apply an approved Change Request.

### Change log
| Version | Date | CR | Change | Approved by |
|---|---|---|---|---|
| 1.0 | 2026-12-30 | — | Initial baseline from the request notes and the grilling session. | Product owner |
| 1.1 | 2026-12-30 | CR-001 | Hosting decided (ADR-001 Option B): GitHub Pages + Supabase. Updated C-1, A-2, AUTH-4, AUTH-7, SHR-7, NFR-9, §6. | Product owner (hosting decision in conversation) |
