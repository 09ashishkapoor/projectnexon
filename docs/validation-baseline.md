# Validation baseline for Project Nexon

This repo now uses a small validation baseline that is easy to review locally and straightforward to reuse in similar static or frontend-heavy repos.

## What was standardized

- keep the existing Node test suite as the first validation layer
- add `test/data-integrity.test.js`, a source-agnostic guard on the shipped dataset:
  - no lunar category may jump 28 days or fewer / 32 days or more between consecutive dates
  - exactly one new moon per lunation, with no duplicate Amavasya dates
  - no Krishna Ashtami gap over 31 days
  - every Navaratri window is nine days and its label year matches its start date
  - every event id (`.ics` UID) is unique
- add a single-browser Playwright baseline for the highest-value flows:
  - the next observance, including a Navaratri in progress and the end of the published data
  - the list runs on across years, and filters and years scope it without losing keyboard focus
  - dates open in place, and shared links open the right date
  - downloads match the filter and year in view
  - a failed data load can be retried
- add `@axe-core/playwright` coverage for the most stable critical flow:
  - the calendar with a date open, and a year with passed dates
  - the privacy and not-found pages
- add only four visual snapshots for stable UI surfaces:
  - header
  - next observance
  - an open date
  - a major night
  - the phone layout
- add a Playwright performance budget for the main page using repo-owned assets and local render timing
- freeze browser time to `2026-04-13` during Playwright runs so the upcoming-event surface stays deterministic
- add GitHub Actions for pull requests and pushes to `master`
- add CI link checking for `README.md`, `index.html`, `PRIVACY.md`, and `ECLIPSE_DATA_SOURCES.md`
- expose `npm run validate` as the main local validation entry point

## Unit layer

`test/app.test.js` loads `app.js` in a `node:vm` sandbox with no `document`. The
script exposes its pure helpers on `window.Upasana` and returns before touching
the DOM, so the date maths, views and `.ics` output are
tested directly — no simulated DOM, and no coupling to class names. Rendered
behaviour is covered by the Playwright suite instead.

The generator reuses the same `buildICS` helper to write `upasana-calendar.ics`, and a test checks that both generated files match the source data.

The separate `test/data-integrity.test.js` suite guards the data itself. It fails
on the pre-audit `events.json` (missing May/June/October new moons, missing
Krishna Ashtamis, duplicate one-day rows and the 2027/2028 Navaratri label
mismatch) and passes on the corrected dataset. See `DATA-AUDIT.md`.


## Local commands

Install dependencies and Playwright once:

```bash
npm ci
npx playwright install chromium
```

Run the full validation set:

```bash
npm run validate
```

Useful focused commands:

```bash
npm test
npm run test:syntax
npm run test:browser
```

## How to intentionally update visual baselines

Visual baselines are committed under `test/validation/visual.spec.js-snapshots/`.

When a UI change is intentional:

```bash
npx playwright test test/validation/visual.spec.js --update-snapshots
```

Then review the updated images before committing them. If the snapshots are meant to stay stable across CI, keep the workflow on the same operating system used to record the baselines.

This repo uses **Windows CI** for Playwright because the committed baselines were recorded against Chromium on Windows.

## How to reuse this pattern in future repos

1. keep any existing unit or integration tests instead of replacing them
2. choose the 1–3 browser flows that matter most to the real user journey
3. run accessibility checks only on stable, meaningful UI scopes
4. snapshot only stable surfaces with low animation and predictable content
5. pick performance budgets from the actual asset sizes and render timings in the repo
6. keep the browser matrix intentionally small unless product risk proves otherwise
7. make CI artifact upload automatic so failed runs are easy to debug
8. keep docs explicit about local usage and snapshot refresh steps

## Repo-specific notes

- the snapshot targets deliberately avoid the entire full page because the long list adds noise without helping review
- the browser tests pin the in-page date to `2026-04-13` so time-sensitive surfaces stay reproducible; at that date the next observance is the 17 April new moon
- the performance test blocks third-party font requests so the budget reflects repo-owned assets instead of external network variability
- smoke coverage focuses on finding the next date, reading it, sharing it and saving it, because those are the highest-value user actions here
- the murti photograph has its own size budget
