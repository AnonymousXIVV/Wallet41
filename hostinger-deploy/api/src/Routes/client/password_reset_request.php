<?php
declare(strict_types=1);

/**
 * POST /api/client/password/reset-request
 *
 * Body: { email }
 *
 * Always returns 200 with `{ ok: true }` regardless of whether the email
 * is registered, so an attacker can't enumerate accounts by polling. If the
 * address does match a live (non-deleted) user, we issue a one-shot reset
 * token, write the URL to mail.log, and (in dev) include the URL in the
 * response under `dev_url` for SPA convenience.
 *
 * Heavily rate-limited — both per-IP and per-email — to keep this endpoint
 * from becoming a token-mint.
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Lib\Mailer;
use CIQ\Lib\RateLimit;
use CIQ\Lib\Tokens;

const CIQ_PWD_RESET_TTL = 3600;   // 1 hour

RateLimit::check('client.pwd_reset_req', 20, 600);

$body  = ciq_json_body();
$email = strtolower(trim((string)($body['email'] ?? '')));
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    ciq_error('bad_request', 'a valid email is required', 400);
}

RateLimit::check('client.pwd_reset_req.email', 5, 3600, "email:$email");

$pdo  = Db::pdo();
$stmt = $pdo->prepare(
    'SELECT id, name FROM users
      WHERE email = :e COLLATE NOCASE AND deleted_at IS NULL
      LIMIT 1'
);
$stmt->execute([':e' => $email]);
$user = $stmt->fetch();

$response = ['ok' => true];

if ($user) {
    [$publicToken, ] = Tokens::issue(Tokens::KIND_PASSWORD_RESET, CIQ_PWD_RESET_TTL, [
        'user_id' => $user['id'],
    ]);
    $url = Mailer::frontendUrl('/reset-password', ['token' => $publicToken]);
    Mailer::deliver($email, 'Reset your Chain-IQ password',
        "Click to reset (expires in 1 hour): $url",
        ['kind' => 'password_reset', 'user_id' => $user['id']]
    );

    AuditLog::record([
        'action'         => 'client.password_reset.requested',
        'target_user_id' => $user['id'],
    ]);

    if (Mailer::devReturnTokens()) {
        $response['dev_token'] = $publicToken;
        $response['dev_url']   = $url;
    }
}

ciq_json($response);
