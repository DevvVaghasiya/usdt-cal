import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import PnlPage from './pages/PnlPage';
import AnalysisPage from './pages/AnalysisPage';
import Navbar from './components/Navbar';
import { apiRequest } from './utils/api';

function ProtectedLayout({ user, onLogout, children }) {
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  return (
    <div className="app-shell">
      <Navbar user={user} onLogout={onLogout} />
      {children}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest('/api/auth/me')
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout and clear local session anyway
    }
    setUser(null);
  }

  if (checkingAuth) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Loading USDT Desk...</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/auth"
          element={
            user ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <AuthPage onAuthSuccess={setUser} />
            )
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedLayout user={user} onLogout={handleLogout}>
              <DashboardPage />
            </ProtectedLayout>
          }
        />
        <Route
          path="/pnl"
          element={
            <ProtectedLayout user={user} onLogout={handleLogout}>
              <PnlPage />
            </ProtectedLayout>
          }
        />
        <Route
          path="/analysis"
          element={
            <ProtectedLayout user={user} onLogout={handleLogout}>
              <AnalysisPage />
            </ProtectedLayout>
          }
        />
        <Route
          path="*"
          element={<Navigate to={user ? '/dashboard' : '/auth'} replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
