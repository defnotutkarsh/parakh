// Auto-generated from measured ffprobe durations & 30fps RMS speech envelopes
// Speaker: simran_en_customer (en-IN, bulbul:v4-flash, pace 1.17) + Asha (ritu_hi_customer_warm, Hinglish)
// Total runtime: 1350 frames (45.00s @ 30fps)

export const DAY3_FPS = 30 as const;
export const DAY3_TOTAL_FRAMES = 1350 as const;

export type Day3BeatId =
  | "beat1-hook"
  | "beat2-recruiter"
  | "beat3-parakh"
  | "beat4-asha-live"
  | "beat5-skill"
  | "beat6-sarvam"
  | "beat7-outro";

export interface Day3Beat {
  readonly id: Day3BeatId;
  readonly beatNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly label: string;
  readonly startFrame: number;
  readonly durationFrames: number;
  readonly audioFile: string;
  readonly audioDelayFrames: number;
  readonly audioDurationSec: number;
}

export interface Day3WordCaption {
  readonly beatId: Day3BeatId;
  readonly text: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly style: "punch" | "hinglish";
  readonly highlight?: boolean;
}

export interface Day3SfxCue {
  readonly id: string;
  readonly file: string;
  readonly frame: number;
  readonly volume: number;
}

export const DAY3_AUDIO = {
  bgm: "day3-audio/bgm-skit.mp3",
  ashaOpener: "day3-audio/beat4-asha-opener.mp3",
  sfx: {
    error: "day3-audio/sfx-error.mp3",
    click: "day3-audio/sfx-click.mp3",
    thud: "day3-audio/sfx-thud.mp3",
    pop: "day3-audio/sfx-pop.mp3",
    whoosh: "day3-audio/sfx-whoosh.mp3",
  },
} as const;

export const BEATS: readonly Day3Beat[] = [
  {
    "id": "beat1-hook",
    "beatNumber": 1,
    "label": "Fresher + ATS.exe Popup Gag",
    "startFrame": 0,
    "durationFrames": 178,
    "audioFile": "day3-audio/vo-01-hook.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 5.799
  },
  {
    "id": "beat2-recruiter",
    "beatNumber": 2,
    "label": "Recruiter Coffee IV Gag",
    "startFrame": 178,
    "durationFrames": 179,
    "audioFile": "day3-audio/vo-02-recruiter.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 5.825
  },
  {
    "id": "beat3-parakh",
    "beatNumber": 3,
    "label": "Whiteboard Pointer Explainer",
    "startFrame": 357,
    "durationFrames": 201,
    "audioFile": "day3-audio/vo-03-parakh.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 6.557
  },
  {
    "id": "beat4-asha-live",
    "beatNumber": 4,
    "label": "Hero Payoff: Live Studio + Asha Hinglish Voice",
    "startFrame": 558,
    "durationFrames": 266,
    "audioFile": "day3-audio/beat4-asha-opener.mp3",
    "audioDelayFrames": 36,
    "audioDurationSec": 7.549
  },
  {
    "id": "beat5-skill",
    "beatNumber": 5,
    "label": "Skill Over Paper + Fair Chance Stamp",
    "startFrame": 824,
    "durationFrames": 162,
    "audioFile": "day3-audio/vo-05-skill.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 5.251
  },
  {
    "id": "beat6-sarvam",
    "beatNumber": 6,
    "label": "6 Sarvam AI APIs + 10 Indian Languages Proof Grid",
    "startFrame": 986,
    "durationFrames": 247,
    "audioFile": "day3-audio/vo-06-sarvam.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 8.124
  },
  {
    "id": "beat7-outro",
    "beatNumber": 7,
    "label": "Warm Paper Brand Outro",
    "startFrame": 1233,
    "durationFrames": 117,
    "audioFile": "day3-audio/vo-07-outro.mp3",
    "audioDelayFrames": 2,
    "audioDurationSec": 3.736
  }
] as const;

export const BEAT_MAP: Readonly<Record<Day3BeatId, Day3Beat>> = {
  "beat1-hook": BEATS[0],
  "beat2-recruiter": BEATS[1],
  "beat3-parakh": BEATS[2],
  "beat4-asha-live": BEATS[3],
  "beat5-skill": BEATS[4],
  "beat6-sarvam": BEATS[5],
  "beat7-outro": BEATS[6],
};

/**
 * Global-frame captions aligned to RMS-detected speech segments in each audio clip.
 * Beats 1, 2, 3, 5, 6, 7 use 1-2 word comic punch captions (style: "punch").
 * Beat 4 uses exact Hinglish spoken phrases for Asha (style: "hinglish").
 */
export const WORD_CAPTIONS: readonly Day3WordCaption[] = [
  {
    "beatId": "beat1-hook",
    "text": "Vikram",
    "startFrame": 4,
    "endFrame": 16,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat1-hook",
    "text": "applied to",
    "startFrame": 16,
    "endFrame": 34,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat1-hook",
    "text": "50 jobs.",
    "startFrame": 34,
    "endFrame": 53,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat1-hook",
    "text": "Zero",
    "startFrame": 58,
    "endFrame": 71,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat1-hook",
    "text": "replies.",
    "startFrame": 71,
    "endFrame": 87,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat1-hook",
    "text": "A keyword",
    "startFrame": 92,
    "endFrame": 109,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat1-hook",
    "text": "filter",
    "startFrame": 109,
    "endFrame": 120,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat1-hook",
    "text": "ghosted him",
    "startFrame": 120,
    "endFrame": 138,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat1-hook",
    "text": "in 2",
    "startFrame": 138,
    "endFrame": 149,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat1-hook",
    "text": "milliseconds.",
    "startFrame": 149,
    "endFrame": 172,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat2-recruiter",
    "text": "Meanwhile,",
    "startFrame": 181,
    "endFrame": 198,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "the hiring",
    "startFrame": 205,
    "endFrame": 222,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "team has",
    "startFrame": 222,
    "endFrame": 234,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "300 resumes",
    "startFrame": 234,
    "endFrame": 264,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat2-recruiter",
    "text": "and one",
    "startFrame": 270,
    "endFrame": 282,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "brain.",
    "startFrame": 282,
    "endFrame": 295,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat2-recruiter",
    "text": "They cannot",
    "startFrame": 305,
    "endFrame": 319,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "call",
    "startFrame": 319,
    "endFrame": 326,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "everyone",
    "startFrame": 326,
    "endFrame": 341,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat2-recruiter",
    "text": "either.",
    "startFrame": 341,
    "endFrame": 351,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "So I",
    "startFrame": 361,
    "endFrame": 370,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "built",
    "startFrame": 370,
    "endFrame": 378,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "Parakh.",
    "startFrame": 378,
    "endFrame": 391,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat3-parakh",
    "text": "Missing",
    "startFrame": 395,
    "endFrame": 405,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "resume",
    "startFrame": 405,
    "endFrame": 419,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "detail?",
    "startFrame": 419,
    "endFrame": 430,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "Never",
    "startFrame": 435,
    "endFrame": 447,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat3-parakh",
    "text": "auto-reject.",
    "startFrame": 447,
    "endFrame": 469,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat3-parakh",
    "text": "Mark it",
    "startFrame": 473,
    "endFrame": 484,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "UNKNOWN,",
    "startFrame": 484,
    "endFrame": 502,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat3-parakh",
    "text": "and call",
    "startFrame": 502,
    "endFrame": 513,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "them in",
    "startFrame": 513,
    "endFrame": 524,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "their own",
    "startFrame": 524,
    "endFrame": 536,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat3-parakh",
    "text": "language.",
    "startFrame": 536,
    "endFrame": 551,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat4-asha-live",
    "text": "Hello Aarav,",
    "startFrame": 596,
    "endFrame": 617,
    "style": "hinglish",
    "highlight": false
  },
  {
    "beatId": "beat4-asha-live",
    "text": "main Asha bol rahi hoon hiring team se.",
    "startFrame": 619,
    "endFrame": 683,
    "style": "hinglish",
    "highlight": true
  },
  {
    "beatId": "beat4-asha-live",
    "text": "Aapne Inside Sales role ke liye apply kiya tha.",
    "startFrame": 685,
    "endFrame": 765,
    "style": "hinglish",
    "highlight": false
  },
  {
    "beatId": "beat4-asha-live",
    "text": "Abhi do minute baat ho sakti hai?",
    "startFrame": 769,
    "endFrame": 818,
    "style": "hinglish",
    "highlight": true
  },
  {
    "beatId": "beat5-skill",
    "text": "First she",
    "startFrame": 829,
    "endFrame": 841,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat5-skill",
    "text": "probes",
    "startFrame": 841,
    "endFrame": 851,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat5-skill",
    "text": "the gap.",
    "startFrame": 851,
    "endFrame": 863,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat5-skill",
    "text": "Then",
    "startFrame": 870,
    "endFrame": 880,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat5-skill",
    "text": "a live",
    "startFrame": 883,
    "endFrame": 895,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat5-skill",
    "text": "role-play.",
    "startFrame": 895,
    "endFrame": 912,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat5-skill",
    "text": "Real skill",
    "startFrame": 916,
    "endFrame": 933,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat5-skill",
    "text": "beats",
    "startFrame": 933,
    "endFrame": 943,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat5-skill",
    "text": "resume",
    "startFrame": 943,
    "endFrame": 959,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat5-skill",
    "text": "formatting.",
    "startFrame": 959,
    "endFrame": 978,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat6-sarvam",
    "text": "6",
    "startFrame": 989,
    "endFrame": 1001,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "Sarvam",
    "startFrame": 1005,
    "endFrame": 1021,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "AI APIs.",
    "startFrame": 1021,
    "endFrame": 1053,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "10 Indian",
    "startFrame": 1057,
    "endFrame": 1076,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "languages.",
    "startFrame": 1076,
    "endFrame": 1094,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "1-click",
    "startFrame": 1097,
    "endFrame": 1113,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "translate",
    "startFrame": 1113,
    "endFrame": 1130,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "on Vercel",
    "startFrame": 1135,
    "endFrame": 1151,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat6-sarvam",
    "text": "Mumbai,",
    "startFrame": 1151,
    "endFrame": 1165,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "with 97%",
    "startFrame": 1168,
    "endFrame": 1207,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat6-sarvam",
    "text": "cache hits.",
    "startFrame": 1207,
    "endFrame": 1226,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat7-outro",
    "text": "Parakh.",
    "startFrame": 1236,
    "endFrame": 1250,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat7-outro",
    "text": "Every fresher",
    "startFrame": 1255,
    "endFrame": 1279,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat7-outro",
    "text": "deserves",
    "startFrame": 1279,
    "endFrame": 1293,
    "style": "punch",
    "highlight": false
  },
  {
    "beatId": "beat7-outro",
    "text": "a real",
    "startFrame": 1293,
    "endFrame": 1306,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat7-outro",
    "text": "call.",
    "startFrame": 1306,
    "endFrame": 1316,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat7-outro",
    "text": "Try it",
    "startFrame": 1321,
    "endFrame": 1333,
    "style": "punch",
    "highlight": true
  },
  {
    "beatId": "beat7-outro",
    "text": "live.",
    "startFrame": 1333,
    "endFrame": 1343,
    "style": "punch",
    "highlight": true
  }
] as const;

/**
 * Subset of WORD_CAPTIONS containing only Beat 4 Asha Hinglish phrases.
 */
export const ASHA_CAPTIONS: readonly Day3WordCaption[] = WORD_CAPTIONS.filter(
  (c) => c.beatId === "beat4-asha-live",
);

/**
 * Suggested SFX cue frames synced to VO punchlines and visual gag beats (6 tiles in Beat 6).
 */
export const DAY3_SFX_CUES: readonly Day3SfxCue[] = [
  {
    "id": "beat1-ats-popup",
    "file": "day3-audio/sfx-error.mp3",
    "frame": 90,
    "volume": 0.65
  },
  {
    "id": "beat1-ats-ok-click",
    "file": "day3-audio/sfx-click.mp3",
    "frame": 132,
    "volume": 0.72
  },
  {
    "id": "beat2-inbox-slam",
    "file": "day3-audio/sfx-thud.mp3",
    "frame": 236,
    "volume": 0.68
  },
  {
    "id": "beat3-box1-unknown",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 472,
    "volume": 0.6
  },
  {
    "id": "beat3-box2-language",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 510,
    "volume": 0.6
  },
  {
    "id": "beat3-box3-roleplay",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 538,
    "volume": 0.6
  },
  {
    "id": "beat4-cut-to-studio",
    "file": "day3-audio/sfx-whoosh.mp3",
    "frame": 590,
    "volume": 0.55
  },
  {
    "id": "beat5-trash-ats",
    "file": "day3-audio/sfx-whoosh.mp3",
    "frame": 826,
    "volume": 0.62
  },
  {
    "id": "beat5-fair-chance-stamp",
    "file": "day3-audio/sfx-thud.mp3",
    "frame": 916,
    "volume": 0.7
  },
  {
    "id": "beat6-tile1-docai",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 992,
    "volume": 0.58
  },
  {
    "id": "beat6-tile2-saaras",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 1016,
    "volume": 0.58
  },
  {
    "id": "beat6-tile3-prism",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 1040,
    "volume": 0.58
  },
  {
    "id": "beat6-tile4-105b",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 1066,
    "volume": 0.6
  },
  {
    "id": "beat6-tile5-bulbul",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 1097,
    "volume": 0.6
  },
  {
    "id": "beat6-tile6-mayura",
    "file": "day3-audio/sfx-pop.mp3",
    "frame": 1135,
    "volume": 0.6
  }
] as const;

/**
 * Real 30fps normalized (0..1) RMS amplitude samples across Beat 4 Asha opener audio
 * (227 frames covering day3-audio/beat4-asha-opener.mp3, starting at Beat 4 audioDelayFrames = 36).
 * Index with `audioFrame = Math.max(0, beat4LocalFrame - 36)`.
 */
export const ASHA_BARS: readonly number[] = [
  0.0, 0.0, 0.232, 0.739, 0.988, 0.545, 0.481, 0.815, 0.653, 0.662, 0.916, 0.97, 0.877, 0.639, 0.349, 0.363,
  0.427, 0.36, 0.366, 0.158, 0.033, 0.036, 0.03, 0.018, 0.007, 0.001, 0.115, 0.624, 0.874, 0.954, 0.775, 0.323,
  0.19, 0.753, 0.881, 0.613, 0.419, 0.421, 0.401, 0.373, 0.781, 0.534, 0.24, 0.348, 0.634, 0.552, 0.457, 0.349,
  0.304, 0.39, 0.51, 0.471, 0.407, 0.491, 0.461, 0.382, 0.487, 0.439, 0.262, 0.12, 0.167, 0.181, 0.964, 0.813,
  0.55, 0.672, 0.337, 0.629, 0.667, 0.651, 0.61, 0.192, 0.263, 0.611, 0.48, 0.514, 0.54, 0.616, 0.456, 0.132,
  0.09, 0.09, 0.271, 0.257, 0.126, 0.1, 0.013, 0.0, 0.0, 0.0, 0.0, 0.0, 0.203, 0.983, 1.0, 0.701,
  0.143, 0.006, 0.195, 0.496, 0.467, 0.436, 0.27, 0.072, 0.004, 0.383, 0.787, 0.944, 0.857, 0.21, 0.125, 0.12,
  0.556, 0.868, 0.746, 0.474, 0.292, 0.059, 0.089, 0.105, 0.103, 0.553, 0.63, 0.656, 0.577, 0.54, 0.438, 0.231,
  0.179, 0.111, 0.256, 0.702, 0.708, 0.648, 0.461, 0.334, 0.086, 0.154, 0.569, 0.526, 0.556, 0.658, 0.775, 0.248,
  0.169, 0.533, 0.189, 0.005, 0.129, 0.606, 0.862, 0.68, 0.587, 0.495, 0.211, 0.076, 0.083, 0.36, 0.566, 0.603,
  0.579, 0.422, 0.142, 0.069, 0.155, 0.379, 0.4, 0.155, 0.023, 0.009, 0.004, 0.001, 0.0, 0.0, 0.0, 0.0,
  0.343, 0.847, 0.581, 0.27, 0.22, 0.774, 0.858, 0.17, 0.112, 0.625, 0.855, 0.691, 0.711, 0.634, 0.724, 0.652,
  0.567, 0.726, 0.51, 0.33, 0.229, 0.725, 0.781, 0.711, 0.438, 0.171, 0.098, 0.19, 0.543, 0.582, 0.199, 0.091,
  0.146, 0.759, 0.345, 0.006, 0.006, 0.033, 0.553, 0.807, 0.813, 0.746, 0.565, 0.362, 0.139, 0.021, 0.01, 0.003,
  0.001, 0.0, 0.0,
];

/**
 * 48-bar normalized (0..1) waveform shape across the full duration of beat4-asha-opener.mp3.
 * Useful for rendering a 48-bar visualizer modulated by live amplitude `ASHA_BARS[audioFrame]`.
 */
export const ASHA_BARS_48: readonly number[] = [
  0.636, 0.786, 1.0, 0.451, 0.104, 0.423, 0.827, 0.789, 0.621, 0.577, 0.499, 0.527,
  0.36, 0.853, 0.716, 0.522, 0.564, 0.228, 0.058, 0.663, 0.591, 0.467, 0.805, 0.504,
  0.665, 0.428, 0.654, 0.463, 0.602, 0.589, 0.611, 0.59, 0.583, 0.548, 0.353, 0.314,
  0.003, 0.612, 0.662, 0.785, 0.784, 0.64, 0.617, 0.467, 0.469, 0.707, 0.556, 0.007,
];

/**
 * Pre-aligned normalized (0..1) amplitude samples for every frame of Beat 4 (0..265),
 * with 0.0 during the 36-frame Vikram intro flash and live Asha RMS from frame 36..262.
 */
export const ASHA_BEAT4_ENVELOPE: readonly number[] = [
  0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
  0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
  0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.232, 0.739, 0.988, 0.545, 0.481, 0.815, 0.653, 0.662, 0.916, 0.97,
  0.877, 0.639, 0.349, 0.363, 0.427, 0.36, 0.366, 0.158, 0.033, 0.036, 0.03, 0.018, 0.007, 0.001, 0.115, 0.624,
  0.874, 0.954, 0.775, 0.323, 0.19, 0.753, 0.881, 0.613, 0.419, 0.421, 0.401, 0.373, 0.781, 0.534, 0.24, 0.348,
  0.634, 0.552, 0.457, 0.349, 0.304, 0.39, 0.51, 0.471, 0.407, 0.491, 0.461, 0.382, 0.487, 0.439, 0.262, 0.12,
  0.167, 0.181, 0.964, 0.813, 0.55, 0.672, 0.337, 0.629, 0.667, 0.651, 0.61, 0.192, 0.263, 0.611, 0.48, 0.514,
  0.54, 0.616, 0.456, 0.132, 0.09, 0.09, 0.271, 0.257, 0.126, 0.1, 0.013, 0.0, 0.0, 0.0, 0.0, 0.0,
  0.203, 0.983, 1.0, 0.701, 0.143, 0.006, 0.195, 0.496, 0.467, 0.436, 0.27, 0.072, 0.004, 0.383, 0.787, 0.944,
  0.857, 0.21, 0.125, 0.12, 0.556, 0.868, 0.746, 0.474, 0.292, 0.059, 0.089, 0.105, 0.103, 0.553, 0.63, 0.656,
  0.577, 0.54, 0.438, 0.231, 0.179, 0.111, 0.256, 0.702, 0.708, 0.648, 0.461, 0.334, 0.086, 0.154, 0.569, 0.526,
  0.556, 0.658, 0.775, 0.248, 0.169, 0.533, 0.189, 0.005, 0.129, 0.606, 0.862, 0.68, 0.587, 0.495, 0.211, 0.076,
  0.083, 0.36, 0.566, 0.603, 0.579, 0.422, 0.142, 0.069, 0.155, 0.379, 0.4, 0.155, 0.023, 0.009, 0.004, 0.001,
  0.0, 0.0, 0.0, 0.0, 0.343, 0.847, 0.581, 0.27, 0.22, 0.774, 0.858, 0.17, 0.112, 0.625, 0.855, 0.691,
  0.711, 0.634, 0.724, 0.652, 0.567, 0.726, 0.51, 0.33, 0.229, 0.725, 0.781, 0.711, 0.438, 0.171, 0.098, 0.19,
  0.543, 0.582, 0.199, 0.091, 0.146, 0.759, 0.345, 0.006, 0.006, 0.033, 0.553, 0.807, 0.813, 0.746, 0.565, 0.362,
  0.139, 0.021, 0.01, 0.003, 0.001, 0.0, 0.0, 0.0, 0.0, 0.0,
];
