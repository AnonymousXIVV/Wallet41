-- ===========================================================================
-- Chain-IQ — migration 0038: fix admin FK constraints that block deletes
--
-- Two problems:
--   1. sent_notifications_log.admin_id is NOT NULL but has ON DELETE SET NULL —
--      a contradiction. SQLite tries to SET NULL, hits the NOT NULL constraint,
--      and rolls back the whole delete. Fix: remove the NOT NULL.
--
--   2. cards.issued_by is NOT NULL with no ON DELETE action (defaults to
--      RESTRICT). Deleting any admin who ever issued a card is blocked.
--      Fix: make it nullable + ON DELETE SET NULL.
--
-- SQLite cannot ALTER existing constraints, so both tables are recreated.
-- ===========================================================================

-- 1. Fix sent_notifications_log: drop NOT NULL on admin_id ----------------

CREATE TABLE sent_notifications_log_v3 (
  id               TEXT PRIMARY KEY,
  admin_id         TEXT    REFERENCES admins(id) ON DELETE SET NULL,
  admin_name       TEXT    NOT NULL,
  kind             TEXT    NOT NULL DEFAULT 'info'
                     CHECK (kind IN ('info','security','transaction','system','warning','blocked','failed')),
  message          TEXT    NOT NULL,
  is_broadcast     INTEGER NOT NULL DEFAULT 0,
  user_id          TEXT    REFERENCES users(id) ON DELETE SET NULL,
  user_name        TEXT,
  user_email       TEXT,
  recipient_count  INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT    NOT NULL,
  recalled_at      TEXT,
  recalled_count   INTEGER
);

INSERT INTO sent_notifications_log_v3
  SELECT id, admin_id, admin_name, kind, message, is_broadcast,
         user_id, user_name, user_email, recipient_count, created_at,
         recalled_at, recalled_count
  FROM sent_notifications_log;

DROP TABLE sent_notifications_log;
ALTER TABLE sent_notifications_log_v3 RENAME TO sent_notifications_log;

CREATE INDEX IF NOT EXISTS idx_snl_admin_time ON sent_notifications_log (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_snl_time       ON sent_notifications_log (created_at DESC);

-- 2. Fix cards: make issued_by nullable + ON DELETE SET NULL ---------------

CREATE TABLE cards_v2 (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('Premium','Gold','Platinum')),
  pin_hash      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Frozen','Blocked')),
  issued_by     TEXT REFERENCES admins(id) ON DELETE SET NULL,
  issued_at     TEXT NOT NULL,
  revoked_at    TEXT,
  revoked_by    TEXT REFERENCES admins(id) ON DELETE SET NULL,
  revoke_reason TEXT,
  limits_json   TEXT,
  pan           TEXT,
  cvv           TEXT,
  expiry_month  INTEGER,
  expiry_year   INTEGER
);

INSERT INTO cards_v2
  SELECT id, user_id, type, pin_hash, status, issued_by, issued_at,
         revoked_at, revoked_by, revoke_reason, limits_json, pan, cvv,
         expiry_month, expiry_year
  FROM cards;

DROP TABLE cards;
ALTER TABLE cards_v2 RENAME TO cards;

-- 3. Record migration ------------------------------------------------------
INSERT INTO schema_migrations (version, applied_at)
VALUES (38, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
