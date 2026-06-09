-- ===========================================================================
-- Migration 0040 — Staff delegation permission flags
-- Allows a Super Admin to grant an Office Manager or Team Leader the right
-- to delegate specific create-permissions to staff below them.
--
-- The rule: a manager may only grant a permission they hold themselves AND
-- have been explicitly authorised to delegate by a Super Admin.
--
-- Office Manager: can_delegate_add_lead, can_delegate_add_agent,
--                 can_delegate_add_team_leader
-- Team Leader:    can_delegate_add_lead
-- ===========================================================================

ALTER TABLE admins ADD COLUMN can_delegate_add_lead         INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_delegate_add_agent        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_delegate_add_team_leader  INTEGER NOT NULL DEFAULT 0;

INSERT INTO schema_migrations (version, applied_at)
VALUES (40, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
