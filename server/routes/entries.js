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

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${ENTRY_COLUMNS}
       FROM pnl_entries
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );
    return res.json({ entries: rows.map(formatEntryRow) });
  } catch (err) {
    console.error('Fetch entries error:', err);
    return res.status(500).json({ error: 'Failed to load PnL entries.' });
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
