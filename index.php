<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0f172a">
  <title>تقویم دانشگاه — برنامه آموزشی و رویدادها</title>
  <link rel="preload" href="assets/fonts/Vazirmatn-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="assets/fonts/Vazirmatn-Medium.woff2"  as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="assets/fonts/Vazirmatn-Bold.woff2"    as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="assets/css/style.css?v=3">
  <script>
    (function () {
      try {
        var t = localStorage.getItem('academicCalendar.theme');
        if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
      } catch (_) {}
    })();
  </script>
</head>
<body>
<div class="container">

  <header class="site-header">
    <div class="brand">
      <div class="brand-logo"><img src="assets/img/logo.svg" alt="لوگو"></div>
      <div class="brand-text">
        <div class="title" id="siteTitle">تقویم دانشگاه</div>
        <div class="subtitle" id="siteSubtitle">برنامه آموزشی و رویدادهای تشکل‌ها</div>
      </div>
    </div>
    <div class="header-actions">
      <button id="themeToggle" class="theme-toggle" type="button" aria-label="تغییر تم" title="تغییر تم">
        <svg class="icon-sun"  viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line><line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"></line><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"></line></svg>
        <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
      </button>
    </div>
  </header>

  <!-- Hero: countdown to nearest event -->
  <section class="cal-hero" id="heroCard">
    <div class="cal-hero-scene" aria-hidden="true">
      <svg viewBox="0 0 220 150" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cal-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stop-color="var(--accent)"/>
            <stop offset="100%" stop-color="var(--accent-2)"/>
          </linearGradient>
        </defs>
        <rect x="40" y="26" width="140" height="108" rx="10" fill="url(#cal-grad)" opacity=".95"/>
        <rect x="40" y="26" width="140" height="28"  rx="10" fill="rgba(0,0,0,.18)"/>
        <rect x="40" y="42" width="140" height="12"  fill="rgba(0,0,0,.18)"/>
        <rect x="52" y="18" width="10" height="20" rx="3" fill="#fff"/>
        <rect x="158" y="18" width="10" height="20" rx="3" fill="#fff"/>
        <g fill="rgba(255,255,255,.9)" font-family="Vazirmatn, sans-serif" font-size="13" font-weight="700" text-anchor="middle" class="cal-hero-day">
          <text x="110" y="44">روز</text>
        </g>
        <g fill="#fff" font-family="Vazirmatn, sans-serif" text-anchor="middle">
          <text id="heroDayNum" x="110" y="100" font-size="36" font-weight="700">—</text>
          <text id="heroMonName" x="110" y="122" font-size="14" opacity=".92">—</text>
        </g>
      </svg>
    </div>
    <div class="cal-hero-info">
      <div class="cal-hero-eyebrow" id="heroEyebrow">در حال بارگذاری…</div>
      <div class="cal-hero-title"   id="heroTitle"></div>
      <div class="cal-hero-countdown" id="heroCountdown">—</div>
      <div class="cal-hero-meta"    id="heroMeta"></div>
    </div>
  </section>

  <!-- Today banner -->
  <div class="day-banner" id="dayBanner">
    <span class="day-banner-icon">📅</span>
    <span class="day-banner-text" id="dayBannerText">…</span>
    <span class="day-banner-clock" id="dayBannerClock">--:--</span>
  </div>

  <!-- Calendar grid card -->
  <section class="cal-card">
    <div class="cal-card-header">
      <div class="cal-nav">
        <button type="button" class="cal-nav-btn" id="prevMonth" aria-label="ماه قبل">›</button>
        <div class="cal-nav-title" id="monthTitle">—</div>
        <button type="button" class="cal-nav-btn" id="nextMonth" aria-label="ماه بعد">‹</button>
      </div>
      <button type="button" class="cal-today-btn" id="todayBtn">ماه جاری</button>
    </div>
    <div class="cal-grid-wrap">
      <div class="cal-weekdays">
        <div><span class="wd-long">شنبه</span><span class="wd-short">ش</span></div>
        <div><span class="wd-long">یک‌شنبه</span><span class="wd-short">ی</span></div>
        <div><span class="wd-long">دوشنبه</span><span class="wd-short">د</span></div>
        <div><span class="wd-long">سه‌شنبه</span><span class="wd-short">س</span></div>
        <div><span class="wd-long">چهارشنبه</span><span class="wd-short">چ</span></div>
        <div><span class="wd-long">پنج‌شنبه</span><span class="wd-short">پ</span></div>
        <div class="is-friday"><span class="wd-long">جمعه</span><span class="wd-short">ج</span></div>
      </div>
      <div class="cal-grid" id="calGrid"></div>
    </div>
    <div class="cal-legend" id="calLegend"></div>
  </section>

  <!-- Events panel (selected day OR upcoming list) -->
  <section class="events-panel">
    <div class="events-panel-header">
      <div class="events-panel-title" id="eventsTitle">رویدادهای آینده</div>
      <button type="button" class="events-clear-btn" id="eventsClear" hidden>بستن</button>
    </div>
    <div class="events-panel-body" id="eventsBody">—</div>
  </section>

  <footer class="site-footer">
    © 2026 — تمامی حقوق برای <strong>امور دانشجویی</strong> محفوظ است. |
    <a id="footerAdmin" href="#" target="_blank" rel="noopener">پیشنهاد رویداد</a>
  </footer>
</div>

<script src="assets/js/jalali.js?v=1"></script>
<script src="assets/js/app.js?v=2" defer></script>
</body>
</html>
