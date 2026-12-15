import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildMonthCalendar,
  formatCompactUsdt,
  getPeriodSummary,
  toLocalDateKey,
} from '../../shared/analysis';
import { apiRequest, formatDateTime, formatNumber, formatUsdt } from '../utils/api';

const TABS = [
  { id: 'day', label: "Today's" },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

const WEEKDAY_HEADERS = ['S', 'M', 'T', 'W', 'TH', 'F', 'S'];

export default function AnalysisPage() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('day');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [showFilters, setShowFilters] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState('ALL');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest('/api/entries')
      .then((data) => {
        setEntries(data.entries || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filteredEntries = useMemo(() => {
    if (paymentFilter === 'ALL') return entries;
    return entries.filter(
      (entry) => (entry.paymentType || '').toUpperCase() === paymentFilter
    );
  }, [entries, paymentFilter]);

  const periodSummary = useMemo(
    () => getPeriodSummary(filteredEntries, activeTab, anchorDate),
    [filteredEntries, activeTab, anchorDate]
  );

  const calendar = useMemo(
    () => buildMonthCalendar(filteredEntries, anchorDate),
    [filteredEntries, anchorDate]
  );

  const selectedDateKey = useMemo(() => toLocalDateKey(anchorDate), [anchorDate]);

  function shiftAnchor(direction) {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (activeTab === 'day') {
        next.setDate(next.getDate() + direction);
      } else if (activeTab === 'week') {
        next.setDate(next.getDate() + direction * 7);
      } else if (activeTab === 'month') {
        next.setMonth(next.getMonth() + direction);
      } else {
        next.setFullYear(next.getFullYear() + direction);
      }
      return next;
    });
  }

  function handleJumpToToday() {
    setAnchorDate(new Date());
  }

  function handleDayClick(day) {
    setAnchorDate(new Date(day.date));
    setActiveTab('day');
  }

  const isPositive = periodSummary.profitUsdt >= 0;
  const isEstInrPositive = periodSummary.estInrProfit >= 0;

  return (
    <main className="page-container historical-pnl-page">
      <div className="hpnl-shell">
        {/* Top App-style Header */}
        <header className="hpnl-topbar">
          <div className="hpnl-topbar-left">
            <Link to="/dashboard" className="hpnl-back-btn" aria-label="Back to dashboard">
              <ArrowLeft size={20} />
            </Link>
            <h1>Historical P&amp;L - USDT</h1>
          </div>

          <div className="hpnl-topbar-actions">
            <button
              type="button"
              className="hpnl-circle-btn"
              onClick={handleJumpToToday}
              title="Jump to Today"
              aria-label="Jump to Today"
            >
              <Calendar size={17} />
            </button>
            <button
              type="button"
              className={`hpnl-circle-btn ${
                showFilters || paymentFilter !== 'ALL' ? 'active' : ''
              }`}
              onClick={() => setShowFilters((prev) => !prev)}
              title="Filter by payment type"
              aria-label="Filter by payment type"
            >
              <SlidersHorizontal size={17} />
            </button>
          </div>
        </header>

        {showFilters && (
          <div className="hpnl-filter-bar">
            <span className="hpnl-filter-label">Payment Type:</span>
            <div className="hpnl-filter-pills">
              {['ALL', 'UPI', 'CDM'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`hpnl-filter-pill ${paymentFilter === type ? 'active' : ''}`}
                  onClick={() => setPaymentFilter(type)}
                >
                  {type === 'ALL' ? 'All Deals' : type}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Period Tabs */}
        <nav className="hpnl-tabs" aria-label="P&L timeframe">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`hpnl-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Date Stepper */}
        <div className="hpnl-date-nav">
          <button
            type="button"
            className="hpnl-nav-arrow"
            onClick={() => shiftAnchor(-1)}
            aria-label="Previous period"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="hpnl-date-label">{periodSummary.label}</span>
          <button
            type="button"
            className="hpnl-nav-arrow"
            onClick={() => shiftAnchor(1)}
            aria-label="Next period"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {error && <div className="alert-error mb-16">{error}</div>}

        {loading ? (
          <div className="hpnl-card">
            <div className="empty-state">Loading Historical P&amp;L...</div>
          </div>
        ) : (
          <>
            {/* Total Returns Card */}
            <section className="hpnl-section-frame">
              <div className={`hpnl-returns-card ${isPositive ? 'pos' : 'neg'}`}>
                <div className="hpnl-returns-top">
                  <span className="hpnl-returns-label">Total returns</span>
                  <strong className={`hpnl-returns-value mono ${isPositive ? 'pos' : 'neg'}`}>
                    {isPositive ? '+' : ''}
                    {formatUsdt(periodSummary.profitUsdt)} USDT
                  </strong>
                </div>

                <div className="hpnl-returns-divider" />

                <div className="hpnl-returns-subgrid">
                  <div className="hpnl-returns-subitem">
                    <span className="hpnl-sub-label">Est. INR Returns</span>
                    <strong className={`hpnl-sub-value mono ${isEstInrPositive ? 'pos' : 'neg'}`}>
                      {isEstInrPositive ? '+' : '-'}₹
                      {formatNumber(Math.abs(periodSummary.estInrProfit), 2)}
                    </strong>
                  </div>

                  <div className="hpnl-returns-subitem right">
                    <span className="hpnl-sub-label">
                      Buy Volume ({periodSummary.trades}{' '}
                      {periodSummary.trades === 1 ? 'deal' : 'deals'})
                    </span>
                    <strong className="hpnl-sub-value mono">
                      ₹{formatNumber(periodSummary.buyInr, 2)}
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            {/* Daily Breakdown Calendar */}
            <section className="hpnl-section-frame">
              <div className="hpnl-calendar-card">
                <div className="hpnl-calendar-header">
                  <h2>Daily breakdown</h2>
                  <span className="hpnl-calendar-month">{calendar.monthLabel}</span>
                </div>

                <div className="hpnl-weekdays">
                  {WEEKDAY_HEADERS.map((label) => (
                    <span key={label} className="hpnl-weekday">
                      {label}
                    </span>
                  ))}
                </div>

                <div className="hpnl-calendar-grid">
                  {Array.from({ length: calendar.leadingEmpty }).map((_, idx) => (
                    <div key={`empty-${idx}`} className="hpnl-day-spacer" aria-hidden="true" />
                  ))}

                  {calendar.days.map((day) => {
                    const hasTrades = day.trades > 0;
                    const dayPos = day.profitUsdt >= 0;
                    const isSelected = day.key === selectedDateKey;

                    let stateClass = 'neutral';
                    if (hasTrades) {
                      stateClass = dayPos ? 'pos' : 'neg';
                    } else if (day.isToday) {
                      stateClass = 'today';
                    }

                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => handleDayClick(day)}
                        className={`hpnl-day-tile ${stateClass} ${
                          day.isToday ? 'is-today' : ''
                        } ${isSelected ? 'is-selected' : ''}`}
                        title={
                          hasTrades
                            ? `${day.key}: ${dayPos ? '+' : ''}${formatUsdt(
                                day.profitUsdt
                              )} USDT (${day.trades} ${day.trades === 1 ? 'deal' : 'deals'})`
                            : `${day.key}: No deals`
                        }
                      >
                        <span className="hpnl-day-num">{day.dayNumber}</span>
                        {hasTrades ? (
                          <span className="hpnl-day-pnl mono">
                            {dayPos ? '+' : '-'}
                            {formatCompactUsdt(day.profitUsdt)}
                          </span>
                        ) : day.isToday ? (
                          <span className="hpnl-day-today-tag">Today</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Deals for Selected Period */}
            {periodSummary.entries.length > 0 && (
              <section className="hpnl-section-frame">
                <div className="hpnl-deals-card">
                  <div className="hpnl-calendar-header">
                    <h2>Deals in {periodSummary.label}</h2>
                    <Link to="/pnl" className="btn-link">
                      Open PnL History →
                    </Link>
                  </div>

                  <div className="hpnl-deals-list">
                    {periodSummary.entries.map((entry) => {
                      const entryPos = entry.profit >= 0;
                      return (
                        <div key={entry.id} className="hpnl-deal-row">
                          <div className="hpnl-deal-main">
                            <div className="hpnl-deal-parties">
                              <span>
                                Buyer: <strong>{entry.buyerName || '—'}</strong>
                              </span>
                              <span className="hpnl-dot">•</span>
                              <span>
                                Seller: <strong>{entry.sellerName || '—'}</strong>
                              </span>
                              {entry.paymentType && (
                                <span
                                  className={`payment-badge ${entry.paymentType.toLowerCase()}`}
                                >
                                  {entry.paymentType}
                                </span>
                              )}
                            </div>
                            <div className="hpnl-deal-meta mono">
                              {formatDateTime(entry.createdAt)} · ₹
                              {formatNumber(entry.buyInr, 0)} (Buy ₹
                              {formatNumber(entry.buyRate, 2)} → Sell ₹
                              {formatNumber(entry.sellRate, 2)})
                            </div>
                          </div>

                          <div
                            className={`hpnl-deal-profit mono ${
                              entryPos ? 'text-green' : 'text-red'
                            }`}
                          >
                            {entryPos ? '+' : ''}
                            {formatUsdt(entry.profit)} USDT
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
