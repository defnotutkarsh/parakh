# Parakh (परख)

**A 3-minute voice interview for every applicant, in their own language.**

When a resume leaves something out, a keyword filter can drop the person before anyone hears them. In Parakh, an AI interviewer called Asha calls and asks instead. Recruiters get a shortlist backed by what people actually said.

**[Try the live demo](https://parakh-voice.vercel.app)** (no login, sample job and applicants already loaded)

![Parakh home page: "Every applicant deserves a real conversation, not a silent reject", next to Asha's greeting in Hindi and buttons for 10 Indian languages and English](public/screenshots/landing.png)

Built solo by Utkarsh for the Sarvam Year-End Hackathon (Open Initiative track). MIT licensed.

## The problem

Freshers apply to 50 jobs and hear nothing back, because a keyword filter dropped them before anyone listened. Recruiters aren't the villain either: with 300 resumes for one role, nobody can call everyone.

*Parakh* means testing something for its true worth. It makes calling everyone possible.

## Try it in two minutes

1. Open the [live demo](https://parakh-voice.vercel.app), pick a language and press **Hear Asha's voice**.
2. Press **Open recruiter workspace** and choose **Vikram Singh**. He has 4 months of experience, and the job asks for a year.
3. Open **Live call** and press **Start voice screen**. Answer as Vikram, by voice or by typing.
4. Keep answering until the screen says **Part 2 of 2**, and finish the role-play with the customer.
5. Press **End and score** to see the scorecard. Vikram needs the role-play: it is where he can show the skill his resume is missing.

## How it works

1. **Add a job and resumes.** Parakh turns the job description into a short list of requirements, then marks each one for every resume: met, a gap, or not mentioned.
2. **Asha asks about the rest.** Gaps and missing details become her questions. After a few answers, she moves on to a short practical round, such as a role-play with a customer who thinks the price is too high.
3. **You get a scorecard.** It has scores, word-for-word quotes, and a result of shortlist, hold or not a fit.

| Before the call: what Asha still needs to ask | After the call: scores and the applicant's own words |
|---|---|
| ![Vikram Singh's overview, listing three things Asha still needs to ask and two requirements already on the resume](public/screenshots/applicant-overview.png) | ![Vikram Singh's scorecard: Hold for review, because he is short of the year of experience but did well in the practical round, with four scores and quotes from the call in Hindi](public/screenshots/scorecard.png) |

### Who decides

The AI scores the call. Fixed rules in [`policy.ts`](src/lib/policy.ts) turn those scores into a result, so the same scores always give the same result, with the reasons listed. The rules also check lengths of experience: the AI reads how long someone worked, and code compares it with what the job asks for.

| Result | When |
|---|---|
| **Shortlist** | Every must-have is confirmed and the scores are strong |
| **Hold for review** | Anything unclear: a gap, an open question, a borderline score, or a call that was cut off or too short |
| **Not a fit** | The applicant said no to a must-have on the call, or the call scores were low |

A gap on the resume never rejects anyone on its own.

### Live phone calls

Asha can hold the whole interview on a normal phone call. The applicant needs no app, link or internet.

```mermaid
flowchart LR
    RING["Plivo or Twilio<br/>rings the phone"] --> REC["Plivo or Twilio<br/>records the answer"]
    REC --> STT["Saaras v4<br/>speech to text"]
    STT --> NEXT["Prism and Sarvam 105B<br/>decide what to say next"]
    NEXT --> TTS["Bulbul v4 Flash<br/>speaks as Asha"]
    TTS --> PLAY["Plivo or Twilio<br/>plays the reply"]
    PLAY -->|"next answer"| REC
    PLAY -->|"interview done"| CARD["Scorecard<br/>in the recruiter's list"]
```

The recruiter connects their own Plivo or Twilio number. [Turn on phone interviews](#turn-on-phone-interviews-optional) has the steps.

### Call everyone in one go

One press rings everyone in a job who still needs a call, up to 15 people at the same time, from your own Plivo or Twilio number. Scorecards come back by themselves. Parakh skips people already screened, duplicates, and missing or wrong numbers. A test run checks the whole list without ringing anyone.

No phone account? The same list works as browser calls, one applicant at a time.

![The call list with three sample applicants. No phone line is connected, so it offers browser calls](public/screenshots/call-list.png)

> **Status:** tried on a real phone line on 29 December 2026: the phone rang, Asha held the interview, and the scorecard came back. Ringing many people at once has so far been tested against a simulated phone company only.

### What the applicant sees

Applicants get their own page: pick a language, choose whether to be recorded, and start. It never shows the scoring, the recruiter's notes or other applicants.

![The applicant's page: "Hi Vikram, Asha is ready to talk", with a language picker and a "Don't record my call" option](public/screenshots/candidate-view.png)

### Also included

- **Natural turn-taking.** Asha waits for a real pause before replying and stops when interrupted. In a noisy room, applicants can tap to speak or type instead.
- **Translation.** Job descriptions, transcripts and scorecards translate between English and all 10 Indian languages.
- **Export.** Download a hiring report, or a follow-up list of people still to call, as CSV files.

## Built on six Sarvam models

```mermaid
flowchart TB
    JD["Job description"] --> LLM1["Sarvam 105B<br/>lists the requirements"]
    CV["Resume"] --> DOC["Document AI<br/>reads the file"]
    DOC --> LLM2["Sarvam 105B<br/>pulls out the facts"]
    LLM1 --> RULES["policy.ts<br/>met, gap or not mentioned"]
    LLM2 --> RULES
    RULES --> ASK["Asha's questions"]

    subgraph CALL["Each turn of the call"]
        direction LR
        STT["Saaras v4<br/>speech to text"] --> PRISM["Prism<br/>ready for the next part?"]
        PRISM --> LLM3["Sarvam 105B<br/>writes the reply"]
        LLM3 --> TTS["Bulbul v4 Flash<br/>speaks it"]
    end

    ASK --> CALL
    CALL --> SCORE["Prism scores<br/>+ 105B picks quotes"]
    SCORE --> VERDICT["policy.ts<br/>shortlist, hold or not a fit"]
```

| Model | What it does here | Response time |
|---|---|---|
| **Document AI** (`sarvam-vision`) | Reads resumes, including messy scans | |
| **Saaras v4** (`saaras:v4`) | Turns mixed speech such as Hinglish into text. Gets up to 12 hints from the job, such as company and tool names | 155 ms |
| **Prism** (`sarvam-prism`) | Scores answers and decides when to start the practical round | 80 to 181 ms |
| **Sarvam 105B** (`sarvam-105b-conversations`) | Writes Asha's replies, reads job descriptions and resumes, picks quotes | 121 to 200 ms |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | Speaks as Asha | 570 to 988 ms |
| **Mayura** (`mayura:v1`) and **Sarvam Translate** (`sarvam-translate:v1`) | Translate job descriptions, transcripts and scorecards | |

Times were measured on the live site in December 2026. It runs on Vercel in Mumbai (`bom1`), with no servers of its own to manage.

### Languages

Every language works for the whole call: listening, thinking and speaking. Applicants can mix in English, as people do at work.

Voice quality is a UTMOS22 score, an automatic estimate of how natural speech sounds, out of 5. The average across the 10 Indian languages is 3.76.

| Language | | Bulbul voice | Voice quality |
|---|---|---|---:|
| Kannada | ಕನ್ನಡ | `chaitra_kn_conversation` | 4.39 |
| Bengali | বাংলা | `roopa_bn_conversational` | 4.37 |
| Tamil | தமிழ் | `nila_ta_customer` | 4.35 |
| Telugu | తెలుగు | `bindu_te_customer` | 3.99 |
| Indian English | English | `simran_en_customer` | 3.85 |
| Malayalam | മലയാളം | `anagha_ml_companion` | 3.67 |
| Odia | ଓଡ଼ିଆ | `ipsita_or_customer` | 3.65 |
| Gujarati | ગુજરાતી | `pooja_gu_customer` | 3.44 |
| Hindi and Hinglish | हिन्दी | `ritu_hi_customer_warm` | 3.33 |
| Marathi | मराठी | `ishita_mr_conversational` | 3.32 |
| Punjabi | ਪੰਜਾਬੀ | `ritu_hi_customer_warm` (the Hindi voice) | 3.11 |

## Privacy and limits

- **Jobs, applicants and transcripts** are saved in your browser, not in a Parakh database. Resumes and speech are sent to Sarvam to be processed.
- **Keys you enter** in **Model settings** stay in that tab's memory and are gone when you refresh. During a phone interview, the server keeps an encrypted copy and deletes it when the call ends.
- **Phone interview transcripts** wait in your private Supabase storage until your browser has collected the scorecard, then they are deleted.
- **Recordings** go to a private storage bucket. Applicants are told before the call and again by Asha, and can turn recording off.
- **The public demo** allows 8 answers per call and limits how often each visitor can use it. With your own Sarvam key, calls go up to 14 answers.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.18 or newer and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/defnotutkarsh/parakh.git
cd parakh
npm install
cp .env.example .env.local
```

Put your key in `.env.local`, then start the app at [localhost:3000](http://localhost:3000):

```bash
npm run dev
```

| Command | What it does |
|---|---|
| `node --test tests/*.test.ts` | Runs the 176 unit tests. No key needed |
| `npm run lint` | Checks code style |
| `npm run build` | Makes the production build |
| `node scripts/smoke-api.mjs http://localhost:3000` | Tests the running app against the real Sarvam services. Uses credits |
| `node scripts/record-greetings.mjs` | Records Asha's home page greetings again after you change their text. Needs `ffmpeg`, uses credits |

### Turn on call recordings (optional)

Without this, Parakh keeps only the transcript.

1. Create a [Supabase](https://supabase.com/dashboard) project.
2. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (it starts with `sb_secret_`) to `.env.local`, and to your Vercel project for the live site.
3. Run `node scripts/setup-recordings.mjs`. It creates the private storage buckets and checks that they work.

Play a recording from the applicant's **Live call** tab. Deleting an applicant or a job does not delete the audio, so use **Delete recording** first.

### Turn on phone interviews (optional)

1. Turn on call recordings, as above. Running calls are kept in the same Supabase project.
2. Deploy the app. The phone company has to reach it over https, so real calls don't work from `localhost`.
3. In **Model settings**, add your Sarvam key and your Plivo or Twilio login and number.
4. Ring yourself first. Add a resume with your own number, press **Call everyone waiting**, and do a test run before the real call.

Expect a pause of a few seconds after each answer: the phone company records it, then Parakh plays Asha's reply. Calls are billed to your phone and Sarvam accounts. Before calling India, check that your number and account are allowed to.

## Find your way around the code

Next.js 16, React 19 and Tailwind 4, all in TypeScript.

| Path | What's there |
|---|---|
| [`src/lib/policy.ts`](src/lib/policy.ts) | The rules for requirements, questions and results |
| [`src/lib/prompts.ts`](src/lib/prompts.ts) | Asha's instructions and opening lines in every language |
| [`src/lib/sarvam.ts`](src/lib/sarvam.ts) | All calls to Sarvam |
| [`src/lib/interview-step.ts`](src/lib/interview-step.ts) | One turn of the interview, shared by browser and phone calls |
| [`src/hooks/useVoiceSession.ts`](src/hooks/useVoiceSession.ts) | Microphone, turn-taking and playback in the browser |
| [`src/app/api/`](src/app/api) | The server routes |
| [`src/components/`](src/components) | The screens |
| [`tests/`](tests) | Unit tests |
| [`video/`](video) | The project's videos, made with Remotion |

## License

[MIT](LICENSE). Speech detection uses [Silero VAD](https://huggingface.co/onnx-community/silero-vad), also MIT.
