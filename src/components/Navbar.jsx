import React from 'react';
import { NavLink } from 'react-router-dom';
import { BarChart3, Calculator, History, LogOut } from 'lucide-react';

export default function Navbar({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <div className="brand-mini">
            <div className="brand-icon sm">
              <Calculator size={18} />
            </div>
            <span>USDT Desk</span>
          </div>

          <nav className="nav-links" aria-label="Main navigation">
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Calculator size={16} />
              Dashboard
            </NavLink>
            <NavLink
              to="/pnl"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <History size={16} />
              PnL
            </NavLink>
            <NavLink
              to="/analysis"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <BarChart3 size={16} />
              Analysis
            </NavLink>
          </nav>
        </div>

        <div className="topbar-right">
          <div className="user-pill" title={user?.email}>
            <span className="user-dot" />
            <span>{user?.username || user?.email}</span>
          </div>
          <button type="button" className="btn-ghost" onClick={onLogout}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
