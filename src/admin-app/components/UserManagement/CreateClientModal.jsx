import React, { useState, useEffect } from 'react';
import { createLeadApi, listStaff } from '../../adminApi';
import { PhoneInput, CountrySelect, isPhoneValid, buildStoredPhone } from '../CountryPhoneInput/CountryPhoneInput';
import { COUNTRY_LIST } from '../../countryData';

const OVERLAY = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 9999, overflowY: 'auto', padding: '32px 16px' };
const CARD    = { background: '#16191f', border: '1px solid rgba(240,185,11,0.15)', borderRadius: 20, padding: 28, width: '100%', maxWidth: 560, color: '#f1f3f5', boxShadow: '0 32px 80px rgba(0,0,0,0.7)', boxSizing: 'border-box', margin: 'auto' };
const LABEL   = { display: 'block', fontSize: 11, color: '#6b7280', marginBottom: 6, marginTop: 16, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 };
const INPUT   = { width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.05)', color: '#f1f3f5', fontSize: 14, boxSizing: 'border-box', outline: 'none' };
const ROW     = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };

function generatePassword(len = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function CreateClientModal({ onClose, onCreated }) {
  const [firstName,       setFirstName]       = useState('');
  const [lastName,        setLastName]        = useState('');
  const [email,           setEmail]           = useState('');
  const [password,        setPassword]        = useState(generatePassword);
  const [phoneCountryCode, setPhoneCountryCode] = useState('');
  const [phoneNumber,     setPhoneNumber]     = useState('');
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [agentId,         setAgentId]         = useState('');
  const [agents,          setAgents]          = useState([]);
  const [agentsLoading,   setAgentsLoading]   = useState(true);
  const [submitting,      setSubmitting]      = useState(false);
  const [error,           setError]           = useState('');
  const [copied,          setCopied]          = useState(false);
  const [showPwd,         setShowPwd]         = useState(false);

  useEffect(() => {
    listStaff()
      .then(staff => setAgents((staff || []).filter(s => s.role === 'Agent' && s.status !== 'Blocked')))
      .catch(() => setAgents([]))
      .finally(() => setAgentsLoading(false));
  }, []);

  const phoneValid = isPhoneValid(phoneCountryCode, phoneNumber);

  const copyPassword = () => {
    navigator.clipboard.writeText(password).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    const em = email.trim();
    if (!fn) { setError('First name is required.'); return; }
    if (!ln) { setError('Last name is required.'); return; }
    if (!em) { setError('Email is required.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { setError('Enter a valid email address.'); return; }
    if (!phoneValid) { setError('Phone number is not valid for the selected country.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setError('');
    setSubmitting(true);
    try {
      const fullPhone = buildStoredPhone(phoneCountryCode, phoneNumber);
      const newClient = await createLeadApi({
        firstName: fn,
        lastName:  ln,
        email:     em,
        phone:     fullPhone || undefined,
        country:   selectedCountry?.name || undefined,
        countryCode: selectedCountry?.code || undefined,
        clientPassword: password,
        assignedToAgent: agentId || null,
      });
      onCreated(newClient, password);
    } catch (err) {
      if (err.code === 'email_taken') {
        setError('A client with this email already exists.');
      } else {
        setError(err.message || 'Failed to create client. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={OVERLAY} onClick={onClose}>
      <div style={CARD} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: '#f1f3f5', letterSpacing: '-0.3px' }}>Create New Client</h2>
            <p style={{ margin: '6px 0 0', color: '#6b7280', fontSize: 13 }}>Creates a client account with a wallet and zero balances.</p>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: '#6b7280', borderRadius: 10, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: 14, flexShrink: 0 }}>✕</button>
        </div>

        {error && (
          <div style={{ background: 'rgba(246,70,93,0.1)', border: '1px solid rgba(246,70,93,0.3)', color: '#F6465D', padding: '10px 14px', borderRadius: 10, fontSize: 13, marginTop: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off">
          <div style={ROW}>
            <div>
              <label style={LABEL}>First Name *</label>
              <input style={INPUT} value={firstName} onChange={e => setFirstName(e.target.value)} autoFocus placeholder="Jane" />
            </div>
            <div>
              <label style={LABEL}>Last Name *</label>
              <input style={INPUT} value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Smith" />
            </div>
          </div>

          <label style={LABEL}>Email *</label>
          <input type="email" style={INPUT} value={email} onChange={e => setEmail(e.target.value)} placeholder="jane@example.com" autoComplete="off" />

          <label style={LABEL}>Password *</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <input
                type={showPwd ? 'text' : 'password'}
                style={{ ...INPUT, paddingRight: 36, fontFamily: showPwd ? 'monospace' : undefined }}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPwd(v => !v)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#848E9C', cursor: 'pointer', fontSize: 14 }}
                title={showPwd ? 'Hide' : 'Show'}
              >
                {showPwd ? '🙈' : '👁️'}
              </button>
            </div>
            <button type="button" onClick={copyPassword} style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid #444A55', background: copied ? 'rgba(14,203,129,0.15)' : '#363B44', color: copied ? '#0ECB81' : '#EAECEF', cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
              {copied ? '✓ Copied' : '📋 Copy'}
            </button>
            <button type="button" onClick={() => setPassword(generatePassword())} style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid #444A55', background: '#363B44', color: '#F0B90B', cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap' }} title="Generate new random password">
              🔄
            </button>
          </div>
          <div style={{ fontSize: 11, color: '#848E9C', marginTop: 5 }}>
            Save this password — it will be the client's login credential.
          </div>

          <label style={LABEL}>Country <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
          <CountrySelect
            value={selectedCountry?.code || ''}
            onChange={(c) => {
              setSelectedCountry(c);
              if (!phoneCountryCode) setPhoneCountryCode(c.code);
            }}
          />

          <label style={LABEL}>Phone <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
          <PhoneInput
            countryCode={phoneCountryCode}
            onCountryCodeChange={(code) => {
              setPhoneCountryCode(code);
              if (!selectedCountry) {
                const c = COUNTRY_LIST.find(x => x.code === code);
                if (c) setSelectedCountry(c);
              }
            }}
            number={phoneNumber}
            onNumberChange={setPhoneNumber}
          />

          <label style={LABEL}>Assign to Agent <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional)</span></label>
          <select
            style={{ ...INPUT, color: agentId ? '#EAECEF' : '#848E9C' }}
            value={agentId}
            onChange={e => setAgentId(e.target.value)}
            disabled={agentsLoading}
          >
            <option value="">— Unassigned (visible to Super Admin only) —</option>
            {agents.map(a => (
              <option key={a.id} value={a.id}>{a.name}{a.teamId ? ` · ${a.teamName || 'Team'}` : ''}</option>
            ))}
          </select>
          {!agentId && (
            <div style={{ fontSize: 11, color: '#F0B90B', marginTop: 5 }}>
              ⚠️ Without an agent, this client is only visible to Super Admins.
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 28, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <button
              type="button"
              onClick={onClose}
              style={{ padding: '11px 22px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'transparent', color: '#9ca3af', cursor: 'pointer', fontSize: 14, fontWeight: 500 }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !phoneValid}
              style={{ padding: '11px 24px', borderRadius: 10, border: 'none', background: (submitting || !phoneValid) ? '#374151' : '#F0B90B', color: (submitting || !phoneValid) ? '#6b7280' : '#111', fontWeight: 700, cursor: (submitting || !phoneValid) ? 'not-allowed' : 'pointer', fontSize: 14, transition: 'all 0.2s' }}
            >
              {submitting ? 'Creating…' : '✓ Create Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
