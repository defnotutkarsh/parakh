import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LanguageMode } from "../src/lib/types";

type PromptsModule = typeof import("../src/lib/prompts");
type SampleFixtureModule = typeof import("../src/lib/sample-fixture");

const {
  buildClosingLine,
  buildEmptyAudioRetryLine,
  buildJdCompilerMessages,
  buildOpeningLine,
  buildPrismScorecardQuestions,
  buildPrismStageGateQuestions,
  buildPrismStageGateState,
  buildResumeExtractionMessages,
  buildScorecardQuotesMessages,
  buildStage1SystemPrompt,
  buildStage1TurnDirective,
  buildStage2IsolatedSystemPrompt,
  buildStage2TurnDirective,
  sanitizeSpokenReply,
} = (await import(new URL("../src/lib/prompts.ts", import.meta.url).href)) as PromptsModule;

const {
  matchSampleCandidateByFileName,
  matchSampleCompiledJd,
  SAMPLE_CANDIDATES,
  SAMPLE_COMPILED_JD,
  SAMPLE_JD_TEXT,
} = (await import(
  new URL("../src/lib/sample-fixture.ts", import.meta.url).href
)) as SampleFixtureModule;

const ALL_LANGUAGES: LanguageMode[] = [
  "hinglish",
  "en-IN",
  "hi-IN",
  "ta-IN",
  "kn-IN",
  "te-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "ml-IN",
  "pa-IN",
  "od-IN",
];

describe("prompts natural-voice invariants", () => {
  it("builds closing lines with zero questions and builds structured JD compiler messages", () => {
    for (const lang of ALL_LANGUAGES) {
      const closing = buildClosingLine({ language: lang, honorific: "sir", fromStage2: true });
      assert.equal(closing.includes("?"), false, `${lang} closing line must not ask a question`);
      assert.equal(closing.includes("—"), false, `${lang} closing line must not contain em-dash`);
    }
    const jdMsgs = buildJdCompilerMessages(SAMPLE_JD_TEXT);
    assert.equal(jdMsgs.length, 2);
    assert.match(jdMsgs[0].content, /stage2Type/);
    assert.match(jdMsgs[0].content, /third person/i);
    assert.match(jdMsgs[0].content, /NEVER write "You are\.\.\."/);
    assert.match(jdMsgs[1].content, /Inside Sales Associate/);

    // Sample Stage 2 brief must be strictly third-person so 105B never swaps roles
    assert.match(SAMPLE_COMPILED_JD.stage2Brief, /^The candidate plays /);
    assert.equal(/\byou are\b/i.test(SAMPLE_COMPILED_JD.stage2Brief), false);
  });

  it("never uses example sentences ('e.g.') or em-dashes in spoken openers or voice prompts", () => {
    for (const lang of ALL_LANGUAGES) {
      const opener = buildOpeningLine({
        candidateName: "Aarav Sharma",
        spokenName: "आरव",
        roleTitle: "Inside Sales Associate",
        language: lang,
      });
      assert.equal(opener.includes("—"), false, `${lang} opener must not contain em-dash`);
      assert.equal(/\b(ai|bot|automated)\b/i.test(opener), false, `${lang} opener must not self-announce AI`);
      assert.ok(opener.endsWith("?"), `${lang} opener should end with question mark`);

      // A recorded call says so out loud, in every language, before asking to go on
      const recordedOpener = buildOpeningLine({
        candidateName: "Aarav Sharma",
        spokenName: "आरव",
        roleTitle: "Inside Sales Associate",
        language: lang,
        recorded: true,
      });
      assert.equal(/record/i.test(opener), false, `${lang} must not claim to record`);
      assert.match(recordedOpener, /record/i, `${lang} must say the call is recorded`);
      assert.ok(recordedOpener.endsWith("?"), `${lang} recorded opener should end with question mark`);

      const stage1 = buildStage1SystemPrompt({
        compiledJd: SAMPLE_COMPILED_JD,
        candidateName: "Aarav Sharma",
        honorific: "ji",
        spokenExperienceText: "2 years",
        flags: SAMPLE_CANDIDATES[0].flags,
        probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
        language: lang,
        turnCount: 1,
        maxTurns: 8,
      });
      assert.equal(/e\.g\./i.test(stage1), false, `${lang} Stage 1 prompt must not contain 'e.g.'`);
    }
  });

  it("enforces Devanagari+Latin Hinglish rules, Bengaluru Kannada map, and spoken Tamil map", () => {
    const hinglish = buildStage1SystemPrompt({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir",
      spokenExperienceText: "2 years",
      flags: [],
      probeQuestions: [],
      language: "hinglish",
      turnCount: 1,
      maxTurns: 8,
    });
    assert.match(hinglish, /Devanagari/);
    assert.match(hinglish, /बोल रही हूँ/);
    assert.match(hinglish, /सहायता/);
    assert.match(hinglish, /LONE HELLO RULE/);

    const kannada = buildStage1SystemPrompt({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir",
      spokenExperienceText: "2 years",
      flags: [],
      probeQuestions: [],
      language: "kn-IN",
      turnCount: 1,
      maxTurns: 8,
    });
    assert.match(kannada, /ಆಡುಭಾಷೆ/);
    assert.match(kannada, /ಮಾಡ್ತೀನಿ/);
    assert.match(kannada, /ಬೇಕಾ/);
    assert.match(kannada, /NO JD TRANSLATION/);

    const tamil = buildStage1SystemPrompt({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir",
      spokenExperienceText: "2 years",
      flags: [],
      probeQuestions: [],
      language: "ta-IN",
      turnCount: 1,
      maxTurns: 8,
    });
    assert.match(tamil, /பேச்சுத் தமிழ்/);
    assert.match(tamil, /-றேன்/);
    assert.match(tamil, /வேணுமா/);
    assert.match(tamil, /NO JD TRANSLATION/);
  });

  it("keeps Stage 2 prompt strictly isolated from Stage 1 resume flags and probes", () => {
    const stage2 = buildStage2IsolatedSystemPrompt({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir",
      stage2Type: "roleplay",
      language: "hinglish",
      stage2TurnsSoFar: 0,
      isTransitionTurn: false,
    });
    assert.match(stage2, /No Stage 1 instructions are attached/);
    assert.match(stage2, /turns 1 or 2/i);
    assert.equal(stage2.includes("PRIORITY PROBE QUEUE"), false);
    assert.equal(stage2.includes("CRITERIA STATUS"), false);
    assert.equal(/e\.g\./i.test(stage2), false);
  });

  it("injects IST date into resume extraction and matches 0-credit sample fixtures", () => {
    const msgs = buildResumeExtractionMessages({
      compiledJd: SAMPLE_COMPILED_JD,
      resumeText: "Worked from Mar 2024 - Present",
      istDate: "25 December 2026",
    });
    assert.match(msgs[0].content, /TODAY'S DATE IS 25 December 2026/);
    assert.match(msgs[0].content, /"true", "false", "unknown"/);

    assert.ok(matchSampleCompiledJd(SAMPLE_JD_TEXT));
    assert.equal(matchSampleCompiledJd("Random unrelated JD"), null);
    assert.equal(matchSampleCandidateByFileName("Aarav_Sharma_Inside_Sales_CV.pdf")?.name, "Aarav Sharma");
    assert.equal(matchSampleCandidateByFileName("unknown.pdf"), null);
  });

  it("builds valid Prism stage-gate and scorecard question schemas with noul criteria and 6-10 word score anchors", () => {
    const assertBehavioralAnchors = (criteria: string[], label: string) => {
      assert.equal(criteria.length, 5, `${label} must have 5 score anchors`);
      for (const anchor of criteria) {
        const words = anchor.trim().split(/\s+/).filter(Boolean);
        assert.ok(
          words.length >= 6 && words.length <= 10,
          `${label} anchor "${anchor}" must be 6-10 words (got ${words.length})`,
        );
        assert.equal(
          /e\.g\./i.test(anchor),
          false,
          `${label} anchor must not contain 'e.g.'`,
        );
      }
    };

    for (const [stage2Enabled, stage] of [
      [true, 1],
      [true, 2],
      [false, 1],
    ] as const) {
      const gate = buildPrismStageGateQuestions(stage2Enabled, stage);
      for (const noulKey of [
        "ready_for_stage2",
        "off_topic_guard",
        "resume_contradiction",
        "prompt_injection",
      ] as const) {
        const q = gate[noulKey];
        assert.equal(q.type, "noul");
        assert.ok(q.criteria && q.criteria.true.trim().length > 0, `${noulKey} missing criteria.true`);
        assert.ok(q.criteria && q.criteria.false.trim().length > 0, `${noulKey} missing criteria.false`);
        assert.equal(/e\.g\./i.test(q.criteria.true), false);
        assert.equal(/e\.g\./i.test(q.criteria.false), false);
      }
      assert.equal(gate.stage_route.type, "choice");
      assert.equal(gate.answer_clarity.type, "score");
      assertBehavioralAnchors(gate.answer_clarity.criteria, "answer_clarity");
    }

    const sc = buildPrismScorecardQuestions(true);
    assert.deepEqual(Object.keys(sc), ["role_fit", "communication", "applied_round"]);
    assert.equal(sc.role_fit.type, "score");
    assert.equal(sc.communication.type, "score");
    assert.equal(sc.applied_round.type, "score");
    assertBehavioralAnchors(sc.role_fit.criteria, "role_fit");
    assertBehavioralAnchors(sc.communication.criteria, "communication");
    assertBehavioralAnchors(sc.applied_round.criteria, "applied_round");

    const scWithUnknown = buildPrismScorecardQuestions(true, [
      { criterionId: "bengaluru_onsite", label: "Bengaluru on-site", status: "unknown", evidence: "", required: true },
      { criterionId: "outbound_exp", label: "Outbound exp", status: "true", evidence: "2 yrs", required: true },
      { criterionId: "crm_optional", label: "CRM tool", status: "unknown", evidence: "", required: false },
    ]);
    assert.deepEqual(Object.keys(scWithUnknown), [
      "role_fit",
      "communication",
      "applied_round",
      "crit_bengaluru_onsite",
    ]);
    assert.equal(scWithUnknown.crit_bengaluru_onsite.type, "choice");
    assert.deepEqual(Object.keys(scWithUnknown.crit_bengaluru_onsite.criteria), [
      "met",
      "unmet",
      "unverified",
    ]);
    assert.equal(/e\.g\./i.test(scWithUnknown.crit_bengaluru_onsite.instructions), false);
  });

  it("keeps Stage 1 system prompt byte-for-byte immutable across turns for 105B KV caching", () => {
    const base = {
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir" as const,
      spokenExperienceText: "2 years",
      flags: SAMPLE_CANDIDATES[0].flags,
      probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
      facts: SAMPLE_CANDIDATES[0].facts,
      language: "hinglish" as const,
    };
    const turn1 = buildStage1SystemPrompt({ ...base, turnCount: 1, maxTurns: 8 });
    const turn5 = buildStage1SystemPrompt({ ...base, turnCount: 5, maxTurns: 8 });
    assert.equal(turn1, turn5);

    assert.equal(buildStage1TurnDirective({}), null);
    assert.match(buildStage1TurnDirective({ promptInjectionDetected: true }) ?? "", /override|redirect/i);

    for (const lang of ALL_LANGUAGES) {
      const retry = buildEmptyAudioRetryLine(lang);
      assert.ok(retry.endsWith("?"));
      assert.equal(retry.includes("—"), false);
    }
  });

  it("enforces single-question Stage 1 trim and strips stock praise and meta-intros", () => {
    const stage1Prompt = buildStage1SystemPrompt({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir",
      spokenExperienceText: "2 years",
      flags: SAMPLE_CANDIDATES[0].flags,
      probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
      language: "en-IN",
    });
    assert.match(stage1Prompt, /NO META-INTROS OR STACKED QUESTIONS/);
    assert.match(stage1Prompt, /"Good"/);
    assert.match(stage1Prompt, /"Nice"/);
    assert.match(stage1Prompt, /"Great"/);

    // Exact live regression capture
    const leaked =
      "Good, sir. I will ask a few quick questions. First, how did you track follow-ups? And how did you handle a tough price objection?";
    const trimmed = sanitizeSpokenReply(leaked, { singleQuestion: true });
    assert.equal(trimmed, "How did you track follow-ups?");
    assert.equal((trimmed.match(/\?/g) ?? []).length, 1);

    // Stock praise + Hinglish double question
    const hinglishDouble =
      "Great, ji. क्या आप Bengaluru office में काम कर सकते हैं? और Saturday shift में कोई problem तो नहीं?";
    assert.equal(
      sanitizeSpokenReply(hinglishDouble, { singleQuestion: true }),
      "क्या आप Bengaluru office में काम कर सकते हैं?",
    );

    // Must not mangle non-praise phrases like "Good morning"
    assert.equal(
      sanitizeSpokenReply("Good morning, sir. Are you available now?", { singleQuestion: true }),
      "Good morning, sir. Are you available now?",
    );

    // Exact S1 T1 live regression: trailing Hindi praise reaction at the end of Sentence 1
    const hindiTrailingPraise =
      "Bengaluru relocate होने के लिए ready हैं, यह सुनकर अच्छा लगा। क्या आप Mon से Sat की shift में on-site काम कर सकते हैं?";
    assert.equal(
      sanitizeSpokenReply(hindiTrailingPraise, { singleQuestion: true }),
      "क्या आप Mon से Sat की shift में on-site काम कर सकते हैं?",
    );

    // Leading Hindi praise phrases with exclamation or comma
    assert.equal(
      sanitizeSpokenReply("बहुत अच्छा! आप Zoho CRM कैसे use करते थे?", { singleQuestion: true }),
      "आप Zoho CRM कैसे use करते थे?",
    );
    assert.equal(
      sanitizeSpokenReply("बढ़िया, ji. क्या आप Saturday shift में काम कर सकते हैं?", {
        singleQuestion: true,
      }),
      "क्या आप Saturday shift में काम कर सकते हैं?",
    );
    assert.equal(
      sanitizeSpokenReply("शाबाश, आप कब join कर सकते हैं?", { singleQuestion: true }),
      "आप कब join कर सकते हैं?",
    );

    // Must NOT strip a genuine question or lone sentence containing Hindi praise stems
    assert.equal(
      sanitizeSpokenReply("आपको पिछला role क्यों अच्छा लगा?", { singleQuestion: true }),
      "आपको पिछला role क्यों अच्छा लगा?",
    );
    assert.equal(
      sanitizeSpokenReply("यह सुनकर अच्छा लगा।", { singleQuestion: true }),
      "यह सुनकर अच्छा लगा।",
    );

    // Stage 1 Hinglish/Hindi prompts explicitly ban Hindi praise reactions & answer-mirroring
    for (const hiLang of ["hinglish", "hi-IN"] as const) {
      const prompt = buildStage1SystemPrompt({
        compiledJd: SAMPLE_COMPILED_JD,
        candidateName: "Aarav Sharma",
        honorific: "ji",
        spokenExperienceText: "2 years",
        flags: SAMPLE_CANDIDATES[0].flags,
        probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
        language: hiLang,
      });
      assert.match(prompt, /यह सुनकर अच्छा लगा/);
      assert.match(prompt, /बढ़िया/);
      assert.match(prompt, /शाबाश/);
      assert.match(prompt, /mirror/i);
    }

    // Stage 2 (singleQuestion: false) keeps multi-question character lines intact
    const stage2Line = "Wait, who is calling? Why is it 999 rupees?";
    assert.equal(sanitizeSpokenReply(stage2Line, { singleQuestion: false }), stage2Line);

    // Soft char cap trims cleanly on sentence/word boundaries without mid-word chop
    const longIndic =
      "आपने अपने पिछले role में हर दिन कितने outbound calls किए थे? और जब कोई customer price ज़्यादा बोलता है तो आप क्या जवाब देते हैं? इसके अलावा आप Zoho CRM में follow-up कैसे track करते थे और monthly target कितना था?";
    const capped = sanitizeSpokenReply(longIndic, { singleQuestion: false, maxChars: 130 });
    assert.ok(capped.length <= 130);
    assert.ok(capped.endsWith("?"));
  });

  it("keeps Stage 2 system prompt byte-for-byte immutable, Asha-free, and static-first for KV caching", () => {
    const base = {
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Aarav Sharma",
      honorific: "sir" as const,
      stage2Type: "roleplay" as const,
      language: "hinglish" as const,
    };
    const s2Transition = buildStage2IsolatedSystemPrompt({
      ...base,
      stage2TurnsSoFar: 0,
      isTransitionTurn: true,
    });
    const s2Turn2 = buildStage2IsolatedSystemPrompt({
      ...base,
      stage2TurnsSoFar: 2,
      isTransitionTurn: false,
    });
    assert.equal(s2Transition, s2Turn2);

    // Asha's name must NOT leak into Stage 2 Role-Play Character Mode
    assert.equal(/\basha\b/i.test(s2Turn2), false);
    assert.equal(s2Turn2.includes("आशा"), false);

    // Static rules must appear BEFORE dynamic roleTitle / stage2Brief context
    const rulesIdx = s2Turn2.indexOf("STAGE 2: LIVE ROLE-PLAY CHARACTER MODE");
    const contextIdx = s2Turn2.indexOf("SCENARIO CONTEXT");
    assert.ok(rulesIdx >= 0 && contextIdx > rulesIdx);

    // Explicit role lock prevents swapping candidate & counterpart roles on setup
    assert.match(s2Turn2, /NEVER SWAP ROLES/);
    assert.match(s2Turn2, /The candidate ALWAYS plays the hired role; YOU ALWAYS play the counterpart/);
    // Stage 2 isolation blocks hallucinated Stage 1 resume/registration/membership mentions
    assert.match(s2Turn2, /STRICT STAGE 2 ISOLATION/);
    assert.match(s2Turn2, /registrations, licenses, memberships/i);

    // Trailing turn directives carry per-turn transition / non-caving / closing logic
    const setupDirective =
      buildStage2TurnDirective({
        stage2Type: "roleplay",
        stage2TurnsSoFar: 0,
        isTransitionTurn: true,
      }) ?? "";
    assert.match(setupDirective, /SETUP ONLY/);
    assert.match(setupDirective, /NEVER swap roles/);
    assert.match(
      buildStage2TurnDirective({
        stage2Type: "roleplay",
        stage2TurnsSoFar: 1,
        isTransitionTurn: false,
      }) ?? "",
      /Do NOT cave/,
    );
  });

  it("passes resume flag evidence into Prism stage-gate state for resume_contradiction precision", () => {
    const stateText = buildPrismStageGateState({
      compiledJd: SAMPLE_COMPILED_JD,
      flags: SAMPLE_CANDIDATES[0].flags,
      probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
      stage: 1,
      turnCount: 2,
      transcript: [{ role: "candidate", text: "I live in Mumbai.", stage: 1, turnNumber: 2 }],
    });
    assert.match(stateText, /resume_evidence=/);
    assert.match(stateText, /Zoho CRM/);

    // Stage 2 Prism state sends stage2Brief (not Stage 1 resume flags) and marks domain answers on-topic
    const stage2StateText = buildPrismStageGateState({
      compiledJd: SAMPLE_COMPILED_JD,
      flags: SAMPLE_CANDIDATES[0].flags,
      probeQuestions: SAMPLE_CANDIDATES[0].probeQuestions,
      stage: 2,
      turnCount: 4,
      transcript: [
        { role: "candidate", text: "It saves 2 hours of billing daily.", stage: 2, turnNumber: 4 },
      ],
    });
    assert.match(stage2StateText, /Stage 2 brief \(roleplay\):/);
    assert.equal(stage2StateText.includes("Resume policy flags:"), false);

    const stage2GateQs = buildPrismStageGateQuestions(true, 2);
    assert.match(stage2GateQs.off_topic_guard.instructions, /Domain-specific.*ON-TOPIC/i);
  });

  it("asks the scorecard audit to separate a refusal from an experience gap", () => {
    const [system] = buildScorecardQuotesMessages({
      compiledJd: SAMPLE_COMPILED_JD,
      candidateName: "Vikram Singh",
      flags: SAMPLE_CANDIDATES[2].flags,
      transcript: [],
    });
    assert.match(system.content, /"refused": true \| false/);
    assert.match(system.content, /experience or a skill is NEVER a refusal/);
  });

  it("maps all 12 language modes to exact resume extraction scripts and uses script-safe spokenName in openers", () => {
    const expectedScripts: Record<LanguageMode, string> = {
      hinglish: "Devanagari",
      "hi-IN": "Devanagari",
      "mr-IN": "Devanagari",
      "en-IN": "Latin",
      "ta-IN": "Tamil",
      "kn-IN": "Kannada",
      "te-IN": "Telugu",
      "bn-IN": "Bengali",
      "gu-IN": "Gujarati",
      "ml-IN": "Malayalam",
      "pa-IN": "Gurmukhi",
      "od-IN": "Odia",
    };

    for (const lang of ALL_LANGUAGES) {
      const msgs = buildResumeExtractionMessages({
        compiledJd: SAMPLE_COMPILED_JD,
        resumeText: "Worked from Mar 2024 - Present",
        istDate: "27 December 2026",
        language: lang,
      });
      assert.match(
        msgs[0].content,
        new RegExp(`written in ${expectedScripts[lang]} script`),
        `${lang} must request ${expectedScripts[lang]} spokenName script`,
      );
    }

    // Devanagari spokenName is used for Devanagari languages (hinglish/hi-IN/mr-IN)
    // but must NOT bleed into non-Devanagari scripts (falls back cleanly to Latin first name)
    const mrOpener = buildOpeningLine({
      candidateName: "Aarav Sharma",
      spokenName: "आरव",
      roleTitle: "Inside Sales Associate",
      language: "mr-IN",
    });
    assert.ok(mrOpener.includes("आरव"));

    const teFallbackOpener = buildOpeningLine({
      candidateName: "Aarav Sharma",
      spokenName: "आरव",
      roleTitle: "Inside Sales Associate",
      language: "te-IN",
    });
    assert.equal(teFallbackOpener.includes("आरव"), false);
    assert.ok(teFallbackOpener.includes("Aarav"));

    // Matching native Telugu spokenName IS used in Telugu opener
    const teNativeOpener = buildOpeningLine({
      candidateName: "Aarav Sharma",
      spokenName: "ఆరవ్",
      roleTitle: "Inside Sales Associate",
      language: "te-IN",
    });
    assert.ok(teNativeOpener.includes("ఆరవ్"));
  });
});
