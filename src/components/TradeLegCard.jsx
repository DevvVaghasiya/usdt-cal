import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Link2, User } from 'lucide-react';
import { formatNumber, formatUsdt } from '../utils/api';

const INR_PRESETS = [5000, 10000, 25000, 50000, 100000];

export default function TradeLegCard({
  variant,
  stepNumber,
  title,
  subtitle,
  inr,
  rate,
  usdt,
  partyName = '',
  onPartyNameChange,
  onInrChange,
  onRateChange,
  inrPlaceholder = '10000',
  ratePlaceholder = '100',
  isSynced,
  onResync,
}) {
  const isBuy = variant === 'buy';

  return (
    <section className={`leg-card ${isBuy ? 'leg-buy' : 'leg-sell'}`}>
      <div className="leg-header">
        <div className="leg-title-group">
          <div className="leg-title-row">
            <span className={`step-chip ${isBuy ? 'step-buy' : 'step-sell'}`}>
              {stepNumber}
            </span>
            <span className={`leg-badge ${isBuy ? 'badge-buy' : 'badge-sell'}`}>
              {isBuy ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
              {title}
            </span>
          </div>
          <p className="leg-subtitle">{subtitle}</p>
        </div>

        {!isBuy && (
          isSynced ? (
            <span className="sync-pill synced">
              <Link2 size={13} />
              Auto-synced INR
            </span>
          ) : (
            <button type="button" className="sync-pill unsynced" onClick={onResync}>
              <Link2 size={13} />
              Sync with Buy INR
            </button>
          )
        )}
      </div>

      <div className="leg-inputs">
        <label className="field">
          <span>Total INR (₹)</span>
          <div className="input-wrap">
            <span className="currency-prefix">₹</span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder={inrPlaceholder}
              value={inr}
              onChange={(e) => onInrChange(e.target.value)}
              className="has-prefix mono-input"
            />
          </div>
        </label>

        <label className="field">
          <span>{isBuy ? 'Buying Rate (₹)' : 'Selling Rate (₹)'}</span>
          <div className="input-wrap">
            <span className="currency-prefix">₹</span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder={ratePlaceholder}
              value={rate}
              onChange={(e) => onRateChange(e.target.value)}
              className="has-prefix mono-input"
            />
          </div>
        </label>
      </div>

      {onPartyNameChange && (
        <label className="field party-field">
          <span>{isBuy ? 'Buyer Name' : 'Seller Name'}</span>
          <div className="input-wrap">
            <User size={15} className="input-icon" />
            <input
              type="text"
              placeholder={isBuy ? 'Enter buyer name' : 'Enter seller name'}
              value={partyName}
              onChange={(e) => onPartyNameChange(e.target.value)}
              maxLength={120}
              className="has-icon party-input"
            />
          </div>
        </label>
      )}

      {isBuy && (
        <div className="preset-row" aria-label="Quick INR amounts">
          <span className="preset-label">Quick INR:</span>
          {INR_PRESETS.map((amount) => (
            <button
              key={amount}
              type="button"
              className={`preset-chip mono ${Number(inr) === amount ? 'active' : ''}`}
              onClick={() => onInrChange(String(amount))}
            >
              ₹{amount.toLocaleString('en-IN')}
            </button>
          ))}
        </div>
      )}

      <div className={`usdt-output ${usdt !== null ? 'has-value' : ''}`}>
        <div>
          <span className="output-label">Total USDT</span>
          <div className="output-formula mono">
            {inr && rate && Number(rate) > 0
              ? `₹${formatNumber(inr, 0)} ÷ ₹${formatNumber(rate, 2)}`
              : 'Total INR ÷ Rate'}
          </div>
        </div>
        <div className="output-value mono">
          {usdt !== null ? `${formatUsdt(usdt)} USDT` : '0.00 USDT'}
        </div>
      </div>
    </section>
  );
}
