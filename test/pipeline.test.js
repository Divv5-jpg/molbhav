// pipeline.test.js - full pipeline tests (nlu -> pricing -> reply -> pipeline).
// These run the same code path the browser uses for localRespond(), not just
// the parser in isolation.

import { localRespond } from '../public/lib/pipeline.js';
import { getItem, getMarket, MARKETS, ITEMS } from '../public/data/markets.js';
import assert from 'node:assert/strict';

function t(name, fn) {
  const done = false;
  // node:test discovers Test functions by name when called via describe/it,
  // but this file is run directly like nlu.test.js: define_test is from node:test.
}
import { describe, it, before, after } from 'node:test';

describe('localRespond full pipeline', () => {
  it('returns a fair range for "kurti 1200 bol raha hai" with market set', () => {
    const ctx = { marketId: 'lajpat-nagar' };
    const text = 'kurti 1200 bol raha hai';
    const result = localRespond(text, ctx);

    assert.ok(result.ok, 'pipeline reports ok');
    assert.equal(result.parsed.intent, 'quote');
    assert.equal(result.parsed.itemKey, 'cotton-kurti');
    assert.equal(result.parsed.price, 1200);
    assert.ok(result.analysis, 'analysis present');
    assert.equal(result.analysis.known, true);
    assert.equal(result.analysis.low, 450);
    assert.equal(result.analysis.high, 600);
    assert.equal(result.analysis.counter, 400);
    assert.equal(result.analysis.settle, 550);
    assert.equal(result.analysis.verdict, 'absurd');
    assert.ok(result.reply);
    assert.equal(result.reply.lang, 'hi-IN');
    assert.match(result.reply.text, /fair/i);
    assert.match(result.reply.text, /chaar sau pachaas/i);
    assert.match(result.reply.text, /chhe sau/i);
  });

  it('knows the kurti item key maps to cotton-kurti in Lajpat Nagar', () => {
    const kurti = getItem('cotton-kurti');
    assert.ok(kurti);
    assert.equal(kurti.name, 'cotton kurti');
    assert.ok(('lajpat-nagar' in kurti.prices));
    const [low, high] = kurti.prices['lajpat-nagar'];
    assert.equal(low, 450);
    assert.equal(high, 600);
  });

  it('market id lajpat-nagar resolves to Lajpat Nagar', () => {
    const m = getMarket('lajpat-nagar');
    assert.ok(m);
    assert.equal(m.name, 'Lajpat Nagar');
    assert.equal(m.city, 'Delhi');
  });

  it('typed and spoken use the same localRespond code path', () => {
    const spoken = localRespond('kurti 1200 bol raha hai', { marketId: 'lajpat-nagar' });
    const typed = localRespond('kurti 1200', { marketId: 'lajpat-nagar' });
    assert.equal(spoken.parsed.intent, 'quote');
    assert.equal(typed.parsed.intent, 'quote');
    assert.equal(spoken.analysis.counter, typed.analysis.counter);
  });

  it('missing market asks the user rather than falling back to repeat', () => {
    const result = localRespond('kurti 1200', { marketId: null });
    assert.equal(result.parsed.intent, 'quote');
    // Without a market and without a prior item, the reply should ask what
    // is missing instead of treating the utterance as unclear.
    assert.ok(result.reply);
    assert.equal(result.parsed.ask, 'item');
  });
});
