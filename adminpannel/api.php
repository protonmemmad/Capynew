<?php
/**
 * adminpannel/api.php
 *
 * JSON API for the admin panel. All mutations require a valid CSRF header
 * (X-CSRF-Token) plus an authenticated session. Login and `me` do not.
 *
 * Actions:
 *   POST login              { username, password }
 *   POST logout
 *   GET  me                                                 - current session info
 *   GET  data                                               - full events.json + admin list
 *   POST save_settings      { siteTitle, siteSubtitle, semester, admin }
 *   POST save_categories    { categories: { key: { label, color, icon } } }
 *   POST save_events        { events: [ ... ] }
 *   POST add_admin          { username, password }
 *   POST delete_admin       { username }
 *   POST change_password    { username, oldPassword?, newPassword }
 */

declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? $_POST['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    switch ($action) {
        // -------- auth --------
        case 'login':
            handle_login($method);
            break;

        case 'logout':
            admin_logout();
            json_response(['ok' => true]);

        case 'me':
            handle_me();
            break;

        // -------- read --------
        case 'data':
            handle_data();
            break;

        // -------- mutations --------
        case 'save_settings':
            handle_save_settings($method);
            break;

        case 'save_categories':
            handle_save_categories($method);
            break;

        case 'save_events':
            handle_save_events($method);
            break;

        case 'add_admin':
            handle_add_admin($method);
            break;

        case 'delete_admin':
            handle_delete_admin($method);
            break;

        case 'change_password':
            handle_change_password($method);
            break;

        default:
            json_response(['ok' => false, 'error' => 'unknown_action'], 400);
    }
} catch (Throwable $e) {
    json_response([
        'ok'      => false,
        'error'   => 'server_error',
        'message' => $e->getMessage(),
    ], 500);
}

// ============================================================
// Handlers
// ============================================================

function handle_login(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    $body     = json_request_body();
    $username = sanitize_string($body['username'] ?? '', 100);
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if ($username === '' || $password === '') {
        json_response(['ok' => false, 'error' => 'missing_credentials'], 400);
    }
    $admins = load_admins();
    $found  = find_admin($admins, $username);
    if (!$found || !password_verify($password, $found['admin']['password_hash'])) {
        // Small randomised delay to slow brute-forcing.
        usleep(random_int(150_000, 450_000));
        json_response(['ok' => false, 'error' => 'invalid_credentials'], 401);
    }
    // Rehash if cost changed.
    if (password_needs_rehash($found['admin']['password_hash'], PASSWORD_DEFAULT)) {
        $admins[$found['idx']]['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        save_admins($admins);
    }
    admin_login($username);
    json_response([
        'ok'   => true,
        'user' => ['username' => $username, 'is_default' => !empty($found['admin']['is_default'])],
        'csrf' => admin_csrf_token(),
    ]);
}

function handle_me(): void {
    if (!admin_is_logged_in()) {
        json_response(['ok' => true, 'authenticated' => false, 'csrf' => admin_csrf_token()]);
    }
    $admins = load_admins();
    $me     = find_admin($admins, admin_current_username() ?? '');
    json_response([
        'ok'            => true,
        'authenticated' => true,
        'user'          => $me ? admin_public_view($me['admin']) : ['username' => admin_current_username()],
        'csrf'          => admin_csrf_token(),
    ]);
}

function handle_data(): void {
    admin_require_auth_json();
    $data   = load_events_data();
    $admins = array_map('admin_public_view', load_admins());
    json_response([
        'ok'          => true,
        'data'        => $data,
        'admins'      => $admins,
        'currentUser' => admin_current_username(),
    ]);
}

function handle_save_settings(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body    = json_request_body();
    $current = load_events_data();

    if (array_key_exists('siteTitle', $body))    $current['siteTitle']    = sanitize_string($body['siteTitle'], 200);
    if (array_key_exists('siteSubtitle', $body)) $current['siteSubtitle'] = sanitize_string($body['siteSubtitle'], 200);

    if (isset($body['semester']) && is_array($body['semester'])) {
        $semFrom = sanitize_string($body['semester']['from'] ?? '', 20);
        $semTo   = sanitize_string($body['semester']['to'] ?? '', 20);
        if ($semFrom !== '' && !validate_persian_date($semFrom)) {
            json_response(['ok' => false, 'error' => 'bad_semester_from'], 400);
        }
        if ($semTo !== '' && !validate_persian_date($semTo)) {
            json_response(['ok' => false, 'error' => 'bad_semester_to'], 400);
        }
        $current['semester'] = [
            'label' => sanitize_string($body['semester']['label'] ?? '', 200),
            'from'  => $semFrom,
            'to'    => $semTo,
        ];
    }

    if (isset($body['admin']) && is_array($body['admin'])) {
        $current['admin'] = [
            'label'    => sanitize_string($body['admin']['label'] ?? '', 200),
            'telegram' => sanitize_string($body['admin']['telegram'] ?? '', 100),
            'note'     => sanitize_string($body['admin']['note'] ?? '', 400),
        ];
    }

    if (!save_events_data($current)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'data' => $current]);
}

function handle_save_categories(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body    = json_request_body();
    $current = load_events_data();

    if (!isset($body['categories']) || !is_array($body['categories'])) {
        json_response(['ok' => false, 'error' => 'missing_categories'], 400);
    }

    $cats         = [];
    $usedKeys     = [];
    $existingKeys = array_keys($current['categories'] ?? []);

    foreach ($body['categories'] as $rawKey => $val) {
        if (!is_array($val)) continue;
        $key = is_string($rawKey) ? $rawKey : (string)($val['key'] ?? '');
        $key = trim($key);
        if (!validate_category_key($key)) {
            json_response(['ok' => false, 'error' => 'invalid_category_key', 'key' => $key], 400);
        }
        if (isset($usedKeys[$key])) {
            json_response(['ok' => false, 'error' => 'duplicate_category_key', 'key' => $key], 400);
        }
        $usedKeys[$key] = true;

        $color = sanitize_string($val['color'] ?? '#3b82f6', 30);
        if (!validate_color($color)) {
            json_response(['ok' => false, 'error' => 'invalid_color', 'key' => $key], 400);
        }
        $label = sanitize_string($val['label'] ?? $key, 100);
        $icon  = sanitize_string($val['icon'] ?? '📅', 8);
        if ($icon === '') $icon = '📅';

        $cats[$key] = ['label' => $label, 'color' => $color, 'icon' => $icon];
    }

    // Prevent deleting a category that events still use.
    $deletedKeys = array_diff($existingKeys, array_keys($cats));
    if (!empty($deletedKeys)) {
        $usedByEvents = [];
        foreach (($current['events'] ?? []) as $ev) {
            if (!is_array($ev)) continue;
            $c = $ev['category'] ?? null;
            if (in_array($c, $deletedKeys, true)) $usedByEvents[$c] = true;
        }
        if (!empty($usedByEvents)) {
            json_response([
                'ok'    => false,
                'error' => 'category_in_use',
                'keys'  => array_keys($usedByEvents),
            ], 409);
        }
    }

    $current['categories'] = $cats;
    if (!save_events_data($current)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'data' => $current]);
}

function handle_save_events(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body    = json_request_body();
    $current = load_events_data();

    if (!isset($body['events']) || !is_array($body['events'])) {
        json_response(['ok' => false, 'error' => 'missing_events'], 400);
    }

    $validCategoryKeys = array_keys($current['categories'] ?? []);
    $events            = [];
    foreach ($body['events'] as $i => $ev) {
        if (!is_array($ev)) continue;
        $title = sanitize_string($ev['title'] ?? '', 300);
        if ($title === '') {
            json_response(['ok' => false, 'error' => 'event_missing_title', 'index' => $i], 400);
        }
        $category = sanitize_string($ev['category'] ?? 'event', 50);
        if (!empty($validCategoryKeys) && !in_array($category, $validCategoryKeys, true)) {
            json_response(['ok' => false, 'error' => 'invalid_category', 'index' => $i, 'value' => $category], 400);
        }

        $on   = sanitize_string($ev['on'] ?? '', 20);
        $from = sanitize_string($ev['from'] ?? '', 20);
        $to   = sanitize_string($ev['to'] ?? '', 20);

        $entry = ['title' => $title, 'category' => $category];

        if ($from !== '' && $to !== '') {
            if (!validate_persian_date($from) || !validate_persian_date($to)) {
                json_response(['ok' => false, 'error' => 'bad_event_dates', 'index' => $i], 400);
            }
            if ($from === $to) {
                $entry['on'] = $from;
            } else {
                $entry['from'] = $from;
                $entry['to']   = $to;
            }
        } elseif ($on !== '') {
            if (!validate_persian_date($on)) {
                json_response(['ok' => false, 'error' => 'bad_event_date', 'index' => $i], 400);
            }
            $entry['on'] = $on;
        } else {
            json_response(['ok' => false, 'error' => 'event_missing_date', 'index' => $i], 400);
        }

        if (!empty($ev['desc'])) $entry['desc'] = sanitize_string($ev['desc'], 1000);
        if (!empty($ev['org']))  $entry['org']  = sanitize_string($ev['org'], 200);
        if (!empty($ev['link'])) {
            $link = sanitize_string($ev['link'], 500);
            if ($link !== '' && !validate_link($link)) {
                json_response(['ok' => false, 'error' => 'invalid_link', 'index' => $i], 400);
            }
            if ($link !== '') $entry['link'] = $link;
        }

        $events[] = $entry;
    }

    $current['events'] = $events;
    if (!save_events_data($current)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'data' => $current]);
}

function handle_add_admin(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body     = json_request_body();
    $username = sanitize_string($body['username'] ?? '', 100);
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if (!validate_username($username)) {
        json_response(['ok' => false, 'error' => 'invalid_username'], 400);
    }
    if (!validate_password($password)) {
        json_response(['ok' => false, 'error' => 'weak_password'], 400);
    }
    $admins = load_admins();
    if (find_admin($admins, $username)) {
        json_response(['ok' => false, 'error' => 'username_taken'], 409);
    }
    $admins[] = [
        'username'      => $username,
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'created_at'    => date('c'),
        'is_default'    => false,
    ];
    if (!save_admins($admins)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'admins' => array_map('admin_public_view', $admins)]);
}

function handle_delete_admin(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body     = json_request_body();
    $username = sanitize_string($body['username'] ?? '', 100);
    if ($username === '') json_response(['ok' => false, 'error' => 'missing_username'], 400);
    $admins = load_admins();
    if (count($admins) <= 1) {
        json_response(['ok' => false, 'error' => 'last_admin'], 400);
    }
    if ($username === admin_current_username()) {
        json_response(['ok' => false, 'error' => 'cannot_delete_self'], 400);
    }
    $found = find_admin($admins, $username);
    if (!$found) {
        json_response(['ok' => false, 'error' => 'not_found'], 404);
    }
    array_splice($admins, $found['idx'], 1);
    if (!save_admins($admins)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'admins' => array_map('admin_public_view', $admins)]);
}

function handle_change_password(string $method): void {
    if ($method !== 'POST') json_response(['ok' => false, 'error' => 'method_not_allowed'], 405);
    admin_require_auth_json();
    admin_require_csrf_or_die();
    $body            = json_request_body();
    $targetUsername  = sanitize_string($body['username'] ?? '', 100);
    $newPassword     = is_string($body['newPassword'] ?? null) ? $body['newPassword'] : '';
    $oldPassword     = is_string($body['oldPassword'] ?? null) ? $body['oldPassword'] : '';

    if ($targetUsername === '' || !validate_password($newPassword)) {
        json_response(['ok' => false, 'error' => 'invalid_input'], 400);
    }

    $admins  = load_admins();
    $found   = find_admin($admins, $targetUsername);
    if (!$found) {
        json_response(['ok' => false, 'error' => 'not_found'], 404);
    }
    $current = admin_current_username();

    // If changing own password, require the old one. Admins may reset
    // another admin's password without it (per "equal access" requirement).
    if ($targetUsername === $current) {
        if (!password_verify($oldPassword, $found['admin']['password_hash'])) {
            json_response(['ok' => false, 'error' => 'wrong_old_password'], 401);
        }
    }

    $admins[$found['idx']]['password_hash']        = password_hash($newPassword, PASSWORD_DEFAULT);
    $admins[$found['idx']]['is_default']           = false;
    $admins[$found['idx']]['password_changed_at']  = date('c');
    if (!save_admins($admins)) {
        json_response(['ok' => false, 'error' => 'save_failed'], 500);
    }
    json_response(['ok' => true, 'admins' => array_map('admin_public_view', $admins)]);
}
