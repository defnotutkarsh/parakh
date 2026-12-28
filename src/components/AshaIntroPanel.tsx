"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Play, Square } from "lucide-react";
import type { LanguageMode } from "@/lib/types";

const SAMPLE_AUDIO_SRC = "/audio/asha-sample.mp3";

/**
 * Loudness of /audio/asha-sample.mp3 in 52 equal slices (percent of peak), so
 * the bars line up with what Asha is actually saying. Regenerate these if the
 * clip is ever replaced.
 */
const SAMPLE_PEAKS = [
  65, 86, 100, 61, 38, 8, 91, 78, 65, 68, 68, 60, 61, 47, 85, 77, 65, 71, 32,
  30, 8, 91, 46, 48, 90, 53, 75, 42, 77, 36, 79, 54, 77, 44, 80, 50, 69, 37, 41,
  8, 68, 75, 72, 86, 72, 81, 44, 52, 56, 85, 53, 8,
] as const;

const BAR_COUNT = SAMPLE_PEAKS.length;

/** What Asha says in the clip. Shown as a caption while it plays. */
const SAMPLE_CAPTION =
  "हैलो आरव! मैं आशा बोल रही हूँ, hiring team से। आपने Inside Sales role के लिए apply किया था। अभी दो minute बात हो सकती है?";

interface Greeting {
  id: LanguageMode;
  native: string;
  english: string;
  htmlLang: string;
  text: string;
}

/** Same wording as Asha's real opening line in src/lib/prompts.ts, minus the role. */
const GREETINGS: readonly Greeting[] = [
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

function getGreeting(language: LanguageMode): Greeting {
  const id = language === "hi-IN" ? "hinglish" : language;
  return GREETINGS.find((item) => item.id === id) ?? GREETINGS[0];
}

export interface AshaIntroPanelProps {
  language: LanguageMode;
  /** When given, the panel shows its own language buttons. */
  onLanguageChange?: (language: LanguageMode) => void;
  className?: string;
}

/**
 * The Parakh sound mark at full size: Asha's greeting, her real voice sample,
 * and (optionally) the languages she speaks.
 */
export function AshaIntroPanel({
  language,
  onLanguageChange,
  className = "",
}: AshaIntroPanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  // The clip is in Hinglish, so the panel shows Hindi while it plays.
  const greeting = getGreeting(isPlaying ? "hinglish" : language);

  const releaseAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audioRef.current = null;
  }, []);

  useEffect(() => releaseAudio, [releaseAudio]);

  const handleToggle = useCallback(() => {
    if (audioRef.current) {
      releaseAudio();
      setIsPlaying(false);
      return;
    }

    const audio = new Audio(SAMPLE_AUDIO_SRC);
    const finish = () => {
      if (audioRef.current !== audio) return;
      releaseAudio();
      setIsPlaying(false);
    };
    audio.onended = finish;
    audio.onerror = finish;
    audioRef.current = audio;
    setIsPlaying(true);
    void audio.play().catch(finish);
  }, [releaseAudio]);

  /** Swell the bars around `head` (0..1). Null returns them to rest. */
  const paintBars = useCallback((head: number | null, showProgress: boolean) => {
    barRefs.current.forEach((bar, index) => {
      if (!bar) return;
      if (head === null) {
        bar.style.transform = "";
        bar.style.opacity = "";
        return;
      }
      const position = (index + 0.5) / BAR_COUNT;
      const distance = Math.abs(position - head) * BAR_COUNT;
      const swell = Math.max(0, 1 - distance / 4);
      bar.style.transform = `scaleY(${(1 + swell * 0.4).toFixed(3)})`;
      bar.style.opacity = showProgress && position > head ? "0.42" : "1";
    });
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      paintBars(null, false);
      return;
    }
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
        paintBars(audio.currentTime / audio.duration, true);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [isPlaying, paintBars]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isPlaying || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    paintBars((event.clientX - rect.left) / rect.width, false);
  };

  const handlePointerLeave = () => {
    if (!isPlaying) paintBars(null, false);
  };

  return (
    <section
      aria-label="Meet Asha"
      className={`flex flex-col overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
        <p
          key={isPlaying ? "sample" : greeting.id}
          lang={greeting.htmlLang}
          className="animate-greeting-in min-h-[8.75rem] text-xl font-semibold leading-[1.6] sm:min-h-[6.75rem] sm:text-2xl sm:leading-[1.5]"
        >
          {isPlaying ? SAMPLE_CAPTION : greeting.text}
        </p>

        <div
          aria-hidden="true"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="flex h-28 items-center gap-[2px] sm:h-36 sm:gap-1"
        >
          {SAMPLE_PEAKS.map((peak, index) => (
            <span
              key={index}
              ref={(node) => {
                barRefs.current[index] = node;
              }}
              className="animate-bar-rise min-w-0 flex-1 rounded-full bg-brand transition-[transform,opacity] duration-150 ease-out"
              style={{
                height: `${Math.round(peak * 0.7)}%`,
                animationDelay: `${Math.abs(index - BAR_COUNT / 2) * 14}ms`,
              }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={handleToggle}
            className="inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-line-strong bg-white px-5 text-base font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
          >
            {isPlaying ? (
              <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            )}
            {isPlaying ? "Stop" : "Hear Asha’s voice"}
          </button>
          <span className="text-sm text-ink-secondary">
            8 seconds, in Hinglish
          </span>
        </div>
      </div>

      {onLanguageChange && (
        <div className="space-y-3 border-t border-line px-6 py-5 sm:px-8">
          <p className="text-sm text-ink-secondary">
            See how she says hello in 10 Indian languages and English
          </p>
          <div className="flex flex-wrap gap-2">
            {GREETINGS.map((item) => {
              const selected = item.id === greeting.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  lang={item.htmlLang}
                  aria-pressed={selected}
                  aria-label={item.english}
                  disabled={isPlaying}
                  onClick={() => onLanguageChange(item.id)}
                  className={`min-h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors cursor-pointer disabled:cursor-default ${
                    selected
                      ? "border-action bg-action text-white"
                      : "border-line bg-white text-ink-secondary hover:border-line-strong hover:text-ink disabled:opacity-60"
                  }`}
                >
                  {item.native}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
