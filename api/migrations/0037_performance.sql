-- ===========================================================================
-- Chain-IQ — migration 0037: performance indexes for concurrent load
--
-- Adds indexes that matter when 100+ staff and 500+ users are active
-- simultaneously. All use CREATE INDEX IF NOT EXISTS so re-running is safe.
-- ===========================================================================

-- users.status is filtered on every list query (Active / Suspended / Blocked)
-- and on login. The partial index skips soft-deleted rows so it stays narrow.
CREATE INDEX IF NOT EXISTS idx_users_status_live
    ON users(status) WHERE deleted_at IS NULL;

-- Composite index for session list queries that filter by type AND look up
-- active sessions (logged_out_at IS NULL). Covers the SA sessions panel
-- which is polled frequently when many staff are online.
CREATE INDEX IF NOT EXISTS idx_sessions_type_active
    ON sessions(user_type, last_seen_at DESC) WHERE logged_out_at IS NULL;

-- Heartbeat writes close the open page-visit row for a session
-- (WHERE session_id = ? AND exited_at IS NULL). Without this index
-- that scan runs over every visit row for the session.
CREATE INDEX IF NOT EXISTS idx_spv_open
    ON session_page_visits(session_id) WHERE exited_at IS NULL;

-- Deposit requests filtered by user + status are common in the client wallet.
CREATE INDEX IF NOT EXISTS idx_deposits_user_status
    ON deposit_requests(user_id, status);

-- Withdrawals are polled by both clients (their own) and admins (all pending).
CREATE INDEX IF NOT EXISTS idx_withdrawals_user
    ON withdrawals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status
    ON withdrawals(status, created_at DESC);

INSERT INTO schema_migrations (version, applied_at)
VALUES (37, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
