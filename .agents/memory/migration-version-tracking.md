---
name: Migration version tracking
description: Each SQL migration file must self-insert into schema_migrations or it re-runs on every restart.
---

`Migrate::run()` applies each migration SQL file in a transaction but does NOT insert into `schema_migrations` itself — the SQL file must do it. Every migration must end with:

```sql
INSERT INTO schema_migrations (version, applied_at)
VALUES (<N>, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
```

**Why:** The runner checks `version > current` using `MAX(version)` from `schema_migrations`. Without the INSERT, `schemaVersion()` never advances and the migration re-runs every time the server starts. Since all DDL uses `CREATE TABLE IF NOT EXISTS`, this is idempotent but wasteful — and any non-idempotent statements (INSERT seed data, ALTER TABLE) would run repeatedly.

**How to apply:** When writing a new migration file, always include the self-insert as the last statement.
