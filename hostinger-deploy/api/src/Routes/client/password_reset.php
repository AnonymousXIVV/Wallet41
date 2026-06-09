<?php
declare(strict_types=1);

/**
 * POST /api/client/password/reset
 *
 * Body: { token, new_password }
 *
 * 200: { ok: true }
 * 400: missing fields, weak password
 * 401: token invalid / expired / already used
 *
 * Side effects on success:
 *   - Replaces password_hash
 *   - Bumps token_version (revokes every other JWT — like logout-everywhere)
 *   - Marks the reset token used
 *   - Revokes every other outstanding password_reset token for the user
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Lib\RateLimit;
use CIQ\Lib\Tokens;
use CIQ\Password;

RateLimit::check('client.pwd_reset', 30, 600);

$body         = ciq_json_body();
$publicToken  = trim((string)($body['token'] ?? ''));
$newPassword  = (string)($body['new_password'] ?? '');

if ($publicToken === '' || $newPassword === '') {
    ciq_error('bad_request', 'token and new_password are required', 400);
}
if (mb_strlen($newPassword) < 8) {
    ciq_error('bad_request', 'new_password must be at least 8 characters', 400);
}

$row = Tokens::redeem(Tokens::KIND_PASSWORD_RESET, $publicToken);
if (!$row || !$row['user_id']) {
    ciq_error('invalid_token', 'reset link is invalid or has expired', 401);
}

$pdo = Db::pdo();
$now = gmdate('Y-m-d\TH:i:s\Z');

$pdo->beginTransaction();
try {
    $pdo->prepare(
        'UPDATE users
            SET password_hash       = :h,
                client_password     = NULL,
                token_version       = token_version + 1,
                password_changed_at = :now,
                updated_at          = :now
          WHERE id = :id'
    )->execute([
        ':h'   => Password::hash($newPassword),
        ':now' => $now,
        ':id'  => $row['user_id'],
    ]);

    Tokens::revokeAllForUser(Tokens::KIND_PASSWORD_RESET, $row['user_id']);

    AuditLog::record([
        'action'         => 'client.password_reset.completed',
        'target_user_id' => $row['user_id'],
    ]);

    $pdo->commit();
} catch (\Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

ciq_json(['ok' => true]);
