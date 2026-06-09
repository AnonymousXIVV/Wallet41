<?php
declare(strict_types=1);

/**
 * PATCH /api/admin/staff/{id}/permissions
 *
 * Manages per-staff permission flags with a cascading delegation model:
 *
 *   Super Admin — can set ALL flags on any non-SA staff member, including
 *                 the delegate flags that let managers pass permissions
 *                 down to their subordinates.
 *
 *   Office Manager — may set action flags (not delegate flags) on Team Leaders
 *                    and Agents within their own office, but ONLY for flags
 *                    where the OM:
 *                      a) holds the action permission themselves, AND
 *                      b) holds the corresponding delegate flag.
 *
 *   Team Leader    — may set agent-applicable action flags on Agents within
 *                    their own team, but ONLY if the TL holds both the action
 *                    flag AND the corresponding delegate flag.
 *
 * Action flags (what the staff member can actually do):
 *   All roles:       can_add_lead, can_edit_balance, can_edit_crypto_addresses,
 *                    can_edit_cards, can_toggle_trades
 *   OM + TL only:   can_add_agent
 *   OM only:        can_add_team_leader
 *
 * Delegation flags (Super Admin only can grant these to OM/TL):
 *   OM + TL:  can_delegate_add_lead, can_delegate_edit_balance,
 *             can_delegate_edit_crypto_addresses, can_delegate_edit_cards,
 *             can_delegate_toggle_trades
 *   OM only:  can_delegate_add_agent, can_delegate_add_team_leader
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Middleware\AuthGuard;

$actor = AuthGuard::requireAdmin();

$actorRole       = $actor['role'];
$isSuperAdmin    = $actorRole === 'Super Admin';
$isOfficeManager = $actorRole === 'Office Manager';
$isTeamLeader    = $actorRole === 'Team Leader';

if (!$isSuperAdmin && !$isOfficeManager && !$isTeamLeader) {
    ciq_error('forbidden', 'insufficient role to change staff permissions', 403);
}

$staffId = trim((string)($_GET['staff_id'] ?? ''));
if ($staffId === '') {
    ciq_error('bad_request', 'staff id is required', 400);
}

$pdo = Db::pdo();

$cols = 'id, name, role, office_id, team_id,
         can_add_lead, can_add_agent, can_add_team_leader,
         can_edit_balance, can_edit_crypto_addresses, can_edit_cards, can_toggle_trades,
         can_view_withdrawals,
         can_delegate_add_lead, can_delegate_add_agent, can_delegate_add_team_leader,
         can_delegate_edit_balance, can_delegate_edit_crypto_addresses,
         can_delegate_edit_cards, can_delegate_toggle_trades';

$targetStmt = $pdo->prepare("SELECT $cols FROM admins WHERE id = :id LIMIT 1");
$targetStmt->execute([':id' => $staffId]);
$target = $targetStmt->fetch();

if (!$target) {
    ciq_error('not_found', 'staff member not found', 404);
}
if ($target['role'] === 'Super Admin') {
    ciq_error('forbidden', 'cannot modify permissions of another Super Admin', 403);
}

// ── Non-Super-Admin scope checks ─────────────────────────────────────────────
if (!$isSuperAdmin) {
    if ($target['role'] === 'Office Manager') {
        ciq_error('forbidden', 'you cannot modify an Office Manager\'s permissions', 403);
    }
    if ($isOfficeManager && $target['office_id'] !== $actor['office_id']) {
        ciq_error('forbidden', 'target staff member is not in your office', 403);
    }
    if ($isTeamLeader) {
        if ($target['role'] !== 'Agent') {
            ciq_error('forbidden', 'team leaders may only adjust agent permissions', 403);
        }
        if ($target['team_id'] !== $actor['team_id']) {
            ciq_error('forbidden', 'target agent is not in your team', 403);
        }
    }
}

// ── Permission maps ──────────────────────────────────────────────────────────

// Every action flag and its corresponding delegate flag
$actionToDelegateMap = [
    'can_add_lead'              => 'can_delegate_add_lead',
    'can_add_agent'             => 'can_delegate_add_agent',
    'can_add_team_leader'       => 'can_delegate_add_team_leader',
    'can_edit_balance'          => 'can_delegate_edit_balance',
    'can_edit_crypto_addresses' => 'can_delegate_edit_crypto_addresses',
    'can_edit_cards'            => 'can_delegate_edit_cards',
    'can_toggle_trades'         => 'can_delegate_toggle_trades',
];

// Action flags each target role may hold
$roleGrantableActions = [
    'Office Manager' => ['can_add_lead', 'can_add_agent', 'can_add_team_leader', 'can_edit_balance', 'can_edit_crypto_addresses', 'can_edit_cards', 'can_toggle_trades', 'can_view_withdrawals'],
    'Team Leader'    => ['can_add_lead', 'can_add_agent', 'can_edit_balance', 'can_edit_crypto_addresses', 'can_edit_cards', 'can_toggle_trades', 'can_view_withdrawals'],
    'Agent'          => ['can_add_lead', 'can_edit_balance', 'can_edit_crypto_addresses', 'can_edit_cards', 'can_toggle_trades', 'can_view_withdrawals'],
];

// Delegate flags each target role may hold (SA grants these)
$roleGrantableDelegate = [
    'Office Manager' => ['can_delegate_add_lead', 'can_delegate_add_agent', 'can_delegate_add_team_leader', 'can_delegate_edit_balance', 'can_delegate_edit_crypto_addresses', 'can_delegate_edit_cards', 'can_delegate_toggle_trades'],
    'Team Leader'    => ['can_delegate_add_lead', 'can_delegate_edit_balance', 'can_delegate_edit_crypto_addresses', 'can_delegate_edit_cards', 'can_delegate_toggle_trades'],
    'Agent'          => [],
];

// ── Build allowed column set ─────────────────────────────────────────────────
$allowedCols = [];
$targetRole  = $target['role'];

if ($isSuperAdmin) {
    $allowedCols = array_merge(
        $roleGrantableActions[$targetRole]  ?? [],
        $roleGrantableDelegate[$targetRole] ?? []
    );
} elseif ($isOfficeManager) {
    // OM may grant action flags to TLs/Agents that:
    //   a) are appropriate for the target role, AND
    //   b) the OM holds both the action flag AND the delegate flag
    $grantable = $roleGrantableActions[$targetRole] ?? [];
    foreach ($grantable as $actionCol) {
        $delegateCol = $actionToDelegateMap[$actionCol] ?? null;
        if ($delegateCol && !empty($actor[$actionCol]) && !empty($actor[$delegateCol])) {
            $allowedCols[] = $actionCol;
        }
    }
} elseif ($isTeamLeader) {
    // TL may grant agent-appropriate action flags if they hold both flags
    $grantable = $roleGrantableActions['Agent'] ?? [];
    foreach ($grantable as $actionCol) {
        $delegateCol = $actionToDelegateMap[$actionCol] ?? null;
        if ($delegateCol && !empty($actor[$actionCol]) && !empty($actor[$delegateCol])) {
            $allowedCols[] = $actionCol;
        }
    }
}

if ($allowedCols === []) {
    ciq_error('forbidden', 'you do not have delegation rights to change any permissions for this staff member', 403);
}

// ── Apply requested changes ──────────────────────────────────────────────────
$body    = ciq_json_body();
$updates = [];
$before  = [];
$after   = [];

foreach ($allowedCols as $col) {
    if (!array_key_exists($col, $body)) {
        continue;
    }
    $val = $body[$col] ? 1 : 0;
    $updates[$col] = $val;
    $before[$col]  = (int)($target[$col] ?? 0);
    $after[$col]   = $val;
}

if ($updates === []) {
    ciq_error('bad_request', 'no valid permission fields to update', 400);
}

$setParts = [];
$params   = [':id' => $staffId];
foreach ($updates as $col => $val) {
    $setParts[]      = "$col = :$col";
    $params[":$col"] = $val;
}
$sql = 'UPDATE admins SET ' . implode(', ', $setParts) . ' WHERE id = :id';

$pdo->beginTransaction();
try {
    $pdo->prepare($sql)->execute($params);

    AuditLog::record([
        'action'          => 'admin.staff_permissions_update',
        'actor_admin_id'  => $actor['id'],
        'actor_role'      => $actorRole,
        'target_admin_id' => $staffId,
        'before'          => $before,
        'after'           => $after,
    ]);

    $pdo->commit();
} catch (\Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

$freshStmt = $pdo->prepare("SELECT $cols FROM admins WHERE id = :id LIMIT 1");
$freshStmt->execute([':id' => $staffId]);
$fresh = $freshStmt->fetch();

ciq_json([
    'staff' => [
        'id'                                => $fresh['id'],
        'role'                              => $fresh['role'],
        'can_add_lead'                      => (bool)$fresh['can_add_lead'],
        'can_add_agent'                     => (bool)$fresh['can_add_agent'],
        'can_add_team_leader'               => (bool)$fresh['can_add_team_leader'],
        'can_edit_balance'                  => (bool)$fresh['can_edit_balance'],
        'can_edit_crypto_addresses'         => (bool)$fresh['can_edit_crypto_addresses'],
        'can_edit_cards'                    => (bool)$fresh['can_edit_cards'],
        'can_toggle_trades'                 => (bool)$fresh['can_toggle_trades'],
        'can_view_withdrawals'              => (bool)$fresh['can_view_withdrawals'],
        'can_delegate_add_lead'             => (bool)$fresh['can_delegate_add_lead'],
        'can_delegate_add_agent'            => (bool)$fresh['can_delegate_add_agent'],
        'can_delegate_add_team_leader'      => (bool)$fresh['can_delegate_add_team_leader'],
        'can_delegate_edit_balance'         => (bool)$fresh['can_delegate_edit_balance'],
        'can_delegate_edit_crypto_addresses'=> (bool)$fresh['can_delegate_edit_crypto_addresses'],
        'can_delegate_edit_cards'           => (bool)$fresh['can_delegate_edit_cards'],
        'can_delegate_toggle_trades'        => (bool)$fresh['can_delegate_toggle_trades'],
    ],
]);
