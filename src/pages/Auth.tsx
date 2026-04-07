import React, { useEffect, useState } from 'react';
import { authStore } from '../lib/api';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Building2 } from 'lucide-react';

export default function Auth() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    authStore.getSession().then(({ data: { session } }: { data: { session: any } }) => {
      if (session) navigate('/dashboard');
    });
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data, error } = await authStore.signInWithPassword({
        email: form.email,
        password: form.password,
      });
      if (error) throw error;
      if (data.session) {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header className="header" style={{ position: 'relative' }}>
        <button onClick={() => navigate('/owner')} className="btn btn-outline btn-icon" style={{ position: 'absolute', left: '2rem' }}>
          <ArrowLeft size={18} />
        </button>
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
          <div style={{
            width: '64px', height: '64px', background: 'var(--primary-glow)', borderRadius: '20px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', marginInline: 'auto', marginBottom: '1.5rem',
            border: '1px solid rgba(129, 140, 248, 0.2)'
          }}>
            <Building2 size={32} className="text-primary" />
          </div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '0.5rem' }}>Partner Portal</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Enter the portal to manage your experience center</p>
        </div>
      </header>
      <main className="main-content" style={{ maxWidth: '400px', margin: '50px auto' }}>
        {errorMsg && (
          <div className="card" style={{ textAlign: 'center', padding: '1rem', border: '1px solid var(--danger)', marginBottom: '1.5rem', color: 'var(--danger)', background: 'rgba(239,68,68,0.05)' }}>
            {errorMsg}
          </div>
        )}
        <div className="card">
          <h2 style={{ textAlign: 'center', marginBottom: '2rem' }}>Login to Your Dashboard</h2>
          <form onSubmit={handleLogin}>
            <div style={{ marginBottom: '1rem' }}>
              <label>Email Address</label>
              <input required type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="owner@example.com" />
            </div>
            <div style={{ marginBottom: '2rem' }}>
              <label>Password</label>
              <input required type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} placeholder="••••••••" />
            </div>
            <button className="btn btn-primary btn-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  <span>Logging in...</span>
                </>
              ) : (
                'Login'
              )}
            </button>
          </form>
          <p style={{ marginTop: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Don't have a corporate account? <span onClick={() => navigate('/enroll')} style={{ color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}>Enroll here</span>
          </p>
        </div>
      </main>

      {/* Contact Footer */}
      <footer style={{
        marginTop: 'auto', padding: '2rem 1rem', textAlign: 'center',
        borderTop: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.01)',
        fontSize: '0.8rem', color: 'var(--text-dim)'
      }}>
        <p style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Need help? Contact Us</p>
        <p>Email: <a href="mailto:info@qelto.in" style={{ color: 'var(--primary)', textDecoration: 'none' }}>info@qelto.in</a></p>
        <p>Phone: <a href="tel:9847462801" style={{ color: 'var(--primary)', textDecoration: 'none' }}>+91 9847462801</a></p>
      </footer>
    </div>
  );
}
