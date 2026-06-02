/* Jalali (Persian/Shamsi) ↔ Gregorian conversion.
   Pure JS, no deps. Algorithm by Roozbeh Pournader & Mohammad Toossi,
   widely used (jalaali-js, etc). Accurate for years 1..3100.

   All exposed functions use 1-based months and days.

   Exposes:  window.Jalali = {
     gToJ(gy, gm, gd)   -> { jy, jm, jd }
     jToG(jy, jm, jd)   -> { gy, gm, gd }
     monthLen(jy, jm)   -> 29..31
     isLeap(jy)         -> bool
     diffDays(a, b)     -> integer days between two JS Date objects (midnight-normalised)
     fromJSDate(d)      -> { jy, jm, jd, weekday }  (weekday: 0=شنبه..6=جمعه)
     toJSDate(jy,jm,jd) -> Date at 00:00 local
     parsePersianDate(s)-> {jy,jm,jd} | null   (accepts "1404/11/28" w/ fa or ascii digits)
   }
*/
(function () {
  'use strict';

  function div(a, b) { return ~~(a / b); }

  function jalCal(jy) {
    // Breaks table for leap-year determination.
    var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
                  1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    var bl = breaks.length;
    var gy = jy + 621;
    var leapJ = -14;
    var jp = breaks[0];
    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('Invalid Jalali year ' + jy);
    var jump;
    for (var i = 1; i < bl; i++) {
      var jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div((jump % 33), 4);
      jp = jm;
    }
    var n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(((n % 33) + 3), 4);
    if ((jump % 33) === 4 && (jump - n) === 4) leapJ += 1;
    var leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    var march = 20 + leapJ - leapG;
    if ((jump - n) < 6) n = n - jump + div((jump + 4), 33) * 33;
    var leap = (((n + 1) % 33) - 1) % 4;
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }

  function isLeap(jy) { return jalCal(jy).leap === 0; }

  function monthLen(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isLeap(jy) ? 30 : 29;
  }

  function g2d(gy, gm, gd) {
    // Julian day number calculation.
    var d = div((gy + div((gm - 8), 6) + 100100) * 1461, 4)
          + div((153 * ((gm + 9) % 12) + 2), 5)
          + gd - 34840408;
    d = d - div(div((gy + 100100 + div((gm - 8), 6)), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div((div((4 * jdn + 183187720), 146097) * 3), 4) * 4 - 3908;
    var i = div(((j % 1461)), 4) * 5 + 308;
    var gd = div((i % 153), 5) + 1;
    var gm = (div(i, 153) % 12) + 1;
    var gy = div(j, 1461) - 100100 + div((8 - gm), 6);
    return { gy: gy, gm: gm, gd: gd };
  }

  function j2d(jy, jm, jd) {
    var r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    var gy = d2g(jdn).gy;
    var jy = gy - 621;
    var r = jalCal(jy);
    var jdn1f = g2d(gy, 3, r.march);
    var k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) {
        var jm = 1 + div(k, 31);
        var jd = (k % 31) + 1;
        return { jy: jy, jm: jm, jd: jd };
      } else { k -= 186; }
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    var jm2 = 7 + div(k, 30);
    var jd2 = (k % 30) + 1;
    return { jy: jy, jm: jm2, jd: jd2 };
  }

  function gToJ(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function jToG(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }

  function fromJSDate(d) {
    var j = gToJ(d.getFullYear(), d.getMonth() + 1, d.getDate());
    // JS: Sat=6,Sun=0,Mon=1,...,Fri=5 → Persian: شنبه=0,یک‌شنبه=1,...,جمعه=6
    var w = (d.getDay() + 1) % 7;
    return { jy: j.jy, jm: j.jm, jd: j.jd, weekday: w };
  }
  function toJSDate(jy, jm, jd) {
    var g = jToG(jy, jm, jd);
    return new Date(g.gy, g.gm - 1, g.gd, 0, 0, 0, 0);
  }

  function diffDays(a, b) {
    var ms = 24 * 3600 * 1000;
    var A = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
    var B = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
    return Math.round((B - A) / ms);
  }

  function parsePersianDate(s) {
    if (typeof s !== 'string') return null;
    // Convert Persian / Arabic-Indic digits to ASCII.
    var fa = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
    var ar = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    var ascii = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var k = fa.indexOf(ch);
      if (k >= 0) { ascii += k; continue; }
      k = ar.indexOf(ch);
      if (k >= 0) { ascii += k; continue; }
      ascii += ch;
    }
    // Accept Y/M/D or Y-M-D separators.
    var m = /^\s*(\d{3,4})[\/\-](\d{1,2})[\/\-](\d{1,2})\s*$/.exec(ascii);
    if (!m) return null;
    var jy = +m[1], jm = +m[2], jd = +m[3];
    if (jm < 1 || jm > 12 || jd < 1 || jd > monthLen(jy, jm)) return null;
    return { jy: jy, jm: jm, jd: jd };
  }

  window.Jalali = {
    gToJ: gToJ,
    jToG: jToG,
    monthLen: monthLen,
    isLeap: isLeap,
    diffDays: diffDays,
    fromJSDate: fromJSDate,
    toJSDate: toJSDate,
    parsePersianDate: parsePersianDate
  };
})();
