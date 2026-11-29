// pricing.js - turns a fair-price range into an actual negotiation plan.
//
// counter  = ~88% of the fair low  (open low, leave room to move)
// settle   = 75% of the way to the fair high (where a calm deal usually lands)
// History of logged deals nudges the range slightly, capped at +-12%.

import { ITEMS, getItem, getMarket, marketWideBand, round10, round50 } from '../data/markets.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function pooledRange(item) {
  const rows = Object.values(item.prices || {});
  if (!rows.length) return [0, 0];
  const low = rows.reduce((sum, r) => sum + r[0], 0) / rows.length;
  const high = rows.reduce((sum, r) => sum + r[1], 0) / rows.length;
  return [round10(low), round10(high)];
}

function nudgeFor(itemKey, marketId, deals) {
  if (!Array.isArray(deals) || !deals.length) return 0;
  const hist = deals
    .filter((d) => d && d.itemKey === itemKey && (!marketId || d.marketId === marketId))
    .slice(-8);
  if (hist.length < 2) return 0;
  const base = getItem(itemKey);
  if (!base) return 0;
  const [rawLow, rawHigh] = base.prices[marketId] || pooledRange(base);
  const mid = (rawLow + rawHigh) / 2;
  const avg = hist.reduce((sum, d) => sum + (Number(d.final) || 0), 0) / hist.length;
  const drift = (avg - mid) * 0.25;
  return clamp(drift, -0.12 * rawLow, 0.15 * rawHigh);
}

/**
 * @returns {{
 *   known:boolean, low:number, high:number, unit:string, itemName:string|null,
 *   marketName:string|null, counter:number, settle:number, nudge:number,
 *   verdict:'cheap'|'fair'|'high'|'absurd'|null, perUnit:number|null,
 *   quotedTotal:number|null, suggestTotal:number|null, savings:number|null
 * }}
 */
export function analyze({ itemKey, marketId, price, quantity = 1, deals = [] } = {}) {
  const qty = Math.max(1, Math.round(Number(quantity) || 1));
  const item = getItem(itemKey);
  const market = marketId ? getMarket(marketId) : null;

  if (!item) {
    const band = marketWideBand(marketId || 'lajpat-nagar');
    const wide = { low: round10(band.low * 0.7), high: round10(band.high * 1.5) };
    return {
      known: false,
      low: wide.low,
      high: wide.high,
      unit: 'piece',
      itemName: null,
      marketName: market ? market.name : null,
      counter: round50(wide.low * 0.88),
      settle: round50(wide.low + (wide.high - wide.low) * 0.75),
      nudge: 0,
      verdict: verdictFor(price, wide.low, wide.high, qty),
      perUnit: price ? Math.round(price / qty) : null,
      quotedTotal: price ?? null,
      suggestTotal: null,
      savings: null
    };
  }

  const [baseLow, baseHigh] = item.prices[marketId] || pooledRange(item);
  const nudge = nudgeFor(itemKey, marketId, deals);
  const low = round10(Math.max(10, baseLow + nudge));
  const high = round10(Math.max(low + 20, baseHigh + nudge));

  const counter = round50(low * 0.88);
  const settle = round50(low + (high - low) * 0.75);
  const perUnit = price ? Math.round(price / qty) : null;
  const verdict = perUnit === null ? null : verdictFor(perUnit, low, high, 1);

  return {
    known: true,
    low,
    high,
    unit: item.unit,
    itemName: item.name,
    marketName: market ? market.name : null,
    counter,
    settle,
    nudge: Math.round(nudge),
    verdict,
    perUnit,
    quotedTotal: price ?? null,
    suggestTotal: qty > 1 ? round50(low * qty) : null,
    savings: price ? null : null
  };
}

function verdictFor(price, low, high, qty) {
  if (price === null || price === undefined) return null;
  const unitPrice = price / Math.max(1, qty);
  if (unitPrice <= low * 1.02) return 'cheap';
  if (unitPrice <= high) return 'fair';
  if (unitPrice <= high * 1.35) return 'high';
  return 'absurd';
}

export function savingsFor(quoted, final) {
  if (!quoted || !final) return null;
  const diff = Math.round(quoted - final);
  return diff > 0 ? diff : null;
}

export { ITEMS };
