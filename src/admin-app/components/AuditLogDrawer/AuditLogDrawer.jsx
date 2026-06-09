import React, { useState, useEffect, useRef, useCallback } from 'react';
import { listRecentAuditLog } from '../../adminApi';

const REFRESH_MS = 30_000;

function timeAgo(iso) {
  if (!iso) return '—';
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const ACTION_ICON = {
  'admin.kyc': '🪪',
  'admin.block': '🔒',
  'admin.unblock': '🔓',
  'admin.create': '➕',
  'admin.delete': '🗑',
  'admin.update': '✏️',
  'admin.assign': '📌',
  'admin.deposit': '💰',
  'admin.withdraw': '💸',
  'admin.card': '💳',
  'admin.login': '🔑',
  'admin.password': '🔐',
  'admin.settings': '⚙️',
  'admin.trade': '📈',
  'admin.balance': '⚖️',
};

function getActionIcon(action) {
  if (!action) return '📋';
  for (const [key, icon] of Object.entries(ACTION_ICON)) {
    if (action.toLowerCase().includes(key.replace('admin.', ''))) return icon;
  }
  return '📋';
}

function getActionColor(action) {
  if (!action) return '#9ca3af';
  const a = action.toLowerCase();
  if (a.includes('block')) return '#F6465D';
  if (a.includes('unblock')) return '#0ECB81';
  if (a.includes('delete') || a.includes('revoke')) return '#F6465D';
  if (a.includes('create') || a.includes('approve')) return '#0ECB81';
  if (a.includes('kyc')) return '#3498db';
  if (a.includes('deposit') || a.includes('balance')) return '#45d2a0';
  if (a.includes('withdraw')) return '#F0B90B';
  if (a.includes('card')) return '#a78bfa';
  if (a.includes('settings')) return '#F0B90B';
  return '#9ca3af';
}

export default function AuditLogDrawer() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [filter, setFilter] = useState('');
  const intervalRef = useRef(null);
  const drawerRef = useRef(null);

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const data = await listRecentAuditLog({ limit: 50 });
      setEntries(data || []);
      setLastRefreshed(new Date());
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      load(true);
      intervalRef.current = setInterval(() => load(false), REFRESH_MS);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const filtered = filter.trim()
    ? entries.filter(e => {
        const q = filter.toLowerCase();
        return (
          (e.action || '').toLowerCase().includes(q) ||
          (e.actor_name || e.actorName || '').toLowerCase().includes(q) ||
          (e.details || '').toLowerCase().includes(q) ||
          (e.target_name || e.targetName || '').toLowerCase().includes(q)
        );
      })
    : entries;

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={() => setOpen(v => !v)}
        title="Audit Log"
        style={{
          position: 'fixed',
          bottom: 28,
          right: 28,
          zIndex: 8500,
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: open ? 'rgba(240,185,11,0.2)' : 'rgba(22,25,31,0.95)',
          border: `2px solid ${open ? '#F0B90B' : 'rgba(255,255,255,0.12)'}`,
          color: open ? '#F0B90B' : '#9ca3af',
          fontSize: 20,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: open
            ? '0 0 24px rgba(240,185,11,0.35), 0 8px 32px rgba(0,0,0,0.5)'
            : '0 8px 32px rgba(0,0,0,0.5)',
          transition: 'all 0.2s',
          backdropFilter: 'blur(8px)',
        }}
      >
        🕐
      </button>

      {/* Backdrop */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 8600,
            background: 'rgba(0,0,0,0.45)',
            backdropFilter: 'blur(2px)',
          }}
        />
      )}

      {/* Drawer */}
      <div
        ref={drawerRef}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 420,
          maxWidth: '100vw',
          zIndex: 8700,
          background: '#16191f',
          borderLeft: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '-24px 0 80px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          transform: open ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.28s cubic-bezier(0.4, 0, 0.2, 1)',
          pointerEvents: open ? 'all' : 'none',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '22px 20px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          background: 'linear-gradient(160deg, rgba(240,185,11,0.08) 0%, #1a1d24 60%)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#f1f3f5', letterSpacing: '-0.2px' }}>🕐 Audit Log</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>
                Last 50 admin actions
                {lastRefreshed && (
                  <span style={{ marginLeft: 8, color: '#4b5563' }}>· refreshed {timeAgo(lastRefreshed.toISOString())}</span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                onClick={() => load(true)}
                disabled={loading}
                title="Refresh"
                style={{
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
                  color: loading ? '#4b5563' : '#9ca3af', borderRadius: 9, width: 32, height: 32,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: loading ? 'default' : 'pointer', fontSize: 13, transition: 'all 0.15s',
                }}
              >
                ↻
              </button>
              <button
                onClick={() => setOpen(false)}
                style={{
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                  color: '#6b7280', borderRadius: 9, width: 32, height: 32,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', fontSize: 14,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Search */}
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#4b5563', fontSize: 13, pointerEvents: 'none' }}>🔍</span>
            <input
              type="text"
              placeholder="Filter by action, admin, or detail…"
              value={filter}
              onChange={e => setFilter(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 10, padding: '8px 12px 8px 32px',
                color: '#f1f3f5', fontSize: 13, outline: 'none',
              }}
            />
          </div>
        </div>

        {/* Entry list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {loading && entries.length === 0 && (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#4b5563', fontSize: 13 }}>
              Loading…
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div style={{ padding: '40px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
              <div style={{ color: '#6b7280', fontSize: 13 }}>
                {filter ? 'No entries match your filter.' : 'No audit entries yet.'}
              </div>
            </div>
          )}

          {filtered.map((entry, i) => {
            const action = entry.action || '';
            const actor = entry.actor_name || entry.actorName || 'Unknown';
            const detail = entry.details || entry.description || '';
            const target = entry.target_name || entry.targetName || '';
            const ts = entry.created_at || entry.createdAt || entry.timestamp;
            const color = getActionColor(action);
            const icon = getActionIcon(action);
            const prev = i > 0 ? filtered[i - 1] : null;
            const prevTs = prev ? new Date(prev.created_at || prev.createdAt || prev.timestamp) : null;
            const thisTs = ts ? new Date(ts) : null;
            const showDateBadge = !prevTs || !thisTs || prevTs.toDateString() !== thisTs.toDateString();

            return (
              <React.Fragment key={entry.id || i}>
                {showDateBadge && thisTs && (
                  <div style={{
                    padding: '10px 20px 6px',
                    fontSize: 10, color: '#4b5563', fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.06em',
                  }}>
                    {thisTs.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </div>
                )}
                <div style={{
                  display: 'flex', gap: 12, padding: '10px 20px',
                  borderBottom: '1px solid rgba(255,255,255,0.04)',
                  transition: 'background 0.12s',
                }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  {/* Icon */}
                  <div style={{
                    width: 34, height: 34, borderRadius: 9, flexShrink: 0,
                    background: `${color}15`, border: `1px solid ${color}30`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 15, marginTop: 1,
                  }}>
                    {icon}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color, lineHeight: 1.3 }}>
                        {action || 'Action'}
                      </div>
                      <div style={{ fontSize: 10, color: '#4b5563', whiteSpace: 'nowrap', flexShrink: 0, paddingTop: 1 }}>
                        {timeAgo(ts)}
                      </div>
                    </div>
                    {detail && (
                      <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 3, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {detail}
                      </div>
                    )}
                    <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, color: '#F0B90B', fontWeight: 600 }}>{actor}</span>
                      {target && (
                        <>
                          <span style={{ fontSize: 10, color: '#374151' }}>→</span>
                          <span style={{ fontSize: 10, color: '#6b7280' }}>{target}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          background: '#13161b',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <span style={{ fontSize: 11, color: '#4b5563' }}>
            {filtered.length} entr{filtered.length !== 1 ? 'ies' : 'y'}
            {filter && ` matching "${filter}"`}
          </span>
          <span style={{ fontSize: 11, color: '#374151' }}>Auto-refreshes every 30s</span>
        </div>
      </div>
    </>
  );
}
