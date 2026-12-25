# Parakh (परख) — AI Voice Hiring Screener powered by Sarvam AI

**Parakh** (*discernment / testing true merit*) is a voice-first, Indian-language AI hiring screener built for the **Sarvam Year-End Hackathon (`Open Initiative`)** and hosted 100% on **Vercel** using **5 Sarvam AI products** together.

## Why Parakh?

First-round hiring in India is stuck between silent keyword ATS filters and hours of repetitive Hinglish/regional screening calls. Pure LLM voice bots hallucinate eligibility rules and break on code-mixed Indian speech.

Parakh separates responsibilities cleanly:
- **Sarvam Document AI (`sarvam-vision`)** parses messy or scanned candidate PDFs.
- **Sarvam 105B (`sarvam-105b-conversations`)** compiles custom Job Descriptions into editable criteria, extracts resume facts (with today's date injected), conducts natural 2-stage interviews, and pulls verbatim transcript evidence quotes.
- **Deterministic TypeScript Policy (`policy.ts`)** enforces hiring rules with three-valued fields (`true` / `false` / `unknown`) so missing resume data triggers live voice probing instead of silent rejection.
- **Saaras v4 (`saaras:v4`, `codemix`) + Bulbul v4 Flash (`bulbul:v4-flash`)** power natural voice calls across **Indian English, Hinglish, Hindi, Tamil, and Kannada**.
- **Sarvam Prism (`sarvam-prism`)** acts as a fast calibrated System 1 decision engine — gating the Stage 1 → Stage 2 Role-Play / Practical Scenario transition mid-call and producing calibrated confidence scores post-call.

## Architecture (100% Pure Vercel + 5 Sarvam APIs)

```mermaid
flowchart LR
    UI["Parakh Recruiter Studio (Next.js on Vercel)"] -->|"POST /api/compile-jd"| LLM0["Sarvam 105B (JD -> Criteria + Stage 2)"]
    UI -->|"POST /api/parse-resume"| DOC["Sarvam Document AI (/doc-ai/v1/job/parse)"]
    DOC -->|"Parsed Markdown"| LLM1["Sarvam 105B (Facts JSON)"]
    LLM1 -->|"SHA-256 Cache"| POL["Deterministic Policy Engine (policy.ts)"]
    UI -->|"Browser Auto-VAD WAV -> /api/voice-turn"| STT["Saaras v4 (codemix)"]
    STT -->|"Transcript"| PRISM["Sarvam Prism (/v2/systemone)"]
    STT -->|"Transcript + Stage Gate"| LLM2["Sarvam 105B Conversations"]
    LLM2 -->|"Reply"| TTS["Bulbul v4 Flash (/text-to-speech)"]
    TTS -->|"Audio + Latency HUD"| UI
    UI -->|"POST /api/scorecard"| SC["Sarvam Prism + 105B Quotes + policy.ts"]
```

## Verified Day 1 Smoke Test Latencies (Dec 25, 2026)

| # | Sarvam Product | Endpoint / Model | Verified RTT |
|---|---|---|---|
| 1 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | `347 ms` |
| 2 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | `150 ms` |
| 3 | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`) | `1158 ms` |
| 4 | **Saaras v4 STT** | `POST /speech-to-text` (`saaras:v4`, `mode=codemix`) | `395 ms` |
| 5 | **Sarvam Document AI** | `POST /doc-ai/v1/job/parse` (end-to-end poll + results) | `1410 ms` |

## Run Locally

```bash
cp .env.example .env.local   # add your SARVAM_API_KEY
npm install
node scripts/smoke-sarvam.mjs # verifies all 5 Sarvam APIs live
npm run dev
```

Built solo for `#SarvamYearEndHackathon` (`@SarvamAI` `@SarvamForDevs`).
