import { Users, Clock, Scissors } from 'lucide-react';

interface QueueStatsProps {
  waiting: number;
  estWait: number;
  serving: number;
}

export default function QueueStats({ waiting, estWait, serving }: QueueStatsProps) {
  return (
    <div className="stats-grid animate-in" style={{ marginBottom: '2.5rem' }}>
      <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '0.5rem' }}>
           <Users size={20} className="text-muted" />
        </div>
        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-dim)', letterSpacing: '0.1em' }}>WAITING</span>
        <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-main)', lineHeight: 1 }}>{waiting}</span>
      </div>

      <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--primary-glow)', background: 'rgba(99,102,241,0.05)' }}>
        <div style={{ background: 'var(--primary-glow)', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '0.5rem', color: 'var(--primary)' }}>
           <Clock size={20} />
        </div>
        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '0.1em' }}>EST. WAIT</span>
        <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--primary)', lineHeight: 1 }}>{estWait}<span style={{ fontSize: '0.9rem', opacity: 0.7, marginLeft: '4px' }}>min</span></span>
      </div>

      <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '0.5rem' }}>
           <Scissors size={20} className="text-muted" />
        </div>
        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-dim)', letterSpacing: '0.1em' }}>SERVING</span>
        <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-main)', lineHeight: 1 }}>{serving}</span>
      </div>
    </div>
  );
}
