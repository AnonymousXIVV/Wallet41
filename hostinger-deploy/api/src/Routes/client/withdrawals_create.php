<?php
declare(strict_types=1);

/**
 * POST /api/client/withdrawals
 *
 * Submits a withdrawal request. The amount is HELD immediately by writing a
 * negative-amount Pending transactions row + debiting the balance column.
 * On admin approval the Pending row flips to Completed; on rejection it flips
 * to Reversed and the balance is credited back. This means the user's
 * displayed available balance is always the sum of Completed + Pending
 * outflows already netted (no separate "available vs pending" calculation
 * needed in the UI).
 *
 * KYC-gated: Not Submitted / Failed / Under Review can't withdraw.
 *
 * Body:
 *   asset         string  required  USD | BTC | ETH | USDT
 *   amount_minor  int     required  > 0
 *   destination   string  required  1..200 chars (bank acct, wallet address)
 *   network       string  optional  e.g. 'ERC20', 'TRC20', 'SWIFT'  (max 40)
 *   note          string  optional  free-form, max 500
 *
 * 201: { withdrawal: { id, asset, amount_minor, status, ... }, balances: {...} }
 * 400: invalid body
 * 409: KYC not approved
 * 422: insufficient balance
 */

use CIQ\AuditLog;
use CIQ\Db;
use CIQ\Lib\AdminNotify;
use CIQ\Lib\Pricing;
use CIQ\Lib\WithdrawalPolicy;
use CIQ\Middleware\AuthGuard;
use CIQ\Ulid;

const CIQ_W_ASSETS      = ['USD', 'BTC', 'ETH', 'USDT', 'CARD'];
const CIQ_W_DEST_MAX    = 200;
const CIQ_W_NETWORK_MAX = 40;
const CIQ_W_NOTE_MAX    = 500;

$user = AuthGuard::requireClient();

if ($user['kyc_status'] !== 'Approved') {
    ciq_error(
        'kyc_required',
        sprintf('your KYC status is "%s" — withdrawals require Approved KYC', $user['kyc_status']),
        409
    );
}

$body = ciq_json_body();

$asset = strtoupper(trim((string)($body['asset'] ?? '')));
if (!in_array($asset, CIQ_W_ASSETS, true)) {
    ciq_error('bad_request', 'asset must be one of: ' . implode(', ', CIQ_W_ASSETS), 400);
}
if (!isset($body['amount_minor']) || !is_int($body['amount_minor']) || $body['amount_minor'] <= 0) {
    ciq_error('bad_request', 'amount_minor must be a positive integer', 400);
}
$amountMinor = (int)$body['amount_minor'];

$destination = trim((string)($body['destination'] ?? ''));
if ($destination === '' || mb_strlen($destination) > CIQ_W_DEST_MAX) {
    ciq_error('bad_request', 'destination is required (1..' . CIQ_W_DEST_MAX . ' chars)', 400);
}
$network = trim((string)($body['network'] ?? ''));
if ($network === '') $network = null;
if ($network !== null && mb_strlen($network) > CIQ_W_NETWORK_MAX) {
    ciq_error('bad_request', 'network exceeds ' . CIQ_W_NETWORK_MAX . ' characters', 400);
}
$note = trim((string)($body['note'] ?? ''));
if ($note === '') $note = null;
if ($note !== null && mb_strlen($note) > CIQ_W_NOTE_MAX) {
    ciq_error('bad_request', 'note exceeds ' . CIQ_W_NOTE_MAX . ' characters', 400);
}

$pdo    = Db::pdo();
$column = Pricing::balanceColumn($asset);

// --- KYC-tier withdrawal cap (D17) ---
WithdrawalPolicy::enforce($user['id'], (string)$user['kyc_status'], $asset, $amountMinor);


$pdo->beginTransaction();
try {
    $balStmt = $pdo->prepare(
        'SELECT fiat_minor, fiat_currency, btc_sat, eth_wei_e9, usdt_minor, card_minor, updated_at
           FROM balances
          WHERE user_id = :uid'
    );
    $balStmt->execute([':uid' => $user['id']]);
    $bal = $balStmt->fetch();
    if (!$bal) {
        $pdo->rollBack();
        ciq_error('not_found', 'no balance row for this user', 404);
    }

    $current = (int)$bal[$column];
    if ($amountMinor > $current) {
        $pdo->rollBack();
        // Show human-readable display amounts (not raw minor units).
        $displayDivisor = match($asset) {
            'BTC'  => 1e8,
            'ETH'  => 1e9,
            default => 100, // USD, USDT, CARD (all stored in cents)
        };
        $displayLabel = $asset === 'CARD' ? 'USD' : $asset;
        $displayAvailable = number_format($current / $displayDivisor, 2);
        $displayRequested = number_format($amountMinor / $displayDivisor, $asset === 'BTC' ? 8 : ($asset === 'ETH' ? 6 : 2));
        ciq_error(
            'insufficient_funds',
            sprintf('you have $%s %s available; requested $%s', $displayAvailable, $displayLabel, $displayRequested),
            422
        );
    }

    $now    = gmdate('Y-m-d\TH:i:s\Z');
    $wid    = Ulid::generate();
    $txId   = Ulid::generate();
    $delta  = -$amountMinor;
    $desc   = "Withdrawal request ($asset) → $destination" . ($network ? " [$network]" : '');

    // 1. Hold: debit balance + insert Pending tx.
    $pdo->prepare(
        "UPDATE balances SET $column = $column + :delta, updated_at = :now WHERE user_id = :uid"
    )->execute([':delta' => $delta, ':now' => $now, ':uid' => $user['id']]);

    $pdo->prepare(
        "INSERT INTO transactions
            (id, user_id, type, asset, amount_minor, description, status, created_by, created_at)
         VALUES
            (:id, :uid, 'Withdraw', :asset, :amt, :desc, 'Pending', NULL, :now)"
    )->execute([
        ':id'    => $txId,
        ':uid'   => $user['id'],
        ':asset' => $asset,
        ':amt'   => $delta,
        ':desc'  => $desc,
        ':now'   => $now,
    ]);

    // 2. Withdrawals row.
    $pdo->prepare(
        "INSERT INTO withdrawals
            (id, user_id, asset, amount_minor, destination, network, note,
             status, hold_tx_id, created_at, updated_at)
         VALUES
            (:id, :uid, :asset, :amt, :dest, :net, :note,
             'Pending', :tx, :now, :now)"
    )->execute([
        ':id'    => $wid,
        ':uid'   => $user['id'],
        ':asset' => $asset,
        ':amt'   => $amountMinor,
        ':dest'  => $destination,
        ':net'   => $network,
        ':note'  => $note,
        ':tx'    => $txId,
        ':now'   => $now,
    ]);

    AuditLog::record([
        'action'         => 'client.withdrawal_request',
        'target_user_id' => $user['id'],
        'after'          => [
            'withdrawal_id' => $wid,
            'asset'         => $asset,
            'amount_minor'  => $amountMinor,
            'destination'   => $destination,
        ],
    ]);

    $pdo->commit();
} catch (\Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

// Fan out an admin notification to the assigned agent / TL / OM / SAs.
AdminNotify::emitForUser(
    $user['id'],
    'withdrawal',
    "Withdrawal request from {$user['name']}",
    "{$asset} {$amountMinor} (minor) → {$destination}",
    'withdrawal',
    $wid
);

// Refresh balances for response.
$balStmt->execute([':uid' => $user['id']]);
$newBal = $balStmt->fetch();

ciq_json([
    'withdrawal' => [
        'id'           => $wid,
        'asset'        => $asset,
        'amount_minor' => $amountMinor,
        'destination'  => $destination,
        'network'      => $network,
        'note'         => $note,
        'status'       => 'Pending',
        'hold_tx_id'   => $txId,
        'created_at'   => $now,
        'updated_at'   => $now,
    ],
    'balances' => [
        'fiat_minor'    => (int)$newBal['fiat_minor'],
        'fiat_currency' => $newBal['fiat_currency'],
        'btc_sat'       => (int)$newBal['btc_sat'],
        'eth_wei_e9'    => (int)$newBal['eth_wei_e9'],
        'usdt_minor'    => (int)$newBal['usdt_minor'],
        'card_minor'    => (int)$newBal['card_minor'],
        'updated_at'    => $newBal['updated_at'],
    ],
], 201);
