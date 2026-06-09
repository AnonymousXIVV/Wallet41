-- ===========================================================================
-- Migration 0041 — Extended staff permission flags
-- Adds four new action permissions (balance editing, crypto addresses,
-- card management, trades toggle) plus their corresponding delegation flags
-- that Super Admin can grant to Office Managers / Team Leaders.
--
-- Office Manager / Team Leader / Agent: can_edit_balance,
--   can_edit_crypto_addresses, can_edit_cards, can_toggle_trades
-- Delegate flags (OM + TL): can_delegate_edit_balance,
--   can_delegate_edit_crypto_addresses, can_delegate_edit_cards,
--   can_delegate_toggle_trades
-- ===========================================================================

ALTER TABLE admins ADD COLUMN can_edit_balance              INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_edit_crypto_addresses     INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_edit_cards                INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_toggle_trades             INTEGER NOT NULL DEFAULT 0;

ALTER TABLE admins ADD COLUMN can_delegate_edit_balance              INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_delegate_edit_crypto_addresses     INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_delegate_edit_cards                INTEGER NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN can_delegate_toggle_trades             INTEGER NOT NULL DEFAULT 0;

INSERT INTO schema_migrations (version, applied_at)
VALUES (41, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
