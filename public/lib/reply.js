// reply.js - what MolBhav actually says out loud.
//
// Rules enforced here: under 20 words, one calm thought, no lists, no
// markdown, same language mix the user spoke in.

import { spoken } from './numbers.js';
import { phrase } from './phrasebook.js';
import { getItem, getMarket, round50 } from '../data/markets.js';

function mixOf(parsed) {
  return parsed.mix === 'english' ? 'english' : 'hinglish';
}

/** Numbers start sentences, so "... chhe sau. chaar sau bolo" needs a capital. */
function polish(text) {
  return String(text || '').replace(/(^|[.!?]\s+)([a-z])/g, (m, pre, ch) => pre + ch.toUpperCase());
}

function langOf(mix) {
  return mix === 'english' ? 'en-IN' : 'hi-IN';
}

/**
 * @param {object} parsed  output of nlu.understand
 * @param {{analysis?:object, ctx?:object}} opts
 * @returns {{text:string, roman?:string, lang:string, display:string, slow:boolean, counter?:number}}
 */
export function compose(parsed, { analysis = null, ctx = {}, approx = false } = {}) {
  const mix = mixOf(parsed);
  const en = mix === 'english';
  const say = (n) => spoken(n, mix);
  const reply = (text, extra = {}) => ({
    text: polish(text),
    lang: langOf(mix),
    display: polish(text),
    slow: false,
    ...extra
  });

  switch (parsed.intent) {
    case 'set_market': {
      const market = getMarket(parsed.marketId);
      const name = market ? market.name : parsed.marketName || 'Market';
      return reply(en
        ? `${name} noted. Now tell me the item and the price.`
        : `${name} noted. Ab item aur rate bolo.`, { market: market || null });
    }

    case 'repeat': {
      const last = ctx.lastReply;
      if (last && last.text) {
        return {
          text: polish(last.text),
          roman: last.roman,
          lang: last.lang || langOf(mix),
          display: polish(last.display || last.text),
          slow: true
        };
      }
      return reply(en ? 'Nothing to repeat yet. Say an item and price.' : 'Abhi kuch bola nahi. Item aur rate bolo.');
    }

    case 'lower': {
      const base = ctx.lastCounter || (analysis && analysis.counter) || 0;
      if (!base) {
        return reply(en ? 'Tell me an item and price first.' : 'Pehle item aur rate bolo.');
      }
      const next = Math.max(20, round50(base * 0.92));
      return reply(
        en
          ? `Counter now ${say(next)}. Do not go above ${say(base)}.`
          : `Counter ${say(next)}. ${say(base)} se upar mat jao.`,
        { counter: next }
      );
    }

    case 'walk_away': {
      const verdict = ctx.lastVerdict;
      if (verdict === 'cheap' || verdict === 'fair') {
        return reply(en
          ? 'This price is fair. Do not walk away, take it.'
          : 'Fair hai, chhodne ki zaroorat nahi. Le lo.');
      }
      if (!verdict) {
        return reply(en ? 'No price heard yet. Say the quote first.' : 'Rate nahi suna. Pehle quote bolo.');
      }
      return reply(en
        ? 'Walk away at that price. Try two other stalls.'
        : 'Is rate pe chhod do. Doosri dukaan try karo.');
    }

    case 'phrase_help': {
      if (!parsed.targetLanguage) {
        return reply(en ? 'Which language should I speak in?' : 'Kis bhasha mein bolun?', { ask: 'language' });
      }
      const kind = parsed.offer ? 'too_high' : 'ask_lower';
      const p = phrase(parsed.targetLanguage.code, kind, { number: parsed.offer || '' });
      if (!p) {
        return reply(en ? 'I do not have that language yet.' : 'Us bhasha ka phrase nahi hai abhi.');
      }
      return {
        text: p.native,
        roman: p.roman,
        lang: p.tag,
        display: polish(`${p.native}  ·  ${p.roman}`),
        slow: false,
        phrase: true,
        languageName: p.name
      };
    }

    case 'deal_logged': {
      if (!parsed.price) {
        return reply(en ? 'What did you pay? Say the final price.' : 'Kitne mein liya? Final rate bolo.', { ask: 'price' });
      }
      const item = getItem(parsed.itemKey);
      const name = item ? item.name : 'item';
      const saved = parsed.savedAmount;
      if (saved && saved > 0) {
        return reply(en
          ? `Done, saved. ${name} at ${say(parsed.price)}, ${say(saved)} under the ask.`
          : `Done, saved. ${name} ${say(parsed.price)} mein, ${say(saved)} bacha.`);
      }
      return reply(en
        ? `Done, saved. ${name} at ${say(parsed.price)}.`
        : `Done, saved. ${name} ${say(parsed.price)} mein.`);
    }

    case 'deny':
      return reply(en ? 'Okay, say the price again.' : 'Theek hai, rate dobara bolo.', { ask: 'price' });

    case 'quote':
    default:
      return composeQuote(parsed, { analysis, ctx, mix, en, say, reply, approx });
  }
}

function composeQuote(parsed, { analysis, ctx, mix, en, say, reply, approx }) {
  if (parsed.ambiguous && parsed.ambiguous.length === 2) {
    const [a, b] = parsed.ambiguous;
    return reply(en ? `Which one, ${a.name} or ${b.name}?` : `${cap(a.name)} ya ${cap(b.name)}?`, { ask: 'item' });
  }
  if (!parsed.itemKey && !ctx.lastItemKey && !parsed.itemUnknown) {
    return reply(en ? 'Which item? Say it again.' : 'Kaunsa item? Dobara bolo.', { ask: 'item' });
  }
  if (!parsed.price || !analysis) {
    return reply(en ? 'What price did the seller say?' : 'Rate kitna bola? Dobara bolo.', { ask: 'price' });
  }
  if (parsed.needsConfirm) {
    return reply(en ? `${say(parsed.price)}, right?` : `${say(parsed.price)}, sahi?`, {
      confirm: true,
      pending: { type: 'price', value: parsed.price, itemKey: parsed.itemKey, quantity: parsed.quantity }
    });
  }

  const qty = Math.max(1, Math.round(parsed.quantity || 1));
  const { low, high, counter, settle, known, verdict } = analysis;

  if (!known) {
    return reply(en
      ? `Not sure about this one. Rough range ${say(low)} to ${say(high)}. Check two more stalls.`
      : `Pakka nahi hai. Motta ${say(low)} se ${say(high)}. Do aur stall check karo.`);
  }

  if (qty > 1) {
    const per = Math.round(parsed.price / qty);
    const total = analysis.suggestTotal || round50(low * qty);
    const who = qty === 2 ? (en ? 'both' : 'dono') : qty === 3 ? (en ? 'all three' : 'teeno') : (en ? `${qty} pieces` : `${qty} ke`);
    if (verdict === 'cheap' || verdict === 'fair') {
      return reply(en
        ? `Each one is ${say(per)}, that is fair. Offer ${say(total)} for ${who}.`
        : `Har ek ${say(per)} sahi hai. ${say(total)} bolo ${who} ke liye.`,
        { counter: total });
    }
    return reply(en
      ? `Each one is ${say(per)}, that is high. Offer ${say(total)} for ${who}.`
      : `Har ek ${say(per)} zyada hai. ${say(total)} bolo ${who} ke liye.`,
      { counter: total });
  }

  // The model was slow or down: give a fast approximate read from the sample
  // data (midpoint of the range, counter near 70% of the fair low) and say so.
  if (approx) {
    const mid = round50((low + high) / 2);
    const start = round50(low * 0.7);
    return reply(en
      ? `Approximate. Fair is ${say(low)} to ${say(high)}, around ${say(mid)}. Start at ${say(start)}.`
      : `Ye andaza hai. Fair ${say(low)} se ${say(high)}, beech ${say(mid)}. ${say(start)} se shuru karo.`);
  }

  if (verdict === 'cheap') {
    return reply(en
      ? `Honestly ${say(parsed.price)} is already fair. Take it.`
      : `${say(parsed.price)} already fair hai, le lo. Koi bhav mat karo.`,
      { counter: low });
  }

  if (verdict === 'fair') {
    return reply(en
      ? `${say(parsed.price)} is fair, inside ${say(low)} to ${say(high)}. One try at ${say(counter)}.`
      : `${say(parsed.price)} fair hai, ${say(low)} se ${say(high)} mein. ${say(counter)} try karo.`,
      { counter });
  }

  if (verdict === 'high') {
    return reply(en
      ? `Fair rate is ${say(low)} to ${say(high)}. Counter at ${say(counter)}, settle near ${say(settle)}.`
      : `Fair rate ${say(low)} se ${say(high)} hai. ${say(counter)} bolo, ${say(settle)} pe settle karo.`,
      { counter });
  }

  return reply(en
    ? `Too high. Fair is ${say(low)} to ${say(high)}. Counter ${say(counter)}, stop at ${say(settle)}.`
    : `Ye bahut zyada hai. Fair ${say(low)} se ${say(high)}. ${say(counter)} bolo, ${say(settle)} tak jao.`,
    { counter });
}

function cap(s) {
  const str = String(s || '');
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export const UNSET = {
  repeat: ['Thoda dobara bolo.', 'Please say that again.'],
  noMic: ['Mic nahi mila. Neeche likh do.', 'No microphone found. Type below.'],
  keyNotSet: ['Key not set.', 'Key not set.']
};
