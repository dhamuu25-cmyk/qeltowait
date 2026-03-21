import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Lock, User, Loader2, ArrowLeft } from 'lucide-react';

const MASTER_KEY_STORAGE = 'qelto_master_token';

export default function MasterLogin() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({ username: '', password: '' });

  useEffect(() => {
    if (localStorage.getItem(MASTER_KEY_STORAGE)) {
      navigate('/qelto/master/portal');
    }
  }, [navigate]);

  const handleMasterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/master/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Identity verification failed');

      localStorage.setItem(MASTER_KEY_STORAGE, data.token);
      navigate('/qelto/master/portal');
    } catch (err: any) {
      setErrorMsg('Access denied. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container" style={{ background: 'radial-gradient(circle at top, #1e293b 0%, #0f172a 100%)' }}>
      <main className="main-content" style={{ maxWidth: '400px', margin: 'auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
            <div style={{ 
                width: '80px', height: '80px', borderRadius: '1.5rem', 
                background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 1.5rem', color: '#ef4444'
            }}>
                <ShieldAlert size={40} />
            </div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 900, marginBottom: '0.5rem' }}>Master Gateway</h1>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.875rem' }}>Restricted access for Qelto Lyne Platform Owner</p>
        </div>

        <div className="card" style={{ border: '1px solid rgba(239, 68, 68, 0.1)' }}>
            <form onSubmit={handleMasterLogin}>
                <div style={{ marginBottom: '1.25rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'block' }}>Master Username</label>
                    <div style={{ position: 'relative' }}>
                        <User size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                        <input 
                            required 
                            type="text" 
                            style={{ paddingLeft: '2.75rem', background: 'rgba(0,0,0,0.2)' }}
                            value={form.username}
                            onChange={e => setForm({...form, username: e.target.value})}
                            placeholder="Identify yourself..."
                        />
                    </div>
                </div>

                <div style={{ marginBottom: '2rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'block' }}>Master Password</label>
                    <div style={{ position: 'relative' }}>
                        <Lock size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                        <input 
                            required 
                            type="password" 
                            style={{ paddingLeft: '2.75rem', background: 'rgba(0,0,0,0.2)' }}
                            value={form.password}
                            onChange={e => setForm({...form, password: e.target.value})}
                            placeholder="••••••••••••"
                        />
                    </div>
                </div>

                {errorMsg && (
                    <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '0.8rem', textAlign: 'center', marginBottom: '1.5rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                        {errorMsg}
                    </div>
                )}

                <button className="btn btn-primary btn-full" disabled={loading} style={{ background: '#ef4444', height: '3.5rem' }}>
                    {loading ? <Loader2 className="animate-spin" /> : 'AUTHORIZE ACCESS'}
                </button>
            </form>
        </div>

        <button 
            onClick={() => navigate('/')} 
            className="btn btn-outline btn-full" 
            style={{ marginTop: '2rem', border: 'none', background: 'transparent', opacity: 0.4 }}
        >
            <ArrowLeft size={16} /> Return to Public Site
        </button>
      </main>
    </div>
  );
}
