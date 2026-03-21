import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, authStore, utils } from '../lib/api';
import { 
  Building2, 
  LogOut, 
  Plus, 
  UserPlus, 
  Loader2, 
  AlertTriangle, 
  ShieldCheck, 
  PauseCircle,
  MessageCircleQuestion,
  Send,
  X
} from 'lucide-react';
import ISTClock from '../components/ISTClock';
import QueueStats from '../components/QueueStats';
import BookingCard from '../components/BookingCard';
import ManualBookingModal from '../components/ManualBookingModal';
import { useQueue } from '../hooks/useQueue';
import type { Booking } from '../hooks/useQueue';

// ─── Dashboard Component ────────────────────────────────────────────────────────

// ─── Main Experience Center Dashboard ───────────────────────────────────────────

export default function Dashboard() {
  const navigate = useNavigate();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [newBranch, setNewBranch] = useState({ 
    name: '', 
    slug: '', 
    address: '',
    manager_name: '',
    manager_phone: '',
    manager_email: ''
  });
  const [newBooking, setNewBooking] = useState({ name: '', phone: '', type: 'walk_in' as 'walk_in' | 'appointment', scheduled_at: '' });
  const [isSubmittingBranch, setIsSubmittingBranch] = useState(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [appointmentDay, setAppointmentDay] = useState<'today' | 'tomorrow'>('today');
  
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [ticketData, setTicketData] = useState({ subject: '', message: '' });
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);


  // Governance State
  const [sysConfig, setSysConfig] = useState<any>(null);

  const { bookings, stats, refresh, todayStr, tomorrowStr } = useQueue(selectedBranch?.id, selectedBranch?.active_staff || 1);

  // ── Data Fetching ────────────────────────────────────────────────────────────
  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const { data } = await api.get('/owner/bootstrap');
      
      if (!data) {
        console.error('[Dashboard] Bootstrap failed: No data returned');
        return;
      }

      setCompany(data.company);
      setBranches(data.branches || []);
      
      if (data.branches && data.branches.length > 0) {
        setSelectedBranch((prev: any) => {
          if (prev) {
            const found = data.branches.find((b: any) => b.id === prev.id);
            if (found) return found; 
          }
          return data.branches[0];
        });
      } else {
        setSelectedBranch(null);
      }
    } catch (err) {
      console.error('Dashboard Bootstrap Error:', err);
    } finally {
      setLoading(false);
    }
  }

  // ── Fetch System Config ────────────────────────────────────────────────────────
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await fetch('/api/system-config');
        const data = await res.json();
        setSysConfig(data.data);
      } catch (e) {}
    };
    fetchConfig();
    const interval = setInterval(fetchConfig, 60000); // Polling every minute
    return () => clearInterval(interval);
  }, []);

  // ── Memoised derived data ────────────────────────────────────────────────────
  const liveQueue = useMemo(() =>
    bookings.filter(b =>
      (b.type === 'walk_in' || b.status === 'in_service') &&
      b.status !== 'completed' && b.status !== 'cancelled'
    ), [bookings]);

  const appointments = useMemo(() =>
    bookings.filter(b =>
      b.type === 'appointment' && (b.status === 'waiting' || b.status === 'delayed') &&
      utils.safeDate(b.scheduled_at) === todayStr
    ), [bookings, todayStr]);

  const tomorrowAppointments = useMemo(() =>
    bookings.filter(b =>
      b.type === 'appointment' && (b.status === 'waiting' || b.status === 'delayed') &&
      utils.safeDate(b.scheduled_at) === tomorrowStr
    ), [bookings, tomorrowStr]);

  const visibleAppointments = appointmentDay === 'today' ? appointments : tomorrowAppointments;

  const capacity = selectedBranch?.active_staff || 1;

  // ── Action Handlers (stable references via useCallback) ─────────────────────
  const handleStatusUpdate = useCallback(async (id: string, newStatus: string, booking?: Booking) => {
    if (newStatus === 'completed') {
      // Optional auto-WhatsApp on completion
      if (booking?.customer_phone) {
        const msg = encodeURIComponent(`Hi ${booking.customer_name},\n\nThank you for visiting ${selectedBranch?.name || 'our Experience Studio'} today! We hope to see you again soon.\n\nBest regards,\nThe Team`);
        const phoneParam = booking.customer_phone.startsWith('91') ? booking.customer_phone : `91${booking.customer_phone}`;
        window.open(`https://wa.me/${phoneParam}?text=${msg}`, '_blank');
      }

      await api.from('bookings').delete(id);
    } else {
      await api.from('bookings').update(id, { status: newStatus });
    }
  }, [selectedBranch?.name, selectedBranch?.id]);

  const handleDeleteBooking = useCallback(async (id: string) => {
    if (!confirm('Cancel and remove this booking?')) return;
    await api.from('bookings').delete(id);
  }, []);

  const handleUpdateCapacity = useCallback(async (delta: number) => {
    const cur = selectedBranch?.active_staff || 1;
    const next = Math.max(1, cur + delta);
    await api.from('branches').update(selectedBranch.id, { active_staff: next });
    const updated = { ...selectedBranch, active_staff: next };
    setSelectedBranch(updated);
    setBranches(prev => prev.map(b => b.id === selectedBranch.id ? updated : b));
  }, [selectedBranch]);

  const handleToggleOpenStatus = useCallback(async () => {
    const newStatus = !selectedBranch.is_open;
    await api.from('branches').update(selectedBranch.id, { is_open: newStatus });
    const updated = { ...selectedBranch, is_open: newStatus };
    setSelectedBranch(updated);
    setBranches(prev => prev.map(b => b.id === selectedBranch.id ? updated : b));
  }, [selectedBranch]);

  const handleNotifyWhatsApp = useCallback((booking: Booking) => {
    const branchName = selectedBranch?.name || 'the Experience Center';
    const msg = booking.type === 'walk_in'
      ? `Hi ${booking.customer_name}, you're next at ${branchName}! Token #${booking.token_number}. Please arrive soon.`
      : `Hi ${booking.customer_name}, reminder for your appointment at ${branchName}. See you soon!`;
    const phone = booking.customer_phone.startsWith('91') ? booking.customer_phone : `91${booking.customer_phone}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  }, [selectedBranch?.name, selectedBranch?.token_number]);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingBranch(true);
    try {
      if (!company?.id) throw new Error('Company context not found. Please refresh.');

      const res = await api.from('branches').insert([{ 
        ...newBranch, 
        company_id: company.id, 
        active_staff: 1
      }]);
      
      if (res.error) throw new Error(res.error);

      setIsBranchModalOpen(false);
      setNewBranch({ 
        name: '', 
        slug: '', 
        address: '', 
        manager_name: '', 
        manager_phone: '', 
        manager_email: '' 
      });
      
      // Inform the owner if their branch is active or pending approval
      const branchStatus = res.data?.[0]?.status || (res as any).status;
      if (branchStatus === 'approved') {
        alert('Branch created and immediately activated! Customers can now book at this location.');
      } else {
        alert('Branch submitted successfully! This location is pending Master Admin approval before it appears to customers.');
      }
      
      fetchData();
    } catch (err: any) {
      alert('Failed to save branch. Please check the form and try again.');
    } finally {
      setIsSubmittingBranch(false);
    }
  };

  const handleManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingBooking(true);
    try {
      if (newBooking.type === 'appointment' && !newBooking.scheduled_at) throw new Error('Please select appointment time');
      const res = await api.from('bookings').insert({
        branch_id: selectedBranch.id,
        customer_name: newBooking.name,
        customer_phone: newBooking.phone,
        type: newBooking.type,
        status: 'waiting',
        scheduled_at: newBooking.type === 'appointment' ? newBooking.scheduled_at : null,
      });
      const data = res?.data?.[0];
      if (data) handleNotifyWhatsApp(data as any);
      setIsBookingModalOpen(false);
      setNewBooking({ name: '', phone: '', type: 'walk_in', scheduled_at: '' });
      refresh();
    } catch (err: any) {
      alert('Failed to add booking. Please check the details and try again.');
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketData.subject || !ticketData.message) return;
    setIsSubmittingTicket(true);
    try {
      const { data: { session } } = await authStore.getSession();
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${session?.access_token || ''}`,
          'Content-Type': 'application/json' 
        },
        body: JSON.stringify(ticketData)
      });
      if (!res.ok) throw new Error('Failed to submit ticket');
      alert('Your support ticket has been submitted to the Qelto Design Studio. We will get back to you shortly.');
      setIsSupportModalOpen(false);
      setTicketData({ subject: '', message: '' });
    } catch (err) {
      alert('Failed to submit ticket. Please try again or contact us via email.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };


  const handleLogout = async () => {
    await authStore.signOut();
    navigate('/owner');
  };

  // ── Rendering ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="app-container" style={{ justifyContent: 'center' }}>
        <Loader2 className="animate-spin" size={48} />
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* ── Governance Banner ─────────────────────────────────── */}
      {sysConfig?.global_banner && (
        <div style={{
          background: sysConfig.banner_type === 'alert' ? 'rgba(239, 68, 68, 0.9)' : sysConfig.banner_type === 'warning' ? 'rgba(234, 179, 8, 0.9)' : 'rgba(99, 102, 241, 0.9)',
          color: '#fff', padding: '0.6rem 1rem', fontSize: '0.8rem', fontWeight: 800, textAlign: 'center', zIndex: 1100, backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', position: 'sticky', top: 0
        }}>
          {sysConfig.banner_type === 'alert' ? <ShieldCheck size={16} /> : <AlertTriangle size={16} />} 
          <span>{sysConfig.global_banner}</span>
        </div>
      )}

      {/* ── Maintenance Mode Gate ──────────────────────────── */}
      {sysConfig?.maintenance_mode && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-dark)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', padding: '2rem', borderRadius: '30px', marginBottom: '2rem', animation: 'pulse 2s infinite' }}>
            <PauseCircle size={64} style={{ color: '#ef4444' }} />
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>System Maintenance</h1>
          <p style={{ color: 'var(--text-dim)', maxWidth: '400px', lineHeight: 1.6 }}>
            Qelto Lyne is currently undergoing scheduled improvements. We'll be back online shortly. Thank you for your patience!
          </p>
        </div>
      )}

      {/* Header */}
      <header className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div className="logo" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 'fit-content' }} onClick={() => navigate('/')}>
          <Building2 size={26} className="text-primary" />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
            <span style={{ fontSize: '1.2rem', fontWeight: 900, color: '#fff' }}>{selectedBranch?.name || 'QELTO LYNE'}</span>
            <span className="desktop-only" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-dim)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {company?.name || 'ADMIN PORTAL'}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {branches.length > 0 && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select
                value={selectedBranch?.id}
                onChange={e => setSelectedBranch(branches.find(b => b.id === e.target.value))}
                className="btn btn-outline"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)', paddingRight: '2rem' }}
              >
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button className="btn btn-outline btn-icon" onClick={() => setIsBranchModalOpen(true)} title="Add New Location">
                <Plus size={18} />
              </button>
            </div>
          )}
          <button
            className="btn btn-sm"
            style={{
              background: selectedBranch?.is_open ? 'var(--accent-glow)' : 'rgba(239, 68, 68, 0.1)',
              color: selectedBranch?.is_open ? 'var(--accent)' : '#ef4444',
              border: `1px solid ${selectedBranch?.is_open ? 'var(--accent)' : '#ef4444'}`,
              fontWeight: 800, letterSpacing: '0.05em'
            }}
            onClick={handleToggleOpenStatus}
          >
            {selectedBranch?.is_open ? 'CENTER OPEN' : 'CENTER CLOSED'}
          </button>
          <button className="btn btn-primary btn-icon" onClick={() => setIsBranchModalOpen(true)} title="Add Branch">
            <Plus size={18} />
          </button>
          <button className="btn btn-outline btn-icon" onClick={handleLogout} title="Logout">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Sub-header: clock */}
      <div style={{
        background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border)',
        padding: '0.75rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem'
      }}>
        <div style={{ color: 'var(--text-muted)' }}>
          Session: <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{selectedBranch?.id?.substring(0, 8)}</span>
        </div>
        <ISTClock />
      </div>

      {/* Hidden ticker to force re-render every 30s for countdown */}
      <div style={{ display: 'none' }} aria-hidden>{stats.ticker}</div>

      <main className="main-content">
        {/* Branch Modal */}
        {isBranchModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, backdropFilter: 'blur(10px)' }}>
            <div className="card" style={{ width: '90%', maxWidth: '450px', padding: '2.5rem' }}>
              <h2 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>Configure New Branch</h2>
              <form onSubmit={handleAddBranch}>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Center Name</label>
                  <input required value={newBranch.name} onChange={e => setNewBranch({ ...newBranch, name: e.target.value })} placeholder="e.g. Modern Center Bandra" />
                </div>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Booking URL Slug</label>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'var(--border)', borderRadius: '0.5rem', padding: '0.25rem 0.75rem' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>/book/</span>
                    <input required value={newBranch.slug} onChange={e => setNewBranch({ ...newBranch, slug: utils.sanitizeSlug(e.target.value) })} placeholder="unique-slug" style={{ border: 'none', background: 'transparent' }} />
                  </div>
                </div>
                <div style={{ marginBottom: '1.5rem' }}>
                  <label>Full Address</label>
                  <input required value={newBranch.address} onChange={e => setNewBranch({ ...newBranch, address: e.target.value })} placeholder="e.g. Linking Road, Near Station" />
                </div>

                <div style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.02)', borderRadius: '1rem', border: '1px solid var(--glass-border)', marginBottom: '1.5rem' }}>
                  <label style={{ color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '1rem', display: 'block' }}>Branch Manager Contact</label>
                  <div style={{ display: 'grid', gap: '1rem' }}>
                    <div>
                      <label style={{ fontSize: '0.7rem', marginBottom: '4px' }}>Full Name</label>
                      <input required value={newBranch.manager_name} onChange={e => setNewBranch({ ...newBranch, manager_name: e.target.value })} placeholder="Manager's Name" />
                    </div>
                    <div className="grid-2-col">
                      <div>
                        <label style={{ fontSize: '0.7rem', marginBottom: '4px' }}>Phone Number</label>
                        <input required value={newBranch.manager_phone} onChange={e => setNewBranch({ ...newBranch, manager_phone: e.target.value })} placeholder="98765 43210" />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', marginBottom: '4px' }}>Business Email</label>
                        <input required value={newBranch.manager_email} onChange={e => setNewBranch({ ...newBranch, manager_email: e.target.value })} placeholder="manager@center.com" />
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                  <button type="button" className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setIsBranchModalOpen(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={isSubmittingBranch}>
                    {isSubmittingBranch ? <Loader2 className="animate-spin" size={18} /> : 'Save Branch'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {branches.length === 0 ? (
          /* Empty state */
          <div style={{ textAlign: 'center', padding: '5rem 2rem', background: 'var(--card-bg)', borderRadius: '1.5rem', border: '2px dashed var(--border)' }}>
            <Building2 size={64} style={{ color: 'var(--primary)', marginBottom: '1.5rem', marginInline: 'auto' }} />
            <h1 style={{ marginBottom: '1rem' }}>Welcome to Your Dashboard!</h1>
            <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto 2.5rem auto', fontSize: '1.1rem' }}>
              Add your first experience center to start managing your flow.
            </p>
            <button className="btn btn-primary btn-lg" onClick={() => setIsBranchModalOpen(true)}>
              <Plus size={20} /><span>Add Your First Center</span>
            </button>
          </div>
        ) : (
          <>
            {/* Header Row */}
            <div className="dashboard-hero" style={{ marginBottom: '3.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', animation: 'slideInUp 0.8s ease', flexWrap: 'wrap' }}>
              <div style={{ width: '70px', height: '70px', borderRadius: '1.5rem', background: 'var(--primary-glow)', border: '1px solid var(--primary)', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'var(--primary)', boxShadow: 'var(--shadow-glow)', flexShrink: 0 }}>
                <Building2 size={36} />
              </div>
              <div style={{ flex: '1 1 300px' }}>
                <h1 style={{ fontSize: 'clamp(1.5rem, 5vw, 2.5rem)', fontWeight: 950, marginBottom: '0.25rem', letterSpacing: '-0.05em', color: '#fff' }}>
                  Hello, {company?.name || 'Partner'}
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
                  Manage your store network and live floor activity.
                </p>
              </div>
              {selectedBranch?.status === 'pending' && (
                <div className="badge" style={{ background: 'rgba(234, 179, 8, 0.1)', color: 'var(--accent)', border: '1px solid var(--accent)', padding: '1rem 1.5rem', borderRadius: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="animate-pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)' }}></div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>PENDING MASTER APPROVAL</span>
                      <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>This branch is hidden until verified.</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {selectedBranch?.status === 'approved' ? (
              <>
                {/* Stats Row */}
                <QueueStats
                  waiting={stats.waitingCount}
                  estWait={stats.firstWait}
                  serving={stats.servingCount}
                />

                {/* Controls Row */}
                <div className="stats-grid" style={{ marginTop: '2rem' }}>
                  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: '0.65rem', marginBottom: '8px' }}>Active Chairs</label>
                      <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--primary)' }}>{capacity}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <button className="btn btn-outline btn-icon" style={{ padding: '0.4rem' }} onClick={() => handleUpdateCapacity(1)}>▲</button>
                      <button className="btn btn-outline btn-icon" style={{ padding: '0.4rem' }} onClick={() => handleUpdateCapacity(-1)}>▼</button>
                    </div>
                  </div>
                  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: '0.65rem', marginBottom: '8px' }}>Appts {appointmentDay === 'today' ? 'Today' : 'Tomorrow'}</label>
                      <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--secondary)' }}>{
                        appointmentDay === 'today' ? stats.appointmentsCount : stats.tomorrowCount
                      }</div>
                    </div>
                    <button className="btn btn-primary" style={{ width: '45px', height: '45px', borderRadius: 'var(--radius-md)', padding: 0 }} onClick={() => {
                      const tomorrowISO = `${tomorrowStr}T09:00`;
                      setNewBooking(b => ({ ...b, type: 'appointment', scheduled_at: appointmentDay === 'tomorrow' ? tomorrowISO : '' }));
                      setIsBookingModalOpen(true);
                    }}>
                      <Plus size={22} />
                    </button>
                  </div>
                </div>

                {/* Add Walk-in CTA */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '2rem 0' }}>
                  <button className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setNewBooking(b => ({ ...b, type: 'walk_in' })); setIsBookingModalOpen(true); }}>
                    <UserPlus size={20} /><span>Add Manual Walk-in</span>
                  </button>
                </div>

                {/* Queue Grid */}
                <div className="grid">
                  {/* Appointments */}
                  <div className="card">
                    {/* Header with Today/Tomorrow tab toggle */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h2>Scheduled</h2>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className={`btn btn-sm ${appointmentDay === 'today' ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => setAppointmentDay('today')}
                        >
                          Today
                        </button>
                        <button
                          className={`btn btn-sm ${appointmentDay === 'tomorrow' ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => setAppointmentDay('tomorrow')}
                        >
                          Tomorrow
                          {stats.tomorrowCount > 0 && (
                            <span style={{
                              background: 'var(--primary)', color: 'white',
                              borderRadius: '999px', fontSize: '0.6rem',
                              padding: '1px 5px', marginLeft: '4px', fontWeight: 900
                            }}>{stats.tomorrowCount}</span>
                          )}
                        </button>
                      </div>
                    </div>
                    {visibleAppointments.length > 0 ? visibleAppointments.map(b => (
                      <BookingCard key={b.id} booking={b} capacity={capacity} servingCount={stats.servingCount} allBookings={bookings}
                        onStatus={handleStatusUpdate} onWhatsApp={handleNotifyWhatsApp} onDelete={handleDeleteBooking} />
                    )) : (
                      <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
                        No {appointmentDay === 'today' ? "today's" : "tomorrow's"} appointments.
                      </p>
                    )}
                  </div>

                  {/* Live Queue */}
                  <div className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                      <h2>Live Queue</h2>
                      <div className="badge badge-walkin">WALK-INS</div>
                    </div>
                    {liveQueue.length > 0 ? liveQueue.map(b => (
                      <BookingCard key={b.id} booking={b} capacity={capacity} servingCount={stats.servingCount} allBookings={bookings}
                        onStatus={handleStatusUpdate} onWhatsApp={handleNotifyWhatsApp} onDelete={handleDeleteBooking} />
                    )) : (
                      <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>Queue is empty.</p>
                    )}
                  </div>
                </div>

                {/* Booking Modal */}
                <ManualBookingModal
                  isOpen={isBookingModalOpen}
                  selectedBranchId={selectedBranch?.id}
                  onClose={() => setIsBookingModalOpen(false)}
                  onSubmit={handleManualBooking}
                  newBooking={newBooking}
                  setNewBooking={setNewBooking}
                  isSubmittingBooking={isSubmittingBooking}
                />
              </>
            ) : (
              <div className="card" style={{ textAlign: 'center', padding: '5rem 2rem', background: 'rgba(255,255,255,0.01)', border: '1px dashed var(--glass-border)' }}>
                <ShieldCheck size={64} style={{ color: 'var(--text-dim)', marginBottom: '1.5rem', marginInline: 'auto', opacity: 0.3 }} />
                <h2 style={{ marginBottom: '1rem' }}>Location Access Restricted</h2>
                <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto' }}>
                  The branch <strong>{selectedBranch?.name}</strong> is currently awaiting activation from the Qelto Lyne platform owner. 
                  <br /><br />
                  Management tools will become available once the location is verified.
                </p>
              </div>
            )}
          </>
        )}

      </main>
      
      {/* Support Ticket Modal */}
      {isSupportModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, backdropFilter: 'blur(10px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '450px', padding: '2.5rem', position: 'relative' }}>
            <button 
              onClick={() => setIsSupportModalOpen(false)}
              style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ background: 'var(--primary-glow)', width: '60px', height: '60px', borderRadius: '50%', display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 1rem', border: '1px solid var(--primary)' }}>
                <MessageCircleQuestion size={30} className="text-primary" />
              </div>
              <h2 style={{ marginBottom: '0.25rem' }}>Support Ticket</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-dim)' }}>Connect with Qelto Design Studio</p>
            </div>
            <form onSubmit={handleSubmitTicket}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label>Subject</label>
                <input required value={ticketData.subject} onChange={e => setTicketData({ ...ticketData, subject: e.target.value })} placeholder="e.g. Account Billing, Feature Request" />
              </div>
              <div style={{ marginBottom: '1.5rem' }}>
                <label>Message</label>
                <textarea required value={ticketData.message} onChange={e => setTicketData({ ...ticketData, message: e.target.value })} placeholder="Describe your issue or query..." style={{ width: '100%', minHeight: '120px', resize: 'vertical' }} />
              </div>
              <button type="submit" className="btn btn-primary btn-full" disabled={isSubmittingTicket}>
                {isSubmittingTicket ? <Loader2 className="animate-spin" size={18} /> : <span><Send size={16} /> Submit Ticket</span>}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Contact Footer */}
      <footer style={{
        marginTop: 'auto', padding: '2rem 1rem', textAlign: 'center',
        borderTop: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.01)',
        fontSize: '0.8rem', color: 'var(--text-dim)'
      }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <button 
            className="btn btn-outline btn-sm" 
            style={{ margin: '0 auto', gap: '0.5rem' }}
            onClick={() => setIsSupportModalOpen(true)}
          >
            <MessageCircleQuestion size={16} /> Raise Support Ticket
          </button>
        </div>
        <p style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Need help? Contact Us</p>
        <p>Email: <a href="mailto:info@qelto.in" style={{ color: 'var(--primary)', textDecoration: 'none' }}>info@qelto.in</a></p>
        <p>Phone: <a href="tel:9847462801" style={{ color: 'var(--primary)', textDecoration: 'none' }}>+91 9847462801</a></p>
      </footer>
    </div>
  );
}
