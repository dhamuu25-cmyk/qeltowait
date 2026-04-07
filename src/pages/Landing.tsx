import { useNavigate } from 'react-router-dom';
import { Users, Building2, ChevronRight, Clock } from 'lucide-react';

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="app-container" style={{ background: 'var(--bg-main)' }}>
      <main className="main-content" style={{ maxWidth: '1200px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        
        {/* ── Hero Section ────────────────────────────────────────── */}
        <div style={{ marginBottom: '6rem', textAlign: 'center', position: 'relative' }}>
          <div style={{ 
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: '400px', height: '400px', background: 'var(--primary-glow)',
            filter: 'blur(120px)', borderRadius: '50%', zIndex: -1 
          }}></div>
          
          <h1 style={{ fontSize: 'clamp(3rem, 8vw, 5.5rem)', fontWeight: 950, lineHeight: 0.9, marginBottom: '1.5rem', letterSpacing: '-0.05em' }}>
            Qelto <br/>
            <span style={{ background: 'linear-gradient(to right, #fff, var(--primary), var(--secondary))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Experience Engine
            </span>
          </h1>
          
          <p style={{ color: 'var(--text-muted)', fontSize: '1.25rem', maxWidth: '600px', marginInline: 'auto', lineHeight: 1.6 }}>
            Premium queue optimization and real-time flow management for elite experience centers.
          </p>
        </div>

        {/* ── Portal Grid ────────────────────────────────────────── */}
        <div className="grid">
          {/* Customer Portal */}
          <div className="card" style={{ padding: '3.5rem 2.5rem', cursor: 'pointer', textAlign: 'center' }} onClick={() => navigate('/book')}>
            <div style={{ background: 'var(--accent-glow)', color: 'var(--accent)', width: '70px', height: '70px', borderRadius: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '2.5rem', marginInline: 'auto', border: '1px solid rgba(45, 212, 191, 0.2)' }}>
              <Users size={32} />
            </div>
            <h2 style={{ fontSize: '2rem', marginBottom: '1rem', fontWeight: 800 }}>Join the Queue</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2.5rem', fontSize: '1rem' }}>Find your favorite branch and book your spot in seconds.</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button className="btn btn-primary" style={{ width: '100%' }} onClick={(e) => { e.stopPropagation(); navigate('/book'); }}>
                Explore Experience Centers <ChevronRight size={18} />
              </button>
              <button className="btn btn-outline" style={{ width: '100%', gap: '0.75rem' }} onClick={(e) => { e.stopPropagation(); navigate('/track'); }}>
                <Clock size={16} /> Track Existing Booking
              </button>
            </div>
          </div>

          {/* Owner Portal */}
          <div className="card" style={{ padding: '3.5rem 2.5rem', cursor: 'pointer', textAlign: 'center' }} onClick={() => navigate('/owner')}>
            <div style={{ background: 'var(--primary-glow)', color: 'var(--primary)', width: '70px', height: '70px', borderRadius: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '2.5rem', marginInline: 'auto', border: '1px solid rgba(129, 140, 248, 0.2)' }}>
              <Building2 size={32} />
            </div>
            <h2 style={{ fontSize: '2rem', marginBottom: '1rem', fontWeight: 800 }}>Owner Portal</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2.5rem', fontSize: '1rem' }}>Manage your workforce, reduce wait times, and wow your clients.</p>
            <button className="btn btn-outline" style={{ width: '100%', gap: '0.75rem' }}>
              Partner Dashboard <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {/* ── Footer Subtle ──────────────────────────────────────── */}
        <div style={{ marginTop: '6rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.5rem', opacity: 0.3 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.2em' }}>
            POWERED BY QELTO LYNE • 2026
          </div>
          <button 
            onClick={() => navigate('/qelto/master/login')}
            style={{ 
              background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', 
              fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.1em', opacity: 0.5 
            }}
          >
            PLATFORM GOVERNANCE
          </button>
        </div>
      </main>
    </div>
  );
}
