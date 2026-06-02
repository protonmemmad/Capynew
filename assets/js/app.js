/* Academic calendar — pure client side.
   Loads data/events.json, renders Jalali month grid, highlights
   event days, runs a live countdown to the nearest upcoming event,
   flags anything ≤ 7 days as urgent, lets the user click any day
   to see its events, and keeps theme toggle state.
*/
(function () {
  'use strict';

  // ---------- Persian helpers ----------
  var FA_DIGITS = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  function toFa(n) { return String(n).replace(/\d/g, function (d) { return FA_DIGITS[+d]; }); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  var FA_MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  var FA_DAYS_PERSIAN = ['شنبه','یک‌شنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنج‌شنبه','جمعه'];

  function fmtClock(hh, mm) { return toFa(pad2(hh) + ':' + pad2(mm)); }
  function fmtJalali(o) { return toFa(o.jy + '/' + pad2(o.jm) + '/' + pad2(o.jd)); }

  function fmtDurationDHM(totalSec) {
    if (totalSec < 0) totalSec = 0;
    var d  = Math.floor(totalSec / 86400);
    var h  = Math.floor((totalSec % 86400) / 3600);
    var m  = Math.floor((totalSec % 3600) / 60);
    var s  = totalSec % 60;
    if (d > 0)  return toFa(d) + ' روز و ' + toFa(pad2(h) + ':' + pad2(m) + ':' + pad2(s));
    if (h > 0)  return toFa(pad2(h) + ':' + pad2(m) + ':' + pad2(s));
    return toFa(pad2(m) + ':' + pad2(s));
  }

  function el(tag, props, children) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'class') n.className = props[k];
      else if (k === 'html') n.innerHTML = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2).toLowerCase(), props[k]);
      else n.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      if (typeof c === 'string') n.appendChild(document.createTextNode(c));
      else n.appendChild(c);
    });
    return n;
  }

  // ---------- Theme ----------
  var THEME_KEY = 'academicCalendar.theme';
  var $themeToggle = document.getElementById('themeToggle');
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  function currentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  }
  if ($themeToggle) {
    $themeToggle.addEventListener('click', function () {
      var next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    });
  }

  // ---------- State ----------
  var state = {
    data: null,
    view: null,        // { jy, jm } currently-viewed month
    today: null,       // Jalali today
    selectedKey: null, // 'YYYY/MM/DD' or null
    // preprocessed:
    eventsByKey: {},   // { 'YYYY/MM/DD': [ event, ... ] }
    events: []         // with startDate/endDate JS Date's attached
  };

  // ---------- Normalise events ----------
  function keyFromJalali(jy, jm, jd) { return jy + '/' + pad2(jm) + '/' + pad2(jd); }

  function normaliseEvents(data) {
    var out = [];
    var J = window.Jalali;
    (data.events || []).forEach(function (raw) {
      var from = raw.from ? J.parsePersianDate(raw.from) : (raw.on ? J.parsePersianDate(raw.on) : null);
      var to   = raw.to   ? J.parsePersianDate(raw.to)   : from;
      if (!from || !to) { console.warn('[cal] skipping event, bad date:', raw); return; }
      out.push({
        raw: raw,
        title: raw.title || '—',
        category: raw.category || 'event',
        desc: raw.desc || '',
        link: raw.link || '',
        org: raw.org || '',
        from: from,
        to:   to,
        startDate: J.toJSDate(from.jy, from.jm, from.jd),
        // end is inclusive — stored as next-day midnight for comparisons
        endDate:   J.toJSDate(to.jy,   to.jm,   to.jd),
        isRange:   !!raw.from
      });
    });
    // Sort by start.
    out.sort(function (a, b) { return a.startDate - b.startDate; });
    return out;
  }

  function buildIndex(events) {
    var J = window.Jalali;
    var idx = {};
    events.forEach(function (ev) {
      // Walk every day in [from..to] and push event into that day's bucket.
      var cur = J.toJSDate(ev.from.jy, ev.from.jm, ev.from.jd);
      var end = ev.endDate;
      while (cur <= end) {
        var j = J.fromJSDate(cur);
        var key = keyFromJalali(j.jy, j.jm, j.jd);
        (idx[key] = idx[key] || []).push(ev);
        cur = new Date(cur.getTime() + 86400000);
      }
    });
    return idx;
  }

  // ---------- Find nearest upcoming (or in-progress) event ----------
  function findNearest(events, nowDate) {
    // In-progress takes priority.
    var todayMid = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    var inProg = null;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.startDate <= todayMid && todayMid <= ev.endDate) {
        if (!inProg || ev.startDate > inProg.startDate) inProg = ev;
      }
    }
    if (inProg) return { event: inProg, state: 'in-progress', distanceDays: 0 };
    // Else next future.
    for (var j = 0; j < events.length; j++) {
      if (events[j].startDate > todayMid) {
        var diff = Math.round((events[j].startDate - todayMid) / 86400000);
        return { event: events[j], state: diff === 1 ? 'tomorrow' : 'future', distanceDays: diff };
      }
    }
    return null;
  }

  // ---------- Render calendar grid ----------
  function renderGrid() {
    var J = window.Jalali;
    var $grid = document.getElementById('calGrid');
    $grid.innerHTML = '';
    var view = state.view;
    var mlen = J.monthLen(view.jy, view.jm);
    var firstDate = J.toJSDate(view.jy, view.jm, 1);
    var firstWeekday = (firstDate.getDay() + 1) % 7; // شنبه=0
    // Leading blanks from previous month
    var prevJy = view.jy, prevJm = view.jm - 1;
    if (prevJm < 1) { prevJm = 12; prevJy -= 1; }
    var prevLen = J.monthLen(prevJy, prevJm);

    for (var lead = 0; lead < firstWeekday; lead++) {
      var day = prevLen - firstWeekday + 1 + lead;
      $grid.appendChild(renderDayCell(prevJy, prevJm, day, true));
    }
    // Main days
    for (var d = 1; d <= mlen; d++) {
      $grid.appendChild(renderDayCell(view.jy, view.jm, d, false));
    }
    // Trailing blanks — always fill to multiples of 7 (at least 42 cells = 6 weeks).
    var total = firstWeekday + mlen;
    var trailing = (7 - (total % 7)) % 7;
    if (total + trailing < 42) trailing += 7;
    var nextJy = view.jy, nextJm = view.jm + 1;
    if (nextJm > 12) { nextJm = 1; nextJy += 1; }
    for (var t = 1; t <= trailing; t++) {
      $grid.appendChild(renderDayCell(nextJy, nextJm, t, true));
    }
    // Month title
    document.getElementById('monthTitle').textContent = FA_MONTHS[view.jm - 1] + ' ' + toFa(view.jy);
  }

  function renderDayCell(jy, jm, jd, otherMonth) {
    var J = window.Jalali;
    var key = keyFromJalali(jy, jm, jd);
    var isToday = state.today && state.today.jy === jy && state.today.jm === jm && state.today.jd === jd;
    var isSelected = state.selectedKey === key;
    var date = J.toJSDate(jy, jm, jd);
    var persianWeekday = (date.getDay() + 1) % 7; // 0=شنبه..6=جمعه

    var evs = state.eventsByKey[key] || [];
    var hasEv = evs.length > 0;
    var isHoliday = evs.some(function (ev) { return ev.category === 'holiday'; });
    var urgent = false;
    if (hasEv && state.today) {
      var todayDate = J.toJSDate(state.today.jy, state.today.jm, state.today.jd);
      var diff = Math.round((date - todayDate) / 86400000);
      urgent = diff >= 0 && diff < 7;
    }

    var cls = 'cal-day';
    if (otherMonth) cls += ' is-other-month';
    if (isToday)    cls += ' is-today';
    if (isSelected) cls += ' is-selected';
    if (hasEv)      cls += ' has-events';
    if (urgent && !otherMonth) cls += ' is-urgent-event';
    if (persianWeekday === 6) cls += ' is-friday';
    if (isHoliday && !otherMonth) cls += ' is-holiday';

    var children = [
      el('span', { class: 'cal-day-num' }, [toFa(jd)])
    ];

    if (hasEv && !otherMonth) {
      // Show summary label (hidden on mobile) — up to 1 event title
      children.push(el('span', { class: 'cal-day-label' }, [evs[0].title]));
      // Dots
      var dotWrap = el('span', { class: 'cal-day-dots' });
      var cats = state.data.categories || {};
      var shown = {};
      evs.forEach(function (ev) {
        if (shown[ev.category]) return;
        shown[ev.category] = true;
        var color = (cats[ev.category] && cats[ev.category].color) || 'var(--accent)';
        dotWrap.appendChild(el('span', { class: 'cal-day-dot', style: 'background:' + color }));
      });
      children.push(dotWrap);
    }

    var cell = el('div', { class: cls, 'data-key': key, role: 'button', tabindex: '0' }, children);
    if (!otherMonth) {
      cell.addEventListener('click', function () { onSelectDate(key); });
      cell.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectDate(key); }
      });
    }
    return cell;
  }

  function onSelectDate(key) {
    state.selectedKey = state.selectedKey === key ? null : key;
    renderGrid();
    renderEvents();
  }

  function renderLegend() {
    var $legend = document.getElementById('calLegend');
    $legend.innerHTML = '';
    var cats = state.data.categories || {};
    Object.keys(cats).forEach(function (k) {
      var c = cats[k];
      $legend.appendChild(el('span', { class: 'cal-legend-tag' }, [
        el('span', { class: 'cal-legend-dot', style: 'background:' + c.color }),
        c.label || k
      ]));
    });
  }

  // ---------- Events panel ----------
  function renderEvents() {
    var J = window.Jalali;
    var $title = document.getElementById('eventsTitle');
    var $body  = document.getElementById('eventsBody');
    var $clear = document.getElementById('eventsClear');
    $body.innerHTML = '';

    var todayDate = J.toJSDate(state.today.jy, state.today.jm, state.today.jd);

    if (state.selectedKey) {
      var parts = state.selectedKey.split('/');
      var sj = { jy: +parts[0], jm: +parts[1], jd: +parts[2] };
      var sdate = J.toJSDate(sj.jy, sj.jm, sj.jd);
      var pw = (sdate.getDay() + 1) % 7;
      $title.textContent = 'رویدادهای ' + FA_DAYS_PERSIAN[pw] + ' ' + toFa(sj.jd) + ' ' + FA_MONTHS[sj.jm - 1] + ' ' + toFa(sj.jy);
      $clear.hidden = false;
      var evs = state.eventsByKey[state.selectedKey] || [];
      if (!evs.length) {
        $body.appendChild(el('div', { class: 'events-empty' }, ['در این روز رویدادی ثبت نشده است.']));
      } else {
        evs.forEach(function (ev) { $body.appendChild(renderEventItem(ev, sdate, todayDate)); });
      }
    } else {
      $title.textContent = 'رویدادهای آینده';
      $clear.hidden = true;
      var upcoming = state.events.filter(function (ev) { return ev.endDate >= todayDate; }).slice(0, 8);
      if (!upcoming.length) {
        $body.appendChild(el('div', { class: 'events-empty' }, ['رویداد آینده‌ای ثبت نشده است.']));
      } else {
        upcoming.forEach(function (ev) { $body.appendChild(renderEventItem(ev, null, todayDate)); });
      }
    }
  }

  function renderEventItem(ev, anchorDate, todayDate) {
    var cats = state.data.categories || {};
    var cat = cats[ev.category] || { label: ev.category, color: 'var(--accent)', icon: '•' };
    // Compute distance / state
    var status, diffText, cls = 'event-item';
    if (anchorDate) {
      // Showing selected day — classify relative to selected date
      if (anchorDate.getTime() === todayDate.getTime()) { status = 'today'; diffText = 'امروز'; cls += ' is-today-e'; }
      else if (anchorDate < todayDate) { status = 'past'; diffText = 'گذشته'; cls += ' is-past'; }
      else {
        var d = Math.round((anchorDate - todayDate) / 86400000);
        diffText = toFa(d) + ' روز مانده';
        if (d < 7) cls += ' is-urgent';
      }
    } else {
      // Upcoming list view
      if (ev.startDate <= todayDate && todayDate <= ev.endDate) {
        diffText = 'در حال برگزاری'; cls += ' is-today-e';
      } else if (ev.startDate.getTime() === todayDate.getTime()) {
        diffText = 'امروز'; cls += ' is-today-e';
      } else if (ev.startDate > todayDate) {
        var dd = Math.round((ev.startDate - todayDate) / 86400000);
        diffText = dd === 1 ? 'فردا' : toFa(dd) + ' روز مانده';
        if (dd < 7) cls += ' is-urgent';
      } else {
        diffText = 'گذشته'; cls += ' is-past';
      }
    }

    var children = [
      el('span', { class: 'event-item-icon', style: 'color:' + cat.color }, [cat.icon || '•']),
      el('div', { class: 'event-item-title' }, [ev.title]),
      el('span', { class: 'event-item-distance' }, [diffText]),
      buildMeta(ev, cat)
    ];
    if (ev.desc) {
      children.push(el('div', { class: 'event-item-desc' }, [ev.desc]));
    }
    if (ev.link) {
      children.push(el('a', { class: 'event-item-link', href: ev.link, target: '_blank', rel: 'noopener' }, [ev.link]));
    }
    // Multi-day progress bar for in-progress events
    if (ev.isRange && ev.startDate <= todayDate && todayDate <= ev.endDate) {
      var total = Math.max(1, Math.round((ev.endDate - ev.startDate) / 86400000) + 1);
      var done  = Math.round((todayDate - ev.startDate) / 86400000) + 1;
      var pct   = Math.min(100, Math.max(0, (done / total) * 100));
      var bar = el('div', { class: 'event-item-progress' }, [
        el('div', { class: 'event-item-progress-bar', style: 'width:' + pct + '%' })
      ]);
      children.push(bar);
    }
    return el('div', { class: cls }, children);
  }

  function buildMeta(ev, cat) {
    var J = window.Jalali;
    var parts = [
      el('span', { class: 'event-item-category', style: 'color:' + cat.color + ';border-color:' + cat.color + '; background: color-mix(in srgb, ' + cat.color + ' 10%, transparent)' }, [
        (cat.icon || '•') + ' ' + (cat.label || ev.category)
      ])
    ];
    if (ev.isRange) {
      parts.push(el('span', null, [
        'از ' + fmtJalali(ev.from) + ' تا ' + fmtJalali(ev.to) +
        ' (' + toFa(Math.round((ev.endDate - ev.startDate) / 86400000) + 1) + ' روز)'
      ]));
    } else {
      parts.push(el('span', null, [fmtJalali(ev.from)]));
    }
    if (ev.org) parts.push(el('span', null, ['— ' + ev.org]));
    return el('div', { class: 'event-item-meta' }, parts);
  }

  // ---------- Hero countdown ----------
  function tickHero() {
    if (!state.data) return;
    var now = new Date();
    // day banner
    var $dayText = document.getElementById('dayBannerText');
    var $dayClk  = document.getElementById('dayBannerClock');
    var j = window.Jalali.fromJSDate(now);
    $dayText.textContent = 'امروز ' + FA_DAYS_PERSIAN[j.weekday] + ' ' + toFa(j.jd) + ' ' + FA_MONTHS[j.jm - 1] + ' ' + toFa(j.jy);
    $dayClk.textContent = fmtClock(now.getHours(), now.getMinutes());

    // Update hero calendar visual (today)
    document.getElementById('heroDayNum').textContent  = toFa(state.today.jd);
    document.getElementById('heroMonName').textContent = FA_MONTHS[state.today.jm - 1];

    var $hero = document.getElementById('heroCard');
    var $eye  = document.getElementById('heroEyebrow');
    var $tit  = document.getElementById('heroTitle');
    var $cd   = document.getElementById('heroCountdown');
    var $mt   = document.getElementById('heroMeta');
    $hero.classList.remove('is-urgent', 'is-today', 'is-none');

    var nearest = findNearest(state.events, now);
    if (!nearest) {
      $hero.classList.add('is-none');
      $eye.textContent = 'رویداد آینده‌ای ثبت نشده است';
      $tit.textContent = '';
      $cd.textContent  = '—';
      $mt.textContent  = 'می‌توانید در data/events.json رویداد جدید اضافه کنید.';
      return;
    }

    var ev = nearest.event;
    if (nearest.state === 'in-progress') {
      $hero.classList.add('is-today');
      $eye.textContent = 'در حال برگزاری';
      $tit.textContent = ev.title;
      var leftMs = ev.endDate.getTime() + 86400000 - now.getTime();
      var leftSec = Math.max(0, Math.floor(leftMs / 1000));
      $cd.textContent = 'تا پایان: ' + fmtDurationDHM(leftSec);
      var total = Math.max(1, Math.round((ev.endDate - ev.startDate) / 86400000) + 1);
      var done  = Math.round(
        (new Date(now.getFullYear(), now.getMonth(), now.getDate()) - ev.startDate) / 86400000
      ) + 1;
      $mt.textContent = 'روز ' + toFa(done) + ' از ' + toFa(total) + ' — از ' + fmtJalali(ev.from) + ' تا ' + fmtJalali(ev.to);
    } else {
      var urgent = nearest.distanceDays < 7;
      if (urgent) $hero.classList.add('is-urgent');
      $eye.textContent = urgent ? 'نزدیک — کمتر از یک هفته مانده' : 'رویداد بعدی';
      $tit.textContent = ev.title;
      var diffMs = ev.startDate.getTime() - now.getTime();
      var diffSec = Math.max(0, Math.floor(diffMs / 1000));
      $cd.textContent = fmtDurationDHM(diffSec);
      var whenLabel = fmtJalali(ev.from) + (ev.isRange ? ' تا ' + fmtJalali(ev.to) : '');
      var prefix = nearest.distanceDays === 0 ? 'امروز' :
                   nearest.distanceDays === 1 ? 'فردا' :
                   'تاریخ شروع';
      $mt.textContent = prefix + ' — ' + whenLabel;
    }
  }

  // ---------- Init / wiring ----------
  function init(data) {
    state.data = data;
    if (data.siteTitle)    document.getElementById('siteTitle').textContent = data.siteTitle;
    if (data.siteSubtitle) document.getElementById('siteSubtitle').textContent = data.siteSubtitle;
    if (data.admin && data.admin.telegram) {
      var h = (data.admin.telegram || '').replace(/^@/, '');
      var $f = document.getElementById('footerAdmin');
      $f.href = 'https://t.me/' + encodeURIComponent(h);
      $f.textContent = 'پیشنهاد رویداد (' + data.admin.telegram + ')';
    }

    state.events = normaliseEvents(data);
    state.eventsByKey = buildIndex(state.events);

    // today (Jalali)
    var now = new Date();
    state.today = window.Jalali.fromJSDate(now);
    state.view = { jy: state.today.jy, jm: state.today.jm };

    renderLegend();
    renderGrid();
    renderEvents();
    tickHero();
    setInterval(tickHero, 1000);

    // Nav wiring
    document.getElementById('prevMonth').addEventListener('click', function () {
      state.view.jm -= 1;
      if (state.view.jm < 1) { state.view.jm = 12; state.view.jy -= 1; }
      renderGrid();
    });
    document.getElementById('nextMonth').addEventListener('click', function () {
      state.view.jm += 1;
      if (state.view.jm > 12) { state.view.jm = 1; state.view.jy += 1; }
      renderGrid();
    });
    document.getElementById('todayBtn').addEventListener('click', function () {
      state.view = { jy: state.today.jy, jm: state.today.jm };
      state.selectedKey = null;
      renderGrid();
      renderEvents();
    });
    document.getElementById('eventsClear').addEventListener('click', function () {
      state.selectedKey = null;
      renderGrid();
      renderEvents();
    });
  }

  // ---------- Load ----------
  fetch('data/events.json?ts=' + Date.now(), { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(init)
    .catch(function (err) {
      console.error('[academic-calendar] load failed:', err);
      document.getElementById('heroEyebrow').textContent = 'بارگذاری رویدادها ناموفق بود';
      document.getElementById('heroCountdown').textContent = '—';
      document.getElementById('heroMeta').textContent = String(err && err.message || err);
    });
})();
