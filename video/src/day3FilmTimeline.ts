// Auto-generated from measured ffprobe durations & 30fps RMS speech envelopes
// Editorial Product Film: calm Apple/Red Pen pacing, zero cartoon beats, zero em-dashes
// Narrator: simran_en_customer (en-IN, public bulbul:v4-flash, pace 0.96, temp 0.55)
// Live Call: real unedited Asha Hinglish opener (ritu_hi_customer_warm, 7.549s)
// Total runtime: 2190 frames (73.00s @ 30fps)

export const FILM_FPS = 30 as const;
export const FILM_TOTAL_FRAMES = 2190 as const;

export type FilmSceneId =
  | "scene1a-open"
  | "scene1b-brand"
  | "scene2-hero"
  | "scene3-probe"
  | "scene4a-lead"
  | "scene4b-asha"
  | "scene5-dignity"
  | "scene6-langs"
  | "scene7-outro";

export interface FilmScene {
  readonly id: FilmSceneId;
  readonly sceneKey: string;
  readonly sceneNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly title: string;
  readonly startFrame: number;
  readonly durationFrames: number;
  readonly endFrame: number;
  readonly audioFile: string | null;
  readonly audioDelayFrames: number;
  readonly audioDurationSec: number;
  readonly narration: string;
}

export interface AshaHinglishLine {
  readonly id: string;
  readonly text: string;
  readonly englishGloss: string;
  readonly localStartFrame: number;
  readonly localEndFrame: number;
  readonly startFrame: number;
  readonly endFrame: number;
}

export interface EditorialSubtitle {
  readonly sceneId: FilmSceneId;
  readonly text: string;
  readonly startFrame: number;
  readonly endFrame: number;
}

export interface FilmSfxCue {
  readonly id: string;
  readonly file: string;
  readonly frame: number;
  readonly volume: number;
}

export const FILM_AUDIO = {
  bgm: "day3-film-audio/bgm-editorial.mp3",
  ashaOpener: "day3-film-audio/scene4b-asha-opener.mp3",
  vo: {
    open: "day3-film-audio/vo-01-open.mp3",
    hero: "day3-film-audio/vo-02-hero.mp3",
    probe: "day3-film-audio/vo-03-probe.mp3",
    lead: "day3-film-audio/vo-04a-lead.mp3",
    dignity: "day3-film-audio/vo-05-dignity.mp3",
    langs: "day3-film-audio/vo-06-langs.mp3",
    outro: "day3-film-audio/vo-07-outro.mp3",
  },
  sfx: {
    penCircle: "day3-film-audio/sfx-pen-circle.mp3",
    softClick: "day3-film-audio/sfx-soft-click.mp3",
    warmSwell: "day3-film-audio/sfx-warm-swell.mp3",
  },
} as const;

export const FILM_SCENES: readonly FilmScene[] = [
  {
    "id": "scene1a-open",
    "sceneKey": "1A",
    "sceneNumber": 1,
    "title": "Opening: Fifty Applications and the Second Look",
    "startFrame": 0,
    "durationFrames": 315,
    "endFrame": 315,
    "audioFile": "day3-film-audio/vo-01-open.mp3",
    "audioDelayFrames": 12,
    "audioDurationSec": 10.031,
    "narration": "You know that feeling after sending fifty job applications, and hearing nothing back. Keyword filters decide in milliseconds. Parakh takes a second look."
  },
  {
    "id": "scene1b-brand",
    "sceneKey": "1B",
    "sceneNumber": 1,
    "title": "Brand Mark Reveal: Parakh",
    "startFrame": 315,
    "durationFrames": 66,
    "endFrame": 381,
    "audioFile": null,
    "audioDelayFrames": 0,
    "audioDurationSec": 0.0,
    "narration": ""
  },
  {
    "id": "scene2-hero",
    "sceneKey": "2",
    "sceneNumber": 2,
    "title": "Calm Three-Minute Voice Conversation",
    "startFrame": 381,
    "durationFrames": 300,
    "endFrame": 681,
    "audioFile": "day3-film-audio/vo-02-hero.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 9.639,
    "narration": "Hiring teams drown in hundreds of resumes and cannot call everyone. Parakh replaces silent paper screening with a calm three-minute voice conversation."
  },
  {
    "id": "scene3-probe",
    "sceneKey": "3",
    "sceneNumber": 3,
    "title": "Unknown Gaps Become Live Call Plans",
    "startFrame": 681,
    "durationFrames": 310,
    "endFrame": 991,
    "audioFile": "day3-film-audio/vo-03-probe.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 9.953,
    "narration": "Missing a detail on a resume never means an automatic rejection. Parakh marks it unknown, builds a call plan, and verifies real potential live."
  },
  {
    "id": "scene4a-lead",
    "sceneKey": "4A",
    "sceneNumber": 4,
    "title": "Lead-In: Listen to Asha in Hinglish",
    "startFrame": 991,
    "durationFrames": 112,
    "endFrame": 1103,
    "audioFile": "day3-film-audio/vo-04a-lead.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 3.291,
    "narration": "Listen to Asha begin a real screen in Hinglish."
  },
  {
    "id": "scene4b-asha",
    "sceneKey": "4B",
    "sceneNumber": 4,
    "title": "Live Voice Screen: Real Unedited Asha Hinglish Audio",
    "startFrame": 1103,
    "durationFrames": 245,
    "endFrame": 1348,
    "audioFile": "day3-film-audio/scene4b-asha-opener.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 7.549,
    "narration": "Hello Aarav, main Asha bol rahi hoon hiring team se. Aapne Inside Sales role ke liye apply kiya tha. Abhi do minute baat ho sakti hai?"
  },
  {
    "id": "scene5-dignity",
    "sceneKey": "5",
    "sceneNumber": 5,
    "title": "Candidate Dignity + Calibrated Prism Evidence",
    "startFrame": 1348,
    "durationFrames": 328,
    "endFrame": 1676,
    "audioFile": "day3-film-audio/vo-05-dignity.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 10.553,
    "narration": "Candidates get a calm conversation without trick tests. Recruiters get verbatim quotes, calibrated Prism scores, and one-click translation across every role."
  },
  {
    "id": "scene6-langs",
    "sceneKey": "6",
    "sceneNumber": 6,
    "title": "Ten Indian Languages",
    "startFrame": 1676,
    "durationFrames": 219,
    "endFrame": 1895,
    "audioFile": "day3-film-audio/vo-06-langs.mp3",
    "audioDelayFrames": 6,
    "audioDurationSec": 6.87,
    "narration": "All of it works across ten Indian languages. Because talent should be heard in the language you speak best."
  },
  {
    "id": "scene7-outro",
    "sceneKey": "7",
    "sceneNumber": 7,
    "title": "Closing: Six Sarvam AI Products, One Fair Chance",
    "startFrame": 1895,
    "durationFrames": 295,
    "endFrame": 2190,
    "audioFile": "day3-film-audio/vo-07-outro.mp3",
    "audioDelayFrames": 8,
    "audioDurationSec": 7.105,
    "narration": "Six Sarvam AI products. One fair chance. Parakh. Every applicant deserves to be heard."
  }
] as const;

export const FILM_SCENE_MAP: Readonly<Record<FilmSceneId, FilmScene>> = {
  "scene1a-open": FILM_SCENES[0],
  "scene1b-brand": FILM_SCENES[1],
  "scene2-hero": FILM_SCENES[2],
  "scene3-probe": FILM_SCENES[3],
  "scene4a-lead": FILM_SCENES[4],
  "scene4b-asha": FILM_SCENES[5],
  "scene5-dignity": FILM_SCENES[6],
  "scene6-langs": FILM_SCENES[7],
  "scene7-outro": FILM_SCENES[8],
};

/**
 * Phrase-level Hinglish transcript timings for Scene 4B (real Asha opener).
 * Includes both localStartFrame/localEndFrame (relative to scene4b-asha) and global startFrame/endFrame.
 */
export const ASHA_HINGLISH_LINES: readonly AshaHinglishLine[] = [
  {
    "id": "asha-1",
    "text": "Hello Aarav,",
    "englishGloss": "Hello Aarav,",
    "localStartFrame": 8,
    "localEndFrame": 29,
    "startFrame": 1111,
    "endFrame": 1132
  },
  {
    "id": "asha-2",
    "text": "main Asha bol rahi hoon hiring team se.",
    "englishGloss": "this is Asha calling from the hiring team.",
    "localStartFrame": 31,
    "localEndFrame": 95,
    "startFrame": 1134,
    "endFrame": 1198
  },
  {
    "id": "asha-3",
    "text": "Aapne Inside Sales role ke liye apply kiya tha.",
    "englishGloss": "You applied for the Inside Sales role.",
    "localStartFrame": 97,
    "localEndFrame": 177,
    "startFrame": 1200,
    "endFrame": 1280
  },
  {
    "id": "asha-4",
    "text": "Abhi do minute baat ho sakti hai?",
    "englishGloss": "Do you have two minutes to talk right now?",
    "localStartFrame": 181,
    "localEndFrame": 230,
    "startFrame": 1284,
    "endFrame": 1333
  }
] as const;

/**
 * Restrained sentence-level editorial subtitle timings aligned to RMS speech segments.
 */
export const FILM_EDITORIAL_SUBTITLES: readonly EditorialSubtitle[] = [
  {
    "sceneId": "scene1a-open",
    "text": "You know that feeling after sending fifty job applications, and hearing nothing back.",
    "startFrame": 14,
    "endFrame": 149
  },
  {
    "sceneId": "scene1a-open",
    "text": "Keyword filters decide in milliseconds.",
    "startFrame": 159,
    "endFrame": 247
  },
  {
    "sceneId": "scene1a-open",
    "text": "Parakh takes a second look.",
    "startFrame": 252,
    "endFrame": 308
  },
  {
    "sceneId": "scene2-hero",
    "text": "Hiring teams drown in hundreds of resumes and cannot call everyone.",
    "startFrame": 389,
    "endFrame": 514
  },
  {
    "sceneId": "scene2-hero",
    "text": "Parakh replaces silent paper screening with a calm three-minute voice conversation.",
    "startFrame": 520,
    "endFrame": 669
  },
  {
    "sceneId": "scene3-probe",
    "text": "Missing a detail on a resume never means an automatic rejection.",
    "startFrame": 688,
    "endFrame": 815
  },
  {
    "sceneId": "scene3-probe",
    "text": "Parakh marks it unknown, builds a call plan, and verifies real potential live.",
    "startFrame": 820,
    "endFrame": 980
  },
  {
    "sceneId": "scene4a-lead",
    "text": "Listen to Asha begin a real screen in Hinglish.",
    "startFrame": 999,
    "endFrame": 1094
  },
  {
    "sceneId": "scene4b-asha",
    "text": "Hello Aarav, main Asha bol rahi hoon hiring team se.",
    "startFrame": 1111,
    "endFrame": 1198
  },
  {
    "sceneId": "scene4b-asha",
    "text": "Aapne Inside Sales role ke liye apply kiya tha.",
    "startFrame": 1200,
    "endFrame": 1280
  },
  {
    "sceneId": "scene4b-asha",
    "text": "Abhi do minute baat ho sakti hai?",
    "startFrame": 1284,
    "endFrame": 1333
  },
  {
    "sceneId": "scene5-dignity",
    "text": "Candidates get a calm conversation without trick tests.",
    "startFrame": 1356,
    "endFrame": 1450
  },
  {
    "sceneId": "scene5-dignity",
    "text": "Recruiters get verbatim quotes, calibrated Prism scores, and one-click translation across every role.",
    "startFrame": 1456,
    "endFrame": 1663
  },
  {
    "sceneId": "scene6-langs",
    "text": "All of it works across ten Indian languages.",
    "startFrame": 1684,
    "endFrame": 1775
  },
  {
    "sceneId": "scene6-langs",
    "text": "Because talent should be heard in the language you speak best.",
    "startFrame": 1782,
    "endFrame": 1883
  },
  {
    "sceneId": "scene7-outro",
    "text": "Six Sarvam AI products. One fair chance.",
    "startFrame": 1904,
    "endFrame": 2024
  },
  {
    "sceneId": "scene7-outro",
    "text": "Parakh. Every applicant deserves to be heard.",
    "startFrame": 2028,
    "endFrame": 2111
  }
] as const;

/**
 * Subtle tactile micro-SFX cue frames synced to pen circle, brand reveals, and quiet UI taps.
 */
export const FILM_SFX_CUES: readonly FilmSfxCue[] = [
  {
    "id": "scene1a-pen-circle",
    "file": "day3-film-audio/sfx-pen-circle.mp3",
    "frame": 252,
    "volume": 0.65
  },
  {
    "id": "scene1b-brand-swell",
    "file": "day3-film-audio/sfx-warm-swell.mp3",
    "frame": 314,
    "volume": 0.55
  },
  {
    "id": "scene2-studio-click",
    "file": "day3-film-audio/sfx-soft-click.mp3",
    "frame": 386,
    "volume": 0.45
  },
  {
    "id": "scene3-unknown-click",
    "file": "day3-film-audio/sfx-soft-click.mp3",
    "frame": 820,
    "volume": 0.45
  },
  {
    "id": "scene4b-call-connect",
    "file": "day3-film-audio/sfx-soft-click.mp3",
    "frame": 1105,
    "volume": 0.42
  },
  {
    "id": "scene5-translate-click",
    "file": "day3-film-audio/sfx-soft-click.mp3",
    "frame": 1575,
    "volume": 0.45
  },
  {
    "id": "scene6-lang-popover-click",
    "file": "day3-film-audio/sfx-soft-click.mp3",
    "frame": 1682,
    "volume": 0.45
  },
  {
    "id": "scene7-outro-swell",
    "file": "day3-film-audio/sfx-warm-swell.mp3",
    "frame": 2028,
    "volume": 0.6
  }
] as const;

/**
 * Smooth 0..1 per-frame amplitude envelope for the glowing terracotta Asha orb
 * across the 227 frames of day3-film-audio/scene4b-asha-opener.mp3.
 * Index with `audioFrame = Math.max(0, scene4bLocalFrame - 6)`.
 */
export const ASHA_FILM_ENVELOPE: readonly number[] = [
  0.0, 0.0, 0.12, 0.448, 0.757, 0.699, 0.633, 0.77, 0.761, 0.761, 0.892, 0.992, 1.0, 0.88, 0.664, 0.553,
  0.525, 0.475, 0.451, 0.33, 0.199, 0.128, 0.086, 0.056, 0.034, 0.02, 0.07, 0.361, 0.651, 0.852, 0.869, 0.645,
  0.453, 0.639, 0.807, 0.761, 0.636, 0.567, 0.52, 0.478, 0.667, 0.644, 0.478, 0.443, 0.571, 0.6, 0.567, 0.492,
  0.428, 0.437, 0.505, 0.521, 0.497, 0.528, 0.529, 0.489, 0.521, 0.514, 0.418, 0.292, 0.247, 0.23, 0.625, 0.764,
  0.705, 0.736, 0.578, 0.644, 0.699, 0.721, 0.713, 0.491, 0.406, 0.539, 0.545, 0.566, 0.591, 0.644, 0.59, 0.393,
  0.262, 0.191, 0.245, 0.268, 0.213, 0.169, 0.1, 0.055, 0.03, 0.016, 0.009, 0.005, 0.108, 0.568, 0.83, 0.818,
  0.524, 0.292, 0.261, 0.4, 0.462, 0.479, 0.403, 0.259, 0.145, 0.278, 0.56, 0.797, 0.882, 0.593, 0.391, 0.277,
  0.44, 0.691, 0.766, 0.667, 0.517, 0.315, 0.22, 0.175, 0.149, 0.368, 0.529, 0.63, 0.645, 0.634, 0.575, 0.436,
  0.332, 0.24, 0.264, 0.508, 0.646, 0.691, 0.618, 0.513, 0.326, 0.26, 0.437, 0.513, 0.569, 0.654, 0.76, 0.546,
  0.389, 0.489, 0.367, 0.205, 0.179, 0.411, 0.672, 0.722, 0.7, 0.641, 0.462, 0.293, 0.205, 0.299, 0.457, 0.563,
  0.609, 0.553, 0.378, 0.244, 0.214, 0.314, 0.379, 0.289, 0.171, 0.099, 0.056, 0.031, 0.017, 0.009, 0.006, 0.003,
  0.179, 0.537, 0.595, 0.468, 0.371, 0.605, 0.776, 0.515, 0.341, 0.51, 0.723, 0.755, 0.783, 0.759, 0.792, 0.772,
  0.718, 0.77, 0.687, 0.549, 0.421, 0.606, 0.738, 0.774, 0.652, 0.447, 0.297, 0.261, 0.424, 0.534, 0.397, 0.266,
  0.222, 0.515, 0.461, 0.256, 0.145, 0.097, 0.339, 0.603, 0.753, 0.8, 0.732, 0.59, 0.397, 0.229, 0.131, 0.074,
  0.041, 0.023, 0.013,
];

/**
 * Pre-aligned 0..1 smooth amplitude envelope across all 245 frames of Scene 4B (0..244),
 * including the 6-frame lead-in and 12-frame tail settle.
 */
export const ASHA_SCENE4B_ENVELOPE: readonly number[] = [
  0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.12, 0.448, 0.757, 0.699, 0.633, 0.77, 0.761, 0.761,
  0.892, 0.992, 1.0, 0.88, 0.664, 0.553, 0.525, 0.475, 0.451, 0.33, 0.199, 0.128, 0.086, 0.056, 0.034, 0.02,
  0.07, 0.361, 0.651, 0.852, 0.869, 0.645, 0.453, 0.639, 0.807, 0.761, 0.636, 0.567, 0.52, 0.478, 0.667, 0.644,
  0.478, 0.443, 0.571, 0.6, 0.567, 0.492, 0.428, 0.437, 0.505, 0.521, 0.497, 0.528, 0.529, 0.489, 0.521, 0.514,
  0.418, 0.292, 0.247, 0.23, 0.625, 0.764, 0.705, 0.736, 0.578, 0.644, 0.699, 0.721, 0.713, 0.491, 0.406, 0.539,
  0.545, 0.566, 0.591, 0.644, 0.59, 0.393, 0.262, 0.191, 0.245, 0.268, 0.213, 0.169, 0.1, 0.055, 0.03, 0.016,
  0.009, 0.005, 0.108, 0.568, 0.83, 0.818, 0.524, 0.292, 0.261, 0.4, 0.462, 0.479, 0.403, 0.259, 0.145, 0.278,
  0.56, 0.797, 0.882, 0.593, 0.391, 0.277, 0.44, 0.691, 0.766, 0.667, 0.517, 0.315, 0.22, 0.175, 0.149, 0.368,
  0.529, 0.63, 0.645, 0.634, 0.575, 0.436, 0.332, 0.24, 0.264, 0.508, 0.646, 0.691, 0.618, 0.513, 0.326, 0.26,
  0.437, 0.513, 0.569, 0.654, 0.76, 0.546, 0.389, 0.489, 0.367, 0.205, 0.179, 0.411, 0.672, 0.722, 0.7, 0.641,
  0.462, 0.293, 0.205, 0.299, 0.457, 0.563, 0.609, 0.553, 0.378, 0.244, 0.214, 0.314, 0.379, 0.289, 0.171, 0.099,
  0.056, 0.031, 0.017, 0.009, 0.006, 0.003, 0.179, 0.537, 0.595, 0.468, 0.371, 0.605, 0.776, 0.515, 0.341, 0.51,
  0.723, 0.755, 0.783, 0.759, 0.792, 0.772, 0.718, 0.77, 0.687, 0.549, 0.421, 0.606, 0.738, 0.774, 0.652, 0.447,
  0.297, 0.261, 0.424, 0.534, 0.397, 0.266, 0.222, 0.515, 0.461, 0.256, 0.145, 0.097, 0.339, 0.603, 0.753, 0.8,
  0.732, 0.59, 0.397, 0.229, 0.131, 0.074, 0.041, 0.023, 0.013, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
  0.0, 0.0, 0.0, 0.0, 0.0,
];
