import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { calculateTradeMetrics } from '../../shared/calc';
import { apiRequest, formatDateTime, formatNumber, formatUsdt } from '../utils/api';

const PAGE_SIZE = 25;

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildQueryParams({ search, paymentType, pnlType, fromDate, toDate, sortBy, sortDir, limit, offset }) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (paymentType !== 'ALL') params.set('paymentType', paymentType);
  if (pnlType !== 'ALL') params.set('pnlType', pnlType);
  if (fromDate) params.set('from', new Date(`${fromDate}T00:00:00`).toISOString());
  if (toDate) params.set('to', new Date(`${toDate}T23:59:59.999`).toISOString());
  if (sortBy) params.set('sortBy', sortBy);
  if (sortDir) params.set('sortDir', sortDir);
  if (limit !== undefined) params.set('limit', String(limit));
  if (offset !== undefined) params.set('offset', String(offset));
  return params.toString();
}

export default function PnlPage() {
  const [entries, setEntries] = useState([]);
  const [totalEntriesCount, setTotalEntriesCount] = useState(0);
  const [summary, setSummary] = useState({
    totalEntries: 0,
    totalBuyInr: 0,
    totalSellInr: 0,
    totalProfit: 0,
    estInrProfit: 0,
    winningTrades: 0,
    winRate: 0,
    avgSpreadPct: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [pnlFilter, setPnlFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(0);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState(null);
  const [editForm, setEditForm] = useState({
    buyInr: '',
    buyRate: '',
    sellInr: '',
    sellRate: '',
    buyerName: '',
    sellerName: '',
    paymentType: 'UPI',
    notes: '',
  });
  const [editSynced, setEditSynced] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const listQs = buildQueryParams({
        search: debouncedSearch,
        paymentType: paymentFilter,
        pnlType: pnlFilter,
        fromDate,
        toDate,
        sortBy,
        sortDir,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      const summaryQs = buildQueryParams({
        search: debouncedSearch,
        paymentType: paymentFilter,
        pnlType: pnlFilter,
        fromDate,
        toDate,
      });

      const [listData, summaryData] = await Promise.all([
        apiRequest(`/api/entries?${listQs}`),
        apiRequest(`/api/entries/summary?${summaryQs}`),
      ]);

      setEntries(listData.entries || []);
      setTotalEntriesCount(listData.total ?? (listData.entries || []).length);
      if (summaryData.summary) {
        setSummary(summaryData.summary);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, paymentFilter, pnlFilter, fromDate, toDate, sortBy, sortDir, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Close edit modal on Escape key
  useEffect(() => {
    if (!editingEntry) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        closeEditModal();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingEntry]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    paymentFilter !== 'ALL' ||
    pnlFilter !== 'ALL' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  function clearAllFilters() {
    setSearchQuery('');
    setDebouncedSearch('');
    setPaymentFilter('ALL');
    setPnlFilter('ALL');
    setFromDate('');
    setToDate('');
    setPage(0);
  }

  function handleSort(column) {
    setPage(0);
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(column);
      setSortDir('desc');
    }
  }

  function renderSortIcon(column) {
    if (sortBy !== column) return <ArrowUpDown size={13} className="sort-icon muted" />;
    return sortDir === 'asc' ? (
      <ArrowUp size={13} className="sort-icon active" />
    ) : (
      <ArrowDown size={13} className="sort-icon active" />
    );
  }

  async function handleExportCsv() {
    setExporting(true);
    setError('');
    try {
      const rows = [];
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const qs = buildQueryParams({
          search: debouncedSearch,
          paymentType: paymentFilter,
          pnlType: pnlFilter,
          fromDate,
          toDate,
          sortBy,
          sortDir,
          limit: 500,
          offset,
        });
        const data = await apiRequest(`/api/entries?${qs}`);
        rows.push(...(data.entries || []));
        offset += data.entries?.length || 0;
        hasMore = data.hasMore;
      }

      const headers = [
        'ID',
        'Date',
        'Buyer',
        'Seller',
        'Payment Type',
        'Buy INR',
        'Buy Rate',
        'Buy USDT',
        'Sell INR',
        'Sell Rate',
        'Sell USDT',
        'Profit (USDT)',
        'Est. INR Profit',
        'Notes',
      ];

      const csvLines = [
        headers.join(','),
        ...rows.map((entry) =>
          [
            entry.id,
            entry.createdAt,
            entry.buyerName || '',
            entry.sellerName || '',
            entry.paymentType || '',
            entry.buyInr,
            entry.buyRate,
            entry.buyUsdt,
            entry.sellInr,
            entry.sellRate,
            entry.sellUsdt,
            entry.profit,
            (Number(entry.profit) * Number(entry.sellRate)).toFixed(2),
            entry.notes || '',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];

      const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const todayStr = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.setAttribute('download', `usdt-pnl-${todayStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  }

  const editPreview = useMemo(
    () =>
      calculateTradeMetrics({
        buyInr: editForm.buyInr,
        buyRate: editForm.buyRate,
        sellInr: editForm.sellInr,
        sellRate: editForm.sellRate,
      }),
    [editForm]
  );

  function openEditModal(entry) {
    setEditingEntry(entry);
    setEditForm({
      buyInr: String(entry.buyInr),
      buyRate: String(entry.buyRate),
      sellInr: String(entry.sellInr),
      sellRate: String(entry.sellRate),
      buyerName: entry.buyerName || '',
      sellerName: entry.sellerName || '',
      paymentType: entry.paymentType || '',
      notes: entry.notes || '',
    });
    setEditSynced(entry.buyInr === entry.sellInr);
    setEditError('');
  }

  function closeEditModal() {
    setEditingEntry(null);
    setEditError('');
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editPreview) {
      setEditError('All INR and Rate fields must be positive numbers.');
      return;
    }

    setSavingEdit(true);
    setEditError('');
    try {
      await apiRequest(`/api/entries/${editingEntry.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          buyInr: editPreview.buyInr,
          buyRate: editPreview.buyRate,
          sellInr: editPreview.sellInr,
          sellRate: editPreview.sellRate,
          buyerName: editForm.buyerName,
          sellerName: editForm.sellerName,
          paymentType: editForm.paymentType,
          notes: editForm.notes,
        }),
      });
      closeEditModal();
      await loadData();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id) {
    try {
      await apiRequest(`/api/entries/${id}`, { method: 'DELETE' });
      setDeletingId(null);
      if (entries.length === 1 && page > 0) {
        setPage((prev) => prev - 1);
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalEntriesCount / PAGE_SIZE));
  const rangeStart = totalEntriesCount === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalEntriesCount, (page + 1) * PAGE_SIZE);

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>PnL History</h1>
          <p>Review, filter, export, edit, or delete all saved USDT buying &amp; selling entries.</p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={handleExportCsv}
            disabled={exporting || totalEntriesCount === 0}
          >
            <Download size={16} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <Link to="/dashboard" className="btn-primary">
            <Plus size={16} />
            New Entry
          </Link>
        </div>
      </div>

      <div className="stats-grid stats-grid-4">
        <div className="stat-card">
          <span className="stat-label">Total Entries</span>
          <strong className="stat-value mono">{summary.totalEntries}</strong>
          <span className="stat-sub mono">
            Win Rate: {formatNumber(summary.winRate, 1)}% ({summary.winningTrades}/{summary.totalEntries})
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total Buy Volume</span>
          <strong className="stat-value mono">₹{formatNumber(summary.totalBuyInr, 2)}</strong>
          <span className="stat-sub mono">Sell: ₹{formatNumber(summary.totalSellInr, 2)}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Net Profit</span>
          <strong
            className={`stat-value mono ${
              summary.totalProfit >= 0 ? 'text-green' : 'text-red'
            }`}
          >
            {summary.totalProfit >= 0 ? '+' : ''}
            {formatUsdt(summary.totalProfit)} USDT
          </strong>
          <span className="stat-sub mono">
            Est. {summary.estInrProfit >= 0 ? '+' : '-'}₹
            {formatNumber(Math.abs(summary.estInrProfit), 2)}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Avg Spread</span>
          <strong
            className={`stat-value mono ${
              summary.avgSpreadPct >= 0 ? 'text-green' : 'text-red'
            }`}
          >
            {summary.avgSpreadPct >= 0 ? '+' : ''}
            {formatNumber(summary.avgSpreadPct, 2)}%
          </strong>
          <span className="stat-sub">Across filtered deals</span>
        </div>
      </div>

      {error && <div className="alert-error mb-16">{error}</div>}

      <div className="pnl-toolbar pnl-toolbar-expanded">
        <div className="pnl-search-wrap">
          <Search size={16} className="input-icon" />
          <input
            type="text"
            className="has-icon pnl-search-input"
            placeholder="Search by buyer, seller, or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search deals by buyer, seller, or notes"
          />
          {searchQuery && (
            <button
              type="button"
              className="pnl-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="pnl-filters-row">
          <div className="pnl-pill-group" role="group" aria-label="Filter by payment type">
            {['ALL', 'UPI', 'CDM'].map((type) => (
              <button
                key={type}
                type="button"
                className={`hpnl-filter-pill ${paymentFilter === type ? 'active' : ''}`}
                onClick={() => {
                  setPaymentFilter(type);
                  setPage(0);
                }}
              >
                {type === 'ALL' ? 'All Pay' : type}
              </button>
            ))}
          </div>

          <div className="pnl-pill-group" role="group" aria-label="Filter by profit or loss">
            {[
              { id: 'ALL', label: 'All PnL' },
              { id: 'PROFIT', label: 'Profit' },
              { id: 'LOSS', label: 'Loss' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`hpnl-filter-pill ${pnlFilter === opt.id ? 'active' : ''}`}
                onClick={() => {
                  setPnlFilter(opt.id);
                  setPage(0);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="pnl-date-filters">
            <input
              type="date"
              className="pnl-date-input"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              aria-label="From date"
              title="From date"
            />
            <span className="pnl-date-sep">to</span>
            <input
              type="date"
              className="pnl-date-input"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              aria-label="To date"
              title="To date"
            />
          </div>

          {hasActiveFilters && (
            <button type="button" className="btn-ghost-sm" onClick={clearAllFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="table-card desktop-only">
        {loading ? (
          <div className="empty-state">Loading your PnL entries...</div>
        ) : entries.length === 0 ? (
          hasActiveFilters ? (
            <div className="empty-state">
              <p>No deals match your current filters.</p>
              <button type="button" className="btn-ghost" onClick={clearAllFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <div className="empty-state">
              <p>No entries saved yet.</p>
              <Link to="/dashboard" className="btn-primary">
                Go to Calculator
              </Link>
            </div>
          )
        ) : (
          <div className="table-scroll">
            <table className="pnl-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="th-sort-btn" onClick={() => handleSort('createdAt')}>
                      Date {renderSortIcon('createdAt')}
                    </button>
                  </th>
                  <th>Buyer</th>
                  <th>Seller</th>
                  <th>Payment</th>
                  <th className="num">
                    <button type="button" className="th-sort-btn num" onClick={() => handleSort('buyInr')}>
                      Buy INR {renderSortIcon('buyInr')}
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="th-sort-btn num" onClick={() => handleSort('buyRate')}>
                      Buy Rate {renderSortIcon('buyRate')}
                    </button>
                  </th>
                  <th className="num">Buy USDT</th>
                  <th className="num">Sell INR</th>
                  <th className="num">
                    <button type="button" className="th-sort-btn num" onClick={() => handleSort('sellRate')}>
                      Sell Rate {renderSortIcon('sellRate')}
                    </button>
                  </th>
                  <th className="num">Sell USDT</th>
                  <th className="num">
                    <button type="button" className="th-sort-btn num" onClick={() => handleSort('profit')}>
                      Profit (USDT) {renderSortIcon('profit')}
                    </button>
                  </th>
                  <th>Notes</th>
                  <th className="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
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
                    <td className="num mono">₹{formatNumber(entry.sellInr, 2)}</td>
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
                    <td className="notes-cell">{entry.notes || '—'}</td>
                    <td className="actions-cell">
                      {deletingId === entry.id ? (
                        <div className="confirm-delete">
                          <button
                            type="button"
                            className="btn-danger-sm"
                            onClick={() => handleDelete(entry.id)}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="btn-ghost-sm"
                            onClick={() => setDeletingId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit entry"
                            aria-label="Edit entry"
                            onClick={() => openEditModal(entry)}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete entry"
                            aria-label="Delete entry"
                            onClick={() => setDeletingId(entry.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mobile-only">
        {loading ? (
          <div className="table-card">
            <div className="empty-state">Loading your PnL entries...</div>
          </div>
        ) : entries.length === 0 ? (
          <div className="table-card">
            {hasActiveFilters ? (
              <div className="empty-state">
                <p>No deals match your current filters.</p>
                <button type="button" className="btn-ghost" onClick={clearAllFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="empty-state">
                <p>No entries saved yet.</p>
                <Link to="/dashboard" className="btn-primary">
                  Go to Calculator
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="mobile-cards">
            {entries.map((entry) => (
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

                {entry.notes && <div className="mobile-notes">{entry.notes}</div>}

                <div className="mobile-card-actions">
                  {deletingId === entry.id ? (
                    <>
                      <button
                        type="button"
                        className="btn-danger-sm mobile-action-btn"
                        onClick={() => handleDelete(entry.id)}
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        className="btn-ghost-sm mobile-action-btn"
                        onClick={() => setDeletingId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-ghost mobile-action-btn"
                        onClick={() => openEditModal(entry)}
                      >
                        <Edit3 size={15} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-ghost danger-outline mobile-action-btn"
                        onClick={() => setDeletingId(entry.id)}
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {totalEntriesCount > 0 && (
        <div className="pnl-pagination">
          <span className="pnl-pagination-info mono">
            Showing {rangeStart}–{rangeEnd} of {totalEntriesCount} deals
          </span>
          <div className="pnl-pagination-controls">
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0 || loading}
            >
              <ChevronLeft size={15} />
              Prev
            </button>
            <span className="pnl-page-indicator mono">
              Page {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1 || loading}
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {editingEntry && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditModal();
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <h2 id="edit-modal-title">Edit Entry #{editingEntry.id}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={closeEditModal}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="modal-form">
              <div className="modal-grid">
                <label className="field">
                  <span>Buy Total INR (₹)</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="mono-input"
                    value={editForm.buyInr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditForm((prev) => ({
                        ...prev,
                        buyInr: val,
                        sellInr: editSynced ? val : prev.sellInr,
                      }));
                    }}
                    required
                  />
                </label>

                <label className="field">
                  <span>Buy Rate (₹)</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="mono-input"
                    value={editForm.buyRate}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, buyRate: e.target.value }))
                    }
                    required
                  />
                </label>

                <label className="field">
                  <span>Sell Total INR (₹)</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="mono-input"
                    value={editForm.sellInr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditSynced(val === editForm.buyInr);
                      setEditForm((prev) => ({ ...prev, sellInr: val }));
                    }}
                    required
                  />
                </label>

                <label className="field">
                  <span>Sell Rate (₹)</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="mono-input"
                    value={editForm.sellRate}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, sellRate: e.target.value }))
                    }
                    required
                  />
                </label>
              </div>

              <div className="modal-grid">
                <label className="field">
                  <span>Buyer Name</span>
                  <input
                    type="text"
                    value={editForm.buyerName}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, buyerName: e.target.value }))
                    }
                    placeholder="Enter buyer name"
                    maxLength={120}
                  />
                </label>

                <label className="field">
                  <span>Seller Name</span>
                  <input
                    type="text"
                    value={editForm.sellerName}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, sellerName: e.target.value }))
                    }
                    placeholder="Enter seller name"
                    maxLength={120}
                  />
                </label>
              </div>

              <div className="modal-grid">
                <label className="field">
                  <span>Payment Type</span>
                  <select
                    className="select-input"
                    value={editForm.paymentType}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, paymentType: e.target.value }))
                    }
                  >
                    <option value="">Not set</option>
                    <option value="UPI">UPI</option>
                    <option value="CDM">CDM</option>
                  </select>
                </label>

                <label className="field">
                  <span>Notes</span>
                  <input
                    type="text"
                    value={editForm.notes}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="Optional note"
                    maxLength={500}
                  />
                </label>
              </div>

              <div className="modal-preview">
                <div>
                  <span>Buy USDT</span>
                  <strong className="mono">
                    {editPreview ? formatUsdt(editPreview.buyUsdt) : '—'}
                  </strong>
                </div>
                <div>
                  <span>Sell USDT</span>
                  <strong className="mono">
                    {editPreview ? formatUsdt(editPreview.sellUsdt) : '—'}
                  </strong>
                </div>
                <div>
                  <span>Profit</span>
                  <strong
                    className={`mono ${
                      editPreview
                        ? editPreview.profit >= 0
                          ? 'text-green'
                          : 'text-red'
                        : ''
                    }`}
                  >
                    {editPreview
                      ? `${editPreview.profit >= 0 ? '+' : ''}${formatUsdt(
                          editPreview.profit
                        )} USDT`
                      : '—'}
                  </strong>
                </div>
              </div>

              {editError && <div className="alert-error">{editError}</div>}

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={closeEditModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={!editPreview || savingEdit}
                >
                  {savingEdit ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
