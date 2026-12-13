/**
 * Computes buying USDT, selling USDT, and profit (buying USDT - selling USDT).
 * Returns null if any required input is missing or non-positive.
 */
export function calculateTradeMetrics({ buyInr, buyRate, sellInr, sellRate }) {
  const bInr = Number(buyInr);
  const bRate = Number(buyRate);
  const sInr = Number(sellInr);
  const sRate = Number(sellRate);

  if (
    !Number.isFinite(bInr) || bInr <= 0 ||
    !Number.isFinite(bRate) || bRate <= 0 ||
    !Number.isFinite(sInr) || sInr <= 0 ||
    !Number.isFinite(sRate) || sRate <= 0
  ) {
    return null;
  }

  const buyUsdt = bInr / bRate;
  const sellUsdt = sInr / sRate;
  const profit = buyUsdt - sellUsdt;

  return {
    buyInr: bInr,
    buyRate: bRate,
    buyUsdt,
    sellInr: sInr,
    sellRate: sRate,
    sellUsdt,
    profit,
  };
}

/**
 * Computes USDT from INR and Rate (INR / Rate), or null if invalid.
 */
export function calculateUsdt(inr, rate) {
  const inrNum = Number(inr);
  const rateNum = Number(rate);
  if (!Number.isFinite(inrNum) || inrNum <= 0 || !Number.isFinite(rateNum) || rateNum <= 0) {
    return null;
  }
  return inrNum / rateNum;
}
