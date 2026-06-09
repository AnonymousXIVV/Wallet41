---
name: Sessions role string format
description: Admin role values in DB/JWT use title-case with spaces, not snake_case.
---

The `admins.role` column stores values as title-case strings with spaces:
- `"Super Admin"`, `"Office Manager"`, `"Team Leader"`, `"Agent"`

These exact strings are embedded in the JWT payload when `Jwt::sign()` is called with `$admin['role']`.

**Why:** The DB schema uses human-readable strings. No normalization happens at login time.

**How to apply:** Any PHP endpoint doing a role check against the JWT payload (or DB row) must use the title-case format. Use `'Super Admin'`, not `'super_admin'`. Endpoints that use `AuthGuard::requireAdmin()` get the role from the DB row — same format applies.
