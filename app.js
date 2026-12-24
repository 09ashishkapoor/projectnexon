/**
 * app.js - Bhairava Baba and Ma Adya Mahakali Upasana Calendar
 *
 * Renders from events.json:
 *   1. the next observance
 *   2. one list of dates, grouped by month, that runs on across years
 *   3. details that open in place, with calendar, share and source links
 *
 * No framework, no build step. All text is inserted with textContent, so event
 * data is never parsed as HTML. The pure helpers are also used by
 * generate_events.js to write the subscription feed.
 */

(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var PAGE_SIZE = 8;

  var CATEGORY_LABEL = {
    bhairava_ashtami: 'Bhairava',
    kali_amavasya: 'Ma Kali',
    kali_puja: 'Ma Kali',
    navaratri: 'Navaratri',
    lunar_eclipse: 'Lunar eclipse',
    solar_eclipse: 'Solar eclipse'
  };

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

  /** "2026-12-30T21:10+05:30" as "9:10 pm". The clock time is read as written, in IST. */
  function formatClock(stamp) {
    var hour = +stamp.slice(11, 13);
    return (hour % 12 || 12) + ':' + stamp.slice(14, 16) + (hour < 12 ? ' am' : ' pm');
  }

  /** "Wed 30 Dec": a date without its year. */
  function shortDate(dateStr) { return formatDate(dateStr).slice(0, -5); }

  /**
   * The nights whose midnight in India falls within the tithi. Usually there is
   * one, often the night before the sunrise-rule date. A short tithi can hold no
   * midnight, and a long one can hold two.
   */
  function nightsWithin(event) {
    var nights = [];
    var night = event.tithi_start.slice(0, 10);
    while (addDays(night, 1) + 'T00:00+05:30' < event.tithi_end) {
      nights.push(night);
      night = addDays(night, 1);
    }
    return nights;
  }

  /** When the tithi runs, as [label, text] pairs. Empty for eclipses and Navaratri. */
  function tithiRows(event) {
    if (!event.tithi_start) return [];
    var name = event.category === 'bhairava_ashtami' ? 'Ashtami' : 'Amavasya';
    var rows = [['begins', event.tithi_start], ['ends', event.tithi_end]].map(function (limit) {
      return [name + ' ' + limit[0],
        shortDate(limit[1].slice(0, 10)) + ', ' + formatClock(limit[1]) + ' IST'];
    });
    var nights = nightsWithin(event);
    rows.push([(nights.length > 1 ? 'Nights within ' : 'Night within ') + name,
      nights.map(shortDate).join(' and ') || 'None, it holds no midnight']);
    return rows;
  }

  function tithiText(event) {
    return tithiRows(event).map(function (row) { return row.join(': '); }).join('\n');
  }

  function daysBetween(a, b) {
    return Math.round(dayNumber(b) - dayNumber(a));
  }

  /** "Today", "Tomorrow", "In 8 days", "Day 3 of 9" or "Passed". */
  function relativeLabel(event, today) {
    var wait = daysBetween(today, event.date);
    var last = event.date_end || event.date;
    if (last < today) return 'Passed';
    if (event.date_end && wait <= 0) {
      return 'Day ' + (1 - wait) + ' of ' + (daysBetween(event.date, event.date_end) + 1);
    }
    if (wait === 0) return 'Today';
    return wait === 1 ? 'Tomorrow' : 'In ' + wait + ' days';
  }

  /* ==========================================================
     Filtering
     ========================================================== */

  function matchesFilter(event, filter) {
    if (filter === 'all') return true;
    if (filter === 'eclipse') {
      return event.category === 'solar_eclipse' || event.category === 'lunar_eclipse';
    }
    if (filter === 'major') return event.major === true;
    if (filter === 'kali_amavasya' && event.category === 'kali_puja') return true;
    return event.category === filter;
  }

  function filterEvents(events, filter) {
    return events.filter(function (e) { return matchesFilter(e, filter); });
  }

  /** Dates for the current view: one whole year, or everything not yet over. */
  function selectEvents(events, view) {
    return filterEvents(events, view.filter).filter(function (e) {
      return view.year ? e.date.slice(0, 4) === view.year : (e.date_end || e.date) >= view.today;
    });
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

  function icsAlarm(trigger, title) {
    return ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + trigger,
      foldLine('DESCRIPTION:' + icsText(title)), 'END:VALARM'];
  }

  /** Eclipses are marked at their exact time; everything else is an all-day date. */
  function icsWhen(event) {
    if (event.eclipse_utc) {
      return ['DTSTART:' + event.eclipse_utc.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')];
    }
    return ['DTSTART;VALUE=DATE:' + icsDate(event.date),
      'DTEND;VALUE=DATE:' + icsDate(addDays(event.date_end || event.date, 1))];
  }

  /** A day and an hour before an eclipse; 6 pm on the evening before any other date. */
  function icsAlarms(event) {
    return event.eclipse_utc
      ? icsAlarm('-P1D', event.title).concat(icsAlarm('-PT1H', event.title))
      : icsAlarm('-PT6H', event.title + ' is tomorrow');
  }

  /** options.stamp fixes DTSTAMP; options.feed adds the refresh hints for subscribers. */
  function buildICS(events, calendarName, options) {
    var settings = options || {};
    var stamp = settings.stamp ||
      new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Jai Khyapa Parampara//Upasana Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      foldLine('X-WR-CALNAME:' + icsText(calendarName || 'Upasana Calendar'))
    ];
    if (settings.feed) {
      lines.push('REFRESH-INTERVAL;VALUE=DURATION:P1D', 'X-PUBLISHED-TTL:P1D');
    }
    events.forEach(function (event) {
      lines = lines.concat(
        ['BEGIN:VEVENT', 'UID:' + event.id, 'DTSTAMP:' + stamp],
        icsWhen(event),
        foldLine('SUMMARY:' + icsText(event.title)),
        foldLine('DESCRIPTION:' + icsText(
          [event.description_short, tithiText(event), event.significance].filter(Boolean).join('\n\n')
        )),
        'CATEGORIES:' + icsText(CATEGORY_LABEL[event.category] || event.category),
        icsAlarms(event),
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

  /** Opens WhatsApp with the message written; the visitor picks who receives it. */
  function whatsappURL(event, link) {
    var when = event.date_end ? formatRange(event.date, event.date_end) : formatDateLong(event.date);
    var clock = event.eclipse_ist ? 'Greatest eclipse: ' + formatClock(event.eclipse_ist) + ' IST' : tithiText(event);
    var message = ['*' + event.title + '*', when, clock, '', link].filter(function (line, index) {
      return line || index === 3;
    }).join('\n');
    return 'https://wa.me/?text=' + encodeURIComponent(message);
  }

  var API = {
    buildICS: buildICS,
    foldLine: foldLine,
    icsText: icsText,
    filterEvents: filterEvents,
    matchesFilter: matchesFilter,
    selectEvents: selectEvents,
    relativeLabel: relativeLabel,
    formatDate: formatDate,
    formatDateLong: formatDateLong,
    formatRange: formatRange,
    formatClock: formatClock,
    tithiRows: tithiRows,
    whatsappURL: whatsappURL,
    addDays: addDays,
    todayIST: todayIST
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.Upasana = API;
  if (typeof document === 'undefined') return;

  /* ==========================================================
     DOM
     ========================================================== */

  var NS = 'http://www.w3.org/2000/svg';
  var state = { events: [], filter: 'all', year: '', limit: PAGE_SIZE, today: todayIST() };

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(className, text, onClick) {
    var node = el('button', className, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  /** The moon as it looks on that date; eclipses get their own marks. */
  function moonIcon(category) {
    var svg = svgEl('svg', { viewBox: '0 0 32 32', 'class': 'moon', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('circle', { cx: 16, cy: 16, r: 13, 'class': 'moon-dark' }));
    if (category === 'bhairava_ashtami') {
      svg.appendChild(svgEl('path', { d: 'M16 3a13 13 0 0 0 0 26z', 'class': 'moon-lit' }));
    } else if (category === 'navaratri') {
      svg.appendChild(svgEl('path', { d: 'M16 3a13 13 0 0 1 0 26a17 17 0 0 0 0-26z', 'class': 'moon-lit' }));
    } else if (category === 'lunar_eclipse') {
      svg.appendChild(svgEl('circle', { cx: 16, cy: 16, r: 13, 'class': 'moon-red' }));
    } else if (category === 'solar_eclipse') {
      svg.appendChild(svgEl('circle', { cx: 16, cy: 16, r: 13, 'class': 'moon-lit' }));
      svg.appendChild(svgEl('circle', { cx: 16, cy: 16, r: 9.5, 'class': 'moon-shadow' }));
    }
    return svg;
  }

  function longDate(event) {
    return event.date_end ? formatRange(event.date, event.date_end) : formatDateLong(event.date);
  }

  function announce(message) { byId('status').textContent = message; }

  /* ---------- actions ---------- */

  function addToCalendar(event) {
    var slug = event.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase().replace(/^_|_$/g, '');
    downloadICS([event], event.title, (slug || 'upasana-date') + '.ics');
    announce('Calendar file downloaded. Open it to add ' + event.title + '.');
  }

  function anchorFor(event) { return event.id.split('@')[0]; }

  function linkTo(event) { return location.origin + location.pathname + '#' + anchorFor(event); }

  function shareEvent(event) {
    var url = linkTo(event);
    var data = { title: event.title, text: event.title + ', ' + longDate(event), url: url };
    if (navigator.share) {
      navigator.share(data).catch(function (err) {
        if (err.name !== 'AbortError') copyLink(url);
      });
    } else {
      copyLink(url);
    }
  }

  function copyLink(url) {
    var copied = navigator.clipboard
      ? navigator.clipboard.writeText(url)
      : Promise.reject(new Error('no clipboard'));
    copied.then(function () { announce('Link copied. Paste it anywhere to share this date.'); })
      .catch(function () { announce('Copy this link to share: ' + url); });
  }

  function actionsFor(event) {
    var row = el('div', 'actions');
    row.appendChild(button('btn', 'Add to calendar', function () { addToCalendar(event); }));
    var whatsapp = el('a', 'btn ghost', 'WhatsApp');
    whatsapp.href = whatsappURL(event, linkTo(event));
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener noreferrer';
    whatsapp.setAttribute('aria-label', 'Share on WhatsApp');
    row.appendChild(whatsapp);
    row.appendChild(button('btn ghost', 'Share', function () { shareEvent(event); }));
    return row;
  }

  function tithiList(event) {
    var list = el('dl', 'tithi');
    tithiRows(event).forEach(function (row) {
      var pair = el('div');
      pair.appendChild(el('dt', null, row[0]));
      pair.appendChild(el('dd', null, row[1]));
      list.appendChild(pair);
    });
    return list;
  }

  /* ---------- next observance ---------- */

  function renderNext() {
    var next = selectEvents(state.events, { filter: 'all', year: '', today: state.today })[0];
    var actions = byId('next-actions');
    var tithi = byId('next-tithi');
    actions.textContent = '';
    tithi.textContent = '';
    if (!next) {
      byId('next-when').textContent = 'Calendar complete';
      byId('next-name').textContent = 'All published dates have passed';
      byId('next-date').textContent = '';
      byId('next-what').textContent = 'Choose a year to look back through its dates.';
      return;
    }
    byId('next-when').textContent = relativeLabel(next, state.today);
    byId('next-name').textContent = next.title;
    byId('next-date').textContent = longDate(next);
    byId('next-what').textContent = next.description_short;
    if (next.tithi_start) tithi.appendChild(tithiList(next));
    actions.appendChild(actionsFor(next));
  }

  /* ---------- list ---------- */

  function subtitle(event) {
    var label = CATEGORY_LABEL[event.category];
    if (event.date_end) return 'Nine nights, until ' + formatDate(event.date_end);
    if (event.eclipse_ist) return label + ', greatest at ' + formatClock(event.eclipse_ist) + ' IST';
    if (event.category === 'kali_puja') return label + ', worship at midnight';
    if (event.category === 'kali_amavasya') return label + ', new moon';
    return label;
  }

  function detailsFor(event, id) {
    var panel = el('div', 'details');
    panel.id = id;
    panel.hidden = true;
    var when = el('p', 'details-when', longDate(event));
    when.appendChild(el('span', null, relativeLabel(event, state.today)));
    panel.appendChild(when);
    if (event.tithi_start) panel.appendChild(tithiList(event));
    panel.appendChild(el('p', null, event.description_short));
    panel.appendChild(el('p', null, event.significance));
    panel.appendChild(actionsFor(event));

    var sources = el('p', 'sources', 'Read more: ');
    event.source_links.forEach(function (url, index) {
      if (index) sources.appendChild(document.createTextNode(', '));
      var link = el('a', null, new URL(url).hostname.replace(/^www\./, ''));
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      sources.appendChild(link);
    });
    panel.appendChild(sources);
    return panel;
  }

  function setOpen(item, open) {
    item.querySelector('.row').setAttribute('aria-expanded', String(open));
    item.querySelector('.details').hidden = !open;
  }

  function itemFor(event) {
    var parts = dateParts(event.date);
    var past = (event.date_end || event.date) < state.today;
    var item = el('li', 'item' + (past ? ' is-past' : '') + (event.major ? ' is-major' : ''));
    item.id = anchorFor(event);

    var row = button('row', null, function () {
      setOpen(item, row.getAttribute('aria-expanded') !== 'true');
    });
    row.dataset.category = event.category;
    row.dataset.date = event.date;
    row.setAttribute('aria-expanded', 'false');
    row.setAttribute('aria-controls', item.id + '-details');

    var day = el('span', 'day');
    day.appendChild(el('b', null, parts.d));
    day.appendChild(document.createTextNode(' '));
    day.appendChild(el('span', null, formatDate(event.date).slice(0, 3)));
    var text = el('span', 'what');
    text.appendChild(el('b', null, event.title));
    text.appendChild(document.createTextNode(' '));
    text.appendChild(el('span', null, subtitle(event)));
    if (event.major) text.appendChild(el('span', 'major-tag', 'Major night'));

    row.appendChild(day);
    row.appendChild(text);
    row.appendChild(moonIcon(event.category));
    item.appendChild(row);
    item.appendChild(detailsFor(event, item.id + '-details'));
    return item;
  }

  function currentEvents() {
    return selectEvents(state.events, { filter: state.filter, year: state.year, today: state.today });
  }

  function countText(count) { return count + (count === 1 ? ' date' : ' dates'); }

  function renderList() {
    var host = byId('dates');
    var all = currentEvents();
    var shown = state.year ? all : all.slice(0, state.limit);
    var month = '';
    var list = null;
    host.textContent = '';

    shown.forEach(function (event) {
      var parts = dateParts(event.date);
      var label = MONTHS_LONG[parts.m - 1] + ' ' + parts.y;
      if (label !== month) {
        month = label;
        host.appendChild(el('h3', 'month', label));
        list = el('ul', 'rows');
        host.appendChild(list);
      }
      list.appendChild(itemFor(event));
    });
    if (!all.length) host.appendChild(el('p', 'empty', 'No dates to show here. Try another filter or year.'));

    byId('list-title').textContent = state.year ? 'Dates in ' + state.year : 'Coming up';
    byId('list-count').textContent = shown.length < all.length
      ? 'Showing ' + shown.length + ' of ' + countText(all.length)
      : countText(all.length);
    byId('more').hidden = shown.length >= all.length;
    byId('download').disabled = !all.length;
    byId('download').textContent = 'Download these ' + countText(all.length);
    Array.prototype.forEach.call(byId('filters').children, function (chip) {
      chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.filter));
    });
    byId('year').value = state.year;
  }

  function showMore() {
    var before = byId('dates').querySelectorAll('.row').length;
    state.limit += PAGE_SIZE;
    renderList();
    byId('dates').querySelectorAll('.row')[before].focus();
  }

  /** Open the date named in a shared link, whatever view it belongs to. */
  function openLinkedDate() {
    var id = location.hash.slice(1);
    var event = state.events.filter(function (e) { return anchorFor(e) === id; })[0];
    if (!event) return;
    state.filter = 'all';
    state.year = (event.date_end || event.date) < state.today ? event.date.slice(0, 4) : '';
    state.limit = Math.max(PAGE_SIZE, currentEvents().indexOf(event) + 1);
    renderList();
    var item = byId(id);
    setOpen(item, true);
    item.scrollIntoView({ block: 'center' });
    item.querySelector('.row').focus({ preventScroll: true });
  }

  /* ---------- boot ---------- */

  function init() {
    byId('filters').addEventListener('click', function (event) {
      var chip = event.target.closest('[data-filter]');
      if (!chip || !state.events.length) return;
      state.filter = chip.dataset.filter;
      state.limit = PAGE_SIZE;
      renderList();
    });
    byId('year').addEventListener('change', function (event) {
      state.year = event.target.value;
      state.limit = PAGE_SIZE;
      renderList();
    });
    byId('more').addEventListener('click', showMore);
    byId('download').addEventListener('click', function () {
      downloadICS(currentEvents(), 'Upasana Calendar', 'upasana-calendar.ics');
      announce('Calendar file downloaded. Open it to add these dates.');
    });
    window.addEventListener('hashchange', openLinkedDate);
    // An installed or long-open page must not keep showing yesterday.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || !state.events.length || state.today === todayIST()) return;
      state.today = todayIST();
      renderNext();
      renderList();
    });
    load();
  }

  function load() {
    fetch('events.json').then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!Array.isArray(data) || !data.length) throw new Error('empty dataset');
      state.events = data;
      var select = byId('year');
      while (select.options.length > 1) select.remove(1);
      data.map(function (e) { return e.date.slice(0, 4); })
        .filter(function (year, index, all) { return all.indexOf(year) === index; })
        .forEach(function (year) { select.appendChild(el('option', null, year)); });
      select.disabled = false;
      renderNext();
      renderList();
      openLinkedDate();
    }).catch(function (err) {
      byId('next-when').textContent = 'Something went wrong';
      byId('next-name').textContent = 'The dates could not load';
      byId('next-what').textContent = 'Check your connection, then try again.';
      byId('next-tithi').textContent = '';
      byId('next-actions').textContent = '';
      byId('next-actions').appendChild(button('btn', 'Try again', load));
      byId('dates').textContent = '';
      console.error('Upasana: failed to load events.json', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
