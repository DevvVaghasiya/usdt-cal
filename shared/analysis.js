const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Returns a Date set to local midnight (00:00:00.000) of the Monday for the given date's week.
 */
export function getWeekStart(dateInput) {
  const d = new Date(dateInput);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

/**
 * Formats a Date into local YYYY-MM-DD key.
 */
export function toLocalDateKey(dateInput) {
  const d = new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Formats a Date into local YYYY-MM month key.
 */
export function toMonthKey(dateInput) {
  const d = new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatWeekRange(weekStart) {
  const start = new Date(weekStart);
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);

  const startStr = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const endStr = end.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

export function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function createEmptyDays(weekStart) {
  return DAY_LABELS.map((label, idx) => {
    const dayDate = new Date(weekStart);
    dayDate.setDate(dayDate.getDate() + idx);
    return {
      key: toLocalDateKey(dayDate),
      label,
      fullDate: dayDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      trades: 0,
      buyInr: 0,
      profitUsdt: 0,
      estInrProfit: 0,
    };
  });
}

function createBucket(key, label) {
  return {
    key,
    label,
    trades: 0,
    buyInr: 0,
    profitUsdt: 0,
    estInrProfit: 0,
    spreadSum: 0,
    avgSpreadPct: 0,
  };
}

function accumulateEntry(bucket, entry) {
  const estInr = Number(entry.profit) * Number(entry.sellRate);
  const spreadPct =
    Number(entry.buyRate) > 0
      ? ((Number(entry.sellRate) - Number(entry.buyRate)) / Number(entry.buyRate)) * 100
      : 0;

  bucket.trades += 1;
  bucket.buyInr += Number(entry.buyInr);
  bucket.profitUsdt += Number(entry.profit);
  bucket.estInrProfit += estInr;
  bucket.spreadSum += spreadPct;
  bucket.avgSpreadPct = bucket.spreadSum / bucket.trades;
}

/**
 * Aggregates saved PnL entries into weekly and monthly summaries and daily breakdowns.
 */
export function buildAnalysis(entries, referenceDate = new Date()) {
  const currentWeekStart = getWeekStart(referenceDate);
  const prevWeekStart = new Date(currentWeekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);

  const currentWeekKey = toLocalDateKey(currentWeekStart);
  const prevWeekKey = toLocalDateKey(prevWeekStart);

  const currentMonthKey = toMonthKey(referenceDate);
  const prevMonthDate = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1);
  const prevMonthKey = toMonthKey(prevMonthDate);

  const weekMap = new Map();
  const monthMap = new Map();

  // Ensure current week always exists so the weekly analyzer renders even with 0 trades this week
  weekMap.set(currentWeekKey, {
    ...createBucket(currentWeekKey, formatWeekRange(currentWeekStart)),
    weekStart: currentWeekStart,
    days: createEmptyDays(currentWeekStart),
  });

  for (const entry of entries || []) {
    const created = new Date(entry.createdAt);
    if (Number.isNaN(created.getTime())) continue;

    // Weekly bucket
    const wStart = getWeekStart(created);
    const wKey = toLocalDateKey(wStart);
    if (!weekMap.has(wKey)) {
      weekMap.set(wKey, {
        ...createBucket(wKey, formatWeekRange(wStart)),
        weekStart: wStart,
        days: createEmptyDays(wStart),
      });
    }
    const weekBucket = weekMap.get(wKey);
    accumulateEntry(weekBucket, entry);

    const dayKey = toLocalDateKey(created);
    const dayObj = weekBucket.days.find((d) => d.key === dayKey);
    if (dayObj) {
      dayObj.trades += 1;
      dayObj.buyInr += Number(entry.buyInr);
      dayObj.profitUsdt += Number(entry.profit);
      dayObj.estInrProfit += Number(entry.profit) * Number(entry.sellRate);
    }

    // Monthly bucket
    const mKey = toMonthKey(created);
    if (!monthMap.has(mKey)) {
      monthMap.set(mKey, createBucket(mKey, formatMonthLabel(mKey)));
    }
    accumulateEntry(monthMap.get(mKey), entry);
  }

  const weeklyHistory = Array.from(weekMap.values()).sort((a, b) =>
    b.key.localeCompare(a.key)
  );
  const monthlyHistory = Array.from(monthMap.values()).sort((a, b) =>
    b.key.localeCompare(a.key)
  );

  const currentWeek = weekMap.get(currentWeekKey);
  const previousWeek =
    weekMap.get(prevWeekKey) || {
      ...createBucket(prevWeekKey, formatWeekRange(prevWeekStart)),
      weekStart: prevWeekStart,
      days: createEmptyDays(prevWeekStart),
    };

  const currentMonth =
    monthMap.get(currentMonthKey) ||
    createBucket(currentMonthKey, formatMonthLabel(currentMonthKey));
  const previousMonth =
    monthMap.get(prevMonthKey) ||
    createBucket(prevMonthKey, formatMonthLabel(prevMonthKey));

  const weeksWithTrades = weeklyHistory.filter((w) => w.trades > 0);
  const bestWeek =
    weeksWithTrades.length > 0
      ? weeksWithTrades.reduce((best, w) => (w.profitUsdt > best.profitUsdt ? w : best))
      : null;

  const bestMonth =
    monthlyHistory.length > 0
      ? monthlyHistory.reduce((best, m) => (m.profitUsdt > best.profitUsdt ? m : best))
      : null;

  return {
    currentWeek,
    previousWeek,
    currentMonth,
    previousMonth,
    weeklyHistory,
    monthlyHistory,
    bestWeek,
    bestMonth,
  };
}

/**
 * Formats a USDT value compactly for calendar day tiles (e.g. 12.5₮, 1.2K₮).
 */
export function formatCompactUsdt(value) {
  const abs = Math.abs(Number(value) || 0);
  if (abs >= 1000000) return `${(abs / 1000000).toFixed(1)}M₮`;
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)}K₮`;
  if (abs >= 100) return `${abs.toFixed(0)}₮`;
  if (abs >= 10) return `${abs.toFixed(1)}₮`;
  return `${abs.toFixed(2)}₮`;
}

/**
 * Computes period bounds, label, and aggregated metrics for 'day' | 'week' | 'month' | 'year'.
 */
export function getPeriodSummary(entries, mode, anchorDate) {
  const ref = new Date(anchorDate);
  let start;
  let end;
  let label;

  if (mode === 'day') {
    start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
    end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 23, 59, 59, 999);
    label = start.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } else if (mode === 'week') {
    start = getWeekStart(ref);
    end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    label = formatWeekRange(start);
  } else if (mode === 'month') {
    start = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
    end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
    label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  } else {
    start = new Date(ref.getFullYear(), 0, 1, 0, 0, 0, 0);
    end = new Date(ref.getFullYear(), 11, 31, 23, 59, 59, 999);
    label = String(ref.getFullYear());
  }

  let trades = 0;
  let buyInr = 0;
  let profitUsdt = 0;
  let estInrProfit = 0;
  const matchingEntries = [];

  for (const entry of entries || []) {
    const created = new Date(entry.createdAt);
    if (Number.isNaN(created.getTime())) continue;
    if (created >= start && created <= end) {
      trades += 1;
      buyInr += Number(entry.buyInr);
      profitUsdt += Number(entry.profit);
      estInrProfit += Number(entry.profit) * Number(entry.sellRate);
      matchingEntries.push(entry);
    }
  }

  return {
    mode,
    start,
    end,
    label,
    trades,
    buyInr,
    profitUsdt,
    estInrProfit,
    entries: matchingEntries,
  };
}

/**
 * Builds a 7-column (Sun-Sat) calendar grid for the month of anchorDate.
 */
export function buildMonthCalendar(entries, anchorDate, todayDate = new Date()) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingEmpty = firstDay.getDay(); // 0 = Sun
  const todayKey = toLocalDateKey(todayDate);

  const dayMap = new Map();
  for (const entry of entries || []) {
    const created = new Date(entry.createdAt);
    if (Number.isNaN(created.getTime())) continue;
    if (created.getFullYear() !== year || created.getMonth() !== month) continue;

    const key = toLocalDateKey(created);
    if (!dayMap.has(key)) {
      dayMap.set(key, { trades: 0, profitUsdt: 0, estInrProfit: 0, buyInr: 0 });
    }
    const bucket = dayMap.get(key);
    bucket.trades += 1;
    bucket.profitUsdt += Number(entry.profit);
    bucket.estInrProfit += Number(entry.profit) * Number(entry.sellRate);
    bucket.buyInr += Number(entry.buyInr);
  }

  const days = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = new Date(year, month, d);
    const key = toLocalDateKey(date);
    const stats = dayMap.get(key) || { trades: 0, profitUsdt: 0, estInrProfit: 0, buyInr: 0 };
    days.push({
      dayNumber: d,
      key,
      date,
      isToday: key === todayKey,
      ...stats,
    });
  }

  return {
    year,
    month,
    monthLabel: firstDay.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    leadingEmpty,
    days,
  };
}
