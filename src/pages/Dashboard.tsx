import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, authStore, utils } from '../lib/api';
import * as Lucide from 'lucide-react';
import ISTClock from '../components/ISTClock';

const {
  Building2, LogOut, Plus, UserPlus, Loader2,
  AlertTriangle, ShieldCheck, PauseCircle,
  MessageCircleQuestion, Send, X, CheckCircle,
  Trophy, Activity, TrendingUp, Zap, DollarSign,
  Share2, Link2, Copy, BarChart2, Clock, Star,
  ArrowUp, ArrowDown, Minus, QrCode, RefreshCw
} = Lucide as any;
import QueueStats from '../components/QueueStats';
import BookingCard from '../components/BookingCard';
import ManualBookingModal from '../components/ManualBookingModal';
import { useQueue } from '../hooks/useQueue';
import { useSysConfig } from '../hooks/useSysConfig';
import type { Booking } from '../hooks/useQueue';

export default function Dashboard() {
  const navigate = useNavigate();
  const [branches, setBranches]             = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<any>(null);
  const [company, setCompany]               = useState<any>(null);
  const [loading, setLoading]               = useState(true);

  const [isBranchModalOpen, setIsBranchModalOpen]   = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen]  = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen]  = useState(false);
  const [smartDuration, setSmartDuration] = useState<number | null>(null);
  const prevBookingCount = useRef<number | null>(null);
  const prevStats = useRef<{ waiting: number; serving: number } | null>(null);

  const [newBranch, setNewBranch] = useState({
    name: '', slug: '', address: '',
    manager_name: '', manager_phone: '', manager_email: ''
  });
  const [newBooking, setNewBooking] = useState({
    name: '', phone: '', type: 'walk_in' as 'walk_in' | 'appointment', scheduled_at: ''
  });
  const [ticketData, setTicketData] = useState({ subject: '', message: '' });

  const [isSubmittingBranch,  setIsSubmittingBranch]  = useState(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [isSubmittingTicket,  setIsSubmittingTicket]  = useState(false);

  const [appointmentDay, setAppointmentDay] = useState<'today' | 'tomorrow'>('today');
  const [showInsights, setShowInsights] = useState(false);
  const [copied, setCopied] = useState(false);
  const [avgDuration, setAvgDuration] = useState<number>(20);

  // Feedback messages
  const [branchFeedback, setBranchFeedback] = useState<{ type: 'success' | 'info' | 'error'; msg: string } | null>(null);
  const [bookingError,   setBookingError]   = useState('');
  const [ticketStatus,   setTicketStatus]   = useState<'idle' | 'success' | 'error'>('idle');
  const [ticketErrMsg,   setTicketErrMsg]   = useState('');

  const sysConfig = useSysConfig();

  const { bookings, stats, refresh, todayStr, tomorrowStr } = useQueue(
    selectedBranch?.id,
    selectedBranch?.active_staff || 1,
    selectedBranch?.service_duration_mins || 20
  );

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const { data } = await api.get('/owner/bootstrap');
      if (!data) return;
      setCompany(data.company);
      setBranches(data.branches || []);
      if (data.branches?.length > 0) {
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

  const fetchSmartTime = async () => {
    if (!selectedBranch?.id) return;
    try {
      const res = await api.get(`/branches/${selectedBranch.id}/smart-time`);
      if (res.data?.avg_duration) setSmartDuration(res.data.avg_duration);
    } catch (e) { console.error('Error fetching smart time', e); }
  }

  useEffect(() => {
    fetchSmartTime();
  }, [selectedBranch?.id]);

  // ── Sound notification on new booking ─────────────────────────────────────
  useEffect(() => {
    const count = stats.waitingCount + stats.servingCount;
    if (prevBookingCount.current !== null && count > prevBookingCount.current) {
      try {
        const ctx  = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.start(); osc.stop(ctx.currentTime + 0.3);
      } catch {}
    }
    prevBookingCount.current = count;
  }, [stats.waitingCount, stats.servingCount]);

  // ── Memoised derived lists ─────────────────────────────────────────────────
  const liveQueue = useMemo(() =>
    bookings.filter(b =>
      (b.type === 'walk_in' || b.status === 'in_service') &&
      b.status !== 'completed' && b.status !== 'cancelled'
    ), [bookings]);

  const appointments = useMemo(() =>
    bookings.filter(b =>
      b.type === 'appointment' &&
      (b.status === 'waiting' || b.status === 'delayed') &&
      utils.safeDate(b.scheduled_at) === todayStr
    ), [bookings, todayStr]);

  const tomorrowAppointments = useMemo(() =>
    bookings.filter(b =>
      b.type === 'appointment' &&
      (b.status === 'waiting' || b.status === 'delayed') &&
      utils.safeDate(b.scheduled_at) === tomorrowStr
    ), [bookings, tomorrowStr]);

  const visibleAppointments = appointmentDay === 'today' ? appointments : tomorrowAppointments;
  const capacity = selectedBranch?.active_staff || 1;

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleStatusUpdate = useCallback(async (id: string, newStatus: string, booking?: Booking) => {
    if (newStatus === 'completed') {
      if (booking?.customer_phone) {
        const msg   = encodeURIComponent(`Hi ${booking.customer_name},\n\nThank you for visiting ${selectedBranch?.name || 'us'} today! We hope to see you soon.\n\nBest regards, The Team`);
        const phone = booking.customer_phone.startsWith('91') ? booking.customer_phone : `91${booking.customer_phone}`;
        window.open(`https://wa.me/${phone}?text=${msg}`, '_blank');
      }
      await api.from('bookings').delete(id);
    } else {
      await api.from('bookings').update(id, { status: newStatus });
    }
  }, [selectedBranch?.name]);

  // BookingCard now handles confirm — this just does the delete
  const handleDeleteBooking = useCallback(async (id: string) => {
    await api.from('bookings').delete(id);
  }, []);

  const handleUpdateCapacity = useCallback(async (delta: number) => {
    const next = Math.max(1, (selectedBranch?.active_staff || 1) + delta);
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
    const branch = selectedBranch?.name || 'the Experience Center';
    const msg    = booking.type === 'walk_in'
      ? `Hi ${booking.customer_name}, you're next at ${branch}! Token #${booking.token_number}. Please arrive soon.`
      : `Hi ${booking.customer_name}, reminder for your appointment at ${branch}. See you soon!`;
    const phone = booking.customer_phone.startsWith('91') ? booking.customer_phone : `91${booking.customer_phone}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  }, [selectedBranch?.name]);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingBranch(true);
    setBranchFeedback(null);
    try {
      if (!company?.id) throw new Error('Company not loaded');
      const res = await api.from('branches').insert({
        ...newBranch,
        company_id:   company.id,
        active_staff: 1
      });
      if (res.error) throw new Error(res.error);
      setIsBranchModalOpen(false);
      setNewBranch({ name: '', slug: '', address: '', manager_name: '', manager_phone: '', manager_email: '' });
      const branchStatus = res.data?.[0]?.status || (res as any).status;
      setBranchFeedback({
        type: branchStatus === 'approved' ? 'success' : 'info',
        msg:  branchStatus === 'approved'
          ? 'Branch activated! Customers can now book at this location.'
          : 'Branch submitted! Pending Master Admin approval.'
      });
      fetchData();
    } catch (err: any) {
      setBranchFeedback({ type: 'error', msg: err.message || 'Failed to add branch' });
    } finally {
      setIsSubmittingBranch(false);
    }
  };

  const handleManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingBooking(true);
    setBookingError('');
    try {
      if (newBooking.type === 'appointment' && !newBooking.scheduled_at)
        throw new Error('Please select appointment time');
      const res = await api.from('bookings').insert({
        branch_id:     selectedBranch.id,
        customer_name: newBooking.name,
        customer_phone: newBooking.phone,
        type:          newBooking.type,
        status:        'waiting',
        scheduled_at:  newBooking.type === 'appointment' ? newBooking.scheduled_at : null,
      });
      const data = res?.data?.[0];
      if (data) handleNotifyWhatsApp(data as any);
      setIsBookingModalOpen(false);
      setNewBooking({ name: '', phone: '', type: 'walk_in', scheduled_at: '' });
      refresh();
    } catch (err: any) {
      setBookingError(err.message || 'Failed to add booking');
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingTicket(true);
    setTicketStatus('idle');
    setTicketErrMsg('');
    try {
      // Use token from the custom JWT auth store
      const { data: { session } } = await authStore.getSession();
      const token = (session as any)?.token || '';
      const res = await fetch('/api/tickets', {
        method:  'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body:    JSON.stringify(ticketData),
      });
      if (!res.ok) throw new Error('Failed to submit ticket');
      setTicketData({ subject: '', message: '' });
      setTicketStatus('success');
      setTimeout(() => setIsSupportModalOpen(false), 1800);
    } catch {
      setTicketStatus('error');
      setTicketErrMsg('Failed to submit. Please email us directly.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleLogout = async () => {
    await authStore.signOut();
    navigate('/owner');
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <Loader2 className="animate-spin" size={48} style={{ color: 'var(--primary)' }} />
      </div>
    );
  }

  return (
    <div className="app-container">

      {/* ── Global Banner ───────────────────────────────────────── */}
      {sysConfig?.global_banner && (
        <div style={{
          background: sysConfig.banner_type === 'alert' ? 'rgba(239,68,68,0.9)' : sysConfig.banner_type === 'warning' ? 'rgba(234,179,8,0.9)' : 'rgba(99,102,241,0.9)',
          color: '#fff', padding: '0.6rem 1rem', fontSize: '0.8rem', fontWeight: 800,
          textAlign: 'center', position: 'sticky', top: 0, zIndex: 1100, backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem'
        }}>
          <AlertTriangle size={16} />
          <span>{sysConfig.global_banner}</span>
        </div>
      )}

      {/* ── Maintenance Gate ────────────────────────────────────── */}
      {sysConfig?.maintenance_mode && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.97)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
          <PauseCircle size={64} style={{ color: '#ef4444', marginBottom: '1.5rem' }} />
          <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>System Maintenance</h1>
          <p style={{ color: 'var(--text-dim)', maxWidth: '400px', lineHeight: 1.6 }}>
            Qelto Lyne is undergoing scheduled improvements. Back shortly!
          </p>
        </div>
      )}

      {/* ── Header ───────────────────────────────────────────────── */}
      <header className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div className="logo" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.75rem' }} onClick={() => navigate('/')}>
          <Building2 size={26} className="text-primary" />
          <div style={{ lineHeight: 1 }}>
            <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#fff' }}>{selectedBranch?.name || 'QELTO LYNE'}</div>
            <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-dim)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {company?.name || 'ADMIN PORTAL'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {branches.length > 0 && (
            <select
              value={selectedBranch?.id || ''}
              onChange={e => setSelectedBranch(branches.find(b => b.id === e.target.value))}
              className="btn btn-outline"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)' }}
            >
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          {selectedBranch && (
            <button
              className="btn btn-sm"
              style={{
                background: selectedBranch.is_open ? 'var(--accent-glow)' : 'rgba(239,68,68,0.1)',
                color:  selectedBranch.is_open ? 'var(--accent)' : '#ef4444',
                border: `1px solid ${selectedBranch.is_open ? 'var(--accent)' : '#ef4444'}`,
                fontWeight: 800
              }}
              onClick={handleToggleOpenStatus}
            >
              {selectedBranch.is_open ? 'OPEN' : 'CLOSED'}
            </button>
          )}
          <button className="btn btn-primary btn-icon" onClick={() => setIsBranchModalOpen(true)} title="Add Branch">
            <Plus size={18} />
          </button>
          <button className="btn btn-outline btn-icon" onClick={handleLogout} title="Logout">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Sub-header */}
      <div style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid var(--glass-border)', padding: '0.6rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
          Session: <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{selectedBranch?.id?.substring(0, 8) ?? '—'}</span>
        </span>
        <ISTClock />
      </div>

      <div style={{ display: 'none' }} aria-hidden>{stats.ticker}</div>

      <main className="main-content">

        {/* Branch feedback */}
        {branchFeedback && (
          <div className="card animate-in" style={{
            padding: '1rem 1.25rem', marginBottom: '1.5rem',
            border: `1px solid ${branchFeedback.type === 'error' ? 'var(--danger)' : branchFeedback.type === 'success' ? 'var(--accent)' : 'var(--primary)'}`,
            color:  branchFeedback.type === 'error' ? 'var(--danger)' : branchFeedback.type === 'success' ? 'var(--accent)' : 'var(--primary)',
            background: branchFeedback.type === 'error' ? 'rgba(239,68,68,0.05)' : 'rgba(45,212,191,0.05)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <span>{branchFeedback.msg}</span>
            <button onClick={() => setBranchFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}><X size={16} /></button>
          </div>
        )}

        {/* ── Add Branch Modal ─────────────────────────────────── */}
        {isBranchModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, backdropFilter: 'blur(10px)' }}>
            <div className="card" style={{ width: '90%', maxWidth: '480px', padding: '2.5rem', maxHeight: '90vh', overflowY: 'auto' }}>
              <h2 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>Add New Branch</h2>
              <form onSubmit={handleAddBranch}>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Center Name</label>
                  <input required value={newBranch.name} onChange={e => setNewBranch({ ...newBranch, name: e.target.value })} placeholder="e.g. Modern Center Bandra" />
                </div>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Booking URL Slug</label>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', padding: '0 0.75rem' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>/book/</span>
                    <input required value={newBranch.slug} onChange={e => setNewBranch({ ...newBranch, slug: utils.sanitizeSlug(e.target.value) })} placeholder="unique-slug" style={{ border: 'none', background: 'transparent', flex: 1 }} />
                  </div>
                </div>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Address</label>
                  <input required value={newBranch.address} onChange={e => setNewBranch({ ...newBranch, address: e.target.value })} placeholder="Full address" />
                </div>
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Manager Name</label>
                  <input required value={newBranch.manager_name} onChange={e => setNewBranch({ ...newBranch, manager_name: e.target.value })} placeholder="Manager's full name" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <label>Manager Phone</label>
                    <input required value={newBranch.manager_phone} onChange={e => setNewBranch({ ...newBranch, manager_phone: e.target.value })} placeholder="98765 43210" />
                  </div>
                  <div>
                    <label>Manager Email</label>
                    <input required value={newBranch.manager_email} onChange={e => setNewBranch({ ...newBranch, manager_email: e.target.value })} placeholder="manager@center.com" />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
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
          <div style={{ textAlign: 'center', padding: '5rem 2rem', background: 'rgba(255,255,255,0.01)', borderRadius: '1.5rem', border: '2px dashed var(--glass-border)' }}>
            <Building2 size={64} style={{ color: 'var(--primary)', marginBottom: '1.5rem', marginInline: 'auto' }} />
            <h1 style={{ marginBottom: '1rem' }}>Welcome to Your Dashboard!</h1>
            <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto 2.5rem' }}>
              Add your first experience center to start managing your queue.
            </p>
            <button className="btn btn-primary btn-lg" onClick={() => setIsBranchModalOpen(true)}>
              <Plus size={20} /><span>Add Your First Center</span>
            </button>
          </div>
        ) : (
          <>
            {/* Dashboard Hero */}
            <div style={{ marginBottom: '2.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
              <div style={{ width: '70px', height: '70px', borderRadius: '1.5rem', background: 'var(--primary-glow)', border: '1px solid var(--primary)', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'var(--primary)', flexShrink: 0 }}>
                <Building2 size={36} />
              </div>
              <div style={{ flex: 1 }}>
                <h1 style={{ fontSize: 'clamp(1.5rem,5vw,2.5rem)', fontWeight: 950, marginBottom: '0.25rem', letterSpacing: '-0.05em' }}>
                  Hello, {company?.name || 'Partner'}
                </h1>
                <p style={{ color: 'var(--text-muted)' }}>Manage your store network and live floor activity.</p>
              </div>
              {selectedBranch?.status === 'pending' && (
                <div style={{ background: 'rgba(234,179,8,0.1)', color: '#eab308', border: '1px solid #eab30855', padding: '0.75rem 1.25rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#eab308' }} />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.8rem' }}>PENDING APPROVAL</div>
                    <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>Hidden until master verifies.</div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginBottom: '2.5rem' }}>
                {/* Daily Target Progress */}
            <div className="glass-premium" style={{ 
                  borderRadius: '1.5rem', 
                  padding: '1.75rem', 
                  marginBottom: '2rem',
                  position: 'relative',
                  overflow: 'hidden'
                }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--primary)' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <CheckCircle size={18} className="text-accent" style={{ filter: 'drop-shadow(0 0 5px var(--accent-glow))' }} />
                      <span style={{ fontWeight: 900, fontSize: '0.9rem', letterSpacing: '0.1em', color: '#fff' }}>DAILY PERFORMANCE TARGET</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--accent)' }}>{stats.completedToday ?? 0}</span>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, opacity: 0.5 }}> / 20</span>
                    </div>
                  </div>
                  <div style={{ height: '10px', background: 'rgba(255,255,255,0.05)', borderRadius: '5px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.03)' }}>
                    <div style={{ 
                      height: '100%', 
                      width: `${Math.min(100, ((stats.completedToday ?? 0) / 20) * 100)}%`, 
                      background: 'linear-gradient(90deg, #ef4444, #f97316)',
                      transition: 'width 1.5s cubic-bezier(0.34, 1.56, 0.64, 1)',
                      boxShadow: '0 0 15px rgba(239,68,68,0.4)'
                    }} />
                  </div>
                  {stats.completedToday >= 20 ? (
                    <p style={{ marginTop: '1rem', fontSize: '0.75rem', fontWeight: 900, color: '#22c55e', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                      <Trophy size={14} /> ELITE PERFORMANCE ACHIEVED
                    </p>
                  ) : (
                    <p style={{ marginTop: '1rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-dim)', textAlign: 'center', opacity: 0.6 }}>
                      {20 - (stats.completedToday ?? 0)} more to reach today's milestone
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: '300px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                      <h2 style={{ fontWeight: 900 }}>Live View</h2>
                      {stats.waitingCount > 10 && (
                        <div style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '0.2rem 0.6rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 900, border: '1px solid rgba(239,68,68,0.2)', animation: 'pulse 1s infinite' }}>
                           HIGH PRESSURE
                        </div>
                      )}
                    </div>
                    <QueueStats waiting={stats.waitingCount} estWait={stats.firstWait} serving={stats.servingCount} />
                  </div>
                </div>

                {/* ── Smart Insights Panel ───────────────────────── */}
                <div className="grid-auto" style={{ gap: '1rem', marginBottom: '1.5rem' }}>
                  {/* Session Velocity Card */}
                  <div className="card" style={{ background: 'linear-gradient(135deg, rgba(239,68,68,0.06), rgba(249,115,22,0.03))', border: '1px solid rgba(239,68,68,0.2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
                      <Activity size={18} style={{ color: '#ef4444' }} />
                      <span style={{ fontWeight: 900, fontSize: '0.8rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>SESSION VELOCITY</span>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#22c55e', lineHeight: 1 }}>{stats.completedToday ?? 0}</div>
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '0.2rem', fontWeight: 700 }}>SERVED</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#6366f1', lineHeight: 1 }}>{stats.servingCount ?? 0}</div>
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '0.2rem', fontWeight: 700 }}>IN CHAIR</div>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#eab308', lineHeight: 1 }}>{stats.waitingCount ?? 0}</div>
                        <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '0.2rem', fontWeight: 700 }}>WAITING</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', background: 'rgba(239,68,68,0.06)', borderRadius: '8px', marginTop: '0.25rem' }}>
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: (stats.waitingCount ?? 0) > 8 ? '#ef4444' : (stats.waitingCount ?? 0) > 4 ? '#eab308' : '#22c55e', flexShrink: 0 }} />
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)' }}>
                        {(stats.waitingCount ?? 0) > 8 ? '🔴 HIGH LOAD — Consider extra staff' : (stats.waitingCount ?? 0) > 4 ? '🟡 MODERATE — Queue building up' : '🟢 SMOOTH — Flow is optimal'}
                      </span>
                    </div>
                  </div>

                  {/* AI Performance Card */}
                  <div className="card" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.06), rgba(168,85,247,0.03))', border: '1px solid rgba(99,102,241,0.2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
                      <Zap size={18} style={{ color: '#6366f1' }} />
                      <span style={{ fontWeight: 900, fontSize: '0.8rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>AI EFFICIENCY</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>AI Est. Duration</span>
                        <span style={{ fontWeight: 900, color: '#6366f1' }}>{smartDuration ?? selectedBranch?.service_duration_mins ?? 20} min</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Active Chairs</span>
                        <span style={{ fontWeight: 900, color: '#a855f7' }}>{capacity}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Throughput / Hour</span>
                        <span style={{ fontWeight: 900, color: '#22c55e' }}>{Math.round(capacity * (60 / (smartDuration ?? 20)))}</span>
                      </div>
                    </div>
                  </div>

                  {/* Branch Share */}
                  <div className="card" style={{ background: 'linear-gradient(135deg, rgba(234,179,8,0.06), rgba(245,158,11,0.03))', border: '1px solid rgba(234,179,8,0.2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
                      <Share2 size={18} style={{ color: '#eab308' }} />
                      <span style={{ fontWeight: 900, fontSize: '0.8rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>SHARE BRANCH</span>
                    </div>
                    {selectedBranch?.slug && (
                      <>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginBottom: '0.75rem', wordBreak: 'break-all' }}>
                          {window.location.origin}/book/{selectedBranch.slug}
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.72rem', gap: '0.4rem' }}
                            onClick={() => {
                              const url = `${window.location.origin}/book/${selectedBranch.slug}`;
                              navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
                            }}>
                            <Copy size={12} /> {copied ? '✓ Copied!' : 'Copy Link'}
                          </button>
                          <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.72rem', gap: '0.4rem' }}
                            onClick={() => {
                              const url = `${window.location.origin}/book/${selectedBranch.slug}`;
                              const waMsg = encodeURIComponent(`Book your spot at ${selectedBranch.name}!\n${url}`);
                              window.open(`https://wa.me/?text=${waMsg}`, '_blank');
                            }}>
                            <Share2 size={12} /> WhatsApp
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="stats-grid" style={{ marginTop: '2rem' }}>
                  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: '0.65rem', marginBottom: '8px', display: 'block' }}>Active Chairs</label>
                      <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--primary)' }}>{capacity}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <button className="btn btn-outline btn-icon" style={{ padding: '0.4rem' }} onClick={() => handleUpdateCapacity(1)}>▲</button>
                      <button className="btn btn-outline btn-icon" style={{ padding: '0.4rem' }} onClick={() => handleUpdateCapacity(-1)}>▼</button>
                    </div>
                  </div>
                  <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: '0.65rem', marginBottom: '8px', display: 'block' }}>Appts {appointmentDay === 'today' ? 'Today' : 'Tomorrow'}</label>
                      <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--secondary)' }}>
                        {appointmentDay === 'today' ? stats.appointmentsCount : stats.tomorrowCount}
                      </div>
                    </div>
                    <button className="btn btn-primary" style={{ width: '45px', height: '45px', borderRadius: 'var(--radius-md)', padding: 0 }} onClick={() => {
                      setNewBooking(b => ({ ...b, type: 'appointment', scheduled_at: appointmentDay === 'tomorrow' ? `${tomorrowStr}T09:00` : '' }));
                      setIsBookingModalOpen(true);
                    }}>
                      <Plus size={22} />
                    </button>
                  </div>
                </div>

                <div style={{ margin: '2rem 0' }}>
                  <button className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setNewBooking(b => ({ ...b, type: 'walk_in' })); setIsBookingModalOpen(true); }}>
                    <UserPlus size={20} /><span>Add Manual Walk-in</span>
                  </button>
                </div>

                {bookingError && (
                  <div style={{ padding: '0.75rem', background: 'rgba(239,68,68,0.07)', border: '1px solid var(--danger)', borderRadius: '8px', color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                    {bookingError}
                  </div>
                )}

                {/* Queue Grid */}
                <div className="grid">
                  <div className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h2>Scheduled</h2>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button className={`btn btn-sm ${appointmentDay === 'today' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setAppointmentDay('today')}>Today</button>
                        <button className={`btn btn-sm ${appointmentDay === 'tomorrow' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setAppointmentDay('tomorrow')}>
                          Tomorrow
                          {stats.tomorrowCount > 0 && (
                            <span style={{ background: 'var(--primary)', color: 'white', borderRadius: '999px', fontSize: '0.6rem', padding: '1px 5px', marginLeft: '4px', fontWeight: 900 }}>
                              {stats.tomorrowCount}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                    {visibleAppointments.length > 0
                      ? visibleAppointments.map(b => (
                          <BookingCard key={b.id} booking={b} capacity={capacity} servingCount={stats.servingCount} allBookings={bookings}
                            serviceDurationMins={smartDuration || selectedBranch?.service_duration_mins || 20}
                            onStatus={handleStatusUpdate} onWhatsApp={handleNotifyWhatsApp} onDelete={handleDeleteBooking} />
                        ))
                      : <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>No {appointmentDay} appointments.</p>
                    }
                  </div>

                  <div className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                      <h2>Live Queue</h2>
                      <div className="badge badge-walkin">WALK-INS</div>
                    </div>
                    {liveQueue.length > 0
                      ? liveQueue.map(b => (
                          <BookingCard key={b.id} booking={b} capacity={capacity} servingCount={stats.servingCount} allBookings={bookings}
                            serviceDurationMins={smartDuration || selectedBranch?.service_duration_mins || 20}
                            onStatus={handleStatusUpdate} onWhatsApp={handleNotifyWhatsApp} onDelete={handleDeleteBooking} />
                        ))
                      : <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>Queue is empty.</p>
                    }
                  </div>
                </div>

                <ManualBookingModal
                  isOpen={isBookingModalOpen}
                  selectedBranchId={selectedBranch?.id}
                  onClose={() => { setIsBookingModalOpen(false); setBookingError(''); }}
                  onSubmit={handleManualBooking}
                  newBooking={newBooking}
                  setNewBooking={setNewBooking}
                  isSubmittingBooking={isSubmittingBooking}
                />
              </div>
          </>
        )}
      </main>

      {/* ── Support Modal ─────────────────────────────────────────── */}
      {isSupportModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, backdropFilter: 'blur(10px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '450px', padding: '2.5rem', position: 'relative' }}>
            <button onClick={() => { setIsSupportModalOpen(false); setTicketStatus('idle'); }} style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ background: 'var(--primary-glow)', width: '60px', height: '60px', borderRadius: '50%', display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '0 auto 1rem', border: '1px solid var(--primary)' }}>
                <MessageCircleQuestion size={30} className="text-primary" />
              </div>
              <h2 style={{ marginBottom: '0.25rem' }}>Support Ticket</h2>
            </div>
            {ticketStatus === 'success' ? (
              <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                <CheckCircle size={48} style={{ color: 'var(--accent)', marginBottom: '1rem', marginInline: 'auto' }} />
                <p style={{ color: 'var(--accent)', fontWeight: 700 }}>Ticket submitted successfully!</p>
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket}>
                {ticketStatus === 'error' && (
                  <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid var(--danger)', borderRadius: '8px', padding: '0.75rem', marginBottom: '1rem', color: 'var(--danger)', fontSize: '0.85rem' }}>
                    {ticketErrMsg}
                  </div>
                )}
                <div style={{ marginBottom: '1.25rem' }}>
                  <label>Subject</label>
                  <input required value={ticketData.subject} onChange={e => setTicketData({ ...ticketData, subject: e.target.value })} placeholder="e.g. Billing, Feature Request" />
                </div>
                <div style={{ marginBottom: '1.5rem' }}>
                  <label>Message</label>
                  <textarea required value={ticketData.message} onChange={e => setTicketData({ ...ticketData, message: e.target.value })} placeholder="Describe your issue..." style={{ width: '100%', minHeight: '120px', resize: 'vertical' }} />
                </div>
                <button type="submit" className="btn btn-primary btn-full" disabled={isSubmittingTicket}>
                  {isSubmittingTicket ? <Loader2 className="animate-spin" size={18} /> : <><Send size={16} /> Submit Ticket</>}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer style={{ marginTop: 'auto', padding: '2rem 1rem', textAlign: 'center', borderTop: '1px solid var(--glass-border)', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <button className="btn btn-outline btn-sm" style={{ margin: '0 auto', gap: '0.5rem' }} onClick={() => { setTicketStatus('idle'); setIsSupportModalOpen(true); }}>
            <MessageCircleQuestion size={16} /> Raise Support Ticket
          </button>
        </div>
        <p style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Need help?</p>
        <p>Email: <a href="mailto:info@qelto.in" style={{ color: 'var(--primary)', textDecoration: 'none' }}>info@qelto.in</a></p>
        <p>Phone: <a href="tel:9847462801" style={{ color: 'var(--primary)', textDecoration: 'none' }}>+91 9847462801</a></p>
      </footer>
    </div>
  );
}
