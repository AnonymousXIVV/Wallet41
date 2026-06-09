import React, { useState, useEffect, useContext } from 'react';
import { NotificationContext } from '../../App';
import { adminSetClientPassword } from '../../adminApi';

const SetPasswordModal = ({ isOpen, onClose, lead, onSuccess }) => {
  const showNotification = useContext(NotificationContext);
  const [password, setPassword] = useState('');
  const [saving, setSaving]     = useState(false);

  useEffect(() => {
    setPassword('');
    setSaving(false);
  }, [lead?.id, isOpen]);

  if (!isOpen || !lead) return null;

  const clientName = lead.name
    || `${lead.first_name || lead.firstName || ''} ${lead.last_name || lead.lastName || ''}`.trim()
    || lead.email
    || 'this client';

  const handleSave = async () => {
    const pwd = password.trim();
    if (!pwd) {
      showNotification('Please enter a password.', 'error');
      return;
    }
    setSaving(true);
    try {
      await adminSetClientPassword(lead.id, pwd);
      if (onSuccess) onSuccess(pwd);
      showNotification(`Password updated for ${clientName}.`, 'success');
      setPassword('');
      onClose();
    } catch (err) {
      showNotification(`Failed to set password: ${err.message || 'unknown error'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="aax-modal-overlay" onClick={onClose}>
      <div
        className="aax-modal-content"
        style={{ maxWidth: 420 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aax-modal-header">
          <h3>Set Password — {clientName}</h3>
          <button className="aax-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="aax-modal-body" style={{ padding: '20px 24px' }}>
          <div className="aax-field-group">
            <label style={{ fontWeight: 600, marginBottom: 6, display: 'block' }}>
              New Password
            </label>
            <input
              className="aax-input"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') onClose(); }}
              placeholder="Enter new password"
              autoComplete="off"
              autoFocus
            />
          </div>
        </div>

        <div
          className="aax-modal-footer"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '12px 24px', borderTop: '1px solid #e1e5e9' }}
        >
          <button className="aax-btn aax-btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            className="aax-btn aax-btn-primary"
            onClick={handleSave}
            disabled={saving || !password.trim()}
          >
            {saving ? 'Saving…' : 'Set Password'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SetPasswordModal;
