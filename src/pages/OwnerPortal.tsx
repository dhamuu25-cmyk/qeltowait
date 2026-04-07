import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, UserPlus, ArrowLeft, Building2 } from 'lucide-react';

export default function OwnerPortal() {
  const navigate = useNavigate();

  return (
    <div className="app-container">
      <header className="header">
        <button onClick={() => navigate('/')} className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ArrowLeft size={18} />
          <span>Back</span>
        </button>
        <div className="logo" style={{ margin: '0 auto', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Building2 size={24} className="text-primary" />
          <span style={{ fontSize: '1.25rem', fontWeight: 900 }}>QELTO</span>
        </div>
      </header>

      <main className="main-content">
        <h1 style={{ textAlign: 'center', marginBottom: '3rem', fontSize: '2.5rem', fontWeight: 900 }}>Business Engine</h1>
        
        <div className="grid" style={{ gridTemplateColumns: '1fr', gap: '1.5rem' }}>
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', cursor: 'pointer' }} onClick={() => navigate('/login')}>
            <div style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', padding: '1.25rem', borderRadius: '1rem' }}>
              <LayoutDashboard size={32} />
            </div>
            <div>
              <h3 style={{ marginBottom: '0.25rem' }}>Login to Dashboard</h3>
              <p style={{ color: 'var(--text-muted)' }}>Access your existing branches and manage your queue.</p>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', cursor: 'pointer' }} onClick={() => navigate('/enroll')}>
            <div style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--accent)', padding: '1.25rem', borderRadius: '1rem' }}>
              <UserPlus size={32} />
            </div>
            <div>
              <h3 style={{ marginBottom: '0.25rem' }}>Experience Center Enrollment</h3>
              <p style={{ color: 'var(--text-muted)' }}>Start your journey with us and register your premium brand.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
