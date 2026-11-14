/**
 * app.js — Bhairava Baba and Ma Adya Mahakali Upasana Calendar
 *
 * Renders from events.json:
 *   1. the next observance (hero)
 *   2. a five-year lunation ring, each wedge sized by the real length of that lunation
 *   3. five year bands, one segment per lunation
 *   4. a ledger for the selected year, grouped by lunation, with passed dates collapsed
 *   5. a single-observance sheet with the significance text and .ics export
 *
 * No framework, no build step. All text is inserted with textContent or
 * createTextNode — event data is never parsed as HTML.
 */

(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var CATEGORY_LABEL = {
    bhairava_ashtami: 'Bhairava',
    kali_amavasya: 'Ma Kali',
    navaratri: 'Navaratri',
    lunar_eclipse: 'Lunar eclipse',
    solar_eclipse: 'Solar eclipse'
  };

  var CATEGORY_TITHI = {
    bhairava_ashtami: 'Krishna paksha ashtami',
    kali_amavasya: 'Amavasya, the new moon',
    navaratri: 'Shukla paksha, nine nights'
  };

  var CATEGORY_PRACTICE = {
    bhairava_ashtami: 'Bhairava',
    kali_amavasya: 'Ma Kali',
    navaratri: 'Devi',
    lunar_eclipse: 'Inner practice',
    solar_eclipse: 'Inner practice'
  };

  var FILTERS = [
    ['all', 'All'],
    ['bhairava_ashtami', 'Bhairava'],
    ['kali_amavasya', 'Ma Kali'],
    ['navaratri', 'Navaratri'],
    ['eclipse', 'Eclipse']
  ];

  /* ==========================================================
     Dates — every string in events.json is a plain "YYYY-MM-DD"
     interpreted as a calendar day in IST, never as an instant.
     ========================================================== */

  function dayNumber(dateStr) {
    var p = dateStr.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000;
  }

  function dateParts(dateStr) {
    var p = dateStr.split('-').map(Number);
    return { y: p[0], m: p[1], d: p[2] };
  }

  function todayIST() {
    return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  }

  function formatDate(dateStr) {
    var p = dateParts(dateStr);
    return DAYS[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()] + ' ' + p.d + ' ' +
      MONTHS[p.m - 1] + ' ' + p.y;
  }

  function formatDateLong(dateStr) {
    var p = dateParts(dateStr);
    return DAYS_LONG[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()] + ', ' + p.d + ' ' +
      MONTHS_LONG[p.m - 1] + ' ' + p.y;
  }

  function formatRange(start, end) {
    var s = dateParts(start);
    var e = dateParts(end);
    if (s.y === e.y && s.m === e.m) return s.d + '–' + e.d + ' ' + MONTHS[e.m - 1] + ' ' + e.y;
    if (s.y === e.y) return s.d + ' ' + MONTHS[s.m - 1] + ' – ' + e.d + ' ' + MONTHS[e.m - 1] + ' ' + e.y;
    return s.d + ' ' + MONTHS[s.m - 1] + ' ' + s.y + ' – ' + e.d + ' ' + MONTHS[e.m - 1] + ' ' + e.y;
  }

  function spanText(event) {
    return event.date_end ? formatRange(event.date, event.date_end) : formatDate(event.date);
  }

  function daysBetween(a, b) {
    return Math.round(dayNumber(b) - dayNumber(a));
  }

  /* ==========================================================
     Lunations — derived from the calendar's own new moons.
     A lunation runs from one Amavasya to the next; its length is
     the real number of days between them, so a gap in the source
     data shows up as an abnormally wide wedge rather than
     disappearing.
     ========================================================== */

  function newMoonDates(events) {
    return events
      .filter(function (e) { return e.category === 'kali_amavasya'; })
      .map(function (e) { return e.date; })
      .sort();
  }

  function lunationsFor(events) {
    var moons = newMoonDates(events);
    var out = [];
    if (!moons.length) return out;

    var earliest = events.reduce(function (min, e) {
      return e.date < min ? e.date : min;
    }, events[0].date);

    if (dayNumber(earliest) < dayNumber(moons[0])) {
      out.push({
        start: earliest,
        end: moons[0],
        days: dayNumber(moons[0]) - dayNumber(earliest) + 1,
        partial: true
      });
    }
    for (var i = 1; i < moons.length; i++) {
      out.push({
        start: moons[i - 1],
        end: moons[i],
        days: dayNumber(moons[i]) - dayNumber(moons[i - 1]),
        partial: false
      });
    }
    out.forEach(function (lunation, index) {
      lunation.index = index;
      lunation.year = lunation.end.slice(0, 4);
      lunation.anomalous = !lunation.partial && (lunation.days < 27 || lunation.days > 32);
      // windows are normally half-open — (start, end] — because the start is the
      // previous new moon, which already belongs to the lunation before it. The
      // leading partial lunation has no previous new moon, so it owns its first day.
      lunation.events = events.filter(function (e) {
        var afterStart = lunation.partial
          ? dayNumber(e.date) >= dayNumber(lunation.start)
          : dayNumber(e.date) > dayNumber(lunation.start);
        return afterStart && dayNumber(e.date) <= dayNumber(lunation.end);
      });
    });
    return out;
  }

  function lunationContaining(lunations, dateStr) {
    for (var i = 0; i < lunations.length; i++) {
      if (dateStr <= lunations[i].end) return lunations[i];
    }
    return lunations[lunations.length - 1] || null;
  }

  /* ==========================================================
     Filtering
     ========================================================== */

  function matchesFilter(event, filter) {
    if (filter === 'all') return true;
    if (filter === 'eclipse') {
      return event.category === 'solar_eclipse' || event.category === 'lunar_eclipse';
    }
    return event.category === filter;
  }

  function filterEvents(events, filter) {
    return events.filter(function (e) { return matchesFilter(e, filter); });
  }

  /* ==========================================================
     .ics — RFC 5545. Lines are folded by UTF-8 octets (75 max,
     continuation lines start with a space) so a multi-byte title
     cannot overflow the limit.
     ========================================================== */

  function icsText(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function foldLine(line) {
    if (typeof TextEncoder === 'undefined') {
      var out = '';
      while (line.length > 74) {
        out += line.slice(0, 74) + '\r\n ';
        line = line.slice(74);
      }
      return out + line;
    }
    var encoder = new TextEncoder();
    var decoder = new TextDecoder();
    var bytes = encoder.encode(line);
    if (bytes.length <= 75) return line;

    var result = '';
    var start = 0;
    var first = true;
    while (true) {
      // RFC 5545: at most 75 octets per physical line, and a continuation
      // line spends one of them on its leading space.
      var limit = first ? 75 : 74;
      if (bytes.length - start <= limit) break;
      var end = start + limit;
      var chunk = decoder.decode(bytes.slice(start, end));
      // never cut a multi-byte sequence in half
      while (chunk.slice(-1) === '\uFFFD' && end > start + 1) {
        end -= 1;
        chunk = decoder.decode(bytes.slice(start, end));
      }
      result += (first ? '' : '\r\n ') + chunk;
      start = end;
      first = false;
    }
    return result + (first ? '' : '\r\n ') + decoder.decode(bytes.slice(start));
  }

  function icsDate(dateStr) {
    return dateStr.replace(/-/g, '');
  }

  function addDays(dateStr, days) {
    var p = dateParts(dateStr);
    var d = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
    var month = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return d.getUTCFullYear() + '-' + month + '-' + day;
  }

  function buildICS(events, calendarName) {
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Jai Khyapa Parampara//Upasana Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      foldLine('X-WR-CALNAME:' + icsText(calendarName || 'Upasana Calendar'))
    ];
    events.forEach(function (event) {
      var lastDay = event.date_end || event.date;
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + event.id,
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + icsDate(event.date),
        'DTEND;VALUE=DATE:' + icsDate(addDays(lastDay, 1)),
        foldLine('SUMMARY:' + icsText(event.title)),
        foldLine('DESCRIPTION:' + icsText(
          (event.description_short || '') + '\n\n' + (event.significance || '')
        )),
        'CATEGORIES:' + icsText(CATEGORY_LABEL[event.category] || event.category),
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function downloadICS(events, calendarName, filename) {
    var blob = new Blob([buildICS(events, calendarName)], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename || 'upasana-calendar.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ==========================================================
     Public surface (also the test seam — see test/app.test.js)
     ========================================================== */

  var API = {
    buildICS: buildICS,
    foldLine: foldLine,
    icsText: icsText,
    lunationsFor: lunationsFor,
    lunationContaining: lunationContaining,
    filterEvents: filterEvents,
    matchesFilter: matchesFilter,
    formatDate: formatDate,
    formatDateLong: formatDateLong,
    formatRange: formatRange,
    spanText: spanText,
    addDays: addDays,
    todayIST: todayIST,
    dayNumber: dayNumber,
    CATEGORY_LABEL: CATEGORY_LABEL,
    CATEGORY_TITHI: CATEGORY_TITHI,
    CATEGORY_PRACTICE: CATEGORY_PRACTICE
  };

  if (typeof window !== 'undefined') window.Upasana = API;
  if (typeof document === 'undefined') return;

  /* ==========================================================
     DOM
     ========================================================== */

  var NS = 'http://www.w3.org/2000/svg';
  var state = { events: [], lunations: [], filter: 'all', year: null, pastOpen: false, openId: null };
  var lastFocus = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function byId(id) { return document.getElementById(id); }

  function years() {
    var seen = {};
    state.events.forEach(function (e) { seen[e.date.slice(0, 4)] = true; });
    return Object.keys(seen).sort();
  }

  /* ---------- hero ---------- */

  function nextObservance(fromDate) {
    return state.events.filter(function (e) {
      return (e.date_end || e.date) >= fromDate;
    }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0] || null;
  }

  function renderHero() {
    var today = todayIST();
    var next = nextObservance(today);
    if (!next) return;

    byId('hero-name').textContent = next.title;
    var when = byId('hero-when');
    when.textContent = '';
    when.appendChild(el('strong', null, spanText(next)));
    when.appendChild(document.createTextNode(' · ' + (CATEGORY_LABEL[next.category] || next.category)));

    var wait = daysBetween(today, next.date);
    byId('hero-count').textContent = wait <= 0 ? '0' : String(wait);
    byId('hero-count-unit').textContent = wait === 1 ? 'day away' : 'days away';
    byId('hero-kicker').textContent = wait <= 0 ? 'Happening now' : 'Next observance';
    byId('hero-what').textContent = next.description_short || '';

    byId('hero-open').onclick = function () { openSheet(next, byId('hero-open')); };

    byId('hero-note').textContent =
      'Today is ' + formatDate(today) + ' (IST). Every wedge is one lunation, drawn to its real ' +
      'length; a double-wide wedge is an interval the data has no new moon in.';
  }

  /* ---------- ring ---------- */

  function drawRing() {
    var svg = byId('ring');
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var lunations = state.lunations;
    if (!lunations.length) return;

    var totalDays = lunations.reduce(function (sum, l) { return sum + l.days; }, 0) || 1;
    var CX = 200;
    var CY = 200;
    var R0 = 118;
    var R1 = 152;
    var angle = -Math.PI / 2;
    var yearStart = {};
    var yearEnd = {};
    var group = svgEl('g', {});

    lunations.forEach(function (lunation) {
      var a0 = angle;
      var a1 = angle + (lunation.days / totalDays) * Math.PI * 2;
      angle = a1;
      if (yearStart[lunation.year] == null) yearStart[lunation.year] = a0;
      yearEnd[lunation.year] = a1;

      function point(radius, rad) {
        return [CX + radius * Math.cos(rad), CY + radius * Math.sin(rad)];
      }
      var outerA = point(R1, a0);
      var outerB = point(R1, a1);
      var innerB = point(R0, a1);
      var innerA = point(R0, a0);
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      var path = svgEl('path', {
        d: 'M' + outerA[0].toFixed(2) + ' ' + outerA[1].toFixed(2) +
           'A' + R1 + ' ' + R1 + ' 0 ' + large + ' 1 ' + outerB[0].toFixed(2) + ' ' + outerB[1].toFixed(2) +
           'L' + innerB[0].toFixed(2) + ' ' + innerB[1].toFixed(2) +
           'A' + R0 + ' ' + R0 + ' 0 ' + large + ' 0 ' + innerA[0].toFixed(2) + ' ' + innerA[1].toFixed(2) + 'Z',
        fill: lunation.anomalous ? '#3A1E17' : (lunation.year === state.year ? '#2A2723' : '#1E1C19'),
        stroke: '#0E0D0C',
        'stroke-width': '1.2'
      });
      group.appendChild(path);

      lunation.events.forEach(function (event) {
        var offset = Math.max(0, Math.min(1,
          (dayNumber(event.date) - dayNumber(lunation.start)) / (lunation.days || 1)));
        var a = a0 + (a1 - a0) * offset;
        var r = R1 + 7;
        var colour = '#6F8F96';
        if (event.category === 'navaratri') colour = '#D4573D';
        else if (event.category === 'bhairava_ashtami') colour = '#EDE6D8';
        else if (event.category === 'kali_amavasya') colour = '#8A8578';
        group.appendChild(svgEl('circle', {
          cx: (CX + r * Math.cos(a)).toFixed(2),
          cy: (CY + r * Math.sin(a)).toFixed(2),
          r: event.category === 'navaratri' ? '2.6' : (event.category === 'bhairava_ashtami' ? '2' : '1.6'),
          fill: colour
        }));
      });
    });

    // year labels, clickable — they select the ledger below
    Object.keys(yearStart).forEach(function (year) {
      var mid = (yearStart[year] + yearEnd[year]) / 2;
      var r = R1 + 26;
      var lx = CX + r * Math.cos(mid);
      var ly = CY + r * Math.sin(mid);
      var isCurrent = year === state.year;

      var holder = svgEl('g', {
        tabindex: '0',
        role: 'button',
        'aria-label': 'Show the ' + year + ' ledger',
        style: 'cursor:pointer'
      });
      holder.appendChild(svgEl('rect', {
        x: (lx - 24).toFixed(2), y: (ly - 15).toFixed(2), width: '48', height: '30', fill: 'transparent'
      }));
      holder.appendChild(svgEl('line', {
        x1: (CX + (R1 + 4) * Math.cos(mid)).toFixed(2), y1: (CY + (R1 + 4) * Math.sin(mid)).toFixed(2),
        x2: (CX + (R1 + 12) * Math.cos(mid)).toFixed(2), y2: (CY + (R1 + 12) * Math.sin(mid)).toFixed(2),
        stroke: isCurrent ? '#8A8478' : '#2E2B27', 'stroke-width': '1'
      }));
      var label = svgEl('text', {
        x: lx.toFixed(2), y: (ly + 3.4).toFixed(2), 'text-anchor': 'middle',
        fill: isCurrent ? '#EDE6D8' : '#8A8478',
        style: 'font:400 12px/1 "IBM Plex Mono",monospace;letter-spacing:.08em'
      });
      label.textContent = year;
      holder.appendChild(label);

      function choose() { selectYear(year, true); }
      holder.addEventListener('click', choose);
      holder.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose();
        }
      });
      group.appendChild(holder);
    });

    // today
    var todayNo = dayNumber(todayIST());
    var travelled = 0;
    var marker = null;
    lunations.forEach(function (lunation) {
      if (marker !== null) return;
      if (todayNo >= dayNumber(lunation.start) && todayNo <= dayNumber(lunation.end)) {
        marker = -Math.PI / 2 +
          ((travelled + (todayNo - dayNumber(lunation.start)) / (lunation.days || 1)) / totalDays) *
          Math.PI * 2;
      }
      travelled += lunation.days;
    });
    if (marker !== null) {
      group.appendChild(svgEl('line', {
        x1: (CX + R0 * Math.cos(marker)).toFixed(2), y1: (CY + R0 * Math.sin(marker)).toFixed(2),
        x2: (CX + (R1 + 14) * Math.cos(marker)).toFixed(2), y2: (CY + (R1 + 14) * Math.sin(marker)).toFixed(2),
        stroke: '#D4573D', 'stroke-width': '1.4'
      }));
    }

    // centre
    group.appendChild(svgEl('circle', {
      cx: CX, cy: CY, r: 62, fill: 'none', stroke: '#2A2723'
    }));
    var big = svgEl('text', {
      x: CX, y: CY - 2, 'text-anchor': 'middle', fill: '#EDE6D8',
      style: 'font:300 34px/1 "IBM Plex Sans",sans-serif;letter-spacing:-.02em'
    });
    big.textContent = state.year;
    group.appendChild(big);

    var moons = state.lunations.filter(function (l) { return l.year === state.year; }).length;
    var small = svgEl('text', {
      x: CX, y: CY + 18, 'text-anchor': 'middle', fill: '#8A8478',
      style: 'font:400 12px/1 "IBM Plex Mono",monospace;letter-spacing:.14em'
    });
    small.textContent = 'NEW MOONS ' + moons;
    group.appendChild(small);

    svg.appendChild(group);
  }

  /* ---------- bands ---------- */

  function drawBands() {
    var host = byId('bands');
    host.textContent = '';

    years().forEach(function (year) {
      var row = el('div', 'band' + (year === state.year ? ' is-sel' : ''));
      row.appendChild(el('span', 'yr', year));

      var strip = el('button', 'strip');
      strip.type = 'button';
      strip.setAttribute('aria-label', 'Read the ' + year + ' ledger');
      strip.dataset.year = year;
      strip.setAttribute('aria-pressed', String(year === state.year));
      strip.addEventListener('click', function () { selectYear(year, true); });

      state.lunations.filter(function (l) { return l.year === year; }).forEach(function (lunation) {
        var seg = el('span', 'seg' + (lunation.anomalous ? ' is-anom' : ''));
        seg.style.flex = lunation.days + ' 1 0';
        lunation.events.forEach(function (event) {
          var offset = Math.max(4, Math.min(96,
            (dayNumber(event.date) - dayNumber(lunation.start)) / (lunation.days || 1) * 100));
          var mark = el('span', 'mark');
          if (event.category === 'bhairava_ashtami') mark.className = 'mark as';
          else if (event.category === 'navaratri') mark.className = 'mark nav';
          else if (event.category === 'lunar_eclipse' || event.category === 'solar_eclipse') {
            mark.className = 'mark ecl';
          }
          mark.style.top = offset + '%';
          seg.appendChild(mark);
        });
        strip.appendChild(seg);
      });
      row.appendChild(strip);
      host.appendChild(row);
    });

    var anomalous = state.lunations.filter(function (l) { return l.anomalous; }).length;
    byId('band-note').textContent = anomalous
      ? anomalous + ' lunar interval' + (anomalous === 1 ? '' : 's') + ' to verify · click a year'
      : 'click a year to read it';
  }

  /* ---------- ledger ---------- */

  function rowFor(event, today) {
    var button = el('button', 'row');
    button.type = 'button';
    button.dataset.category = event.category;
    button.dataset.date = event.date;
    var diff = daysBetween(today, event.date);
    var lastDay = event.date_end || event.date;
    var inProgress = event.date <= today && lastDay >= today;
    if (event.date === today) button.className = 'row is-today';
    else if (diff < 0) button.className = 'row is-past';

    var date = el('span', 'd', spanText(event));
    date.appendChild(el('em', null, CATEGORY_LABEL[event.category] || event.category));
    button.appendChild(date);
    button.appendChild(el('span', 't', event.title));
    button.appendChild(el('span', 'in',
      inProgress ? (event.date === today ? 'today' : 'now')
        : (diff > 0 ? '+' + diff + ' d' : '—')));

    button.addEventListener('click', function () { openSheet(event, button); });
    return button;
  }

  function renderLedger() {
    var host = byId('ledger-body');
    var today = todayIST();
    var year = state.year;
    host.textContent = '';

    var inYear = state.events.filter(function (e) { return e.date.slice(0, 4) === year; });
    var visible = inYear.filter(function (e) { return matchesFilter(e, state.filter); });

    byId('year-label').textContent = year;
    byId('year-meta').textContent = visible.length + (visible.length === 1 ? ' date' : ' dates');

    if (!visible.length) {
      host.appendChild(el('p', 'empty', 'No ' + filterName(state.filter) + ' dates in ' + year + '.'));
      return;
    }

    var future = visible.filter(function (e) { return (e.date_end || e.date) >= today; });
    var past = visible.filter(function (e) { return (e.date_end || e.date) < today; });

    // passed dates, collapsed
    if (past.length) {
      var box = el('div', 'pastbox');
      var toggle = el('button');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(state.pastOpen));
      toggle.setAttribute('aria-controls', 'past-list');
      toggle.appendChild(el('span', null, past.length + ' earlier ' +
        (past.length === 1 ? 'date' : 'dates') + ' in ' + year + ' already observed'));
      toggle.appendChild(el('b', null, state.pastOpen ? 'Hide' : 'Show'));
      toggle.addEventListener('click', function () {
        state.pastOpen = !state.pastOpen;
        renderLedger();
      });
      box.appendChild(toggle);
      if (state.pastOpen) {
        var pastList = el('ul', 'rows');
        pastList.id = 'past-list';
        past.forEach(function (event) {
          var li = el('li');
          li.appendChild(rowFor(event, today));
          pastList.appendChild(li);
        });
        box.appendChild(pastList);
      }
      host.appendChild(box);
    }

    // future dates, grouped by the lunation they fall in
    var groups = [];
    var index = {};
    future.forEach(function (event) {
      var lunation = lunationContaining(state.lunations, event.date);
      var key = lunation ? lunation.index : -1;
      if (index[key] == null) {
        index[key] = groups.length;
        groups.push({ lunation: lunation, events: [] });
      }
      groups[index[key]].events.push(event);
    });

    groups.forEach(function (group) {
      var section = el('section', 'lun');
      var head = el('div', 'lun-h');
      var name = el('h3', null, 'Lunation ' + String((group.lunation ? group.lunation.index : 0)).padStart(2, '0'));
      head.appendChild(name);
      if (group.lunation) {
        head.appendChild(el('span', null, formatDate(group.lunation.start) + ' → ' + formatDate(group.lunation.end)));
        var len = el('span', 'len' + (group.lunation.anomalous ? ' warn' : ''),
          group.lunation.days + ' days' + (group.lunation.anomalous ? ' — check against source' : ''));
        head.appendChild(len);
      }
      section.appendChild(head);

      var list = el('ul', 'rows');
      group.events.forEach(function (event) {
        var li = el('li');
        li.appendChild(rowFor(event, today));
        list.appendChild(li);
      });
      section.appendChild(list);
      host.appendChild(section);
    });
  }

  function filterName(filter) {
    for (var i = 0; i < FILTERS.length; i++) {
      if (FILTERS[i][0] === filter) return FILTERS[i][1].toLowerCase();
    }
    return filter;
  }

  function drawTabs() {
    var host = byId('tabs');
    host.textContent = '';
    FILTERS.forEach(function (pair) {
      var count = state.events.filter(function (e) {
        return e.date.slice(0, 4) === state.year && matchesFilter(e, pair[0]);
      }).length;
      var tab = el('button', 'tab', pair[1] + ' ' + count);
      tab.type = 'button';
      tab.dataset.filter = pair[0];
      tab.setAttribute('aria-pressed', String(state.filter === pair[0]));
      tab.addEventListener('click', function () {
        state.filter = pair[0];
        state.pastOpen = false;
        render();
      });
      host.appendChild(tab);
    });
  }

  function render() {
    drawRing();
    drawBands();
    drawTabs();
    renderLedger();
  }

  function selectYear(year, scroll) {
    if (state.year === year) {
      if (scroll) scrollToLedger();
      return;
    }
    state.year = year;
    state.pastOpen = false;
    render();
    if (scroll) scrollToLedger();
  }

  function scrollToLedger() {
    var target = byId('ledger');
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- observance sheet ---------- */

  function factsFor(event) {
    var lunation = lunationContaining(state.lunations, event.date);
    var tithi = CATEGORY_TITHI[event.category];
    if (!tithi && event.eclipse_type) {
      tithi = event.eclipse_type + ' ' + (event.category === 'solar_eclipse' ? 'solar' : 'lunar') + ' eclipse';
    }
    if (!tithi) tithi = CATEGORY_LABEL[event.category] || '';
    return [
      ['Tithi', tithi],
      ['Practice', CATEGORY_PRACTICE[event.category] || ''],
      ['Lunation', lunation
        ? (lunation.index + 1) + ' of ' + state.lunations.length + ' · new moon ' + formatDate(lunation.end)
        : '']
    ];
  }

  function openSheet(event, trigger) {
    lastFocus = trigger || document.activeElement;
    state.openId = event.id;

    byId('d-kind').textContent = CATEGORY_LABEL[event.category] || event.category;
    byId('d-title').textContent = event.title;
    byId('d-date').textContent = event.date_end
      ? formatRange(event.date, event.date_end) + ' · ' + dateParts(event.date).y
      : formatDateLong(event.date);

    var facts = byId('d-facts');
    facts.textContent = '';
    factsFor(event).forEach(function (pair) {
      var wrap = el('div');
      wrap.appendChild(el('dt', null, pair[0]));
      wrap.appendChild(el('dd', null, pair[1]));
      facts.appendChild(wrap);
    });

    byId('d-desc').textContent = event.description_short || '';
    byId('d-sig').textContent = event.significance || '';

    var sources = byId('d-src');
    sources.textContent = '';
    (event.source_links || []).forEach(function (url) {
      var link = el('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      try { link.textContent = new URL(url).hostname.replace(/^www\./, ''); }
      catch (err) { link.textContent = 'source'; }
      sources.appendChild(link);
    });

    byId('d-ics').onclick = function () {
      var slug = event.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase().replace(/^_|_$/g, '');
      downloadICS([event], event.title, (slug || 'upasana-date') + '.ics');
    };

    var sheet = byId('detail');
    sheet.hidden = false;
    setBackgroundInert(true);
    document.body.style.overflow = 'hidden';
    byId('d-close').focus();
  }

  function closeSheet() {
    var sheet = byId('detail');
    if (sheet.hidden) return;
    sheet.hidden = true;
    state.openId = null;
    setBackgroundInert(false);
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  function setBackgroundInert(inert) {
    Array.prototype.forEach.call(document.body.children, function (node) {
      if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
      if (node.id === 'detail') return;
      node.inert = inert;
    });
  }

  function trapFocus(event) {
    if (event.key !== 'Tab') return;
    var sheet = byId('detail');
    if (sheet.hidden) return;
    var focusable = sheet.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    }
  }

  /* ---------- boot ---------- */

  function init() {
    byId('export').addEventListener('click', function () {
      var selected = filterEvents(state.events, state.filter);
      var name = state.filter === 'all'
        ? 'Bhairava Baba and Ma Adya Mahakali Upasana Calendar'
        : 'Upasana Calendar — ' + filterName(state.filter);
      downloadICS(selected, name, 'upasana-calendar.ics');
    });

    byId('d-close').addEventListener('click', closeSheet);
    byId('d-scrim').addEventListener('click', closeSheet);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeSheet();
    });
    byId('detail').addEventListener('keydown', trapFocus);

    load();
  }

  function load() {
    fetch('events.json').then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!Array.isArray(data) || !data.length) throw new Error('empty dataset');
      state.events = data.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      state.lunations = lunationsFor(state.events);

      var today = todayIST();
      var next = nextObservance(today) || state.events[0];
      state.year = next.date.slice(0, 4);

      byId('masthead-count').textContent = state.events.length + ' dates';
      renderHero();
      render();
    }).catch(function (err) {
      var host = byId('ledger-body');
      host.textContent = '';
      host.appendChild(el('p', 'empty', 'Could not load the calendar data. Please refresh.'));
      console.error('Upasana: failed to load events.json', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
