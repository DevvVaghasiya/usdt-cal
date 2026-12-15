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
  getWeekStart,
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
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK_DAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function groupDailyRows(rows) {
  const days = new Map();
  for (const row of rows) {
    if (!days.has(row.date)) {
      days.set(row.date, {
        key: row.date,
        date: row.date,
        trades: 0,
        buyInr: 0,
        profitUsdt: 0,
        estInrProfit: 0,
      });
    }
    const day = days.get(row.date);
    day.trades += row.trades;
    day.buyInr += row.buyInr;
    day.profitUsdt += row.profitUsdt;
    day.estInrProfit += row.estInrProfit;
  }
  return Array.from(days.values());
}

function buildProfitChartBars(dailyTotals, mode, anchorDate) {
  const ref = new Date(anchorDate);
  const byDate = new Map(dailyTotals.map((day) => [day.date, day]));
  const toBar = (date, label) => {
    const day = byDate.get(date);
    return {
      key: date,
      label,
      profitUsdt: day?.profitUsdt || 0,
      buyInr: day?.buyInr || 0,
      trades: day?.trades || 0,
    };
  };

  if (mode === 'day') {
    const dayKey = toLocalDateKey(ref);
    return {
      title: 'Daily profit',
      bars: byDate.has(dayKey)
        ? [toBar(dayKey, ref.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))]
        : [],
    };
  }

  if (mode === 'week') {
    const start = getWeekStart(ref);
    const buckets = WEEK_DAYS_SHORT.map((label, idx) => {
      const d = new Date(start);
      d.setDate(d.getDate() + idx);
      return toBar(toLocalDateKey(d), label);
    });
    return { title: 'Daily profit (this week)', bars: buckets };
  }

  if (mode === 'month') {
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const buckets = Array.from({ length: daysInMonth }, (_, idx) => {
      const d = new Date(year, month, idx + 1);
      return toBar(toLocalDateKey(d), String(idx + 1));
    });
    return { title: 'Daily profit (this month)', bars: buckets };
  }

  // year
  const year = ref.getFullYear();
  const buckets = MONTH_SHORT.map((label, idx) => {
    const monthKey = `${year}-${String(idx + 1).padStart(2, '0')}`;
    const monthDays = dailyTotals.filter((day) => day.date.startsWith(`${monthKey}-`));
    return monthDays.reduce(
      (bucket, day) => ({
        ...bucket,
        profitUsdt: bucket.profitUsdt + day.profitUsdt,
        buyInr: bucket.buyInr + day.buyInr,
        trades: bucket.trades + day.trades,
      }),
      { key: monthKey, label, profitUsdt: 0, buyInr: 0, trades: 0 }
    );
  });
  return { title: `Monthly profit (${year})`, bars: buckets };
}

function buildPeriodSummary(dailyTotals, mode, anchorDate, entries) {
  const period = getPeriodSummary([], mode, anchorDate);
  const totals = dailyTotals.reduce(
    (result, day) => {
      const date = new Date(`${day.date}T12:00:00`);
      if (date >= period.start && date <= period.end) {
        result.trades += day.trades;
        result.buyInr += day.buyInr;
        result.profitUsdt += day.profitUsdt;
        result.estInrProfit += day.estInrProfit;
      }
      return result;
    },
    { trades: 0, buyInr: 0, profitUsdt: 0, estInrProfit: 0 }
  );
  return { ...period, ...totals, entries };
}

function buildPaymentBreakdown(rows, mode, anchorDate) {
  const period = getPeriodSummary([], mode, anchorDate);
  const groups = {
    UPI: { key: 'UPI', label: 'UPI', trades: 0, buyInr: 0, profitUsdt: 0 },
    CDM: { key: 'CDM', label: 'CDM', trades: 0, buyInr: 0, profitUsdt: 0 },
  };
  let totalBuyInr = 0;

  for (const row of rows) {
    const date = new Date(`${row.date}T12:00:00`);
    if (date < period.start || date > period.end) continue;
    totalBuyInr += row.buyInr;
    const type = row.paymentType.toUpperCase();
    if (type === 'UPI' || type === 'CDM') {
      groups[type].trades += row.trades;
      groups[type].buyInr += row.buyInr;
      groups[type].profitUsdt += row.profitUsdt;
    }
  }

  return Object.values(groups).map((g) => ({
    ...g,
    volumeSharePct: totalBuyInr > 0 ? (g.buyInr / totalBuyInr) * 100 : 0,
  }));
}

export default function AnalysisPage() {
  const [dailyRows, setDailyRows] = useState([]);
  const [periodEntries, setPeriodEntries] = useState([]);
  const [totalPeriodEntries, setTotalPeriodEntries] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('day');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [showFilters, setShowFilters] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState('ALL');

  useEffect(() => {
    setLoading(true);
    setError('');
    const period = getPeriodSummary([], activeTab, anchorDate);
    const monthStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const monthEnd = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0, 23, 59, 59, 999);
    const rangeStart = new Date(Math.min(period.start.getTime(), monthStart.getTime()));
    const rangeEnd = new Date(Math.max(period.end.getTime(), monthEnd.getTime()));
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

    const summaryParams = new URLSearchParams({
      from: rangeStart.toISOString(),
      to: rangeEnd.toISOString(),
      groupBy: 'day',
      timeZone,
    });
    const entryParams = new URLSearchParams({
      from: period.start.toISOString(),
      to: period.end.toISOString(),
      limit: '25',
      offset: '0',
    });
    if (paymentFilter !== 'ALL') {
      summaryParams.set('paymentType', paymentFilter);
      entryParams.set('paymentType', paymentFilter);
    }

    Promise.all([
      apiRequest(`/api/entries/summary?${summaryParams}`),
      apiRequest(`/api/entries?${entryParams}`),
    ])
      .then(([summaryData, entryData]) => {
        setDailyRows(summaryData.daily || []);
        setPeriodEntries(entryData.entries || []);
        setTotalPeriodEntries(entryData.total || 0);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [activeTab, anchorDate, paymentFilter]);

  const dailyTotals = useMemo(() => groupDailyRows(dailyRows), [dailyRows]);

  const periodSummary = useMemo(
    () => buildPeriodSummary(dailyTotals, activeTab, anchorDate, periodEntries),
    [dailyTotals, activeTab, anchorDate, periodEntries]
  );

  const calendar = useMemo(
    () =>
      buildMonthCalendar(
        dailyTotals.map((day) => ({
          createdAt: `${day.date}T12:00:00`,
          buyInr: day.buyInr,
          profit: day.profitUsdt,
        })),
        anchorDate
      ),
    [dailyTotals, anchorDate]
  );

  const chartData = useMemo(
    () => buildProfitChartBars(dailyTotals, activeTab, anchorDate),
    [dailyTotals, activeTab, anchorDate]
  );

  const maxAbsBar = useMemo(
    () => Math.max(0.0001, ...chartData.bars.map((b) => Math.abs(b.profitUsdt))),
    [chartData]
  );

  const paymentBreakdown = useMemo(
    () => buildPaymentBreakdown(dailyRows, activeTab, anchorDate),
    [dailyRows, activeTab, anchorDate]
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
                  {WEEKDAY_HEADERS.map((label, idx) => (
                    <span key={`${label}-${idx}`} className="hpnl-weekday">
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

            {/* Visual Profit Chart & Payment Breakdown */}
            <section className="hpnl-section-frame">
              <div className="hpnl-analytics-grid">
                <div className="hpnl-chart-card">
                  <div className="hpnl-calendar-header">
                    <h2>{chartData.title}</h2>
                    <span className="hpnl-calendar-month">{periodSummary.label}</span>
                  </div>

                  {chartData.bars.length === 0 ? (
                    <div className="hpnl-chart-empty">No deals recorded for this period.</div>
                  ) : (
                    <div className={`hpnl-bar-chart ${activeTab === 'month' ? 'dense' : ''}`}>
                      {chartData.bars.map((bar) => {
                        const pct = Math.round((Math.abs(bar.profitUsdt) / maxAbsBar) * 100);
                        const barPos = bar.profitUsdt >= 0;
                        const hasActivity = bar.trades > 0;
                        return (
                          <div
                            key={bar.key}
                            className="hpnl-bar-col"
                            title={
                              hasActivity
                                ? `${bar.label}: ${barPos ? '+' : ''}${formatUsdt(bar.profitUsdt)} USDT (${bar.trades} ${bar.trades === 1 ? 'deal' : 'deals'}, ₹${formatNumber(bar.buyInr, 0)})`
                                : `${bar.label}: No deals`
                            }
                          >
                            <div className="hpnl-bar-track">
                              <div
                                className={`hpnl-bar-fill ${
                                  !hasActivity ? 'empty' : barPos ? 'pos' : 'neg'
                                }`}
                                style={{ height: hasActivity ? `${Math.max(8, pct)}%` : '4px' }}
                              />
                            </div>
                            <span className="hpnl-bar-label">{bar.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="hpnl-chart-card">
                  <div className="hpnl-calendar-header">
                    <h2>UPI vs CDM breakdown</h2>
                    <span className="hpnl-calendar-month">{periodSummary.trades} deals</span>
                  </div>

                  <div className="hpnl-breakdown-list">
                    {paymentBreakdown.map((item) => {
                      const pos = item.profitUsdt >= 0;
                      return (
                        <div key={item.key} className="hpnl-breakdown-row">
                          <div className="hpnl-breakdown-top">
                            <div className="hpnl-breakdown-title">
                              <span className={`payment-badge ${item.key.toLowerCase()}`}>
                                {item.label}
                              </span>
                              <span className="hpnl-breakdown-count">
                                {item.trades} {item.trades === 1 ? 'deal' : 'deals'} ·{' '}
                                {formatNumber(item.volumeSharePct, 1)}% vol
                              </span>
                            </div>
                            <strong className={`mono ${pos ? 'text-green' : 'text-red'}`}>
                              {pos ? '+' : ''}
                              {formatUsdt(item.profitUsdt)} USDT
                            </strong>
                          </div>
                          <div className="hpnl-progress-track">
                            <div
                              className={`hpnl-progress-fill ${item.key.toLowerCase()}`}
                              style={{ width: `${Math.min(100, item.volumeSharePct)}%` }}
                            />
                          </div>
                          <div className="hpnl-breakdown-sub mono">
                            Buy Volume: ₹{formatNumber(item.buyInr, 2)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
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
                  {totalPeriodEntries > periodEntries.length && (
                    <p className="hpnl-deals-limit">
                      Showing the latest {periodEntries.length} of {totalPeriodEntries} deals.
                    </p>
                  )}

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
