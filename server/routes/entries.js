import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { calculateTradeMetrics } from '../../shared/calc.js';

const router = Router();

router.use(requireAuth);

const ENTRY_COLUMNS =
  'id, user_id, buy_inr, buy_rate, buy_usdt, sell_inr, sell_rate, sell_usdt, profit, buyer_name, seller_name, payment_type, notes, created_at, updated_at';

function normalizePaymentType(val) {
  const upper = String(val || '').trim().toUpperCase();
  return upper === 'UPI' || upper === 'CDM' ? upper : '';
}

function formatEntryRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    buyInr: Number(row.buy_inr),
    buyRate: Number(row.buy_rate),
    buyUsdt: Number(row.buy_usdt),
    sellInr: Number(row.sell_inr),
    sellRate: Number(row.sell_rate),
    sellUsdt: Number(row.sell_usdt),
    profit: Number(row.profit),
    buyerName: row.buyer_name || '',
    sellerName: row.seller_name || '',
    paymentType: row.payment_type || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SORT_COLUMN_MAP = {
  createdAt: 'created_at',
  buyInr: 'buy_inr',
  sellInr: 'sell_inr',
  buyRate: 'buy_rate',
  sellRate: 'sell_rate',
  profit: 'profit',
};

const MAX_PAGE_SIZE = 500;

function parseDateBound(raw, isEnd) {
  const str = String(raw || '').trim();
  if (!str) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(str)
    ? `${str}T${isEnd ? '23:59:59.999' : '00:00:00.000'}Z`
    : str;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function buildEntriesWhere(userId, query = {}) {
  const conditions = ['user_id = $1'];
  const params = [userId];

  const search = String(query.search || '').trim();
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(`(buyer_name ILIKE $${idx} OR seller_name ILIKE $${idx} OR notes ILIKE $${idx})`);
  }

  const paymentType = normalizePaymentType(query.paymentType);
  if (paymentType) {
    params.push(paymentType);
    conditions.push(`payment_type = $${params.length}`);
  }

  const pnlType = String(query.pnlType || '').trim().toUpperCase();
  if (pnlType === 'PROFIT') {
    conditions.push('profit >= 0');
  } else if (pnlType === 'LOSS') {
    conditions.push('profit < 0');
  }

  const fromIso = parseDateBound(query.from, false);
  if (fromIso) {
    params.push(fromIso);
    conditions.push(`created_at >= $${params.length}`);
  }

  const toIso = parseDateBound(query.to, true);
  if (toIso) {
    params.push(toIso);
    conditions.push(`created_at <= $${params.length}`);
  }

  return {
    whereSql: conditions.join(' AND '),
    params,
  };
}

router.get('/', async (req, res) => {
  try {
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), MAX_PAGE_SIZE)
      : 50;
    const rawOffset = Number(req.query.offset);
    const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

    const sortKey = String(req.query.sortBy || '');
    const sortColumn = Object.prototype.hasOwnProperty.call(SORT_COLUMN_MAP, sortKey)
      ? SORT_COLUMN_MAP[sortKey]
      : 'created_at';
    const sortDir = String(req.query.sortDir || '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const { whereSql, params } = buildEntriesWhere(req.user.id, req.query);

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM pnl_entries WHERE ${whereSql}`,
      params
    );
    const total = countResult.rows[0]?.total || 0;

    const dataParams = [...params, limit, offset];
    const { rows } = await pool.query(
      `SELECT ${ENTRY_COLUMNS}
       FROM pnl_entries
       WHERE ${whereSql}
       ORDER BY ${sortColumn} ${sortDir}, id DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    return res.json({
      entries: rows.map(formatEntryRow),
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    });
  } catch (err) {
    console.error('Fetch entries error:', err);
    return res.status(500).json({ error: 'Failed to load PnL entries.' });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const { whereSql, params } = buildEntriesWhere(req.user.id, req.query);
    const { rows } = await pool.query(
      `SELECT
         COUNT(*)::int AS total_entries,
         COALESCE(SUM(buy_inr), 0) AS total_buy_inr,
         COALESCE(SUM(sell_inr), 0) AS total_sell_inr,
         COALESCE(SUM(profit), 0) AS total_profit,
         COALESCE(SUM(profit * sell_rate), 0) AS est_inr_profit,
         COUNT(*) FILTER (WHERE profit > 0)::int AS winning_trades,
         COALESCE(AVG(CASE WHEN buy_rate > 0 THEN ((sell_rate - buy_rate) / buy_rate) * 100 ELSE 0 END), 0) AS avg_spread_pct
       FROM pnl_entries
       WHERE ${whereSql}`,
      params
    );

    const row = rows[0] || {};
    const totalEntries = Number(row.total_entries) || 0;
    const winningTrades = Number(row.winning_trades) || 0;
    const summary = {
      totalEntries,
      totalBuyInr: Number(row.total_buy_inr) || 0,
      totalSellInr: Number(row.total_sell_inr) || 0,
      totalProfit: Number(row.total_profit) || 0,
      estInrProfit: Number(row.est_inr_profit) || 0,
      winningTrades,
      winRate: totalEntries > 0 ? (winningTrades / totalEntries) * 100 : 0,
      avgSpreadPct: Number(row.avg_spread_pct) || 0,
    };

    if (req.query.groupBy === 'day') {
      const timeZone = String(req.query.timeZone || 'UTC');
      try {
        new Intl.DateTimeFormat('en-US', { timeZone });
      } catch {
        return res.status(400).json({ error: 'Invalid time zone.' });
      }

      const timeZoneParam = params.length + 1;
      const dailyResult = await pool.query(
        `SELECT
           TO_CHAR((created_at AT TIME ZONE $${timeZoneParam})::date, 'YYYY-MM-DD') AS date,
           payment_type AS payment_type,
           COUNT(*)::int AS trades,
           COALESCE(SUM(buy_inr), 0) AS buy_inr,
           COALESCE(SUM(profit), 0) AS profit_usdt,
           COALESCE(SUM(profit * sell_rate), 0) AS est_inr_profit
         FROM pnl_entries
         WHERE ${whereSql}
         GROUP BY date, payment_type
         ORDER BY date`,
        [...params, timeZone]
      );

      return res.json({
        summary,
        daily: dailyResult.rows.map((dailyRow) => ({
          date: dailyRow.date,
          paymentType: dailyRow.payment_type || '',
          trades: Number(dailyRow.trades) || 0,
          buyInr: Number(dailyRow.buy_inr) || 0,
          profitUsdt: Number(dailyRow.profit_usdt) || 0,
          estInrProfit: Number(dailyRow.est_inr_profit) || 0,
        })),
      });
    }

    return res.json({
      summary,
    });
  } catch (err) {
    console.error('Fetch summary error:', err);
    return res.status(500).json({ error: 'Failed to load PnL summary.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const metrics = calculateTradeMetrics({
      buyInr: req.body?.buyInr,
      buyRate: req.body?.buyRate,
      sellInr: req.body?.sellInr,
      sellRate: req.body?.sellRate,
    });

    if (!metrics) {
      return res.status(400).json({ error: 'All INR and Rate fields must be positive numbers.' });
    }

    const buyerName = String(req.body?.buyerName || '').trim().slice(0, 120);
    const sellerName = String(req.body?.sellerName || '').trim().slice(0, 120);
    const paymentType = normalizePaymentType(req.body?.paymentType);
    const notes = String(req.body?.notes || '').trim().slice(0, 500);

    const { rows } = await pool.query(
      `INSERT INTO pnl_entries (user_id, buy_inr, buy_rate, buy_usdt, sell_inr, sell_rate, sell_usdt, profit, buyer_name, seller_name, payment_type, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${ENTRY_COLUMNS}`,
      [
        req.user.id,
        metrics.buyInr,
        metrics.buyRate,
        metrics.buyUsdt,
        metrics.sellInr,
        metrics.sellRate,
        metrics.sellUsdt,
        metrics.profit,
        buyerName,
        sellerName,
        paymentType,
        notes,
      ]
    );

    return res.status(201).json({ entry: formatEntryRow(rows[0]) });
  } catch (err) {
    console.error('Create entry error:', err);
    return res.status(500).json({ error: 'Failed to save entry.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return res.status(400).json({ error: 'Invalid entry ID.' });
    }

    const metrics = calculateTradeMetrics({
      buyInr: req.body?.buyInr,
      buyRate: req.body?.buyRate,
      sellInr: req.body?.sellInr,
      sellRate: req.body?.sellRate,
    });

    if (!metrics) {
      return res.status(400).json({ error: 'All INR and Rate fields must be positive numbers.' });
    }

    const buyerName = String(req.body?.buyerName || '').trim().slice(0, 120);
    const sellerName = String(req.body?.sellerName || '').trim().slice(0, 120);
    const paymentType = normalizePaymentType(req.body?.paymentType);
    const notes = String(req.body?.notes || '').trim().slice(0, 500);

    const { rows } = await pool.query(
      `UPDATE pnl_entries
       SET buy_inr = $1,
           buy_rate = $2,
           buy_usdt = $3,
           sell_inr = $4,
           sell_rate = $5,
           sell_usdt = $6,
           profit = $7,
           buyer_name = $8,
           seller_name = $9,
           payment_type = $10,
           notes = $11,
           updated_at = NOW()
       WHERE id = $12 AND user_id = $13
       RETURNING ${ENTRY_COLUMNS}`,
      [
        metrics.buyInr,
        metrics.buyRate,
        metrics.buyUsdt,
        metrics.sellInr,
        metrics.sellRate,
        metrics.sellUsdt,
        metrics.profit,
        buyerName,
        sellerName,
        paymentType,
        notes,
        entryId,
        req.user.id,
      ]
    );

    if (!rows[0]) {
      return res.status(404).json({ error: 'Entry not found.' });
    }

    return res.json({ entry: formatEntryRow(rows[0]) });
  } catch (err) {
    console.error('Update entry error:', err);
    return res.status(500).json({ error: 'Failed to update entry.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      return res.status(400).json({ error: 'Invalid entry ID.' });
    }

    const { rows } = await pool.query(
      'DELETE FROM pnl_entries WHERE id = $1 AND user_id = $2 RETURNING id',
      [entryId, req.user.id]
    );

    if (!rows[0]) {
      return res.status(404).json({ error: 'Entry not found.' });
    }

    return res.json({ deletedId: rows[0].id });
  } catch (err) {
    console.error('Delete entry error:', err);
    return res.status(500).json({ error: 'Failed to delete entry.' });
  }
});

export default router;
