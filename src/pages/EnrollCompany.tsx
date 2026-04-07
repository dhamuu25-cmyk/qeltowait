import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authStore } from '../lib/api';
import { 
  Scissors, 
  ArrowLeft, 
  CheckCircle,
  Loader2
} from 'lucide-react';

export default function EnrollCompany() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ 
    companyName: '', 
    email: '', 
    password: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: ''
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Safety check: Company Name
    if (form.companyName.length < 3 || form.companyName.length > 100) {
      setErrorMsg('Company name must be between 3 and 100 characters.');
      return;
      return;
    }

    setLoading(true);

    try {
      // 1. Sign up user, which automatically creates the company and profile in the backend
      const { data: authData, error: authError } = await authStore.signUp({
        email: form.email,
        password: form.password,
        companyName: form.companyName,
        ownerName: form.ownerName,
        ownerPhone: form.ownerPhone,
        ownerEmail: form.ownerEmail || form.email
      });

      if (authError) throw authError;

      if (authData?.user) {
        setSuccess(true);
      }
    } catch (err: any) {
      console.error('Enrollment Error:', err);
      setErrorMsg(err.message || 'Enrollment failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="app-container" style={{ justifyContent: 'center' }}>
        <div className="card" style={{ maxWidth: '450px', width: '100%', textAlign: 'center', padding: '3rem' }}>
          <CheckCircle size={64} color="var(--accent)" style={{ marginBottom: '1.5rem', marginInline: 'auto' }} />
          <h2 style={{ marginBottom: '1rem' }}>Registration Received!</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
            Thank you for registering with QELTO LYNE. Your enrollment is currently <strong>PENDING APPROVAL</strong> by the platform master admin. 
            <br /><br />
            You will be able to log in once your account has been verified.
          </p>
          <button className="btn btn-primary btn-full" onClick={() => navigate('/login')}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="header">
        <button onClick={() => navigate('/owner')} className="btn btn-outline">
          <ArrowLeft size={18} />
          <span>Back</span>
        </button>
        <div className="logo" style={{ margin: '0 auto' }}>
          <Scissors size={28} />
          <span>QELTO LYNE Partner</span>
        </div>
      </header>

      <main className="main-content" style={{ maxWidth: '500px', display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBlock: '2rem' }}>
        <div className="card">
          <h2 style={{ marginBottom: '0.5rem', textAlign: 'center' }}>Register Your Business</h2>
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.9rem' }}>
            Secure your spot in the ecosystem. Enrollments require master approval.
          </p>

          <form onSubmit={handleEnroll}>
            <div className="grid-2-col" style={{ marginBottom: '1rem' }}>
              <div>
                <label>Owner Full Name</label>
                <input required value={form.ownerName} onChange={e => setForm({...form, ownerName: e.target.value})} placeholder="John Doe" />
              </div>
              <div>
                <label>Owner Phone</label>
                <input required value={form.ownerPhone} onChange={e => setForm({...form, ownerPhone: e.target.value})} placeholder="+91 ..." />
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label>Business / Company Name</label>
              <input required value={form.companyName} onChange={e => setForm({...form, companyName: e.target.value})} placeholder="e.g. Modern Hair Experts" />
            </div>

            <div style={{ borderTop: '1px solid var(--border)', marginBlock: '1.5rem', paddingTop: '1.5rem' }}>
              <p style={{ fontWeight: 600, marginBottom: '1rem', fontSize: '0.9rem', color: 'var(--accent)' }}>Login Credentials</p>
              
              <div style={{ marginBottom: '1rem' }}>
                <label>Admin Email (For Login)</label>
                <input required type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="admin@business.com" />
              </div>
              <div style={{ marginBottom: '2rem' }}>
                <label>Secure Password</label>
                <input required type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} placeholder="••••••••" minLength={6} />
              </div>
            </div>
            
            <button className="btn btn-primary btn-full" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : 'Submit for Approval'}
            </button>
          </form>
          <p style={{ marginTop: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Already have an account? <span onClick={() => navigate('/login')} style={{ color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}>Login here</span>
          </p>
        </div>
      </main>
    </div>
  );
}
