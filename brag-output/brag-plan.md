# Brag Plan: Expense Tracker (Smart Expense Coach)

## What is this app?
**Expense Tracker** (Smart Expense Coach) is an AI-powered personal finance tracker that lives directly inside WhatsApp, turning natural Hinglish texts, voice notes, and bill/UPI photos into categorized expenses, budget alerts, and playful financial roasts synced to a glassmorphic web dashboard and Expo mobile app.

## The angle
Nobody opens a 5-screen budgeting app just to log a `₹50 chai` — so Expense Tracker eliminates app friction completely by putting your wallet and AI finance coach inside WhatsApp.

## Hook (first 2-3 seconds)
- `0.15s`: "Nobody opens an app"
- `0.65s`: "for a **₹50 chai**."
- `1.60s` *(beat-locked strong cue)*: Card snap reveal — **"So we moved your wallet into WhatsApp."**

## Key moments (the middle)
1. **WhatsApp Hinglish + Voice Chat Flow (`3.6s–8.8s`)**: Live WhatsApp chat UI inside the phone mockup showing user texting `"Bhai 250 ka petrol dalwaya"` → instant reply `"Logged ₹250 for Fuel 🚗"`, plus `"500 ki coffee"` triggering the AI coach's signature roast.
2. **Bill & UPI Photo Auto-Scan (`8.8s–13.0s`)**: Sample restaurant bill & PhonePe/GPay flow with a crisp scan sweep revealing Groq LLM JSON classification (`category`, `amount`, `sentiment`, `+20 XP`).
3. **Live Dashboard & Gamified Savings (`13.0s–17.6s`)**: Dark slate glassmorphic web dashboard window (`Monthly Budget`, `Safe-to-Spend`, `Level 12 Spender`) with sequential stat cards and animated category progress bars.

## Outro / punchline
- `17.91s` *(beat-locked strong cue)*: App icon halo reveal + **"Expense Tracker — Track every rupee where you already chat."** (`WhatsApp Bot • Web Dashboard • Mobile App`).

## User flow worth showing
**Entry → Action → Result:** Text/speak `"Bhai 250 ka petrol dalwaya"` or snap a bill photo on WhatsApp → AI parses Hinglish + OCR & checks budget → Expense auto-logged (`₹250 Fuel`, `₹4,410 Food & Dining`), `+20 XP` awarded, and synced to the live dashboard.
*(Privacy guard: all displayed amounts and text use grounded fictional/placeholder copy from `landing.html` and sanitized test entries; zero real DB user rows, phone numbers, emails, or secrets appear.)*

## Tone
- Preset: `default`
- Creative direction: Punchy WhatsApp-native fintech launch — playful Hinglish relatability paired with crisp dark glassmorphic UI.
- Interpretation: Brisk, rhythmic reveals anchored to musical beats while holding every readable sentence cleanly (~0.3s/word, >=1.2s settled).

## Format: landscape — 1920x1080 (30fps)
## Duration: 20s

## Visual identity (from the project)
- Background: `#0F172A` (`[data-theme="dark"] --bg`)
- Surface / Card: `#1E293B` (`--bg-card`) and `rgba(30, 41, 59, 0.85)` glass with `1px solid #334155`
- Accent 1 (WhatsApp Green): `#25D366` / `#4ADE80` (readable green on dark slate)
- Accent 2 (Indigo / Violet): `#818CF8` (`--primary` dark) and `#A855F7` (`--accent`)
- Text: `#F8FAFC` (`--text-main`), `#CBD5E1` (`--text2` for high-contrast WCAG AA muted copy)
- Display font: `'Outfit', sans-serif`
- Body font: `'Inter', sans-serif` (`'JetBrains Mono', monospace` for JSON/currency values)
- Strongest visual element: `app-icon.png`, dark glassmorphic browser mockup + floating WhatsApp chat showcase (`landing.html`), and Groq JSON `"Model Output"` card.

## Share copy (draft)
Nobody opens a budgeting app for a ₹50 chai. Built Expense Tracker so you can text Hinglish expenses, send voice notes, or snap bills right on WhatsApp — synced live to a web dashboard and Android app.

## Audio direction
- Role: Warm upbeat rhythmic bed with clean, tactile UI clicks, card slides, and soft impact accents.
- Music: `happy-beats-business-moves-vol-11-by-ende-dot-app.mp3` (114.84 BPM)
- Music treatment: Starts `0.0s` (`data-volume="0.34"`), gentle `0.3s` fade-in, smooth `1.2s` fade-out ending at `20.0s`.
- Music cue guidance: Precomputed preset `.agents/skills/brag/assets/music/cues/happy-beats-business-moves-vol-11-by-ende-dot-app.music-cues.md` (114.84 BPM):
  - Strong cues targeted (`±0.15s`): `1.60s` (Hook turn card), `3.70s` (Scene 2 reveal), `8.96s` (Scene 3 receipt scan), `12.65s` (Scene 4 dashboard transition), `17.91s` (Scene 5 final logo payoff).
  - Beat-grid windows (`±0.10s`): `4.23s / 4.75s / 5.80s / 6.86s` (WhatsApp bubbles & AI replies), `10.01s / 10.54s / 11.06s` (JSON lines & XP pop), `13.70s / 14.22s / 14.76s` (3 dashboard stat cards).
- Audio-reactive treatment: Subtle; drive hero background orb scale/opacity and final logo glow intensity from pre-extracted 30fps `audio-rms.json` envelope. No waveform/equalizer visuals.
- SFX posture: Moderate; low/medium HF risk UI clicks (`click_002`, `click_003`), `drop_001`, `card-slide-1`, `impactSoft_medium_001/002/004`, and `impactBell_heavy_000` on outro.
- Audio-coupled moments: Hinglish bubble pops, AI response chimes, sequential stat card reveals, final brand bell hit.
- Restraint rule: Keep SFX below music spikes; never put overlapping SFX on the same `data-track-index`; no harsh or buzzing error SFX.

## Storyboard

### Scene 1 — Friction Hook — 3.6s (`0.0s → 3.6s`)
Centered dark slate `#0F172A` canvas with grid texture and ambient orbs. Bold Outfit headline: `"Nobody opens an app"` (`0.15s`), `"for a ₹50 chai."` (`0.65s`). At `1.60s` (`// beat-locked`), green glass pill card lands cleanly: `"So we moved your wallet into WhatsApp."` Holds until `3.6s`.
Sequential/interaction: yes — 2-beat headline entrance + beat-locked pill card reveal at `1.60s`.
Audio intent: Crisp intrigue into energetic drop.
Audio-coupled idea: Soft drop on line 2 (`0.60s`), warm impact on beat card (`1.58s`).
Music: upbeat (`vol-11`, `114.84 BPM`)
Transition mood: clean → Scene 2

### Scene 2 — WhatsApp Native Logging — 5.2s (`3.6s → 8.8s`)
Split layout matching `landing.html`: Left side shows `"AI Financial Coach Online"` badge + `"Expense Tracking on WhatsApp. Zero Apps."` + `"English, Hindi & Hinglish."` Right side shows sleek dark phone frame (`Expense Tracker • Online`). Simulated WhatsApp chat plays in sequence:
1) User: `"Bhai 250 ka petrol dalwaya"` (`4.23s`)
2) Bot: `"✅ Logged ₹250 for Fuel 🚗"` (`5.10s`)
3) User: `"500 ki coffee"` (`6.00s`)
4) Bot: `"Logged ₹500 • Food. Another coffee? Budget crying rn."` (`6.86s`)
Sequential/interaction: yes — 4 chat messages popping cleanly on beat grid with subtle scroll lift.
Audio intent: Conversational ping & playful payoff.
Audio-coupled idea: UI clicks on sent messages, card slide/drop on bot replies.
Transition mood: slide/clean → Scene 3

### Scene 3 — Snap a Bill or UPI Screenshot — 4.2s (`8.8s → 13.0s`)
Title `"Snap a bill. AI reads every item."` (`8.96s`). Left: Styled receipt card (`Table #5 • Cold Coffee, Veg Biryani, Hakka Noodles • Total ₹4,410.00`) + animated vertical scan beam (`9.2s–10.1s`) + `GPay / PhonePe` pill. Right: `"Model Output:"` dark code block (`landing.html` pattern) popping structured JSON fields + `✨ +20 XP` pill sequentially on beats (`10.01s`, `10.54s`, `11.06s`, `11.60s`).
Sequential/interaction: yes — scan beam sweeps receipt, then JSON rows reveal one by one.
Audio intent: Smart automation magic.
Audio-coupled idea: Soft impact at scan start (`8.95s`), clicks/drop as parsed output settles.
Transition mood: clean → Scene 4

### Scene 4 — Live Web & Mobile Dashboard — 4.6s (`13.0s → 17.6s`)
Top headline: `"Every text syncs to your dashboard & app."` (`13.0s`). Glassmorphic browser mockup (`dashboard.html` header dots) showing 3 stat cards arriving sequentially (`13.70s`, `14.22s`, `14.76s` — `Monthly Budget ₹20,000`, `Safe-to-Spend ₹650/day`, `Level 12 Spender 🏆`) and category bars (`Food`, `Fuel`, `Shopping`) scaling across smoothly via `scaleX`, alongside a compact Mobile App card (`WhatsApp • Voice • Bill Scan`).
Sequential/interaction: yes — 3 stat cards arrive sequentially, progress bars animate `scaleX(0→1)`.
Audio intent: Satisfying fintech completeness.
Audio-coupled idea: Card-slide & drop accents synced to stat cards; subtle orb RMS glow.
Transition mood: soft → Scene 5

### Scene 5 — Brand Payoff & Outro — 2.4s (`17.6s → 20.0s`)
Clean centered lockup: glowing halo + `app-icon.png` (`17.91s` `// beat-locked`), bold `"Expense Tracker"` (`Smart Expense Coach`), tagline `"Track every rupee where you already chat."`, and platform badges (`WhatsApp Bot`, `Web Dashboard`, `Android App`). Settles cleanly to `20.0s`.
Sequential/interaction: yes — logo + title impact, subtitle settle.
Audio intent: Confident brand bell landing + smooth music fade-out.
Audio-coupled idea: `impactBell_heavy_000.ogg` at `17.90s`; music fades out cleanly `18.8s–20.0s`.

**Music mood for this video:** upbeat (`happy-beats-business-moves-vol-11-by-ende-dot-app.mp3`, 114.84 BPM)
**Audio summary:** Warm upbeat groove from start to finish, accented by crisp UI clicks on WhatsApp messages, soft reveal impacts on key scene locks, and a final resonant bell hit under the Expense Tracker logo as the music fades out.
