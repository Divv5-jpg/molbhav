# MolBhav

**Bargain in your own words, at any Indian street market.**

MolBhav is a voice-first bargaining assistant. You stand at a stall, press one button
and say what the seller asked. It answers in your language mix, in under twenty words,
with the fair range, a counter offer and where to settle.

Built for the people who overpay because they do not know local rates and cannot
bargain fluently in the local language: students, people who just moved to a new city,
and travellers.

---

## Run it

### One command (Docker)

```bash
docker compose up --build
```

Open <http://localhost:3000>.

### Without Docker

```bash
npm install
npm start
```

Open <http://localhost:3000>. Node 20 or newer.

**No keys, no `.env`, no database.** The app boots and every feature works without
any secret. Optional keys only change *who writes the wording*; if they are absent the
screen says `key not set` and the built-in engine takes over.

---

## What it does

| Step | You say | It answers |
| --- | --- | --- |
| 1 | *"Lajpat Nagar"* | "Lajpat Nagar noted. Ab item aur rate bolo." |
| 2 | *"cotton kurti barah sau bol raha hai"* | "Ye bahut zyada hai. Fair chaar sau pachaas se chhe sau. Chaar sau bolo, paanch sau pachaas tak jao." |
| 3 | *"do ke liye one thousand bol raha hai"* | "Har ek paanch sau sahi hai. nau sau bolo dono ke liye." |
| 4 | *"Tell him politely in Kannada that eight hundred is too high, I'll pay five hundred"* | Kannada phrase, spoken. Say *"phir se bolo"* to hear it slowly again. |
| 5 | *"five fifty mein le liya"* | "Done, saved. …" and the deal appears in the history. |

Also understood: *"kam karo"* (lower the counter), *"chhod du"* (should I walk away),
*"phir se bolo"* (repeat), and Hindi numbers — `paanch sau`, `dedh sau`, `dhai sau`,
`saade chaar sau`, `paune do sau`, `barah sau`, `do hazaar paanch sau`, `five fifty`,
digits, `1.2k`.

### When things go wrong

These are features, not error states:

- **Low price confidence (< 80%)** — it reads the number back first: *"Barah sau, sahi?"*
  Say *"haan"* or *"nahi"*.
- **Empty, one-word or garbled speech** — *"Thoda dobara bolo"*. After two failures it
  shows the transcript and a text box, so a bad mic never blocks a purchase.
- **Item unclear** — one short question: *"Phone cover ya screen repair?"* or *"Kurti ya kurta?"*
- **Item not in the sample data** — a wide range, *"Pakka nahi hai"*, and a nudge to check
  two more stalls. It never invents certainty.
- **Quoted price already fair** — says so honestly instead of pushing a fake counter.
- **Talking over the app** — playback stops instantly and the new words are taken.
- **Model slower than 3s or down** — answers from the sample data and marks it
  approximate.
- **No microphone** — type instead. The whole flow works from the keyboard.

---

## Data (sample)

`public/data/markets.js` holds 15 everyday items — kurti, kurta, jeans, t-shirt,
dupatta, salwar suit, saree, sandals, shoes, leather bag, phone cover, screen repair,
earbuds, bedsheet, auto fare — priced across **Lajpat Nagar**, **Sarojini Nagar** and
**Commercial Street**. Each has a fair low and high. The app says on screen that this is
sample data, not live market research.

Saved deals live in `localStorage` (text only). After two logged deals for the same item
and market, the fair range shifts slightly — capped at ±12% — so the app learns from
what you actually paid.

**No audio is recorded or stored.** Only the text of a logged deal is saved, on your
device.

## How the numbers are decided

```
counter = round50(fairLow × 0.88)        →  450 → 400
settle  = round50(low + 75% of range)    →  450–600 → 550
bundle  = round50(fairLow × quantity)    →  2 × 450 → 900
```

Prices and counter offers come from the sample data and these rules — never from the
model. A model can only reword the sentence.

---

## Optional extras (never required)

| Variable | Effect when set | When missing |
| --- | --- | --- |
| `LLM_API_KEY` | Transcript → strict JSON, then a second call writes the spoken reply (both timeout at ~3s) | Built-in engine answers instantly |
| `LLM_BASE_URL` | Any OpenAI-compatible endpoint (OpenAI, Groq, Together, Ollama, vLLM) | Defaults to OpenAI |
| `LLM_MODEL` | Model name | `gpt-4o-mini` |
| `STT_API_KEY`, `STT_MODEL` | Whisper-compatible fallback for browsers with no `SpeechRecognition` | Screen says "key not set" |

Copy `.env.example` to `.env` only if you want to try them.

---

## Submission artifacts

- `docs/MolBhav-pitch-deck.pdf` — 7-slide deck: problem and solution, who it is for,
  what it depends on, launch plan. Editable source: `docs/pitch-deck.html`.
- `docs/demo-script.md` — a shot list for the 3 minute demo video.
- `docker-compose.yml` — one command, port 3000, no keys required.

## Stack

- Browser `SpeechRecognition` (`hi-IN` / `en-IN`) and `speechSynthesis`
- Plain ES modules, no build step, no framework
- Express for static files and the two optional model endpoints
- `node:test` for the language engine

```
server.js              static app + /api/health /api/understand /api/transcribe
lib/ai.js              optional model: strict JSON parse, then spoken reply
public/app.js          voice loop, barge-in, fallbacks, history
public/lib/numbers.js  Hindi/English number words, confidence scoring
public/lib/nlu.js      intent + item + price extraction
public/lib/pricing.js  fair range → counter / settle / bundle plan
public/lib/reply.js    spoken replies (<20 words, same language mix)
public/lib/phrasebook.js  polite phrases in 13 languages
public/lib/pipeline.js shared path used by browser and server
test/nlu.test.js       16 tests over the engine
```

```bash
npm test
```

## Notes and limits

- Speech recognition needs Chrome/Edge/Safari and a secure context (`localhost` counts).
  Firefox has none, so typing is the path there.
- Not every device has a Kannada/Tamil voice installed. When it does not, the app speaks
  the roman transliteration with the Hindi voice and shows both scripts on screen.
- Fair ranges are illustrative sample data. Real coverage would come from crowd-sourced
  purchase logs.
