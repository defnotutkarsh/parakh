# Parakh (परख): Hope for Freshers, Fair Voice Screening for Every Applicant

**Live Demo (Vercel, Mumbai `bom1`):** https://parakh-voice.vercel.app  
**Track:** Sarvam Year-End Hackathon (`Open Initiative`, solo build, MIT License)

![Parakh landing view comparing Traditional Keyword ATS auto-rejection against Parakh Fair-Chance Voice Screen](public/screenshots/studio-overview.png)

---

## The Problem

Most freshers apply to 50+ roles and never even get a reply. Keyword ATS filters silently ghost them before anyone hears them speak. At the same time, hiring teams drown in 300+ resumes per role and cannot call every applicant either.

## What Parakh Does

**Parakh** (*discernment / testing true merit*) gives every applicant a calm 3-minute voice screen in their own Indian language (**10 Indian languages plus Hinglish and Indian English**), running **100% serverless on Vercel Mumbai (`bom1`)** with zero external servers required:

- **No silent ATS rejections (`? unknown` becomes a live voice probe):** Missing resume details turn into live spoken follow-up questions instead of auto-rejects. Built-in demo candidate **Aarav Sharma** has a Pune resume with missing Bengaluru relocation (`? unknown`), so Asha asks him directly on the call.
- **Freshers still get heard:** Built-in fresher **Vikram Singh** (`Campus Outreach Intern`, 4 months experience) gets auto-rejected in 0.2s by a keyword ATS. Parakh keeps him in the queue with tailored voice probes and a Stage 2 practical role-play so real skill beats resume formatting.
- **Calm 2-Pane Recruiter Workspace & Zero-Leak Candidate View:** Walk through `1. Overview`, `2. Live Call` (glowing Asha voice orb + transcript), and `3. Scorecard`, or switch to **Candidate View** where recruiter rubrics, other applicants, and API key controls disappear.
- **Stranger-Tested Voice Reliability:** Hardware AEC3 echo cancellation preserved, speech found by [Silero VAD](https://huggingface.co/onnx-community/silero-vad) running in the browser (loudness check as backup), timings tuned from live stranger testing (`1350ms` silence hold, `500ms` pre-roll, `240ms` barge-in), debounced noisy-room Tap-to-Speak hint, live deleted-criteria pruning, and Push-to-Talk/text fallbacks.
- **1-Click Mayura Translation & Auditable Shortlists:** Translate role briefs, live/saved transcripts, and hiring scorecards across English and all 10 Indian languages in one click. Every verdict combines calibrated **Sarvam Prism** behavioral anchors, verbatim **Sarvam 105B** quotes, deterministic TypeScript rules (`true` / `false` / `unknown`), and formula-safe CSV exports (`Hiring Report` + `Follow-up List`).
- **Call Everyone in One Go (your own Plivo / Twilio line):** One button rings every applicant in a job who still needs a call, up to 15 people at the same time, and Asha interviews each of them on the phone. Scorecards come back by themselves, with live status per person and a stop button. It skips people already screened, missing or wrong numbers, and duplicates. If the line drops, low scores alone never reject anyone. Without a working phone login it says what is missing and switches to browser calls, one applicant at a time. A test run checks the whole list without ringing anyone. No audio server to run: the phone company records each answer, Parakh plays Asha's reply, so there is a pause of a few seconds after each answer. Setup is [below](#phone-interviews-optional).

### Inside Parakh

| Fresher `Vikram Singh` stays in the running (`Ask on Call`) | Candidate View (zero recruiter leaks, native language picker) |
|---|---|
| ![Vikram Singh fresher candidate overview with Ask on Call fair-chance checklist](public/screenshots/fresher-vikram-probe.png) | ![Candidate View with calm welcome note and Indian language picker](public/screenshots/candidate-self-screen.png) |

**10 Indian Languages + English Native-Script Selector:**

![Parakh 10 Indian languages native-script popover showing Hindi, Tamil, Telugu, Bengali, Kannada, Marathi, Gujarati, Malayalam, Punjabi, and Odia](public/screenshots/lang-popover-10-langs.png)

---

## 10 Indian Languages (+ Hinglish & Indian English) & Day 4 Voice Benchmarks

Every language uses native-script prompting with workplace English kept in Latin script so `saaras:v4` (`codemix`) and `bulbul:v4-flash` handle real Indian workplace speech cleanly. Benchmarked across all 10 Indian languages + Indian English using **UTMOS22 MOS** (`3.761 / 5.0` mean across 10 Indian languages):

| Language | Code | Native Label | Bulbul v4 Flash Speaker | Live UTMOS22 MOS |
|---|---|---|---|---:|
| **Kannada** | `kn-IN` | ಕನ್ನಡ | `chaitra_kn_conversation` | **4.387** |
| **Bengali** | `bn-IN` | বাংলা | `roopa_bn_conversational` | **4.368** |
| **Tamil** | `ta-IN` | தமிழ் | `nila_ta_customer` | **4.346** |
| **Telugu** | `te-IN` | తెలుగు | `bindu_te_customer` | **3.992** |
| **Indian English** | `en-IN` | English | `simran_en_customer` | **3.852** |
| **Malayalam** | `ml-IN` | മലയാളം | `anagha_ml_companion` | **3.672** |
| **Odia** | `od-IN` | ଓଡ଼ିଆ | `ipsita_or_customer` | **3.652** |
| **Gujarati** | `gu-IN` | ગુજરાતી | `pooja_gu_customer` | **3.436** |
| **Hindi** *(+ Hinglish)* | `hi-IN` | हिन्दी | `ritu_hi_customer_warm` | **3.326** |
| **Marathi** | `mr-IN` | मराठी | `ishita_mr_conversational` | **3.324** |
| **Punjabi** | `pa-IN` | ਪੰਜਾਬੀ | `ritu_hi_customer_warm` | **3.107** |

> **Day 4 A/B Findings Shipped to Prod:**
> - **Bulbul `enable_preprocessing: false`:** Fixed Hinglish workplace speech (`"Mon से 7"` became crisp `"Mon-Sat"` and `"1.5 LPA"`), improving UTMOS22 MOS (`3.414 -> 3.539`) and cutting TTS latency by `231ms` in live A/B testing.
> - **Dynamic 50-Keyterm STT + Noise Guard:** Merges compiled JD terms into `saaras:v4` (`codemix`) with post-STT noise filtering.
> - **Calibrated Prism + Structured 105B JSON:** Behavioral scoring anchors, object-legend parsing, strict JSON mode for JD/fact extraction, and Stage 2 anti-repetition `frequency_penalty`.
> - **Speakers & 1-Click Translate:** All 10 Indian languages plus Hinglish and Indian English run live across STT, LLM, and TTS (Punjabi shares `ritu_hi_customer_warm`). `POST /api/translate` (`mayura:v1`, with `sarvam-translate:v1` formal support) translates JDs, transcripts, and scorecards in one click.

---

## Powered by 6 Sarvam AI APIs Together (Live `bom1` Numbers)

Measured live on `https://parakh-voice.vercel.app` (`x-vercel-id: bom1::bom1`, `39-45ms` RTT):

```mermaid
flowchart LR
    UI["Parakh Studio (Next.js on Vercel bom1)"] -->|"POST /api/compile-jd"| LLM0["Sarvam 105B (Structured JSON -> Criteria + Stage 2)"]
    UI -->|"POST /api/parse-resume"| DOC["Sarvam Document AI (/doc-ai/v1/job/parse)"]
    DOC -->|"Sorted Blocks"| LLM1["Sarvam 105B (Facts JSON)"]
    LLM1 -->|"SHA-256 Cache"| POL["Deterministic Policy Engine (policy.ts)"]
    UI -->|"AEC3 + Silero VAD (in the browser) -> /api/voice-turn"| STT["Saaras v4 (codemix + up to 12 keyterms)"]
    STT -->|"Transcript"| PRISM["Sarvam Prism (/v2/systemone)"]
    STT -->|"Transcript + Stage Gate"| LLM2["Sarvam 105B Conversations (KV Cached)"]
    LLM2 -->|"Reply"| TTS["Bulbul v4 Flash (/text-to-speech MP3)"]
    TTS -->|"Audio + Model settings"| UI
    UI -->|"POST /api/scorecard"| SC["Sarvam Prism + 105B Quotes + policy.ts"]
    UI -->|"POST /api/translate (1-Click)"| TRANS["Mayura / Sarvam Translate (/translate)"]
    TRANS -->|"Translated Brief / Transcript / Scorecard"| UI
```

| # | Sarvam Product | Endpoint / Model | Role & Measured `bom1` Performance |
|---|---|---|---|
| 1 | **Sarvam Document AI** | `POST /doc-ai/v1/job/parse` (`sarvam-vision`) | Parses messy/scanned candidate PDFs into reading-order blocks with SHA-256 caching and partial-OCR resilience |
| 2 | **Saaras v4 STT** | `POST /speech-to-text` (`saaras:v4`, `codemix`) | Transcribes Indian code-mixed speech across 10 Indian languages + English with up to 12 dynamic JD keyterms, re-checked without them if they leak into the answer (`155ms` live) |
| 3 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Calibrated System 1 engine for Stage 1 to 2 gating, behavioral rubric scores, and criterion fallbacks (`80-181ms` live) |
| 4 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | Structured JSON JD/facts extraction, KV-cached dialogue (`97.1%` S1 / `88.4-92.7%` S2 cache hits, `121-200ms` live), verbatim quotes |
| 5 | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`, MP3) | Natural voices across 10 Indian languages, Hinglish & English (`3.761/5.0` mean UTMOS22 MOS, `570-988ms` live, `0ms` LRU hit, `enable_preprocessing: false`) |
| 6 | **Mayura / Sarvam Translate** | `POST /translate` (`mayura:v1`, `sarvam-translate:v1`) | 1-click translation for JD briefs, live/saved transcripts, and scorecards across English and 10 Indian languages (`auto` detection, 64-entry demo LRU cache) |

> **Demo Protection & BYOK:** The public demo includes a guarded per-IP rate limit, an 8-turn/call cap that the server counts itself (signed call token), and a `0`-credit pre-cached sample flow. Judges and power users can enter their own Sarvam key in the in-memory **Model settings** panel (`x-sarvam-key`, never written to `localStorage`) for 14-turn calls.

---

## Run Locally

```bash
cp .env.example .env.local        # add your SARVAM_API_KEY
npm install
node --test tests/*.test.ts       # 158 deterministic policy, prompt, audio, speech detection, ratelimit, recording, phone interview & call-list unit tests
npm run dev                       # http://localhost:3000
node scripts/smoke-api.mjs http://localhost:3000
```

### Call recordings (optional)

Without setup, calls are not recorded and only the transcript is kept. To keep the audio:

1. Create a [Supabase](https://supabase.com/dashboard) project.
2. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (starts with `sb_secret_`) to `.env.local`, and to the Vercel project for the live site.
3. Run `node scripts/setup-recordings.mjs`. It creates the private `call-recordings` bucket and checks that it works.

Each spoken turn is saved as its own clip, in one folder per call. The applicant is told before the call and again by Asha, and can turn recording off. Play a call from the applicant's **Live call** tab, or open the folder in Supabase Storage. Deleting an applicant or a job does not delete the audio: use **Delete recording** first.

### Phone interviews (optional)

1. Set up Supabase as above. The same script also creates the private `phone-calls` bucket, which holds each call while it runs.
2. Deploy. The phone company has to reach the site over https, so real calls do not work from `localhost`.
3. In **Model settings**, add your Sarvam API key and your Plivo or Twilio login and number. This tab keeps them in memory only. While a call runs, the server keeps an encrypted copy, and deletes it when the call ends.
4. Ring yourself first: add a resume with your own number, open **Call everyone**, and do a test run before the real call.

Calls are billed to your phone and Sarvam accounts. Before calling India, check that your number and account are allowed to.

Built solo by Utkarsh for `#SarvamYearEndHackathon` (`@SarvamAI` `@SarvamForDevs`).
