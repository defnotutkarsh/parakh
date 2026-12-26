# Parakh (परख) — Fair Voice Screening for Every Applicant

**Live Demo (Vercel · Mumbai `bom1`):** https://parakh-voice.vercel.app  
**Track:** Sarvam Year-End Hackathon — `Open Initiative` (Solo build · MIT License)

---

## The Problem

Most freshers and early-career applicants in India never even get a reply — silently ghosted by keyword ATS filters before anyone hears them speak. At the same time, hiring teams drown in 300+ resumes per role and cannot realistically call everyone.

## What Parakh Does

**Parakh** (*discernment / testing true merit*) gives every applicant a fair, real voice call in their own Indian language (**Hinglish, Indian English, Hindi, Tamil, and Kannada**), hosted **100% on pure Vercel** with zero external backend servers:

- **No silent ATS rejections:** Missing resume details become `? unknown` follow-up questions asked live on the call — never auto-rejects.
- **Skill over resume polish:** Every call runs in two stages — Stage 1 verifies missing resume facts, then **Sarvam Prism** gates an adaptive Stage 2 **Live Role-Play** or **Practical Scenario**.
- **Hands-free voice & Browser Campaign Studio:** 1-click live Auto-VAD (with Push-to-Talk & text fallbacks), batch PDF intake with WebCrypto SHA-256 caching, multi-role campaign switcher (`Total · Ready · Screened · Shortlisted · Retry`), candidate self-screen view, and dual CSV exports (`results.csv` + `retry_campaign.csv`).
- **Auditable recruiter shortlists:** Calibrated **Sarvam Prism** confidence bars + verbatim **Sarvam 105B** transcript quotes + deterministic TypeScript eligibility rules (`true` / `false` / `unknown`).

---

## Powered by 5 Sarvam AI APIs Together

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

| # | Sarvam Product | Endpoint / Model | Role in Parakh |
|---|---|---|---|
| 1 | **Sarvam Document AI** | `POST /doc-ai/v1/job/parse` | Parses messy/scanned candidate PDFs into reading-order blocks |
| 2 | **Saaras v4 STT** | `POST /speech-to-text` (`saaras:v4`, `codemix`) | Transcribes Indian code-mixed speech with JD `keyterms` |
| 3 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Fast calibrated System 1 engine — Stage 1→2 gate (~88ms `bom1`) + rubric scores |
| 4 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | JD compiler, facts extraction, KV-cached dialogue (up to 91% cache hits, ~223ms), verbatim quotes |
| 5 | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`, MP3) | Natural regional & Hinglish voice (`ritu_hi_customer_warm`, `simran_en_customer`, `nila_ta_customer`, `chaitra_kn_conversation`) |

> **Demo Protection & BYOK:** Public demo includes a guarded per-IP rate limit and 8-turn/call cap (`0`-credit pre-cached sample flow). Power users and judges can supply their own Sarvam key via the in-memory **API Key (BYOK)** drawer (`x-sarvam-key`, never saved to `localStorage`) for 14-turn calls.

---

## Run Locally

```bash
cp .env.example .env.local      # add your SARVAM_API_KEY
npm install
npm test                        # 28 deterministic policy, prompt & ratelimit unit tests
npm run dev                     # http://localhost:3000
node scripts/smoke-api.mjs http://localhost:3000
```

Built solo by Utkarsh for `#SarvamYearEndHackathon` (`@SarvamAI` `@SarvamForDevs`).
