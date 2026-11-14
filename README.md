<div align="center">

# 🕉️ Bhairava Baba & Ma Adya Mahakali
## Upasana Calendar

*A planning tool for seekers of truth*

[![Live Site](https://img.shields.io/badge/Live%20Site-calendar.jaikhyapaparampara.com-8B2252?style=for-the-badge&logo=cloudflare&logoColor=white)](https://calendar.jaikhyapaparampara.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)
[![Cloudflare Pages](https://img.shields.io/badge/Hosted%20on-Cloudflare%20Pages-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com)
[![Static Site](https://img.shields.io/badge/Site-Static-brightgreen?style=for-the-badge)](package.json)

</div>

---

A free, no-account, fully static web tool for practitioners of **Bhairava Baba** and **Ma Adya Mahakali** — sacred dates, all four Navaratri windows, and eclipse times from **2026 through 2030**, with one-click `.ics` export for any calendar app.

> No login. No email. No tracking. Just dates.

---

## ✨ What's included

| 🗓️ Category | Dates covered |
|---|---|
| 🔱 **Bhairava Ashtami** | 62 dates — Krishna Paksha Ashtami, every lunar month |
| 🌑 **Ma Kali — Amavasya** | 62 dates — every new moon, titled by its amanta lunar month |
| 🌺 **Navaratri** | 20 windows — all four each year: Chaitra, Sharad, Magha Gupt, Ashadha Gupt |
| 🌘 **Eclipses** | 24 eclipses — all lunar and solar through 2030, with greatest-eclipse times in IST and UTC |

> All tithi dates follow the **IST sunrise rule** (standard Indian panchanga).  
> Eclipse dates are converted to IST; greatest-eclipse times are shown in both IST and UTC.  
> Practitioners **outside India** should verify at [drikpanchang.com](https://www.drikpanchang.com) with local city selected.

---

## 🚀 Features

- 🔒 **No account, no email** — fully client-side, no application analytics
- 🌘 **Lunation ring** — every new moon in the calendar drawn to its real length, so the shape of five years is visible at a glance
- 🎛️ **Year bands and filters** — read one year at a time, and narrow to Bhairava, Ma Kali, Navaratri or eclipse dates
- 📖 **Observance sheet** — every date opens with its tithi, practice, lunation and significance
- 📅 **Calendar export** — download the full schedule or the current filter as `.ics`
- 🕰️ **Passed dates stay collapsed** — a year you have already lived through does not bury today
- ⚡ **Lightweight** — pure HTML / CSS / JS, no framework, no site build step

---

## 🖥️ Using calendar

1. Visit **[calendar.jaikhyapaparampara.com](https://calendar.jaikhyapaparampara.com)** — or open `index.html` locally through any static server
2. The hero states the next observance and how many days away it is; the ring shows all sixty-two lunations
3. Click a year band to read that year, and a filter to narrow the list by observance type
4. Click any date to open its observance sheet — tithi, practice, lunation, significance and sources
5. Click **Export .ics** to download the current view and import it into your calendar app

---

## 🗂️ Project structure

```text
├── index.html                    # Main page: hero, lunation ring, year bands, ledger, sheet
├── privacy.html                  # Rendered privacy policy and disclaimer
├── 404.html                      # Styled not-found page
├── style.css                     # All styles (design tokens at the top)
├── app.js                        # Lunation maths, rendering, filtering, .ics export
├── events.json                   # Pre-generated event dataset (2026–2030)
├── generate_events.js            # Script to regenerate events.json
├── _headers                      # Cloudflare Pages security headers
├── wrangler.toml                 # Cloudflare Pages deployment config
├── robots.txt / sitemap.xml      # Crawler files
├── manifest.json                 # PWA manifest
├── favicon.ico                   # Browser icon
├── favicon-32x32.png
├── apple-touch-icon.png
├── icon-192.png / icon-512.png   # PWA icons
├── kali-medallion.webp           # Header artwork
├── og-image.png                  # Social sharing card
│
├── tithis_2024_2030_basic.json   # Tithi source data
├── eclipses_2024_2030.json       # NASA eclipse source data
├── special_days.json             # Amanta month names (2026–2030) + supplementary 2025 dates
├── event_ids.json                # Frozen .ics UIDs for events shipped before Nov 2026
└── DATA-AUDIT.md                 # Date audit: sources, corrections, ID policy, counts
```

---

## 🔄 Regenerating event data

To extend or update dataset:

```bash
node generate_events.js
```

This reads `tithis_2024_2030_basic.json`, `eclipses_2024_2030.json`, `special_days.json` (lunar month names) and `event_ids.json` (frozen `.ics` UIDs), then writes fresh `events.json`.
Eclipse data sourced from NASA GSFC — see [ECLIPSE_DATA_SOURCES.md](ECLIPSE_DATA_SOURCES.md) for full attribution.
Date corrections and their primary sources are recorded in [DATA-AUDIT.md](DATA-AUDIT.md).

---

## ✅ Validation baseline

This repo includes a lightweight validation baseline for merge review:

- Node unit tests for the date maths, lunation derivation, filtering and `.ics` folding
- a data-integrity guard: one new moon per lunation, 28–31-day lunar intervals, nine-day Navaratri windows, unique UIDs and named Amavasya months
- Playwright smoke flows for the five-year shape, year switching, filtering, the observance sheet and export
- `@axe-core/playwright` coverage for the stable critical flow
- four visual regression snapshots for stable UI surfaces
- a main-page performance budget test
- CI link checking on key entry pages

Run it locally with:

```bash
npm ci
npx playwright install chromium
npm run validate
```

Need to intentionally refresh visual baselines? Run:

```bash
npx playwright test test/validation/visual.spec.js --update-snapshots
```

For the full standardization notes and reuse guidance, see [docs/validation-baseline.md](docs/validation-baseline.md).

---

## ☁️ Deployment

Fully static — no site build step required.

### Cloudflare Pages

**Via Git integration (auto-deploys on push):**

```text
1. Push repo to GitHub
2. Cloudflare Dashboard → Pages → Connect to Git → select repo
3. Build command:    (leave empty)
   Output directory: .
4. Deploy
```

**Via Wrangler CLI:**

```bash
npx wrangler pages deploy .
```

**Files served:**

```text
index.html  ·  privacy.html  ·  404.html  ·  style.css  ·  app.js  ·  events.json  ·  _headers
robots.txt  ·  sitemap.xml  ·  manifest.json  ·  favicon.ico  ·  og-image.png
```

### Privacy / tracking note

The project does not include analytics or tracking scripts. The Content Security Policy intentionally allows scripts only from `'self'`; if Cloudflare Web Analytics is enabled for the Pages project, disable it in the Cloudflare dashboard so the hosting layer does not inject a beacon that the CSP blocks.

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

---

<div align="center">
  <sub>Jai Maa Adya Mahakali &nbsp;·&nbsp; Jai Bhairava Baba</sub>
</div>
