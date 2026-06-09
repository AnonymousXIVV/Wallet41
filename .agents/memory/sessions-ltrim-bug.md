---
name: Sessions ltrim JWT bug
description: ltrim strips a character set, not a prefix string — corrupts JWTs.
---

`ltrim($raw, 'Bearer ')` does NOT strip the prefix string `"Bearer "`. It strips any leading characters that appear in the character set `{B, e, a, r, ' '}`. Since JWTs start with `eyJ...`, the leading `e` gets stripped, producing `yJh...` — an invalid token that always fails signature verification → 401.

**Why:** PHP's `ltrim` second argument is a character mask, not a substring.

**How to apply:** Always strip bearer prefix with:
```php
$raw   = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? ''));
$token = str_starts_with($raw, 'Bearer ') ? substr($raw, 7) : $raw;
if ($token === '') $token = $_COOKIE['ciq_admin_jwt'] ?? '';
```
Or better: use `AuthGuard::requireAdmin()` / `AuthGuard::requireClient()` which call the correct `extractBearer()` regex internally.
