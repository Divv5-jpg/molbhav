// nlu.js - turns one spoken sentence into a bargaining instruction.
//
// Works fully offline: no model, no key. When an LLM is configured the server
// can supply a parse too, but this is the fallback that always runs (and the
// path that keeps replies under 20 words and inside the sample data).

import { MARKETS, ITEMS } from '../data/markets.js';
import {
  normalize,
  parseAmounts,
  parseQuantity,
  pickPrice,
  languageMix,
  isNumberToken
} from './numbers.js';
import { findLanguageIn } from './phrasebook.js';

const RE = {
  repeat: /\b(phir se|fir se|dobara|dubara|repeat|ek baar phir|wapas bolo|phir bolo|again)\b/,
  lower: /\b(kam karo|kam kar|kam kar do|kam kardo|thoda kam|aur kam|kuch kam|kam kijiye|lower|reduce|kam ho)\b/,
  walkAway: /\b(chhod du|chhod du|chhod dun|chhod doon|chhod do|chhod dena|chhod du kya|walk away|na lena|rehne do|rehne de|skip karo|skip)\b/,
  deal: /\b(le li|le liya|le liye|le lia|kharid liya|khareed liya|mil gaya|milgaya|de diya|dediya|final|settle|ho gaya|pakka kar|le lunga|le liya hai)\b/,
  phrase: /\b(bolo|bol ke|bolna|kaise bolu|kaise bole|kaise bolun|tell him|tell her|tell them|kaho|kehna|kehta|bata do|batana|translate|how do i say)\b/,
  affirm: /\b(haan|han|ha|haa|yes|yeah|yep|sahi|sahih|theek|thik|bilkul|correct|right|ok|okay|sahi hai)\b/,
  deny: /\b(nahi|nahin|nhi|na|no|nope|galat|wrong|incorrect|badlo|change)\b/,
  'question.walk': /\?$/
};

const COMMAND_WORDS = new Set([
  'haan', 'han', 'ha', 'nahi', 'nahin', 'nhi', 'yes', 'no', 'repeat', 'again',
  'kam', 'chhod', 'chhodu', 'skip', 'dobara', 'phir'
]);

// Words that can surround a price without naming an item. Anything left over
// after removing these and the number words is treated as an item we do not
// have data for ("drone", "tripod"), which earns an honest wide range.
const NON_NOUN = new Set([
  'hai', 'tha', 'the', 'hain', 'bol', 'bola', 'boli', 'bola', 'raha', 'rahi',
  'rahe', 'mein', 'me', 'ke', 'ka', 'ki', 'ko', 'se', 'aur', 'is', 'ye', 'yeh',
  'woh', 'kya', 'kuch', 'bhi', 'sirf', 'bas', 'mat', 'abhi', 'please', 'pls',
  'sasta', 'sasti', 'mehnga', 'mehanga', 'mahanga', 'kam', 'zyada', 'jyada',
  'bohot', 'bahut', 'bhai', 'bhaiya', 'sir', 'madam', 'didi', 'ji', 'yaar',
  'de', 'do', 'lo', 'le', 'lena', 'dena', 'dedo', 'karo', 'kar', 'chalo', 'chal',
  'price', 'rate', 'daam', 'dam', 'rupees', 'rupee', 'rupaye', 'rs', 'inr',
  'piece', 'pieces', 'pc', 'pcs', 'nag', 'adad', 'nos', 'liye', 'dono', 'teeno',
  'final', 'total', 'each', 'per', 'how', 'much', 'what', 'it', 'for', 'and',
  'to', 'at', 'a', 'i', 'll', 'you', 'him', 'her', 'them', 'in', 'that', 'too',
  'high', 'low', 'want', 'pay', 'give', 'take', 'sell', 'seller', 'shop',
  'stall', 'market', 'more', 'less', 'than', 'this', 'ok', 'okay', 'done',
  'kar', 'ra', 'ha', 'na', 'ya', 'par', 'pe', 'tak', 'hi', 'ho', 'gaya', 'gayi',
  'bata', 'batao', 'bataiye', 'suno', 'dekho', 'chahiye', 'mil', 'dekh', 'kaisa'
]);

function unknownNouns(tokens) {
  const marketWords = new Set();
  for (const m of MARKETS) {
    for (const alias of [m.name, ...m.aliases]) {
      for (const w of alias.toLowerCase().split(' ')) marketWords.add(w);
    }
  }
  return tokens.filter((t) =>
    t.length >= 3 &&
    !NON_NOUN.has(t) &&
    !marketWords.has(t) &&
    !isNumberToken(t)
  );
}

function textOf(tokens) {
  return ' ' + tokens.join(' ') + ' ';
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/** Are all words of the alias present, in order, in the token list? */
function sequenceScore(words, tokens) {
  let at = 0;
  let lastIndex = -2;
  let contiguous = true;
  for (const w of words) {
    const found = tokens.indexOf(w, at);
    if (found === -1) return 0;
    if (lastIndex + 1 !== found) contiguous = false;
    lastIndex = found;
    at = found + 1;
  }
  if (words.length > 1) return contiguous ? 2 + words.length + 0.5 : 2 + words.length;
  return 2.5;
}

export function matchItems(text) {
  const tokens = normalize(text);
  const scored = [];
  for (const item of ITEMS) {
    let best = 0;
    for (const alias of [item.name, ...item.aliases]) {
      const words = alias.toLowerCase().split(' ').filter(Boolean);
      const score = sequenceScore(words, tokens);
      if (score > best) best = score;
    }
    if (best === 0) {
      for (const alias of [item.name, ...item.aliases]) {
        const words = alias.toLowerCase().split(' ').filter((w) => w.length >= 4);
        for (const tok of tokens) {
          if (tok.length < 4) continue;
          if (words.some((w) => levenshtein(tok, w) <= 1)) {
            best = Math.max(best, 1.8);
            break;
          }
        }
        if (best) break;
      }
    }
    if (best > 0) scored.push({ item, score: best });
  }
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) return { item: null, ambiguous: [] };
  const top = scored[0];
  const rivals = scored.filter((s) => s.item.key !== top.item.key && top.score - s.score < 0.5);
  if (rivals.length) {
    return {
      item: null,
      ambiguous: [top.item, ...rivals.map((r) => r.item)].slice(0, 2)
    };
  }
  return { item: top.item, ambiguous: [] };
}

export function detectMarket(text) {
  const low = ' ' + normalize(text).join(' ') + ' ';
  let best = null;
  for (const market of MARKETS) {
    for (const alias of [market.name, ...market.aliases]) {
      const a = alias.toLowerCase();
      if (low.includes(' ' + a + ' ') || low.includes(' ' + a)) {
        if (!best || a.length > best.alias.length) best = { market, alias: a };
      }
    }
  }
  return best ? best.market : null;
}


const DEV_WORDS = [
  ['बारह सौ', 'barah sau'], ['पांच सौ', 'paanch sau'], ['पाँच सौ', 'paanch sau'],
  ['डेढ़ सौ', 'dedh sau'], ['ढाई सौ', 'dhai sau'], ['साढ़े चार सौ', 'saade chaar sau'],
  ['दो हज़ार', 'do hazaar'], ['एक हज़ार', 'ek hazaar'], ['हज़ार', 'hazaar'], ['हजार', 'hazaar'],
  ['बोल रहा है', 'bol raha hai'], ['बोल रहे हैं', 'bol rahe hain'],
  ['कुर्ती', 'kurti'], ['कुर्ता', 'kurta'], ['जींस', 'jeans'], ['चप्पल', 'chappal'],
  ['सैंडल', 'sandal'], ['बैग', 'bag'], ['कॉटन', 'cotton'], ['के लिए', 'ke liye'],
  ['दो', 'do'], ['सौ', 'sau'], ['में', 'mein'], ['ले लिया', 'le liya'],
  ['लिया', 'liya'], ['कम करो', 'kam karo'], ['छोड़ दूं', 'chhod du'], ['फिर से बोलो', 'phir se bolo'],
  ['लाजपत नगर', 'lajpat nagar'], ['सरोजिनी नगर', 'sarojini nagar'], ['कमर्शियल स्ट्रीट', 'commercial street']
];

function cleanInput(text) {
  let s = String(text || '')
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/[\u20B9\u0964]/g, ' ');
  for (const [dev, roman] of DEV_WORDS) s = s.split(dev).join(' ' + roman + ' ');
  return s.replace(/[.,?!]+\s*$/, '').replace(/\s+/g, ' ').trim();
}

/**
 * Main entry point. One utterance in, one instruction out.
 * @param {string} text spoken transcript
 * @param {object} ctx { marketId, lastItemKey, lastQuoted, lastQuantity, pendingConfirm, lastLanguage }
 */
export function understand(text, ctx = {}) {
  const raw = cleanInput(text);
  const tokens = normalize(raw);
  const mix = languageMix(raw);
  const out = {
    intent: 'unclear',
    transcript: raw,
    mix,
    itemKey: null,
    itemName: null,
    ambiguous: [],
    price: null,
    priceConfidence: 0,
    priceRaw: null,
    quantity: 1,
    marketId: ctx.marketId || null,
    marketName: null,
    marketMentioned: false,
    targetLanguage: null,
    offer: null,
    needsConfirm: false,
    itemUnknown: false,
    ask: null
  };

  if (!tokens.length) {
    out.ask = 'repeat';
    return out;
  }

  const market = detectMarket(raw);
  if (market) {
    out.marketId = market.id;
    out.marketName = market.name;
    out.marketMentioned = true;
  }

  const lang = findLanguageIn(raw);
  if (lang) out.targetLanguage = { code: lang.code, name: lang.name, tag: lang.tag };

  const qty = parseQuantity(tokens);
  if (qty) out.quantity = qty.value;

  const amounts = parseAmounts(tokens);
  const priceHit = pickPrice(amounts, { exclude: qty ? [qty] : [] });
  if (priceHit) {
    out.price = Math.round(priceHit.value);
    out.priceConfidence = priceHit.confidence;
    out.priceRaw = priceHit.raw;
  }

  const itemHit = matchItems(raw);
  if (itemHit.item) {
    out.itemKey = itemHit.item.key;
    out.itemName = itemHit.item.name;
  } else if (itemHit.ambiguous.length) {
    out.ambiguous = itemHit.ambiguous.map((i) => ({ key: i.key, name: i.name }));
  }

  const s = textOf(tokens);

  // Too short to act on, unless it is a known one-word command.
  if (tokens.length === 1 && !COMMAND_WORDS.has(tokens[0]) && !market) {
    out.ask = 'repeat';
    return out;
  }
  if (
    tokens.length <= 2 &&
    !out.price &&
    !out.itemKey &&
    !out.ambiguous.length &&
    !market &&
    !lang &&
    !RE.lower.test(s) &&
    !RE.repeat.test(s) &&
    !RE.walkAway.test(s)
  ) {
    out.ask = 'repeat';
    return out;
  }

  // 1. resolving a read-back the app already asked for
  const pending = ctx.pendingConfirm;
  if (pending && tokens.length <= 4) {
    if (RE.affirm.test(s) && !RE.deny.test(s)) {
      out.intent = 'confirm';
      out.price = pending.value ?? out.price;
      out.itemKey = pending.itemKey ?? out.itemKey;
      out.quantity = pending.quantity ?? out.quantity;
      return out;
    }
    if (RE.deny.test(s)) {
      out.intent = 'deny';
      return out;
    }
  }

  // 2. short commands
  if (RE.repeat.test(s)) {
    out.intent = 'repeat';
    return out;
  }
  if (RE.lower.test(s)) {
    out.intent = 'lower';
    return out;
  }
  if (RE.walkAway.test(s)) {
    out.intent = 'walk_away';
    return out;
  }

  // 3. a completed purchase
  if (RE.deal.test(s) && out.price) {
    out.intent = 'deal_logged';
    // "twelve hundred bola tha, five fifty mein le liya"
    if (amounts.length >= 2) {
      const values = amounts.map((a) => Math.round(a.value)).sort((a, b) => b - a);
      out.price = values[0] === values[values.length - 1] ? values[0] : values[values.length - 1];
      out.quotedReference = values[0];
    }
    return out;
  }
  if (RE.deal.test(s) && !out.price) {
    out.intent = 'deal_logged';
    out.ask = 'price';
    return out;
  }

  // 4. asking for a phrase in another language
  if (out.targetLanguage && (RE.phrase.test(s) || /\bin\b/.test(s) || /\bmein\b/.test(s))) {
    out.intent = 'phrase_help';
    const values = amounts.map((a) => Math.round(a.value)).sort((a, b) => b - a);
    if (values.length >= 2) {
      out.quotedReference = Math.max(...values);
      out.offer = Math.min(...values);
    } else if (values.length === 1) {
      out.offer = values[0];
    }
    return out;
  }
  if (RE.phrase.test(s) && !out.targetLanguage && /\b(tell|say|bolo)\b/.test(s)) {
    out.intent = 'phrase_help';
    out.ask = 'language';
    return out;
  }

  // 5. a quoted price
  if (out.price) {
    out.intent = 'quote';
    if (!out.itemKey && !out.ambiguous.length) {
      // "drone do hazaar" names something we have no data for: answer with a
      // wide honest range instead of interrogating the user.
      out.itemUnknown = unknownNouns(tokens).length > 0;
      if (!out.itemUnknown) out.ask = ctx.lastItemKey ? null : 'item';
    }
    if (out.itemKey && out.priceConfidence < 0.8) out.needsConfirm = true;
    return out;
  }

  // 6. naming the market for the session
  if (market) {
    out.intent = 'set_market';
    return out;
  }

  if (out.itemKey || out.ambiguous.length) {
    out.intent = 'quote';
    out.ask = 'price';
    return out;
  }

  out.ask = 'repeat';
  return out;
}
