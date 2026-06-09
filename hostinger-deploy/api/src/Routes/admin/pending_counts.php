<?php
declare(strict_types=1);

/**
 * GET /api/admin/pending-counts
 *
 * Returns the number of items awaiting review by the authenticated admin.
 * Super Admins see all pending withdrawals + all pending deposit requests.
 * Other roles currently receive zeros (feature is SA-only for now).
 *
 * 200: { withdrawals: int, deposits: int }
 */

use CIQ\Db;
use CIQ\Middleware\AuthGuard;

$actor = AuthGuard::requireAdmin();

$pdo = Db::pdo();

if ($actor['role'] === 'Super Admin') {
    $wStmt = $pdo->query("SELECT COUNT(*) FROM withdrawals WHERE status = 'Pending'");
    $pendingWithdrawals = (int) $wStmt->fetchColumn();

    $dStmt = $pdo->query("SELECT COUNT(*) FROM deposit_requests WHERE status = 'Pending'");
    $pendingDeposits = (int) $dStmt->fetchColumn();
} else {
    $pendingWithdrawals = 0;
    $pendingDeposits    = 0;
}

ciq_json([
    'withdrawals' => $pendingWithdrawals,
    'deposits'    => $pendingDeposits,
]);
