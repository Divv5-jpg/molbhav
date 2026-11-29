// server.js - MolBhav
//
// Static app + two optional model endpoints. The app is fully usable with no
// keys at all: /api/health reports which extras are missing and the UI shows
// "key not set" instead of failing.

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { llmStatus, understandWithModel, transcribeAudio } from './lib/ai.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(here, 'public'), { maxAge: '1h', extensions: ['html'] }));

app.get('/api/health', (req, res) => {
  const status = llmStatus();
  res.json({
    ok: true,
    app: 'molbhav',
    version: '1.0.0',
    llm: status.configured,
    model: status.model,
    stt: status.stt,
    keysRequired: false
  });
});

app.post('/api/understand', async (req, res) => {
  const { transcript, context } = req.body || {};
  if (typeof transcript !== 'string' || !transcript.trim()) {
    return res.status(400).json({ ok: false, error: 'transcript_required' });
  }
  if (!llmStatus().configured) {
    return res.status(501).json({
      ok: false,
      error: 'key_not_set',
      message: 'Language model key not set. The built-in bargaining engine is used instead.'
    });
  }
  try {
    const result = await understandWithModel(transcript.trim(), sanitizeContext(context));
    res.json(result);
  } catch (err) {
    console.error('[understand]', err.message);
    res.status(502).json({ ok: false, error: 'model_failed', message: err.message });
  }
});

app.post('/api/transcribe', async (req, res) => {
  if (!llmStatus().stt) {
    return res.status(501).json({
      ok: false,
      error: 'key_not_set',
      message: 'Transcription key not set. Use the browser recogniser or type instead.'
    });
  }
  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
      if (chunks.reduce((n, c) => n + c.length, 0) > 12 * 1024 * 1024) {
        throw new Error('audio too large');
      }
    }
    const buffer = Buffer.concat(chunks);
    if (!buffer.length) return res.status(400).json({ ok: false, error: 'audio_required' });
    const text = await transcribeAudio(buffer, req.headers['content-type'] || 'audio/webm');
    // Audio is forwarded for this one request and never written to disk.
    res.json({ ok: true, text });
  } catch (err) {
    console.error('[transcribe]', err.message);
    res.status(502).json({ ok: false, error: 'transcribe_failed', message: err.message });
  }
});

app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'not_found' }));
app.get('*', (req, res) => res.sendFile(path.join(here, 'public', 'index.html')));

// Keep the context payload small and predictable.
function sanitizeContext(context) {
  const c = context && typeof context === 'object' ? context : {};
  return {
    marketId: typeof c.marketId === 'string' ? c.marketId.slice(0, 40) : null,
    lastItemKey: typeof c.lastItemKey === 'string' ? c.lastItemKey.slice(0, 60) : null,
    lastQuoted: Number.isFinite(c.lastQuoted) ? c.lastQuoted : null,
    lastCounter: Number.isFinite(c.lastCounter) ? c.lastCounter : null,
    lastVerdict: typeof c.lastVerdict === 'string' ? c.lastVerdict.slice(0, 20) : null,
    pendingConfirm: c.pendingConfirm && typeof c.pendingConfirm === 'object'
      ? { type: 'price', value: Number(c.pendingConfirm.value) || null, itemKey: c.pendingConfirm.itemKey || null, quantity: Number(c.pendingConfirm.quantity) || 1 }
      : null,
    deals: Array.isArray(c.deals)
      ? c.deals.slice(-20).map((d) => ({
        itemKey: typeof d?.itemKey === 'string' ? d.itemKey : null,
        marketId: typeof d?.marketId === 'string' ? d.marketId : null,
        final: Number(d?.final) || null,
        quoted: Number(d?.quoted) || null
      }))
      : []
  };
}

app.listen(PORT, '0.0.0.0', () => {
  const status = llmStatus();
  console.log(`MolBhav listening on http://localhost:${PORT}`);
  console.log(`  language model: ${status.configured ? status.model : 'not configured (built-in engine only)'}`);
  console.log(`  transcription:  ${status.stt ? 'configured' : 'not configured'}`);
});
