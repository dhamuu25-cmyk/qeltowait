import { useEffect, useState, useMemo } from 'react';
import { api, socket, utils } from '../lib/api';

export interface Booking {
  id: string;
  booking_ref?: string;
  customer_name: string;
  customer_phone: string;
  type: 'walk_in' | 'appointment';
  status: 'waiting' | 'in_service' | 'completed' | 'cancelled' | 'delayed';
  token_number: number;
  created_at: string;
  updated_at?: string;
  scheduled_at?: string;
}



export function useQueue(branchId: string | undefined, capacity: number = 1, serviceDurationMins: number = 20) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [ticker, setTicker] = useState(0);

  const fetchBookings = async (id: string) => {
    const today = utils.getISTDateStr(0);
    const tomorrow = utils.getISTDateStr(1);

    try {
      // PERFORMANCE: Fetch only relevant dates via server-side filtering
      const res = await api.from('bookings').select({ 
        branch_id: id,
        startDate: `${today}T00:00:00.000Z`,
        endDate: `${tomorrow}T23:59:59.999Z`
      });
      const branchData = res?.data || [];
      setBookings(branchData);
    } catch (err) {
      console.error('Failed to fetch bookings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!branchId) {
      setBookings([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setBookings([]); // CRITICAL: Clear old branch data immediately
    fetchBookings(branchId);

    // Join branch room
    socket.emit('join_branch', branchId);

    // Socket.io real-time listener (scoped to this branch)
    const onUpdate = (data: any) => {
      if (data?.branchId && data.branchId !== branchId) return;
      fetchBookings(branchId);
    };
    socket.on('queue_update', onUpdate);

    const timer = setInterval(() => setTicker(t => t + 1), 30000);

    return () => {
      socket.off('queue_update', onUpdate);
      clearInterval(timer);
    };
  }, [branchId]);

  const todayStr = utils.getISTDateStr(0);
  const tomorrowStr = utils.getISTDateStr(1);

  const stats = useMemo(() => {
    const todayBookings = bookings.filter(b => {
      const cDate = utils.safeDate(b.created_at);
      const sDate = utils.safeDate(b.scheduled_at);
      return b.type === 'walk_in' ? cDate === todayStr : sDate === todayStr;
    });

    const tomorrowBookings = bookings.filter(b => {
      const sDate = utils.safeDate(b.scheduled_at);
      return b.type === 'appointment' && sDate === tomorrowStr;
    });

    const waitingWalkins  = todayBookings.filter(b => b.type === 'walk_in' && b.status === 'waiting');
    const waitingAppts    = todayBookings.filter(b => b.type === 'appointment' && b.status === 'waiting');
    const serving         = todayBookings.filter(b => b.status === 'in_service');
    const tomorrowAppts   = tomorrowBookings.filter(b => b.type === 'appointment' && b.status === 'waiting');

    // Expected service time in minutes per customer
    const EXPECTED_MINS = serviceDurationMins;

    // Calculate "Overflow Delay" from in-service customers
    // If someone has been serving for > EXPECTED_MINS, we add the difference to the queue
    let overflowDelay = 0;
    if (serving.length > 0) {
      const now = new Date();
      serving.forEach(b => {
        const startTime = new Date(b.updated_at || b.created_at);
        const elapsed = Math.floor((now.getTime() - startTime.getTime()) / 60000);
        if (elapsed > EXPECTED_MINS) {
          overflowDelay = Math.max(overflowDelay, elapsed - EXPECTED_MINS);
        }
      });
    }

    const calculateWaitFromList = (targetId: string) => {
      return utils.calculateWait(bookings || [], targetId, capacity);
    };

    const completedToday = todayBookings.filter(b => b.status === 'completed').length;

    return {
      waitingWalkins,
      waitingAppts,
      serving,
      tomorrowAppts,
      waitingCount:      waitingWalkins.length,
      appointmentsCount: waitingAppts.length,
      tomorrowCount:     tomorrowAppts.length,
      servingCount:      serving.length,
      completedToday,
      ticker,
      overflowDelay,
      // Pre-calculated for performance
      firstWait: waitingWalkins[0] ? calculateWaitFromList(waitingWalkins[0].id) : 0,
      firstBookingRef: waitingWalkins[0]?.booking_ref
    };
  }, [bookings, ticker, todayStr, tomorrowStr]);

  return {
    bookings,
    stats,
    loading,
    refresh: () => branchId && fetchBookings(branchId),
    todayStr,
    tomorrowStr,
  };
}
