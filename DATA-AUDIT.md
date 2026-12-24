# Date audit — 2026–2030 Upasana Calendar

**Audit date:** 2026-11-14
**Scope:** the 162 events shipped in `events.json` for 2026–2030, the tithi source
(`tithis_2024_2030_basic.json`), the hand-written Navaratri table in
`generate_events.js`, and the lunar-month names for Amavasya.
**Outcome:** 168 events after correction — 62 Amavasya, 62 Bhairava Ashtami,
20 Navaratri, 24 eclipses.

The UI files (`index.html`, `style.css`, `app.js`) were **not** modified. All
tithi dates continue to use the **IST sunrise rule** (New Delhi / drikpanchang
convention); nothing was switched to an amanta/purnimanta naming convention.

**Correction, 2026-12-23:** this audit calls the Amavasya month names “amanta”.
They are **purnimanta** names: the 18 January 2026 new moon is titled Magha, which is Pausha in amanta reckoning.
The titles themselves are consistent and unchanged.

---

## 1. Reproduction — before and after

The reproduction command from the brief:

```bash
node -e "
const e=require('./events.json');
const D=s=>new Date(s+'T00:00:00Z')/86400000;
for (const cat of ['kali_amavasya','bhairava_ashtami']) {
  const ds=e.filter(x=>x.category===cat).map(x=>x.date).sort();
  for (let i=1;i<ds.length;i++){
    const g=D(ds[i])-D(ds[i-1]);
    if (g<28||g>31) console.log(cat, ds[i-1],'->',ds[i], g+'d');
  }
}"
```

### Before

```text
kali_amavasya 2026-04-17 -> 2026-06-15 59d
kali_amavasya 2027-05-06 -> 2027-07-04 59d
kali_amavasya 2029-04-13 -> 2029-04-14 1d
kali_amavasya 2029-09-08 -> 2029-11-06 59d
kali_amavasya 2030-04-02 -> 2030-04-03 1d
kali_amavasya 2030-09-27 -> 2030-11-25 59d
bhairava_ashtami 2026-07-08 -> 2026-10-03 87d
bhairava_ashtami 2027-01-30 -> 2027-03-30 59d
bhairava_ashtami 2027-06-27 -> 2027-06-28 1d
bhairava_ashtami 2027-07-27 -> 2027-09-23 58d
bhairava_ashtami 2029-02-06 -> 2029-04-06 59d
```

### After

```text
(no output — every consecutive interval is 28–31 days)
```

The source-count check from the brief:

```bash
node -e "const t=require('./tithis_2024_2030_basic.json');
for (const y of ['2026','2027','2028','2029','2030'])
  console.log(y,'amavasya',t[y].Amavasya.length,'ashtami',t[y].Ashtami.length);"
```

| Year | Amavasya before → after | Ashtami rows before → after | Krishna Ashtami before → after |
|---|---|---|---|
| 2026 | 11 → **12** | 23 → **25** | 11 → **13** |
| 2027 | 12 → **13** | 23 → **24** | 11 → **12** |
| 2028 | 12 → 12 | 23 → 23 | 12 → 12 |
| 2029 | 12 → 12 | 23 → **24** | 12 → **13** |
| 2030 | 13 → 13 | 24 → 24 | 12 → 12 |
| **Total** | **60 → 62** | 116 → 120 | **58 → 62** |

The source itself was the problem, not only the generator: 2026 carried 11 new
moons, 2027/2029/2030 carried 12/12/13, and five Krishna Ashtamis were absent.

---

## 2. What was wrong, at source level

| Defect | Root cause | Fix |
|---|---|---|
| A — missing new moons | `tithis_2024_2030_basic.json` omitted one lunation in May 2026, June 2027, October 2029 and October 2030 | added 4 entries to the year arrays |
| B — missing Krishna Ashtamis | the source omitted 5 Krishna Ashtami rows (two in 2026, two in 2027, one in 2029) | added 5 entries |
| C — one-day pairs | the source contained three duplicate/next-day rows that are **not** vriddhi tithis | removed the wrong row of each pair |
| C′ — three Amavasya dates one day late | 2026-12-09, 2027-04-07 and 2030-08-29 are Shukla Pratipada, not Amavasya | corrected to 2026-12-08, 2027-04-06, 2030-08-28 |
| D — Navaratri table | 11 of 20 handwritten start dates did not match a primary panchanga; the `2027-12-28` row was labelled “2028” | replaced the table with 20 drikpanchang-verified starts |
| E — anonymous Amavasya | every row was titled “Amavasya” | `special_days.json` now carries the amanta month name for all 62 dates; `generate_events.js` reads it |

---

## 3. Dates added, changed or removed

Each row below was checked on drikpanchang’s **day panchang** for New Delhi for
that specific date, which shows the tithi current at sunrise. The URL is the
per-entry citation.

### 3.1 Added — Amavasya (4)

| Date | Tithi at sunrise | Amanta month of the new moon | Source |
|---|---|---|---|
| 2026-05-16 | Krishna Amavasya | Jyeshtha | <https://www.drikpanchang.com/panchang/month-panchang.html?date=16/05/2026> |
| 2027-06-04 | Krishna Amavasya | Jyeshtha | <https://www.drikpanchang.com/panchang/month-panchang.html?date=04/06/2027> |
| 2029-10-07 | Krishna Amavasya | Ashwina | <https://www.drikpanchang.com/panchang/month-panchang.html?date=07/10/2029> |
| 2030-10-26 | Krishna Amavasya | Kartika | <https://www.drikpanchang.com/panchang/month-panchang.html?date=26/10/2030> |

### 3.2 Added — Krishna Ashtami (5)

drikpanchang’s Kalashtami page gives the tithi’s begin/end; the IST-sunrise rule
selects the sunrise on which Krishna Ashtami is running. The page’s **Kalashtami
vrat date** is the night on which the tithi begins, which is sometimes the
previous civil day. The dates below are the **sunrise** dates, consistent with
this project’s stated rule.

| Date | Tithi at sunrise | Source |
|---|---|---|
| 2026-08-06 | Krishna Ashtami (begins 20:42 on 5 Aug, ends 18:52 on 6 Aug) | <https://www.drikpanchang.com/panchang/month-panchang.html?date=06/08/2026> |
| 2026-09-04 | Krishna Ashtami (begins 02:25 on 4 Sep, ends 00:13 on 5 Sep) | <https://www.drikpanchang.com/panchang/month-panchang.html?date=04/09/2026> |
| 2027-02-28 | Krishna Ashtami (begins 21:54 on 27 Feb, ends 23:46 on 28 Feb) | <https://www.drikpanchang.com/panchang/month-panchang.html?date=28/02/2027> |
| 2027-08-25 | Krishna Ashtami (begins 20:24 on 24 Aug, ends 19:19 on 25 Aug) | <https://www.drikpanchang.com/panchang/month-panchang.html?date=25/08/2027> |
| 2029-03-07 | Krishna Ashtami (begins 01:52 on 7 Mar, ends 01:00 on 8 Mar) | <https://www.drikpanchang.com/panchang/month-panchang.html?date=07/03/2029> |

Tithi begin/end times come from the year pages:
<https://www.drikpanchang.com/vrats/masik-kalashtami-dates.html?year=2026>
(and `?year=2027`, `?year=2029`).

### 3.3 Changed — Amavasya dates (3)

Each old date is **Shukla Pratipada** on the primary source, so the old row was
one day late.

| Old | New | Evidence |
|---|---|---|
| 2026-12-09 | **2026-12-08** | 08/12/2026 = Krishna Amavasya; 09/12/2026 = Shukla Pratipada — <https://www.drikpanchang.com/panchang/month-panchang.html?date=08/12/2026> |
| 2027-04-07 | **2027-04-06** | 06/04/2027 = Krishna Amavasya; 07/04/2027 = Shukla Pratipada — <https://www.drikpanchang.com/panchang/month-panchang.html?date=06/04/2027> |
| 2030-08-29 | **2030-08-28** | 28/08/2030 = Krishna Amavasya; 29/08/2030 = Shukla Pratipada — <https://www.drikpanchang.com/panchang/month-panchang.html?date=28/08/2030> |

These three were not in the brief’s list; they surfaced while verifying every
Amavasya against the primary source. They are included because they are
unambiguous one-day errors (the corrected date is Amavasya at sunrise and the old
date is Pratipada), not because a convention was changed.

### 3.4 Removed — duplicate rows (3)

| Removed date | Why it is not an event | Event kept | Evidence |
|---|---|---|---|
| 2029-04-14 | sunrise is **Shukla Pratipada**, not Amavasya | 2029-04-13 (Krishna Amavasya) | old: <https://www.drikpanchang.com/panchang/month-panchang.html?date=14/04/2029> · kept: <https://www.drikpanchang.com/panchang/month-panchang.html?date=13/04/2029> |
| 2030-04-03 | sunrise is **Shukla Pratipada**, not Amavasya | 2030-04-02 (Krishna Amavasya) | old: <https://www.drikpanchang.com/panchang/month-panchang.html?date=03/04/2030> · kept: <https://www.drikpanchang.com/panchang/month-panchang.html?date=02/04/2030> |
| 2027-06-28 | sunrise is **Krishna Navami**, not Ashtami | 2027-06-27 (Krishna Ashtami) | old: <https://www.drikpanchang.com/panchang/month-panchang.html?date=28/06/2027> · kept: <https://www.drikpanchang.com/panchang/month-panchang.html?date=27/06/2027> |

### 3.5 Changed — Amavasya titles (60 dates, no date change)

`special_days.json` now maps every 2026–2030 new moon to its amanta month, and
`generate_events.js` titles the event from that entry. Examples:

| Date | Old title | New title |
|---|---|---|
| 2026-01-18 | Amavasya | **Magha Amavasya** |
| 2026-06-15 | Amavasya | **Jyeshtha Adhika Amavasya** |
| 2026-12-08 | Amavasya | **Margashirsha Amavasya** |
| 2029-04-13 | Amavasya | **Chaitra Adhika Amavasya** |
| 2030-10-26 | Amavasya | **Kartika Amavasya** |

Month names come from drikpanchang’s `Amanta Month` / “X, Krishna Amavasya”
labels on the year pages, e.g.
<https://www.drikpanchang.com/vrats/amavasyadates.html?year=2026>
(and `?year=2027` … `?year=2030`), and each date was confirmed on its day page
(see §3.1 and §3.3). The full mapping is in `special_days.json`; there is no
second copy in the generator.

---

## 4. One-day pairs — conclusion

**All three flagged pairs are duplicates, not vriddhi tithis.** A vriddhi tithi
touches two consecutive sunrises, so both dates would show the same tithi at
sunrise. The primary source shows a different tithi on the second date in every
case:

| Pair | First date at sunrise | Second date at sunrise | Decision |
|---|---|---|---|
| 2029-04-13 / 2029-04-14 | Krishna **Amavasya** (Chaitra Adhika) | Shukla **Pratipada** | keep 04-13, drop 04-14 |
| 2030-04-02 / 2030-04-03 | Krishna **Amavasya** (Chaitra) | Shukla **Pratipada** | keep 04-02, drop 04-03 |
| 2027-06-27 / 2027-06-28 | Krishna **Ashtami** | Krishna **Navami** | keep 06-27, drop 06-28 |

No vriddhi label was added to the data or to a UI-visible title, because none of
these three is a vriddhi. Genuine vriddhi Ashtamis do occur elsewhere in the
window (for example Krishna Ashtami touches both 9 and 10 Feb 2026, and both
2 and 3 Aug 2029); the dataset stores one observance date per lunation for those,
so they did not produce a pair. That is a separate convention question — see §7.

---

## 5. Navaratri re-verification — all 20 starts

The hand-written table was replaced. Each new start was read from the
Ghatasthapana / day-1 row of the relevant drikpanchang Navratri calendar and then
confirmed on that date’s day-panchang page. “Day-1 tithi” is the tithi at sunrise
on the start date: 17 rows are Shukla Pratipada; the three marked † are the
kshaya-Pratipada cases where drikpanchang still begins Navratri on the Amavasya
day (Pratipada does not touch a sunrise).

| Year | Navaratri | Old start | New start | Day-1 tithi | Source (Navratri calendar) |
|---|---|---|---|---|---|
| 2026 | Magha Gupt | 2026-01-19 | 2026-01-19 | Pratipada | <https://www.drikpanchang.com/navratri/magha-gupta-navratri-dates.html?year=2026> |
| 2026 | Chaitra | 2026-03-20 | **2026-03-19** | Amavasya † | <https://www.drikpanchang.com/navratri/chaitra-vasant-navratri-dates.html?year=2026> |
| 2026 | Ashadha Gupt | 2026-07-15 | 2026-07-15 | Pratipada | <https://www.drikpanchang.com/navratri/ashadha-gupta-navratri-dates.html?year=2026> |
| 2026 | Sharad | 2026-09-12 | **2026-10-11** | Pratipada | <https://www.drikpanchang.com/navratri/ashwin-shardiya-navratri-dates.html?year=2026> |
| 2027 | Magha Gupt | 2027-01-08 | **2027-02-07** | Pratipada | <https://www.drikpanchang.com/navratri/magha-gupta-navratri-dates.html?year=2027> |
| 2027 | Chaitra | 2027-03-09 | **2027-04-07** | Pratipada | <https://www.drikpanchang.com/navratri/chaitra-vasant-navratri-dates.html?year=2027> |
| 2027 | Ashadha Gupt | 2027-06-05 | **2027-07-04** | Amavasya † | <https://www.drikpanchang.com/navratri/ashadha-gupta-navratri-dates.html?year=2027> |
| 2027 | Sharad | 2027-09-01 | **2027-09-30** | Amavasya † | <https://www.drikpanchang.com/navratri/ashwin-shardiya-navratri-dates.html?year=2027> |
| 2028 | Magha Gupt | 2027-12-28 | **2028-01-27** | Pratipada | <https://www.drikpanchang.com/navratri/magha-gupta-navratri-dates.html?year=2028> |
| 2028 | Chaitra | 2028-03-27 | 2028-03-27 | Pratipada | <https://www.drikpanchang.com/navratri/chaitra-vasant-navratri-dates.html?year=2028> |
| 2028 | Ashadha Gupt | 2028-06-23 | 2028-06-23 | Pratipada | <https://www.drikpanchang.com/navratri/ashadha-gupta-navratri-dates.html?year=2028> |
| 2028 | Sharad | 2028-09-19 | 2028-09-19 | Pratipada | <https://www.drikpanchang.com/navratri/ashwin-shardiya-navratri-dates.html?year=2028> |
| 2029 | Magha Gupt | 2029-01-15 | 2029-01-15 | Pratipada | <https://www.drikpanchang.com/navratri/magha-gupta-navratri-dates.html?year=2029> |
| 2029 | Chaitra | 2029-03-16 | **2029-04-14** | Pratipada | <https://www.drikpanchang.com/navratri/chaitra-vasant-navratri-dates.html?year=2029> |
| 2029 | Ashadha Gupt | 2029-06-13 | **2029-07-12** | Pratipada | <https://www.drikpanchang.com/navratri/ashadha-gupta-navratri-dates.html?year=2029> |
| 2029 | Sharad | 2029-09-09 | **2029-10-08** | Pratipada | <https://www.drikpanchang.com/navratri/ashwin-shardiya-navratri-dates.html?year=2029> |
| 2030 | Magha Gupt | 2030-02-03 | 2030-02-03 | Pratipada | <https://www.drikpanchang.com/navratri/magha-gupta-navratri-dates.html?year=2030> |
| 2030 | Chaitra | 2030-03-05 | **2030-04-03** | Pratipada | <https://www.drikpanchang.com/navratri/chaitra-vasant-navratri-dates.html?year=2030> |
| 2030 | Ashadha Gupt | 2030-07-01 | 2030-07-01 | Pratipada | <https://www.drikpanchang.com/navratri/ashadha-gupta-navratri-dates.html?year=2030> |
| 2030 | Sharad | 2030-09-28 | 2030-09-28 | Pratipada | <https://www.drikpanchang.com/navratri/ashwin-shardiya-navratri-dates.html?year=2030> |

Per-year counts are now **4, 4, 4, 4, 4**; the label year of every row equals its
start year. The old table’s one-lunation-early pattern came from anchoring each
Navaratri to the wrong Amavasya; that is why 2027/2029 were a month early and why
2026 Sharad landed in Bhadrapada rather than Ashwin.

Each date was also confirmed on its day page, e.g.
<https://www.drikpanchang.com/panchang/month-panchang.html?date=19/03/2026>
(Amavasya), <https://www.drikpanchang.com/panchang/month-panchang.html?date=07/02/2027>
(Pratipada), <https://www.drikpanchang.com/panchang/month-panchang.html?date=14/04/2029>
(Pratipada). The same check was run for all 20.

---

## 6. `special_days.json` extension (task E)

`special_days.json` previously held only 2025 names and was read by nothing. It
now also holds one entry per 2026–2030 Amavasya:

```json
"2026-01-18": "Magha Amavasya",
"2026-06-15": "Jyeshtha Adhika Amavasya",
"2029-04-13": "Chaitra Adhika Amavasya"
```

`generate_events.js` looks up the date, takes the `… Amavasya` token, and writes
it to `title`. `app.js` already renders `event.title` verbatim, so the UI now
shows named lunar months with no UI change. No month-name table is duplicated in
the generator.

The data-integrity test rejects any Amavasya whose title is not
`<Month>[ Adhika] Amavasya`, so the 60 anonymous rows cannot return.

---

## 7. Ashtami series normalised to the IST sunrise rule (2026-12-23)

The November audit left this open because 15 older Ashtami dates mixed the sunrise and Kalashtami-night conventions.
The maintainer has now chosen the **IST sunrise rule** for the whole series.

Krishna Ashtami (Moon-Sun elongation 264 to 276 degrees) was computed for all 62 lunations and compared with New Delhi sunrise, using the `astronomy-engine` library.
The same method agrees with the drikpanchang begin/end times in section 3.2 to within about one minute, and with all 62 Amavasya dates.

| Old | New | Note |
|---|---|---|
| 2026-03-12 | **2026-03-11** | Ashtami at sunrise |
| 2026-05-09 | **2026-05-10** | Ashtami at sunrise |
| 2026-11-01 | **2026-11-02** | Ashtami at sunrise |
| 2027-01-30 | **2027-01-29** | Ashtami at sunrise |
| 2027-04-28 | **2027-04-29** | Ashtami at sunrise |
| 2027-05-28 | **2027-05-29** | Ashtami at sunrise |
| 2027-10-22 | **2027-10-23** | Ashtami at sunrise |
| 2028-02-18 | **2028-02-17** | Ashtami at sunrise |
| 2028-04-16 | **2028-04-17** | Ashtami at sunrise |
| 2028-08-14 | **2028-08-13** | Ashtami at sunrise |
| 2029-01-08 | **2029-01-07** | kshaya: no sunrise, so the day that contains the tithi |
| 2029-12-29 | **2029-12-28** | Ashtami at sunrise |
| 2030-04-24 | **2030-04-25** | Ashtami at sunrise |
| 2030-07-23 | **2030-07-22** | Ashtami at sunrise |
| 2030-10-19 | **2030-10-20** | Ashtami at sunrise; not listed in the November audit |

- `2026-10-03` is a kshaya Ashtami that touches no sunrise. It stays on the day that contains the tithi.
- `2026-02-10` and `2029-08-03` are vriddhi Ashtamis: the tithi touches that sunrise and the previous one. Both dates satisfy the rule, so the shipped date is unchanged.
- All moved events keep their `.ics` UID, so re-importing updates them in place.

### Tithi begin and end times (2026-12-24)

`generate_tithi_times.js` computes when each Krishna Ashtami and Amavasya begins and ends, and writes `tithi_times.json`.
It uses apparent longitudes, including aberration, which the library's own moon-phase search leaves out.
All 62 Ashtami and 62 Amavasya windows were compared with the New Delhi pages of <https://www.drikpanchang.com/vrats/masik-kalashtami-dates.html> and <https://www.drikpanchang.com/vrats/amavasyadates.html> for 2026 to 2030.
Every begin and end time agrees to within 2 minutes, and most to within 1.
The "Night within Ashtami" and "Night within Amavasya" lines name the night whose midnight in India falls in the tithi.
For Ashtami, that is the night before the listed date for 41 of the 62 dates, and the listed date itself for 19.
The Ashtamis of `2026-12-01` and `2028-12-09` begin just after one midnight and end before the next, so they have none.
For Amavasya, it is the night before for 43 of the 62 dates, and the listed date itself for 13.
Five hold no midnight: `2026-08-12`, `2027-08-31`, `2028-06-22`, `2028-09-18` and `2030-12-24`.
The Amavasya of `2027-01-07` holds two, so both nights are named.
Kali Puja shows the Amavasya in force at its midnight, and the generator stops if there is none.

### Major nights (2026-12-23)

**Kali Puja** has its own entry, on the night whose midnight in India falls in Kartika Amavasya: `2026-11-08`, `2027-10-28`, `2028-10-17`, `2029-11-05`, `2030-10-26`.
These were computed as above and agree with published dates on <https://www.prokerala.com/festivals/kali-puja.html> (2027) and <https://www.calendarr.com/india/kali-puja>.

**Kalabhairava Jayanti** is the Krishna Ashtami before Margashirsha Amavasya, by the IST sunrise rule: `2026-12-01`, `2027-11-21`, `2028-11-10`, `2029-11-29`, `2030-11-18`.
Panchangs that go by the evening list it a day earlier in 2027, 2028 and 2029, for example <https://www.prokerala.com/festivals/kalabhairav-jayanti.html>. Each of those entries says so.

The 24 eclipse entries were not touched: they come from NASA GSFC and are
documented in `ECLIPSE_DATA_SOURCES.md`. The 2025 tithi rows were not touched
(the published calendar covers 2026–2030).

---

## 8. ID decision (rule 4) and `.ics` consequence

**Decision: option (a) — existing IDs stay fixed; new events start at `0163`.**

Implementation: `event_ids.json` freezes every shipped UID under a stable key
(`category|date`, `navaratri|type|label-year`, or
`eclipse-category|eclipse_utc`). `generate_events.js` looks the key up before
minting a new UID. The three duplicate rows that were removed had their UIDs
retired; the three Amavasya dates that moved one day were re-keyed so they keep
their original UID.

- All **159** non-duplicate pre-audit events keep their exact `.ics` UID.
- The **9** genuinely new events get `upasana-cal-0163` … `upasana-cal-0171`;
  those nine UIDs are now frozen in `event_ids.json` as well, so the next
  regeneration cannot renumber them.
- The **3** removed duplicates (`0017`, `0098`, `0110`) no longer appear.
- Re-importing the corrected `.ics` updates existing VEVENTs in place instead of
  creating a second copy of the whole calendar. Subscribers who already imported
  the removed duplicate rows may still see those three stale events until they
  delete them; no new duplicates are introduced by renumbering.
- IDs are still sequential and not date-ordered (they never were); `app.js` sorts
  by date, not by ID, so the new `0163+` UIDs interleaving by date is harmless.
- `event_ids.json` now holds **168 keys** and `next` is `172`.

---

## 9. Guard added

`test/data-integrity.test.js` (node:test, no dependencies) asserts:

1. every lunar category’s consecutive dates are **28–31 days** apart;
2. exactly one new moon per lunation, **no duplicate Amavasya dates**, and every
   Amavasya titled with its amanta month;
3. no Krishna Ashtami gap **> 31 days**;
4. every Navaratri window is **9 days** (`start … start+8`) and the label year
   matches the start year (exactly four per year);
5. every event ID is **unique** and well formed.

It fails on the pre-audit `events.json` — the before run reported four failing
tests — and passes after the corrections. The failing assertions were:

```text
✖ every lunar category advances one lunation at a time (28–31 days)
  AssertionError: kali_amavasya 2026-04-17 -> 2026-06-15 spans 59 days;
  expected 28–31 (a missing or duplicated lunation)

✖ one and only one new moon per lunation, with no duplicate dates
  AssertionError: 2026-04-17 -> 2026-06-15 spans 59 days, not one lunation

✖ no Krishna Ashtami gap exceeds 31 days
  AssertionError: 2026-07-08 -> 2026-10-03 spans 87 days;
  a Bhairava Ashtami is missing

✖ every Navaratri window is nine days and agrees with its label year
  AssertionError: Magha Gupt Navaratri 2028 starts in 2027,
  not its label year 2028
```

After the corrections:

```text
✔ every lunar category advances one lunation at a time (28–31 days)
✔ one and only one new moon per lunation, with no duplicate dates
✔ no Krishna Ashtami gap exceeds 31 days
✔ every Navaratri window is nine days and agrees with its label year
✔ every event id is unique and well formed
ℹ pass 5   ℹ fail 0
```

It is wired into `package.json`:

```json
"test": "node --test test/app.test.js test/generate_events.test.js test/data-integrity.test.js"
```

`npm run validate` already runs `npm test`, so the guard also runs there.

---

## 10. Event counts — before and after

### Per category

| Category | Before | After | Δ |
|---|---:|---:|---:|
| `bhairava_ashtami` | 58 | **62** | +4 (5 added, 1 duplicate removed) |
| `kali_amavasya` | 60 | **62** | +2 (4 added, 2 duplicates removed) |
| `navaratri` | 20 | 20 | 0 (11 starts corrected) |
| `solar_eclipse` | 12 | 12 | 0 |
| `lunar_eclipse` | 12 | 12 | 0 |
| **Total** | **162** | **168** | **+6** |

### Per year (by event start date)

| Year | Ashtami | Amavasya | Navaratri | Solar | Lunar | Total |
|---|---:|---:|---:|---:|---:|---:|
| 2026 before | 11 | 11 | 4 | 2 | 2 | 30 |
| 2026 after | **13** | **12** | 4 | 2 | 2 | **33** |
| 2027 before | 11 | 12 | 5 | 2 | 3 | 33 |
| 2027 after | **12** | **13** | 4 | 2 | 3 | **34** |
| 2028 before | 12 | 12 | 3 | 2 | 3 | 32 |
| 2028 after | 12 | 12 | 4 | 2 | 3 | **33** |
| 2029 before | 12 | 12 | 4 | 4 | 2 | 34 |
| 2029 after | **13** | 12 | 4 | 4 | 2 | **35** |
| 2030 before | 12 | 13 | 4 | 2 | 2 | 33 |
| 2030 after | 12 | 13 | 4 | 2 | 2 | 33 |
| **All before** | **58** | **60** | **20** | **12** | **12** | **162** |
| **All after** | **62** | **62** | **20** | **12** | **12** | **168** |

`node -e "const e=require('./events.json'); console.log(e.length)"` reports **168**.

---

## 11. Regeneration and verification

```bash
node generate_events.js
node --test test/app.test.js test/generate_events.test.js test/data-integrity.test.js
node test/check-syntax.js
```

- `generate_events.js` reproduces the checked-in `events.json` byte-for-byte
  (`test/generate_events.test.js` passes).
- The three required node-test files: 18 tests, all passing.
- Syntax check: 11 JavaScript files, clean.
- UI check at `http://127.0.0.1:4173/`: the bands note reads
  **“click a year to read it”** (zero anomalous lunations), and the Amavasya
  ledger rows show **Magha Amavasya**, **Margashirsha Amavasya**, etc.
