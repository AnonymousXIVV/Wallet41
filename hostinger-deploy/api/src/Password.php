<?php
declare(strict_types=1);

namespace CIQ;

/**
 * Password hashing wrapper.
 *
 * Prefers Argon2id where the PHP build supports it (modern Linux + libsodium);
 * falls back to bcrypt cost 12 otherwise. Both algorithms are recognised by
 * password_verify(), so existing bcrypt hashes in the DB keep working without
 * a migration — we just opportunistically rehash on next login (see callers
 * using needsRehash()).
 *
 * verify() is constant-time (delegates to PHP's password_verify).
 */
final class Password
{
    private const BCRYPT_COST = 12;

    /** Argon2id parameters: ~ 64 MiB / 4 iterations / 2 threads. */
    private const ARGON_MEM     = 65536;   // KiB
    private const ARGON_TIME    = 4;
    private const ARGON_THREADS = 2;

    public static function hash(string $plain): string
    {
        if ($plain === '') {
            throw new \InvalidArgumentException('password cannot be empty');
        }
        [$algo, $opts] = self::preferred();
        $hash = password_hash($plain, $algo, $opts);
        if ($hash === false) {
            throw new \RuntimeException('password_hash failed');
        }
        return $hash;
    }

    public static function verify(string $plain, string $hash): bool
    {
        if ($plain === '' || $hash === '') {
            return false;
        }
        return password_verify($plain, $hash);
    }

    /** True if the stored hash should be re-hashed (cost or algo changed). */
    public static function needsRehash(string $hash): bool
    {
        [$algo, $opts] = self::preferred();
        return password_needs_rehash($hash, $algo, $opts);
    }

    /**
     * Returns [algo_constant, options_array] for the preferred algorithm
     * available on this build.
     *
     * @return array{0:string|int,1:array<string,mixed>}
     */
    private static function preferred(): array
    {
        if (defined('PASSWORD_ARGON2ID')) {
            return [PASSWORD_ARGON2ID, [
                'memory_cost' => self::ARGON_MEM,
                'time_cost'   => self::ARGON_TIME,
                'threads'     => self::ARGON_THREADS,
            ]];
        }
        return [PASSWORD_BCRYPT, ['cost' => self::BCRYPT_COST]];
    }
}
