# StudySprint v2 — Smart Study Planner

Built for IAIB 2026. Browser-based study tracker with no login/backend —
all data lives in `localStorage`. This version adds a splash intro,
daily-visit streaks, an XP system, and toast + in-app alert notifications
on top of the six mandatory features (F1–F6).

## Architecture

```
index.html          — structure only
css/style.css        — all visual styling (designed by you)
js/stats.js          — pure calculation logic, no DOM. Fully unit-tested.
js/storage.js        — the ONLY file touching localStorage
js/store.js          — single source of truth + pub/sub; every
                        state-changing action goes through here, which
                        recomputes everything and notifies all UI to
                        re-render — guarantees totals/charts/alerts
                        never go stale after an edit.
js/components/*.js    — one file per UI section, each just renders from
                        the store's current view (never computes or
                        mutates state itself)
js/main.js            — boots the store, wires components, plays splash
```

**Why this shape:** `stats.js` has zero DOM code, so it's testable in
plain Node (see `tests/stats.test.js`). `store.js` is the only place
business rules (streaks, XP, alert-once-per-day) live, also tested in
Node (`tests/store.test.js`) without a browser. Components only read
from the store and render — so you can restyle any section in
`style.css` without risk of breaking logic.

## Features

- **F1–F6** (mandatory): add/validate, saved history, edit/delete,
  filter + search, goal/dashboard/chart/progress, two live smart alerts
  (neglected-subject + goal-shortfall).
- **Splash screen**: animated "StudySprint" reveal on load.
- **Streaks**: current + best daily-visit streak, tracked locally.
- **XP**: +1 XP automatically the first time each day you meet your
  daily study target (weekly goal ÷ 7).
- **Alerts as toasts**: a warning alert pops up as a toast (once per day
  per alert, so it doesn't nag), auto-dismisses after 4s, and is logged
  into the 🔔 Alerts tab with an unread dot — openable anytime, with
  per-item and "clear all" dismissal.

## Running it

No build step — open `index.html` directly, or serve statically:

```bash
python3 -m http.server 8000
```

## Running the tests

```bash
node tests/stats.test.js    # pure logic
node tests/store.test.js    # store behavior (streaks, XP, alert timing)
npm install jsdom --no-save && node tests/smoke.test.js   # full UI flow
```

## AI tools / libraries used (submission disclosure)

- Claude (Anthropic) — architecture, all JS/HTML/CSS, and the test suite.
- No third-party runtime libraries (no CDN scripts) — everything is
  hand-built vanilla JS.
