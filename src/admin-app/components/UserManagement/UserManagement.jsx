import React, { useState, useContext, useEffect, useRef } from 'react';
import { DataContext, NotificationContext, LEAD_STATUSES } from '../../App';
import { updateLeadApi, assignLeadApi, deleteLeadApi, restoreLeadApi, fetchAllLeads } from '../../adminApi';
import EditNameModal from '../Modals/EditNameModal';
import EditEmailModal from '../Modals/EditEmailModal';
import SetPasswordModal from '../Modals/SetPasswordModal';
import ViewPasswordModal from '../Modals/ViewPasswordModal';
import KycDetailsModal from '../Modals/KycDetailsModal';
import LeadAssignment from '../ClientAssignment/ClientAssignment';
import { useConfirmDialog } from '../ConfirmModal/ConfirmModal';
import CreateClientModal from './CreateClientModal';

const UserManagement = () => {
  const { leads, setLeads, logAdminAction } = useContext(DataContext);
  const showNotification = useContext(NotificationContext);
  const [confirmDialog, confirm] = useConfirmDialog();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [kycFilter, setKycFilter] = useState('all');
  const [leadStatusFilter, setLeadStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [currentView, setCurrentView] = useState('all');
  const leadsPerPage = 10;

  const [selectedIds, setSelectedIds] = useState([]);
  const [deletedItems, setDeletedItems] = useState([]);
  const [binPage, setBinPage] = useState(1);
  const [binLoading, setBinLoading] = useState(false);
  const binPageSize = 10;
  const binFetched = useRef(false);

  useEffect(() => {
    if (currentView !== 'bin' || binFetched.current) return;
    binFetched.current = true;
    setBinLoading(true);
    fetchAllLeads({ includeDeleted: 'only' })
      .then(({ leads: deleted }) => {
        const mapped = (deleted || []).map(l => ({ ...l, deletedAt: l.deletedAt || l.deleted_at || null }));
        setDeletedItems(mapped);
      })
      .catch(() => {})
      .finally(() => setBinLoading(false));
  }, [currentView]);

  const [isCreateClientModalOpen, setIsCreateClientModalOpen] = useState(false);
  const [isEditNameModalOpen, setIsEditNameModalOpen] = useState(false);
  const [isEditEmailModalOpen, setIsEditEmailModalOpen] = useState(false);
  const [isSetPasswordModalOpen, setIsSetPasswordModalOpen] = useState(false);
  const [isViewPasswordModalOpen, setIsViewPasswordModalOpen] = useState(false);
  const [isKycDetailsModalOpen, setIsKycDetailsModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);

  const filteredLeads = (leads || []).filter(lead => {
    if (!lead) return false;

    let viewMatch = true;
    if (currentView === 'assigned') {
      viewMatch = lead.officeId && lead.teamId && lead.agentId;
    } else if (currentView === 'new') {
      viewMatch = !lead.officeId && !lead.teamId && !lead.agentId;
    }

    const searchMatch = searchQuery === '' ||
      (lead.name && lead.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (lead.email && lead.email.toLowerCase().includes(searchQuery.toLowerCase()));

    const statusMatch = statusFilter === 'all' || (lead.status && lead.status.toLowerCase() === statusFilter);
    const kycMatch = kycFilter === 'all' || (lead.kycStatus && lead.kycStatus.toLowerCase() === kycFilter.toLowerCase());
    const leadStatusMatch = leadStatusFilter === 'all' || (lead.leadStatus && lead.leadStatus.toLowerCase() === leadStatusFilter.toLowerCase());

    return viewMatch && searchMatch && statusMatch && kycMatch && leadStatusMatch;
  });

  const totalPages = Math.ceil(filteredLeads.length / leadsPerPage);
  const startIndex = (currentPage - 1) * leadsPerPage;
  const paginatedLeads = filteredLeads.slice(startIndex, startIndex + leadsPerPage);

  const binTotalPages = Math.ceil(deletedItems.length / binPageSize);
  const pagedBin = deletedItems.slice((binPage - 1) * binPageSize, binPage * binPageSize);

  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber);
  };

  const softDeleteLead = async (lead) => {
    const ok = await confirm({
      title: 'Move client to bin?',
      message: `Move "${lead.name}" to the recycle bin? You can restore them later from the Bin tab.`,
      confirmLabel: 'Move to bin',
      tone: 'warning',
    });
    if (!ok) return;
    const now = new Date().toISOString();
    setLeads(prev => prev.filter(l => l.id !== lead.id));
    setDeletedItems(prev => [...prev, { ...lead, deletedAt: now }]);
    showNotification(`${lead.name} moved to bin.`);
    deleteLeadApi(lead.id).catch(err => {
      console.error('[UserManagement] softDeleteLead failed', err);
      showNotification('Could not delete client on the server.');
      setLeads(prev => [...prev, lead]);
      setDeletedItems(prev => prev.filter(l => l.id !== lead.id));
    });
  };

  const handleBulkPermanentDeleteActive = async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const ok = await confirm({
      title: `Permanently delete ${count} client${count > 1 ? 's' : ''}?`,
      message: `Permanently delete ${count} selected client${count > 1 ? 's' : ''}? This cannot be undone — all account data will be erased.`,
      confirmLabel: 'Delete forever',
      tone: 'danger',
    });
    if (!ok) return;
    const toDelete = (leads || []).filter(l => selectedIds.includes(l.id));
    setLeads(prev => prev.filter(l => !selectedIds.includes(l.id)));
    showNotification(`${count} client${count > 1 ? 's' : ''} permanently deleted.`);
    setSelectedIds([]);
    Promise.allSettled(toDelete.map(l => deleteLeadApi(l.id, { permanent: true, force: true }))).then(results => {
      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length > 0) showNotification(`${failed.length} client(s) could not be permanently deleted on the server.`);
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const ok = await confirm({
      title: `Move ${count} client${count > 1 ? 's' : ''} to bin?`,
      message: `Move ${count} selected client${count > 1 ? 's' : ''} to the recycle bin? You can restore them from the Bin tab.`,
      confirmLabel: 'Move to bin',
      tone: 'warning',
    });
    if (!ok) return;
    const now = new Date().toISOString();
    const toDelete = (leads || []).filter(l => selectedIds.includes(l.id));
    setLeads(prev => prev.filter(l => !selectedIds.includes(l.id)));
    setDeletedItems(prev => [...prev, ...toDelete.map(l => ({ ...l, deletedAt: now }))]);
    showNotification(`${count} client${count > 1 ? 's' : ''} moved to bin.`);
    setSelectedIds([]);
    Promise.allSettled(toDelete.map(l => deleteLeadApi(l.id))).then(results => {
      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length > 0) showNotification(`${failed.length} client(s) could not be deleted on the server.`);
    });
  };

  const restoreItem = (lead) => {
    const { deletedAt: _drop, ...restored } = lead;
    setDeletedItems(prev => prev.filter(l => l.id !== lead.id));
    setLeads(prev => [...prev, restored]);
    showNotification(`${lead.name} restored.`);
    restoreLeadApi(lead.id).catch(err => {
      console.error('[UserManagement] restoreLeadApi failed', err);
      showNotification('Could not restore client on the server.');
      setLeads(prev => prev.filter(l => l.id !== lead.id));
      setDeletedItems(prev => [...prev, lead]);
    });
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    const toRestore = deletedItems.filter(l => selectedIds.includes(l.id));
    if (toRestore.length === 0) return;
    toRestore.forEach(l => {
      const { deletedAt: _drop, ...restored } = l;
      setLeads(prev => [...prev, restored]);
    });
    setDeletedItems(prev => prev.filter(l => !selectedIds.includes(l.id)));
    showNotification(`${toRestore.length} client${toRestore.length > 1 ? 's' : ''} restored.`);
    setSelectedIds([]);
    Promise.allSettled(toRestore.map(l => restoreLeadApi(l.id))).then(results => {
      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length > 0) showNotification(`${failed.length} client(s) could not be restored on the server.`);
    });
  };

  const permanentDeleteItem = async (lead) => {
    const ok = await confirm({
      title: 'Permanently delete client?',
      message: `Permanently delete "${lead.name}"? This cannot be undone.`,
      confirmLabel: 'Delete forever',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletedItems(prev => prev.filter(l => l.id !== lead.id));
    showNotification(`${lead.name} permanently deleted.`);
    deleteLeadApi(lead.id, { permanent: true }).catch(err => {
      console.error('[UserManagement] permanentDelete failed', err);
      showNotification('Could not permanently delete client on the server.');
      setDeletedItems(prev => [...prev, lead]);
    });
  };

  const handleBulkPermanentDelete = async () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const ok = await confirm({
      title: `Permanently delete ${count} client${count > 1 ? 's' : ''}?`,
      message: `Permanently delete ${count} selected client${count > 1 ? 's' : ''}? This cannot be undone.`,
      confirmLabel: 'Delete forever',
      tone: 'danger',
    });
    if (!ok) return;
    const toDelete = deletedItems.filter(l => selectedIds.includes(l.id));
    setDeletedItems(prev => prev.filter(l => !selectedIds.includes(l.id)));
    showNotification(`${count} client${count > 1 ? 's' : ''} permanently deleted.`);
    setSelectedIds([]);
    Promise.allSettled(toDelete.map(l => deleteLeadApi(l.id, { permanent: true }))).then(results => {
      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length > 0) showNotification(`${failed.length} client(s) could not be permanently deleted.`);
    });
  };

  const handleLeadAction = async (lead, action) => {
    setSelectedLead(lead);
    switch (action) {
      case 'edit-name':
        setIsEditNameModalOpen(true);
        break;
      case 'edit-email':
        setIsEditEmailModalOpen(true);
        break;
      case 'set-password':
        setIsSetPasswordModalOpen(true);
        break;
      case 'view-password':
        setIsViewPasswordModalOpen(true);
        break;
      case 'kyc-details':
        setIsKycDetailsModalOpen(true);
        break;
      case 'suspend': {
        const ok = await confirm({
          title: 'Suspend client?',
          message: `Are you sure you want to suspend ${lead.name}? They will lose access until reactivated.`,
          confirmLabel: 'Suspend',
          tone: 'warning',
        });
        if (!ok) break;
        setLeads(prevLeads => prevLeads.map(item =>
          item.id === lead.id ? { ...item, status: 'suspended' } : item
        ));
        logAdminAction('Admin', 'Suspend Lead', `Suspended lead ${lead.name}`);
        showNotification(`${lead.name} has been suspended.`, 'success');
        break;
      }
      case 'activate': {
        const ok = await confirm({
          title: 'Activate client?',
          message: `Are you sure you want to activate ${lead.name}?`,
          confirmLabel: 'Activate',
        });
        if (!ok) break;
        setLeads(prevLeads => prevLeads.map(item =>
          item.id === lead.id ? { ...item, status: 'active' } : item
        ));
        logAdminAction('Admin', 'Activate Lead', `Activated lead ${lead.name}`);
        showNotification(`${lead.name} has been activated.`, 'success');
        break;
      }
      case 'delete': {
        await softDeleteLead(lead);
        break;
      }
      case 'unassign': {
        const ok = await confirm({
          title: 'Unassign client?',
          message: `Are you sure you want to unassign ${lead.name} from their current office/team/agent?`,
          confirmLabel: 'Unassign',
          tone: 'warning',
        });
        if (!ok) break;
        setLeads(prevLeads => prevLeads.map(item =>
          item.id === lead.id ? { ...item, officeId: undefined, teamId: undefined, agentId: undefined } : item
        ));
        logAdminAction('Admin', 'Unassign Lead', `Unassigned lead ${lead.name}`);
        showNotification(`${lead.name} has been unassigned.`, 'success');
        assignLeadApi(lead.id, { officeId: null, teamId: null, agentId: null }).catch((err) => {
          console.error('[UserManagement] assignLeadApi unassign failed', err);
        });
        break;
      }
      default:
        break;
    }
  };

  const isBinView = currentView === 'bin';
  const allPageSelected = paginatedLeads.length > 0 && paginatedLeads.every(l => selectedIds.includes(l.id));
  const allBinPageSelected = pagedBin.length > 0 && pagedBin.every(l => selectedIds.includes(l.id));

  const tabStyle = (v) => ({
    padding: '10px 20px',
    border: 'none',
    background: currentView === v ? '#F0B90B' : 'transparent',
    color: currentView === v ? '#1A1D23' : '#848E9C',
    borderBottom: currentView === v ? '2px solid #F0B90B' : 'none',
    cursor: 'pointer',
    fontWeight: currentView === v ? '700' : '500',
  });

  const switchTab = (v) => { setCurrentView(v); setSelectedIds([]); if (v === 'bin') setBinPage(1); };

  return (
    <div id="lead-management-section" className="aax-admin-section">
      {confirmDialog}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <h2 style={{ margin: 0 }}>👥 Client Management</h2>
        <button
          onClick={() => setIsCreateClientModalOpen(true)}
          style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: '#F0B90B', color: '#1A1D23', fontWeight: 700, cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}
        >
          ➕ Create Client
        </button>
      </div>

      <div className="tab-navigation" style={{ marginBottom: '20px', borderBottom: '1px solid #444A55', display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        <button className={`tab-button ${currentView === 'all' ? 'aax-active' : ''}`} onClick={() => switchTab('all')} style={tabStyle('all')}>
          📋 All Clients ({(leads || []).length})
        </button>
        <button className={`tab-button ${currentView === 'assigned' ? 'aax-active' : ''}`} onClick={() => switchTab('assigned')} style={tabStyle('assigned')}>
          👥 Assigned ({(leads || []).filter(item => item && item.officeId && item.teamId && item.agentId).length})
        </button>
        <button className={`tab-button ${currentView === 'new' ? 'aax-active' : ''}`} onClick={() => switchTab('new')} style={tabStyle('new')}>
          🆕 New ({(leads || []).filter(item => item && !item.officeId && !item.teamId && !item.agentId).length})
        </button>
        <button className={`tab-button ${currentView === 'assignment' ? 'aax-active' : ''}`} onClick={() => switchTab('assignment')} style={tabStyle('assignment')}>
          🎯 Assign Leads
        </button>
        <button className={`tab-button ${currentView === 'bin' ? 'aax-active' : ''}`} onClick={() => switchTab('bin')} style={tabStyle('bin')}>
          🗑 Bin ({deletedItems.length})
        </button>
      </div>

      {currentView === 'assignment' ? (
        <LeadAssignment />
      ) : isBinView ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 13, color: '#848E9C' }}>
              {binLoading ? 'Loading bin…' : `${deletedItems.length} item${deletedItems.length !== 1 ? 's' : ''} in bin — can be restored or permanently removed.`}
            </div>
            {deletedItems.length > 0 && !binLoading && (
              <button
                style={{ padding: '7px 14px', borderRadius: 7, border: 'none', background: '#c0392b', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Empty entire bin?`,
                    message: `Permanently delete all ${deletedItems.length} client${deletedItems.length !== 1 ? 's' : ''} in the bin? This cannot be undone.`,
                    confirmLabel: 'Empty bin',
                    tone: 'danger',
                  });
                  if (!ok) return;
                  const snapshot = [...deletedItems];
                  setDeletedItems([]);
                  setSelectedIds([]);
                  showNotification(`${snapshot.length} client${snapshot.length !== 1 ? 's' : ''} permanently deleted.`);
                  Promise.allSettled(snapshot.map(l => deleteLeadApi(l.id, { permanent: true }))).then(results => {
                    const failed = results.filter(r => r.status === 'rejected');
                    if (failed.length > 0) {
                      showNotification(`${failed.length} client(s) could not be deleted on the server.`);
                      const failedIds = new Set(snapshot.filter((_, i) => results[i].status === 'rejected').map(l => l.id));
                      setDeletedItems(prev => [...prev, ...snapshot.filter(l => failedIds.has(l.id))]);
                    }
                  });
                }}
              >
                🗑 Empty Bin
              </button>
            )}
          </div>
          {selectedIds.length > 0 && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, padding: '8px 12px', background: '#363B44', borderRadius: 6, border: '1px solid #F0B90B', flexWrap: 'wrap' }}>
              <span style={{ color: '#F0B90B', fontSize: 12, fontWeight: 600 }}>{selectedIds.length} selected</span>
              <button className="aax-super-admin-btn aax-super-admin-btn-small" onClick={handleBulkRestore}>↩ Restore Selected</button>
              <button className="aax-super-admin-btn aax-super-admin-btn-small" style={{ background: '#c0392b', color: '#fff' }} onClick={handleBulkPermanentDelete}>✕ Delete Selected Forever</button>
              <button onClick={() => setSelectedIds([])} style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid #444A55', color: '#848E9C', fontSize: 11, padding: '3px 8px', borderRadius: 4, cursor: 'pointer' }}>Clear</button>
            </div>
          )}
          {pagedBin.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#848E9C' }}>The bin is empty.</div>
          ) : (
            <div className="aax-admin-table-container">
              <table className="aax-admin-table">
                <thead>
                  <tr>
                    <th style={{ width: 28 }}>
                      <input type="checkbox"
                        checked={allBinPageSelected}
                        onChange={e => {
                          if (e.target.checked) setSelectedIds(prev => [...new Set([...prev, ...pagedBin.map(l => l.id)])]);
                          else setSelectedIds(prev => prev.filter(id => !pagedBin.find(l => l.id === id)));
                        }}
                      />
                    </th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Deleted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedBin.map(lead => (
                    <tr key={lead.id}>
                      <td>
                        <input type="checkbox"
                          checked={selectedIds.includes(lead.id)}
                          onChange={e => setSelectedIds(e.target.checked ? [...selectedIds, lead.id] : selectedIds.filter(id => id !== lead.id))}
                        />
                      </td>
                      <td><strong>{lead.name || 'Unknown'}</strong></td>
                      <td style={{ fontSize: '0.85rem', color: '#848E9C' }}>{lead.email || 'Unknown'}</td>
                      <td>
                        <span className={`aax-status-badge status-${lead.status || 'unknown'}`}>
                          {lead.status || 'Unknown'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: '#848E9C' }}>
                        {lead.deletedAt ? new Date(lead.deletedAt).toLocaleDateString() : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="aax-btn-small aax-btn-secondary" onClick={() => restoreItem(lead)}>↩ Restore</button>
                          <button className="aax-btn-small btn-danger" onClick={() => permanentDeleteItem(lead)}>✕ Delete Forever</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {binTotalPages > 1 && (
            <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
              <button className="aax-btn-small aax-pagination-btn-gold" disabled={binPage === 1} onClick={() => setBinPage(p => p - 1)}>← Prev</button>
              <span style={{ color: '#848E9C', fontSize: 12 }}>Page {binPage} of {binTotalPages}</span>
              <button className="aax-btn-small aax-pagination-btn-gold" disabled={binPage >= binTotalPages} onClick={() => setBinPage(p => p + 1)}>Next →</button>
            </div>
          )}
        </div>
      ) : (
        <>
          {selectedIds.length > 0 && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, padding: '8px 12px', background: '#363B44', borderRadius: 6, border: '1px solid #F0B90B', flexWrap: 'wrap' }}>
              <span style={{ color: '#F0B90B', fontSize: 12, fontWeight: 600 }}>{selectedIds.length} selected</span>
              <button
                className="aax-super-admin-btn aax-super-admin-btn-small"
                style={{ background: 'rgba(246,70,93,0.15)', color: '#F6465D', border: '1px solid #F6465D40' }}
                onClick={handleBulkDelete}
              >
                🗑 Move to Bin
              </button>
              <button
                className="aax-super-admin-btn aax-super-admin-btn-small"
                style={{ background: '#c0392b', color: '#fff' }}
                onClick={handleBulkPermanentDeleteActive}
                title="Permanently delete selected — cannot be undone"
              >
                ✕ Delete Forever
              </button>
              <button onClick={() => setSelectedIds([])} style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid #444A55', color: '#848E9C', fontSize: 11, padding: '3px 8px', borderRadius: 4, cursor: 'pointer' }}>Clear</button>
            </div>
          )}
          <div className="search-container">
            <input
              type="search"
              id="user-search"
              className="aax-search-input"
              placeholder="🔍  Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select id="user-status-filter" className="search-dropdown" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">🟢 Active</option>
              <option value="suspended">⏸️ Suspended</option>
              <option value="blacklisted">🚫 Blacklisted</option>
            </select>
            <select id="user-kyc-filter" className="search-dropdown" value={kycFilter} onChange={(e) => setKycFilter(e.target.value)}>
              <option value="all">All KYC Status</option>
              <option value="verified">✅ Verified</option>
              <option value="pending">⏳ Pending</option>
              <option value="rejected">❌ Rejected</option>
              <option value="not submitted">📋 Not Submitted</option>
            </select>
            <select id="user-lead-status-filter" className="search-dropdown" value={leadStatusFilter} onChange={(e) => setLeadStatusFilter(e.target.value)}>
              <option value="all">All Lead Status</option>
              {LEAD_STATUSES.map(status => (
                <option key={status} value={status.toLowerCase()}>{status}</option>
              ))}
            </select>
          </div>
          <div className="aax-admin-table-container">
            <table className="aax-admin-table">
              <thead>
                <tr>
                  <th style={{ width: 28 }}>
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={e => {
                        if (e.target.checked) setSelectedIds(prev => [...new Set([...prev, ...paginatedLeads.map(l => l.id)])]);
                        else setSelectedIds(prev => prev.filter(id => !paginatedLeads.find(l => l.id === id)));
                      }}
                    />
                  </th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>KYC Status</th>
                  <th>Lead Status</th>
                  {currentView === 'assigned' && (
                    <>
                      <th>Office</th>
                      <th>Team</th>
                      <th>Agent</th>
                    </>
                  )}
                  <th>Last Login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedLeads.length === 0 ? (
                  <tr><td colSpan={currentView === 'assigned' ? '11' : '8'} style={{ textAlign: 'center', padding: '32px', color: '#a3adc0' }}>No clients found</td></tr>
                ) : (
                  paginatedLeads.map((lead) => (
                    <tr key={lead.id} style={{ background: selectedIds.includes(lead.id) ? '#363B44' : undefined }}>
                      <td onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead.id)}
                          onChange={e => setSelectedIds(e.target.checked ? [...selectedIds, lead.id] : selectedIds.filter(id => id !== lead.id))}
                        />
                      </td>
                      <td><strong>{lead.name || 'Unknown'}</strong></td>
                      <td>{lead.email || 'Unknown'}</td>
                      <td>
                        <span className={`aax-status-badge status-${lead.status || 'unknown'}`}>
                          {(lead.status === 'active' ? '🟢' : lead.status === 'suspended' ? '⏸️' : '🚫')} {lead.status || 'Unknown'}
                        </span>
                      </td>
                      <td>
                        <span className={`aax-status-badge status-${lead.kycStatus ? lead.kycStatus.toLowerCase() : 'unknown'}`}>
                          {lead.kycStatus === 'verified' ? '✅' : lead.kycStatus === 'pending' ? '⏳' : '❌'} {lead.kycStatus || 'Unknown'}
                        </span>
                      </td>
                      <td>
                        <span className={`aax-status-badge status-${lead.leadStatus ? lead.leadStatus.toLowerCase().replace(' ', '-') : 'unknown'}`}>
                          {lead.leadStatus || 'Unknown'}
                        </span>
                      </td>
                      {currentView === 'assigned' && (
                        <>
                          <td>{lead.officeId ? `Office ${lead.officeId.split('-')[1]}` : 'N/A'}</td>
                          <td>{lead.teamId ? `Team ${lead.teamId.split('-')[3]?.toUpperCase()}` : 'N/A'}</td>
                          <td>{lead.agentId ? `Agent ${lead.agentId.split('-')[5]}` : 'N/A'}</td>
                        </>
                      )}
                      <td style={{ fontSize: '0.85rem' }}>{lead.lastLogin || 'Never'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <button className="aax-btn-small btn-info" onClick={() => handleLeadAction(lead, 'edit-name')} title="Edit Name">📝 Name</button>
                          <button className="aax-btn-small btn-info" onClick={() => handleLeadAction(lead, 'edit-email')} title="Edit Email">✉️ Email</button>
                          <button className="aax-btn-small aax-btn-secondary" onClick={() => handleLeadAction(lead, 'set-password')} title="Set Password">🔐 Pwd</button>
                          <button className="aax-btn-small aax-btn-secondary" onClick={() => handleLeadAction(lead, 'view-password')} title="View Password">👁️ View</button>
                          <button className="aax-btn-small btn-info" onClick={() => handleLeadAction(lead, 'kyc-details')} title="KYC Details">📋 KYC</button>
                          {lead.status === 'active' ? (
                            <button className="aax-btn-small btn-danger" onClick={() => handleLeadAction(lead, 'suspend')} title="Suspend">🚫 Block</button>
                          ) : (
                            <button className="aax-btn-small btn-success" onClick={() => handleLeadAction(lead, 'activate')} title="Activate">✅ Active</button>
                          )}
                          {currentView === 'assigned' && (
                            <button className="aax-btn-small btn-warning" onClick={() => handleLeadAction(lead, 'unassign')} title="Unassign from Office/Team/Agent">🔄 Unassign</button>
                          )}
                          <button className="aax-btn-small btn-danger" onClick={() => handleLeadAction(lead, 'delete')} title="Move to bin">🗑️ Bin</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="aax-pagination">
            <div style={{ color: '#a3adc0', fontSize: '0.85rem' }}>
              Showing {filteredLeads.length > 0 ? startIndex + 1 : 0} to {Math.min(startIndex + leadsPerPage, filteredLeads.length)} of {filteredLeads.length} results
            </div>
            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
              <button
                className="aax-btn-small aax-pagination-btn-gold"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
              >
                ← Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((i) => (
                <button
                  key={i}
                  className="aax-btn-small"
                  onClick={() => handlePageChange(i)}
                  style={{
                    background: i === currentPage ? '#f3ba2f' : '#2A2E36',
                    color: i === currentPage ? '#1A1D23' : '#848E9C',
                    fontWeight: i === currentPage ? '700' : '500',
                    border: i === currentPage ? '1px solid #f3ba2f' : '1px solid #3A3F4A',
                  }}
                >
                  {i}
                </button>
              ))}
              <button
                className="aax-btn-small aax-pagination-btn-gold"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
              >
                Next →
              </button>
            </div>
          </div>
        </>
      )}

      {isCreateClientModalOpen && (
        <CreateClientModal
          onClose={() => setIsCreateClientModalOpen(false)}
          onCreated={(newClient, plainPassword) => {
            setLeads(prev => [newClient, ...prev]);
            setIsCreateClientModalOpen(false);
            showNotification(`✅ Client "${newClient.name}" created. Password: ${plainPassword}`);
          }}
        />
      )}

      {isEditNameModalOpen && selectedLead && (
        <EditNameModal
          isOpen={isEditNameModalOpen}
          onClose={() => setIsEditNameModalOpen(false)}
          lead={selectedLead}
        />
      )}
      {isEditEmailModalOpen && selectedLead && (
        <EditEmailModal
          isOpen={isEditEmailModalOpen}
          onClose={() => setIsEditEmailModalOpen(false)}
          lead={selectedLead}
        />
      )}
      {isSetPasswordModalOpen && selectedLead && (
        <SetPasswordModal
          key={selectedLead.id}
          isOpen={isSetPasswordModalOpen}
          onClose={() => setIsSetPasswordModalOpen(false)}
          lead={selectedLead}
          onSuccess={(newPassword) => {
            setLeads(prev => prev.map(l =>
              l.id === selectedLead.id ? { ...l, clientPassword: newPassword, client_password: newPassword } : l
            ));
          }}
        />
      )}
      {isViewPasswordModalOpen && selectedLead && (
        <ViewPasswordModal
          isOpen={isViewPasswordModalOpen}
          onClose={() => setIsViewPasswordModalOpen(false)}
          lead={selectedLead}
        />
      )}
      {isKycDetailsModalOpen && selectedLead && (
        <KycDetailsModal
          isOpen={isKycDetailsModalOpen}
          onClose={() => setIsKycDetailsModalOpen(false)}
          lead={selectedLead}
        />
      )}
    </div>
  );
};

export default UserManagement;
