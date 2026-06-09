import React, { useState, useEffect, useMemo } from 'react';
import { getCryptoData } from '../../api';
import { useNavigate } from 'react-router-dom';
import {
  ROLE, LEAD_STATUSES, normalizeStage,
  getOfficeName, getTeamName, getUserName, getCountryFlag,
  getTeamAgentCount, statusClass,
  CreateLeadModal, AddCommentModal,
  TradesStatusBadge, CardsStatusBadge, stageColor,
  assignableAgents, assignableAgentLabel,
  DataContext, NotificationContext,
} from '../shared';
import { SearchAutocomplete } from '../components/UserChrome.jsx';
import WithdrawalQueue from '../components/WithdrawalQueue/WithdrawalQueue.jsx';
import Transactions from '../components/Transactions/Transactions.jsx';
import DepositRequests from '../components/DepositRequests/DepositRequests.jsx';
import { setStaffPermissionsApi, listLeads } from '../adminApi';
import Balances from '../components/Balances/Balances.jsx';
import CardManagement from '../components/CardManagement/CardManagement.jsx';
import CryptoAddresses from '../components/CryptoAddresses/CryptoAddresses.jsx';

function OmPermRow({ staff, perm, saving, onToggle, index }) {
  const serverVal = !!staff[perm.key];
  const [optimistic, setOptimistic] = React.useState(null);
  React.useEffect(() => { setOptimistic(null); }, [serverVal, saving]);
  const displayed = optimistic !== null ? optimistic : serverVal;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 16px', borderTop: index > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none', background: displayed ? 'rgba(14,203,129,0.03)' : 'transparent', transition: 'background 0.15s' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: displayed ? '#e2e8f0' : '#9ca3af', fontSize: 13, transition: 'color 0.15s' }}>{perm.label}</div>
        {perm.desc && <div style={{ fontSize: 11, color: '#4b5563', marginTop: 1 }}>{perm.desc}</div>}
      </div>
      <label className="aax-toggle" style={{ opacity: saving ? 0.5 : 1 }}>
        <input
          type="checkbox"
          checked={displayed}
          disabled={saving}
          onChange={() => {
            const next = !displayed;
            setOptimistic(next);
            onToggle(staff.id, perm.key, next);
          }}
        />
        <span className="aax-toggle-track" />
      </label>
    </div>
  );
}

function OfficeManagerPanel({ data, currentUser, assignTeamLeader, createTeamLeader, createAgent, setLeadAssignment, updateLead, createLead, setData, setUserLoginState, showNotification }) {
  const navigate = useNavigate();
  const [teamId, setTeamId] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newLeaderName, setNewLeaderName] = useState('');
  const [newLeaderPassword, setNewLeaderPassword] = useState('');
  const [newTeamSize, setNewTeamSize] = useState('');
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentPassword, setNewAgentPassword] = useState('');
  const [newLeaderLink, setNewLeaderLink] = useState('');
  const [newAgentLink, setNewAgentLink] = useState('');
  const teamsForOffice = data.teams.filter((t) => t.officeId === currentUser.officeId);
  const onlineTeamLeaders = data.users.filter((u) => u.role === ROLE.TEAM_LEADER && u.isLoggedIn && u.officeId === currentUser.officeId).length;

  const copyToClipboard = async (link) => {
    try {
      await navigator.clipboard.writeText(link);
      showNotification('Login link copied to clipboard');
    } catch {
      showNotification('Copy failed, please copy manually');
    }
  };

  // Calculate useful metrics and analytics
  const officeLeads = data.leads.filter((lead) => lead.assignedToOffice === currentUser.officeId);
  const teamLeaders = data.users.filter((u) => u.role === ROLE.TEAM_LEADER && u.officeId === currentUser.officeId);
  const agents = assignableAgents(data.users, currentUser, { officeId: currentUser.officeId });
  
  // Lead status distribution
  const leadsByStatus = {};
  LEAD_STATUSES.forEach(status => {
    leadsByStatus[status] = officeLeads.filter((lead) => lead.stage === status).length;
  });
  
  // Team performance metrics
  const teamMetrics = teamsForOffice.map((team) => {
    const teamLeads = officeLeads.filter((lead) => lead.assignedToTeam === team.id);
    const teamAgents = agents.filter((u) => u.teamId === team.id);
    const leaderInfo = teamLeaders.find((l) => l.teamId === team.id);
    const depositsCount = teamLeads.filter((l) => l.stage === 'Deposit').length;
    return {
      id: team.id,
      name: team.name,
      leadCount: teamLeads.length,
      agentCount: teamAgents.length,
      leaderName: leaderInfo?.name || 'Unassigned',
      leaderOnline: leaderInfo?.isLoggedIn || false,
      capacity: (teamAgents.length / team.maxSize) * 100,
      depositsCount: depositsCount,
      conversionRate: teamLeads.length > 0 ? ((depositsCount / teamLeads.length) * 100).toFixed(1) : 0
    };
  });

  // Agent activity metrics
  const agentMetrics = agents.map((agent) => {
    const agentLeads = officeLeads.filter((lead) => lead.assignedToAgent === agent.id);
    return {
      id: agent.id,
      name: agent.name,
      leadCount: agentLeads.length,
      isOnline: agent.isLoggedIn,
      team: getTeamName(agent.teamId, data.teams),
      _selfPortfolio: agent._selfPortfolio || false,
      _leaderPortfolio: agent._leaderPortfolio || false,
    };
  });

  // Overall office metrics
  const totalLeads = officeLeads.length;
  const totalDeposits = officeLeads.filter((l) => l.stage === 'Deposit').length;
  const officeConversionRate = totalLeads > 0 ? ((totalDeposits / totalLeads) * 100).toFixed(1) : 0;

  // Identify teams needing attention
  const teamsNeedingAttention = teamMetrics.filter((t) => t.agentCount === 0 || !t.leaderOnline).sort((a, b) => b.leadCount - a.leadCount);

  const [omTab, setOmTab] = useState(() => sessionStorage.getItem('om_activeTab') || 'overview');
  useEffect(() => { sessionStorage.setItem('om_activeTab', omTab); }, [omTab]);
  const [omPermSaving, setOmPermSaving] = useState({});
  const [omPermModalTarget, setOmPermModalTarget] = useState(null);
  const [omCardData, setOmCardData] = useState([]);
  const [omGlobalAddresses, setOmGlobalAddresses] = useState([]);
  const [omClientAddresses, setOmClientAddresses] = useState([]);
  const [omCryptoData, setOmCryptoData] = useState([]);
  useEffect(() => { getCryptoData().then(list => setOmCryptoData(list || [])).catch(() => {}); }, []);
  const [clientMgmtSubTab, setClientMgmtSubTab] = useState('balances');
  const [omTradesSearch, setOmTradesSearch] = useState('');
  const [omTradesResults, setOmTradesResults] = useState([]);
  const [omTradesSelected, setOmTradesSelected] = useState(null);
  const [omTradesToggling, setOmTradesToggling] = useState(false);

  const canDelegateAny = (currentUser.canDelegateAddLead && currentUser.canAddLead)
    || (currentUser.canDelegateAddAgent && currentUser.canAddAgent)
    || (currentUser.canDelegateAddTeamLeader && currentUser.canAddTeamLeader)
    || (currentUser.canDelegateEditBalance && currentUser.canEditBalance)
    || (currentUser.canDelegateEditCryptoAddresses && currentUser.canEditCryptoAddresses)
    || (currentUser.canDelegateEditCards && currentUser.canEditCards)
    || (currentUser.canDelegateToggleTrades && currentUser.canToggleTrades);

  const hasClientMgmt = currentUser.canEditBalance || currentUser.canEditCards || currentUser.canEditCryptoAddresses || currentUser.canToggleTrades || currentUser.canViewWithdrawals;

  const handleOmPermToggle = async (staffId, permKey, value) => {
    const savingKey = `${staffId}_${permKey}`;
    setOmPermSaving(prev => ({ ...prev, [savingKey]: true }));
    try {
      await setStaffPermissionsApi(staffId, { [permKey]: value });
      setData(prev => ({
        ...prev,
        users: prev.users.map(u => u.id === staffId ? { ...u, [permKey]: value } : u),
      }));
      showNotification('Permission updated.');
    } catch (err) {
      showNotification(err?.message || 'Could not update permission.');
    } finally {
      setOmPermSaving(prev => { const n = { ...prev }; delete n[savingKey]; return n; });
    }
  };

  return (
    <div style={{ background: '#2A2E36', minHeight: '100%', padding: 24 }}>
      <div className="aax-super-admin-card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, marginBottom: 4, color: '#EAECEF' }}>{getOfficeName(currentUser.officeId, data.offices)}</h2>
            <p style={{ margin: 0, color: '#848E9C', fontSize: 13 }}>Office Manager Dashboard</p>
            <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {[
                { label: 'Add Leads',        granted: currentUser.canAddLead },
                { label: 'Add Agents',       granted: currentUser.canAddAgent },
                { label: 'Add Team Leaders', granted: currentUser.canAddTeamLeader },
                { label: 'Edit Balance',     granted: currentUser.canEditBalance },
                { label: 'Manage Cards',     granted: currentUser.canEditCards },
                { label: 'Edit Crypto',      granted: currentUser.canEditCryptoAddresses },
                { label: 'Toggle Trades',    granted: currentUser.canToggleTrades },
              ].map(({ label, granted }) => (
                <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: granted ? 'rgba(69,210,160,0.1)' : 'rgba(132,142,156,0.08)', color: granted ? '#45d2a0' : '#848E9C', border: `1px solid ${granted ? '#45d2a040' : '#848E9C25'}` }}>
                  {granted ? '✓' : '✗'} {label}
                </span>
              ))}
              <button
                onClick={() => navigate(`/admin/agent/${currentUser.id}`, { state: { portfolioMode: true, returnTo: `/admin/office-manager/${currentUser.id}`, returnLabel: 'Back to Office Manager' } })}
                title="View leads directly assigned to your manager account"
                style={{ padding: '3px 10px', background: 'rgba(240,185,11,0.12)', border: '1px solid rgba(240,185,11,0.4)', borderRadius: 4, color: '#F0B90B', fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                My Portfolio
              </button>
            </div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
          {[
            { label: 'Teams', value: teamsForOffice.length },
            { label: 'Leaders', value: teamLeaders.length, sub: onlineTeamLeaders + ' online', subColor: '#45d2a0' },
            { label: 'Agents', value: agents.length },
            { label: 'Total Leads', value: totalLeads },
            { label: 'Deposits', value: totalDeposits, valColor: '#45d2a0' },
            { label: 'Conversion', value: officeConversionRate + '%', valColor: '#45d2a0' },
          ].map(stat => (
            <div key={stat.label} style={{ background: '#363B44', padding: '12px 16px', borderRadius: 8, border: '1px solid #444A55' }}>
              <div style={{ color: '#848E9C', fontSize: 12, marginBottom: 6 }}>{stat.label}</div>
              <div style={{ color: stat.valColor || '#F0B90B', fontSize: '1.4rem', fontWeight: 700 }}>{stat.value}</div>
              {stat.sub && <div style={{ color: stat.subColor || '#848E9C', fontSize: 11, marginTop: 2 }}>{stat.sub}</div>}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: '#363B44', borderRadius: 10, padding: 4, border: '1px solid #444A55', flexWrap: 'wrap' }}>
        {[
          ['overview', 'Dashboard'],
          ['teams', 'Teams'],
          ['agents', 'Agents'],
          ['leads', 'Lead Distribution'],
          ...(hasClientMgmt ? [['client', '💼 Client Management']] : []),
          ...(canDelegateAny ? [['permissions', '🔑 Permissions']] : []),
        ].map(([key, label]) => (
          <button key={key} onClick={() => setOmTab(key)} style={{ padding: '7px 14px', borderRadius: 6, border: 'none', fontSize: 13, fontWeight: omTab === key ? 600 : 400, background: omTab === key ? '#F0B90B' : 'transparent', color: omTab === key ? '#363B44' : '#848E9C', cursor: 'pointer', transition: 'all 0.2s' }}>{label}</button>
        ))}
      </div>

      {omTab === 'overview' && (
        <>
          {teamsNeedingAttention.length > 0 && (
            <div className="aax-super-admin-card" style={{ marginBottom: 20, borderColor: '#ff646440', background: 'rgba(255,100,100,0.03)' }}>
              <h3 style={{ margin: '0 0 12px 0', color: '#ff6464', fontSize: 13, fontWeight: 600 }}>⚠ Teams Needing Attention</h3>
              <div className="aax-super-admin-table-wrapper">
                <table className="aax-super-admin-table">
                  <thead><tr><th>Team</th><th>Leader</th><th style={{ textAlign: 'center' }}>Agents</th><th style={{ textAlign: 'center' }}>Leads</th><th>Issue</th></tr></thead>
                  <tbody>
                    {teamsNeedingAttention.map(t => (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 600 }}>{t.name}</td>
                        <td>{t.leaderName}</td>
                        <td style={{ textAlign: 'center' }}>{t.agentCount}</td>
                        <td style={{ textAlign: 'center' }}>{t.leadCount}</td>
                        <td style={{ color: '#ff6464', fontSize: 12 }}>{!t.leaderOnline && 'Leader offline'}{!t.leaderOnline && t.agentCount === 0 && ' · '}{t.agentCount === 0 && 'No agents'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="aax-super-admin-card" style={{ marginBottom: 20 }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: 13, color: '#848E9C', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Lead Status Distribution</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              {Object.entries(leadsByStatus).filter(([, count]) => count > 0).map(([status, count]) => {
                const color = stageColor(status);
                return (
                  <div key={status} style={{ background: '#363B44', border: '1px solid #444A55', borderTop: '2px solid ' + color, borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ color: '#848E9C', fontSize: 11, marginBottom: 6 }}>{status}</div>
                    <div style={{ color, fontSize: '1.3rem', fontWeight: 700 }}>{count}</div>
                    <div style={{ color: '#848E9C', fontSize: 11, marginTop: 2 }}>{totalLeads > 0 ? ((count / totalLeads) * 100).toFixed(0) : 0}%</div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="aax-super-admin-card">
            <h3 style={{ margin: '0 0 14px 0', fontSize: 13, color: '#848E9C', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Team Performance</h3>
            <div className="aax-super-admin-table-wrapper">
              <table className="aax-super-admin-table">
                <thead><tr><th>#</th><th>Team</th><th>Leader</th><th style={{ textAlign: 'center' }}>Leads</th><th style={{ textAlign: 'center' }}>Deposits</th><th style={{ textAlign: 'center' }}>Conversion</th><th style={{ textAlign: 'center' }}>Agents</th></tr></thead>
                <tbody>
                  {teamMetrics.sort((a, b) => parseFloat(b.conversionRate) - parseFloat(a.conversionRate)).map((team, idx) => (
                    <tr key={team.id}>
                      <td style={{ color: ['#ffd700','#c0c0c0','#cd7f32'][idx] || '#848E9C', fontWeight: 700, width: 32 }}>{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{team.name}</td>
                      <td><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: team.leaderOnline ? '#45d2a0' : '#A8AEB8', display: 'inline-block', flexShrink: 0 }}></span>{team.leaderName}</div></td>
                      <td style={{ textAlign: 'center' }}>{team.leadCount}</td>
                      <td style={{ textAlign: 'center', color: '#45d2a0', fontWeight: 600 }}>{team.depositsCount}</td>
                      <td style={{ textAlign: 'center', color: '#F0B90B', fontWeight: 700 }}>{team.conversionRate}%</td>
                      <td style={{ textAlign: 'center' }}>{team.agentCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {omTab === 'teams' && (
        <>
        {currentUser.canAddTeamLeader && createTeamLeader && (
          <div className="aax-super-admin-card" style={{ marginBottom: 16 }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: 14, color: '#EAECEF' }}>New Team &amp; Leader</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 380 }}>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Team Name</div><input value={newTeamName} onChange={e => setNewTeamName(e.target.value)} placeholder="Team name..." autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Max Size</div><input value={newTeamSize} onChange={e => setNewTeamSize(e.target.value)} placeholder="e.g. 10" type="number" autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Leader Name</div><input value={newLeaderName} onChange={e => setNewLeaderName(e.target.value)} placeholder="Leader name..." autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Leader Password</div><input value={newLeaderPassword} onChange={e => setNewLeaderPassword(e.target.value)} placeholder="Password..." type="password" autoComplete="new-password" className="aax-super-admin-input" /></div>
              <button className="aax-super-admin-btn" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={!newTeamName || !newTeamSize || !newLeaderName || !newLeaderPassword} onClick={async () => {
                const r = await createTeamLeader(currentUser.officeId, newTeamName, newLeaderName, newLeaderPassword, newTeamSize);
                if (r && r.loginLink) setNewLeaderLink(r.loginLink);
                setNewTeamName(''); setNewTeamSize(''); setNewLeaderName(''); setNewLeaderPassword('');
                if (r) showNotification('Team and Leader created!');
              }}>✓ Create Team &amp; Leader</button>
              {newLeaderLink && (
                <div style={{ background: 'rgba(69,210,160,0.06)', border: '1px solid #45d2a030', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#848E9C', marginBottom: 6 }}>Leader Login Link</div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input value={newLeaderLink} readOnly className="aax-super-admin-input" style={{ flex: 1, fontSize: 11 }} /><button className="aax-link-copy-btn" onClick={() => copyToClipboard(newLeaderLink)}>📋</button></div>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="aax-super-admin-card">
          <div className="aax-super-admin-table-wrapper">
            <table className="aax-super-admin-table">
              <thead><tr><th>ID</th><th>Team</th><th>Leader</th><th style={{ textAlign: 'center' }}>Agents</th><th style={{ textAlign: 'center' }}>Cap.</th><th style={{ textAlign: 'center' }}>Leads</th><th style={{ textAlign: 'center' }}>Deposits</th><th style={{ textAlign: 'center' }}>Conv.</th><th>Actions</th></tr></thead>
              <tbody>
                {teamsForOffice.length === 0 ? (
                  <tr><td colSpan={9} style={{ textAlign: 'center', color: '#848E9C', padding: 24 }}>No teams yet.</td></tr>
                ) : teamsForOffice.map(team => {
                  const used = getTeamAgentCount(team.id, data.users);
                  const pct = Math.round((used / (team.maxSize || 1)) * 100);
                  const metric = teamMetrics.find(m => m.id === team.id);
                  const leader = data.users.find(u => u.id === team.leaderId);
                  return (
                    <tr key={team.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#848E9C' }}>{team.id ? team.id.slice(0, 6) : '—'}</span>
                          {team.id && <button title={team.id} onClick={() => navigator.clipboard.writeText(team.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#848E9C', padding: '2px 4px', lineHeight: 1, borderRadius: 3 }} onMouseEnter={e => e.currentTarget.style.color = '#F0B90B'} onMouseLeave={e => e.currentTarget.style.color = '#848E9C'}><i className="fas fa-copy" style={{ fontSize: 10 }}></i></button>}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>{team.name}</td>
                      <td>{leader ? (<div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: leader.isLoggedIn ? '#45d2a0' : '#A8AEB8', display: 'inline-block', flexShrink: 0 }}></span>{leader.name}</div>) : <span style={{ color: '#848E9C', fontSize: 12 }}>Unassigned</span>}</td>
                      <td style={{ textAlign: 'center' }}>{used}</td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ flex: 1, background: '#2A2E36', height: 4, borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: pct + '%', height: '100%', background: pct >= 90 ? '#ff6464' : pct >= 70 ? '#F0B90B' : '#45d2a0' }} />
                          </div>
                          <span style={{ fontSize: 11, color: '#848E9C', minWidth: 28 }}>{pct}%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>{metric?.leadCount || 0}</td>
                      <td style={{ textAlign: 'center', color: '#45d2a0', fontWeight: 600 }}>{metric?.depositsCount || 0}</td>
                      <td style={{ textAlign: 'center', color: '#F0B90B', fontWeight: 600 }}>{metric?.conversionRate || 0}%</td>
                      <td>{leader && <button onClick={() => navigate('/admin/team-leader/' + leader.id)} style={{ padding: '4px 10px', background: '#444A55', border: '1px solid #3C4754', borderRadius: 6, color: '#EAECEF', fontSize: 12, cursor: 'pointer' }}>👁️ View</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {omTab === 'agents' && (
        <>
        {currentUser.canAddAgent && createAgent && (
          <div className="aax-super-admin-card" style={{ marginBottom: 16 }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: 14, color: '#EAECEF' }}>New Agent</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 380 }}>
              <div>
                <div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Assign to Team</div>
                <select value={teamId} onChange={e => setTeamId(e.target.value)} className="aax-super-admin-select">
                  <option value="">Select team...</option>
                  {teamsForOffice.map(t => <option key={t.id} value={t.id}>{t.name} ({getTeamAgentCount(t.id, data.users)}/{t.maxSize})</option>)}
                </select>
              </div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Agent Name</div><input value={newAgentName} onChange={e => setNewAgentName(e.target.value)} placeholder="Agent name..." autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Agent Password</div><input value={newAgentPassword} onChange={e => setNewAgentPassword(e.target.value)} placeholder="Password..." type="password" autoComplete="new-password" className="aax-super-admin-input" /></div>
              <button className="aax-super-admin-btn" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={!teamId || !newAgentName || !newAgentPassword} onClick={async () => {
                const r = await createAgent(teamId, newAgentName, newAgentPassword);
                if (r && r.loginLink) setNewAgentLink(r.loginLink);
                setNewAgentName(''); setNewAgentPassword('');
                if (r) showNotification('Agent created!');
              }}>✓ Create Agent</button>
              {newAgentLink && (
                <div style={{ background: 'rgba(69,210,160,0.06)', border: '1px solid #45d2a030', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#848E9C', marginBottom: 6 }}>Agent Login Link</div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input value={newAgentLink} readOnly className="aax-super-admin-input" style={{ flex: 1, fontSize: 11 }} /><button className="aax-link-copy-btn" onClick={() => copyToClipboard(newAgentLink)}>📋</button></div>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="aax-super-admin-card">
          <div className="aax-super-admin-table-wrapper">
            <table className="aax-super-admin-table">
              <thead><tr><th>ID</th><th>Agent</th><th>Team</th><th style={{ textAlign: 'center' }}>Leads</th><th>Status</th><th>Last Login</th></tr></thead>
              <tbody>
                {agentMetrics.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: '#848E9C', padding: 24 }}>No agents yet.</td></tr>
                ) : agentMetrics.sort((a, b) => b.leadCount - a.leadCount).map(agent => {
                  const fullAgent = data.users.find(u => u.id === agent.id);
                  return (
                    <tr key={agent.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#848E9C' }}>{agent.id ? agent.id.slice(0, 6) : '—'}</span>
                          {agent.id && <button title={agent.id} onClick={() => navigator.clipboard.writeText(agent.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#848E9C', padding: '2px 4px', lineHeight: 1, borderRadius: 3 }} onMouseEnter={e => e.currentTarget.style.color = '#F0B90B'} onMouseLeave={e => e.currentTarget.style.color = '#848E9C'}><i className="fas fa-copy" style={{ fontSize: 10 }}></i></button>}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 600 }}>{agent.name}</span>
                          {agent._selfPortfolio && (
                            <span title="This is your own portfolio — leads assigned directly to your manager account." style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', background: 'rgba(240,185,11,0.13)', color: '#F0B90B', border: '1px solid rgba(240,185,11,0.35)', borderRadius: 4, padding: '1px 6px', whiteSpace: 'nowrap', cursor: 'help' }}>My Portfolio</span>
                          )}
                          {agent._leaderPortfolio && (
                            <span title="This Team Leader's direct portfolio — leads assigned to the leader themselves, not their agents." style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', background: 'rgba(14,203,129,0.12)', color: '#0ECB81', border: '1px solid rgba(14,203,129,0.3)', borderRadius: 4, padding: '1px 6px', whiteSpace: 'nowrap', cursor: 'help' }}>Leader Portfolio</span>
                          )}
                        </div>
                      </td>
                      <td style={{ color: '#848E9C' }}>{agent.team}</td>
                      <td style={{ textAlign: 'center', color: '#F0B90B', fontWeight: 700 }}>{agent.leadCount}</td>
                      <td><span style={{ padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: agent.isOnline ? 'rgba(69,210,160,0.12)' : '#363B44', color: agent.isOnline ? '#45d2a0' : '#A8AEB8', border: '1px solid ' + (agent.isOnline ? '#45d2a030' : '#444A55') }}>{agent.isOnline ? '● Online' : '○ Offline'}</span></td>
                      <td style={{ color: '#848E9C', fontSize: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>{fullAgent?.lastLoginAt ? new Date(fullAgent.lastLoginAt).toLocaleString() : '—'}</span>
                          {(agent._selfPortfolio || agent._leaderPortfolio) && (
                            <button
                              onClick={() => navigate(`/admin/agent/${agent.id}`, { state: { portfolioMode: true, returnTo: `/admin/office-manager/${currentUser.id}`, returnLabel: 'Back to Office Manager' } })}
                              style={{ padding: '2px 8px', background: 'rgba(240,185,11,0.1)', border: '1px solid rgba(240,185,11,0.3)', borderRadius: 4, color: '#F0B90B', fontSize: 11, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                            >
                              View
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {omTab === 'permissions' && canDelegateAny && (() => {
        const tlsInOffice = data.users.filter(u => u.role === ROLE.TEAM_LEADER && u.officeId === currentUser.officeId);
        const agentsInOffice = data.users.filter(u => u.role === ROLE.AGENT && u.officeId === currentUser.officeId);
        const allStaff = [
          ...tlsInOffice.map(u => ({ ...u, _roleLabel: 'Team Leader' })),
          ...agentsInOffice.map(u => ({ ...u, _roleLabel: 'Agent' })),
        ];

        const grantablePerms = (staffMember) => {
          const isTL = staffMember.role === ROLE.TEAM_LEADER;
          return [
            ...(currentUser.canDelegateAddLead && currentUser.canAddLead ? [{ key: 'canAddLead', label: 'Add Leads', desc: 'Can create new lead accounts' }] : []),
            ...(currentUser.canDelegateEditBalance && currentUser.canEditBalance ? [{ key: 'canEditBalance', label: 'Edit Balance', desc: 'Can adjust client wallet balances' }] : []),
            ...(currentUser.canDelegateEditCryptoAddresses && currentUser.canEditCryptoAddresses ? [{ key: 'canEditCryptoAddresses', label: 'Edit Crypto Addresses', desc: 'Can create and revoke crypto addresses' }] : []),
            ...(currentUser.canDelegateEditCards && currentUser.canEditCards ? [{ key: 'canEditCards', label: 'Manage Cards', desc: 'Can issue, freeze, block and upgrade cards' }] : []),
            ...(currentUser.canDelegateToggleTrades && currentUser.canToggleTrades ? [{ key: 'canToggleTrades', label: 'Toggle Trades', desc: 'Can enable/disable trading for clients' }] : []),
            ...(isTL && currentUser.canDelegateAddAgent && currentUser.canAddAgent ? [{ key: 'canAddAgent', label: 'Add Agents', desc: 'Can create new agent accounts in their team' }] : []),
            ...(isTL && currentUser.canDelegateAddTeamLeader && currentUser.canAddTeamLeader ? [{ key: 'canAddTeamLeader', label: 'Add Team Leaders', desc: 'Can create new team leader accounts' }] : []),
          ];
        };

        const modalStaff = omPermModalTarget ? (data.users.find(u => u.id === omPermModalTarget.id) || omPermModalTarget) : null;
        const modalPerms = modalStaff ? grantablePerms(modalStaff) : [];

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: '10px 14px', background: 'rgba(240,185,11,0.06)', border: '1px solid #F0B90B30', borderRadius: 8, fontSize: 12, color: '#848E9C' }}>
              <strong style={{ color: '#F0B90B' }}>Delegation mode:</strong> You can only grant permissions that you hold yourself. Click <strong style={{ color: '#EAECEF' }}>Edit</strong> on any staff member to manage their permissions.
            </div>

            {allStaff.length === 0 ? (
              <div className="aax-super-admin-card" style={{ color: '#848E9C', fontSize: 13, textAlign: 'center', padding: 32 }}>
                No Team Leaders or Agents in your office yet.
              </div>
            ) : (
              <div className="aax-super-admin-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="aax-super-admin-table-wrapper">
                  <table className="aax-super-admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Role</th>
                        <th>Team</th>
                        <th style={{ textAlign: 'center' }}>Permissions</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allStaff.map(staff => {
                        const perms = grantablePerms(staff);
                        const granted = perms.filter(p => !!staff[p.key]).length;
                        const total = perms.length;
                        const chipColor = granted === 0 ? '#848E9C' : granted === total ? '#0ECB81' : '#F0B90B';
                        return (
                          <tr key={staff.id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: staff.isLoggedIn ? '#0ECB81' : '#55606A', display: 'inline-block', flexShrink: 0 }} />
                                <span style={{ fontWeight: 600 }}>{staff.name}</span>
                              </div>
                            </td>
                            <td>
                              <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: staff._roleLabel === 'Team Leader' ? 'rgba(240,185,11,0.12)' : 'rgba(52,152,219,0.12)', color: staff._roleLabel === 'Team Leader' ? '#F0B90B' : '#3498db', border: `1px solid ${staff._roleLabel === 'Team Leader' ? '#F0B90B30' : '#3498db30'}` }}>
                                {staff._roleLabel}
                              </span>
                            </td>
                            <td style={{ color: '#848E9C', fontSize: 12 }}>{getTeamName(staff.teamId, data.teams) || '—'}</td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'rgba(0,0,0,0.2)', color: chipColor, border: `1px solid ${chipColor}40` }}>
                                🔑 {granted}/{total}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                onClick={() => setOmPermModalTarget(staff)}
                                style={{ padding: '4px 12px', background: '#444A55', border: '1px solid #3C4754', borderRadius: 6, color: '#EAECEF', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}
                              >
                                ✏️ Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {omPermModalTarget && modalStaff && (
              <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={e => { if (e.target === e.currentTarget) setOmPermModalTarget(null); }}>
                <div style={{ background: '#2B3139', border: '1px solid #444A55', borderRadius: 14, width: '100%', maxWidth: 440, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid #363B44', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: modalStaff.isLoggedIn ? '#0ECB81' : '#55606A', display: 'inline-block', flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, color: '#EAECEF', fontSize: 14 }}>{modalStaff.name}</div>
                      <div style={{ fontSize: 11, color: '#848E9C' }}>{modalStaff._roleLabel || (modalStaff.role === ROLE.TEAM_LEADER ? 'Team Leader' : 'Agent')} · {getTeamName(modalStaff.teamId, data.teams) || 'No team'}</div>
                    </div>
                    <button onClick={() => setOmPermModalTarget(null)} style={{ background: 'none', border: 'none', color: '#848E9C', cursor: 'pointer', fontSize: 20, padding: '0 4px', lineHeight: 1 }}>×</button>
                  </div>
                  <div>
                    {modalPerms.length === 0 ? (
                      <div style={{ padding: '20px 16px', textAlign: 'center', color: '#848E9C', fontSize: 12 }}>No delegatable permissions for this role.</div>
                    ) : modalPerms.map((perm, i) => (
                      <OmPermRow
                        key={perm.key}
                        staff={modalStaff}
                        perm={perm}
                        saving={!!omPermSaving[`${modalStaff.id}_${perm.key}`]}
                        onToggle={handleOmPermToggle}
                        index={i}
                      />
                    ))}
                  </div>
                  <div style={{ padding: '14px 20px', borderTop: '1px solid #363B44', display: 'flex', justifyContent: 'flex-end' }}>
                    <button onClick={() => setOmPermModalTarget(null)} style={{ padding: '8px 20px', background: 'none', border: '1px solid rgba(255,255,255,0.08)', color: '#6b7280', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}>Close</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {omTab === 'leads' && (
        <OfficeLeadsTable data={data} currentUser={currentUser} teamsForOffice={teamsForOffice} agents={agents} setLeadAssignment={setLeadAssignment} updateLead={updateLead} createLead={createLead} showNotification={showNotification} />
      )}

      {omTab === 'client' && hasClientMgmt && (() => {
        const officeLeads = data.leads.filter(l => l.assignedToOffice === currentUser.officeId);
        const ctxSetLeads = (updater) => setData(prev => ({
          ...prev,
          leads: typeof updater === 'function' ? updater(prev.leads) : updater,
        }));
        const ctxValue = {
          leads: officeLeads, setLeads: ctxSetLeads,
          users: officeLeads, setUsers: ctxSetLeads,
          cardData: omCardData, setCardData: setOmCardData,
          cryptoData: omCryptoData, setCryptoData: setOmCryptoData,
          transactionData: [], setTransactionData: () => {},
          activityLog: [], setActivityLog: () => {},
          auditLog: [], setAuditLog: () => {},
          withdrawalData: [], setWithdrawalData: () => {},
          userFees: null, setUserFees: () => {},
          clientSpecificFees: null, setClientSpecificFees: () => {},
          globalAddressData: omGlobalAddresses, setGlobalAddressData: setOmGlobalAddresses,
          clientAddressData: omClientAddresses, setClientAddressData: setOmClientAddresses,
          logAdminAction: async () => {},
          logActivity: async () => {},
        };
        const subTabs = [
          ...(currentUser.canEditBalance ? [['balances', '💰 Balances']] : []),
          ...(currentUser.canEditCards ? [['cards', '💳 Card Management']] : []),
          ...(currentUser.canEditCryptoAddresses ? [['crypto', '🔐 Crypto Addresses']] : []),
          ...(currentUser.canToggleTrades ? [['trades', '🔄 Trades Feature']] : []),
          ...(currentUser.canEditBalance ? [['transactions', '📋 Transactions']] : []),
          ...(currentUser.canEditBalance ? [['deposits', '📥 Deposits']] : []),
          ...(currentUser.canViewWithdrawals ? [['withdrawals', '📤 Withdrawals']] : []),
        ];
        const activeSubTab = subTabs.some(([k]) => k === clientMgmtSubTab) ? clientMgmtSubTab : (subTabs[0]?.[0] || 'balances');
        const omTradesLead = omTradesSelected ? (data.leads.find(l => l.id === omTradesSelected.id) || omTradesSelected) : null;
        const omTradesEnabled = omTradesLead ? omTradesLead.tradesEnabled !== false : null;
        return (
          <NotificationContext.Provider value={showNotification}>
            <DataContext.Provider value={ctxValue}>
              {subTabs.length > 1 && (
                <div style={{ display: 'flex', gap: 4, marginBottom: 16, background: '#363B44', borderRadius: 10, padding: 4, border: '1px solid #444A55', flexWrap: 'wrap' }}>
                  {subTabs.map(([key, label]) => (
                    <button key={key} onClick={() => setClientMgmtSubTab(key)} style={{ padding: '6px 14px', borderRadius: 6, border: 'none', fontSize: 12, fontWeight: activeSubTab === key ? 600 : 400, background: activeSubTab === key ? '#F0B90B' : 'transparent', color: activeSubTab === key ? '#363B44' : '#848E9C', cursor: 'pointer' }}>{label}</button>
                  ))}
                </div>
              )}
              {activeSubTab === 'balances' && currentUser.canEditBalance && <Balances />}
              {activeSubTab === 'cards' && currentUser.canEditCards && <CardManagement />}
              {activeSubTab === 'crypto' && currentUser.canEditCryptoAddresses && <CryptoAddresses />}
              {activeSubTab === 'transactions' && currentUser.canEditBalance && <Transactions />}
              {activeSubTab === 'deposits' && currentUser.canEditBalance && <DepositRequests />}
              {activeSubTab === 'withdrawals' && currentUser.canViewWithdrawals && <WithdrawalQueue />}
              {activeSubTab === 'trades' && currentUser.canToggleTrades && (
                <div className="aax-super-admin-card">
                  <h3 style={{ margin: '0 0 4px 0', fontSize: 13, color: '#EAECEF', fontWeight: 600 }}>Toggle Trades Feature</h3>
                  <p style={{ margin: '0 0 16px 0', fontSize: 11, color: '#848E9C' }}>Search for a client in your office to enable or disable their trading access.</p>
                  <div style={{ position: 'relative', maxWidth: 420 }}>
                    <input
                      value={omTradesSearch}
                      onChange={async (e) => {
                        const q = e.target.value;
                        setOmTradesSearch(q);
                        setOmTradesSelected(null);
                        if (q.trim().length < 2) { setOmTradesResults([]); return; }
                        try {
                          const res = await listLeads({ search: q.trim(), limit: 10 });
                          setOmTradesResults(res.leads || []);
                        } catch { setOmTradesResults([]); }
                      }}
                      placeholder="Search client name or email…"
                      className="aax-super-admin-input"
                      style={{ width: '100%' }}
                      autoComplete="off"
                    />
                    {omTradesResults.length > 0 && !omTradesSelected && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#2B3139', border: '1px solid #444A55', borderRadius: 8, zIndex: 99, maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
                        {omTradesResults.map(lead => (
                          <div
                            key={lead.id}
                            onClick={() => { setOmTradesSelected(lead); setOmTradesSearch(`${lead.firstName || ''} ${lead.lastName || ''}`.trim() || lead.email || ''); setOmTradesResults([]); }}
                            style={{ padding: '9px 14px', cursor: 'pointer', borderBottom: '1px solid #363B44' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#363B44'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                          >
                            <div style={{ fontWeight: 600, fontSize: 13, color: '#EAECEF' }}>{lead.firstName} {lead.lastName}</div>
                            <div style={{ fontSize: 11, color: '#848E9C' }}>{lead.email}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {omTradesLead && (
                    <div style={{ marginTop: 20, padding: '16px 18px', background: '#2B3139', border: '1px solid #363B44', borderRadius: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                        <div>
                          <div style={{ fontWeight: 700, color: '#EAECEF', fontSize: 14 }}>{omTradesLead.firstName} {omTradesLead.lastName}</div>
                          <div style={{ fontSize: 11, color: '#848E9C' }}>{omTradesLead.email}</div>
                        </div>
                        <span style={{ marginLeft: 'auto', padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: omTradesEnabled ? 'rgba(14,203,129,0.1)' : 'rgba(245,158,11,0.1)', color: omTradesEnabled ? '#0ECB81' : '#F59E0B', border: `1px solid ${omTradesEnabled ? '#0ECB8140' : '#F59E0B40'}` }}>
                          {omTradesEnabled ? 'Trades ON' : 'Trades OFF'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#848E9C', marginBottom: 12 }}>
                        {omTradesEnabled ? 'This client currently has access to the trading feature.' : 'This client currently cannot access the trading feature (recovery mode).'}
                      </div>
                      <button
                        disabled={omTradesToggling}
                        onClick={async () => {
                          setOmTradesToggling(true);
                          try {
                            await updateLead(omTradesLead.id, { tradesEnabled: !omTradesEnabled });
                            setOmTradesSelected(prev => prev ? { ...prev, tradesEnabled: !omTradesEnabled } : prev);
                            showNotification(`Trades ${!omTradesEnabled ? 'enabled' : 'disabled'} for ${omTradesLead.firstName} ${omTradesLead.lastName}.`);
                          } finally {
                            setOmTradesToggling(false);
                          }
                        }}
                        style={{ padding: '7px 20px', background: omTradesEnabled ? 'rgba(255,100,100,0.12)' : 'rgba(14,203,129,0.12)', border: `1px solid ${omTradesEnabled ? 'rgba(255,100,100,0.4)' : 'rgba(14,203,129,0.4)'}`, color: omTradesEnabled ? '#ff6464' : '#0ECB81', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: omTradesToggling ? 'not-allowed' : 'pointer', opacity: omTradesToggling ? 0.6 : 1 }}
                      >
                        {omTradesToggling ? '…' : omTradesEnabled ? '⊘ Disable Trades' : '✓ Enable Trades'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </DataContext.Provider>
          </NotificationContext.Provider>
        );
      })()}

      {false && omTab === 'create' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          <div className="aax-super-admin-card">
            <h3 style={{ margin: '0 0 16px 0', fontSize: 14, color: '#EAECEF' }}>New Team &amp; Leader</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Team Name</div><input value={newTeamName} onChange={e => setNewTeamName(e.target.value)} placeholder="Team name..." autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Max Size</div><input value={newTeamSize} onChange={e => setNewTeamSize(e.target.value)} placeholder="e.g. 10" type="number" autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Leader Name</div><input value={newLeaderName} onChange={e => setNewLeaderName(e.target.value)} placeholder="Leader name..." autoComplete="off" className="aax-super-admin-input" /></div>
              <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Leader Password</div><input value={newLeaderPassword} onChange={e => setNewLeaderPassword(e.target.value)} placeholder="Password..." type="password" autoComplete="new-password" className="aax-super-admin-input" /></div>
              <button className="aax-super-admin-btn" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={!newTeamName || !newTeamSize || !newLeaderName || !newLeaderPassword} onClick={() => {
                const r = createTeamLeader(currentUser.officeId, newTeamName, newLeaderName, newLeaderPassword, newTeamSize);
                if (r && r.loginLink) setNewLeaderLink(r.loginLink);
                setNewTeamName(''); setNewTeamSize(''); setNewLeaderName(''); setNewLeaderPassword('');
                showNotification('Team and Leader created!');
              }}>✓ Create Team &amp; Leader</button>
              {newLeaderLink && (
                <div style={{ background: 'rgba(69,210,160,0.06)', border: '1px solid #45d2a030', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, color: '#848E9C', marginBottom: 6 }}>Leader Login Link</div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input value={newLeaderLink} readOnly className="aax-super-admin-input" style={{ flex: 1, fontSize: 11 }} /><button className="aax-link-copy-btn" onClick={() => copyToClipboard(newLeaderLink)}>📋</button></div>
                </div>
              )}
            </div>
          </div>
          {currentUser.canAddAgent && (
            <div className="aax-super-admin-card">
              <h3 style={{ margin: '0 0 16px 0', fontSize: 14, color: '#EAECEF' }}>New Agent</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Assign to Team</div>
                  <select value={teamId} onChange={e => setTeamId(e.target.value)} className="aax-super-admin-select">
                    <option value="">Select team...</option>
                    {teamsForOffice.map(t => <option key={t.id} value={t.id}>{t.name} ({getTeamAgentCount(t.id, data.users)}/{t.maxSize})</option>)}
                  </select>
                </div>
                <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Agent Name</div><input value={newAgentName} onChange={e => setNewAgentName(e.target.value)} placeholder="Agent name..." autoComplete="off" className="aax-super-admin-input" /></div>
                <div><div style={{ fontSize: 12, color: '#848E9C', marginBottom: 4 }}>Agent Password</div><input value={newAgentPassword} onChange={e => setNewAgentPassword(e.target.value)} placeholder="Password..." type="password" autoComplete="new-password" className="aax-super-admin-input" /></div>
                <button className="aax-super-admin-btn" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={!teamId || !newAgentName || !newAgentPassword} onClick={() => {
                  const r = createAgent(teamId, newAgentName, newAgentPassword);
                  if (r && r.loginLink) setNewAgentLink(r.loginLink);
                  setNewAgentName(''); setNewAgentPassword('');
                  showNotification('Agent created!');
                }}>✓ Create Agent</button>
                {newAgentLink && (
                  <div style={{ background: 'rgba(69,210,160,0.06)', border: '1px solid #45d2a030', borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: 11, color: '#848E9C', marginBottom: 6 }}>Agent Login Link</div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input value={newAgentLink} readOnly className="aax-super-admin-input" style={{ flex: 1, fontSize: 11 }} /><button className="aax-link-copy-btn" onClick={() => copyToClipboard(newAgentLink)}>📋</button></div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OfficeLeadsTable({ data, currentUser, teamsForOffice, agents, setLeadAssignment, updateLead, createLead, showNotification }) {
  const [search, setSearch] = useState('');
  const [filterTeam, setFilterTeam] = useState('');
  const [filterAgent, setFilterAgent] = useState('');
  const [filterTrades, setFilterTrades] = useState(''); // '' | 'on' | 'off'
  const [filterCards,  setFilterCards]  = useState(''); // '' | 'on' | 'off'
  const [page, setPage] = useState(1);
  const [bulkTeamId, setBulkTeamId] = useState('');
  const [bulkAgentId, setBulkAgentId] = useState('');
  const [selected, setSelected] = useState([]);
  const [showShuffle, setShowShuffle] = useState(false);
  const [shuffleScope, setShuffleScope] = useState('teams'); // 'teams' | 'agents'
  const [shuffleTargets, setShuffleTargets] = useState([]);
  const [showCreateLead, setShowCreateLead] = useState(false);
  const [commentLead, setCommentLead] = useState(null);
  const pageSize = 25;

  const officeLeads = useMemo(() => data.leads.filter(l => l.assignedToOffice === currentUser.officeId), [data.leads, currentUser.officeId]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return officeLeads.filter(lead => {
      if (filterTeam && lead.assignedToTeam !== filterTeam) return false;
      if (filterAgent === '__unassigned__' && lead.assignedToAgent) return false;
      if (filterAgent && filterAgent !== '__unassigned__' && lead.assignedToAgent !== filterAgent) return false;

      if (filterTrades) {
        const on = lead.tradesEnabled !== false;
        if (filterTrades === 'on' && !on) return false;
        if (filterTrades === 'off' && on) return false;
      }
      if (filterCards) {
        const on = lead.cardsEnabled !== false;
        if (filterCards === 'on' && !on) return false;
        if (filterCards === 'off' && on) return false;
      }
      if (q && !(
        (lead.firstName || '').toLowerCase().includes(q) ||
        (lead.lastName || '').toLowerCase().includes(q) ||
        (lead.email || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.country || '').toLowerCase().includes(q)
      )) return false;
      return true;
    });
  }, [officeLeads, search, filterTeam, filterAgent, filterTrades, filterCards]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
  const unassigned = officeLeads.filter(l => !l.assignedToTeam).length;
  const pendingAgent = officeLeads.filter(l => l.assignedToTeam && !l.assignedToAgent).length;
  const fullyAssigned = officeLeads.filter(l => l.assignedToAgent).length;

  const allPageSelected = paged.length > 0 && paged.every(l => selected.includes(l.id));
  const toggleAll = () => setSelected(allPageSelected ? selected.filter(id => !paged.find(l => l.id === id)) : [...new Set([...selected, ...paged.map(l => l.id)])]);

  const handleBulkAssignTeam = () => {
    if (!bulkTeamId || selected.length === 0) { showNotification('Select leads and a team first.'); return; }
    selected.forEach(lid => setLeadAssignment({ leadId: lid, officeId: currentUser.officeId, teamId: bulkTeamId, agentId: null }));
    showNotification(`${selected.length} leads assigned to team.`);
    setSelected([]); setBulkTeamId('');
  };

  const handleBulkAssignAgent = () => {
    if (!bulkAgentId || selected.length === 0) { showNotification('Select leads and an agent first.'); return; }
    const agent = agents.find(a => a.id === bulkAgentId);
    if (!agent) return;
    selected.forEach(lid => setLeadAssignment({ leadId: lid, officeId: currentUser.officeId, teamId: agent.teamId, agentId: bulkAgentId }));
    showNotification(`${selected.length} leads assigned to agent.`);
    setSelected([]); setBulkAgentId('');
  };

  const toggleShuffleTarget = (id) => setShuffleTargets(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
  );

  const handleShuffleOffice = () => {
    if (shuffleTargets.length === 0) { showNotification('Pick at least one target.'); return; }
    // Pool = selected leads or all unassigned-to-agent leads in the office
    const pool = selected.length > 0
      ? officeLeads.filter(l => selected.includes(l.id))
      : officeLeads.filter(l => !l.assignedToAgent);
    if (pool.length === 0) { showNotification('No leads to distribute.'); return; }
    pool.forEach((lead, idx) => {
      const targetId = shuffleTargets[idx % shuffleTargets.length];
      if (shuffleScope === 'teams') {
        setLeadAssignment({ leadId: lead.id, officeId: currentUser.officeId, teamId: targetId, agentId: null });
      } else {
        const agent = agents.find(a => a.id === targetId);
        if (agent) setLeadAssignment({ leadId: lead.id, officeId: currentUser.officeId, teamId: agent.teamId, agentId: agent.id });
      }
    });
    showNotification(`Shuffled ${pool.length} leads across ${shuffleTargets.length} ${shuffleScope}.`);
    setSelected([]); setShuffleTargets([]); setShowShuffle(false);
  };

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 14 }}>
        {[
          { label: 'Pending Team', value: unassigned, color: '#F0B90B' },
          { label: 'Pending Agent', value: pendingAgent, color: '#0A84FF' },
          { label: 'Fully Assigned', value: fullyAssigned, color: '#0ECB81' },
          {
            label: 'Forex Leads',
            value: `${officeLeads.filter(l => l.tradesEnabled !== false).length} / ${officeLeads.length}`,
            color: '#0ECB81',
            title: 'Forex leads — Trades feature ON',
            onClick: () => { setFilterTrades('on'); setPage(1); },
          },
          {
            label: 'Recovery Leads',
            value: `${officeLeads.filter(l => l.tradesEnabled === false).length} / ${officeLeads.length}`,
            color: '#F59E0B',
            title: 'Recovery leads — Trades feature OFF',
            onClick: () => { setFilterTrades('off'); setPage(1); },
          },
          {
            label: 'Cards Feature OFF',
            value: `${officeLeads.filter(l => l.cardsEnabled === false).length} / ${officeLeads.length}`,
            color: '#9B6DFF',
            title: 'Office clients with the Cards section currently disabled',
            onClick: () => { setFilterCards('off'); setPage(1); },
          },
          { label: 'Total Office', value: officeLeads.length, color: '#EAECEF' },
        ].map(s => (
          <div
            key={s.label}
            title={s.title}
            onClick={s.onClick}
            style={{
              background: '#363B44',
              border: '1px solid #444A55',
              borderRadius: 6,
              padding: '10px 14px',
              cursor: s.onClick ? 'pointer' : 'default',
            }}
          >
            <div style={{ fontSize: 11, color: '#a3adc0', marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <SearchAutocomplete
          className="aax-super-admin-input"
          placeholder="Search by name, email, phone..."
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
          style={{ flex: 2, minWidth: 160 }}
          buildSuggestions={(q) => {
            const ql = q.toLowerCase();
            return officeLeads
              .filter(l => {
                const full = `${l.firstName || ''} ${l.lastName || ''}`.toLowerCase();
                return (
                  full.includes(ql) ||
                  (l.email || '').toLowerCase().includes(ql) ||
                  (l.phone || '').toLowerCase().includes(ql) ||
                  (l.country || '').toLowerCase().includes(ql)
                );
              })
              .slice(0, 8)
              .map(l => ({
                key: l.id,
                value: `${l.firstName || ''} ${l.lastName || ''}`.trim() || l.email || l.phone || '',
                label: `${l.firstName || ''} ${l.lastName || ''}`.trim() || '(no name)',
                meta: [l.email, l.country].filter(Boolean).join(' · '),
              }));
          }}
        />
        <select style={{ flex: 1, minWidth: 130, padding: '8px', background: '#363B44', border: '1px solid #444A55', borderRadius: 6, color: '#f5f6fb', fontSize: 13 }} value={filterTeam} onChange={e => { setFilterTeam(e.target.value); setPage(1); }}>
          <option value="">All Teams</option>
          {teamsForOffice.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select style={{ flex: 1, minWidth: 160, padding: '8px', background: '#363B44', border: '1px solid #444A55', borderRadius: 6, color: '#f5f6fb', fontSize: 13 }} value={filterTrades} onChange={e => { setFilterTrades(e.target.value); setPage(1); }} title="Filter by Trades Feature access">
          <option value="">All Trades Feature</option>
          <option value="on">Trades Feature ON</option>
          <option value="off">Trades Feature OFF</option>
        </select>
        <select style={{ flex: 1, minWidth: 160, padding: '8px', background: '#363B44', border: '1px solid #444A55', borderRadius: 6, color: '#f5f6fb', fontSize: 13 }} value={filterCards} onChange={e => { setFilterCards(e.target.value); setPage(1); }} title="Filter by Cards Feature access">
          <option value="">All Cards Feature</option>
          <option value="on">Cards Feature ON</option>
          <option value="off">Cards Feature OFF</option>
        </select>
        <select style={{ flex: 1, minWidth: 130, padding: '8px', background: '#363B44', border: '1px solid #444A55', borderRadius: 6, color: '#f5f6fb', fontSize: 13 }} value={filterAgent} onChange={e => { setFilterAgent(e.target.value); setPage(1); }}>
          <option value="">All (incl. assigned)</option>
          <option value="__unassigned__">Unassigned to Agent</option>
          {agents.map(a => <option key={a.id} value={a.id}>{a._selfPortfolio ? `${a.name} — My Portfolio` : a._leaderPortfolio ? `${a.name} — Leader Portfolio` : a.name}</option>)}
        </select>
        {(search || filterTeam || filterAgent || filterTrades || filterCards) && (
          <button onClick={() => { setSearch(''); setFilterTeam(''); setFilterAgent(''); setFilterTrades(''); setFilterCards(''); setPage(1); }} style={{ padding: '8px 12px', background: '#444A55', color: '#a3adc0', border: '1px solid #444A55', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}>Clear</button>
        )}
        <button
          onClick={() => setShowShuffle(v => !v)}
          style={{ padding: '8px 12px', background: showShuffle ? '#0A84FF' : '#444A55', color: showShuffle ? '#2A2E36' : '#0A84FF', border: '1px solid #0A84FF', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}
        >
          🔀 Shuffle / Distribute
        </button>
        {currentUser.canAddLead && (
          <button
            onClick={() => setShowCreateLead(true)}
            style={{ padding: '8px 14px', background: '#F0B90B', color: '#2A2E36', border: 'none', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 700 }}
          >
            + New Lead
          </button>
        )}
      </div>

      {showShuffle && (
        <div style={{ background: '#363B44', border: '1px solid #0A84FF', borderRadius: 6, padding: 14, marginBottom: 10 }}>
          <div style={{ fontSize: 12, color: '#0A84FF', fontWeight: 600, marginBottom: 8 }}>
            Shuffle / Distribute — {selected.length > 0 ? `${selected.length} selected lead(s)` : `all leads with no agent (${officeLeads.filter(l => !l.assignedToAgent).length})`}
          </div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: '#a3adc0', marginBottom: 4 }}>Distribute among</div>
              <select value={shuffleScope} onChange={e => { setShuffleScope(e.target.value); setShuffleTargets([]); }} style={{ padding: '6px 8px', background: '#444A55', border: '1px solid #444A55', borderRadius: 4, color: '#f5f6fb', fontSize: 13 }}>
                <option value="teams">Teams in this office</option>
                <option value="agents">Agents in this office</option>
              </select>
            </div>
          </div>
          <div style={{ fontSize: 11, color: '#a3adc0', marginBottom: 6 }}>Pick targets ({shuffleTargets.length} selected):</div>
          <div style={{ maxHeight: 130, overflowY: 'auto', background: '#363B44', border: '1px solid #444A55', borderRadius: 6, padding: 8, display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {(shuffleScope === 'teams' ? teamsForOffice.map(t => ({ id: t.id, label: t.name })) : agents.filter(a => !a._selfPortfolio).map(a => ({ id: a.id, label: `${a._leaderPortfolio ? `${a.name} — Leader Portfolio` : a.name} · ${getTeamName(a.teamId, data.teams)}` }))).map(t => (
              <button
                key={t.id}
                onClick={() => toggleShuffleTarget(t.id)}
                style={{
                  padding: '4px 10px', borderRadius: 4, fontSize: 11, cursor: 'pointer',
                  background: shuffleTargets.includes(t.id) ? '#0A84FF' : '#444A55',
                  color: shuffleTargets.includes(t.id) ? '#2A2E36' : '#f5f6fb',
                  border: 'none', fontWeight: shuffleTargets.includes(t.id) ? 600 : 400,
                }}
              >{t.label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleShuffleOffice} disabled={shuffleTargets.length === 0} style={{ padding: '6px 14px', background: '#0A84FF', color: '#2A2E36', border: 'none', borderRadius: 4, fontWeight: 600, fontSize: 13, cursor: 'pointer', opacity: shuffleTargets.length === 0 ? 0.5 : 1 }}>🔀 Shuffle Now</button>
            <button onClick={() => setShuffleTargets([])} style={{ padding: '6px 12px', background: '#444A55', color: '#a3adc0', border: '1px solid #444A55', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}>Clear</button>
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <div style={{ background: '#363B44', border: '1px solid #F0B90B', borderRadius: 6, padding: '10px 14px', marginBottom: 10, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: '#F0B90B', fontSize: 13, fontWeight: 600 }}>{selected.length} selected</span>
          <select style={{ padding: '6px 8px', background: '#444A55', border: '1px solid #474D57', borderRadius: 4, color: '#EAECEF', fontSize: 13 }} value={bulkTeamId} onChange={e => setBulkTeamId(e.target.value)}>
            <option value="">Assign to Team...</option>
            {teamsForOffice.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button onClick={handleBulkAssignTeam} style={{ padding: '6px 12px', background: '#F0B90B', color: '#2A2E36', border: 'none', borderRadius: 4, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Assign Team</button>
          <select style={{ padding: '6px 8px', background: '#444A55', border: '1px solid #474D57', borderRadius: 4, color: '#EAECEF', fontSize: 13 }} value={bulkAgentId} onChange={e => setBulkAgentId(e.target.value)}>
            <option value="">Assign to Agent...</option>
            {agents.filter(a => !a._selfPortfolio).map(a => <option key={a.id} value={a.id}>{a._leaderPortfolio ? `${a.name} — Leader Portfolio` : a.name} ({getTeamName(a.teamId, data.teams)})</option>)}
          </select>
          <button onClick={handleBulkAssignAgent} style={{ padding: '6px 12px', background: '#0ECB81', color: '#2A2E36', border: 'none', borderRadius: 4, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Assign Agent</button>
          <button onClick={() => setSelected([])} style={{ padding: '6px 10px', background: 'transparent', color: '#848E9C', border: '1px solid #444A55', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}>Clear selection</button>
        </div>
      )}

      <div style={{ fontSize: 12, color: '#848E9C', marginBottom: 8 }}>
        {filtered.length} leads · page {page}/{totalPages}
      </div>

      <div className="aax-admin-table-container">
        <table className="aax-admin-table">
          <thead>
            <tr>
              <th><input type="checkbox" checked={allPageSelected} onChange={toggleAll} /></th>
              <th>Client ID</th>
              <th>Name</th>
              <th>Country</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Trades Feature</th>
              <th style={{ textAlign: 'center' }}>Cards Feature</th>
              <th>Team</th>
              <th>Agent</th>
              <th>Registered</th>
              <th style={{ width: 90, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', padding: 20, color: '#848E9C' }}>No leads match your filters.</td></tr>
            ) : paged.map(lead => (
              <tr key={lead.id} style={{ background: selected.includes(lead.id) ? '#363B44' : undefined }}>
                <td><input type="checkbox" checked={selected.includes(lead.id)} onChange={e => setSelected(e.target.checked ? [...selected, lead.id] : selected.filter(id => id !== lead.id))} /></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#848E9C' }}>{lead.id ? lead.id.slice(0, 6) : '—'}</span>
                    {lead.id && <button title={lead.id} onClick={() => navigator.clipboard.writeText(lead.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#848E9C', padding: '2px 4px', lineHeight: 1, borderRadius: 3 }} onMouseEnter={e => e.currentTarget.style.color = '#F0B90B'} onMouseLeave={e => e.currentTarget.style.color = '#848E9C'}><i className="fas fa-copy" style={{ fontSize: 10 }}></i></button>}
                  </div>
                </td>
                <td>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{lead.firstName} {lead.lastName}</div>
                  <div style={{ fontSize: 11, color: '#848E9C' }}>{lead.phone}</div>
                </td>
                <td style={{ fontSize: 12 }}>{getCountryFlag(lead.countryCode, lead.country)} {lead.country}</td>
                <td><span className={`aax-status-badge ${statusClass(lead.stage)}`}>{normalizeStage(lead.stage)}</span></td>
                <td style={{ textAlign: 'center' }}><TradesStatusBadge enabled={lead.tradesEnabled !== false} /></td>
                <td style={{ textAlign: 'center' }}><CardsStatusBadge enabled={lead.cardsEnabled !== false} /></td>
                <td style={{ color: lead.assignedToTeam ? '#EAECEF' : '#F0B90B', fontSize: 12 }}>
                  {lead.assignedToTeam ? getTeamName(lead.assignedToTeam, data.teams) : 'Unassigned'}
                </td>
                <td style={{ color: lead.assignedToAgent ? '#0ECB81' : '#848E9C', fontSize: 12 }}>
                  {lead.assignedToAgent ? getUserName(lead.assignedToAgent, data.users) : '—'}
                </td>
                <td style={{ fontSize: 11, color: '#848E9C' }}>{lead.registeredDate || '—'}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button
                    title="Add comment"
                    onClick={() => setCommentLead(lead)}
                    style={{ background: 'transparent', border: '1px solid #444A55', color: '#EAECEF', padding: '3px 8px', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}
                  >💬</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreateLead && currentUser.canAddLead && (
        <CreateLeadModal
          scope={{ officeId: currentUser.officeId }}
          teamsForOffice={teamsForOffice}
          agents={agents}
          onClose={() => setShowCreateLead(false)}
          onCreate={async (payload) => {
            const created = await createLead(payload);
            if (created) setShowCreateLead(false);
          }}
        />
      )}

      {commentLead && (
        <AddCommentModal
          leadName={`${commentLead.firstName || ''} ${commentLead.lastName || ''}`.trim()}
          onClose={() => setCommentLead(null)}
          onSubmit={(text) => {
            updateLead(commentLead.id, {
              comment: text,
              lastCommentDate: new Date().toISOString().slice(0, 10),
              _actorName: currentUser.name,
              _actorId: currentUser.id,
            });
            setCommentLead(null);
          }}
        />
      )}

      {totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
          <button onClick={() => setPage(1)} disabled={page === 1} style={{ padding: '5px 10px', background: '#444A55', color: '#EAECEF', border: '1px solid #474D57', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}>«</button>
          <button onClick={() => setPage(p => p - 1)} disabled={page === 1} style={{ padding: '5px 10px', background: '#444A55', color: '#EAECEF', border: '1px solid #474D57', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}>‹</button>
          <span style={{ color: '#a3adc0', fontSize: 12 }}>Page {page} / {totalPages}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages} style={{ padding: '5px 10px', background: '#444A55', color: '#EAECEF', border: '1px solid #474D57', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}>›</button>
          <button onClick={() => setPage(totalPages)} disabled={page >= totalPages} style={{ padding: '5px 10px', background: '#444A55', color: '#EAECEF', border: '1px solid #474D57', borderRadius: 4, cursor: 'pointer', fontSize: 12 }}>»</button>
        </div>
      )}
    </div>
  );
}

export default OfficeManagerPanel;
