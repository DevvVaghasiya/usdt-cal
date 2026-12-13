import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, BarChart3, Calendar, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { buildAnalysis } from '../../shared/analysis';
import { apiRequest, formatNumber, formatUsdt } from '../utils/api';

function formatDelta(current, previous, label) {
  const diff = current - previous;
  const sign = diff >= 0 ? '+' : '';
  return `${sign}${formatUsdt(diff)} USDT vs ${label}`;
}

export default function AnalysisPage() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedWeekKey, setSelectedWeekKey] = useState('');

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

  const analysis = useMemo(() => buildAnalysis(entries), [entries]);

  const activeWeek = useMemo(() => {
    if (!selectedWeekKey) return analysis.currentWeek;
    return (
      analysis.weeklyHistory.find((w) => w.key === selectedWeekKey) ||
      analysis.currentWeek
    );
  }, [analysis, selectedWeekKey]);

  const maxDayAbs = useMemo(() => {
    const vals = activeWeek.days.map((d) => Math.abs(d.profitUsdt));
    return Math.max(...vals, 0.000001);
  }, [activeWeek]);

  const maxMonthAbs = useMemo(() => {
    const vals = analysis.monthlyHistory.map((m) => Math.abs(m.profitUsdt));
    return Math.max(...vals, 0.000001);
  }, [analysis.monthlyHistory]);

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Weekly &amp; Monthly Analysis</h1>
          <p>Track your weekly profit breakdown, daily performance, and monthly USDT profit trends.</p>
        </div>
        <Link to="/dashboard" className="btn-primary">
          <Plus size={16} />
          New Entry
        </Link>
      </div>

      {error && <div className="alert-error mb-16">{error}</div>}

      {loading ? (
        <div className="table-card">
          <div className="empty-state">Loading analysis...</div>
        </div>
      ) : (
        <>
          {/* Top KPI Summary Cards */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Weekly Profit (This Week)</span>
                <Calendar size={16} className="stat-icon" />
              </div>
              <strong
                className={`stat-value mono ${
                  analysis.currentWeek.profitUsdt >= 0 ? 'text-green' : 'text-red'
                }`}
              >
                {analysis.currentWeek.profitUsdt >= 0 ? '+' : ''}
                {formatUsdt(analysis.currentWeek.profitUsdt)} USDT
              </strong>
              <div className="stat-sub">
                <span>
                  {analysis.currentWeek.trades} trade{analysis.currentWeek.trades === 1 ? '' : 's'} · ₹
                  {formatNumber(analysis.currentWeek.estInrProfit, 2)}
                </span>
                <span
                  className={
                    analysis.currentWeek.profitUsdt - analysis.previousWeek.profitUsdt >= 0
                      ? 'text-green'
                      : 'text-red'
                  }
                >
                  {formatDelta(
                    analysis.currentWeek.profitUsdt,
                    analysis.previousWeek.profitUsdt,
                    'last week'
                  )}
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Monthly Profit (This Month)</span>
                <BarChart3 size={16} className="stat-icon" />
              </div>
              <strong
                className={`stat-value mono ${
                  analysis.currentMonth.profitUsdt >= 0 ? 'text-green' : 'text-red'
                }`}
              >
                {analysis.currentMonth.profitUsdt >= 0 ? '+' : ''}
                {formatUsdt(analysis.currentMonth.profitUsdt)} USDT
              </strong>
              <div className="stat-sub">
                <span>
                  {analysis.currentMonth.trades} trade{analysis.currentMonth.trades === 1 ? '' : 's'} · ₹
                  {formatNumber(analysis.currentMonth.estInrProfit, 2)}
                </span>
                <span
                  className={
                    analysis.currentMonth.profitUsdt - analysis.previousMonth.profitUsdt >= 0
                      ? 'text-green'
                      : 'text-red'
                  }
                >
                  {formatDelta(
                    analysis.currentMonth.profitUsdt,
                    analysis.previousMonth.profitUsdt,
                    'last month'
                  )}
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Best Week &amp; Best Month</span>
                <Award size={16} className="stat-icon" />
              </div>
              <strong className="stat-value mono text-green">
                {analysis.bestWeek
                  ? `${analysis.bestWeek.profitUsdt >= 0 ? '+' : ''}${formatUsdt(
                      analysis.bestWeek.profitUsdt
                    )} USDT`
                  : '—'}
              </strong>
              <div className="stat-sub">
                <span>
                  Best Week: {analysis.bestWeek ? analysis.bestWeek.label : 'No trades yet'}
                </span>
                <span>
                  Best Month:{' '}
                  {analysis.bestMonth
                    ? `${analysis.bestMonth.label} (${
                        analysis.bestMonth.profitUsdt >= 0 ? '+' : ''
                      }${formatUsdt(analysis.bestMonth.profitUsdt)} USDT)`
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Weekly Daily Breakdown Chart */}
          <section className="analysis-card">
            <div className="analysis-card-header">
              <div>
                <h2>Weekly Analysis ({activeWeek.label})</h2>
                <p>
                  Daily USDT profit from Monday to Sunday ·{' '}
                  <strong className="mono">{activeWeek.trades}</strong> trades · Volume{' '}
                  <strong className="mono">₹{formatNumber(activeWeek.buyInr, 2)}</strong>
                </p>
              </div>

              <div className="week-picker-wrap">
                <label htmlFor="week-select" className="week-picker-label">
                  Week:
                </label>
                <select
                  id="week-select"
                  className="week-select"
                  value={activeWeek.key}
                  onChange={(e) => setSelectedWeekKey(e.target.value)}
                >
                  {analysis.weeklyHistory.map((w) => (
                    <option key={w.key} value={w.key}>
                      {w.label} {w.key === analysis.currentWeek.key ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="day-bars-grid">
              {activeWeek.days.map((day) => {
                const hasTrades = day.trades > 0;
                const isPos = day.profitUsdt >= 0;
                const heightPct = hasTrades
                  ? Math.max(12, Math.round((Math.abs(day.profitUsdt) / maxDayAbs) * 100))
                  : 4;

                return (
                  <div key={day.key} className="day-bar-col">
                    <div className="day-bar-value mono">
                      {hasTrades ? (
                        <span className={isPos ? 'text-green' : 'text-red'}>
                          {isPos ? '+' : ''}
                          {formatUsdt(day.profitUsdt)}
                        </span>
                      ) : (
                        <span className="muted-dash">—</span>
                      )}
                    </div>
                    <div className="day-bar-track">
                      <div
                        className={`day-bar-fill ${
                          !hasTrades ? 'empty' : isPos ? 'pos' : 'neg'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${day.label} (${day.fullDate}): ${formatUsdt(
                          day.profitUsdt
                        )} USDT (${day.trades} trades)`}
                      />
                    </div>
                    <div className="day-bar-label">{day.label}</div>
                    <div className="day-bar-date">{day.fullDate}</div>
                    <div className="day-bar-trades">
                      {day.trades} {day.trades === 1 ? 'trade' : 'trades'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Weekly Profit Table & Monthly Profit Table */}
          <div className="analysis-split">
            <section className="analysis-section">
              <div className="section-title-row">
                <h2>Weekly Profit History</h2>
                <span className="section-hint">Click a week to view its daily chart</span>
              </div>
              <div className="table-card desktop-only">
                {analysis.weeklyHistory.every((w) => w.trades === 0) ? (
                  <div className="empty-state">
                    <p>No trades saved yet for weekly profit analysis.</p>
                    <Link to="/dashboard" className="btn-primary">
                      Add First Entry
                    </Link>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="pnl-table">
                      <thead>
                        <tr>
                          <th>Week Range</th>
                          <th className="num">Trades</th>
                          <th className="num">Buy INR</th>
                          <th className="num">Avg Spread</th>
                          <th className="num">Weekly Profit</th>
                          <th className="num">Est. INR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.weeklyHistory.map((week) => (
                          <tr
                            key={week.key}
                            className={`clickable-row ${
                              week.key === activeWeek.key ? 'selected-row' : ''
                            }`}
                            onClick={() => setSelectedWeekKey(week.key)}
                          >
                            <td>
                              <div className="period-cell">
                                <span>{week.label}</span>
                                {week.key === analysis.currentWeek.key && (
                                  <span className="tag-current">Current</span>
                                )}
                              </div>
                            </td>
                            <td className="num mono">{week.trades}</td>
                            <td className="num mono">₹{formatNumber(week.buyInr, 2)}</td>
                            <td className="num mono">
                              {week.trades > 0
                                ? `${week.avgSpreadPct >= 0 ? '+' : ''}${formatNumber(
                                    week.avgSpreadPct,
                                    2
                                  )}%`
                                : '—'}
                            </td>
                            <td
                              className={`num mono profit-cell ${
                                week.profitUsdt >= 0 ? 'text-green' : 'text-red'
                              }`}
                            >
                              {week.profitUsdt >= 0 ? '+' : ''}
                              {formatUsdt(week.profitUsdt)} USDT
                            </td>
                            <td className="num mono">₹{formatNumber(week.estInrProfit, 2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="mobile-only">
                {analysis.weeklyHistory.every((w) => w.trades === 0) ? (
                  <div className="table-card">
                    <div className="empty-state">
                      <p>No trades saved yet for weekly profit analysis.</p>
                      <Link to="/dashboard" className="btn-primary">
                        Add First Entry
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mobile-cards">
                    {analysis.weeklyHistory.map((week) => (
                      <button
                        key={week.key}
                        type="button"
                        className={`mobile-trade-card mobile-period-btn ${
                          week.key === activeWeek.key ? 'selected-card' : ''
                        }`}
                        onClick={() => setSelectedWeekKey(week.key)}
                      >
                        <div className="mobile-card-top">
                          <div className="period-cell">
                            <span>{week.label}</span>
                            {week.key === analysis.currentWeek.key && (
                              <span className="tag-current">Current</span>
                            )}
                          </div>
                          <span
                            className={`mobile-profit-pill mono ${
                              week.profitUsdt >= 0 ? 'pos' : 'neg'
                            }`}
                          >
                            {week.profitUsdt >= 0 ? '+' : ''}
                            {formatUsdt(week.profitUsdt)} USDT
                          </span>
                        </div>
                        <div className="mobile-card-grid">
                          <div className="mobile-metric">
                            <span className="mobile-metric-label">Volume &amp; Trades</span>
                            <strong className="mono">₹{formatNumber(week.buyInr, 0)}</strong>
                            <span className="mobile-metric-sub">{week.trades} trades</span>
                          </div>
                          <div className="mobile-metric">
                            <span className="mobile-metric-label">Est. INR &amp; Spread</span>
                            <strong className="mono">₹{formatNumber(week.estInrProfit, 2)}</strong>
                            <span className="mobile-metric-sub mono">
                              {week.trades > 0
                                ? `${week.avgSpreadPct >= 0 ? '+' : ''}${formatNumber(
                                    week.avgSpreadPct,
                                    2
                                  )}%`
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="analysis-section">
              <div className="section-title-row">
                <h2>Monthly Profit History</h2>
                <span className="section-hint">Aggregated by calendar month</span>
              </div>
              <div className="table-card desktop-only">
                {analysis.monthlyHistory.length === 0 ? (
                  <div className="empty-state">
                    <p>No trades saved yet for monthly profit analysis.</p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="pnl-table">
                      <thead>
                        <tr>
                          <th>Month</th>
                          <th className="num">Trades</th>
                          <th className="num">Buy INR</th>
                          <th className="num">Monthly Profit</th>
                          <th className="num">Est. INR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.monthlyHistory.map((month) => {
                          const isPos = month.profitUsdt >= 0;
                          const widthPct = Math.max(
                            8,
                            Math.round((Math.abs(month.profitUsdt) / maxMonthAbs) * 100)
                          );

                          return (
                            <tr key={month.key}>
                              <td>
                                <div className="month-cell">
                                  <div className="period-cell">
                                    {isPos ? (
                                      <TrendingUp size={14} className="text-green" />
                                    ) : (
                                      <TrendingDown size={14} className="text-red" />
                                    )}
                                    <span>{month.label}</span>
                                  </div>
                                  <div className="month-bar-track">
                                    <div
                                      className={`month-bar-fill ${isPos ? 'pos' : 'neg'}`}
                                      style={{ width: `${widthPct}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="num mono">{month.trades}</td>
                              <td className="num mono">₹{formatNumber(month.buyInr, 2)}</td>
                              <td
                                className={`num mono profit-cell ${
                                  isPos ? 'text-green' : 'text-red'
                                }`}
                              >
                                {isPos ? '+' : ''}
                                {formatUsdt(month.profitUsdt)} USDT
                              </td>
                              <td className="num mono">₹{formatNumber(month.estInrProfit, 2)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="mobile-only">
                {analysis.monthlyHistory.length === 0 ? (
                  <div className="table-card">
                    <div className="empty-state">
                      <p>No trades saved yet for monthly profit analysis.</p>
                    </div>
                  </div>
                ) : (
                  <div className="mobile-cards">
                    {analysis.monthlyHistory.map((month) => {
                      const isPos = month.profitUsdt >= 0;
                      const widthPct = Math.max(
                        8,
                        Math.round((Math.abs(month.profitUsdt) / maxMonthAbs) * 100)
                      );
                      return (
                        <div key={month.key} className="mobile-trade-card">
                          <div className="mobile-card-top">
                            <div className="period-cell">
                              {isPos ? (
                                <TrendingUp size={14} className="text-green" />
                              ) : (
                                <TrendingDown size={14} className="text-red" />
                              )}
                              <span>{month.label}</span>
                            </div>
                            <span className={`mobile-profit-pill mono ${isPos ? 'pos' : 'neg'}`}>
                              {isPos ? '+' : ''}
                              {formatUsdt(month.profitUsdt)} USDT
                            </span>
                          </div>
                          <div className="month-bar-track">
                            <div
                              className={`month-bar-fill ${isPos ? 'pos' : 'neg'}`}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                          <div className="mobile-card-grid">
                            <div className="mobile-metric">
                              <span className="mobile-metric-label">Volume &amp; Trades</span>
                              <strong className="mono">₹{formatNumber(month.buyInr, 0)}</strong>
                              <span className="mobile-metric-sub">{month.trades} trades</span>
                            </div>
                            <div className="mobile-metric">
                              <span className="mobile-metric-label">Est. INR Profit</span>
                              <strong className="mono">
                                ₹{formatNumber(month.estInrProfit, 2)}
                              </strong>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
