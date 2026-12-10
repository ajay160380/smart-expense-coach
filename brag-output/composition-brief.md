# Hyperframes Composition Brief: Expense Tracker (Smart Expense Coach)

## Objective
Create a 20-second launch-style brag video (`1920x1080`, `30fps`) showcasing **Expense Tracker (Smart Expense Coach)** — turning WhatsApp texts, Hinglish voice notes, and bill/UPI photos into instant expense logs and AI coaching synced across Web and Mobile.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: `landscape` — `1920x1080` (`30fps`)
- Duration: `20` seconds (`0.0s → 20.0s`)

## Source Material
- Project root: `/Users/ajayvishwakarma/Desktop/expense_project`
- Primary files read: `backend/tracker/templates/tracker/landing.html`, `backend/tracker/templates/tracker/base.html`, `backend/tracker/templates/tracker/dashboard.html`, `mobile_app/src/utils/theme.js`, `mobile_app/src/screens/WelcomeScreen.js`, `README.md`
- Product name: **Expense Tracker** *(Smart Expense Coach)*
- Tagline / strongest claim: `"Nobody opens an app for a ₹50 chai."` / `"Expense Tracking on WhatsApp. Zero Apps."`
- Key UI or visual moment to recreate:
  1. Dark slate glassmorphic phone frame showing live Hinglish WhatsApp chat + brutal AI roast (`"Bhai 250 ka petrol dalwaya"` → `"✅ Logged ₹250 for Fuel 🚗"`).
  2. Receipt & UPI photo scan sweeping into structured `"Model Output"` JSON (`₹4,410.00`, `Food & Dining`, `+20 XP`).
  3. Glassmorphic Web Dashboard (`Monthly Budget`, `Safe-to-Spend`, `Level 12 Spender`) + Android app card.
- Copy that must appear verbatim (grounded in repo):
  - `"Expense Tracking on WhatsApp. Zero Apps."`
  - `"AI Financial Coach Online"`
  - `"Bhai 250 ka petrol dalwaya"` → `"Logged ₹250 for Fuel 🚗"`
  - `"Model Output:"`
  - `"Level 12 Spender"`

## Creative Direction
- Tone preset: `default`
- Creative direction: Playful WhatsApp-native fintech launch — relatable Hinglish humor meets crisp dark glassmorphism.
- Interpretation: Snappy entrances (`0.3–0.5s`) followed by generous hold windows (`>=1.2s`) so every Hinglish chat line, JSON property, and metric is effortless to read.
- Angle: Tracking a ₹50 chai shouldn't take 5 app taps — Expense Tracker turns your everyday WhatsApp chat into your wallet, receipt scanner, and brutal AI finance coach.
- Hook: `"Nobody opens an app / for a ₹50 chai. / So we moved your wallet into WhatsApp."` (`0–3.6s`)
- Outro / punchline: `"Expense Tracker — Track every rupee where you already chat."`
- Avoid:
  - Generic SaaS filler (`"Streamline your workflow"`, `"Supercharge productivity"`)
  - Real database user names, phone numbers, emails, or API secrets
  - Any white text on bright `#25D366` (WCAG contrast fail — use `#052E16` on `#25D366` or white on `#005C4B`)
  - Animating `width`, `height`, `top`, `left` (use `transform`/`scaleX`/`x`/`y`/`opacity` only)

## Visual Identity
- Background: `#0F172A` (dark slate from `dashboard.html` & `base.html`)
- Card / Glass Surface: `#1E293B` with `1px solid #334155`
- Text: `#F8FAFC` (primary), `#CBD5E1` (secondary — high contrast on `#0F172A` / `#1E293B`)
- Accent: `#25D366` / `#4ADE80` (WhatsApp green), `#818CF8` (Indigo primary), `#A855F7` (Violet secondary)
- Display font: `'Outfit', sans-serif` (fallback `system-ui, sans-serif`)
- Body font: `'Inter', sans-serif`, Mono: `'JetBrains Mono', monospace`
- Visual references from project: `assets/images/app-icon.png`, subtle grid lines (`.hero-bg-grid`), ambient blurred gradient orbs, WhatsApp green/dark chat bubbles, glassmorphic `.browser-mockup` traffic-light dots, `.stat-card` grid, and `"Model Output:"` JSON card.

## Storyboard
1. Scene 1 (`0.0s–3.6s`) — Friction Hook (`Nobody opens an app for a ₹50 chai` → `So we moved your wallet into WhatsApp`)
2. Scene 2 (`3.6s–8.8s`) — WhatsApp Hinglish Logging (`Expense Tracking on WhatsApp. Zero Apps.` + live phone chat sequence)
3. Scene 3 (`8.8s–13.0s`) — Bill & UPI Auto-Scan (Receipt scan beam + `Model Output` JSON extraction + `+20 XP`)
4. Scene 4 (`13.0s–17.6s`) — Live Dashboard & Gamified Savings (`Monthly Budget`, `Safe-to-Spend`, `Level 12 Spender`, animated category bars)
5. Scene 5 (`17.6s–20.0s`) — Brand Payoff Outro (`app-icon.png`, `Expense Tracker`, platform chips)

## Audio
- Audio role: Warm upbeat rhythmic bed with tasteful UI clicks, card slides, and soft transition impacts.
- Audio arc: Builds right from `0.0s` into beat-locked reveals at `1.60s`, `3.70s`, `8.96s`, `12.65s`, peaking on the `17.91s` bell payoff before fading cleanly out to `20.0s`.
- Music: `assets/music/happy-beats-business-moves-vol-11-by-ende-dot-app.mp3`
- Music treatment: `data-start="0"`, `data-duration="20"`, `data-volume="0.34"`, `data-fade-in="0.3"`, `data-fade-out="1.2"`, `data-track-index="10"`.
- Music cue guidance: `.agents/skills/brag/assets/music/cues/happy-beats-business-moves-vol-11-by-ende-dot-app.music-cues.json` (`114.84 BPM`). Major strongCue locks: `1.60s`, `3.70s`, `8.96s`, `12.65s`, `17.91s`. Beat grid windows for chat/card reveals: `4.23s`, `5.28s`, `6.00s`, `6.86s`, `10.01s`, `10.54s`, `11.06s`, `13.70s`, `14.22s`, `14.76s`.
- Audio-reactive treatment: Subtle; use pre-extracted 30fps `assets/audio-rms.json` envelope inside the seekable timeline update hook to modulate ambient orb brightness/scale (`1.0 → 1.08`) and final logo aura glow gently. Zero waveform/equalizer graphics.
- Audio-coupled moments:
  - Hook turn pill card (`1.60s`) — `impact/impactSoft_medium_001.ogg`
  - Scene 2 reveal (`3.70s`) — `impact/impactSoft_medium_004.ogg`
  - WhatsApp messages (`4.23s`, `5.10s`, `6.00s`, `6.86s`) — `interface/click_003.ogg`, `casino/card-slide-1.ogg`, `interface/click_002.ogg`, `interface/drop_001.ogg`
  - Scene 3 bill scan (`8.96s`) & JSON payoff (`11.06s`) — `impact/impactSoft_medium_002.ogg`, `interface/drop_001.ogg`
  - Scene 4 stat cards (`13.70s`, `14.22s`, `14.76s`) — `casino/card-slide-1.ogg`, `interface/click_003.ogg`, `interface/drop_001.ogg`
  - Scene 5 outro bell (`17.90s`) — `impact/impactBell_heavy_000.ogg`
- SFX analysis guidance: All selected files are marked low or medium HF risk in `.agents/skills/brag/assets/sfx/sfx-analysis.md`.
- Audio files copied into `brag-output/composition/assets/` using relative paths only (`assets/...`).
