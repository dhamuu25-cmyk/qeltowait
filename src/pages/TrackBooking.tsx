import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, socket, utils } from '../lib/api';
import { Search, Clock, MapPin, Building2, ArrowLeft, RefreshCw, Loader2, CheckCircle, PauseCircle } from 'lucide-react';
import ISTClock from '../components/ISTClock';
import { useQueue } from '../hooks/useQueue';

export default function TrackBooking() {
  const { ref: urlRef } = useParams();
  const navigate = useNavigate();
  const [refInput, setRefInput] = useState(urlRef || '');
  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(false);

  // Governance State
  const [sysConfig, setSysConfig] = useState<any>(null);

  const { bookings } = useQueue(booking?.branch_id);

  const fetchTracking = useCallback(async (reference: string) => {
    if (!reference || reference.length < 4) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.track(reference.toUpperCase());
      setBooking(res.data);
      setCompleted(false);
      if (reference !== urlRef) {
        window.history.replaceState(null, '', `/track/${reference.toUpperCase()}`);
      }
    } catch (err: any) {
      console.error('Tracking error:', err);
      if (booking) {
        // If we HAD a booking and now it's gone, it's completed
        setCompleted(true);
        setBooking(null);
      } else {
        setError('Booking not found. Please check your reference code.');
        setBooking(null);
      }
    } finally {
      setLoading(false);
    }
  }, [urlRef]);

  useEffect(() => {
    if (urlRef) fetchTracking(urlRef);
  }, [urlRef, fetchTracking]);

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
    const interval = setInterval(fetchConfig, 60000); 
    return () => clearInterval(interval);
  }, []);

  // Sync with real-time updates
  useEffect(() => {
    if (!booking?.booking_ref) return;
    const handleUpdate = () => fetchTracking(booking.booking_ref);
    socket.on('queue_update', handleUpdate);
    return () => { socket.off('queue_update', handleUpdate); };
  }, [booking?.booking_ref, fetchTracking]);

  const waitTime = booking?.id ? utils.calculateWait(bookings, booking.id, booking.branch?.active_staff || 1) : 0;

  return (
    <div className="app-container" style={{ position: 'relative' }}>
      {/* ── Maintenance Mode Gate ──────────────────────────── */}
      {sysConfig?.maintenance_mode && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-dark)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', padding: '2rem', borderRadius: '30px', marginBottom: '2rem' }}>
            <PauseCircle size={64} style={{ color: '#ef4444' }} />
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>System Update</h1>
          <p style={{ color: 'var(--text-dim)', maxWidth: '400px', lineHeight: 1.6 }}>
            Qelto Lyne is currently undergoing a quick update. Please check back in a few minutes to track your booking!
          </p>
        </div>
      )}

      <header className="header">
        <button onClick={() => navigate('/')} className="btn btn-outline btn-icon" style={{ position: 'absolute', left: '2rem' }}>
          <ArrowLeft size={18} />
        </button>
        <div className="logo" style={{ margin: '0 auto', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Building2 size={24} className="text-primary" />
          <span style={{ fontWeight: 900, fontSize: '1.2rem', color: '#fff' }}>FLOW TRACKER</span>
        </div>
      </header>

      <div style={{ borderBottom: '1px solid var(--glass-border)', padding: '0.75rem 0', textAlign: 'center' }}>
        <ISTClock />
      </div>

      <main className="main-content" style={{ maxWidth: '600px' }}>
        {/* Search Bar */}
        <div className="card" style={{ marginBottom: '2rem' }}>
          <h3 style={{ marginBottom: '1rem' }}>Enter Reference ID</h3>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
              <input 
                value={refInput}
                onChange={e => setRefInput(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && fetchTracking(refInput)}
                placeholder="e.g. ABCD-1234" 
                style={{ paddingLeft: '2.75rem' }}
              />
            </div>
            <button className="btn btn-primary" onClick={() => fetchTracking(refInput)} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" size={18} /> : 'Track'}
            </button>
          </div>
          {error && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.5rem' }}>{error}</p>}
        </div>

        {booking ? (
          <div className="animate-in">
            {/* Status Card */}
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem', marginBottom: '1.5rem' }}>
              <div style={{ 
                display: 'inline-flex', padding: '0.5rem 1rem', borderRadius: '2rem', 
                background: booking.status === 'waiting' ? 'rgba(99,102,241,0.1)' : 'rgba(16,185,129,0.1)',
                color: booking.status === 'waiting' ? 'var(--primary)' : 'var(--accent)',
                fontWeight: 800, fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: '1.5rem'
              }}>
                {booking.status === 'waiting' ? 'In Queue' : booking.status === 'in_service' ? 'Being Served' : 'Completed'}
              </div>

              <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '0.5rem' }}>
                {booking.status === 'waiting' ? `#${booking.token_number}` : 'You\'re Next!'}
              </h1>
              <p style={{ color: 'var(--text-muted)' }}>{booking.customer_name}</p>

              {booking.status === 'waiting' && (
                <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)' }}>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Wait</p>
                  <p style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--primary)' }}>{waitTime} <span style={{ fontSize: '1rem', opacity: 0.7 }}>mins</span></p>
                </div>
              )}

              {/* Currently Serving Section */}
              <div style={{ marginTop: '2rem', textAlign: 'left' }}>
                <h4 style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-dim)', letterSpacing: '0.1em', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <RefreshCw size={12} className="animate-spin" /> LIVE STATUS: SERVING NOW
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {bookings.filter(b => b.status === 'in_service').length > 0 ? (
                    bookings.filter(b => b.status === 'in_service').map(srv => (
                      <div key={srv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <span style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--accent)' }}>#{srv.token_number}</span>
                          <div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>{srv.customer_name}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                                {srv.type === 'walk_in' ? 'Walk-in' : 'Scheduled'}
                            </div>
                          </div>
                        </div>
                        <div className="badge badge-walkin" style={{ fontSize: '0.6rem' }}>IN SERVICE</div>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: '1.5rem', textAlign: 'center', background: 'rgba(255,255,255,0.01)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--glass-border)', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
                      No one is currently being served.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Center Details */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid var(--glass-border)' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'var(--primary)', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'white' }}>
                  <Building2 size={24} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem' }}>{booking.branch?.name}</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{booking.branch?.company?.name}</p>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <MapPin size={18} className="text-muted" />
                  <span style={{ fontSize: '0.9rem' }}>{booking.branch?.address}</span>
                </div>
                {booking.type && (
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <Clock size={18} className="text-muted" />
                    <span style={{ fontSize: '0.9rem' }}>Type: <strong>{booking.type === 'walk_in' ? 'Walk-in' : 'Appointment'}</strong></span>
                  </div>
                )}
              </div>
            </div>

            <button className="btn btn-outline btn-full" style={{ marginTop: '1.5rem' }} onClick={() => fetchTracking(booking.booking_ref)} disabled={loading}>
              <RefreshCw size={18} className={loading ? 'animate-spin' : ''} /> 
              <span>Refresh Status</span>
            </button>
          </div>
        ) : completed ? (
          <div className="card animate-in" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
            <CheckCircle size={64} style={{ color: 'var(--accent)', marginBottom: '1.5rem', marginInline: 'auto' }} />
            <h1 style={{ marginBottom: '1rem' }}>Session Completed</h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2.5rem' }}>
              Your booking has been completed or closed. For security, your tracking data has been removed from our system.
            </p>
            <button className="btn btn-primary" onClick={() => { setCompleted(false); setRefInput(''); navigate('/track'); }}>
              Track Another Booking
            </button>
          </div>
        ) : !loading && !error && (
          <div style={{ textAlign: 'center', padding: '4rem 2rem', opacity: 0.5 }}>
            <Search size={48} style={{ marginBottom: '1rem', marginInline: 'auto' }} />
            <p>Enter your 8-digit Reference ID from your booking confirmation to see your live place in line.</p>
          </div>
        )}
      </main>
    </div>
  );
}
