<?php
declare(strict_types=1);

/**
 * POST /api/admin/logout
 *
 * Clears the admin cookie pair. No server-side state change — the JWT in
 * use simply ages out of any cached session. Idempotent.
 */

use CIQ\Lib\Cookies;

Cookies::clearJwt(Cookies::ADMIN_JWT);
setcookie('ciq_csrf', '', [
    'expires'  => 1,
    'path'     => '/',
    'secure'   => false,
    'httponly' => false,
    'samesite' => 'Lax',
]);

ciq_json(['ok' => true]);
