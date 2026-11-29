// pipeline.js - one utterance in, one complete response out.
//
// Shared by the browser (offline fallback) and the server (LLM-assisted path)
// so both always agree on prices, counters and wording.

import { understand } from './nlu.js';
import { analyze, savingsFor } from './pricing.js';
import { compose } from './reply.js';
import { getItem, getMarket } from '../data/markets.js';

export function localRespond(transcript, ctx = {}) {
  return finalize(understand(transcript, ctx), ctx);
}

/**
 * @param {object} parsed
 * @param {object} ctx { marketId, lastItemKey, lastQuoted, lastCounter, deals, pendingConfirm, lastReply }
 * @returns {{ok:boolean, parsed:object, analysis:object|null, reply:object,
 *            deal:object|null, pending:object|null, counter:number|null}}
 */
export function finalize(parsed, ctx = {}) {
  const eff = { ...parsed };
  const out = {
    ok: eff.intent !== 'unclear',
    parsed: eff,
    analysis: null,
    reply: null,
    deal: null,
    pending: null,
    counter: null
  };

  const marketId = eff.marketId || ctx.marketId || null;
  eff.marketId = marketId;

  // "five fifty le liya" - the item was named in the previous turn
  if (!eff.itemKey && !eff.ambiguous.length && !eff.itemUnknown && ctx.lastItemKey &&
      (eff.intent === 'quote' || eff.intent === 'deal_logged')) {
    const item = getItem(ctx.lastItemKey);
    if (item) {
      eff.itemKey = item.key;
      eff.itemName = item.name;
      eff.inheritedItem = true;
    }
  }

  const needsAnalysis =
    (eff.intent === 'quote' || eff.intent === 'deal_logged' || eff.intent === 'confirm') &&
    eff.price !== null && eff.price !== undefined;

  if (needsAnalysis) {
    out.analysis = analyze({
      itemKey: eff.itemKey,
      marketId,
      price: eff.price,
      quantity: eff.quantity,
      deals: ctx.deals || []
    });
  }

  if (eff.intent === 'deal_logged' && eff.price) {
    const quoted = eff.quotedReference || ctx.lastQuoted || null;
    eff.savedAmount = savingsFor(quoted, eff.price);
    const item = getItem(eff.itemKey);
    const market = marketId ? getMarket(marketId) : null;
    out.deal = {
      id: `deal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      itemKey: eff.itemKey,
      item: item ? item.name : eff.itemName || 'item',
      marketId,
      market: market ? market.name : null,
      quoted: quoted || null,
      final: eff.price,
      quantity: Math.max(1, Math.round(eff.quantity || 1)),
      unit: item ? item.unit : 'piece',
      at: new Date().toISOString()
    };
  }

  const reply = compose(eff, { analysis: out.analysis, ctx, approx: Boolean(ctx.approx) });
  out.reply = reply;
  if (reply.counter) out.counter = reply.counter;
  if (reply.pending) out.pending = reply.pending;
  return out;
}
