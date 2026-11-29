import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseAmounts, pickPrice, parseQuantity, numberToHindi, numberToEnglish
} from '../public/lib/numbers.js';
import { understand } from '../public/lib/nlu.js';
import { localRespond } from '../public/lib/pipeline.js';
import { analyze } from '../public/lib/pricing.js';

const single = (text) => {
  const amounts = parseAmounts(text);
  const best = pickPrice(amounts);
  return best ? best.value : null;
};

test('Hindi number words', () => {
  assert.equal(single('paanch sau'), 500);
  assert.equal(single('barah sau'), 1200);
  assert.equal(single('dedh sau'), 150);
  assert.equal(single('dhai sau'), 250);
  assert.equal(single('saade chaar sau'), 450);
  assert.equal(single('do hazaar paanch sau'), 2500);
  assert.equal(single('ek hazaar do sau'), 1200);
  assert.equal(single('paanch sau pachaas'), 550);
  assert.equal(single('solah sau'), 1600);
  assert.equal(single('paune do sau'), 175);
});

test('digits and English number words', () => {
  assert.equal(single('1200'), 1200);
  assert.equal(single('1,200'), 1200);
  assert.equal(single('1200rs'), 1200);
  assert.equal(single('twelve hundred'), 1200);
  assert.equal(single('five fifty'), 550);
  assert.equal(single('one thousand'), 1000);
  assert.equal(single('2k'), 2000);
});

test('spoken forms round-trip the values we show', () => {
  assert.equal(numberToHindi(1200), 'barah sau');
  assert.equal(numberToHindi(550), 'paanch sau pachaas');
  assert.equal(numberToHindi(400), 'chaar sau');
  assert.equal(numberToEnglish(450), 'four hundred fifty');
  assert.equal(numberToEnglish(1200), 'twelve hundred');
});

test('bundles separate quantity from price', () => {
  const qty = parseQuantity('do ke liye one thousand bol raha hai');
  assert.equal(qty.value, 2);

  const parsed = understand('do ke liye one thousand bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(parsed.intent, 'quote');
  assert.equal(parsed.quantity, 2);
  assert.equal(parsed.price, 1000);
});

test('market, quote, bundle, phrase, deal, commands', () => {
  assert.equal(understand('Lajpat Nagar').intent, 'set_market');
  assert.equal(understand('Lajpat Nagar').marketId, 'lajpat-nagar');

  const quote = understand('cotton kurti barah sau bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(quote.intent, 'quote');
  assert.equal(quote.itemKey, 'cotton-kurti');
  assert.equal(quote.price, 1200);

  const phrase = understand("tell him politely in Kannada that eight hundred is too high, I'll pay five hundred");
  assert.equal(phrase.intent, 'phrase_help');
  assert.equal(phrase.targetLanguage.code, 'kn');
  assert.equal(phrase.offer, 500);

  const deal = understand('five fifty mein le liya', { marketId: 'lajpat-nagar', lastItemKey: 'cotton-kurti' });
  assert.equal(deal.intent, 'deal_logged');
  assert.equal(deal.price, 550);

  assert.equal(understand('kam karo').intent, 'lower');
  assert.equal(understand('chhod du').intent, 'walk_away');
  assert.equal(understand('phir se bolo').intent, 'repeat');
  assert.equal(understand('hmm').intent, 'unclear');
});

test('ambiguous item asks a question instead of guessing', () => {
  const parsed = understand('phone twelve hundred bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(parsed.intent, 'quote');
  assert.equal(parsed.itemKey, null);
  assert.equal(parsed.ambiguous.length, 2);
  const result = localRespond('phone twelve hundred bol raha hai', { marketId: 'lajpat-nagar' });
  assert.match(result.reply.text, /cover|screen/i);
});

test('low-confidence price is read back before it is acted on', () => {
  const result = localRespond('kurti paanch bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(result.parsed.needsConfirm, true);
  assert.match(result.reply.text, /sahi\?/);
});

test('read-back confirmation completes the quote', () => {
  const ctx = {
    marketId: 'lajpat-nagar',
    lastItemKey: 'cotton-kurti',
    pendingConfirm: { type: 'price', value: 1200, itemKey: 'cotton-kurti', quantity: 1 }
  };
  const parsed = understand('haan sahi', ctx);
  assert.equal(parsed.intent, 'confirm');
  assert.equal(parsed.price, 1200);

  const result = localRespond('haan sahi', ctx);
  assert.equal(result.analysis.verdict, 'absurd');
  assert.equal(result.analysis.counter, 400);
});

test('fair range math matches the product example', () => {
  const plan = analyze({ itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', price: 1200, quantity: 1 });
  assert.equal(plan.low, 450);
  assert.equal(plan.high, 600);
  assert.equal(plan.counter, 400);
  assert.equal(plan.settle, 550);
});

test('bundle pricing suggests a total near the fair low', () => {
  const plan = analyze({ itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', price: 1000, quantity: 2 });
  assert.equal(plan.perUnit, 500);
  assert.equal(plan.suggestTotal, 900);
  const result = localRespond('do ke liye one thousand bol raha hai', {
    marketId: 'lajpat-nagar',
    lastItemKey: 'cotton-kurti'
  });
  assert.match(result.reply.text, /nau sau/i);
});

test('unknown item stays honest and suggests other stalls', () => {
  const result = localRespond('drone do hazaar bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(result.parsed.intent, 'quote');
  assert.equal(result.parsed.itemKey, null);
  assert.match(result.reply.text, /Pakka nahi hai/);
  assert.match(result.reply.text, /stall/);
});

test('already-fair price is acknowledged honestly', () => {
  const result = localRespond('cotton kurti paanch sau bol raha hai', { marketId: 'lajpat-nagar' });
  assert.equal(result.analysis.verdict, 'fair');
  assert.match(result.reply.text, /fair/i);
});

test('logged deals shift later ranges slightly', () => {
  const base = analyze({ itemKey: 'cotton-kurti', marketId: 'lajpat-nagar' });
  const deals = [
    { itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', final: 780, quoted: 1200 },
    { itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', final: 800, quoted: 1200 },
    { itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', final: 760, quoted: 1100 }
  ];
  const nudged = analyze({ itemKey: 'cotton-kurti', marketId: 'lajpat-nagar', deals });
  assert.ok(nudged.low > base.low, 'range should move up after high final prices');
  assert.ok(nudged.high > base.high);
  assert.ok(nudged.nudge <= 0.15 * base.high + 1);
});

test('deal logging produces a storable record', () => {
  const ctx = { marketId: 'lajpat-nagar', lastItemKey: 'cotton-kurti', lastQuoted: 1200 };
  const result = localRespond('five fifty mein le liya', ctx);
  assert.ok(result.deal);
  assert.equal(result.deal.final, 550);
  assert.equal(result.deal.quoted, 1200);
  assert.equal(result.deal.item, 'cotton kurti');
  assert.equal(result.deal.market, 'Lajpat Nagar');
  assert.match(result.reply.text, /Done, saved/);
});

test('every spoken reply stays short', () => {
  const cases = [
    ['cotton kurti barah sau bol raha hai', { marketId: 'lajpat-nagar' }],
    ['do ke liye one thousand bol raha hai', { marketId: 'lajpat-nagar' }],
    ['jeans sirf saat sau', { marketId: 'sarojini-nagar' }],
    ['Lajpat Nagar', {}],
    ['kam karo', { lastCounter: 400 }],
    ['chhod du', { lastVerdict: 'absurd' }],
    ['five fifty mein le liya', { marketId: 'lajpat-nagar', lastItemKey: 'cotton-kurti' }]
  ];
  for (const [text, ctx] of cases) {
    const { reply } = localRespond(text, ctx);
    const words = reply.text.trim().split(/\s+/).length;
    assert.ok(words <= 20, `reply too long (${words}): ${reply.text}`);
    assert.ok(!/[*#]|\n/.test(reply.text), `markdown leaked: ${reply.text}`);
  }
});

test('phrase help returns the target language and a roman fallback', () => {
  const result = localRespond("tell him in Kannada that eight hundred is too high, I'll pay five hundred");
  assert.equal(result.reply.lang, 'kn-IN');
  assert.ok(result.reply.text.length > 5);
  assert.ok(result.reply.roman.includes('500'));
});
