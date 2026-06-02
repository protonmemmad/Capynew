/* eslint-disable no-var */
/*
 * adminpannel/js/admin.js
 *
 * Single-file vanilla-JS SPA for the admin panel. No build step, no deps.
 * Boots from window.__ADMIN (csrf, authenticated flag, current user).
 *
 * Layout:
 *   - Persian helpers
 *   - DOM helpers (el / mount)
 *   - API client + toast / modal infra
 *   - Login screen
 *   - App shell (header + tabs)
 *   - Tabs: events, categories, settings, admins
 *   - Modals: event form, category form, password change, confirm
 *   - Jalali date picker (popup)
 *
 * The full events.json + admin list is fetched once on boot and refreshed
 * after every successful mutation, so the visible state always matches the
 * server.
 */
(function () {
  'use strict';

  // ============================================================
  // Persian helpers (mirrors the patterns used in assets/js/app.js)
  // ============================================================
  var FA_DIGITS = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  var FA_MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  var FA_DAYS_SHORT = ['ش','ی','د','س','چ','پ','ج'];
  function toFa(s) { return String(s).replace(/\d/g, function (d) { return FA_DIGITS[+d]; }); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function toAsciiDigits(s) {
    if (typeof s !== 'string') return s;
    var ar = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var k = FA_DIGITS.indexOf(ch);
      if (k >= 0) { out += k; continue; }
      k = ar.indexOf(ch);
      if (k >= 0) { out += k; continue; }
      out += ch;
    }
    return out;
  }
  function fmtJalaliKey(d) { // d = { jy, jm, jd }
    return d.jy + '/' + pad2(d.jm) + '/' + pad2(d.jd);
  }
  function fmtJalaliFa(s) {
    if (!s) return '';
    return toFa(s);
  }

  // ============================================================
  // DOM helpers
  // ============================================================
  function el(tag, props, children) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k === 'dataset' && typeof v === 'object') Object.assign(n.dataset, v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'autofocus') {
        if (v) n.setAttribute(k, '');
        n[k] = !!v;
      }
      else n.setAttribute(k, v);
    });
    (children || []).forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) {
        c.forEach(function (cc) {
          if (cc == null || cc === false) return;
          n.appendChild(typeof cc === 'string' ? document.createTextNode(cc) : cc);
        });
      } else if (typeof c === 'string' || typeof c === 'number') {
        n.appendChild(document.createTextNode(String(c)));
      } else {
        n.appendChild(c);
      }
    });
    return n;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }
  function mount(node, children) {
    clear(node);
    (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c) node.appendChild(c);
    });
  }

  // ============================================================
  // Inline SVG icons
  // ============================================================
  var ICONS = {
    plus:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    edit:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
    trash:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path></svg>',
    key:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="15" r="4"></circle><path d="M21 3l-9.5 9.5"></path><path d="M17 7l3 3"></path><path d="M15 9l3 3"></path></svg>',
    cal:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
    close:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
    logout:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>',
    sun:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line><line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"></line><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"></line></svg>',
    moon:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>',
    check:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>',
    external:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>',
    user:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'
  };
  function iconBtn(name) {
    var b = el('button', { type: 'button', class: 'btn btn-icon btn-ghost' });
    b.innerHTML = ICONS[name] || '';
    return b;
  }
  function iconSpan(name) {
    var s = el('span', { 'aria-hidden': 'true' });
    s.style.display = 'inline-grid';
    s.style.placeItems = 'center';
    s.style.width = '16px';
    s.style.height = '16px';
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  // ============================================================
  // Theme toggle
  // ============================================================
  var THEME_KEY = 'academicCalendar.theme';
  function getCurrentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  function makeThemeToggleBtn(extraClass) {
    var btn = el('button', {
      type: 'button',
      class: 'btn btn-icon btn-ghost' + (extraClass ? ' ' + extraClass : ''),
      'aria-label': 'تغییر تم',
      title: 'تغییر تم',
      onclick: function () {
        var next = getCurrentTheme() === 'light' ? 'dark' : 'light';
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
        // Swap icon
        btn.innerHTML = getCurrentTheme() === 'light' ? ICONS.moon : ICONS.sun;
      }
    });
    btn.innerHTML = getCurrentTheme() === 'light' ? ICONS.moon : ICONS.sun;
    return btn;
  }

  // ============================================================
  // Toast
  // ============================================================
  var toastHost = null;
  function showToast(message, type) {
    if (!toastHost) toastHost = document.getElementById('adminToastHost');
    if (!toastHost) return;
    var t = el('div', { class: 'toast ' + (type === 'error' ? 'is-error' : type === 'success' ? 'is-success' : '') }, [
      el('span', { class: 'toast-icon', html: type === 'error' ? '!' : type === 'success' ? ICONS.check : 'i' }),
      el('div', { class: 'toast-msg' }, [message])
    ]);
    toastHost.appendChild(t);
    setTimeout(function () {
      t.classList.add('is-leaving');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 250);
    }, type === 'error' ? 4500 : 2800);
  }

  // ============================================================
  // Modal
  // ============================================================
  var modalHost = null;
  var modalEscapeHandler = null;
  function openModal(opts) {
    if (!modalHost) modalHost = document.getElementById('adminModalHost');
    if (!modalHost) return;

    var body = el('div', { class: 'modal-body' });
    var footer = el('div', { class: 'modal-footer' });
    var card = el('div', { class: 'modal-card' + (opts.narrow ? ' is-narrow' : '') }, [
      el('div', { class: 'modal-header' }, [
        el('div', { class: 'modal-title' }, [opts.title || '']),
        el('button', {
          class: 'modal-close', type: 'button', 'aria-label': 'بستن',
          html: ICONS.close,
          onclick: close
        })
      ]),
      body,
      footer
    ]);
    var overlay = el('div', { class: 'modal-overlay', onclick: function (e) {
      if (e.target === overlay && opts.dismissOnOverlay !== false) close();
    }}, [card]);

    clear(modalHost);
    modalHost.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    if (opts.body) {
      if (typeof opts.body === 'function') opts.body(body);
      else if (opts.body instanceof Node) body.appendChild(opts.body);
    }

    if (opts.footer) {
      if (typeof opts.footer === 'function') opts.footer(footer, close);
      else if (Array.isArray(opts.footer)) opts.footer.forEach(function (n) { footer.appendChild(n); });
    } else {
      footer.parentNode.removeChild(footer);
    }

    modalEscapeHandler = function (e) {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', modalEscapeHandler);

    function close() {
      if (modalEscapeHandler) {
        document.removeEventListener('keydown', modalEscapeHandler);
        modalEscapeHandler = null;
      }
      clear(modalHost);
      document.body.style.overflow = '';
      if (typeof opts.onClose === 'function') opts.onClose();
    }
    return { close: close, card: card, body: body };
  }
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var modal = openModal({
        title: opts.title || 'تأیید',
        narrow: true,
        body: function (b) {
          b.appendChild(el('div', { class: 'form-row' }, [
            el('div', { style: { fontSize: '14px', lineHeight: '1.8', color: 'var(--text)' } }, [opts.message || ''])
          ]));
        },
        footer: function (f, close) {
          f.appendChild(el('button', {
            class: 'btn',
            onclick: function () { close(); resolve(false); }
          }, [opts.cancelText || 'انصراف']));
          f.appendChild(el('button', {
            class: 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary'),
            onclick: function () { close(); resolve(true); }
          }, [opts.confirmText || 'تأیید']));
        },
        onClose: function () { resolve(false); }
      });
      // noop on modal var
      void modal;
    });
  }

  // ============================================================
  // API client
  // ============================================================
  var STATE = {
    csrf: window.__ADMIN.csrf || '',
    authenticated: !!window.__ADMIN.authenticated,
    currentUser: window.__ADMIN.currentUser || null,
    data: null,                // events.json content
    admins: [],
    activeTab: 'events',
    // Events filter / search
    eventFilter: { search: '', category: '__all__', year: '__all__', status: '__all__' }
  };

  function api(action, body, opts) {
    opts = opts || {};
    var method = opts.method || (body !== undefined ? 'POST' : 'GET');
    var url = window.__ADMIN.apiUrl + '?action=' + encodeURIComponent(action);
    var headers = { 'Accept': 'application/json' };
    if (STATE.csrf) headers['X-CSRF-Token'] = STATE.csrf;
    var init = { method: method, credentials: 'same-origin', headers: headers, cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return fetch(url, init).then(function (r) {
      return r.json().then(function (j) { j.__status = r.status; return j; }, function () {
        return { ok: false, error: 'bad_response', __status: r.status };
      });
    });
  }

  function describeApiError(err, fallback) {
    var map = {
      auth_required:      'برای ادامه باید وارد شوید.',
      invalid_credentials:'نام کاربری یا گذرواژه اشتباه است.',
      missing_credentials:'نام کاربری و گذرواژه را وارد کنید.',
      invalid_csrf:       'نشانه امنیتی نامعتبر است. صفحه را تازه کنید.',
      method_not_allowed: 'این درخواست در سرور پذیرفته نشد.',
      save_failed:        'ذخیره‌سازی روی سرور انجام نشد. دسترسی فایل را بررسی کنید.',
      bad_event_date:     'تاریخ رویداد معتبر نیست.',
      bad_event_dates:    'بازه تاریخی رویداد معتبر نیست.',
      event_missing_date: 'برای رویداد یک تاریخ تعیین کنید.',
      event_missing_title:'عنوان رویداد را وارد کنید.',
      invalid_category:   'دسته‌بندی انتخاب‌شده نامعتبر است.',
      missing_events:     'لیست رویدادها معتبر نیست.',
      missing_categories: 'لیست دسته‌بندی‌ها معتبر نیست.',
      invalid_category_key:'کلید دسته‌بندی فقط می‌تواند حروف انگلیسی، عدد، _ و - باشد (شروع با حرف).',
      duplicate_category_key:'کلید دسته‌بندی تکراری است.',
      invalid_color:      'کد رنگ معتبر نیست. مثال: #ef4444',
      category_in_use:    'این دسته‌بندی توسط رویدادهای موجود استفاده می‌شود و قابل حذف نیست.',
      invalid_link:       'لینک معتبر نیست (با http:// یا https:// شروع شود).',
      invalid_username:   'نام کاربری باید ۳ تا ۳۲ کاراکتر و فقط حروف انگلیسی/عدد/._- باشد.',
      weak_password:      'گذرواژه باید حداقل ۸ کاراکتر باشد.',
      username_taken:     'این نام کاربری قبلاً ثبت شده است.',
      last_admin:         'آخرین ادمین را نمی‌توان حذف کرد.',
      cannot_delete_self: 'حساب جاری را نمی‌توانید حذف کنید.',
      not_found:          'مورد درخواست‌شده پیدا نشد.',
      wrong_old_password: 'گذرواژه فعلی صحیح نیست.',
      invalid_input:      'ورودی‌ها معتبر نیستند.',
      bad_semester_from:  'تاریخ شروع نیمسال نامعتبر است.',
      bad_semester_to:    'تاریخ پایان نیمسال نامعتبر است.'
    };
    return map[err] || fallback || ('خطا: ' + (err || 'نامشخص'));
  }

  // ============================================================
  // Login screen
  // ============================================================
  function renderLogin(opts) {
    opts = opts || {};
    var root = document.getElementById('adminRoot');
    document.body.classList.add('is-login-mode');

    var userInput, passInput, errorBox, submitBtn;

    var card = el('div', { class: 'login-card' }, [
      el('div', { class: 'login-logo' }, [
        el('img', { src: '../assets/img/logo.svg', alt: 'لوگو', onerror: function(){ this.style.display='none'; } })
      ]),
      el('div', { class: 'login-title' }, ['پنل ادمین تقویم']),
      el('div', { class: 'login-subtitle' }, ['برای ادامه وارد شوید']),

      (errorBox = el('div', { class: 'login-error', style: { display: 'none' } })),

      el('form', { class: 'login-form', onsubmit: function (e) { e.preventDefault(); doLogin(); } }, [
        el('div', { class: 'form-row' }, [
          el('label', { class: 'form-label' }, ['نام کاربری']),
          (userInput = el('input', {
            class: 'form-input', name: 'username', type: 'text',
            autocomplete: 'username',
            autofocus: true,
            placeholder: 'admin'
          }))
        ]),
        el('div', { class: 'form-row' }, [
          el('label', { class: 'form-label' }, ['گذرواژه']),
          (passInput = el('input', {
            class: 'form-input', name: 'password', type: 'password',
            autocomplete: 'current-password',
            placeholder: '••••••••'
          }))
        ]),
        el('div', { class: 'login-actions' }, [
          (submitBtn = el('button', { type: 'submit', class: 'btn btn-primary' }, ['ورود']))
        ])
      ]),
      opts.showHint !== false ? el('div', { class: 'login-hint' }, [
        'اگر برای اولین بار است وارد می‌شوید، با نام کاربری ',
        el('code', null, ['admin']),
        ' و گذرواژه ',
        el('code', null, ['admin123']),
        ' وارد شوید و سپس از بخش «مدیران» گذرواژه را تغییر دهید.'
      ]) : null
    ]);

    var themeBtn = makeThemeToggleBtn('login-theme-toggle');

    mount(root, el('div', { class: 'login-wrap' }, [themeBtn, card]));

    function showErr(msg) {
      if (!msg) { errorBox.style.display = 'none'; errorBox.textContent = ''; return; }
      errorBox.textContent = msg;
      errorBox.style.display = '';
    }

    function doLogin() {
      var username = (userInput.value || '').trim();
      var password = passInput.value || '';
      if (!username || !password) {
        showErr('نام کاربری و گذرواژه را وارد کنید.');
        return;
      }
      showErr('');
      submitBtn.classList.add('is-loading');
      submitBtn.disabled = true;
      api('login', { username: username, password: password }).then(function (res) {
        submitBtn.classList.remove('is-loading');
        submitBtn.disabled = false;
        if (res.ok) {
          STATE.csrf = res.csrf || STATE.csrf;
          STATE.authenticated = true;
          STATE.currentUser = (res.user && res.user.username) || username;
          document.body.classList.remove('is-login-mode');
          loadDataAndRender();
        } else {
          showErr(describeApiError(res.error, 'ورود ناموفق بود.'));
        }
      }).catch(function () {
        submitBtn.classList.remove('is-loading');
        submitBtn.disabled = false;
        showErr('ارتباط با سرور برقرار نشد.');
      });
    }
  }

  // ============================================================
  // Data loading
  // ============================================================
  function loadDataAndRender() {
    var root = document.getElementById('adminRoot');
    mount(root, el('div', { class: 'admin-bootstrap-loader' }, [
      el('div', { class: 'admin-bootstrap-dot' }),
      el('div', { class: 'admin-bootstrap-text' }, ['در حال بارگذاری داده‌ها…'])
    ]));
    return api('data').then(function (res) {
      if (!res.ok) {
        if (res.error === 'auth_required') {
          STATE.authenticated = false;
          renderLogin({ showHint: true });
          return;
        }
        showToast(describeApiError(res.error, 'بارگذاری ناموفق بود.'), 'error');
        return;
      }
      STATE.data = res.data;
      STATE.admins = res.admins || [];
      STATE.currentUser = res.currentUser || STATE.currentUser;
      renderApp();
    }).catch(function () {
      showToast('ارتباط با سرور برقرار نشد.', 'error');
    });
  }

  function refreshData() {
    return api('data').then(function (res) {
      if (res.ok) {
        STATE.data = res.data;
        STATE.admins = res.admins || [];
      }
    });
  }

  // ============================================================
  // App shell
  // ============================================================
  function renderApp() {
    var root = document.getElementById('adminRoot');
    document.body.classList.remove('is-login-mode');
    var me = (STATE.admins || []).filter(function (a) { return a.username === STATE.currentUser; })[0];
    var isDefaultCreds = me && me.is_default;

    var tabsRow = el('div', { class: 'admin-tabs' }, [
      tabButton('events',     'رویدادها',     (STATE.data && STATE.data.events ? STATE.data.events.length : 0)),
      tabButton('categories', 'دسته‌بندی‌ها',  Object.keys(STATE.data && STATE.data.categories || {}).length),
      tabButton('settings',   'تنظیمات سایت', null),
      tabButton('admins',     'مدیران',       STATE.admins.length)
    ]);

    var content = el('div', { id: 'adminTabContent' });

    var shell = el('div', { class: 'admin-shell' }, [
      // Header
      el('div', { class: 'admin-header' }, [
        el('div', { class: 'admin-header-brand' }, [
          el('div', { class: 'admin-header-logo' }, [
            el('img', { src: '../assets/img/logo.svg', alt: 'لوگو',
              onerror: function () { this.style.display = 'none'; }
            })
          ]),
          el('div', { class: 'admin-header-text' }, [
            el('div', { class: 'admin-header-title' }, ['پنل ادمین — ' + (STATE.data && STATE.data.siteTitle || 'تقویم دانشگاه')]),
            el('div', { class: 'admin-header-sub' }, ['ویرایش رویدادها، دسته‌بندی‌ها و تنظیمات'])
          ])
        ]),
        el('div', { class: 'admin-header-actions' }, [
          el('a', {
            class: 'btn btn-ghost btn-sm',
            href: '../',
            target: '_blank',
            rel: 'noopener',
            title: 'مشاهده تقویم'
          }, [iconSpan('external'), 'مشاهده سایت']),
          el('div', { class: 'admin-user-chip' }, [
            el('span', { class: 'avatar' }, [(STATE.currentUser || '?').charAt(0)]),
            el('span', null, [STATE.currentUser])
          ]),
          makeThemeToggleBtn(),
          el('button', {
            type: 'button',
            class: 'btn btn-icon btn-ghost',
            title: 'خروج',
            'aria-label': 'خروج',
            onclick: doLogout
          }, [el('span', { html: ICONS.logout, style: { display: 'inline-grid', placeItems: 'center', width: '18px', height: '18px' } })])
        ])
      ]),

      // Default-credentials banner
      isDefaultCreds ? el('div', { class: 'admin-default-banner' }, [
        el('span', { class: 'icon' }, ['⚠️']),
        el('div', null, ['برای امنیت بیشتر، گذرواژه پیش‌فرض حساب جاری را تغییر دهید.']),
        el('button', {
          class: 'btn btn-sm btn-primary',
          onclick: function () { openChangePasswordModal(STATE.currentUser, true); }
        }, ['تغییر گذرواژه'])
      ]) : null,

      tabsRow,
      content
    ]);
    mount(root, shell);
    renderActiveTab();
  }

  function tabButton(key, label, count) {
    return el('button', {
      type: 'button',
      class: 'admin-tab' + (STATE.activeTab === key ? ' is-active' : ''),
      onclick: function () {
        STATE.activeTab = key;
        renderApp(); // re-render so tab counts also update
      }
    }, [
      label,
      (count != null) ? el('span', { class: 'count' }, [toFa(String(count))]) : null
    ]);
  }

  function renderActiveTab() {
    var content = document.getElementById('adminTabContent');
    if (!content) return;
    clear(content);
    var nodes;
    if (STATE.activeTab === 'events')        nodes = renderEventsTab();
    else if (STATE.activeTab === 'categories')nodes = renderCategoriesTab();
    else if (STATE.activeTab === 'settings')  nodes = renderSettingsTab();
    else if (STATE.activeTab === 'admins')    nodes = renderAdminsTab();
    (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { if (n) content.appendChild(n); });
  }

  function doLogout() {
    api('logout', {}).then(function () {
      STATE.authenticated = false;
      STATE.data = null;
      STATE.admins = [];
      STATE.csrf = '';
      renderLogin({ showHint: false });
    });
  }

  // ============================================================
  // Events tab
  // ============================================================
  function renderEventsTab() {
    var data = STATE.data || {};
    var events = (data.events || []).slice();
    var categories = data.categories || {};

    // Build a list of years that appear, plus the current view year.
    var years = {};
    events.forEach(function (ev) {
      var d = (ev.on || ev.from || '').split('/')[0];
      if (d) years[d] = true;
    });
    var yearOptions = Object.keys(years).sort();

    // Apply filters
    var f = STATE.eventFilter;
    var filtered = events.map(function (ev, idx) { return { ev: ev, idx: idx }; }).filter(function (p) {
      var ev = p.ev;
      if (f.category !== '__all__' && ev.category !== f.category) return false;
      if (f.year !== '__all__') {
        var y = (ev.on || ev.from || '').split('/')[0];
        if (y !== f.year) return false;
      }
      if (f.search) {
        var s = f.search.toLowerCase();
        var hay = [ev.title || '', ev.desc || '', ev.org || ''].join(' ').toLowerCase();
        if (hay.indexOf(s) === -1) return false;
      }
      if (f.status !== '__all__' && window.Jalali) {
        var todayJ = window.Jalali.fromJSDate(new Date());
        var todayKey = todayJ.jy + '/' + pad2(todayJ.jm) + '/' + pad2(todayJ.jd);
        var endKey = ev.to || ev.on;
        var startKey = ev.from || ev.on;
        if (f.status === 'past' && endKey && endKey >= todayKey) return false;
        if (f.status === 'upcoming' && (!startKey || startKey < todayKey)) return false;
        if (f.status === 'in-progress') {
          if (!startKey || !endKey || startKey > todayKey || endKey < todayKey) return false;
        }
      }
      return true;
    });

    // Sort by start date asc
    filtered.sort(function (a, b) {
      var ak = a.ev.from || a.ev.on || '9999/12/31';
      var bk = b.ev.from || b.ev.on || '9999/12/31';
      return ak < bk ? -1 : ak > bk ? 1 : 0;
    });

    var listNode;

    var section = el('div', { class: 'admin-section' }, [
      el('div', { class: 'admin-section-header' }, [
        el('div', { class: 'admin-section-title' }, [
          'لیست رویدادها',
          el('span', { class: 'admin-section-sub' }, ['افزودن، ویرایش و حذف رویدادهای تقویم'])
        ]),
        el('button', {
          class: 'btn btn-primary btn-sm',
          onclick: function () { openEventModal(null); }
        }, [iconSpan('plus'), 'افزودن رویداد'])
      ]),

      // Toolbar
      el('div', { class: 'admin-toolbar' }, [
        el('div', { class: 'toolbar-search' }, [
          el('input', {
            class: 'form-input',
            type: 'search',
            placeholder: 'جستجو در عنوان، توضیحات و تشکل…',
            value: f.search,
            oninput: function () {
              f.search = this.value || '';
              renderActiveTab();
            }
          })
        ]),
        catFilterSelect(categories, f.category, function (v) { f.category = v; renderActiveTab(); }),
        yearFilterSelect(yearOptions, f.year, function (v) { f.year = v; renderActiveTab(); }),
        statusFilterSelect(f.status, function (v) { f.status = v; renderActiveTab(); }),
        el('button', {
          class: 'btn btn-ghost btn-sm',
          onclick: function () {
            STATE.eventFilter = { search: '', category: '__all__', year: '__all__', status: '__all__' };
            renderActiveTab();
          }
        }, ['پاک‌کردن فیلتر'])
      ]),

      el('div', { class: 'admin-section-body' }, [
        (listNode = el('div', { class: 'admin-list' }))
      ])
    ]);

    if (!filtered.length) {
      listNode.appendChild(el('div', { class: 'admin-list-empty' }, [
        el('span', { class: 'icon' }, ['🗓']),
        events.length === 0 ? 'هنوز رویدادی ثبت نشده است.' : 'با این فیلتر چیزی پیدا نشد.',
        events.length === 0 ? el('div', { style: { marginTop: '10px' } }, [
          el('button', { class: 'btn btn-primary btn-sm', onclick: function () { openEventModal(null); } }, ['افزودن اولین رویداد'])
        ]) : null
      ]));
    } else {
      filtered.forEach(function (p) {
        listNode.appendChild(buildEventRow(p.ev, p.idx, categories));
      });
    }

    return [section];
  }

  function buildEventRow(ev, idx, categories) {
    var cat = categories[ev.category] || { label: ev.category, color: '#3b82f6', icon: '•' };
    var dateText;
    if (ev.from && ev.to) {
      dateText = 'از ' + toFa(ev.from) + ' تا ' + toFa(ev.to);
    } else {
      dateText = toFa(ev.on || '—');
    }
    return el('div', { class: 'event-row' }, [
      el('div', {
        class: 'event-icon',
        style: { color: cat.color, borderColor: cat.color, background: 'color-mix(in srgb, ' + cat.color + ' 10%, var(--panel))' }
      }, [cat.icon || '•']),
      el('div', { class: 'event-main' }, [
        el('div', { class: 'event-title' }, [ev.title || '—']),
        el('div', { class: 'event-meta' }, [
          el('span', {
            class: 'badge-cat',
            style: {
              color: cat.color, borderColor: cat.color, border: '1px solid', padding: '1px 8px',
              background: 'color-mix(in srgb, ' + cat.color + ' 10%, transparent)'
            }
          }, [(cat.icon || '') + ' ' + (cat.label || ev.category)]),
          el('span', null, [dateText]),
          ev.org ? el('span', null, ['— ' + ev.org]) : null
        ])
      ]),
      el('div', { class: 'event-actions' }, [
        (function () {
          var b = el('button', {
            class: 'btn btn-icon btn-ghost', type: 'button',
            title: 'ویرایش',
            onclick: function () { openEventModal(idx); }
          });
          b.innerHTML = ICONS.edit;
          return b;
        })(),
        (function () {
          var b = el('button', {
            class: 'btn btn-icon btn-ghost', type: 'button',
            title: 'حذف',
            onclick: function () { deleteEvent(idx); }
          });
          b.innerHTML = ICONS.trash;
          b.classList.add('btn-danger');
          return b;
        })()
      ])
    ]);
  }

  function catFilterSelect(categories, value, onchange) {
    var sel = el('select', { class: 'form-select', onchange: function () { onchange(this.value); } });
    sel.appendChild(el('option', { value: '__all__' }, ['همه دسته‌ها']));
    Object.keys(categories).forEach(function (k) {
      var c = categories[k];
      sel.appendChild(el('option', { value: k }, [(c.icon || '') + ' ' + (c.label || k)]));
    });
    sel.value = value;
    return sel;
  }
  function yearFilterSelect(years, value, onchange) {
    var sel = el('select', { class: 'form-select', onchange: function () { onchange(this.value); } });
    sel.appendChild(el('option', { value: '__all__' }, ['همه سال‌ها']));
    years.forEach(function (y) {
      sel.appendChild(el('option', { value: y }, [toFa(y)]));
    });
    sel.value = value;
    return sel;
  }
  function statusFilterSelect(value, onchange) {
    var opts = [
      ['__all__',     'همه وضعیت‌ها'],
      ['upcoming',    'آینده'],
      ['in-progress', 'در حال برگزاری'],
      ['past',        'گذشته']
    ];
    var sel = el('select', { class: 'form-select', onchange: function () { onchange(this.value); } });
    opts.forEach(function (o) { sel.appendChild(el('option', { value: o[0] }, [o[1]])); });
    sel.value = value;
    return sel;
  }

  // ----- Event modal (add/edit) -----
  function openEventModal(idx) {
    var data = STATE.data || {};
    var categories = data.categories || {};
    var catKeys = Object.keys(categories);
    if (!catKeys.length) {
      showToast('ابتدا یک دسته‌بندی بسازید.', 'error');
      STATE.activeTab = 'categories';
      renderApp();
      return;
    }

    var isEdit = idx != null;
    var original = isEdit ? (data.events[idx] || {}) : {};
    var modelDraft = {
      title:    original.title || '',
      category: original.category || catKeys[0],
      isRange:  !!(original.from && original.to),
      on:       original.on || '',
      from:     original.from || '',
      to:       original.to || '',
      desc:     original.desc || '',
      org:      original.org || '',
      link:     original.link || ''
    };

    var titleInput, catSelect, descInput, orgInput, linkInput;
    var rangeToggle, onRow, fromRow, toRow, onInput, fromInput, toInput;

    var modal = openModal({
      title: isEdit ? 'ویرایش رویداد' : 'افزودن رویداد جدید',
      body: function (body) {
        var form = el('div', { class: 'form-grid' }, [
          // Title (full width)
          el('div', { class: 'form-row full' }, [
            el('label', { class: 'form-label' }, ['عنوان رویداد']),
            (titleInput = el('input', {
              class: 'form-input', type: 'text',
              value: modelDraft.title, placeholder: 'مثلاً: شروع کلاس‌ها', maxlength: '300'
            }))
          ]),
          // Category
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['دسته‌بندی']),
            (catSelect = (function () {
              var s = el('select', { class: 'form-select' });
              catKeys.forEach(function (k) {
                var c = categories[k];
                s.appendChild(el('option', { value: k }, [(c.icon || '') + ' ' + (c.label || k)]));
              });
              s.value = modelDraft.category;
              return s;
            })())
          ]),
          // Range toggle
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['نوع تاریخ']),
            el('label', { class: 'form-toggle' }, [
              (rangeToggle = el('input', { type: 'checkbox', checked: modelDraft.isRange, onchange: updateDateFields })),
              el('span', null, ['بازه چند روزه'])
            ])
          ]),
          // Single-day date
          (onRow = el('div', { class: 'form-row full' }, [
            el('label', { class: 'form-label' }, [
              'تاریخ',
              el('span', { class: 'form-label-hint' }, ['(YYYY/MM/DD شمسی)'])
            ]),
            dateInput(modelDraft.on, function (v) { modelDraft.on = v; }, function (i) { onInput = i; })
          ])),
          (fromRow = el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'از تاریخ',
              el('span', { class: 'form-label-hint' }, ['شامل']),
            ]),
            dateInput(modelDraft.from, function (v) { modelDraft.from = v; }, function (i) { fromInput = i; })
          ])),
          (toRow = el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'تا تاریخ',
              el('span', { class: 'form-label-hint' }, ['شامل']),
            ]),
            dateInput(modelDraft.to, function (v) { modelDraft.to = v; }, function (i) { toInput = i; })
          ])),
          // Description
          el('div', { class: 'form-row full' }, [
            el('label', { class: 'form-label' }, ['توضیحات (اختیاری)']),
            (descInput = el('textarea', {
              class: 'form-textarea', rows: '2', maxlength: '1000', placeholder: 'توضیحات کوتاه…'
            })),
          ]),
          // Org
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'تشکل/برگزارکننده',
              el('span', { class: 'form-label-hint' }, ['(اختیاری)'])
            ]),
            (orgInput = el('input', {
              class: 'form-input', type: 'text', value: modelDraft.org, maxlength: '200', placeholder: 'مثلاً: انجمن اسلامی'
            }))
          ]),
          // Link
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'لینک',
              el('span', { class: 'form-label-hint' }, ['(اختیاری، با https:// شروع شود)'])
            ]),
            (linkInput = el('input', {
              class: 'form-input', type: 'url', value: modelDraft.link, maxlength: '500', placeholder: 'https://...', dir: 'ltr'
            }))
          ])
        ]);
        descInput.value = modelDraft.desc;
        body.appendChild(form);
        updateDateFields();
      },
      footer: function (footer, close) {
        footer.appendChild(el('button', { class: 'btn', onclick: close }, ['انصراف']));
        footer.appendChild(el('button', {
          class: 'btn btn-primary',
          onclick: function () { saveEvent(this, close); }
        }, [isEdit ? 'ذخیره تغییرات' : 'افزودن']));
      }
    });

    function updateDateFields() {
      modelDraft.isRange = !!rangeToggle.checked;
      onRow.style.display   = modelDraft.isRange ? 'none' : '';
      fromRow.style.display = modelDraft.isRange ? '' : 'none';
      toRow.style.display   = modelDraft.isRange ? '' : 'none';
    }

    function saveEvent(btn, close) {
      var title = (titleInput.value || '').trim();
      if (!title) {
        showToast('عنوان رویداد را وارد کنید.', 'error');
        titleInput.focus();
        return;
      }
      var category = catSelect.value;
      var payload = { title: title, category: category };
      if (rangeToggle.checked) {
        var from = toAsciiDigits((fromInput.value || '').trim());
        var to   = toAsciiDigits((toInput.value || '').trim());
        if (!validatePersianDate(from) || !validatePersianDate(to)) {
          showToast('تاریخ‌های بازه را در قالب YYYY/MM/DD وارد کنید.', 'error');
          return;
        }
        if (from > to) {
          showToast('تاریخ شروع باید کوچک‌تر یا مساوی تاریخ پایان باشد.', 'error');
          return;
        }
        if (from === to) payload.on = from;
        else { payload.from = from; payload.to = to; }
      } else {
        var on = toAsciiDigits((onInput.value || '').trim());
        if (!validatePersianDate(on)) {
          showToast('تاریخ رویداد را در قالب YYYY/MM/DD وارد کنید.', 'error');
          return;
        }
        payload.on = on;
      }
      var desc = (descInput.value || '').trim();
      var org  = (orgInput.value  || '').trim();
      var link = (linkInput.value || '').trim();
      if (desc) payload.desc = desc;
      if (org)  payload.org  = org;
      if (link) {
        if (!/^https?:\/\//i.test(link) && !/^\//.test(link)) {
          showToast('لینک باید با http:// یا https:// شروع شود.', 'error');
          return;
        }
        payload.link = link;
      }

      var events = (STATE.data.events || []).slice();
      if (isEdit) events[idx] = payload;
      else events.push(payload);

      btn.classList.add('is-loading');
      btn.disabled = true;
      api('save_events', { events: events }).then(function (res) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
        if (!res.ok) {
          showToast(describeApiError(res.error, 'ذخیره ناموفق بود.'), 'error');
          if (res.error === 'auth_required') {
            STATE.authenticated = false;
            renderLogin({ showHint: false });
          }
          return;
        }
        STATE.data = res.data;
        close();
        renderApp();
        showToast(isEdit ? 'رویداد به‌روزرسانی شد.' : 'رویداد اضافه شد.', 'success');
      });
    }
  }

  function deleteEvent(idx) {
    var ev = (STATE.data.events || [])[idx];
    if (!ev) return;
    confirmDialog({
      title: 'حذف رویداد',
      message: 'آیا از حذف رویداد «' + (ev.title || '') + '» مطمئن هستید؟ این عمل بازگشت‌ناپذیر است.',
      confirmText: 'حذف',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var events = (STATE.data.events || []).slice();
      events.splice(idx, 1);
      api('save_events', { events: events }).then(function (res) {
        if (!res.ok) {
          showToast(describeApiError(res.error, 'حذف ناموفق بود.'), 'error');
          return;
        }
        STATE.data = res.data;
        renderApp();
        showToast('رویداد حذف شد.', 'success');
      });
    });
  }

  // ============================================================
  // Categories tab
  // ============================================================
  function renderCategoriesTab() {
    var categories = (STATE.data || {}).categories || {};
    var keys = Object.keys(categories);
    var events = (STATE.data || {}).events || [];

    // Count usage per category
    var usage = {};
    events.forEach(function (ev) {
      var c = ev.category;
      if (!c) return;
      usage[c] = (usage[c] || 0) + 1;
    });

    var grid = el('div', { class: 'cat-grid' });
    keys.forEach(function (key) {
      var c = categories[key];
      var used = usage[key] || 0;
      grid.appendChild(el('div', { class: 'cat-card' }, [
        el('div', { class: 'cat-card-top' }, [
          el('div', {
            class: 'cat-card-icon',
            style: { color: c.color, borderColor: c.color, background: 'color-mix(in srgb, ' + c.color + ' 12%, var(--panel))' }
          }, [c.icon || '•']),
          el('div', { class: 'cat-card-info' }, [
            el('div', { class: 'cat-card-label' }, [c.label || key]),
            el('div', { class: 'cat-card-key' }, [key])
          ]),
          el('div', { class: 'cat-card-swatch', style: { background: c.color } })
        ]),
        el('div', { class: 'cat-card-usage' }, [
          used > 0 ? toFa(String(used)) + ' رویداد از این دسته' : 'بدون رویداد'
        ]),
        el('div', { class: 'cat-card-actions' }, [
          el('button', {
            class: 'btn btn-sm', type: 'button',
            onclick: function () { openCategoryModal(key); }
          }, [iconSpan('edit'), 'ویرایش']),
          el('button', {
            class: 'btn btn-sm btn-danger', type: 'button',
            disabled: used > 0 || keys.length <= 1,
            title: used > 0 ? 'برای حذف، ابتدا رویدادهای این دسته را تغییر دهید' : '',
            onclick: function () { deleteCategory(key); }
          }, [iconSpan('trash'), 'حذف'])
        ])
      ]));
    });

    if (!keys.length) {
      grid.appendChild(el('div', { class: 'admin-list-empty' }, [
        el('span', { class: 'icon' }, ['🎨']),
        'هیچ دسته‌بندی‌ای تعریف نشده است.'
      ]));
    }

    var section = el('div', { class: 'admin-section' }, [
      el('div', { class: 'admin-section-header' }, [
        el('div', { class: 'admin-section-title' }, [
          'دسته‌بندی‌های رویداد',
          el('span', { class: 'admin-section-sub' }, ['تغییر برچسب، رنگ و ایموجی هر دسته'])
        ]),
        el('button', {
          class: 'btn btn-primary btn-sm',
          onclick: function () { openCategoryModal(null); }
        }, [iconSpan('plus'), 'افزودن دسته'])
      ]),
      el('div', { class: 'admin-section-body' }, [grid])
    ]);
    return [section];
  }

  function openCategoryModal(existingKey) {
    var isEdit = !!existingKey;
    var current = isEdit ? (STATE.data.categories || {})[existingKey] : null;
    var draft = {
      key:   existingKey || '',
      label: current ? current.label : '',
      color: current ? current.color : '#3b82f6',
      icon:  current ? current.icon  : '📅'
    };

    var keyInput, labelInput, iconInput, colorInput, colorPickerEl, emojiPickerEl, iconPreview;

    var modal = openModal({
      title: isEdit ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی',
      body: function (body) {
        var form = el('div', { class: 'form-grid' }, [
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'کلید',
              el('span', { class: 'form-label-hint' }, ['(لاتین، فقط حروف/عدد/_/-)'])
            ]),
            (keyInput = el('input', {
              class: 'form-input', type: 'text',
              value: draft.key, dir: 'ltr',
              placeholder: 'مثلاً: academic',
              readonly: isEdit
            }))
          ]),
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['برچسب (نمایش به کاربر)']),
            (labelInput = el('input', {
              class: 'form-input', type: 'text', maxlength: '100',
              value: draft.label, placeholder: 'مثلاً: آموزشی'
            }))
          ]),

          el('div', { class: 'form-row full' }, [
            el('label', { class: 'form-label' }, [
              'ایموجی / آیکون',
              el('span', { class: 'form-label-hint' }, ['از فهرست انتخاب کنید یا تایپ کنید'])
            ]),
            el('div', { class: 'form-input-group' }, [
              el('div', {
                class: 'input-addon',
                style: { fontSize: '20px', minWidth: '46px' }
              }, [
                (iconPreview = el('span', null, [draft.icon]))
              ]),
              (iconInput = el('input', {
                class: 'form-input', type: 'text', maxlength: '8',
                value: draft.icon, dir: 'ltr',
                style: { fontSize: '16px', textAlign: 'center' },
                oninput: function () { iconPreview.textContent = this.value || '•'; }
              }))
            ]),
            (emojiPickerEl = buildEmojiPicker(draft.icon, function (em) {
              draft.icon = em;
              iconInput.value = em;
              iconPreview.textContent = em;
            }))
          ]),

          el('div', { class: 'form-row full' }, [
            el('label', { class: 'form-label' }, ['رنگ']),
            el('div', { class: 'form-input-group' }, [
              el('div', {
                class: 'input-addon',
                style: { minWidth: '46px' }
              }, [
                el('span', {
                  style: {
                    display: 'block', width: '22px', height: '22px',
                    borderRadius: '6px', background: draft.color,
                    border: '1px solid var(--border)'
                  },
                  id: 'catColorSwatch'
                })
              ]),
              (colorInput = el('input', {
                class: 'form-input', type: 'text', maxlength: '7',
                value: draft.color, dir: 'ltr',
                style: { textAlign: 'left' },
                placeholder: '#3b82f6',
                oninput: function () {
                  draft.color = this.value;
                  var sw = document.getElementById('catColorSwatch');
                  if (sw) sw.style.background = this.value;
                }
              }))
            ]),
            (colorPickerEl = buildColorPicker(draft.color, function (c) {
              draft.color = c;
              colorInput.value = c;
              var sw = document.getElementById('catColorSwatch');
              if (sw) sw.style.background = c;
            }))
          ])
        ]);

        if (isEdit) {
          // Hide key input row visually by making the label say it cannot change
          keyInput.classList.add('is-readonly');
        }
        body.appendChild(form);
      },
      footer: function (footer, close) {
        footer.appendChild(el('button', { class: 'btn', onclick: close }, ['انصراف']));
        footer.appendChild(el('button', {
          class: 'btn btn-primary',
          onclick: function () { save(this, close); }
        }, [isEdit ? 'ذخیره تغییرات' : 'افزودن']));
      }
    });

    function save(btn, close) {
      var key   = (keyInput.value || '').trim();
      var label = (labelInput.value || '').trim();
      var icon  = (iconInput.value || '').trim() || '📅';
      var color = (colorInput.value || '').trim();

      if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(key)) {
        showToast('کلید فقط حروف انگلیسی، عدد، _ و - می‌پذیرد (شروع با حرف).', 'error');
        keyInput.focus();
        return;
      }
      if (!label) {
        showToast('برچسب نمایشی را وارد کنید.', 'error');
        labelInput.focus();
        return;
      }
      if (!/^#[0-9a-fA-F]{3,6}$/.test(color)) {
        showToast('کد رنگ باید مثل #ef4444 باشد.', 'error');
        colorInput.focus();
        return;
      }

      var newCats = Object.assign({}, STATE.data.categories || {});
      if (!isEdit && newCats[key]) {
        showToast('این کلید قبلاً ثبت شده است.', 'error');
        return;
      }
      newCats[key] = { label: label, color: color, icon: icon };
      btn.classList.add('is-loading');
      btn.disabled = true;
      api('save_categories', { categories: newCats }).then(function (res) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
        if (!res.ok) {
          showToast(describeApiError(res.error, 'ذخیره ناموفق بود.'), 'error');
          return;
        }
        STATE.data = res.data;
        close();
        renderApp();
        showToast(isEdit ? 'دسته‌بندی به‌روزرسانی شد.' : 'دسته‌بندی اضافه شد.', 'success');
      });
    }
    void modal;
  }

  function deleteCategory(key) {
    var current = (STATE.data.categories || {})[key];
    if (!current) return;
    var keys = Object.keys(STATE.data.categories || {});
    if (keys.length <= 1) {
      showToast('حداقل یک دسته‌بندی باید باقی بماند.', 'error');
      return;
    }
    confirmDialog({
      title: 'حذف دسته‌بندی',
      message: 'دسته‌بندی «' + (current.label || key) + '» حذف شود؟',
      confirmText: 'حذف',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      var newCats = Object.assign({}, STATE.data.categories || {});
      delete newCats[key];
      api('save_categories', { categories: newCats }).then(function (res) {
        if (!res.ok) {
          showToast(describeApiError(res.error, 'حذف ناموفق بود.'), 'error');
          return;
        }
        STATE.data = res.data;
        renderApp();
        showToast('دسته‌بندی حذف شد.', 'success');
      });
    });
  }

  // ============================================================
  // Settings tab
  // ============================================================
  function renderSettingsTab() {
    var data = STATE.data || {};
    var draft = {
      siteTitle:    data.siteTitle || '',
      siteSubtitle: data.siteSubtitle || '',
      semester: {
        label: (data.semester || {}).label || '',
        from:  (data.semester || {}).from  || '',
        to:    (data.semester || {}).to    || ''
      },
      admin: {
        label:    (data.admin || {}).label    || 'مسئول تقویم',
        telegram: (data.admin || {}).telegram || '',
        note:     (data.admin || {}).note     || ''
      }
    };

    var siteTitle, siteSub, semLabel, semFromInput, semToInput, adminLabel, adminTel, adminNote;

    var form = el('div', null, [
      // --- Site ---
      el('div', { class: 'admin-section' }, [
        el('div', { class: 'admin-section-header' }, [
          el('div', { class: 'admin-section-title' }, [
            'هویت سایت',
            el('span', { class: 'admin-section-sub' }, ['عنوان و زیرعنوان نمایشی در هدر تقویم'])
          ])
        ]),
        el('div', { class: 'admin-section-body' }, [
          el('div', { class: 'form-grid' }, [
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, ['عنوان سایت']),
              (siteTitle = el('input', { class: 'form-input', type: 'text', value: draft.siteTitle, maxlength: '200' }))
            ]),
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, ['زیرعنوان']),
              (siteSub = el('input', { class: 'form-input', type: 'text', value: draft.siteSubtitle, maxlength: '200' }))
            ])
          ])
        ])
      ]),

      // --- Semester ---
      el('div', { class: 'admin-section' }, [
        el('div', { class: 'admin-section-header' }, [
          el('div', { class: 'admin-section-title' }, [
            'نیمسال جاری',
            el('span', { class: 'admin-section-sub' }, ['برچسب و بازه نیمسال — تاریخ‌ها شمسی YYYY/MM/DD'])
          ])
        ]),
        el('div', { class: 'admin-section-body' }, [
          el('div', { class: 'form-grid' }, [
            el('div', { class: 'form-row full' }, [
              el('label', { class: 'form-label' }, ['برچسب نیمسال']),
              (semLabel = el('input', { class: 'form-input', type: 'text', value: draft.semester.label, placeholder: 'مثلاً: نیمسال دوم ۱۴۰۴-۱۴۰۵', maxlength: '200' }))
            ]),
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, ['از تاریخ']),
              dateInput(draft.semester.from, function (v) { draft.semester.from = v; }, function (i) { semFromInput = i; })
            ]),
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, ['تا تاریخ']),
              dateInput(draft.semester.to, function (v) { draft.semester.to = v; }, function (i) { semToInput = i; })
            ])
          ])
        ])
      ]),

      // --- Admin info (the public-facing one in events.json, NOT auth) ---
      el('div', { class: 'admin-section' }, [
        el('div', { class: 'admin-section-header' }, [
          el('div', { class: 'admin-section-title' }, [
            'پشتیبان نمایشی تقویم',
            el('span', { class: 'admin-section-sub' }, ['اطلاعاتی که زیر سایت برای کاربران نمایش داده می‌شود'])
          ])
        ]),
        el('div', { class: 'admin-section-body' }, [
          el('div', { class: 'form-grid' }, [
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, ['برچسب']),
              (adminLabel = el('input', { class: 'form-input', type: 'text', value: draft.admin.label, maxlength: '200' }))
            ]),
            el('div', { class: 'form-row' }, [
              el('label', { class: 'form-label' }, [
                'تلگرام',
                el('span', { class: 'form-label-hint' }, ['با @ شروع شود'])
              ]),
              (adminTel = el('input', { class: 'form-input', type: 'text', value: draft.admin.telegram, dir: 'ltr', placeholder: '@username', maxlength: '100' }))
            ]),
            el('div', { class: 'form-row full' }, [
              el('label', { class: 'form-label' }, ['توضیح کوتاه']),
              (adminNote = el('textarea', { class: 'form-textarea', rows: '2', maxlength: '400' }))
            ])
          ])
        ]),
        el('div', { class: 'admin-section-footer' }, [
          el('button', {
            class: 'btn btn-primary',
            onclick: function () { save(this); }
          }, ['ذخیره تنظیمات'])
        ])
      ])
    ]);
    adminNote.value = draft.admin.note || '';

    function save(btn) {
      var payload = {
        siteTitle:    (siteTitle.value || '').trim(),
        siteSubtitle: (siteSub.value || '').trim(),
        semester: {
          label: (semLabel.value || '').trim(),
          from:  toAsciiDigits((semFromInput.value || '').trim()),
          to:    toAsciiDigits((semToInput.value || '').trim())
        },
        admin: {
          label:    (adminLabel.value || '').trim(),
          telegram: (adminTel.value || '').trim(),
          note:     (adminNote.value || '').trim()
        }
      };
      // Optional: validate semester dates
      if (payload.semester.from && !validatePersianDate(payload.semester.from)) {
        showToast('تاریخ شروع نیمسال در قالب YYYY/MM/DD معتبر نیست.', 'error');
        return;
      }
      if (payload.semester.to && !validatePersianDate(payload.semester.to)) {
        showToast('تاریخ پایان نیمسال در قالب YYYY/MM/DD معتبر نیست.', 'error');
        return;
      }
      btn.classList.add('is-loading');
      btn.disabled = true;
      api('save_settings', payload).then(function (res) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
        if (!res.ok) {
          showToast(describeApiError(res.error, 'ذخیره ناموفق بود.'), 'error');
          return;
        }
        STATE.data = res.data;
        renderApp();
        showToast('تنظیمات ذخیره شد.', 'success');
      });
    }

    return [form];
  }

  // ============================================================
  // Admins tab
  // ============================================================
  function renderAdminsTab() {
    var admins = STATE.admins || [];
    var current = STATE.currentUser;

    var list = el('div', { class: 'admins-list' });
    admins.forEach(function (a) {
      var isYou = a.username === current;
      list.appendChild(el('div', { class: 'admin-row' }, [
        el('div', { class: 'avatar' }, [(a.username || '?').charAt(0)]),
        el('div', { class: 'info' }, [
          el('div', { class: 'username' }, [a.username]),
          el('div', { class: 'meta' }, [
            isYou ? el('span', { class: 'pill is-you' }, ['حساب جاری']) : null,
            a.is_default ? el('span', { class: 'pill is-default' }, ['گذرواژه پیش‌فرض']) : null,
            a.created_at ? el('span', null, ['ساخته‌شده ' + relTimeFa(a.created_at)]) : null
          ])
        ]),
        el('div', { class: 'actions' }, [
          el('button', {
            class: 'btn btn-sm',
            onclick: function () { openChangePasswordModal(a.username, isYou); }
          }, [iconSpan('key'), 'تغییر گذرواژه']),
          el('button', {
            class: 'btn btn-sm btn-danger',
            disabled: isYou || admins.length <= 1,
            title: isYou ? 'حساب جاری را نمی‌توان حذف کرد' : (admins.length <= 1 ? 'حداقل یک ادمین باید باقی بماند' : ''),
            onclick: function () { deleteAdmin(a.username); }
          }, [iconSpan('trash'), 'حذف'])
        ])
      ]));
    });

    if (!admins.length) {
      list.appendChild(el('div', { class: 'admin-list-empty' }, [
        el('span', { class: 'icon' }, ['👥']),
        'هیچ ادمینی پیدا نشد.'
      ]));
    }

    var section = el('div', { class: 'admin-section' }, [
      el('div', { class: 'admin-section-header' }, [
        el('div', { class: 'admin-section-title' }, [
          'مدیریت ادمین‌ها',
          el('span', { class: 'admin-section-sub' }, ['دسترسی همه ادمین‌ها یکسان است'])
        ]),
        el('button', {
          class: 'btn btn-primary btn-sm',
          onclick: openAddAdminModal
        }, [iconSpan('plus'), 'افزودن ادمین'])
      ]),
      el('div', { class: 'admin-section-body' }, [list])
    ]);
    return [section];
  }

  function openAddAdminModal() {
    var userInput, passInput, pass2Input;
    openModal({
      title: 'افزودن ادمین جدید',
      narrow: true,
      body: function (body) {
        body.appendChild(el('div', { class: 'form-grid single' }, [
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, [
              'نام کاربری',
              el('span', { class: 'form-label-hint' }, ['(۳ تا ۳۲ کاراکتر، انگلیسی)'])
            ]),
            (userInput = el('input', { class: 'form-input', type: 'text', dir: 'ltr', autocomplete: 'off', maxlength: '32', autofocus: true }))
          ]),
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['گذرواژه (حداقل ۸ کاراکتر)']),
            (passInput = el('input', { class: 'form-input', type: 'password', dir: 'ltr', autocomplete: 'new-password' }))
          ]),
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['تکرار گذرواژه']),
            (pass2Input = el('input', { class: 'form-input', type: 'password', dir: 'ltr', autocomplete: 'new-password' }))
          ])
        ]));
      },
      footer: function (footer, close) {
        footer.appendChild(el('button', { class: 'btn', onclick: close }, ['انصراف']));
        footer.appendChild(el('button', {
          class: 'btn btn-primary',
          onclick: function () { save(this, close); }
        }, ['افزودن']));
      }
    });

    function save(btn, close) {
      var u = (userInput.value || '').trim();
      var p = passInput.value || '';
      var p2 = pass2Input.value || '';
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(u)) { showToast('نام کاربری معتبر نیست.', 'error'); userInput.focus(); return; }
      if (p.length < 8) { showToast('گذرواژه حداقل ۸ کاراکتر باشد.', 'error'); passInput.focus(); return; }
      if (p !== p2) { showToast('گذرواژه و تکرار آن یکسان نیستند.', 'error'); pass2Input.focus(); return; }
      btn.classList.add('is-loading');
      btn.disabled = true;
      api('add_admin', { username: u, password: p }).then(function (res) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
        if (!res.ok) {
          showToast(describeApiError(res.error, 'افزودن ناموفق بود.'), 'error');
          return;
        }
        STATE.admins = res.admins || STATE.admins;
        close();
        renderApp();
        showToast('ادمین جدید اضافه شد.', 'success');
      });
    }
  }

  function openChangePasswordModal(username, isSelf) {
    var oldInput, newInput, new2Input;
    openModal({
      title: 'تغییر گذرواژه ' + (isSelf ? 'حساب جاری' : '«' + username + '»'),
      narrow: true,
      body: function (body) {
        body.appendChild(el('div', { class: 'form-grid single' }, [
          isSelf ? el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['گذرواژه فعلی']),
            (oldInput = el('input', { class: 'form-input', type: 'password', dir: 'ltr', autocomplete: 'current-password', autofocus: true }))
          ]) : null,
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['گذرواژه جدید (حداقل ۸ کاراکتر)']),
            (newInput = el('input', { class: 'form-input', type: 'password', dir: 'ltr', autocomplete: 'new-password', autofocus: !isSelf }))
          ]),
          el('div', { class: 'form-row' }, [
            el('label', { class: 'form-label' }, ['تکرار گذرواژه جدید']),
            (new2Input = el('input', { class: 'form-input', type: 'password', dir: 'ltr', autocomplete: 'new-password' }))
          ])
        ]));
      },
      footer: function (footer, close) {
        footer.appendChild(el('button', { class: 'btn', onclick: close }, ['انصراف']));
        footer.appendChild(el('button', {
          class: 'btn btn-primary',
          onclick: function () { save(this, close); }
        }, ['ذخیره']));
      }
    });

    function save(btn, close) {
      var p = newInput.value || '';
      var p2 = new2Input.value || '';
      if (p.length < 8) { showToast('گذرواژه جدید حداقل ۸ کاراکتر باشد.', 'error'); newInput.focus(); return; }
      if (p !== p2) { showToast('گذرواژه و تکرار آن یکسان نیستند.', 'error'); new2Input.focus(); return; }
      var payload = { username: username, newPassword: p };
      if (isSelf) payload.oldPassword = (oldInput && oldInput.value) || '';
      btn.classList.add('is-loading');
      btn.disabled = true;
      api('change_password', payload).then(function (res) {
        btn.classList.remove('is-loading');
        btn.disabled = false;
        if (!res.ok) {
          showToast(describeApiError(res.error, 'تغییر گذرواژه ناموفق بود.'), 'error');
          return;
        }
        STATE.admins = res.admins || STATE.admins;
        close();
        renderApp();
        showToast('گذرواژه به‌روزرسانی شد.', 'success');
      });
    }
  }

  function deleteAdmin(username) {
    confirmDialog({
      title: 'حذف ادمین',
      message: 'ادمین «' + username + '» حذف شود؟ این عمل بازگشت‌ناپذیر است.',
      confirmText: 'حذف',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      api('delete_admin', { username: username }).then(function (res) {
        if (!res.ok) {
          showToast(describeApiError(res.error, 'حذف ناموفق بود.'), 'error');
          return;
        }
        STATE.admins = res.admins || STATE.admins;
        renderApp();
        showToast('ادمین حذف شد.', 'success');
      });
    });
  }

  // ============================================================
  // Date input + Jalali date picker popup
  // ============================================================
  function dateInput(initial, onChange, exposeFn) {
    var input = el('input', {
      class: 'form-input',
      type: 'text',
      dir: 'ltr',
      value: initial || '',
      maxlength: '10',
      inputmode: 'numeric',
      placeholder: 'YYYY/MM/DD',
      style: { textAlign: 'center', letterSpacing: '1px' },
      oninput: function () { onChange && onChange(this.value); }
    });
    var openBtn = el('button', {
      type: 'button',
      class: 'input-addon',
      title: 'انتخاب از تقویم',
      onclick: function (e) {
        e.preventDefault();
        openDatePicker(group, input, function (key) {
          input.value = key;
          onChange && onChange(key);
        });
      }
    });
    openBtn.innerHTML = ICONS.cal;
    var group = el('div', { class: 'form-input-group' }, [openBtn, input]);
    if (exposeFn) exposeFn(input);
    return group;
  }

  var DATE_PICKER_INSTANCE = null;
  function openDatePicker(anchorEl, inputEl, onPick) {
    closeDatePicker();
    var J = window.Jalali;
    if (!J) return;
    // Initial view: parse input value, else today
    var view, sel;
    var parsed = J.parsePersianDate(inputEl.value || '');
    if (parsed) {
      view = { jy: parsed.jy, jm: parsed.jm };
      sel  = { jy: parsed.jy, jm: parsed.jm, jd: parsed.jd };
    } else {
      var t = J.fromJSDate(new Date());
      view = { jy: t.jy, jm: t.jm };
      sel = null;
    }

    var pop = el('div', { class: 'jdp-pop' });
    document.body.appendChild(pop);
    positionPop();
    renderPop();
    DATE_PICKER_INSTANCE = { pop: pop, close: closeDatePicker };

    // Close on outside click
    setTimeout(function () { document.addEventListener('mousedown', outsideHandler, true); }, 0);
    function outsideHandler(e) {
      if (pop.contains(e.target) || anchorEl.contains(e.target)) return;
      closeDatePicker();
    }
    function closeDatePickerInner() {
      document.removeEventListener('mousedown', outsideHandler, true);
      if (pop.parentNode) pop.parentNode.removeChild(pop);
      DATE_PICKER_INSTANCE = null;
    }
    DATE_PICKER_INSTANCE.cleanup = closeDatePickerInner;

    function positionPop() {
      var r = anchorEl.getBoundingClientRect();
      var scrollY = window.scrollY || window.pageYOffset;
      var scrollX = window.scrollX || window.pageXOffset;
      pop.style.top = (r.bottom + scrollY + 6) + 'px';
      // Align to right edge (RTL natural)
      var w = 280;
      var left = r.right + scrollX - w;
      if (left < 8 + scrollX) left = 8 + scrollX;
      pop.style.left = left + 'px';
    }

    function renderPop() {
      clear(pop);
      var head = el('div', { class: 'jdp-head' }, [
        el('button', { type: 'button', class: 'jdp-nav-btn', onclick: prevMonth }, ['›']),
        el('div', { class: 'jdp-title' }, [FA_MONTHS[view.jm - 1] + ' ' + toFa(view.jy)]),
        el('button', { type: 'button', class: 'jdp-nav-btn', onclick: nextMonth }, ['‹'])
      ]);
      pop.appendChild(head);

      var weekdays = el('div', { class: 'jdp-weekdays' });
      FA_DAYS_SHORT.forEach(function (w, i) {
        weekdays.appendChild(el('div', { class: i === 6 ? 'is-friday' : '' }, [w]));
      });
      pop.appendChild(weekdays);

      var grid = el('div', { class: 'jdp-grid' });
      var firstDate = J.toJSDate(view.jy, view.jm, 1);
      var firstWeekday = (firstDate.getDay() + 1) % 7;
      var mlen = J.monthLen(view.jy, view.jm);
      var prevJy = view.jy, prevJm = view.jm - 1;
      if (prevJm < 1) { prevJm = 12; prevJy -= 1; }
      var prevLen = J.monthLen(prevJy, prevJm);

      var today = J.fromJSDate(new Date());
      for (var i = 0; i < firstWeekday; i++) {
        var d = prevLen - firstWeekday + 1 + i;
        grid.appendChild(dayCell(prevJy, prevJm, d, true));
      }
      for (var dd = 1; dd <= mlen; dd++) {
        grid.appendChild(dayCell(view.jy, view.jm, dd, false));
      }
      var total = firstWeekday + mlen;
      var trail = (7 - (total % 7)) % 7;
      var nextJy = view.jy, nextJm = view.jm + 1;
      if (nextJm > 12) { nextJm = 1; nextJy += 1; }
      for (var t = 1; t <= trail; t++) {
        grid.appendChild(dayCell(nextJy, nextJm, t, true));
      }
      pop.appendChild(grid);

      pop.appendChild(el('div', { class: 'jdp-foot' }, [
        el('button', {
          type: 'button', class: 'btn btn-sm', onclick: function () {
            view = { jy: today.jy, jm: today.jm };
            renderPop();
          }
        }, ['ماه جاری']),
        el('button', {
          type: 'button', class: 'btn btn-sm btn-primary', onclick: function () {
            var key = today.jy + '/' + pad2(today.jm) + '/' + pad2(today.jd);
            onPick(key);
            closeDatePicker();
          }
        }, ['امروز'])
      ]));

      function dayCell(jy, jm, jd, other) {
        var w = (J.toJSDate(jy, jm, jd).getDay() + 1) % 7;
        var isToday = today.jy === jy && today.jm === jm && today.jd === jd;
        var isSel = sel && sel.jy === jy && sel.jm === jm && sel.jd === jd;
        var cls = 'jdp-day';
        if (other) cls += ' is-other';
        if (isToday) cls += ' is-today';
        if (isSel) cls += ' is-selected';
        if (w === 6) cls += ' is-friday';
        return el('button', {
          type: 'button',
          class: cls,
          onclick: function () {
            var key = jy + '/' + pad2(jm) + '/' + pad2(jd);
            onPick(key);
            closeDatePicker();
          }
        }, [toFa(jd)]);
      }
    }

    function prevMonth() {
      view.jm -= 1;
      if (view.jm < 1) { view.jm = 12; view.jy -= 1; }
      renderPop();
    }
    function nextMonth() {
      view.jm += 1;
      if (view.jm > 12) { view.jm = 1; view.jy += 1; }
      renderPop();
    }
  }
  function closeDatePicker() {
    if (DATE_PICKER_INSTANCE) {
      try { DATE_PICKER_INSTANCE.cleanup && DATE_PICKER_INSTANCE.cleanup(); }
      catch (_) {
        if (DATE_PICKER_INSTANCE.pop && DATE_PICKER_INSTANCE.pop.parentNode) {
          DATE_PICKER_INSTANCE.pop.parentNode.removeChild(DATE_PICKER_INSTANCE.pop);
        }
        DATE_PICKER_INSTANCE = null;
      }
    }
  }

  function validatePersianDate(s) {
    if (typeof s !== 'string') return false;
    if (!/^\d{3,4}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(s)) return false;
    if (window.Jalali) {
      var parsed = window.Jalali.parsePersianDate(s);
      return !!parsed;
    }
    return true;
  }

  // ============================================================
  // Emoji picker / color picker
  // ============================================================
  var EMOJI_PALETTE = [
    '📚','📖','✏️','📝','📋','📒','📓','📔',
    '🎓','🏫','🏛️','👨‍🏫','👩‍🏫','👨‍🎓','👩‍🎓','📊',
    '🧪','🔬','🧮','💻','⌨️','🖥️','📱','🖨️',
    '⏰','⏳','📅','🗓️','📆','🕐','🕒','🕘',
    '🎉','🎊','🎈','🎁','🎂','🍰','🥂','🎤',
    '🎗️','🏆','🥇','🥈','🥉','🎖️','🏅','📣',
    '🔴','🟢','🟡','🟠','🟣','🔵','⚫','⚪',
    '⚽','🏀','🎨','🎭','🎬','🎮','🎲','🧩',
    '💼','🛠️','⚙️','🔧','🔨','📞','📧','💬',
    '⚠️','❗','❓','✅','❌','✨','💡','🔔'
  ];
  function buildEmojiPicker(selected, onPick) {
    var wrap = el('div', { class: 'emoji-picker' });
    EMOJI_PALETTE.forEach(function (e) {
      var b = el('button', {
        type: 'button',
        class: 'emoji' + (e === selected ? ' is-selected' : ''),
        onclick: function () {
          // Update selected highlight
          [].slice.call(wrap.querySelectorAll('.emoji.is-selected')).forEach(function (s) { s.classList.remove('is-selected'); });
          this.classList.add('is-selected');
          onPick(e);
        }
      }, [e]);
      wrap.appendChild(b);
    });
    return wrap;
  }

  var COLOR_PALETTE = [
    '#3b82f6','#0ea5e9','#06b6d4','#14b8a6','#10b981','#22c55e','#84cc16','#eab308',
    '#f59e0b','#f97316','#ef4444','#dc2626','#ec4899','#d946ef','#a855f7','#8b5cf6',
    '#6366f1','#64748b','#475569','#0f172a'
  ];
  function buildColorPicker(selected, onPick) {
    var wrap = el('div', { class: 'color-picker' });
    COLOR_PALETTE.forEach(function (c) {
      var s = el('button', {
        type: 'button',
        class: 'swatch' + (c.toLowerCase() === (selected || '').toLowerCase() ? ' is-selected' : ''),
        style: { background: c },
        title: c,
        onclick: function () {
          [].slice.call(wrap.querySelectorAll('.swatch.is-selected')).forEach(function (s2) { s2.classList.remove('is-selected'); });
          this.classList.add('is-selected');
          onPick(c);
        }
      });
      wrap.appendChild(s);
    });
    return wrap;
  }

  // ============================================================
  // Misc utilities
  // ============================================================
  function relTimeFa(iso) {
    var t = new Date(iso);
    if (isNaN(t.getTime())) return '';
    var diff = (Date.now() - t.getTime()) / 1000;
    if (diff < 60)       return 'چند لحظه پیش';
    if (diff < 3600)     return toFa(Math.floor(diff / 60)) + ' دقیقه پیش';
    if (diff < 86400)    return toFa(Math.floor(diff / 3600)) + ' ساعت پیش';
    if (diff < 30*86400) return toFa(Math.floor(diff / 86400)) + ' روز پیش';
    if (diff < 365*86400)return toFa(Math.floor(diff / (30*86400))) + ' ماه پیش';
    return toFa(Math.floor(diff / (365*86400))) + ' سال پیش';
  }

  // ============================================================
  // Init
  // ============================================================
  function init() {
    if (!STATE.authenticated) {
      renderLogin({ showHint: true });
      return;
    }
    loadDataAndRender();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
