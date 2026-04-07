import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Building2, Search } from 'lucide-react';

export default function StoreSelection() {
  const navigate = useNavigate();
  const [experienceCenters, setExperienceCenters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    async function fetchExperienceCenters() {
      setLoading(true);
      try {
        const { data } = await api.from('branches').select({ status: 'approved' });
        setExperienceCenters(data || []);
      } catch (err) {
        console.error('Fetch Experience Centers Error:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchExperienceCenters();
  }, []);

  const filtered = experienceCenters.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.address?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="app-container">
      <header className="header">
        <div className="logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          <Building2 size={24} className="text-primary" />
          <span style={{ fontSize: '1.25rem', fontWeight: 900 }}>QELTO LYNE</span>
        </div>
      </header>
      <main className="main-content">
        <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 950, marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>Select Your Destination</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Enter an Elite Experience Studio to join the queue</p>
        </div>

        <div className="card" style={{ marginBottom: '2rem' }}>
          <div style={{ position: 'relative' }}>
            <Search size={20} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Search experience centers by name or location..." 
              className="input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: '3rem' }}
            />
          </div>
        </div>
        
        {loading ? (
          <p style={{ textAlign: 'center' }}>Loading Experience Centers...</p>
        ) : (
          <div className="grid">
            {filtered.length === 0 ? (
              <p style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--text-muted)' }}>
                No experience centers found match your search.
              </p>
            ) : (
              filtered.map((branch: any) => (
                <div key={branch.id} className="card hover-scale" onClick={() => navigate(`/book/${branch.slug}`)} style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '1px solid var(--glass-border)', background: 'var(--bg-card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ 
                      fontSize: '1.5rem', 
                      fontWeight: 950, 
                      color: '#6366f1', 
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      textShadow: '0 0 20px rgba(99, 102, 241, 0.3)'
                    }}>
                      {branch.name}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <div style={{ 
                        width: '10px', 
                        height: '10px', 
                        borderRadius: '50%', 
                        background: branch.is_open ? '#10b981' : '#ef4444',
                        boxShadow: branch.is_open ? '0 0 12px #10b981' : 'none',
                        transition: 'all 0.3s ease'
                      }}></div>
                      <span style={{ 
                        fontSize: '0.75rem', 
                        fontWeight: 900, 
                        color: branch.is_open ? '#10b981' : '#ef4444',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                      }}>
                        {branch.is_open ? 'Open Now' : 'Currently Closed'}
                      </span>
                    </div>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', flex: 1, lineHeight: 1.5 }}>{branch.address}</p>
                  
                  <button className="btn btn-primary btn-sm" style={{ width: 'fit-content', paddingInline: '1.5rem' }}>
                    Select Center
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
