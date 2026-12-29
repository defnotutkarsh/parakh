import type { LanguageMode } from "./types";

export interface Greeting {
  id: LanguageMode;
  native: string;
  english: string;
  htmlLang: string;
  text: string;
}

/**
 * Same wording as Asha's real opening line in src/lib/prompts.ts, minus the role.
 * Each one is recorded in public/audio. After changing any text here, run
 * `node scripts/record-greetings.mjs` so the voice still matches the words.
 */
export const GREETINGS: readonly Greeting[] = [
  {
    id: "hinglish",
    native: "हिन्दी",
    english: "Hindi",
    htmlLang: "hi",
    text: "हैलो! मैं आशा बोल रही हूँ, hiring team से। अभी दो minute बात हो सकती है?",
  },
  {
    id: "ta-IN",
    native: "தமிழ்",
    english: "Tamil",
    htmlLang: "ta",
    text: "Hello! நான் Asha பேசுறேன், hiring team-ல இருந்து. இப்போ ரெண்டு minute பேசலாமா?",
  },
  {
    id: "te-IN",
    native: "తెలుగు",
    english: "Telugu",
    htmlLang: "te",
    text: "Hello! నేను Asha మాట్లాడుతున్నాను, hiring team నుండి. ఇప్పుడు రెండు minute మాట్లాడవచ్చా?",
  },
  {
    id: "kn-IN",
    native: "ಕನ್ನಡ",
    english: "Kannada",
    htmlLang: "kn",
    text: "Hello! ನಾನು Asha ಮಾತಾಡ್ತಿದ್ದೀನಿ, hiring team ಇಂದ. ಈಗ ಎರಡು minute ಮಾತಾಡೋಕೆ ಆಗುತ್ತಾ?",
  },
  {
    id: "bn-IN",
    native: "বাংলা",
    english: "Bengali",
    htmlLang: "bn",
    text: "হ্যালো! আমি আশা বলছি, hiring team থেকে। এখন দু'minute কথা বলা যাবে?",
  },
  {
    id: "mr-IN",
    native: "मराठी",
    english: "Marathi",
    htmlLang: "mr",
    text: "हॅलो! मी आशा बोलतेय, hiring team मधून. आत्ता दोन minute बोलता येईल का?",
  },
  {
    id: "gu-IN",
    native: "ગુજરાતી",
    english: "Gujarati",
    htmlLang: "gu",
    text: "હેલો! હું આશા બોલું છું, hiring team માંથી. અત્યારે બે minute વાત થઈ શકે?",
  },
  {
    id: "ml-IN",
    native: "മലയാളം",
    english: "Malayalam",
    htmlLang: "ml",
    text: "Hello! ഞാൻ Asha ആണ്, hiring team-ൽ നിന്ന് വിളിക്കുന്നത്. ഇപ്പോൾ രണ്ട് minute സംസാരിക്കാമോ?",
  },
  {
    id: "pa-IN",
    native: "ਪੰਜਾਬੀ",
    english: "Punjabi",
    htmlLang: "pa",
    text: "ਹੈਲੋ! ਮੈਂ ਆਸ਼ਾ ਬੋਲ ਰਹੀ ਹਾਂ, hiring team ਤੋਂ। ਹੁਣੇ ਦੋ minute ਗੱਲ ਹੋ ਸਕਦੀ ਹੈ?",
  },
  {
    id: "od-IN",
    native: "ଓଡ଼ିଆ",
    english: "Odia",
    htmlLang: "or",
    text: "Hello! ମୁଁ Asha କହୁଛି, hiring team ରୁ। ଏବେ ଦୁଇ minute କଥା ହୋଇପାରିବ କି?",
  },
  {
    id: "en-IN",
    native: "English",
    english: "English",
    htmlLang: "en",
    text: "Hello! I am Asha, calling from the hiring team. Is now a good time for a quick chat?",
  },
];

export function getGreeting(language: LanguageMode): Greeting {
  const id = language === "hi-IN" ? "hinglish" : language;
  return GREETINGS.find((item) => item.id === id) ?? GREETINGS[0];
}

/** Asha's recording of this greeting, served from public/. */
export function greetingAudioSrc(id: LanguageMode): string {
  return `/audio/greeting-${id}.mp3`;
}
