// app.js - the voice loop.
//
// One big button. Everything after the first tap is hands-free: the app keeps
// listening, speaks the answer, and starts listening again. Typing is always
// available because demo laptops often have no working microphone.

import { MARKETS } from './data/markets.js';
import { localRespond } from './lib/pipeline.js';

const LS = {
  deals: 'molbhav.deals.v1',
  market: 'molbhav.market.v1',
  settings: 'molbhav.settings.v1'
};

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canSpeak = typeof window.speechSynthesis !== 'undefined';

const state = {
  marketId: null,
  lastItemKey: null,
  lastItemName: null,
  lastQuoted: null,
  lastCounter: null,
  lastVerdict: null,
  lastReply: null,
  pending: null,
  deals: [],
  failures: 0,
  session: false,
  mode: 'idle',
  sttLang: 'hi-IN',
  whisper: false,
  llm: false,
  lastHeard: null
};

const el = {};

let recog = null;
let buffer = '';
let interim = '';
let silenceTimer = null;
let restartTimer = null;
let speakingSince = 0;
let speakResolve = null;
let voices = [];

/* ------------------------------------------------------------------ boot */

function boot() {
  cacheElements();
  loadStoredState();
  fillMarketSelect();
  bindEvents();
  render();
  loadVoices();
  if (canSpeak) window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
  checkHealth();
}

function cacheElements() {
  for (const id of [
    'mic', 'micLabel', 'status', 'statusText', 'caption', 'lastPrice', 'lastItem',
    'marketSelect', 'fallback', 'typed', 'fallbackHint', 'typeToggle', 'historyList',
    'historyEmpty', 'dealCount', 'sttLang', 'whisperToggle', 'aiStatus', 'sampleNotice',
    'resetDeals'
  ]) {
    el[id] = document.getElementById(id);
  }
}

function loadStoredState() {
  try {
    const deals = JSON.parse(localStorage.getItem(LS.deals) || '[]');
    if (Array.isArray(deals)) state.deals = deals;
  } catch { state.deals = []; }
  state.marketId = localStorage.getItem(LS.market) || null;
  try {
    const s = JSON.parse(localStorage.getItem(LS.settings) || '{}');
    if (s.sttLang) state.sttLang = s.sttLang;
    state.whisper = Boolean(s.whisper);
  } catch { /* ignore */ }
}

function persist(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch { /* storage full or blocked: app still works */ }
}

function fillMarketSelect() {
  const options = ['<option value="">Set market</option>'];
  for (const m of MARKETS) {
    options.push(`<option value="${m.id}">${m.name}</option>`);
  }
  el.marketSelect.innerHTML = options.join('');
}

function bindEvents() {
  el.mic.addEventListener('click', onMicTap);
  el.typeToggle.addEventListener('click', () => {
    const open = el.fallback.hidden;
    el.fallback.hidden = !open;
    if (open) el.typed.focus();
  });
  el.fallback.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = el.typed.value.trim();
    if (!text) return;
    el.typed.value = '';
    el.fallback.hidden = true;
    handle(text, { typed: true });
  });
  el.marketSelect.addEventListener('change', () => {
    state.marketId = el.marketSelect.value || null;
    persist(LS.market, state.marketId);
    render();
    const name = MARKETS.find((m) => m.id === state.marketId)?.name;
    if (name) setCaption(`${name} noted. Say an item and the price.`);
  });
  el.sttLang.addEventListener('change', () => {
    state.sttLang = el.sttLang.value;
    saveSettings();
    if (recog) restartRecognition();
  });
  el.whisperToggle.addEventListener('change', () => {
    state.whisper = el.whisperToggle.checked;
    saveSettings();
  });
  el.resetDeals.addEventListener('click', () => {
    state.deals = [];
    persist(LS.deals, state.deals);
    render();
  });
  for (const btn of document.querySelectorAll('[data-say]')) {
    btn.addEventListener('click', () => handle(btn.dataset.say));
  }
  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && event.target === document.body) {
      event.preventDefault();
      onMicTap();
    }
  });
}

function saveSettings() {
  persist(LS.settings, { sttLang: state.sttLang, whisper: state.whisper });
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    state.llm = Boolean(data.llm);
    el.aiStatus.dataset.state = state.llm ? 'on' : 'off';
    el.aiStatus.textContent = state.llm
      ? `AI model: on (${data.model || 'configured'}). Reply wording comes from the model, prices from sample data.`
      : 'AI model: key not set. Using the built-in bargaining engine — everything works offline.';
  } catch {
    state.llm = false;
    el.aiStatus.dataset.state = 'off';
    el.aiStatus.textContent = 'AI model: not reachable. Using the built-in engine.';
  }
}

/* ----------------------------------------------------------------- speech */

function loadVoices() {
  if (!canSpeak) return;
  voices = window.speechSynthesis.getVoices() || [];
}

function pickVoice(tag) {
  if (!voices.length) loadVoices();
  const want = String(tag || '').toLowerCase();
  const exact = voices.find((v) => (v.lang || '').replace('_', '-').toLowerCase() === want);
  if (exact) return exact;
  const prefix = want.split('-')[0];
  return voices.find((v) => (v.lang || '').toLowerCase().startsWith(prefix)) || null;
}

function cancelSpeech() {
  if (canSpeak) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
  if (speakResolve) {
    const done = speakResolve;
    speakResolve = null;
    done('cancelled');
  }
}

function speak(reply) {
  return new Promise((resolve) => {
    if (!reply || !reply.text) {
      resolve('silent');
      return;
    }
    state.lastReply = reply;
    setCaption(reply.display || reply.text);
    if (!canSpeak) {
      resolve('unsupported');
      return;
    }
    cancelSpeech();

    const utter = new SpeechSynthesisUtterance(reply.text);
    let targetLang = reply.lang || 'hi-IN';
    let voice = pickVoice(targetLang);

    // No installed voice for that language: speak the roman form in Hindi
    // instead of staying silent.
    if (!voice && reply.roman && targetLang !== 'hi-IN' && targetLang !== 'en-IN') {
      utter.text = reply.roman;
      targetLang = 'hi-IN';
      voice = pickVoice('hi-IN');
    }
    utter.lang = targetLang;
    utter.rate = reply.slow ? 0.68 : 1;
    if (voice) utter.voice = voice;

    setMode('speaking');
    speakingSince = Date.now();

    let settled = false;
    const finish = (why) => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      speakResolve = null;
      resolve(why);
    };
    const guard = setTimeout(() => finish('timeout'), 1200 + utter.text.length * 95);
    speakResolve = finish;
    utter.onend = () => finish('end');
    utter.onerror = () => finish('error');
    try { window.speechSynthesis.speak(utter); } catch { finish('error'); }
  });
}

/* ------------------------------------------------------------ recognition */

function onMicTap() {
  if (state.mode === 'speaking') { cancelSpeech(); return; }
  if (state.mode === 'thinking') return;
  if (state.session) stopSession();
  else startSession();
}

function startSession() {
  if (!SR) {
    if (state.whisper) { recordAndTranscribe(); return; }
    setCaption('No speech recognition in this browser. Type what you would say.');
    showFallback('');
    return;
  }
  state.session = true;
  state.failures = 0;
  buffer = '';
  interim = '';
  el.mic.setAttribute('aria-pressed', 'true');
  startRecognition();
  setMode('listening');
}

function stopSession() {
  state.session = false;
  clearTimeout(silenceTimer);
  clearTimeout(restartTimer);
  el.mic.setAttribute('aria-pressed', 'false');
  if (recog) {
    try { recog.stop(); } catch { /* ignore */ }
    recog = null;
  }
  cancelSpeech();
  setMode('idle');
}

function startRecognition() {
  if (!SR) return;
  if (recog) { try { recog.abort(); } catch { /* ignore */ } }
  try {
    recog = new SR();
    recog.lang = state.sttLang;
    recog.continuous = true;
    recog.interimResults = true;
    recog.maxAlternatives = 1;
    recog.onresult = onResult;
    recog.onerror = onError;
    recog.onend = onRecognizerEnd;
    recog.start();
  } catch (err) {
    console.warn('recognition failed', err);
    recog = null;
    setCaption('Microphone could not start. Type what you would say.');
    showFallback('');
  }
}

function restartRecognition() {
  if (!state.session) return;
  if (recog) { try { recog.abort(); } catch { /* ignore */ } }
  recog = null;
  startRecognition();
}

function onResult(event) {
  let finalText = '';
  let inter = '';
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    const text = result[0]?.transcript || '';
    if (result.isFinal) finalText += ` ${text}`;
    else inter += ` ${text}`;
  }
  interim = inter.trim();

  // Talking over the app: stop playback and take the new words.
  if (state.mode === 'speaking') {
    if (Date.now() - speakingSince < 350) return;
    const heardNow = (finalText || inter).trim();
    if (!heardNow || isEcho(heardNow)) return;
    cancelSpeech();
    setMode('listening');
  }

  if (state.mode === 'thinking') return;

  if (finalText.trim() && !isEcho(finalText)) {
    buffer = `${buffer} ${finalText}`.trim();
    setCaption(buffer, true);
  } else if (interim) {
    setCaption(interim, true);
  }
  armSilence();
}

/** Ignore the app hearing its own speaker output. */
function isEcho(text) {
  const said = (state.lastReply?.text || '').toLowerCase();
  if (!said) return false;
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (!words.length) return false;
  const hits = words.filter((w) => said.includes(w)).length;
  return hits / words.length > 0.7;
}

function onError(event) {
  const code = event.error;
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    setCaption('Microphone blocked. Allow it in the browser, or type instead.');
    showFallback('');
    stopSession();
    return;
  }
  if (code === 'no-speech') failUtterance('empty');
  // 'aborted' / 'network' are routine: onend restarts the recogniser
}

function onRecognizerEnd() {
  if (!state.session) return;
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (state.session && state.mode !== 'thinking') startRecognition();
  }, 320);
}

function armSilence() {
  clearTimeout(silenceTimer);
  silenceTimer = setTimeout(() => {
    const text = (buffer || interim).trim();
    if (text && state.mode !== 'thinking') submitUtterance(text);
  }, 1150);
}

function submitUtterance(text) {
  if (state.mode === 'thinking') return;
  clearTimeout(silenceTimer);
  const clean = String(text || '').trim();
  buffer = '';
  interim = '';
  if (!clean) { failUtterance('empty'); return; }
  handle(clean);
}

/* ---------------------------------------------------------- the reasoning */

function context() {
  return {
    marketId: state.marketId,
    lastItemKey: state.lastItemKey,
    lastQuoted: state.lastQuoted,
    lastCounter: state.lastCounter,
    lastVerdict: state.lastVerdict,
    lastReply: state.lastReply,
    pendingConfirm: state.pending,
    deals: state.deals
  };
}

async function handle(text, opts = {}) {
  const clean = String(text || '').trim();
  if (!clean) { failUtterance('empty'); return; }

  state.lastHeard = clean;
  if (!opts.typed) el.fallbackHint.textContent = 'Hinglish, Hindi words or digits all work.';
  setMode('thinking');
  setCaption(clean, true);

  const ctx = context();
  let result = null;

  if (state.llm) {
    try {
      result = await askModel(clean, ctx);
    } catch (err) {
      console.warn('model unavailable, using built-in engine', err?.message || err);
      result = localRespond(clean, { ...ctx, approx: true });
      result.approx = true;
    }
  } else {
    const started = performance.now();
    result = localRespond(clean, ctx);
    const billable = 280 - (performance.now() - started);
    if (billable > 0) await new Promise((r) => setTimeout(r, billable));
  }

  if (!result || !result.parsed || result.parsed.intent === 'unclear' || !result.reply?.text) {
    failUtterance('unclear', clean);
    return;
  }

  state.failures = 0;
  el.fallbackHint.textContent = 'Hinglish, Hindi words or digits all work.';
  applyResult(result);
}

async function askModel(text, ctx) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('/api/understand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: text, context: ctx }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    if (!data || !data.ok || !data.parsed) throw new Error('bad payload');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function applyResult(result) {
  const { parsed, analysis, reply, deal, pending, counter } = result;

  if (parsed.intent === 'set_market' && parsed.marketId) {
    state.marketId = parsed.marketId;
    persist(LS.market, state.marketId);
  }

  if (parsed.itemKey) {
    state.lastItemKey = parsed.itemKey;
    state.lastItemName = parsed.itemName;
  }

  if (parsed.price !== null && parsed.price !== undefined &&
      (parsed.intent === 'quote' || parsed.intent === 'confirm' || parsed.intent === 'deal_logged')) {
    state.lastQuoted = parsed.price;
  }
  if (analysis && analysis.verdict) state.lastVerdict = analysis.verdict;
  if (counter) state.lastCounter = counter;

  if (deal) {
    state.deals.push(deal);
    persist(LS.deals, state.deals);
    state.lastItemKey = deal.itemKey || state.lastItemKey;
    state.lastItemName = deal.item;
    state.lastQuoted = deal.quoted || null;
    state.lastCounter = null;
    state.lastVerdict = null;
  }

  state.pending = pending || null;

  render();
  speak(reply).then(() => afterSpeak());
}

function afterSpeak() {
  if (state.session) {
    buffer = '';
    interim = '';
    setMode('listening');
  } else {
    setMode('idle');
  }
}

function failUtterance(kind, heard) {
  state.failures += 1;
  state.pending = null;
  const text = kind === 'empty' ? '' : (heard || '');
  if (state.failures >= 2) {
    setCaption(text || 'Thoda dobara bolo.');
    showFallback(text);
    speak({
      text: state.sttLang.startsWith('en')
        ? 'Please say that again, or type it below.'
        : 'Thoda dobara bolo. Neeche likh do.',
      lang: state.sttLang.startsWith('en') ? 'en-IN' : 'hi-IN',
      display: 'Thoda dobara bolo.',
      slow: false
    }).then(() => afterSpeak());
    state.failures = 0;
    return;
  }
  speak({
    text: state.sttLang.startsWith('en') ? 'Please say that again.' : 'Thoda dobara bolo.',
    lang: state.sttLang.startsWith('en') ? 'en-IN' : 'hi-IN',
    display: 'Thoda dobara bolo.',
    slow: false
  }).then(() => afterSpeak());
}

function showFallback(prefill) {
  el.fallback.hidden = false;
  if (typeof prefill === 'string') el.typed.value = prefill;
  el.typed.focus();
}

/* ---------------------------------------------- optional whisper fallback */

async function recordAndTranscribe() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    setCaption('No recorder in this browser. Type instead.');
    showFallback('');
    return;
  }
  setMode('listening');
  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    await new Promise((r) => setTimeout(r, 3500));
    recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
    const body = new FormData();
    body.append('audio', blob, 'speech.webm');
    const res = await fetch('/api/transcribe', { method: 'POST', body });
    if (res.status === 501) {
      setCaption('Transcription key not set. Type below instead.');
      showFallback('');
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (data.text) handle(data.text);
    else failUtterance('empty');
  } catch (err) {
    console.warn('record failed', err);
    setCaption('Could not record. Type instead.');
    showFallback('');
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
  }
}

/* ----------------------------------------------------------------- render */

function setMode(mode) {
  state.mode = mode;
  render();
}

function setCaption(text, isHeard = false) {
  el.caption.textContent = text;
  el.caption.dataset.heard = isHeard ? 'true' : 'false';
}

function render() {
  const labels = {
    idle: state.session ? 'Tap to stop' : 'Tap to start',
    listening: 'Sun raha hoon…',
    thinking: 'Soch raha hoon…',
    speaking: 'Bol raha hoon…'
  };
  const micLabels = { idle: 'Talk', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' };

  el.status.dataset.mode = state.mode;
  el.statusText.textContent = labels[state.mode] || labels.idle;
  el.mic.dataset.mode = state.mode;
  el.micLabel.textContent = micLabels[state.mode] || 'Talk';
  el.mic.setAttribute('aria-label', state.session ? 'Stop listening' : 'Start talking');

  el.lastPrice.textContent = state.lastQuoted ? `₹${format(state.lastQuoted)}` : '—';
  el.lastItem.textContent = state.lastItemName || '—';
  el.marketSelect.value = state.marketId || '';
  el.sttLang.value = state.sttLang;
  el.whisperToggle.checked = state.whisper;
  renderHistory();
}

function format(n) {
  return Number(n).toLocaleString('en-IN');
}

function renderHistory() {
  const items = state.deals.slice().reverse().slice(0, 12);
  el.historyList.innerHTML = '';
  for (const deal of items) {
    const li = document.createElement('li');
    li.className = 'deal';
    const saved = deal.quoted && deal.quoted > deal.final ? deal.quoted - deal.final : 0;
    const when = new Date(deal.at);
    const time = Number.isNaN(when.getTime())
      ? ''
      : when.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

    li.innerHTML = `
      <div class="deal-top">
        <span class="deal-item">${escapeHtml(deal.item || 'item')}</span>
        <span class="deal-market">${escapeHtml(deal.market || 'market not set')}</span>
      </div>
      <div class="deal-bottom">
        <span class="deal-paid">₹${format(deal.final)}</span>
        ${deal.quoted && deal.quoted !== deal.final ? `<span class="deal-ask">ask ₹${format(deal.quoted)}</span>` : ''}
        ${saved ? `<span class="deal-save">saved ₹${format(saved)}</span>` : ''}
        <time>${escapeHtml(time)}</time>
      </div>`;
    el.historyList.appendChild(li);
  }
  el.historyEmpty.hidden = state.deals.length > 0;
  el.dealCount.textContent = String(state.deals.length);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

boot();
