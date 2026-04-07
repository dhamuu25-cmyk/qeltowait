import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { utils } from '../lib/api';

export default function ISTClock({ className = "" }: { className?: string }) {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(utils.getISTDate()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`badge btn-outline ${className}`} style={{ textTransform: 'none', background: 'rgba(255,255,255,0.03)' }}>
      <Clock size={16} style={{ marginRight: '0.4rem' }} />
      <span style={{ fontWeight: 800, letterSpacing: '0.02em', color: 'var(--primary)' }}>
        {utils.safeTime(currentTime)}
      </span>
      <span style={{ marginLeft: '0.3rem', fontSize: '0.65rem', opacity: 0.6, fontWeight: 900 }}>IST</span>
    </div>
  );
}
