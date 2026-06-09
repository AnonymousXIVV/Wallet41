<?php
declare(strict_types=1);

/**
 * DELETE /api/admin/users/{id}/balance-history/{entry_id}  — delete a single entry
 * DELETE /api/admin/users/{id}/balance-history             — clear all balance history
 *
 * Balance history = audit_log entries with action='admin.balance_inject'
 * for the target user.  Super Admin only.
 *
 * 200: { deleted: true, entry_id: "..." }  or  { cleared: true, count: <int> }
 */

use CIQ\Db;
use CIQ\Lib\UserAcl;
use CIQ\Middleware\AuthGuard;

$actor = AuthGuard::requireAdmin();
if ($actor['role'] !== 'Super Admin' && !(bool)($actor['can_edit_balance'] ?? false)) {
    ciq_error('forbidden', 'you do not have permission to manage balance history', 403);
}

$userId  = trim((string)($_GET['user_id']  ?? ''));
$entryId = trim((string)($_GET['entry_id'] ?? ''));

if ($userId === '') {
    ciq_error('bad_request', 'user id is required', 400);
}

$pdo = Db::pdo();

$userStmt = $pdo->prepare('SELECT id FROM users WHERE id = :id LIMIT 1');
$userStmt->execute([':id' => $userId]);
if (!$userStmt->fetch()) {
    ciq_error('not_found', 'user not found', 404);
}

if ($actor['role'] !== 'Super Admin' && !UserAcl::fetchVisibleUser($actor, $userId)) {
    ciq_error('forbidden', 'user is not in your silo', 403);
}

if ($entryId !== '') {
    $check = $pdo->prepare(
        "SELECT id FROM audit_log
          WHERE id = :eid AND target_user_id = :uid AND action = 'admin.balance_inject'
          LIMIT 1"
    );
    $check->execute([':eid' => $entryId, ':uid' => $userId]);
    if (!$check->fetch()) {
        ciq_error('not_found', 'balance history entry not found', 404);
    }
    $pdo->prepare('DELETE FROM audit_log WHERE id = :eid')
        ->execute([':eid' => $entryId]);
    ciq_json(['deleted' => true, 'entry_id' => $entryId]);
}

// Clear all balance history for this user.
$countStmt = $pdo->prepare(
    "SELECT COUNT(*) FROM audit_log WHERE target_user_id = :uid AND action = 'admin.balance_inject'"
);
$countStmt->execute([':uid' => $userId]);
$count = (int)$countStmt->fetchColumn();

$pdo->prepare(
    "DELETE FROM audit_log WHERE target_user_id = :uid AND action = 'admin.balance_inject'"
)->execute([':uid' => $userId]);

ciq_json(['cleared' => true, 'count' => $count]);
