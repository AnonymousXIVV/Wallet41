<?php
declare(strict_types=1);

namespace CIQ\Lib;

use CIQ\Db;

/**
 * Withdrawal limits per KYC tier.
 *
 * Per-asset daily/monthly caps in MINOR units. Tier name is the user's
 * `kyc_status` — only 'Approved' clients can withdraw at all (gated upstream
 * in withdrawals_create.php), but we still index by status string so future
 * tiered KYC ('Approved Tier 2', etc.) can slot in cleanly.
 *
 * Numbers below are placeholders sized to feel realistic for a managed-
 * simulation crypto bank without being permissive enough to drain the table
 * in one click. Easy to swap for an admin-configurable table later.
 */
final class WithdrawalPolicy
{
    /**
     * @return array<string, array{daily:int, monthly:int}>
     */
    private static function caps(): array
    {
        return [
            'USD'  => ['daily' =>  5_000_00,        'monthly' =>  50_000_00      ], // $5,000 / $50,000 (cents)
            'CARD' => ['daily' =>  5_000_00,        'monthly' =>  50_000_00      ], // $5,000 / $50,000 (cents, card_minor)
            'BTC'  => ['daily' =>    50_000_000,    'monthly' =>   500_000_000   ], // 0.5 / 5 BTC (sat)
            'ETH'  => ['daily' => 10_000_000_000,   'monthly' => 100_000_000_000 ], // 10 / 100 ETH (gwei)
            'USDT' => ['daily' =>  5_000_000_000,   'monthly' =>  50_000_000_000 ], // 5,000 / 50,000 USDT (micro-USDT, 6 dec)
        ];
    }

    /**
     * Throws via ciq_error() if this withdrawal would exceed the daily or
     * monthly cap. Otherwise returns silently.
     */
    public static function enforce(string $userId, string $kycTier, string $asset, int $amountMinor): void
    {
        $caps = self::caps()[$asset] ?? null;
        if ($caps === null) return;          // unknown asset → upstream validation will catch

        $pdo = Db::pdo();

        $dayStart   = gmdate('Y-m-d\T00:00:00\Z');
        $monthStart = gmdate('Y-m-01\T00:00:00\Z');

        $sumStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(amount_minor), 0) AS total
               FROM withdrawals
              WHERE user_id = :uid
                AND asset = :asset
                AND status IN ('Pending','Approved')
                AND created_at >= :since"
        );

        $sumStmt->execute([':uid' => $userId, ':asset' => $asset, ':since' => $dayStart]);
        $today = (int)$sumStmt->fetchColumn();
        if ($today + $amountMinor > $caps['daily']) {
            ciq_error(
                'limit_exceeded',
                sprintf('daily withdrawal cap for %s is %d (already used %d)', $asset, $caps['daily'], $today),
                422
            );
        }

        $sumStmt->execute([':uid' => $userId, ':asset' => $asset, ':since' => $monthStart]);
        $month = (int)$sumStmt->fetchColumn();
        if ($month + $amountMinor > $caps['monthly']) {
            ciq_error(
                'limit_exceeded',
                sprintf('monthly withdrawal cap for %s is %d (already used %d)', $asset, $caps['monthly'], $month),
                422
            );
        }
    }

    /** Surface the caps so the UI can show "x of y used today". */
    public static function describe(): array
    {
        return self::caps();
    }
}
