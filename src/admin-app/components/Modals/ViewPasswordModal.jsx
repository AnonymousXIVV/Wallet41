import React, { useState } from 'react';

const ViewPasswordModal = ({ isOpen, onClose, lead }) => {
  const [showPwd, setShowPwd] = useState(false);

  if (!isOpen || !lead) return null;

  const name = lead.name || `${lead.firstName || ''} ${lead.lastName || ''}`.trim() || lead.email || 'this client';
  const clientPassword = lead.clientPassword || lead.client_password || '';

  const handleCopy = () => {
    if (!clientPassword) return;
    navigator.clipboard.writeText(clientPassword).catch(() => {});
  };

  return (
    <div className="aax-modal-overlay" onClick={onClose}>
      <div className="aax-modal-content" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
        <div className="aax-modal-header">
          <h3>Client Password — {name}</h3>
          <button className="aax-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="aax-modal-body" style={{ padding: '20px 24px' }}>
          {clientPassword ? (
            <>
              <p style={{ marginBottom: 12, color: '#555', fontSize: 14 }}>
                This is the plain-text password last set for this client.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="aax-input"
                  type={showPwd ? 'text' : 'password'}
                  value={clientPassword}
                  readOnly
                  style={{ flex: 1, fontFamily: 'monospace' }}
                />
                <button
                  type="button"
                  className="aax-small-btn"
                  onClick={() => setShowPwd((v) => !v)}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  {showPwd ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="aax-small-btn"
                  onClick={handleCopy}
                  title="Copy to clipboard"
                >
                  Copy
                </button>
              </div>
            </>
          ) : (
            <p style={{ color: '#888', fontSize: 14 }}>
              No plain-text password is recorded for this client. The client may have set their own password through the portal.
            </p>
          )}
        </div>

        <div className="aax-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 24px', borderTop: '1px solid #e1e5e9' }}>
          <button className="aax-btn aax-btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default ViewPasswordModal;
