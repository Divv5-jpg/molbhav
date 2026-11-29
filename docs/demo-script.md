# MolBhav — 3 minute demo video script

Record on a phone, screen + voice, in one take if possible. Start the app with
`docker compose up --build`, open `http://localhost:3000` on the phone (same Wi-Fi).

Keep the captions on screen; the viewer is reading and listening at the same time.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:15 | Title over the app | "I am at Lajpat Nagar. A seller wants twelve hundred for a cotton kurti. I have no idea if that is fair." |
| 0:15–0:35 | Press the mic, say **"Lajpat Nagar"** | "One button. It remembers where I am." |
| 0:35–1:00 | Say **"cotton kurti barah sau bol raha hai"** | "It gives me the fair range, a counter, and where to settle — nineteen words, hands-free." |
| 1:00–1:20 | Say **"do ke liye one thousand bol raha hai"** | "For bundles it works out the per-piece price." |
| 1:20–1:45 | Say **"tell him politely in Kannada that eight hundred is too high, I will pay five hundred"**, then **"phir se bolo"** | "It speaks the local language for me, and repeats it slowly when I ask." |
| 1:45–2:05 | Say **"kurti paanch bol raha hai"** → **"haan"** | "When it is not sure of the number, it reads it back instead of guessing." |
| 2:05–2:25 | Say **"kam karo"**, then **"chhod du"** | "Short commands: push the counter down, or ask whether to walk away." |
| 2:25–2:45 | Say **"five fifty mein le liya"**, show the saved deal | "It logs what I actually paid — and the app learns from it." |
| 2:45–3:00 | Show Settings: "AI model: key not set" | "It ran the whole time with no API keys. The model is optional; the bargaining engine is ours." |

Notes:
- If the phone microphone misbehaves on camera, use the **Type instead** box — same flow.
- Do not add music over the replies; the spoken answer is the demo.
- Say the item and price clearly; the app listens for ~1.2s of silence before answering.
