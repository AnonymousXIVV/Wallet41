import React from 'react';

export default function ConfirmModal({
  message,
  onConfirm,
  onCancel,
  confirmLabel = 'Delete',
  confirmColor = '#F6465D',
}) {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div style={{
        background: '#16191f',
        border: '1px solid rgba(255,255,255,0.09)',
        borderRadius: 18,
        padding: '28px 28px 24px',
        maxWidth: 420,
        width: '90%',
        boxShadow: '0 32px 80px rgba(0,0,0,0.7)',
      }}>
        <div style={{ color: '#9ca3af', fontSize: 14, lineHeight: 1.65, marginBottom: 24 }}>
          {message}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '9px 22px',
              background: 'transparent',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 10,
              color: '#9ca3af',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: '9px 22px',
              background: confirmColor === '#F6465D' ? 'rgba(246,70,93,0.15)' : confirmColor,
              border: confirmColor === '#F6465D' ? '1px solid rgba(246,70,93,0.35)' : 'none',
              borderRadius: 10,
              color: confirmColor === '#F6465D' ? '#F6465D' : '#fff',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
