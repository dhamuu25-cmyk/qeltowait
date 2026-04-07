import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { authStore } from './lib/api';

// Pages
import Landing from './pages/Landing';
import OwnerPortal from './pages/OwnerPortal';
import EnrollCompany from './pages/EnrollCompany';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import StoreSelection from './pages/StoreSelection';
import PublicBooking from './pages/PublicBooking';
import TrackBooking from './pages/TrackBooking';
import MasterLogin from './pages/MasterLogin';
import MasterDashboard from './pages/MasterDashboard';
import ErrorBoundary from './components/ErrorBoundary';

function App() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authStore.getSession().then(({ data: { session } }: { data: { session: any } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = authStore.onAuthStateChange((_event: any, session: any) => {
      setSession(session);
    });

    const handleStaleAuth = () => {
      authStore.signOut();
      setSession(null);
    };
    window.addEventListener('auth_stale', handleStaleAuth);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener('auth_stale', handleStaleAuth);
    };
  }, []);

  if (loading) return null;

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          {/* Entry Portal */}
          <Route path="/" element={<Landing />} />
          
          {/* Customer Flow */}
          <Route path="/book" element={<StoreSelection />} />
          <Route path="/book/:slug" element={<PublicBooking />} />
          <Route path="/track" element={<TrackBooking />} />
          <Route path="/track/:ref" element={<TrackBooking />} />
  
          {/* Owner Flow */}
          <Route path="/owner" element={<OwnerPortal />} />
          <Route path="/enroll" element={<EnrollCompany />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/dashboard" element={
            session ? <Dashboard /> : <Navigate to="/login" replace />
          } />

          {/* Master Admin Portal (Isolated) */}
          <Route path="/master/login" element={<MasterLogin />} />
          <Route path="/qelto/master/login" element={<MasterLogin />} />
          <Route path="/master/portal" element={<MasterDashboard />} />
          <Route path="/qelto/master/portal" element={<MasterDashboard />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
