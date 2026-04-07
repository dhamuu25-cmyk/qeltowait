import { io } from 'socket.io-client';

const API_URL = '/api';

export const socket = io();

// Generic Fetch Wrapper
const fetchAPI = async (endpoint: string, options: RequestInit = {}) => {
  try {
    const sessionStr = localStorage.getItem('api_session');
    const session = sessionStr ? JSON.parse(sessionStr) : null;
    const token = session?.token;


    const res = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: { 
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...options.headers 
      },
    });

    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          if (data.error?.toLowerCase().includes('token') || data.error?.toLowerCase().includes('access')) {
            localStorage.removeItem('api_session');
            // Allow app to handle redirect or page refresh to drop out of authenticated state
            window.dispatchEvent(new Event('auth_stale'));
          }
        }
        throw new Error(data.error || `Server error: ${res.status}`);
      }
      return data;
    } else {
      const text = await res.text();
      console.error('Non-JSON response (likely 404 HTML):', text.substring(0, 200));
      throw new Error(`Server returned non-JSON response (${res.status}). This often means the backend is not running or the URL is incorrect.`);
    }
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      throw new Error('Could not connect to the server. Please ensure the backend is running (npm run dev).');
    }
    throw err;
  }
};

const AUTH_KEY = 'api_session';
const authListeners = new Set<(event: string, session: any) => void>();

// Custom Auth Store simulation 
// (In a real app, this goes to Context, but we use LocalStorage for simplicity to match previous behavior)
export const authStore = {
  onAuthStateChange: (callback: (event: string, session: any) => void) => {
    authListeners.add(callback);
    return {
      data: {
        subscription: {
          unsubscribe: () => { authListeners.delete(callback); }
        }
      }
    };
  },
  getSession: async () => {
    const sessionStr = localStorage.getItem(AUTH_KEY);
    if (!sessionStr) return { data: { session: null } };
    try {
      const session = JSON.parse(sessionStr);
      // If token is missing, consider the session stale/invalid for the new secure API
      if (!session.token) {
        localStorage.removeItem(AUTH_KEY);
        return { data: { session: null } };
      }
      return { data: { session } };
    } catch (e) {
      localStorage.removeItem(AUTH_KEY);
      return { data: { session: null } };
    }
  },
  signInWithPassword: async ({ email, password }: any) => {
    try {
      const { user, token } = await fetchAPI('/auth/login', {
        method: 'POST', body: JSON.stringify({ email, password })
      });
      const session = { user, token };
      localStorage.setItem(AUTH_KEY, JSON.stringify(session));
      authListeners.forEach(cb => cb('SIGNED_IN', session));
      return { data: { user, session }, error: null };
    } catch (error: any) {
      return { data: { user: null, session: null }, error };
    }
  },
  signUp: async ({ email, password, companyName, ownerName, ownerPhone, ownerEmail }: any) => {
    try {
      const { user, token } = await fetchAPI('/auth/register', {
        method: 'POST', body: JSON.stringify({ 
          email, 
          password, 
          companyName,
          ownerName,
          ownerPhone,
          ownerEmail
        })
      });
      const session = { user, token };
      localStorage.setItem(AUTH_KEY, JSON.stringify(session));
      authListeners.forEach(cb => cb('SIGNED_IN', session));
      return { data: { user, session }, error: null };
    } catch (error: any) {
      return { data: null, error };
    }
  },
  signOut: async () => {
    localStorage.removeItem(AUTH_KEY);
    authListeners.forEach(cb => cb('SIGNED_OUT', null));
  }
};

// Custom Table Wrapper matching Supabase syntax to minimize refactoring
export const api = {
  from: (table: string) => ({
    select: async (query?: Record<string, string>) => {
      const params = query ? '?' + new URLSearchParams(query).toString() : '';
      return fetchAPI(`/${table}${params}`);
    },
    insert: async (data: any) => {
      const payload = Array.isArray(data) ? data[0] : data;
      return fetchAPI(`/${table}`, { method: 'POST', body: JSON.stringify(payload) });
    },
    update: async (id: string, data: any) => {
      return fetchAPI(`/${table}/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    delete: async (id: string) => fetchAPI(`/${table}/${id}`, { method: 'DELETE' }),
    search: async (query: Record<string, string>) => {
      const params = '?' + new URLSearchParams(query).toString();
      return fetchAPI(`/${table}/search${params}`);
    }
  }),
  track: async (ref: string) => fetchAPI(`/bookings/track/${ref}`),
  get: async (endpoint: string, params?: Record<string, string>) => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return fetchAPI(`${endpoint}${query}`);
  }
};

export const utils = {
  sanitizeSlug: (slug: string) => slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/\s+/g, '-'),
  isValidPhone: (phone: string) => phone.replace(/\D/g, '').length >= 10,
  safeDate: (iso: any) => {
      if (!iso) return 'N/A';
      try {
          const d = typeof iso === 'string' && !iso.includes('T') ? new Date(iso + 'T00:00:00Z') : new Date(iso);
          if (isNaN(d.getTime())) return 'N/A';
          return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      } catch (e) { return 'N/A'; }
  },
  safeTime: (iso: any) => {
      if (!iso) return 'N/A';
      try {
          const d = new Date(iso);
          if (isNaN(d.getTime())) return 'N/A';
          return d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      } catch (e) { return 'N/A'; }
  },
  getISTDate: () => {
      const d = new Date();
      return new Date(d.toLocaleString("en-US", {timeZone: "Asia/Kolkata"}));
  },
  getISTDateStr: (offset = 0) => {
      const d = utils.getISTDate();
      d.setDate(d.getDate() + offset);
      // Format as YYYY-MM-DD manually to be safe on all systems
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
  },
  calculateWait: (bookings: any[], targetId: string, capacity: number, serviceDurationMins: number = 20) => {
      const EXPECTED_MINS = serviceDurationMins;
      const waiting = bookings.filter(b => b.status === 'waiting' && b.type === 'walk_in');
      const serving = bookings.filter(b => b.status === 'in_service');
      
      const targetIdx = waiting.findIndex(b => b.id === targetId);
      if (targetIdx === -1) return 0;
      
      const pos = targetIdx + 1;
      const batch = Math.ceil(pos / capacity);
      let waitMins = batch * EXPECTED_MINS;
      
      const now = new Date();

      // Subtract progress for the first batch
      if (batch === 1 && serving.length > 0) {
          const progresses = serving.map(b => {
            const start = new Date(b.updated_at || b.created_at);
            return Math.floor((now.getTime() - start.getTime()) / 60000);
          });
          const maxProgress = Math.min(EXPECTED_MINS - 1, Math.max(0, ...progresses));
          waitMins -= maxProgress;
      }
      
      // Add overflow delay if any current session is exceeding EXPECTED_MINS
      let overflowDelay = 0;
      serving.forEach(b => {
        const startTime = new Date(b.updated_at || b.created_at);
        const elapsed = Math.floor((now.getTime() - startTime.getTime()) / 60000);
        if (elapsed > EXPECTED_MINS) {
          overflowDelay = Math.max(overflowDelay, elapsed - EXPECTED_MINS);
        }
      });

      return Math.max(1, waitMins + overflowDelay);
  }
};
