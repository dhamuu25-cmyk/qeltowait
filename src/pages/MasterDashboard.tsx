import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Building2, Trash2, RefreshCw, Search, ExternalLink,
  LogOut, UserCheck, UserX, Phone, Mail, User, AlertTriangle, Activity,
  BarChart3, MapPin, CheckCircle2, XCircle, Clock, MessageSquare,
  PauseCircle, PlayCircle, Trophy, Download, Send, X,
  Globe2, Eye, Settings, TrendingUp, Lock
} from 'lucide-react';

const MASTER_KEY_STORAGE = 'qelto_master_token';

type Tab = 'overview' | 'intelligence' | 'approvals' | 'branches' | 'activity' | 'tickets' | 'settings';

const statusColor: Record<string, string> = {
  approved: '#22c55e', pending: '#eab308', rejected: '#ef4444', suspended: '#f97316'
};
const statusLabel: Record<string, string> = {
  approved: 'Active', pending: 'Pending', rejected: 'Rejected', suspended: 'Suspended'
};

function Badge({ status }: { status: string }) {
  const c = statusColor[status] || '#888';
  return (
    <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '0.25rem 0.6rem', borderRadius: '999px', background: `${c}22`, color: c, border: `1px solid ${c}44` }}>
      {statusLabel[status] || status.toUpperCase()}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div className="card" style={{ width: '100%', maxWidth: '620px', maxHeight: '85vh', overflowY: 'auto', position: 'relative', border: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ fontWeight: 800, fontSize: '1.2rem' }}>{title}</h2>
          <button className="btn btn-outline btn-icon btn-sm" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const MobileStyles = () => (
  <style>{`
    @media (max-width: 768px) {
      .master-tabs {
        overflow-x: auto;
        white-space: nowrap;
        padding-bottom: 5px;
        -webkit-overflow-scrolling: touch;
      }
      .master-tabs::-webkit-scrollbar { display: none; }
      
      .desktop-table { display: none !important; }
      .mobile-cards { display: flex !important; flex-direction: column; gap: 1rem; }
      
      .master-header {
        flex-direction: column;
        align-items: flex-start !important;
        gap: 1rem;
        padding: 1.5rem 1rem !important;
      }
      .master-header-actions {
        width: 100%;
        justify-content: space-between;
      }
      .stats-grid-master {
        grid-template-columns: 1fr 1fr !important;
      }
    }
    @media (min-width: 769px) {
      .mobile-cards { display: none !important; }
    }
  `}</style>
);

export default function MasterDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>({});
  const [companies, setCompanies] = useState<any[]>([]);
  const [pendingBranches, setPendingBranches] = useState<any[]>([]);
  const [allBranches, setAllBranches] = useState<any[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [branchSearch, setBranchSearch] = useState('');

  // Modals / detail states
  const [companyDetail, setCompanyDetail] = useState<any>(null);
  const [selectedCompany, setSelectedCompany] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Phase 14 State
  const [intelData, setIntelData] = useState<any>(null);
  const [sysConfig, setSysConfig] = useState<any>(null);
  const [intelLoading, setIntelLoading] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string; type: 'company' | 'branch'; phone?: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Password reset state
  const [resetTarget, setResetTarget] = useState<{ email: string; name: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketSearch, setTicketSearch] = useState('');

  const getToken = () => localStorage.getItem(MASTER_KEY_STORAGE) || '';

  const fetchMasterData = useCallback(async () => {
    const token = getToken();
    if (!token) {
      navigate('/qelto/master/login');
      return;
    }
    try {
      setLoading(true);
      const res = await fetch('/api/admin/dashboard', { headers: { 'Authorization': `Bearer ${token}` } });
      
      if (res.status === 401 || res.status === 403) {
        throw new Error('Unauthorized');
      }

      const { data } = await res.json();
      
      if (data) {
        setStats(data.stats);
        setCompanies(data.companies);
        setPendingBranches(data.pendingBranches);
        setAllBranches(data.allBranches);
        setRecentActivity(data.recentActivity);
        setLeaderboard(data.leaderboard);
        setSysConfig(data.sysConfig);
        setTickets(data.tickets);
      }
    } catch (err: any) { 
      console.error('[Master] Fetch error:', err); 
      if (err.message === 'Unauthorized') {
        localStorage.removeItem(MASTER_KEY_STORAGE);
        navigate('/qelto/master/login');
      }
    }
    finally { setLoading(false); }
  }, [navigate]);

  const fetchIntelligence = useCallback(async () => {
    setIntelLoading(true);
    const token = getToken();
    try {
      const res = await fetch('/api/admin/intelligence', { headers: { 'Authorization': `Bearer ${token}` } });
      const data = await res.json();
      setIntelData(data.data);
    } catch (e) { console.error('Intel error:', e); }
    finally { setIntelLoading(false); }
  }, []);

  useEffect(() => { 
    fetchMasterData(); 
    if (tab === 'intelligence') fetchIntelligence();
  }, [fetchMasterData, fetchIntelligence, tab]);

  const handleUpdateConfig = async (update: any) => {
    const token = getToken();
    try {
      const res = await fetch('/api/admin/system-config', {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(update)
      });
      if (res.ok) {
        const data = await res.json();
        setSysConfig(data.data);
        alert('System configuration updated!');
      }
    } catch (e) { alert('Failed to update config'); }
  };

  // ── Company Detail ────────────────────────────────────────────
  const openDetail = async (company: any) => {
    setSelectedCompany(company);
    setDetailLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/admin/companies/${company.id}/detail`, { headers: { 'Authorization': `Bearer ${token}` } });
      const data = await res.json();
      setCompanyDetail(data.data);
    } catch { setCompanyDetail(null); }
    finally { setDetailLoading(false); }
  };

  // ── Approve / Reject ──────────────────────────────────────────
  const handleApproveCompany = async (id: string) => {
    const token = getToken();
    const res = await fetch(`/api/admin/companies/${id}/approve`, { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
    const data = await res.json();
    if (res.ok) {
      fetchMasterData();
      setSelectedCompany(null);
      if (data.whatsapp && confirm('Company approved! Open WhatsApp now to notify the owner?')) window.open(data.whatsapp, '_blank');
      else if (!data.whatsapp) alert('Company Approved!');
    } else alert(`Failed: ${data.error}`);
  };

  const openRejectModal = (id: string, name: string, type: 'company' | 'branch', phone?: string) => {
    setRejectTarget({ id, name, type, phone });
    setRejectReason('');
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    const token = getToken();
    const url = rejectTarget.type === 'company' ? `/api/admin/companies/${rejectTarget.id}/reject` : `/api/admin/branches/${rejectTarget.id}/reject`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: rejectReason || undefined })
    });
    const data = await res.json();
    if (res.ok) {
      fetchMasterData();
      setRejectTarget(null);
      setSelectedCompany(null);
      if (data.whatsapp && confirm('Rejected! Open WhatsApp to send notification?')) window.open(data.whatsapp, '_blank');
    } else alert(`Failed: ${data.error}`);
  };

  const handleApproveBranch = async (id: string) => {
    const token = getToken();
    const res = await fetch(`/api/admin/branches/${id}/approve`, { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
    const data = await res.json();
    if (res.ok) {
      fetchMasterData();
      if (data.whatsapp && confirm('Branch activated! Notify manager via WhatsApp?')) window.open(data.whatsapp, '_blank');
    } else alert(`Failed: ${data.error}`);
  };

  const handleToggleBranch = async (id: string, currentStatus: string) => {
    if (!confirm(`${currentStatus === 'approved' ? 'Suspend' : 'Re-activate'} this branch?`)) return;
    const token = getToken();
    const res = await fetch(`/api/admin/branches/${id}/toggle`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) { fetchMasterData(); }
    else alert('Failed to toggle branch status');
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword) return;
    if (newPassword.length < 6) { alert('Password must be at least 6 characters'); return; }
    
    setResetLoading(true);
    const token = getToken();
    try {
      const res = await fetch('/api/admin/users/reset-password', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetTarget.email, password: newPassword })
      });
      if (res.ok) {
        alert(`Password for ${resetTarget.name} (${resetTarget.email}) has been reset successfully!`);
        setResetTarget(null);
        setNewPassword('');
      } else {
        const data = await res.json();
        alert(`Failed: ${data.error}`);
      }
    } catch (err) { alert('An error occurred'); }
    finally { setResetLoading(false); }
  };

  const handleDeleteCompany = async (id: string) => {
    if (!confirm('EXTREME CAUTION: This will permanently delete the company and all its data. Proceed?')) return;
    const token = getToken();
    const res = await fetch(`/api/admin/companies/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) {
        fetchMasterData();
        setSelectedCompany(null);
    } else alert('Failed to delete company');
  };

  const handleDeleteBranch = async (id: string) => {
    if (!confirm('Delete this Experience Destination location? All its bookings will be lost.')) return;
    const token = getToken();
    const res = await fetch(`/api/admin/branches/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) {
        fetchMasterData();
        if (selectedCompany) openDetail(selectedCompany); // Refresh detail modal
    } else alert('Failed to delete branch');
  };

  const handleUpdateTicket = async (id: string, status: string) => {
    const token = getToken();
    await fetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchMasterData();
  };

  // ── CSV Export ────────────────────────────────────────────────
  const exportCSV = (type: 'companies' | 'branches') => {
    const rows = type === 'companies'
      ? [['Name', 'Owner', 'Phone', 'Email', 'Status'], ...companies.map(c => [c.name, c.owner_name, c.owner_phone, c.owner_email, c.status])]
      : [['Branch', 'Company', 'Manager', 'Phone', 'Slug', 'Status'], ...allBranches.map(b => [b.name, b.company?.name, b.manager_name, b.manager_phone, b.slug, b.status])];
    const csv = rows.map(r => r.map(v => `"${v || ''}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `qelto_${type}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };



  const logout = () => { localStorage.removeItem(MASTER_KEY_STORAGE); navigate('/qelto/master/login'); };

  const pendingCompanies = companies.filter(c => c.status === 'pending');
  const totalAlerts = pendingCompanies.length + pendingBranches.length;

  const tabStyle = (t: Tab) => ({
    padding: '0.7rem 1.25rem', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.82rem',
    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
    background: tab === t ? 'rgba(239,68,68,0.12)' : 'transparent',
    color: tab === t ? '#ef4444' : 'var(--text-dim)',
    borderBottom: tab === t ? '2px solid #ef4444' : '2px solid transparent',
  });

  if (loading) return (
    <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
      <RefreshCw className="animate-spin" size={40} style={{ color: '#ef4444' }} />
    </div>
  );

  return (
    <div className="app-container">
      <MobileStyles />
      {/* ── Header ─────────────────────────────────────────────── */}
      <header className="header master-header" style={{ borderBottom: '1px solid rgba(239,68,68,0.2)' }}>
        <div className="logo">
          <ShieldCheck size={26} style={{ color: '#ef4444' }} />
          <div style={{ lineHeight: 1 }}>
            <span style={{ fontSize: '1.1rem', fontWeight: 900 }}>MASTER PORTAL</span>
            <span style={{ fontSize: '0.58rem', fontWeight: 700, color: 'var(--text-dim)', display: 'block', letterSpacing: '0.1em' }}>PLATFORM GOVERNANCE LAYER</span>
          </div>
        </div>
        <div className="master-header-actions" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {totalAlerts > 0 && (
            <button className="btn" style={{ background: '#ef4444', color: '#fff', fontSize: '0.75rem', fontWeight: 900, gap: '0.4rem' }} onClick={() => setTab('approvals')}>
              <AlertTriangle size={13} /> {totalAlerts} Pending
            </button>
          )}
          <button className="btn btn-outline btn-icon" onClick={fetchMasterData} title="Refresh"><RefreshCw size={15} /></button>
          <button className="btn btn-outline btn-icon" onClick={logout} title="Logout"><LogOut size={15} /></button>
        </div>
      </header>

      <main className="main-content">
        {/* ── Tabs ───────────────────────────────────────────────── */}
        <div className="master-tabs" style={{ display: 'flex', gap: '0.1rem', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)' }}>
          {[
            { key: 'overview', label: 'Overview', icon: <BarChart3 size={14} /> },
            { key: 'intelligence', label: 'Intelligence', icon: <TrendingUp size={14} /> },
            { key: 'approvals', label: `Approvals${totalAlerts > 0 ? ` (${totalAlerts})` : ''}`, icon: <UserCheck size={14} /> },
            { key: 'branches', label: 'Branches', icon: <MapPin size={14} /> },
            { key: 'activity', label: 'Activity', icon: <Activity size={14} /> },
            { key: 'tickets', label: 'Tickets', icon: <MessageSquare size={14} /> },
            { key: 'settings', label: 'Tools', icon: <Settings size={14} /> },
          ].map(({ key, label, icon }: any) => (
            <button key={key} style={tabStyle(key)} onClick={() => setTab(key)}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>{icon}{label}</span>
            </button>
          ))}
        </div>

        {/* ── OVERVIEW TAB ─────────────────────────────────────── */}
        {tab === 'overview' && (
          <>
            {/* Stat Cards */}
            <div className="stats-grid-master grid-auto-sm" style={{ marginBottom: '2.5rem' }}>
              {[
                { label: 'Elite Partners', value: stats.companies, sub: `${stats.pendingCompanies ?? 0} pending`, icon: <Building2 size={20} />, color: 'var(--primary)' },
                { label: 'Verified Studios', value: stats.approvedCompanies, sub: `${stats.rejectedCompanies ?? 0} rejected`, icon: <CheckCircle2 size={20} />, color: '#22c55e' },
                { label: 'Live Destinations', value: stats.activeBranches, sub: `${stats.pendingBranches ?? 0} pending`, icon: <MapPin size={20} />, color: 'var(--secondary)' },
                { label: 'Total Experiences', value: stats.bookings, sub: `${stats.recentBookings ?? 0} today`, icon: <TrendingUp size={20} />, color: '#a855f7' },
              ].map(({ label, value, sub, icon, color }) => (
                <div key={label} className="card" style={{ position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: '-15px', right: '-15px', opacity: 0.06, transform: 'scale(3.5)', color }}>{icon}</div>
                  <div style={{ color, marginBottom: '0.6rem' }}>{icon}</div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 900, lineHeight: 1 }}>{value ?? '—'}</div>
                  <div style={{ fontWeight: 700, fontSize: '0.78rem', marginTop: '0.25rem' }}>{label}</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '0.15rem' }}>{sub}</div>
                </div>
              ))}
            </div>

            {/* Leaderboard */}
            <div className="card" style={{ marginBottom: '2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <Trophy size={20} style={{ color: '#eab308' }} />
                <h2 style={{ fontWeight: 800 }}>Top Performers</h2>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>by total bookings</span>
              </div>
              {leaderboard.length === 0 ? (
                <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>No data yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {leaderboard.slice(0, 5).map((c, i) => (
                    <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem 1rem', borderRadius: '10px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '0.75rem', background: i === 0 ? '#eab30830' : i === 1 ? '#9ca3af20' : i === 2 ? '#cd7f3220' : 'rgba(255,255,255,0.05)', color: i === 0 ? '#eab308' : i === 1 ? '#9ca3af' : i === 2 ? '#cd7f32' : 'var(--text-dim)' }}>#{i + 1}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{c.name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{c.branchCount} branch{c.branchCount !== 1 ? 'es' : ''}</div>
                      </div>
                      <div style={{ fontWeight: 900, fontSize: '1.1rem', color: 'var(--primary)' }}>{c.totalBookings}</div>
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>bookings</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Company Table */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '1.25rem 1.75rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <h2 style={{ fontWeight: 800 }}>Company Registry</h2>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Click any company for a full drilldown</p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  <button className="btn btn-outline btn-sm" style={{ gap: '0.4rem', fontSize: '0.78rem' }} onClick={() => exportCSV('companies')}>
                    <Download size={13} /> Export CSV
                  </button>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                    <input placeholder="Search..." style={{ paddingLeft: '2.25rem', width: '200px', fontSize: '0.82rem' }} value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                  </div>
                </div>
              </div>
              <div className="desktop-table" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.02)', fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 900, textTransform: 'uppercase', textAlign: 'left' }}>
                      <th style={{ padding: '0.9rem 1.5rem' }}>Company</th>
                      <th style={{ padding: '0.9rem 1.5rem' }}>Owner</th>
                      <th style={{ padding: '0.9rem 1.5rem' }}>Contact</th>
                      <th style={{ padding: '0.9rem 1.5rem' }}>Status</th>
                      <th style={{ padding: '0.9rem 1.5rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companies
                      .filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()) || (c.owner_name || '').toLowerCase().includes(searchTerm.toLowerCase()))
                      .map(c => (
                        <tr key={c.id} style={{ borderBottom: '1px solid var(--glass-border)', cursor: 'pointer' }} onClick={() => openDetail(c)}>
                          <td style={{ padding: '1rem 1.5rem' }}>
                            <div style={{ fontWeight: 800 }}>{c.name.toUpperCase()}</div>
                            <div style={{ fontSize: '0.62rem', color: 'var(--text-dim)', marginTop: '0.1rem' }}>{c.id.slice(0, 12)}...</div>
                          </td>
                          <td style={{ padding: '1rem 1.5rem', fontSize: '0.85rem' }}>{c.owner_name || '—'}</td>
                          <td style={{ padding: '1rem 1.5rem', fontSize: '0.78rem' }}>
                            {c.owner_phone && <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}><Phone size={10} />{c.owner_phone}</div>}
                            {c.owner_email && <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}><Mail size={10} />{c.owner_email}</div>}
                          </td>
                          <td style={{ padding: '1rem 1.5rem' }}><Badge status={c.status} /></td>
                          <td style={{ padding: '1rem 1.5rem', textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                              <button className="btn btn-outline btn-icon btn-sm" title="View Details" onClick={() => openDetail(c)}><Eye size={12} /></button>
                              {c.owner_phone && <button className="btn btn-outline btn-icon btn-sm" title="WhatsApp" onClick={() => window.open(`https://wa.me/${c.owner_phone.replace(/[^0-9]/g, '')}`, '_blank')}><MessageSquare size={12} /></button>}
                              <button className="btn btn-outline btn-icon btn-sm text-danger" title="Delete" onClick={() => handleDeleteCompany(c.id)}><Trash2 size={12} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              
              {/* Mobile Card View for Companies */}
              <div className="mobile-cards" style={{ padding: '1.25rem' }}>
                {companies
                  .filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()) || (c.owner_name || '').toLowerCase().includes(searchTerm.toLowerCase()))
                  .map(c => (
                    <div key={c.id} className="card" style={{ padding: '1.25rem', border: '1px solid var(--glass-border)' }} onClick={() => openDetail(c)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <div>
                          <div style={{ fontWeight: 900 }}>{c.name.toUpperCase()}</div>
                          <Badge status={c.status} />
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }} onClick={e => e.stopPropagation()}>
                          <button className="btn btn-outline btn-icon btn-sm" onClick={() => openDetail(c)}><Eye size={12} /></button>
                          {c.owner_phone && <button className="btn btn-outline btn-icon btn-sm" onClick={() => window.open(`https://wa.me/${c.owner_phone.replace(/[^0-9]/g, '')}`, '_blank')}><MessageSquare size={12} /></button>}
                        </div>
                      </div>
                      <div style={{ fontSize: '0.85rem', display: 'grid', gridTemplateColumns: '30px 1fr', rowGap: '0.5rem' }}>
                        <User size={14} className="text-dim" /> <span>{c.owner_name || '—'}</span>
                        <Phone size={14} className="text-dim" /> <span>{c.owner_phone || '—'}</span>
                        <Mail size={14} className="text-dim" /> <span>{c.owner_email || '—'}</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </>
        )}

        {/* ── INTELLIGENCE TAB ──────────────────────────────────── */}
        {tab === 'intelligence' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div className="grid-auto" style={{ gap: '2rem' }}>
              {/* Heatmap Section */}
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                  <Activity size={20} style={{ color: '#ef4444' }} />
                  <h2 style={{ fontWeight: 800 }}>Booking Heatmap</h2>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Platform-wide peak hours</span>
                </div>
                
                {intelLoading ? (
                  <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RefreshCw size={24} className="animate-spin" /></div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', paddingLeft: '40px', gap: '2px', marginBottom: '4px' }}>
                      {[...Array(24)].map((_, h) => <span key={h} style={{ flex: 1, fontSize: '0.6rem', textAlign: 'center', opacity: h % 4 === 0 ? 0.6 : 0.2 }}>{h}h</span>)}
                    </div>
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName, dayIdx) => (
                      <div key={dayName} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '34px', fontSize: '0.65rem', fontWeight: 700, opacity: 0.6 }}>{dayName}</span>
                        <div style={{ flex: 1, display: 'flex', gap: '2px' }}>
                          {[...Array(24)].map((_, hour) => {
                            const val = intelData?.heatmap?.[dayIdx]?.[hour] || 0;
                            const opacity = Math.min(val * 0.2, 1);
                            return (
                              <div key={hour} title={`${dayName} ${hour}:00 - ${val} bookings`} style={{ flex: 1, height: '18px', borderRadius: '2px', background: val > 0 ? `rgba(239, 68, 68, ${0.1 + opacity})` : 'rgba(255,255,255,0.03)', border: val > 0 ? '1px solid rgba(239, 68, 68, 0.2)' : 'none' }} />
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Company Performance Hub */}
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                  <Trophy size={20} style={{ color: '#eab308' }} />
                  <h2 style={{ fontWeight: 800 }}>Revenue Intelligence</h2>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Projected earnings per shop</span>
                </div>
                {intelLoading ? <RefreshCw size={24} className="animate-spin" /> : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {intelData?.companyUsage?.slice(0, 10).map((c: any) => (
                      <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.6rem 1rem', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)', borderRadius: '8px' }}>
                        <div style={{ flex: 1, fontWeight: 700, fontSize: '0.85rem' }}>{c.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{c.bookings} bookings</div>
                        <div style={{ fontWeight: 900, color: '#22c55e', width: '80px', textAlign: 'right' }}>₹{c.revenue}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── APPROVALS TAB ────────────────────────────────────── */}
        {tab === 'approvals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {/* Company Approvals */}
            <div>
              <h2 style={{ fontWeight: 800, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Building2 size={18} style={{ color: '#eab308' }} /> Company Enrollment Requests
                <span style={{ fontSize: '0.72rem', background: '#eab30822', color: '#eab308', border: '1px solid #eab30844', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>{pendingCompanies.length}</span>
              </h2>
              {pendingCompanies.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-dim)' }}>
                  <CheckCircle2 size={28} style={{ margin: '0 auto 0.75rem', color: '#22c55e' }} /><div>All clear — no pending companies.</div>
                </div>
              ) : (
                <div className="grid-auto">
                  {pendingCompanies.map(c => (
                    <div key={c.id} className="card" style={{ border: '1px solid rgba(234,179,8,0.2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <div>
                          <div style={{ fontWeight: 900 }}>{c.name.toUpperCase()}</div>
                          <div style={{ fontSize: '0.68rem', color: '#eab308', fontWeight: 800 }}>PENDING VERIFICATION</div>
                        </div>
                        <Clock size={18} style={{ color: '#eab308', opacity: 0.5 }} />
                      </div>
                      <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
                        <span style={{ display: 'flex', gap: '0.5rem' }}><User size={12} style={{ color: '#eab308', flexShrink: 0, marginTop: 2 }} />{c.owner_name || 'N/A'}</span>
                        <span style={{ display: 'flex', gap: '0.5rem' }}><Phone size={12} style={{ color: '#eab308', flexShrink: 0, marginTop: 2 }} />{c.owner_phone || 'N/A'}</span>
                        <span style={{ display: 'flex', gap: '0.5rem' }}><Mail size={12} style={{ color: '#eab308', flexShrink: 0, marginTop: 2 }} />{c.owner_email || 'N/A'}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.6rem' }}>
                        <button className="btn btn-primary btn-full" style={{ fontSize: '0.82rem' }} onClick={() => handleApproveCompany(c.id)}><UserCheck size={14} /> Approve</button>
                        <button className="btn btn-outline btn-full" style={{ fontSize: '0.82rem', color: '#ef4444', borderColor: '#ef444444' }} onClick={() => openRejectModal(c.id, c.name, 'company', c.owner_phone)}><UserX size={14} /> Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Branch Approvals */}
            <div>
              <h2 style={{ fontWeight: 800, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <MapPin size={18} style={{ color: 'var(--secondary)' }} /> Branch Activation Requests
                <span style={{ fontSize: '0.72rem', background: 'rgba(59,130,246,0.1)', color: 'var(--secondary)', border: '1px solid rgba(59,130,246,0.2)', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>{pendingBranches.length}</span>
              </h2>
              {pendingBranches.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-dim)' }}>
                  <CheckCircle2 size={28} style={{ margin: '0 auto 0.75rem', color: '#22c55e' }} /><div>No pending branch activations.</div>
                </div>
              ) : (
                <div className="grid-auto">
                  {pendingBranches.map(b => (
                    <div key={b.id} className="card" style={{ border: '1px solid rgba(59,130,246,0.2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <div>
                          <div style={{ fontWeight: 900 }}>{b.name.toUpperCase()}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--secondary)', fontWeight: 800 }}>{b.company?.name} · /book/{b.slug}</div>
                        </div>
                        <MapPin size={18} style={{ opacity: 0.3 }} />
                      </div>
                      <div style={{ fontSize: '0.82rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {b.address && <span style={{ display: 'flex', gap: '0.5rem' }}><MapPin size={12} style={{ flexShrink: 0, marginTop: 2, color: 'var(--secondary)' }} />{b.address}</span>}
                        {b.manager_name && <span style={{ display: 'flex', gap: '0.5rem' }}><User size={12} style={{ flexShrink: 0, marginTop: 2, color: 'var(--secondary)' }} />{b.manager_name} · {b.manager_phone}</span>}
                      </div>
                      <div style={{ display: 'flex', gap: '0.6rem' }}>
                        <button className="btn btn-primary btn-full" style={{ fontSize: '0.82rem', background: 'var(--secondary)' }} onClick={() => handleApproveBranch(b.id)}><CheckCircle2 size={14} /> Activate</button>
                        <button className="btn btn-outline btn-full" style={{ fontSize: '0.82rem', color: '#ef4444', borderColor: '#ef444444' }} onClick={() => openRejectModal(b.id, b.name, 'branch', b.manager_phone)}><XCircle size={14} /> Decline</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── BRANCHES TAB ─────────────────────────────────────── */}
        {tab === 'branches' && (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1.25rem 1.75rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div>
                <h2 style={{ fontWeight: 800 }}>Branch Registry</h2>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>{allBranches.length} total locations</p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button className="btn btn-outline btn-sm" style={{ gap: '0.4rem', fontSize: '0.78rem' }} onClick={() => exportCSV('branches')}><Download size={13} /> Export CSV</button>
                <div style={{ position: 'relative' }}>
                  <Search size={13} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                  <input placeholder="Search..." style={{ paddingLeft: '2.25rem', width: '200px', fontSize: '0.82rem' }} value={branchSearch} onChange={e => setBranchSearch(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="desktop-table" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', fontSize: '0.68rem', color: 'var(--text-dim)', fontWeight: 900, textTransform: 'uppercase', textAlign: 'left' }}>
                    <th style={{ padding: '0.9rem 1.5rem' }}>Branch</th>
                    <th style={{ padding: '0.9rem 1.5rem' }}>Company</th>
                    <th style={{ padding: '0.9rem 1.5rem' }}>Manager</th>
                    <th style={{ padding: '0.9rem 1.5rem' }}>Status</th>
                    <th style={{ padding: '0.9rem 1.5rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allBranches
                    .filter(b => b.name.toLowerCase().includes(branchSearch.toLowerCase()) || (b.company?.name || '').toLowerCase().includes(branchSearch.toLowerCase()))
                    .map(b => (
                      <tr key={b.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          <div style={{ fontWeight: 800 }}>{b.name}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>/book/{b.slug}</div>
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{b.company?.name || 'N/A'}</td>
                        <td style={{ padding: '1rem 1.5rem', fontSize: '0.8rem' }}>
                          <div>{b.manager_name || '—'}</div>
                          {b.manager_phone && <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{b.manager_phone}</div>}
                        </td>
                        <td style={{ padding: '1rem 1.5rem' }}><Badge status={b.status} /></td>
                        <td style={{ padding: '1rem 1.5rem', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <button className="btn btn-outline btn-icon btn-sm" title="Visit" onClick={() => window.open(`/book/${b.slug}`, '_blank')}><ExternalLink size={12} /></button>
                            {b.manager_phone && <button className="btn btn-outline btn-icon btn-sm" title="WhatsApp" onClick={() => window.open(`https://wa.me/${b.manager_phone.replace(/[^0-9]/g, '')}`, '_blank')}><MessageSquare size={12} /></button>}
                            {(b.status === 'approved' || b.status === 'suspended') && (
                              <button className="btn btn-outline btn-icon btn-sm" title={b.status === 'approved' ? 'Suspend' : 'Activate'}
                                style={{ color: b.status === 'approved' ? '#f97316' : '#22c55e' }}
                                onClick={() => handleToggleBranch(b.id, b.status)}>
                                {b.status === 'approved' ? <PauseCircle size={12} /> : <PlayCircle size={12} />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View for Branches */}
            <div className="mobile-cards" style={{ padding: '1.25rem' }}>
              {allBranches
                .filter(b => b.name.toLowerCase().includes(branchSearch.toLowerCase()) || (b.company?.name || '').toLowerCase().includes(branchSearch.toLowerCase()))
                .map(b => (
                  <div key={b.id} className="card" style={{ padding: '1.25rem', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                      <div>
                        <div style={{ fontWeight: 900 }}>{b.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{b.company?.name}</div>
                        <Badge status={b.status} />
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button className="btn btn-outline btn-icon btn-sm" onClick={() => window.open(`/book/${b.slug}`, '_blank')}><ExternalLink size={12} /></button>
                        {(b.status === 'approved' || b.status === 'suspended') && (
                          <button className="btn btn-outline btn-icon btn-sm" 
                            style={{ color: b.status === 'approved' ? '#f97316' : '#22c55e' }}
                            onClick={() => handleToggleBranch(b.id, b.status)}>
                            {b.status === 'approved' ? <PauseCircle size={12} /> : <PlayCircle size={12} />}
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.85rem', display: 'grid', gridTemplateColumns: '30px 1fr', rowGap: '0.5rem' }}>
                      <Globe2 size={14} className="text-dim" /> <span>/book/{b.slug}</span>
                      <User size={14} className="text-dim" /> <span>{b.manager_name || '—'}</span>
                      <Phone size={14} className="text-dim" /> <span>{b.manager_phone || '—'}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ── ACTIVITY TAB ─────────────────────────────────────── */}
        {tab === 'activity' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontWeight: 800 }}>Live Activity Feed</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Last 20 platform-wide booking events</p>
              </div>
              <button className="btn btn-outline btn-icon" onClick={fetchMasterData}><RefreshCw size={15} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {recentActivity.length === 0 && (
                <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-dim)' }}><Activity size={28} style={{ margin: '0 auto 1rem', opacity: 0.3 }} /><div>No recent activity.</div></div>
              )}
              {recentActivity.map(b => (
                <div key={b.id} className="card" style={{ padding: '0.9rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center' }}>
                    <div style={{ background: b.type === 'appointment' ? 'rgba(168,85,247,0.1)' : 'rgba(34,197,94,0.1)', color: b.type === 'appointment' ? '#a855f7' : '#22c55e', borderRadius: '6px', padding: '0.4rem 0.6rem', fontWeight: 900, fontSize: '0.65rem', textTransform: 'uppercase' }}>
                      {b.type === 'appointment' ? 'APPT' : 'WALK'}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{b.customer_name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Token #{b.token_number} · {b.branch?.name}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{new Date(b.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, marginTop: '0.15rem', color: b.status === 'completed' ? '#22c55e' : b.status === 'waiting' ? '#eab308' : 'var(--text-dim)' }}>{b.status.toUpperCase()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TICKETS TAB ────────────────────────────────────────── */}
        {tab === 'tickets' && (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1.25rem 1.75rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontWeight: 800 }}>Support Inquiries</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Manage requests from Elite Partners</p>
              </div>
              <input 
                placeholder="Search tickets..." 
                style={{ width: '240px', fontSize: '0.82rem' }} 
                value={ticketSearch} 
                onChange={e => setTicketSearch(e.target.value)} 
              />
            </div>
            {tickets.length === 0 ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-dim)' }}>No tickets found.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {tickets.filter(t => t.subject.toLowerCase().includes(ticketSearch.toLowerCase()) || t.company?.name.toLowerCase().includes(ticketSearch.toLowerCase())).map(t => (
                  <div key={t.id} style={{ padding: '1.2rem 1.75rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: t.status === 'open' ? 'rgba(239,68,68,0.02)' : 'transparent' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                         <span style={{ fontWeight: 800, fontSize: '1rem' }}>{t.subject}</span>
                         <Badge status={t.status === 'open' ? 'pending' : 'approved'} />
                      </div>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '0.75rem', maxWidth: '800px' }}>{t.message}</p>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', display: 'flex', gap: '1rem' }}>
                        <span>Partner: <strong>{t.company?.name}</strong></span>
                        <span>Owner: {t.company?.owner_name}</span>
                        <span>Date: {new Date(t.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                       {t.status === 'open' ? (
                         <button className="btn btn-primary btn-sm" onClick={() => handleUpdateTicket(t.id, 'closed')}><UserCheck size={14} /> Mark Resolved</button>
                       ) : (
                         <button className="btn btn-outline btn-sm" onClick={() => handleUpdateTicket(t.id, 'open')}><RefreshCw size={14} /> Reopen</button>
                       )}
                       {t.company?.owner_phone && (
                         <button className="btn btn-outline btn-sm btn-icon" onClick={() => window.open(`https://wa.me/${t.company.owner_phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hi ${t.company.owner_name}, regarding your ticket: "${t.subject}"...`)}`, '_blank')}><MessageSquare size={14} /></button>
                       )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TOOLS / SETTINGS TAB ─────────────────────────────── */}
        {tab === 'settings' && (
          <div className="grid-auto">
            {/* WhatsApp Broadcast */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: '#22c55e22', padding: '0.6rem', borderRadius: '10px' }}><Send size={18} style={{ color: '#22c55e' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>WhatsApp Broadcast</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Send message to all approved owners</div>
                </div>
              </div>
              <BroadcastTool companies={companies} />
            </div>

            {/* Export Tools */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: 'rgba(99,102,241,0.1)', padding: '0.6rem', borderRadius: '10px' }}><Download size={18} style={{ color: '#6366f1' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Data Export</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Download platform data as CSV</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <button className="btn btn-outline btn-full" style={{ justifyContent: 'flex-start', gap: '0.75rem' }} onClick={() => exportCSV('companies')}>
                  <Building2 size={15} /> Export Companies ({companies.length})
                </button>
                <button className="btn btn-outline btn-full" style={{ justifyContent: 'flex-start', gap: '0.75rem' }} onClick={() => exportCSV('branches')}>
                  <MapPin size={15} /> Export Branches ({allBranches.length})
                </button>
              </div>
            </div>

            {/* Platform Stats Summary */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: 'rgba(239,68,68,0.1)', padding: '0.6rem', borderRadius: '10px' }}><BarChart3 size={18} style={{ color: '#ef4444' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Platform Health</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Current ecosystem state</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {[
                  { label: 'Total Companies', val: stats.companies },
                  { label: 'Approved Companies', val: stats.approvedCompanies },
                  { label: 'Rejected Companies', val: stats.rejectedCompanies },
                  { label: 'Active Branches', val: stats.activeBranches },
                  { label: 'Pending Branches', val: stats.pendingBranches },
                  { label: 'Total Bookings', val: stats.bookings },
                  { label: 'Today\'s Bookings', val: stats.recentBookings },
                ].map(({ label, val }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid var(--glass-border)', fontSize: '0.82rem' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{label}</span>
                    <span style={{ fontWeight: 800 }}>{val ?? 0}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Account Recovery Tool */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: 'rgba(239,68,68,0.1)', padding: '0.6rem', borderRadius: '10px' }}><Lock size={18} style={{ color: '#ef4444' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Account Recovery</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Manual password reset by email</div>
                </div>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '1rem' }}>Enter any user email to trigger a manual password override.</p>
              <form onSubmit={(e) => {
                e.preventDefault();
                const email = (e.target as any).email.value;
                if (email) {
                  setResetTarget({ email, name: email });
                  setNewPassword('');
                  (e.target as any).reset();
                }
              }}>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input name="email" type="email" placeholder="user@example.com" required style={{ flex: 1, fontSize: '0.82rem' }} />
                  <button type="submit" className="btn btn-outline btn-sm"><RefreshCw size={14} /></button>
                </div>
              </form>
            </div>

            {/* Global Announcement Center */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: 'rgba(239,68,68,0.1)', padding: '0.6rem', borderRadius: '10px' }}><MessageSquare size={18} style={{ color: '#ef4444' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Global Announcement</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Push a top banner to all Elite Studio Dashboards</div>
                </div>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <textarea
                  placeholder="System update scheduled for 10 PM. Please save your work..."
                  style={{ width: '100%', minHeight: '80px', fontSize: '0.85rem', marginBottom: '0.75rem' }}
                  value={sysConfig?.global_banner || ''}
                  onChange={e => setSysConfig({...sysConfig, global_banner: e.target.value})}
                />
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                  {['info', 'warning', 'alert'].map(t => (
                    <button key={t} className="btn btn-sm btn-outline" style={{ flex: 1, textTransform: 'capitalize', background: sysConfig?.banner_type === t ? 'rgba(239,68,68,0.1)' : 'transparent', color: sysConfig?.banner_type === t ? '#ef4444' : 'var(--text-dim)' }} onClick={() => setSysConfig({...sysConfig, banner_type: t})}>
                      {t}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button 
                    className="btn btn-primary" 
                    style={{ flex: 2 }} 
                    disabled={!sysConfig}
                    onClick={() => sysConfig && handleUpdateConfig({ global_banner: sysConfig.global_banner, banner_type: sysConfig.banner_type })}
                  >
                    Update Banner
                  </button>
                  <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => handleUpdateConfig({ global_banner: null })}>Clear</button>
                </div>
              </div>
            </div>

            {/* Platform Control - Maintenance */}
            <div className="card" style={{ border: sysConfig?.maintenance_mode ? '1px solid #ef4444' : '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: sysConfig?.maintenance_mode ? '#ef444422' : 'rgba(255,255,255,0.05)', padding: '0.6rem', borderRadius: '10px' }}><AlertTriangle size={18} style={{ color: sysConfig?.maintenance_mode ? '#ef4444' : 'var(--text-dim)' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Platform Maintenance</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Block all public and owner access</div>
                </div>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '1.5rem' }}>
                <strong>CRITICAL:</strong> Enabling maintenance mode will block all bookings and platform access immediately.
              </p>
              <button 
                className={`btn btn-full ${sysConfig?.maintenance_mode ? 'btn-primary' : 'btn-outline'}`}
                style={{ gap: '0.75rem', fontWeight: 900 }}
                onClick={() => {
                  if (confirm(`Are you sure you want to ${sysConfig?.maintenance_mode ? 'DISABLE' : 'ENABLE'} platform-wide maintenance mode?`)) {
                    handleUpdateConfig({ maintenance_mode: !sysConfig.maintenance_mode });
                  }
                }}
              >
                {sysConfig?.maintenance_mode ? <PlayCircle size={16} /> : <PauseCircle size={16} />}
                {sysConfig?.maintenance_mode ? 'DISABLE MAINTENANCE' : 'ENABLE MAINTENANCE'}
              </button>
            </div>

            {/* Quick Links */}
            <div className="card">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ background: 'rgba(234,179,8,0.1)', padding: '0.6rem', borderRadius: '10px' }}><Globe2 size={18} style={{ color: '#eab308' }} /></div>
                <div>
                  <div style={{ fontWeight: 800 }}>Quick Links</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Navigate to platform pages</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {[
                  { label: 'Store Selection', path: '/book' },
                  { label: 'Enroll New Company', path: '/enroll' },
                  { label: 'Partner Login', path: '/login' },
                  { label: 'Master Login', path: '/qelto/master/login' },
                ].map(({ label, path }) => (
                  <button key={path} className="btn btn-outline btn-full" style={{ justifyContent: 'space-between', fontSize: '0.82rem' }} onClick={() => window.open(path, '_blank')}>
                    {label} <ExternalLink size={12} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── Company Detail Modal ──────────────────────────────── */}
      {selectedCompany && (
        <Modal title={selectedCompany.name.toUpperCase()} onClose={() => setSelectedCompany(null)}>
          {detailLoading ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}><RefreshCw className="animate-spin" size={28} style={{ color: '#ef4444', margin: '0 auto' }} /></div>
          ) : companyDetail ? (
            <>
              <div className="grid-2-col" style={{ marginBottom: '1.5rem' }}>
                {[
                  { label: 'Status', value: <Badge status={companyDetail.status} /> },
                  { label: 'Owner', value: companyDetail.owner_name },
                  { label: 'Phone', value: companyDetail.owner_phone },
                  { label: 'Email', value: companyDetail.owner_email },
                  { label: 'Branches', value: companyDetail.branches?.length ?? 0 },
                  { label: 'Account', value: companyDetail.profiles?.[0]?.email },
                ].map(({ label, value }) => (
                  <div key={label} style={{ padding: '0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '0.25rem' }}>{label}</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{value || '—'}</div>
                  </div>
                ))}
              </div>

              {companyDetail.branches?.length > 0 && (
                <div style={{ marginBottom: '1.5rem' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.75rem', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Elite Destinations</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {companyDetail.branches.map((b: any) => (
                      <div key={b.id} style={{ padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{b.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>/book/{b.slug} · {b._count?.bookings ?? 0} bookings</div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <Badge status={b.status} />
                          <button className="btn btn-outline btn-icon btn-sm" onClick={() => window.open(`/book/${b.slug}`, '_blank')}><ExternalLink size={11} /></button>
                          <button className="btn btn-outline btn-icon btn-sm text-danger" title="Delete Branch" onClick={(e) => { e.stopPropagation(); handleDeleteBranch(b.id); }}><Trash2 size={11} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                {selectedCompany.status === 'pending' && (
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => handleApproveCompany(selectedCompany.id)}><UserCheck size={14} /> Approve</button>
                )}
                {selectedCompany.status === 'pending' && (
                  <button className="btn btn-outline" style={{ flex: 1, color: '#ef4444', borderColor: '#ef444444' }} onClick={() => { setSelectedCompany(null); openRejectModal(selectedCompany.id, selectedCompany.name, 'company', selectedCompany.owner_phone); }}><UserX size={14} /> Reject</button>
                )}
                {selectedCompany.owner_phone && (
                  <button className="btn btn-outline" onClick={() => window.open(`https://wa.me/${selectedCompany.owner_phone.replace(/[^0-9]/g, '')}`, '_blank')}><MessageSquare size={14} /> WhatsApp</button>
                )}
                <button className="btn btn-outline" onClick={() => {
                  setResetTarget({ email: selectedCompany.owner_email || companyDetail?.profiles?.[0]?.email || '', name: selectedCompany.name });
                  setNewPassword('');
                }}><Lock size={14} /> Reset Password</button>
                <button className="btn btn-outline text-danger" style={{ color: '#ef4444' }} onClick={() => handleDeleteCompany(selectedCompany.id)}><Trash2 size={14} /> Delete Company</button>
              </div>
            </>
          ) : <p style={{ color: 'var(--text-dim)' }}>Failed to load company details.</p>}
        </Modal>
      )}

      {/* ── Reject with Reason Modal ──────────────────────────── */}
      {rejectTarget && (
        <Modal title={`Reject: ${rejectTarget.name}`} onClose={() => setRejectTarget(null)}>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-dim)', marginBottom: '1rem' }}>
            Optionally provide a reason. If the {rejectTarget.type} has a phone number, a WhatsApp rejection link will be generated.
          </p>
          <textarea
            placeholder="Rejection reason (optional, will be included in WhatsApp message)..."
            style={{ width: '100%', minHeight: '100px', resize: 'vertical', marginBottom: '1rem', fontSize: '0.85rem' }}
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
          />
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setRejectTarget(null)}>Cancel</button>
            <button className="btn btn-outline" style={{ flex: 2, color: '#ef4444', borderColor: '#ef444430' }} onClick={submitReject}>
              <XCircle size={14} /> Confirm Rejection {rejectTarget.phone && '+ Notify via WhatsApp'}
            </button>
          </div>
        </Modal>
      )}

      {/* ── Password Reset Modal ─────────────────────────────── */}
      {resetTarget && (
        <Modal title={`Reset Password: ${resetTarget.name}`} onClose={() => setResetTarget(null)}>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)', marginBottom: '1rem' }}>
              Assign a new login password for <strong>{resetTarget.email}</strong>. The user will be required to use this password for their next login.
            </div>
            <label style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)' }}>New Password</label>
            <input 
              type="password" 
              placeholder="Minimum 6 characters..." 
              style={{ width: '100%', marginTop: '0.5rem' }}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              autoFocus
            />
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setResetTarget(null)}>Cancel</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleResetPassword} disabled={resetLoading}>
              {resetLoading ? <RefreshCw className="animate-spin" size={14} /> : <Lock size={14} />} 
              Confirm Reset
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Broadcast Tool Sub-Component ──────────────────────────────
function BroadcastTool({ companies }: { companies: any[] }) {
  const [msg, setMsg] = useState('');
  const [genLinks, setGenLinks] = useState<any[]>([]);
  const templates = [
    'Hello! This is a reminder from Qelto Lyne. Please ensure your business information is up to date.',
    'Important update from Qelto Lyne platform. Please login to your dashboard for details.',
    'Greetings from Qelto Lyne! We have exciting platform updates. Stay tuned for more information.',
  ];
  const approvedWithPhone = companies.filter(c => c.status === 'approved' && c.owner_phone).length;

  const generateLinks = async () => {
    if (!msg.trim()) return;
    const token = localStorage.getItem('qelto_master_token');
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg })
      });
      const data = await res.json();
      setGenLinks(data.data || []);
    } catch (e) { alert('Failed to generate links'); }
  };

  return (
    <div>
      <div style={{ marginBottom: '0.75rem' }}>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '0.35rem' }}>Quick Templates</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {templates.map((t, i) => (
            <button key={i} className="btn btn-outline btn-sm" style={{ textAlign: 'left', fontSize: '0.72rem', whiteSpace: 'normal', height: 'auto', padding: '0.4rem 0.6rem' }} onClick={() => setMsg(t)}>
              {t.slice(0, 50)}...
            </button>
          ))}
        </div>
      </div>
      <textarea
        placeholder="Type your broadcast message... (Use {owner} for personalization)"
        style={{ width: '100%', minHeight: '90px', resize: 'vertical', marginBottom: '0.75rem', fontSize: '0.82rem' }}
        value={msg}
        onChange={e => setMsg(e.target.value)}
      />
      <button className="btn btn-primary btn-full" style={{ gap: '0.5rem', background: '#22c55e' }}
        onClick={generateLinks}
        disabled={approvedWithPhone === 0}>
        <Send size={14} /> Generate Broadcast Links ({approvedWithPhone} targets)
      </button>

      {genLinks.length > 0 && (
        <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '200px', overflowY: 'auto', padding: '0.75rem', background: 'rgba(0,0,0,0.2)', borderRadius: '10px', border: '1px solid var(--glass-border)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-dim)', marginBottom: '0.25rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>SEQUENTIAL DISPATCH</span>
            <span>{genLinks.length} Targets</span>
          </div>
          {genLinks.map((l, i) => (
            <button key={i} className="btn btn-outline btn-sm" style={{ justifyContent: 'space-between', fontSize: '0.75rem', padding: '0.6rem 0.8rem' }} onClick={() => window.open(l.url, '_blank')}>
              Send to {l.name} <MessageSquare size={12} />
            </button>
          ))}
          <button className="btn btn-sm" style={{ fontSize: '0.7rem', marginTop: '0.5rem', opacity: 0.5 }} onClick={() => setGenLinks([])}>Clear Generated Links</button>
        </div>
      )}
    </div>
  );
}
