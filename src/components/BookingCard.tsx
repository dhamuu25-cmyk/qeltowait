import React, { useState } from 'react';
import { Clock, MessageSquare, X, AlertTriangle } from 'lucide-react';
import { utils } from '../lib/api';
import type { Booking } from '../hooks/useQueue';

export interface BookingCardProps {
  booking: Booking;
  capacity: number;
  servingCount: number;
  allBookings: Booking[];
  serviceDurationMins?: number;
  onStatus: (id: string, status: string, booking?: Booking) => void;
  onWhatsApp: (booking: Booking) => void;
  onDelete: (id: string) => void;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  waiting:    { label: 'WAITING',  color: 'var(--text-dim)' },
  in_service: { label: 'SERVING',  color: 'var(--accent)' },
  delayed:    { label: 'DELAYED',  color: 'var(--warning)' },
  completed:  { label: 'DONE',     color: 'var(--primary)' },
  cancelled:  { label: 'CANCEL',   color: 'var(--danger)' },
};

const BookingCard = React.memo(function BookingCard({
  booking, capacity, servingCount, allBookings, serviceDurationMins = 20,
  onStatus, onWhatsApp, onDelete,
}: BookingCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const waitMins   = booking.status === 'waiting' ? utils.calculateWait(allBookings, booking.id, capacity, serviceDurationMins) : null;
  const statusMeta = STATUS_LABELS[booking.status] ?? STATUS_LABELS.waiting;
  const chairsFull = servingCount >= capacity;

  const handleDeleteClick = () => setConfirmDelete(true);
  const handleDeleteConfirm = () => { setConfirmDelete(false); onDelete(booking.id); };
  const handleDeleteCancel  = () => setConfirmDelete(false);

  if (confirmDelete) {
    return (
      <div className="card" style={{ background:'rgba(239,68,68,0.06)', border:'1px solid var(--danger)', marginBottom:'0.75rem', padding:'1rem' }}>
        <div style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'0.75rem' }}>
          <AlertTriangle size={16} style={{ color:'var(--danger)', flexShrink:0 }} />
          <span style={{ fontSize:'0.85rem', fontWeight:700 }}>Cancel booking for <strong>{booking.customer_name}</strong>?</span>
        </div>
        <div style={{ display:'flex', gap:'0.5rem' }}>
          <button className="btn btn-outline btn-sm" style={{ flex:1, justifyContent:'center' }} onClick={handleDeleteCancel}>Keep</button>
          <button className="btn btn-sm" style={{ flex:1, justifyContent:'center', background:'var(--danger)', color:'#fff', border:'none' }} onClick={handleDeleteConfirm}>Yes, Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`card status-${booking.status}`} style={{ background:'rgba(255,255,255,0.02)', marginBottom:'0.75rem', padding:'0.9rem 1rem' }}>
      {/* Row 1: Identity */}
      <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginBottom:'0.75rem' }}>
        <div style={{ minWidth:'36px', height:'36px', borderRadius:'50%', background:'var(--bg-main)', display:'flex', justifyContent:'center', alignItems:'center', fontWeight:900, fontSize:'0.75rem', color:'var(--primary)', border:'1px solid var(--border)', flexShrink:0 }}>
          #{booking.token_number}
        </div>
        <div style={{ minWidth:0, flex:1 }}>
          <div style={{ fontWeight:800, fontSize:'0.95rem', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{booking.customer_name}</div>
          <div style={{ fontSize:'0.65rem', color:'var(--text-muted)', marginTop:'2px', display:'flex', alignItems:'center', gap:'0.4rem', flexWrap:'wrap' }}>
            {booking.type === 'appointment'
              ? <><Clock size={10} style={{ verticalAlign:'middle', marginRight:3 }} />{utils.safeTime(booking.scheduled_at)}</>
              : <>Joined {utils.safeTime(booking.created_at)}</>}
            {booking.booking_ref && (
              <span style={{ fontFamily:'monospace', fontWeight:700, fontSize:'0.6rem', background:'rgba(16,185,129,0.12)', color:'var(--accent)', border:'1px solid rgba(16,185,129,0.3)', borderRadius:'4px', padding:'1px 5px', letterSpacing:'0.08em' }}>
                #{booking.booking_ref}
              </span>
            )}
          </div>
        </div>
        <span style={{ fontSize:'0.6rem', fontWeight:800, letterSpacing:'0.05em', padding:'2px 6px', borderRadius:'999px', border:`1px solid ${statusMeta.color}`, color:statusMeta.color, whiteSpace:'nowrap', flexShrink:0 }}>
          {statusMeta.label}
        </span>
      </div>

      {/* Row 2: Wait + Actions */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ fontSize:'0.7rem', color:'var(--primary)', fontWeight:600 }}>
          {waitMins !== null ? `⏱ Est. wait: ${waitMins}m` : ''}
        </div>
        <div style={{ display:'flex', gap:'0.4rem', flexShrink:0 }}>
          {booking.status === 'in_service' ? (
            <button className="btn btn-outline btn-sm" style={{ color:'var(--accent)', borderColor:'var(--accent)' }} onClick={() => onStatus(booking.id, 'completed', booking)}>DONE</button>
          ) : (
            <button className="btn btn-primary btn-sm" disabled={chairsFull} title={chairsFull ? `All ${capacity} chair(s) occupied` : undefined} style={chairsFull ? { opacity:0.45, cursor:'not-allowed' } : {}} onClick={() => !chairsFull && onStatus(booking.id, 'in_service')}>
              {chairsFull ? 'FULL' : booking.type === 'appointment' ? 'START' : 'SERVE'}
            </button>
          )}
          <button className="btn btn-outline btn-icon" onClick={() => onWhatsApp(booking)} title="Notify via WhatsApp"><MessageSquare size={13} /></button>
          <button className="btn btn-outline btn-icon" style={{ color:'var(--danger)' }} onClick={handleDeleteClick} title="Cancel booking"><X size={13} /></button>
        </div>
      </div>
    </div>
  );
});

export default BookingCard;
