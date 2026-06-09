import React, { useState, useRef, useCallback } from 'react';

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0, 0, 0, 0.75)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 10000,
  padding: 16,
};

const cardStyle = {
  background: '#16191f',
  border: '1px solid rgba(255,255,255,0.09)',
  borderRadius: 18,
  padding: '28px 28px 24px',
  width: '100%',
  maxWidth: 460,
  color: '#f1f3f5',
  boxShadow: '0 32px 80px rgba(0,0,0,0.7)',
  fontFamily: 'inherit',
};

const titleStyle = {
  margin: 0,
  marginBottom: 12,
  fontSize: 17,
  fontWeight: 700,
  color: '#f1f3f5',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const messageStyle = {
  margin: 0,
  marginBottom: 24,
  fontSize: 14,
  lineHeight: 1.6,
  color: '#9ca3af',
  whiteSpace: 'pre-line',
};

const footerStyle = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
  flexWrap: 'wrap',
  paddingTop: 20,
  borderTop: '1px solid rgba(255,255,255,0.06)',
};

export function ConfirmModal({
  isOpen,
  title = 'Confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  const confirmClass = tone === 'danger' ? 'aax-modal-btn-danger' : 'aax-modal-btn-primary';
  const icon = tone === 'danger' ? '⚠️' : tone === 'warning' ? '⚠️' : null;

  const handleOverlayClick = () => {
    if (!isBusy && onCancel) onCancel();
  };

  return (
    <div
      style={overlayStyle}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aax-confirm-title"
    >
      <div style={cardStyle} onClick={(e) => e.stopPropagation()}>
        <h3 id="aax-confirm-title" style={titleStyle}>
          {icon && <span aria-hidden="true">{icon}</span>}
          <span>{title}</span>
        </h3>
        <div style={messageStyle}>{message}</div>
        <div style={footerStyle}>
          <button
            type="button"
            className="aax-modal-btn-secondary"
            onClick={onCancel}
            disabled={isBusy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={confirmClass}
            onClick={onConfirm}
            disabled={isBusy}
            autoFocus
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useConfirmDialog() {
  const [state, setState] = useState({
    isOpen: false,
    title: 'Confirm',
    message: '',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    tone: 'primary',
  });
  const resolverRef = useRef(null);

  const confirm = useCallback((opts = {}) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setState({
        isOpen: true,
        title: 'Confirm',
        message: '',
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
        tone: 'primary',
        ...opts,
      });
    });
  }, []);

  const handleConfirm = useCallback(() => {
    setState((s) => ({ ...s, isOpen: false }));
    if (resolverRef.current) {
      const r = resolverRef.current;
      resolverRef.current = null;
      r(true);
    }
  }, []);

  const handleCancel = useCallback(() => {
    setState((s) => ({ ...s, isOpen: false }));
    if (resolverRef.current) {
      const r = resolverRef.current;
      resolverRef.current = null;
      r(false);
    }
  }, []);

  const dialog = (
    <ConfirmModal
      isOpen={state.isOpen}
      title={state.title}
      message={state.message}
      confirmLabel={state.confirmLabel}
      cancelLabel={state.cancelLabel}
      tone={state.tone}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  );

  return [dialog, confirm];
}

export default ConfirmModal;
