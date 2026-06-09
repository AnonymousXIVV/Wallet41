<?php
declare(strict_types=1);

/**
 * POST /api/client/logout
 *
 * Clears the cookie pair (httpOnly JWT + CSRF). Distinct from
 * /logout-everywhere — does NOT bump token_version, so other devices stay
 * signed in. Always returns 200, even if no cookie was present, so the SPA
 * can call this idempotently on every "Sign out" click.
 */

use CIQ\Lib\Cookies;

Cookies::clearJwt(Cookies::CLIENT_JWT);
// CSRF cookie is bound to the session — clear it too.
setcookie('ciq_csrf', '', [
    'expires'  => 1,
    'path'     => '/',
    'secure'   => false,
    'httponly' => false,
    'samesite' => 'Lax',
]);

ciq_json(['ok' => true]);
