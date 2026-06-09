-- ===========================================================================
-- Migration 0042 — View Withdrawals permission flag
-- Adds a per-staff permission that controls whether an Office Manager,
-- Team Leader, or Agent can see the Withdrawals section inside Client
-- Management. Off by default; only a Super Admin can enable it.
-- ===========================================================================

ALTER TABLE admins ADD COLUMN can_view_withdrawals INTEGER NOT NULL DEFAULT 0;

INSERT INTO schema_migrations (version, applied_at)
VALUES (42, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
