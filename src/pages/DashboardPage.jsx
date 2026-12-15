import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Copy,
  History,
  RotateCcw,
  Save,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import TradeLegCard from '../components/TradeLegCard';
import { calculateTradeMetrics, calculateUsdt } from '../../shared/calc';
import { apiRequest, formatDateTime, formatNumber, formatUsdt } from '../utils/api';

export default function DashboardPage() {
  const [buyInr, setBuyInr] = useState('');
  const [buyRate, setBuyRate] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [sellInr, setSellInr] = useState('');
  const [sellRate, setSellRate] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [sellSynced, setSellSynced] = useState(true);
  const [paymentType, setPaymentType] = useState('UPI');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [recentError, setRecentError] = useState('');
  const [savedNotice, setSavedNotice] = useState(null);
  const [recentEntries, setRecentEntries] = useState([]);

  useEffect(() => {
    apiRequest('/api/entries?limit=5')
      .then((data) => {
        setRecentEntries((data.entries || []).slice(0, 5));
        setRecentError('');
      })
      .catch((err) => {
        setRecentError(err.message || 'Failed to load recent entries.');
      });
  }, []);

  const buyUsdt = useMemo(() => calculateUsdt(buyInr, buyRate), [buyInr, buyRate]);
  const sellUsdt = useMemo(() => calculateUsdt(sellInr, sellRate), [sellInr, sellRate]);
  const metrics = useMemo(
    () => calculateTradeMetrics({ buyInr, buyRate, sellInr, sellRate }),
    [buyInr, buyRate, sellInr, sellRate]
  );

  function handleBuyInrChange(val) {
    setBuyInr(val);
    if (sellSynced) {
      setSellInr(val);
    }
    setSavedNotice(null);
    setError('');
  }

  function handleSellInrChange(val) {
    setSellInr(val);
    setSellSynced(val === buyInr);
    setSavedNotice(null);
    setError('');
  }

  function handleResyncSellInr() {
    setSellInr(buyInr);
    setSellSynced(true);
  }

  function handleReset() {
    setBuyInr('');
    setBuyRate('');
    setBuyerName('');
    setSellInr('');
    setSellRate('');
    setSellerName('');
    setSellSynced(true);
    setPaymentType('UPI');
    setNotes('');
    setError('');
    setSavedNotice(null);
  }

  function handleCloneEntry(entry) {
    setBuyInr(String(entry.buyInr));
    setBuyRate(String(entry.buyRate));
    setSellInr(String(entry.sellInr));
    setSellRate(String(entry.sellRate));
    setBuyerName(entry.buyerName || '');
    setSellerName(entry.sellerName || '');
    setSellSynced(entry.buyInr === entry.sellInr);
    setPaymentType(entry.paymentType || 'UPI');
    setNotes(entry.notes || '');
    setError('');
    setSavedNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSaveEntry(e) {
    e.preventDefault();
    if (!metrics) {
      setError('Enter valid positive values for Buying and Selling Total INR and Rate.');
      return;
    }

    setSaving(true);
    setError('');
    setSavedNotice(null);

    try {
      const data = await apiRequest('/api/entries', {
        method: 'POST',
        body: JSON.stringify({
          buyInr: metrics.buyInr,
          buyRate: metrics.buyRate,
          sellInr: metrics.sellInr,
          sellRate: metrics.sellRate,
          buyerName,
          sellerName,
          paymentType,
          notes,
        }),
      });
      setSavedNotice(data.entry);
      setRecentEntries((prev) => [data.entry, ...prev].slice(0, 5));
      setBuyInr('');
      setBuyRate('');
      setBuyerName('');
      setSellInr('');
      setSellRate('');
      setSellerName('');
      setSellSynced(true);
      setPaymentType('UPI');
      setNotes('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const profit = metrics ? metrics.profit : null;
  const isPositive = profit !== null && profit >= 0;
  const approxInrProfit = metrics !== null ? metrics.profit * metrics.sellRate : null;
  const rateSpreadPct =
    metrics !== null ? ((metrics.sellRate - metrics.buyRate) / metrics.buyRate) * 100 : null;

  return (
    <main className="page-container dashboard-page">
      <div className="page-header dashboard-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-eyebrow">
            <span className="dashboard-live-dot" />
            Trade workspace
            <span className="dashboard-eyebrow-divider">/</span>
            INR ↔ USDT
          </div>
          <h1>
            USDT trade
            <span>calculator</span>
          </h1>
          <p>See your buy, sell, and potential return at a glance.</p>
        </div>
        <div className="dashboard-hero-side">
          <div className="dashboard-currency-mark" aria-hidden="true">
            <span>₹</span>
            <ArrowLeftRight size={18} />
            <span>₮</span>
          </div>
          <button type="button" className="btn-ghost dashboard-clear" onClick={handleReset}>
            <RotateCcw size={15} />
            Reset
          </button>
        </div>
      </div>

      <form onSubmit={handleSaveEntry}>
        <div className="calculator-grid">
          <TradeLegCard
            variant="buy"
            stepNumber="1"
            title="Buying"
            subtitle="Total INR spent and buy rate per USDT"
            inr={buyInr}
            rate={buyRate}
            usdt={buyUsdt}
            partyName={sellerName}
            onPartyNameChange={(val) => {
              setSellerName(val);
              setSavedNotice(null);
              setError('');
            }}
            onInrChange={handleBuyInrChange}
            onRateChange={(val) => {
              setBuyRate(val);
              setSavedNotice(null);
              setError('');
            }}
            inrPlaceholder="10000"
            ratePlaceholder="100"
          />

          <TradeLegCard
            variant="sell"
            stepNumber="2"
            title="Selling"
            subtitle="INR mirrors Buying automatically — enter sell rate"
            inr={sellInr}
            rate={sellRate}
            usdt={sellUsdt}
            partyName={buyerName}
            onPartyNameChange={(val) => {
              setBuyerName(val);
              setSavedNotice(null);
              setError('');
            }}
            onInrChange={handleSellInrChange}
            onRateChange={(val) => {
              setSellRate(val);
              setSavedNotice(null);
              setError('');
            }}
            inrPlaceholder="10000"
            ratePlaceholder="102"
            isSynced={sellSynced}
            onResync={handleResyncSellInr}
          />
        </div>

        <section
          className={`profit-panel ${
            profit === null ? 'neutral' : isPositive ? 'positive' : 'negative'
          }`}
        >
          <div className="profit-main">
            <div className="profit-label-row">
              <span className="step-chip step-profit">3</span>
              <span className="profit-heading">
                {profit === null || isPositive ? (
                  <TrendingUp size={18} />
                ) : (
                  <TrendingDown size={18} />
                )}
                Profit
              </span>
              <span className="profit-formula">
                Buying Total USDT − Selling Total USDT
              </span>
            </div>

            <div className="profit-value mono">
              {profit !== null
                ? `${profit > 0 ? '+' : ''}${formatUsdt(profit)} USDT`
                : '0.00 USDT'}
            </div>

            <div className="profit-meta">
              <span>
                Buy: <strong className="mono">{buyUsdt !== null ? formatUsdt(buyUsdt) : '—'}</strong> USDT
              </span>
              <span>
                Sell: <strong className="mono">{sellUsdt !== null ? formatUsdt(sellUsdt) : '—'}</strong> USDT
              </span>
              {approxInrProfit !== null && (
                <span>
                  Est. INR Value: <strong className="mono">₹{formatNumber(approxInrProfit, 2)}</strong>
                </span>
              )}
              {rateSpreadPct !== null && (
                <span>
                  Spread: <strong className="mono">{rateSpreadPct >= 0 ? '+' : ''}{formatNumber(rateSpreadPct, 2)}%</strong>
                </span>
              )}
            </div>
          </div>

          <div className="profit-actions">
            <label className="field payment-field">
              <span>Payment Type</span>
              <select
                className="select-input"
                value={paymentType}
                onChange={(e) => {
                  setPaymentType(e.target.value);
                  setSavedNotice(null);
                }}
              >
                <option value="UPI">UPI</option>
                <option value="CDM">CDM</option>
              </select>
            </label>
            <input
              type="text"
              className="notes-input"
              placeholder="Optional note (e.g. Binance P2P)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
            />
            <button
              type="submit"
              className="btn-primary save-btn"
              disabled={!metrics || saving}
            >
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </section>

        {error && <div className="alert-error mt-16">{error}</div>}

        {savedNotice && (
          <div className="alert-success mt-16">
            <div className="alert-success-text">
              <CheckCircle2 size={18} />
              <span>
                Entry saved to database! Profit:{' '}
                <strong className="mono">
                  {savedNotice.profit >= 0 ? '+' : ''}
                  {formatUsdt(savedNotice.profit)} USDT
                </strong>
              </span>
            </div>
            <Link to="/pnl" className="btn-link">
              View in PnL →
            </Link>
          </div>
        )}
      </form>

      {recentError && (
        <div className="alert-error mt-16">{recentError}</div>
      )}

      {recentEntries.length > 0 && (
        <section className="recent-section">
          <div className="recent-header">
            <div className="recent-title">
              <History size={16} />
              <h2>Recent Saved Entries</h2>
            </div>
            <Link to="/pnl" className="btn-link">
              Manage all in PnL <ArrowRight size={14} style={{ verticalAlign: 'middle' }} />
            </Link>
          </div>

          <div className="table-card desktop-only">
            <div className="table-scroll">
              <table className="pnl-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Buyer</th>
                    <th>Seller</th>
                    <th>Payment</th>
                    <th className="num">Buy INR</th>
                    <th className="num">Buy Rate</th>
                    <th className="num">Buy USDT</th>
                    <th className="num">Sell Rate</th>
                    <th className="num">Sell USDT</th>
                    <th className="num">Profit (USDT)</th>
                    <th className="actions-col">Reuse</th>
                  </tr>
                </thead>
                <tbody>
                  {recentEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="date-cell">{formatDateTime(entry.createdAt)}</td>
                      <td className="party-cell">{entry.buyerName || '—'}</td>
                      <td className="party-cell">{entry.sellerName || '—'}</td>
                      <td>
                        {entry.paymentType ? (
                          <span className={`payment-badge ${entry.paymentType.toLowerCase()}`}>
                            {entry.paymentType}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num mono">₹{formatNumber(entry.buyInr, 2)}</td>
                      <td className="num mono">₹{formatNumber(entry.buyRate, 2)}</td>
                      <td className="num mono">{formatUsdt(entry.buyUsdt)}</td>
                      <td className="num mono">₹{formatNumber(entry.sellRate, 2)}</td>
                      <td className="num mono">{formatUsdt(entry.sellUsdt)}</td>
                      <td
                        className={`num mono profit-cell ${
                          entry.profit >= 0 ? 'text-green' : 'text-red'
                        }`}
                      >
                        {entry.profit >= 0 ? '+' : ''}
                        {formatUsdt(entry.profit)}
                      </td>
                      <td className="actions-cell">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Reuse trade in calculator"
                          aria-label="Reuse trade in calculator"
                          onClick={() => handleCloneEntry(entry)}
                        >
                          <Copy size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-cards mobile-only">
            {recentEntries.map((entry) => (
              <div key={entry.id} className="mobile-trade-card">
                <div className="mobile-card-top">
                  <span className="date-cell">{formatDateTime(entry.createdAt)}</span>
                  <div className="mobile-card-badges">
                    {entry.paymentType && (
                      <span className={`payment-badge ${entry.paymentType.toLowerCase()}`}>
                        {entry.paymentType}
                      </span>
                    )}
                    <span
                      className={`mobile-profit-pill mono ${
                        entry.profit >= 0 ? 'pos' : 'neg'
                      }`}
                    >
                      {entry.profit >= 0 ? '+' : ''}
                      {formatUsdt(entry.profit)} USDT
                    </span>
                  </div>
                </div>
                {(entry.buyerName || entry.sellerName) && (
                  <div className="mobile-parties">
                    <span>
                      Buyer: <strong>{entry.buyerName || '—'}</strong>
                    </span>
                    <span>
                      Seller: <strong>{entry.sellerName || '—'}</strong>
                    </span>
                  </div>
                )}
                <div className="mobile-card-grid">
                  <div className="mobile-metric">
                    <span className="mobile-metric-label">Buy</span>
                    <strong className="mono">
                      ₹{formatNumber(entry.buyInr, 0)} @ ₹{formatNumber(entry.buyRate, 2)}
                    </strong>
                    <span className="mobile-metric-sub mono">
                      {formatUsdt(entry.buyUsdt)} USDT
                    </span>
                  </div>
                  <div className="mobile-metric">
                    <span className="mobile-metric-label">Sell</span>
                    <strong className="mono">
                      ₹{formatNumber(entry.sellInr, 0)} @ ₹{formatNumber(entry.sellRate, 2)}
                    </strong>
                    <span className="mobile-metric-sub mono">
                      {formatUsdt(entry.sellUsdt)} USDT
                    </span>
                  </div>
                </div>
                <div className="mobile-card-actions">
                  <button
                    type="button"
                    className="btn-ghost mobile-action-btn"
                    onClick={() => handleCloneEntry(entry)}
                  >
                    <Copy size={14} />
                    Reuse in Calculator
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
