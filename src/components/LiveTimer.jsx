import { useState, useEffect } from 'react';

export default function LiveTimer({ createdAt, shelfLifeHours, isDelivered }) {
  const [timeLeft, setTimeLeft] = useState('');
  const [isExpired, setIsExpired] = useState(false);
  const [urgencyColor, setUrgencyColor] = useState('var(--primary)');

  useEffect(() => {
    if (isDelivered) return;
    
    const calculateTime = () => {
      // If createdAt is missing (e.g. just posted), assume it's brand new
      const effectiveCreatedAt = createdAt || new Date().toISOString();
      
      const startStr = effectiveCreatedAt.endsWith('Z') ? effectiveCreatedAt : effectiveCreatedAt + 'Z';
      const startDate = new Date(startStr);
      const start = isNaN(startDate.getTime()) ? new Date().getTime() : startDate.getTime();

      const shelfHours = (shelfLifeHours && shelfLifeHours > 0) ? shelfLifeHours : 12;
      const expiry = start + (shelfHours * 60 * 60 * 1000);
      const now = new Date().getTime();
      const diff = expiry - now;

      if (diff <= 0) {
        setTimeLeft('EXPIRED');
        setIsExpired(true);
        setUrgencyColor('#ef4444');
        return;
      }

      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft(`${h}h ${m}m ${s}s`);
      
      if (h < 1) setUrgencyColor('#ef4444');
      else if (h < 3) setUrgencyColor('#f97316');
      else setUrgencyColor('#10b981');
    };

    calculateTime();
    const timer = setInterval(calculateTime, 1000);
    return () => clearInterval(timer);
  }, [createdAt, shelfLifeHours, isDelivered]);

  if (isDelivered) {
    return (
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: '0.5rem', 
        background: 'rgba(16, 185, 129, 0.1)', 
        padding: '0.4rem 0.8rem', 
        borderRadius: '2rem',
        border: '1px solid #10b981',
        color: '#10b981',
        fontSize: '0.75rem',
        fontWeight: 800
      }}>
        <span style={{ fontSize: '1rem' }}>✅</span>
        <span>SUCCESSFULLY SERVED</span>
      </div>
    );
  }

  return (
    <div style={{ 
      display: 'flex', 
      alignItems: 'center', 
      gap: '0.5rem', 
      background: 'rgba(0,0,0,0.05)', 
      padding: '0.4rem 0.8rem', 
      borderRadius: '2rem',
      border: `1px solid ${urgencyColor}`,
      color: urgencyColor,
      fontSize: '0.75rem',
      fontWeight: 800,
      fontFamily: 'monospace'
    }}>
      <span style={{ fontSize: '1rem' }}>{isExpired ? '⌛' : '⏳'}</span>
      <span>{isExpired ? 'EXPIRED' : `EXPIRES IN: ${timeLeft}`}</span>
    </div>
  );
}
