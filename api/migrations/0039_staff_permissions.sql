-- ===========================================================================
-- Migration 0039 — Staff permission flags
-- Adds per-account permission toggles that Super Admin can switch on/off
-- for Office Manager, Team Leader, and Agent accounts.
--
-- Office Manager: can_add_lead, can_add_agent, can_add_team_leader
-- Team Leader:    can_add_lead, can_add_agent
-- Agent:          can_add_lead
-- ===========================================================================

ALTER TABLE admins ADD COLUMN can_add_lead         INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_add_agent        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_add_team_leader  INTEGER NOT NULL DEFAULT 0;

INSERT INTO schema_migrations (version, applied_at)
VALUES (39, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
