# Parakh (परख): Hope for Freshers, Fair Voice Screening for Every Applicant

**Live Demo (Vercel, Mumbai `bom1`):** https://parakh-voice.vercel.app  
**Track:** Sarvam Year-End Hackathon (`Open Initiative`, solo build, MIT License)

![Parakh Campaign Studio showing Aarav Sharma with live resume probe and Stage 2 role-play](public/screenshots/studio-overview.png)

---

## The Problem

Most freshers apply to 50+ roles and never even get a reply. Keyword ATS filters silently ghost them before anyone hears them speak. At the same time, hiring teams drown in 300+ resumes per role and cannot call every applicant either.

## What Parakh Does

**Parakh** (*discernment / testing true merit*) gives every applicant a real voice screen in their own Indian language (**Hinglish, Indian English, Hindi, Tamil, and Kannada**), running **100% serverless on Vercel Mumbai (`bom1`)** with zero external telephony servers:

- **No silent ATS rejections (`? unknown` becomes a live voice probe):** Missing resume details turn into live spoken follow-up questions instead of auto-rejects. Built-in demo candidate **Aarav Sharma** has a Pune resume with missing Bengaluru relocation (`? unknown`), so Asha asks him live on the call.
- **Freshers still get heard:** Built-in fresher **Vikram Singh** (`Campus Outreach Intern`, 4 months experience) would be auto-rejected by a keyword ATS on paper. Parakh still puts him in the queue with 3 tailored voice probes (`Q1` to `Q3`) and a Stage 2 role-play so skill beats resume formatting.
- **Zero-leak Candidate Self-Screen Mode:** Switch from Recruiter Studio to Candidate View with one click. Recruiter rubrics, other applicants, and API key controls disappear so any candidate can take a calm hands-free screen.
- **Browser Campaign Studio:** 1-click live Auto-VAD hands-free voice (with Push-to-Talk and text fallbacks), batch PDF intake with WebCrypto SHA-256 caching, multi-role campaign switcher (`Total · Ready · Screened · Shortlist · Follow-up`), and formula-safe dual CSV exports (`results.csv` + `retry_campaign.csv`).
- **Auditable recruiter shortlists:** Calibrated **Sarvam Prism** confidence scores, verbatim **Sarvam 105B** transcript quotes, and deterministic TypeScript eligibility rules (`true` / `false` / `unknown`).

### Inside the Studio

| Fresher `Vikram Singh` gets live probes instead of silent ATS reject | Candidate Self-Screen Mode (zero recruiter leaks) |
|---|---|
| ![Vikram Singh fresher candidate queued for live voice probes](public/screenshots/fresher-vikram-probe.png) | ![Candidate Self-Screen Mode in Hinglish with hands-free Auto-VAD](public/screenshots/candidate-self-screen.png) |

---

## Powered by 5 Sarvam AI APIs Together (Live `bom1` Numbers)

Measured live on `https://parakh-voice.vercel.app` (`x-vercel-id: bom1::bom1`, `39-45ms` RTT):

```mermaid
flowchart LR
    UI["Parakh Campaign Studio (Next.js on Vercel bom1)"] -->|"POST /api/compile-jd"| LLM0["Sarvam 105B (JD -> Criteria + Stage 2)"]
    UI -->|"POST /api/parse-resume"| DOC["Sarvam Document AI (/doc-ai/v1/job/parse)"]
    DOC -->|"Sorted Blocks"| LLM1["Sarvam 105B (Facts JSON)"]
    LLM1 -->|"SHA-256 Cache"| POL["Deterministic Policy Engine (policy.ts)"]
    UI -->|"Hands-Free Auto-VAD -> /api/voice-turn"| STT["Saaras v4 (codemix + keyterms)"]
    STT -->|"Transcript"| PRISM["Sarvam Prism (/v2/systemone)"]
    STT -->|"Transcript + Stage Gate"| LLM2["Sarvam 105B Conversations (KV Cached)"]
    LLM2 -->|"Reply"| TTS["Bulbul v4 Flash (/text-to-speech MP3)"]
    TTS -->|"Audio + Pipeline HUD"| UI
    UI -->|"POST /api/scorecard"| SC["Sarvam Prism + 105B Quotes + policy.ts"]
```

| # | Sarvam Product | Endpoint / Model | Role & Measured `bom1` Performance |
|---|---|---|---|
| 1 | **Sarvam Document AI** | `POST /doc-ai/v1/job/parse` | Parses messy/scanned candidate PDFs into reading-order blocks with SHA-256 caching |
| 2 | **Saaras v4 STT** | `POST /speech-to-text` (`saaras:v4`, `codemix`) | Transcribes Indian code-mixed speech with JD `keyterms` (`155ms` live) |
| 3 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Fast calibrated System 1 engine for Stage 1 to 2 gating and rubric scores (`80-181ms` live) |
| 4 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | JD compiler, facts extraction, KV-cached dialogue (`97.1%` S1 / `88.4-92.7%` S2 cache hits, `121-200ms` live), verbatim quotes |
| 5 | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`, MP3) | Natural regional & Hinglish voice (`570-988ms` live, `0ms` LRU hit; `ritu_hi_customer_warm`, `simran_en_customer`, `nila_ta_customer`, `chaitra_kn_conversation`) |

> **Demo Protection & BYOK:** The public demo includes a guarded per-IP rate limit, 8-turn/call cap, and a `0`-credit pre-cached sample flow. Judges and power users can enter their own Sarvam key in the in-memory **API Key (BYOK)** drawer (`x-sarvam-key`, never written to `localStorage`) for 14-turn calls.

---

## Run Locally

```bash
cp .env.example .env.local        # add your SARVAM_API_KEY
npm install
node --test tests/*.test.ts       # 33 deterministic policy, prompt & ratelimit unit tests
npm run dev                       # http://localhost:3000
node scripts/smoke-api.mjs http://localhost:3000
```

Built solo by Utkarsh for `#SarvamYearEndHackathon` (`@SarvamAI` `@SarvamForDevs`).
