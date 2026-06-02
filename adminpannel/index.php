<?php
/**
 * adminpannel/index.php
 *
 * Admin SPA shell. Server-side it only:
 *   - Starts the session via _bootstrap.php (which also seeds the default admin).
 *   - Issues a CSRF token to the client.
 *   - Renders an empty container that the admin.js SPA boots into.
 *
 * Everything else (login form, tabs, modals, CRUD) is rendered client-side by
 * admin.js using vanilla JS, so this stays a single PHP entry point.
 */

declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';

$loggedIn    = admin_is_logged_in();
$csrf        = admin_csrf_token();
$currentUser = admin_current_username();

// Compute the URL prefix of the admin panel (e.g. "/adminpannel/") so the
// page works whether the user types `/adminpannel`, `/adminpannel/`, or the
// app is mounted under a sub-path. We emit it as a `<base>` tag so every
// relative URL inside the page resolves the same way regardless of how the
// browser got here.
$adminBase = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/adminpannel/index.php'), '/') . '/';
?><!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0f172a">
  <meta name="robots" content="noindex, nofollow">
  <title>پنل ادمین — تقویم دانشگاه</title>

  <base href="<?= htmlspecialchars($adminBase, ENT_QUOTES) ?>">

  <link rel="preload" href="../assets/fonts/Vazirmatn-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="../assets/fonts/Vazirmatn-Medium.woff2"  as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="../assets/fonts/Vazirmatn-Bold.woff2"    as="font" type="font/woff2" crossorigin>

  <link rel="stylesheet" href="../assets/css/style.css?v=3">
  <link rel="stylesheet" href="css/admin.css?v=1">

  <script>
    (function () {
      try {
        var t = localStorage.getItem('academicCalendar.theme');
        if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
      } catch (_) {}
    })();
    window.__ADMIN = {
      csrf:         <?= json_encode($csrf, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>,
      authenticated:<?= $loggedIn ? 'true' : 'false' ?>,
      currentUser:  <?= json_encode($currentUser, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>,
      apiUrl:       'api.php'
    };
  </script>
</head>
<body class="admin-body<?= $loggedIn ? '' : ' is-login-mode' ?>">

  <div id="adminRoot" class="admin-root">
    <div class="admin-bootstrap-loader">
      <div class="admin-bootstrap-dot"></div>
      <div class="admin-bootstrap-text">در حال بارگذاری پنل…</div>
    </div>
  </div>

  <div id="adminToastHost" class="toast-host" aria-live="polite"></div>
  <div id="adminModalHost" class="modal-host"></div>

  <script src="../assets/js/jalali.js?v=1"></script>
  <script src="js/admin.js?v=1" defer></script>
</body>
</html>
