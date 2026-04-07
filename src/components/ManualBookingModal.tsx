import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ManualBookingModalProps {
  isOpen: boolean;
  selectedBranchId?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  newBooking: { type: 'walk_in' | 'appointment'; name: string; phone: string; scheduled_at: string };
  setNewBooking: React.Dispatch<React.SetStateAction<{ type: 'walk_in' | 'appointment'; name: string; phone: string; scheduled_at: string }>>;
  isSubmittingBooking: boolean;
}

const ManualBookingModal: React.FC<ManualBookingModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  newBooking,
  setNewBooking,
  isSubmittingBooking
}) => {
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1001, backdropFilter: 'blur(10px)' }}>
      <div className="card" style={{ width: '90%', maxWidth: '400px', padding: '2rem' }}>
        <h2 style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
          {newBooking.type === 'walk_in' ? 'Manual Walk-in' : 'New Appointment'}
        </h2>
        <form onSubmit={onSubmit}>
          <div style={{ marginBottom: '1rem' }}>
            <label>Customer Name</label>
            <input required value={newBooking.name} onChange={e => setNewBooking({ ...newBooking, name: e.target.value })} placeholder="Full Name" />
          </div>
          <div style={{ marginBottom: '1rem' }}>
            <label>Phone Number</label>
            <input required value={newBooking.phone} onChange={e => setNewBooking({ ...newBooking, phone: e.target.value })} placeholder="10-digit mobile" />
          </div>
          {newBooking.type === 'appointment' && (
            <div style={{ marginBottom: '1rem' }}>
              <label>Schedule At</label>
              <input required type="datetime-local" 
                min={(new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + 2 * 60 * 60 * 1000)).toISOString().slice(0, 16)}
                value={newBooking.scheduled_at} onChange={e => setNewBooking({ ...newBooking, scheduled_at: e.target.value })} />
            </div>
          )}
          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
            <button type="button" className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={isSubmittingBooking}>
              {isSubmittingBooking ? <Loader2 className="animate-spin" size={18} /> : 'Confirm & Notify'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ManualBookingModal;
