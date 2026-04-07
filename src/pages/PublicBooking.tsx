import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, socket, utils } from '../lib/api';
import { Building2, UserPlus, Clock, ArrowLeft, CheckCircle, PauseCircle } from 'lucide-react';
import ISTClock from '../components/ISTClock';
import QueueStats from '../components/QueueStats';
import { useQueue } from '../hooks/useQueue';
import { useSysConfig } from '../hooks/useSysConfig';

// ── Lightweight QR using qrcode library loaded from CDN ────────────────────
function useQRCode(value: string | undefined, containerRef: React.RefObject<HTMLDivElement>) {
  useEffect(() => {
    if (!value || !containerRef.current) return;
    const container = containerRef.current;
    container.innerHTML = '';

    const load = async () => {
      try {
        // Dynamically load qrcode.js from CDN once
        if (!(window as any).QRCode) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
            s.onload = () => resolve();
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        new (window as any).QRCode(container, {
          text: value, width: 128, height: 128,
          colorDark: '#000000', colorLight: '#ffffff',
          correctLevel: (window as any).QRCode.CorrectLevel.M,
        });
      } catch {
        // Fallback: show the ref text if QR fails
        container.innerHTML = `<span style="font-size:0.75rem;font-family:monospace">${value}</span>`;
      }
    };
    load();
  }, [value, containerRef]);
}

// Get current IST time as "HH:MM" for comparison
function getCurrentISTTime(): string {
  const now = new Date();
  const istHour = parseInt(
    now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false })
  );
  const istMin = parseInt(
    now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', minute: '2-digit' })
  );
  return `${String(istHour).padStart(2, '0')}:${String(istMin).padStart(2, '0')}`;
}

function isSlotPast(slot: string): boolean {
  return slot <= getCurrentISTTime();
}

function isSlotTooSoon(slot: string, isTomorrow: boolean): boolean {
  const now = new Date();
  const istHour = parseInt(now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
  const istMin = parseInt(now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', minute: '2-digit' }));
  
  const currentMins = istHour * 60 + istMin;
  const [slotH, slotM] = slot.split(':').map(Number);
  const slotMins = slotH * 60 + slotM + (isTomorrow ? 24 * 60 : 0);
  
  return slotMins < currentMins + 120; // Must be at least 2 hours (120 mins) away
}


export default function PublicBooking() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [branch, setBranch] = useState<any>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [bookingType, setBookingType] = useState<'walk_in' | 'appointment'>('walk_in');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    appointmentDate: utils.safeDate(new Date()),
    appointmentTime: ''
  });
  const [status, setStatus] = useState<{
    success?: boolean;
    isWalkIn?: boolean;
    tokenNumber?: number;
    bookingRef?: string;
    waitMins?: number;
    apptTime?: string;
    apptDayLabel?: string;
    customerName?: string;
    errorMsg?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apptDay, setApptDay] = useState<'today' | 'tomorrow'>('today');
  const qrRef = useRef<HTMLDivElement>(null);
  const qrValue = status.bookingRef ? `${window.location.origin}/track/${status.bookingRef}` : undefined;
  useQRCode(qrValue, qrRef);

  const sysConfig = useSysConfig();
  const { bookings, stats, todayStr, tomorrowStr } = useQueue(branch?.id, branch?.active_staff || 1, branch?.service_duration_mins || 20);

  const todayLabel    = utils.getISTDate().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const tomorrowLabel = (() => { const d = utils.getISTDate(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); })();
  const selectedDateStr = apptDay === 'today' ? todayStr : tomorrowStr;

  // ── Branch Fetching ──────────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchBranchData() {
      if (!slug) return;
      try {
        setPageLoading(true);
        setBranch(null);
        setStatus({});

        const { data: branches } = await api.from('branches').select({ slug });
        const branchData = branches?.[0];
        
        if (!branchData) {
          console.warn('[PublicBooking] Branch not found for slug:', slug);
          setBranch(null);
          return;
        }

        setBranch({ ...branchData, company_name: branchData.company?.name || 'QELTO LYNE' });

        if (!branchData.is_open) setBookingType('appointment');
      } catch (err) {
        console.error('PublicBooking init error:', err);
        setStatus({ errorMsg: 'Could not load experience center details. Please try again.' });
      } finally {
        setPageLoading(false);
      }
    }
    fetchBranchData();
  }, [slug]);


  // ── Branch real-time sync (open/close + chair capacity) ─────────────────────
  useEffect(() => {
    if (!branch?.id) return;

    const refreshBranch = async () => {
      try {
        // Only fetch THIS branch's latest status, not all branches
        const { data: branches } = await api.from('branches').select({ slug: branch.slug });
        const updated = branches?.[0];
        if (updated && updated.id === branch.id) {
          setBranch((prev: any) => ({ ...prev, ...updated }));
          if (!updated.is_open) setBookingType('appointment');
        }
      } catch (err) {
        console.error('[PublicBooking] Refresh error:', err);
      }
    };

    socket.on('queue_update', refreshBranch);
    return () => { socket.off('queue_update', refreshBranch); };
  }, [branch?.id, branch?.slug]);

  // ── Memoised queue metrics ───────────────────────────────────────────────────
  const queueMetrics = useMemo(() => {
    const capacity = branch?.active_staff || 1;
    const nextWaiting = stats.waitingWalkins[0];
    return {
      waitingCount: stats.waitingCount,
      servingCount: stats.servingCount,
      estWait: nextWaiting ? utils.calculateWait(bookings, nextWaiting.id, capacity) : 0
    };
  }, [bookings, stats, branch?.active_staff]);

  // ── Booking Submit ───────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (bookingType === 'appointment' && !form.appointmentTime) {
        setStatus({ errorMsg: 'Please select an appointment time.' });
        return;
      }
      if (bookingType === 'appointment') {
        if (apptDay === 'today' && isSlotPast(form.appointmentTime)) {
          setStatus({ errorMsg: 'That time has already passed. Please select a future time slot.' });
          return;
        }
        if (isSlotTooSoon(form.appointmentTime, apptDay === 'tomorrow')) {
          setStatus({ errorMsg: 'Appointments must be scheduled at least 2 hours in advance.' });
          return;
        }
      }
      const cleanPhone = form.phone.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        setStatus({ errorMsg: 'Please enter a valid mobile number with at least 10 digits.' });
        return;
      }
      if (form.name.length < 2 || form.name.length > 50) {
        setStatus({ errorMsg: 'Name must be between 2 and 50 characters.' });
        return;
      }

      const scheduledAt = bookingType === 'appointment'
        ? `${selectedDateStr}T${form.appointmentTime}:00`
        : null;

      const res = await api.from('bookings').insert({
        branch_id: branch.id,
        customer_name: form.name,
        customer_phone: cleanPhone,
        type: bookingType,
        status: 'waiting',
        scheduled_at: scheduledAt
      });

      const data = res?.data?.[0];
      if (!data) throw new Error('Server did not return booking data');

      // VERIFY: Ensure the returned booking's branch matches the current branch
      if (data.branch_id !== branch.id) {
        console.error('[CRITICAL] Branch ID mismatch! Expected:', branch.id, 'Got:', data.branch_id);
        throw new Error('Data integrity error: branch mismatch');
      }

      setStatus({
        success: true,
        isWalkIn: bookingType === 'walk_in',
        tokenNumber: data.token_number,
        bookingRef: data.booking_ref,
        waitMins: queueMetrics.estWait || undefined,
        apptTime: form.appointmentTime || undefined,
        apptDayLabel: apptDay === 'today' ? 'Today' : 'Tomorrow',
        customerName: form.name
      });
    } catch (err: any) {
      console.error('Booking error:', err);
      setStatus({ errorMsg: `Booking failed: ${err.message || 'Unknown error'}. Please try again.` });
    } finally {
      setIsSubmitting(false);
    }
  }, [bookingType, form, branch, apptDay, selectedDateStr, queueMetrics.estWait]);

  const setFormField = useCallback((field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  }, []);

  // ── Render ───────────────────────────────────────────────────────────────────
  if (pageLoading) return <div className="main-content"><p>Loading experience center details...</p></div>;
  if (!branch) return <div className="main-content"><p>Location not found.</p></div>;

  return (
    <div className="app-container" style={{ position: 'relative' }}>
      {/* ── Maintenance Mode Gate ──────────────────────────── */}
      {sysConfig?.maintenance_mode && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-dark)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', padding: '2rem', borderRadius: '30px', marginBottom: '2rem' }}>
            <PauseCircle size={64} style={{ color: '#ef4444' }} />
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Experience Center Offline</h1>
          <p style={{ color: 'var(--text-dim)', maxWidth: '400px', lineHeight: 1.6 }}>
            Our booking system is currently undergoing quick maintenance. We'll be back online for bookings in a few moments!
          </p>
        </div>
      )}

      <header className="header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <button onClick={() => navigate('/book')} className="btn btn-outline btn-icon" style={{ position: 'absolute', left: '1.5rem', width: '40px', height: '40px' }}>
          <ArrowLeft size={18} />
        </button>
        <div className="logo" style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Building2 size={24} className="text-primary" />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: branch.is_open ? '#10b981' : '#ef4444', boxShadow: branch.is_open ? '0 0 10px #10b981' : 'none' }}></div>
              <span style={{ fontWeight: 900, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{branch.name}</span>
            </div>
            <span style={{ fontSize: '0.65rem', fontWeight: 700, opacity: 0.5, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {branch.company_name || 'QELTO LYNE'}
            </span>
          </div>
        </div>
      </header>

      <div style={{ borderBottom: '1px solid var(--glass-border)', padding: '0.75rem 0', textAlign: 'center', background: 'rgba(255,255,255,0.01)' }}>
        <ISTClock />
      </div>

      {/* Hidden ticker to force wait-time recalculation every 30s */}
      <div style={{ display: 'none' }} aria-hidden>{stats.ticker}</div>

      <main className="main-content" style={{ maxWidth: '600px' }}>
        {/* Error banner */}
        {status.errorMsg && !status.success && (
          <div className="card" style={{ textAlign: 'center', padding: '1rem', border: '1px solid var(--danger)', marginBottom: '1.5rem', color: 'var(--danger)', background: 'rgba(239,68,68,0.05)' }}>
            {status.errorMsg}
          </div>
        )}

        {status.success ? (
          <div className="card animate-in" style={{ textAlign: 'center', padding: '3.5rem 2rem', background: 'rgba(255,255,255,0.02)' }}>
            <div style={{ width: '60px', height: '60px', background: 'var(--accent-glow)', color: 'var(--accent)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginInline: 'auto', marginBottom: '2rem' }}>
              <CheckCircle size={32} />
            </div>
            
            <h2 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem', letterSpacing: '-0.03em' }}>
              {status.isWalkIn ? "Virtual Token Issued!" : 'Appointment Confirmed!'}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', marginBottom: '3rem' }}>Successful entry at {branch.name}</p>

            {/* Token + Ref — always shown when success */}
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '2.5rem', flexWrap: 'wrap' }}>
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                background: 'rgba(255,255,255,0.03)', border: '1px solid var(--glass-border)',
                borderRadius: '1.25rem', padding: '1.5rem 2rem', flex: '1 1 140px',
                position: 'relative', overflow: 'hidden'
              }}>
                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '4px', background: 'var(--primary)' }}></div>
                <span style={{ fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.15em', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px' }}>TOKEN NO.</span>
                <span style={{ fontSize: '3.5rem', fontWeight: 900, color: '#fff', lineHeight: 1 }}>#{status.tokenNumber ?? '—'}</span>
              </div>
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                background: 'rgba(255,255,255,0.03)', border: '1px solid var(--glass-border)',
                borderRadius: '1.25rem', padding: '1.5rem 2rem', flex: '1 1 140px',
                position: 'relative', overflow: 'hidden'
              }}>
                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '4px', background: 'var(--accent)' }}></div>
                <span style={{ fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.15em', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px' }}>TRACKING ID</span>
                <span style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--accent)', lineHeight: 1.2, letterSpacing: '0.15em', fontFamily: 'monospace' }}>{status.bookingRef ?? '—'}</span>
              </div>
            </div>

            {status.isWalkIn && status.waitMins != null && (
              <p style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                ⏱ Estimated wait: <strong style={{ color: 'var(--primary)' }}>{status.waitMins} mins</strong>
              </p>
            )}
            {!status.isWalkIn && status.apptTime && (
              <p style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                📅 {status.apptDayLabel} at <strong style={{ color: 'var(--primary)' }}>{status.apptTime}</strong>
              </p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button 
                onClick={() => {
                  const canvas = document.createElement('canvas');
                  const ctx = canvas.getContext('2d');
                  if (!ctx) return;
                  
                  // Set high-DPI scaling for sharp text
                  const scale = 2;
                  canvas.width = 400 * scale;
                  canvas.height = 550 * scale;
                  ctx.scale(scale, scale);
                  
                  // ── 1. Background & Base Shape ────────────────────────────────
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(0, 0, 400, 550);
                  
                  // ── 2. Header Section ────────────────────────────────────────
                  ctx.fillStyle = '#6366f1'; // Primary color
                  ctx.fillRect(0, 0, 400, 110);
                  
                  ctx.fillStyle = '#ffffff';
                  ctx.textAlign = 'center';
                  ctx.font = '900 24px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText('QELTO LYNE', 200, 45);
                  
                  ctx.font = '500 16px Inter, system-ui, -apple-system, sans-serif';
                  ctx.globalAlpha = 0.9;
                  ctx.fillText(branch?.name?.toUpperCase() || 'EXPERIENCE BOOKING', 200, 75);
                  ctx.globalAlpha = 1.0;

                  // ── 3. Ticket Cutouts (The "Clarity" aesthetics) ─────────────
                  ctx.fillStyle = '#ffffff';
                  // Left cutout
                  ctx.beginPath();
                  ctx.arc(0, 110, 15, 0, Math.PI * 2);
                  ctx.fill();
                  // Right cutout
                  ctx.beginPath();
                  ctx.arc(400, 110, 15, 0, Math.PI * 2);
                  ctx.fill();
                  
                  // Dotted separator line
                  ctx.strokeStyle = '#e2e8f0';
                  ctx.setLineDash([8, 6]);
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.moveTo(25, 110);
                  ctx.lineTo(375, 110);
                  ctx.stroke();
                  ctx.setLineDash([]); // Reset dash

                  // ── 4. Main Token Body ─────────────────────────────────────
                  // Token Label
                  ctx.fillStyle = '#64748b';
                  ctx.font = '800 12px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText('YOUR QUEUE POSITION', 200, 160);
                  
                  // Token Number (Big & Bold)
                  ctx.fillStyle = '#6366f1';
                  ctx.font = '900 96px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText(`#${status.tokenNumber}`, 200, 260);

                  // ── 5. Reference ID Block (High Contrast) ──────────────────
                  ctx.fillStyle = '#f8fafc';
                  roundRect(ctx, 40, 290, 320, 80, 12);
                  ctx.fill();
                  ctx.strokeStyle = '#e2e8f0';
                  ctx.lineWidth = 1;
                  ctx.stroke();

                  ctx.fillStyle = '#64748b';
                  ctx.textAlign = 'center';
                  ctx.font = 'bold 11px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText('REFERENCE ID FOR TRACKING', 200, 315);
                  
                  ctx.fillStyle = '#1e293b';
                  ctx.font = '900 28px "Courier New", monospace';
                  ctx.letterSpacing = '2px';
                  ctx.fillText(status.bookingRef || '----', 200, 352);

                  // ── 6. Footer Info ──────────────────────────────────────────
                  ctx.textAlign = 'left';
                  ctx.fillStyle = '#475569';
                  ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText(`Customer: ${status.customerName || 'Valued Guest'}`, 50, 420);
                  ctx.fillText(`Date: ${new Date().toLocaleDateString('en-GB')}`, 50, 445);
                  ctx.fillText(`Time: ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, 50, 470);

                  // Signature Footer
                  ctx.textAlign = 'center';
                  ctx.fillStyle = '#94a3b8';
                  ctx.font = 'italic 12px Inter, system-ui, -apple-system, sans-serif';
                  ctx.fillText('Please show this at the counter. Scan to track status.', 200, 520);

                  // Helper function for rounded rectangles
                  function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
                    c.beginPath();
                    c.moveTo(x+r, y);
                    c.lineTo(x+w-r, y);
                    c.quadraticCurveTo(x+w, y, x+w, y+r);
                    c.lineTo(x+w, y+h-r);
                    c.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
                    c.lineTo(x+r, y+h);
                    c.quadraticCurveTo(x, y+h, x, y+h-r);
                    c.lineTo(x, y+r);
                    c.quadraticCurveTo(x, y, x+r, y);
                    c.closePath();
                  }

                  const link = document.createElement('a');
                  link.download = `QELTO-TOKEN-${status.tokenNumber}.png`;
                  link.href = canvas.toDataURL('image/png', 1.0);
                  link.click();
                }}
                className="btn btn-primary btn-lg" 
                style={{ width: '100%', justifyContent: 'center' }}
              >
                Download Token Card
              </button>
              <button 
                className="btn btn-primary btn-lg" 
                style={{ width: '100%', justifyContent: 'center', background: 'var(--accent)' }} 
                onClick={() => navigate(`/track/${status.bookingRef}`)}
              >
                Track Live Wait Time
              </button>

              {/* QR Code for easy counter scanning */}
              {status.bookingRef && (
                <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                  <p style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 700, letterSpacing: '0.1em' }}>SCAN TO TRACK</p>
                  <div
                    ref={qrRef}
                    style={{ background: '#fff', padding: '8px', borderRadius: '8px', display: 'inline-block' }}
                  />
                </div>
              )}
              <button 
                className="btn btn-outline btn-lg" 
                style={{ width: '100%', justifyContent: 'center' }} 
                onClick={() => navigate(`/book/${slug}`)}
              >
                Back to Booking
              </button>
            </div>
          </div>
        ) : (
          <>
            {status.errorMsg && !status.success && (
              <div className="card" style={{ textAlign: 'center', padding: '1rem', border: '1px solid var(--danger)', marginBottom: '1.5rem', color: 'var(--danger)', background: 'rgba(239,68,68,0.05)' }}>
                {status.errorMsg}
              </div>
            )}

            {!branch.is_open && (
              <div className="card" style={{ textAlign: 'center', padding: '1.5rem', border: '1px solid var(--danger)', marginBottom: '1.5rem', background: 'rgba(239,68,68,0.05)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--danger)' }}>
                  <Clock size={20} />
                  <h3 style={{ margin: 0 }}>SHOP CLOSED</h3>
                </div>
                <p style={{ marginTop: '0.5rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Walk-ins paused. You can still schedule a future appointment below.
                </p>
              </div>
            )}

            <QueueStats waiting={queueMetrics.waitingCount} estWait={queueMetrics.estWait} serving={queueMetrics.servingCount} />

            <div className="card">
              {/* Booking type toggle */}
              <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
                <button
                  className={`btn ${bookingType === 'walk_in' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1, justifyContent: 'center', opacity: branch.is_open ? 1 : 0.5, cursor: branch.is_open ? 'pointer' : 'not-allowed' }}
                  disabled={!branch.is_open}
                  onClick={() => setBookingType('walk_in')}
                >
                  <UserPlus size={18} /> Join Queue
                </button>
                <button
                  className={`btn ${bookingType === 'appointment' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setBookingType('appointment')}
                >
                  <Clock size={18} /> Schedule
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '1.5rem' }}>
                  <label>Your Name</label>
                  <input required value={form.name} onChange={e => setFormField('name', e.target.value)} placeholder="e.g. Rahul Sharma" />
                </div>
                <div style={{ marginBottom: '1.5rem' }}>
                  <label>Phone Number</label>
                  <input required value={form.phone} onChange={e => setFormField('phone', e.target.value)} placeholder="e.g. 9876543210" inputMode="numeric" />
                </div>

                {bookingType === 'appointment' && (
                  <div style={{ marginBottom: '2rem' }}>
                    {/* Today / Tomorrow date toggle */}
                    <label style={{ marginBottom: '0.5rem', display: 'block' }}>Select Date</label>
                    <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
                      <button
                        type="button"
                        className={`btn ${apptDay === 'today' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ flex: 1, justifyContent: 'center', flexDirection: 'column', gap: '2px', padding: '0.55rem' }}
                        onClick={() => { setApptDay('today'); setFormField('appointmentTime', ''); }}
                      >
                        <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>TODAY</span>
                        <span style={{ fontWeight: 700 }}>{todayLabel}</span>
                      </button>
                      <button
                        type="button"
                        className={`btn ${apptDay === 'tomorrow' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ flex: 1, justifyContent: 'center', flexDirection: 'column', gap: '2px', padding: '0.55rem' }}
                        onClick={() => { setApptDay('tomorrow'); setFormField('appointmentTime', ''); }}
                      >
                        <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>TOMORROW</span>
                        <span style={{ fontWeight: 700 }}>{tomorrowLabel}</span>
                      </button>
                    </div>

                    <label style={{ marginBottom: '0.5rem', display: 'block' }}>Select Time</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: '0.5rem' }}>
                      {(() => {
                        // Generate slots respecting branch open/close hours
                        const openH  = parseInt((branch?.open_time  || '09:00').split(':')[0]);
                        const openM  = parseInt((branch?.open_time  || '09:00').split(':')[1]);
                        const closeH = parseInt((branch?.close_time || '22:00').split(':')[0]);
                        const closeM = parseInt((branch?.close_time || '22:00').split(':')[1]);
                        const slots: string[] = [];
                        let h = openH, m = openM;
                        while (h < closeH || (h === closeH && m <= closeM)) {
                          slots.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
                          m += 30; if (m >= 60) { m -= 60; h++; }
                        }
                        return slots;
                      })().map((time: string) => {
                        const past     = apptDay === 'today' && isSlotPast(time);
                        const tooSoon  = isSlotTooSoon(time, apptDay === 'tomorrow');
                        const disabled = past || tooSoon;
                        const selected = form.appointmentTime === time;
                        return (
                          <button
                            key={time}
                            type="button"
                            disabled={disabled}
                            className={`btn ${selected ? 'btn-primary' : 'btn-outline'}`}
                            style={{
                              justifyContent: 'center', padding: '0.5rem',
                              opacity: disabled ? 0.35 : 1,
                              cursor: disabled ? 'not-allowed' : 'pointer',
                              textDecoration: past ? 'line-through' : 'none',
                              fontSize: '0.8rem'
                            }}
                            onClick={() => !disabled && setFormField('appointmentTime', time)}
                          >
                            {time}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}


                <button type="submit" className="btn btn-primary btn-full" disabled={isSubmitting}>
                  {isSubmitting ? 'Booking...' : bookingType === 'walk_in' ? 'Join Virtual Queue' : 'Schedule Appointment'}
                </button>
              </form>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
