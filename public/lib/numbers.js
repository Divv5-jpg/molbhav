// numbers.js - number-word understanding for Indian street-market bargaining.
//
// Handles digits (1200, 1,200, 1.2k), Hindi words (paanch sau, barah sau,
// dedh sau, dhai sau, saade chaar sau, paune do sau, do hazaar paanch sau),
// English words (twelve hundred, five fifty, one thousand) and mixed speech.
//
// parseAmounts() returns every amount with a confidence score. The app reads a
// price back to the user whenever confidence drops below 0.80.

const HI_SMALL = {
  shunya: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5,
  chhe: 6, che: 6, chah: 6, chhah: 6, saat: 7, sat: 7, aath: 8, ath: 8,
  nau: 9, das: 10, dus: 10, gyarah: 11, gyara: 11, barah: 12, bara: 12,
  terah: 13, tera: 13, chaudah: 14, chauda: 14, pandrah: 15, pandra: 15,
  solah: 16, sola: 16, satrah: 17, satra: 17, atharah: 18, athara: 18,
  unnis: 19, unnees: 19
};

const HI_TENS = {
  bees: 20, bis: 20, pachees: 25, pachchees: 25, tees: 30, tis: 30,
  paintis: 35, chalees: 40, chalis: 40, pentaalis: 45, pachas: 50,
  pachaas: 50, pachpan: 55, pahsat: 65, sattar: 70, pachattar: 75,
  assi: 80, asi: 80, pachasi: 85, nabbe: 90, navve: 90, pachanve: 95
};

const EN_SMALL = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
};

const EN_TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90
};

const SCALE = {
  sau: 100, so: 100, hundred: 100, hazaar: 1000, hazar: 1000,
  hajar: 1000, hajaar: 1000, thousand: 1000, hazaar: 1000, lakh: 100000
};

// saade = +0.5, sava = +0.25, paune = -0.25 of the following unit.
const ADJ = {
  saade: 0.5, sade: 0.5, saadhe: 0.5,
  sava: 0.25, sawa: 0.25,
  paune: -0.25, pone: -0.25, pauney: -0.25
};

const MULT = { dedh: 1.5, dhedh: 1.5, dehd: 1.5, dhai: 2.5, dhaii: 2.5, adhai: 2.5 };

const QTY_MARKERS = new Set([
  'ke', 'ka', 'ki', 'liye', 'liy', 'piece', 'pieces', 'pc', 'pcs', 'nag',
  'adad', 'nos', 'no', 'items', 'item', 'kurti', 'kurta', 'wala', 'wali'
]);

const STOP_WORDS = new Set([
  'rs', 'rupees', 'rupee', 'rupaye', 'rupaiya', 'inr', 'ka', 'ki', 'ke', 'hai',
  'tha', 'bol', 'bola', 'boli', 'raha', 'rahi', 'rahe', 'mein', 'me', 'for',
  'is', 'it', 'and', 'to', 'at', 'the', 'a', 'karo', 'kar', 'de', 'do', 'lo'
]);

export function isNumberToken(token) {
  const t = String(token || '').toLowerCase();
  return (
    HI_SMALL[t] !== undefined || HI_TENS[t] !== undefined ||
    EN_SMALL[t] !== undefined || EN_TENS[t] !== undefined ||
    SCALE[t] !== undefined || ADJ[t] !== undefined || MULT[t] !== undefined ||
    /^\d/.test(t)
  );
}

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[₹]/g, ' ')
    .replace(/\/\s*-/g, ' ')
    .replace(/(\d)[,](?=\d{2,3}\b)/g, '$1')
    .replace(/(\d)\s*(?:rs|rupees|rupee|inr)\b/g, '$1 ')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function digitsValue(token) {
  if (/^\d+(?:\.\d+)?k$/.test(token)) return { value: parseFloat(token) * 1000, confidence: 0.94 };
  if (/^\d+(?:\.\d+)?$/.test(token)) {
    const value = parseFloat(token);
    if (!Number.isFinite(value)) return null;
    return { value, confidence: 0.96 };
  }
  return null;
}

/** Base number (1-99 / small digits) starting exactly at token i. */
function baseAt(tokens, i) {
  const t = tokens[i];
  if (t === undefined) return null;

  const digit = digitsValue(t);
  if (digit) return { value: digit.value, end: i + 1, confidence: digit.confidence };

  if (HI_SMALL[t] !== undefined) return { value: HI_SMALL[t], end: i + 1, confidence: 0.75 };
  if (HI_TENS[t] !== undefined) return { value: HI_TENS[t], end: i + 1, confidence: 0.78 };
  if (EN_SMALL[t] !== undefined) return { value: EN_SMALL[t], end: i + 1, confidence: 0.8 };

  if (EN_TENS[t] !== undefined) {
    const tens = EN_TENS[t];
    const next = tokens[i + 1];
    if (EN_SMALL[next] !== undefined && EN_SMALL[next] < 10) {
      return { value: tens + EN_SMALL[next], end: i + 2, confidence: 0.86 };
    }
    return { value: tens, end: i + 1, confidence: 0.78 };
  }
  return null;
}

/** Try to read one amount starting at i. Returns null if nothing numeric. */
function amountAt(tokens, i) {
  const t = tokens[i];
  if (t === undefined) return null;

  // dedh sau = 150, dhai hazaar = 2500
  if (MULT[t] !== undefined && SCALE[tokens[i + 1]] !== undefined) {
    return { start: i, end: i + 2, value: MULT[t] * SCALE[tokens[i + 1]], confidence: 0.9 };
  }

  // saade chaar sau = 450, paune do sau = 175, sava do sau = 225
  if (ADJ[t] !== undefined) {
    const base = baseAt(tokens, i + 1);
    if (base && base.value > 0) {
      const scaleTok = tokens[base.end];
      const scale = SCALE[scaleTok] !== undefined ? SCALE[scaleTok] : 1;
      const value = (base.value + ADJ[t]) * scale;
      if (value > 0) {
        return {
          start: i,
          end: scaleTok !== undefined && SCALE[scaleTok] !== undefined ? base.end + 1 : base.end,
          value,
          confidence: 0.86
        };
      }
    }
  }

  const base = baseAt(tokens, i);
  if (!base) return null;

  let value = base.value;
  let end = base.end;
  let confidence = base.confidence;

  // "five fifty" / "two twenty" -> 550 / 220 (very common Indian English)
  const nextTok = tokens[end];
  if (value >= 1 && value <= 9 && EN_TENS[nextTok] !== undefined) {
    value = value * 100 + EN_TENS[nextTok];
    return { start: i, end: end + 1, value, confidence: 0.84 };
  }

  // scale suffix: paanch sau, barah sau, do hazaar, twelve hundred
  const scaleTok = tokens[end];
  if (SCALE[scaleTok] !== undefined && value <= 100 && value > 0) {
    value = value * SCALE[scaleTok];
    end += 1;
    confidence = Math.min(0.95, base.confidence + 0.14);
  } else {
    // a bare small number is a weak price signal (read it back)
    if (value < 20) confidence = 0.55;
    return { start: i, end, value, confidence, bare: true };
  }

  // additive tail: "do hazaar paanch sau" = 2500
  let guard = 0;
  while (end < tokens.length && guard++ < 4) {
    const more = baseAt(tokens, end);
    if (!more || more.value <= 0) break;
    let add = more.value;
    let addEnd = more.end;
    if (SCALE[tokens[addEnd]] !== undefined && add <= 100) {
      add = add * SCALE[tokens[addEnd]];
      addEnd += 1;
    }
    if (add >= value) break;
    value += add;
    end = addEnd;
    confidence = Math.max(0.88, confidence - 0.02);
  }

  return { start: i, end, value, confidence };
}

/**
 * All amounts in a sentence, left to right, without overlaps.
 * @returns {{value:number, confidence:number, start:number, end:number, raw:string}[]}
 */
export function parseAmounts(text) {
  const tokens = Array.isArray(text) ? text : normalize(text);
  const found = [];
  let i = 0;
  while (i < tokens.length) {
    const hit = amountAt(tokens, i);
    if (hit && hit.value > 0) {
      found.push({ ...hit, raw: tokens.slice(hit.start, hit.end).join(' ') });
      i = hit.end;
    } else {
      i += 1;
    }
  }
  return found;
}

/**
 * Quantity in front of a bundle marker: "do ke liye", "3 pieces", "do kurti".
 * Returns null when the speech is about a single item.
 */
export function parseQuantity(text) {
  const tokens = Array.isArray(text) ? text : normalize(text);
  for (let i = 0; i < tokens.length; i += 1) {
    const num = amountAt(tokens, i);
    if (!num) continue;
    if (num.value < 2 || num.value > 20 || num.value % 1 !== 0) continue;
    const after = tokens[num.end];
    if (after && QTY_MARKERS.has(after)) {
      // "do hazaar" is a price, not a quantity
      if (SCALE[after] !== undefined) continue;
      return { value: num.value, start: num.start, end: num.end + 1 };
    }
    if (tokens[i + 1] === 'x' || tokens[i - 1] === 'x') {
      return { value: num.value, start: num.start, end: num.end + 1 };
    }
  }
  return null;
}

/** Pick the amount that is most likely the spoken price. */
export function pickPrice(amounts, { exclude = [] } = {}) {
  const usable = amounts.filter(
    (a) => !exclude.some((r) => a.start < r.end && a.end > r.start)
  );
  if (!usable.length) return null;
  const scored = usable.map((a) => {
    let score = a.confidence * 100 + Math.min(20, Math.log10(Math.max(1, a.value)) * 8);
    if (a.value >= 20) score += 6;
    if (STOP_WORDS.has(a.raw)) score -= 25;
    return { a, score };
  });
  scored.sort((x, y) => y.score - x.score);
  return scored[0].a;
}

const HI_ONES = ['shunya', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhe', 'saat',
  'aath', 'nau', 'das', 'gyarah', 'barah', 'terah', 'chaudah', 'pandrah',
  'solah', 'satrah', 'atharah', 'unnis'];
const HI_TENS_W = ['', '', 'bees', 'tees', 'chalees', 'pachaas', 'saath',
  'sattar', 'assi', 'nabbe'];

/** 1200 -> "barah sau", 550 -> "paanch sau pachaas" */
export function numberToHindi(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return String(n);
  if (v < 0) return 'minus ' + numberToHindi(-v);
  if (v < 20) return HI_ONES[v] || String(v);
  if (v < 100) {
    const t = HI_TENS_W[Math.floor(v / 10)];
    const r = v % 10;
    return r ? `${t} ${HI_ONES[r]}` : t;
  }
  if (v < 1000) {
    const h = Math.floor(v / 100);
    const r = v % 100;
    const head = h === 1 ? 'ek sau' : `${HI_ONES[h]} sau`;
    return r ? `${head} ${numberToHindi(r)}` : head;
  }
  // 1100-1999 is spoken as "barah sau", not "ek hazaar do sau"
  if (v < 2000) {
    const h = Math.floor(v / 100);
    const r = v % 100;
    const head = `${HI_ONES[h]} sau`;
    return r ? `${head} ${numberToHindi(r)}` : head;
  }
  if (v < 100000) {
    const k = Math.floor(v / 1000);
    const r = v % 1000;
    const head = k === 1 ? 'ek hazaar' : `${numberToHindi(k)} hazaar`;
    return r ? `${head} ${numberToHindi(r)}` : head;
  }
  return String(v);
}

const EN_ONES_W = ['zero', 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS_W = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty',
  'seventy', 'eighty', 'ninety'];

/** 1200 -> "twelve hundred", 550 -> "five hundred fifty" */
export function numberToEnglish(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return String(n);
  if (v < 0) return 'minus ' + numberToEnglish(-v);
  if (v < 20) return EN_ONES_W[v];
  if (v < 100) {
    const t = EN_TENS_W[Math.floor(v / 10)];
    const r = v % 10;
    return r ? `${t} ${EN_ONES_W[r]}` : t;
  }
  if (v < 1000) {
    const h = Math.floor(v / 100);
    const r = v % 100;
    const head = `${EN_ONES_W[h]} hundred`;
    return r ? `${head} ${numberToEnglish(r)}` : head;
  }
  // Indian English says "twelve hundred" for 1200
  if (v < 2000) {
    const h = Math.floor(v / 100);
    const r = v % 100;
    const head = `${EN_ONES_W[h]} hundred`;
    return r ? `${head} ${numberToEnglish(r)}` : head;
  }
  if (v < 100000) {
    const k = Math.floor(v / 1000);
    const r = v % 1000;
    const head = `${numberToEnglish(k)} thousand`;
    return r ? `${head} ${numberToEnglish(r)}` : head;
  }
  return String(v);
}

/** Spoken form of a number for the current language mix. */
export function spoken(n, mix = 'hinglish') {
  return mix === 'english' ? numberToEnglish(n) : numberToHindi(n);
}

/** Does this text look like Hinglish (Hindi words in Latin script)? */
export function languageMix(text) {
  const tokens = normalize(text);
  const hindiMarkers = new Set([
    'hai', 'haan', 'nahi', 'nahin', 'kya', 'kaise', 'kitna', 'kitne', 'bol',
    'bola', 'bolo', 'raha', 'rahi', 'rahe', 'mein', 'mera', 'meri', 'aap',
    'tum', 'yaar', 'bhai', 'bhaiya', 'karo', 'kar', 'do', 'de', 'dedo', 'lo',
    'lena', 'dena', 'theek', 'thik', 'bohot', 'bahut', 'zyada', 'jyada',
    'kam', 'sasta', 'mehnga', 'chhod', 'phir', 'dobara', 'sahi', 'kuch',
    'yeh', 'ye', 'woh', 'aur', 'par', 'mat', 'abhi', 'acha', 'accha', 'chal'
  ]);
  let hits = 0;
  for (const t of tokens) if (hindiMarkers.has(t)) hits += 1;
  for (const t of tokens) {
    if (HI_SMALL[t] !== undefined || HI_TENS[t] !== undefined) hits += 0.5;
  }
  const ratio = tokens.length ? hits / tokens.length : 0;
  if (ratio > 0.12) return 'hinglish';

  // Market names and prices carry no language signal on their own. Default to
  // Hinglish, which is what this shopper is most likely speaking.
  const enMarkers = new Set([
    'the', 'is', 'are', 'this', 'that', 'what', 'how', 'want', 'pay', 'please',
    'tell', 'him', 'her', 'them', 'price', 'too', 'high', 'will', 'can', 'you',
    'my', 'for', 'and', 'it', 'not', 'give', 'take', 'seller', 'asks', 'i', 'll'
  ]);
  let english = 0;
  for (const t of tokens) if (enMarkers.has(t)) english += 1;
  return english >= 2 ? 'english' : 'hinglish';
}
