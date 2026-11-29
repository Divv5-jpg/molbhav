// ai.js - optional language-model step.
//
// Two calls, exactly as the product spec describes:
//   1. transcript -> strict JSON (intent, item, price, quantity, market, language)
//   2. parsed result + fair-range facts -> one short spoken sentence
//
// Nothing here runs unless LLM_API_KEY is set. The deterministic engine in
// public/lib is the source of truth for prices and always stays available, so
// a slow or broken model can only change wording, never the negotiation maths.

import { understand } from '../public/lib/nlu.js';
import { finalize } from '../public/lib/pipeline.js';
import { ITEMS, MARKETS } from '../public/data/markets.js';
import { getLanguage } from '../public/lib/phrasebook.js';

const KEY = (process.env.LLM_API_KEY || '').trim();
const BASE_URL = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const MODEL = (process.env.LLM_MODEL || 'gpt-4o-mini').trim();
const STT_KEY = (process.env.STT_API_KEY || KEY).trim();
const STT_MODEL = (process.env.STT_MODEL || 'whisper-1').trim();

const INTENTS = new Set([
  'quote', 'deal_logged', 'phrase_help', 'lower', 'walk_away', 'repeat', 'set_market', 'unclear'
]);

export function llmStatus() {
  return {
    configured: Boolean(KEY),
    model: KEY ? MODEL : null,
    stt: Boolean(STT_KEY)
  };
}

async function chat(messages, { timeoutMs = 2600, json = true } = {}) {
  const body = { model: MODEL, temperature: 0.2, messages };
  if (json) body.response_format = { type: 'json_object' };

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${KEY}`
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`model ${res.status}: ${detail.slice(0, 180)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('empty model output');
  return content.trim();
}

function safeJson(text) {
  const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new Error('model did not return JSON');
  }
}

const PARSE_PROMPT = `You extract bargaining facts from one utterance by an Indian street-market shopper.
The speech mixes Hindi, English and regional words, often Hinglish in Latin script.

Return ONLY this JSON shape:
{"intent":"quote|deal_logged|phrase_help|lower|walk_away|repeat|set_market|unclear",
 "item":string|null,
 "price":number|null,
 "priceConfidence":number,
 "quantity":number,
 "market":string|null,
 "targetLanguage":string|null,
 "offer":number|null}

Rules:
- price is the rupee figure the seller quoted, as a plain number. Expand words: "barah sau"=1200, "dedh sau"=150, "dhai sau"=250, "saade chaar sau"=450, "paanch sau pachaas"=550, "do hazaar"=2000, "five fifty"=550.
- priceConfidence is 0 to 1. Use <0.8 when the number word is ambiguous, clipped, or could be two amounts.
- quantity is how many units the price covers; default 1. "do ke liye" = 2.
- item must be one of these keys, or null if it is not one of them: ${ITEMS.map((i) => i.key).join(', ')}.
- market must be one of: ${MARKETS.map((m) => m.id).join(', ')}, or null if not mentioned.
- intent "deal_logged" means the user already bought it ("le liya", "mil gaya", "paid").
- intent "phrase_help" means the user wants help saying something in another language; then targetLanguage is the language name and offer is the amount they want to pay.
- intent "lower" is "kam karo"; "walk_away" is "chhod du"; "repeat" is "phir se bolo".
- No prose, no markdown, JSON only.`;

const REPLY_PROMPT = `You write ONE spoken sentence for a bargaining assistant in an Indian street market.

Hard rules:
- Under 20 words. One sentence, or two very short ones.
- Calm and plain, like a helpful friend. No lists, no markdown, no emoji, no rupee symbol.
- Reply in the same language mix the user spoke: if they spoke Hinglish, reply in Hinglish; if English, English.
- Use the fair range, counter price and settle price given to you. Never invent other numbers.
- Spell prices as number words in the reply language (Hinglish: "chaar sau pachaas"; English: "four hundred fifty").
- If the given verdict is "fair", say honestly that the price is already fair.
- Never mention that you are an AI or a model.`;

function mapItem(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const q = raw.trim().toLowerCase();
  const direct = ITEMS.find((i) => i.key === q);
  if (direct) return direct;
  const byName = ITEMS.find((i) => i.name === q || i.aliases.includes(q));
  if (byName) return byName;
  const words = q.split(/\s+/);
  return ITEMS.find((i) => i.aliases.some((a) => words.includes(a))) || null;
}

function mergeParse(local, llm) {
  if (!llm || typeof llm !== 'object') return local;
  const out = { ...local };

  if (INTENTS.has(llm.intent)) {
    out.intent = llm.intent === 'unclear' && local.intent !== 'unclear' ? local.intent : llm.intent;
  }
  if (typeof llm.price === 'number' && llm.price > 0 && llm.price < 500000) {
    out.price = Math.round(llm.price);
  }
  if (typeof llm.priceConfidence === 'number' && llm.priceConfidence >= 0 && llm.priceConfidence <= 1) {
    out.priceConfidence = llm.priceConfidence;
  }
  if (typeof llm.quantity === 'number' && llm.quantity >= 1 && llm.quantity <= 50) {
    out.quantity = Math.round(llm.quantity);
  }
  if (typeof llm.offer === 'number' && llm.offer > 0) out.offer = Math.round(llm.offer);

  const item = mapItem(llm.item);
  if (item) {
    out.itemKey = item.key;
    out.itemName = item.name;
    out.ambiguous = [];
  }
  if (typeof llm.market === 'string') {
    const market = MARKETS.find((m) => m.id === llm.market.toLowerCase());
    if (market) { out.marketId = market.id; out.marketName = market.name; out.marketMentioned = true; }
  }
  if (typeof llm.targetLanguage === 'string' && llm.targetLanguage.trim()) {
    const lang = getLanguage(llm.targetLanguage);
    if (lang) out.targetLanguage = { code: lang.code, name: lang.name, tag: lang.tag };
  }

  out.needsConfirm = out.intent === 'quote' && out.priceConfidence < 0.8 && Boolean(out.itemKey);
  return out;
}

function acceptableReply(text) {
  if (typeof text !== 'string') return false;
  const clean = text.trim().replace(/^["'`]|["'`]$/g, '');
  if (clean.length < 6 || clean.length > 240) return false;
  if (/[*#_]|^\s*[-•\d]+[.)]\s/m.test(clean)) return false;
  if (clean.split(/\s+/).length > 22) return false;
  return clean;
}

/**
 * Full model path: parse, then re-word. Falls back to the local parse at every
 * step, so a malformed model response never breaks a negotiation.
 */
export async function understandWithModel(transcript, context = {}) {
  const localParsed = understand(transcript, context);

  let parsed = localParsed;
  let parsedByModel = false;
  try {
    const raw = await chat([
      { role: 'system', content: PARSE_PROMPT },
      { role: 'user', content: JSON.stringify({ transcript, context }) }
    ], { timeoutMs: 2400 });
    parsed = mergeParse(localParsed, safeJson(raw));
    parsedByModel = true;
  } catch (err) {
    console.warn('[ai] parse step fell back to local engine:', err.message);
  }

  const result = finalize(parsed, context);
  result.source = parsedByModel ? 'model' : 'local';

  // Second step: let the model write the sentence, but only if it behaves.
  if (result.reply?.text && parsed.intent !== 'phrase_help' && parsed.intent !== 'repeat') {
    try {
      const facts = {
        transcript,
        intent: parsed.intent,
        languageMix: parsed.mix,
        item: result.analysis?.itemName || parsed.itemName || null,
        market: result.analysis?.marketName || null,
        verdict: result.analysis?.verdict || null,
        quotedPrice: parsed.price,
        quantity: parsed.quantity,
        fairLow: result.analysis?.low ?? null,
        fairHigh: result.analysis?.high ?? null,
        counter: result.analysis?.counter ?? null,
        settle: result.analysis?.settle ?? null,
        defaultReply: result.reply.text
      };
      const raw = await chat([
        { role: 'system', content: REPLY_PROMPT },
        { role: 'user', content: `Write the spoken reply. Facts: ${JSON.stringify(facts)}. Return JSON {"reply":"..."}` }
      ], { timeoutMs: 1500 });
      const obj = safeJson(raw);
      const better = acceptableReply(obj.reply);
      if (better) {
        result.reply.text = better;
        result.reply.display = better;
        result.reply.writtenBy = 'model';
      }
    } catch (err) {
      // keep the local wording
      console.warn('[ai] reply step fell back:', err.message);
    }
  }

  return result;
}

export async function transcribeAudio(buffer, mimetype = 'audio/webm') {
  if (!STT_KEY) {
    const err = new Error('key_not_set');
    err.code = 'key_not_set';
    throw err;
  }
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype }), 'speech.webm');
  form.append('model', STT_MODEL);
  form.append('language', 'hi');

  const res = await fetch(`${BASE_URL}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${STT_KEY}` },
    body: form,
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`stt ${res.status}`);
  const data = await res.json();
  return String(data.text || '').trim();
}
