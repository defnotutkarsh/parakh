import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  CandidateCriterionClaim,
  CandidateFacts,
  CandidateRecord,
  CompiledJD,
  PolicyFlag,
  TranscriptTurn,
} from "../src/lib/types";

type PolicyModule = typeof import("../src/lib/policy");
type SampleFixtureModule = typeof import("../src/lib/sample-fixture");
const {
  appendExtractionNote,
  applyPrismCriterionFallback,
  boundCallTranscript,
  buildDualCampaignRows,
  buildTurnKeyterms,
  chooseHonorific,
  computeDeterministicVerdict,
  computePolicyMatchPct,
  computePrismScorePct,
  decideRetry,
  DOC_AI_PARTIAL_OCR_NOTE,
  escapeFormulaSafeCsvCell,
  evaluateCandidatePolicy,
  extractPrismScoreProbabilities,
  findMissingCallScores,
  formatIstDate,
  isCallScoreMissing,
  wasPracticalRoundReached,
  isOffTopicForStage,
  mergeUpdatedFlags,
  normalizeIndianPhone,
  normalizeThreeValued,
  PRISM_CRITERION_FALLBACK_MIN_PROB,
  requiredExperienceMonths,
  reconcileCandidateCriteria,
  sanitizeValue,
  shouldStartStage2,
  shouldWrapUpRoute,
  spokenExperience,
  STAGE_WRAP_UP_MIN_PROB,
  validateCampaignCandidates,
  verdictToCandidateStatus,
} = (await import(new URL("../src/lib/policy.ts", import.meta.url).href)) as PolicyModule;

const { SAMPLE_CANDIDATES, SAMPLE_COMPILED_JD } = (await import(
  new URL("../src/lib/sample-fixture.ts", import.meta.url).href
)) as SampleFixtureModule;

const TEST_JD: CompiledJD = {
  roleTitle: "Inside Sales Associate",
  summary: "Outbound B2B calling role in Bengaluru.",
  criteria: [
    {
      id: "outbound_exp",
      label: "1+ yr outbound calling",
      required: true,
      probeHint: "Ask about daily call volume.",
    },
    {
      id: "bengaluru_onsite",
      label: "Bengaluru on-site",
      required: true,
      probeHint: "Confirm Bengaluru office commute.",
    },
    {
      id: "crm_tools",
      label: "CRM pipeline hygiene",
      required: false,
      probeHint: "Ask which CRM they used.",
    },
  ],
  stage2Enabled: true,
  stage2Type: "roleplay",
  stage2Brief: "Handle a pricing objection from a small business owner.",
  keyterms: ["outbound", "CRM"],
};

describe("normalizeIndianPhone", () => {
  it("normalizes common Indian mobile formats to +91XXXXXXXXXX", () => {
    assert.deepEqual(normalizeIndianPhone("9876543210"), {
      normalized: "+919876543210",
      error: "",
    });
    assert.deepEqual(normalizeIndianPhone("+91 98765-43210"), {
      normalized: "+919876543210",
      error: "",
    });
    assert.deepEqual(normalizeIndianPhone("0091 81234 56789"), {
      normalized: "+918123456789",
      error: "",
    });
    assert.deepEqual(normalizeIndianPhone("07011223344"), {
      normalized: "+917011223344",
      error: "",
    });
  });

  it("picks first valid mobile when multiple numbers appear", () => {
    assert.deepEqual(normalizeIndianPhone("080-22334455 / +91 63612 34567"), {
      normalized: "+916361234567",
      error: "",
    });
  });

  it("returns explicit error for missing or invalid numbers", () => {
    assert.equal(normalizeIndianPhone("").normalized, "");
    assert.equal(normalizeIndianPhone("").error, "no number on resume");
    assert.equal(normalizeIndianPhone("12345").normalized, "");
    assert.match(normalizeIndianPhone("12345").error, /got 5 digits/);
    assert.equal(normalizeIndianPhone("5123456789").normalized, "");
  });
});

describe("sanitizeValue", () => {
  it("strips control characters, template braces, collapses whitespace, and truncates", () => {
    assert.equal(sanitizeValue("  Hello\n\t{{inject}}  world  "), "Hello inject world");
    assert.equal(sanitizeValue(null), "");
    const truncated = sanitizeValue("abcdefghij", 6);
    assert.equal(truncated.length, 6);
    assert.ok(truncated.endsWith("…"));
  });
});

describe("chooseHonorific", () => {
  it("maps male/female/unknown and lets explicit override win", () => {
    assert.equal(chooseHonorific("male"), "sir");
    assert.equal(chooseHonorific("female"), "ma'am");
    assert.equal(chooseHonorific("unknown"), "ji");
    assert.equal(chooseHonorific(null), "ji");
    assert.equal(chooseHonorific("male", "female"), "ma'am");
    assert.equal(chooseHonorific("female", "unknown"), "ji");
  });
});

describe("spokenExperience", () => {
  it("formats months cleanly for TTS without decimals", () => {
    assert.equal(spokenExperience(0), "0");
    assert.equal(spokenExperience(1), "1 month");
    assert.equal(spokenExperience(7), "7 months");
    assert.equal(spokenExperience(12), "1 year");
    assert.equal(spokenExperience(18), "1 and a half years");
    assert.equal(spokenExperience(24), "2 years");
    assert.equal(spokenExperience(30), "2 and a half years");
    assert.equal(spokenExperience(-3), "");
    assert.equal(spokenExperience(null), "");
  });
});

describe("3-valued policy evaluation", () => {
  it("preserves unknown instead of collapsing to false and prioritizes unknown probes", () => {
    assert.equal(normalizeThreeValued(undefined), "unknown");
    assert.equal(normalizeThreeValued("yes"), "true");
    assert.equal(normalizeThreeValued("false"), "false");

    const facts: CandidateFacts = {
      name: "Aarav",
      phone: "+919876543210",
      email: null,
      location: "Pune",
      totalExperienceMonths: 18,
      relevantExperienceMonths: 18,
      currentOrLastRole: "Sales Exec",
      skills: ["Calling"],
      languages: ["Hindi", "English"],
      shiftAvailability: "unknown",
      noticePeriodDays: 15,
      highlights: [],
      probeTopic: "daily SMB outbound demos",
      criterionClaims: {
        outbound_exp: { status: "true", evidence: "18 months calling" },
        // bengaluru_onsite deliberately omitted -> MUST remain "unknown"
      },
    };

    const res = evaluateCandidatePolicy({
      compiledJd: TEST_JD,
      facts,
      phoneNormalized: "+919876543210",
    });

    const onsite = res.flags.find((f) => f.criterionId === "bengaluru_onsite");
    assert.equal(onsite?.status, "unknown");
    assert.equal(res.initialStatus, "Needs Probe");
    assert.equal(res.probeQuestions[0], "Confirm Bengaluru office commute.");
    assert.ok(res.probeQuestions.some((q) => q.includes("daily SMB outbound demos")));
  });

  it("never auto-rejects on paper flags alone", () => {
    const facts: CandidateFacts = {
      name: "Vikram",
      phone: "",
      email: null,
      location: "Delhi",
      totalExperienceMonths: 3,
      relevantExperienceMonths: 3,
      currentOrLastRole: "Intern",
      skills: [],
      languages: ["Hindi"],
      shiftAvailability: "false",
      noticePeriodDays: 0,
      highlights: [],
      criterionClaims: {
        outbound_exp: { status: "false", evidence: "Only 3 months" },
        bengaluru_onsite: { status: "false", evidence: "Lives in Delhi" },
      },
    };

    const res = evaluateCandidatePolicy({
      compiledJd: TEST_JD,
      facts,
      phoneNormalized: "",
    });
    assert.equal(res.initialStatus, "Needs Probe");
    assert.ok(res.paperNotes.includes("no_phone"));
  });
});

describe("computeDeterministicVerdict", () => {
  const fullFlagsPass: PolicyFlag[] = [
    { criterionId: "outbound_exp", label: "Outbound exp", status: "true", evidence: "2 yrs", required: true },
    { criterionId: "bengaluru_onsite", label: "Bengaluru on-site", status: "true", evidence: "Confirmed", required: true },
    { criterionId: "crm_tools", label: "CRM", status: "true", evidence: "Zoho", required: false },
  ];

  const twoCandidateTurns: TranscriptTurn[] = [
    { role: "interviewer", text: "Hello!", stage: 1, turnNumber: 0 },
    { role: "candidate", text: "Haan ji, main Bengaluru mein hi rehta hoon.", stage: 1, turnNumber: 1 },
    { role: "interviewer", text: "Role-play ready?", stage: 2, turnNumber: 1 },
    { role: "candidate", text: "Ji bilkul, aapka billing time daily 1 hour bachega.", stage: 2, turnNumber: 2 },
  ];

  it("forces HOLD when fewer than 2 substantive candidate turns exist and blocks bare-hello bypass", () => {
    const bareHelloTranscript: TranscriptTurn[] = [
      { role: "interviewer", text: "Hello!", stage: 1, turnNumber: 0 },
      { role: "candidate", text: "Hello?", stage: 1, turnNumber: 1 },
      { role: "interviewer", text: "Yes, I am here. Are you available?", stage: 1, turnNumber: 1 },
      { role: "candidate", text: "Can you hear me?", stage: 1, turnNumber: 2 },
      { role: "candidate", text: "Hmm", stage: 1, turnNumber: 3 },
    ];
    const helloOut = computeDeterministicVerdict({
      flags: fullFlagsPass,
      scores: { roleFit: 95, communication: 95, appliedRound: 95 },
      transcript: bareHelloTranscript,
      stage2Enabled: true,
      stageReached: 2,
    });
    assert.equal(helloOut.verdict, "HOLD");
    assert.equal(helloOut.shortCallGuardTriggered, true);
    assert.equal(helloOut.candidateTurns, 0);
    assert.equal(helloOut.candidateStatus, "Hold");

    const oneRealTurn: TranscriptTurn[] = [
      { role: "interviewer", text: "Hello!", stage: 1, turnNumber: 0 },
      { role: "candidate", text: "I have two years outbound calling experience.", stage: 1, turnNumber: 1 },
    ];
    const oneOut = computeDeterministicVerdict({
      flags: fullFlagsPass,
      scores: { roleFit: 95, communication: 95, appliedRound: 95 },
      transcript: oneRealTurn,
      stage2Enabled: true,
      stageReached: 2,
    });
    assert.equal(oneOut.verdict, "HOLD");
    assert.equal(oneOut.shortCallGuardTriggered, true);
    assert.equal(oneOut.candidateTurns, 1);
  });

  it("returns SHORTLIST when all required criteria pass, Stage 2 reached, and Prism scores pass", () => {
    const out = computeDeterministicVerdict({
      flags: fullFlagsPass,
      scores: { roleFit: 80, communication: 75, appliedRound: 85 },
      transcript: twoCandidateTurns,
      stage2Enabled: true,
      stageReached: 2,
    });
    assert.equal(out.verdict, "SHORTLIST");
    assert.equal(out.shortCallGuardTriggered, false);
    assert.equal(out.policyMatch, 100);
    assert.equal(verdictToCandidateStatus(out.verdict), "Shortlisted");
  });

  it("returns REJECT when the candidate refuses a required criterion on the call", () => {
    const failedFlags: PolicyFlag[] = [
      { criterionId: "outbound_exp", label: "Outbound exp", status: "true", evidence: "2 yrs", required: true },
      { criterionId: "bengaluru_onsite", label: "Bengaluru on-site", status: "false", evidence: "Refused on-site", required: true, refusedOnCall: true },
    ];
    const out = computeDeterministicVerdict({
      flags: failedFlags,
      scores: { roleFit: 85, communication: 85, appliedRound: 85 },
      transcript: twoCandidateTurns,
      stage2Enabled: true,
      stageReached: 2,
    });
    assert.equal(out.verdict, "REJECT");
    assert.equal(out.candidateStatus, "Reject");
  });

  it("returns HOLD when an unverified required criterion remains unknown", () => {
    const unknownFlags: PolicyFlag[] = [
      { criterionId: "outbound_exp", label: "Outbound exp", status: "true", evidence: "2 yrs", required: true },
      { criterionId: "bengaluru_onsite", label: "Bengaluru on-site", status: "unknown", evidence: "Not asked", required: true },
    ];
    const out = computeDeterministicVerdict({
      flags: unknownFlags,
      scores: { roleFit: 85, communication: 85, appliedRound: 85 },
      transcript: twoCandidateTurns,
      stage2Enabled: true,
      stageReached: 2,
    });
    assert.equal(out.verdict, "HOLD");
    assert.ok(computePolicyMatchPct(unknownFlags) > 50);
  });
});

describe("fair-chance verdicts: gaps and missing scores never auto-reject", () => {
  const vikram = SAMPLE_CANDIDATES.find((c) => c.id === "sample-vikram-singh");
  assert.ok(vikram);
  const callTurns: TranscriptTurn[] = [
    { role: "candidate", text: "I have only four months of calling experience.", stage: 1, turnNumber: 1 },
    { role: "candidate", text: "I kept all 30 sponsors in a Google Sheet.", stage: 1, turnNumber: 2 },
    { role: "candidate", text: "I will set it up today and call you on Tuesday.", stage: 2, turnNumber: 3 },
  ];
  // Everything is verified on the call except the 1+ year experience gap.
  const gapFlags: PolicyFlag[] = vikram.flags.map((f) =>
    f.criterionId === "outbound_experience" ? f : { ...f, status: "true" },
  );
  const judge = (
    scores: { roleFit: number; communication: number; appliedRound: number },
    extra: Partial<Parameters<typeof computeDeterministicVerdict>[0]> = {},
  ) =>
    computeDeterministicVerdict({
      flags: vikram.flags,
      updatedFlags: gapFlags,
      scores,
      transcript: callTurns,
      stage2Enabled: true,
      stageReached: 2,
      ...extra,
    });

  it("holds an honest fresher with a strong call for a human decision", () => {
    const out = judge({ roleFit: 36, communication: 84, appliedRound: 82 });
    assert.equal(out.verdict, "HOLD");
    assert.match(out.policyReasons[0], /1\+ yr outbound calling/);
    assert.match(out.policyReasons.join(" "), /your decision/);
  });

  it("does not let a low role fit reject a fresher who proved the skill in Stage 2", () => {
    // Role fit is marked down for the same gap, so it must not count twice.
    assert.equal(judge({ roleFit: 25, communication: 84, appliedRound: 82 }).verdict, "HOLD");
    // Without a strong practical round the role fit floor still applies.
    assert.equal(judge({ roleFit: 25, communication: 84, appliedRound: 50 }).verdict, "REJECT");
    // No gap to explain it: the floor applies as before.
    const noGap = gapFlags.map((f): PolicyFlag => ({ ...f, status: "true" }));
    assert.equal(
      judge({ roleFit: 25, communication: 84, appliedRound: 82 }, { updatedFlags: noGap }).verdict,
      "REJECT",
    );
  });

  it("still rejects a gap with a weak call, and never shortlists one automatically", () => {
    const weak = judge({ roleFit: 36, communication: 40, appliedRound: 30 });
    assert.equal(weak.verdict, "REJECT");
    assert.match(weak.policyReasons.join(" "), /below threshold/);
    assert.equal(judge({ roleFit: 95, communication: 95, appliedRound: 95 }).verdict, "HOLD");
  });

  it("holds instead of rejecting when the model returns no usable score", () => {
    const passFlags = gapFlags.map((f): PolicyFlag => ({ ...f, status: "true" }));
    const missing = findMissingCallScores({});
    assert.deepEqual(missing, ["roleFit", "communication", "appliedRound"]);
    const out = judge(
      { roleFit: 0, communication: 0, appliedRound: 0 },
      { updatedFlags: passFlags, missingScores: missing },
    );
    assert.equal(out.verdict, "HOLD");
    assert.equal(out.candidateStatus, "Hold");
    assert.match(out.policyReasons[0], /could not be scored/i);

    // One missing score is enough to stop an automatic decision.
    assert.equal(
      judge(
        { roleFit: 90, communication: 0, appliedRound: 90 },
        { updatedFlags: passFlags, missingScores: ["communication"] },
      ).verdict,
      "HOLD",
    );
    // A real zero is a real reading and still rejects.
    assert.equal(
      judge({ roleFit: 0, communication: 0, appliedRound: 0 }, { updatedFlags: passFlags }).verdict,
      "REJECT",
    );
    // The practical score is unused when Stage 2 is off, so missing it changes nothing.
    assert.equal(
      judge(
        { roleFit: 90, communication: 90, appliedRound: 0 },
        { updatedFlags: passFlags, stage2Enabled: false, missingScores: ["appliedRound"] },
      ).verdict,
      "SHORTLIST",
    );
  });

  it("never rejects on low scores from a phone call that was cut off", () => {
    const passFlags = gapFlags.map((f): PolicyFlag => ({ ...f, status: "true" }));
    const weak = { roleFit: 8, communication: 53, appliedRound: 3 };
    const cutOff = judge(weak, { updatedFlags: passFlags, callCutOff: true });
    assert.equal(cutOff.verdict, "HOLD");
    assert.match(cutOff.policyReasons.join(" "), /cut off/);
    assert.equal(judge(weak, { updatedFlags: passFlags }).verdict, "REJECT");
    // Saying no to a must-have is an answer, even if the line drops later.
    const refused = passFlags.map((f, i): PolicyFlag =>
      i === 0 ? { ...f, required: true, status: "false", refusedOnCall: true } : f,
    );
    assert.equal(judge(weak, { updatedFlags: refused, callCutOff: true }).verdict, "REJECT");
  });

  it("does not count a practical round the applicant never answered in", () => {
    const passFlags = gapFlags.map((f): PolicyFlag => ({ ...f, status: "true" }));
    // The model gives a round nobody did nearly 0. Counted, that alone would reject.
    const scores = { roleFit: 62, communication: 60, appliedRound: 2 };
    const partOne = callTurns.filter((t) => t.stage === 1);
    const intro: TranscriptTurn = {
      role: "interviewer", text: "Let us do a role play. Ready?", stage: 2, turnNumber: 2,
    };
    const yes: TranscriptTurn = { role: "candidate", text: "Yes", stage: 2, turnNumber: 3 };
    for (const transcript of [[...partOne, intro], [...partOne, intro, yes]]) {
      assert.equal(wasPracticalRoundReached(transcript, 2), false);
      const out = judge(scores, { updatedFlags: passFlags, transcript });
      assert.equal(out.verdict, "HOLD");
      assert.match(out.policyReasons.join(" "), /not reached/);
      // Hanging up there must not skip the round on the way to a shortlist either.
      const strong = { roleFit: 95, communication: 95, appliedRound: 2 };
      assert.equal(judge(strong, { updatedFlags: passFlags, transcript }).verdict, "HOLD");
    }
    // Someone who did answer in it is still judged on it.
    assert.equal(wasPracticalRoundReached(callTurns, 2), true);
    assert.equal(judge(scores, { updatedFlags: passFlags }).verdict, "REJECT");
  });

  it("detects malformed score answers without flagging a genuine zero", () => {
    assert.deepEqual(
      findMissingCallScores({
        role_fit: { type: "score", score: 0 },
        communication: { type: "score", score: "3" },
        applied_round: { type: "noul", noul: 0.9 },
      }),
      ["communication", "appliedRound"],
    );
    assert.equal(isCallScoreMissing({ missingScores: ["roleFit"] }, "roleFit"), true);
    assert.equal(isCallScoreMissing({ missingScores: ["roleFit"] }, "communication"), false);
    assert.equal(isCallScoreMissing({ shortCallGuardTriggered: true }, "communication"), true);
    assert.equal(isCallScoreMissing({}, "roleFit"), false);
    assert.equal(isCallScoreMissing({ practicalRoundNotReached: true }, "appliedRound"), true);
    assert.equal(isCallScoreMissing({ practicalRoundNotReached: true }, "roleFit"), false);
  });

  it("marks a refusal only when the audit says so and the criterion is false", () => {
    const merged = mergeUpdatedFlags(vikram.flags, {
      outbound_experience: { status: "false", evidence: "Four months only", refused: false },
      bengaluru_onsite_shift: { status: "false", evidence: "Wants remote work", refused: true },
      bilingual_fluency: { status: "true", evidence: "Spoke clearly", refused: true },
      objection_crm: { status: "false", evidence: "Never used one", refused: "yes" },
    });
    const refused = merged.filter((f) => f.refusedOnCall).map((f) => f.criterionId);
    assert.deepEqual(refused, ["bengaluru_onsite_shift"]);

    // A later call where they agree clears the earlier refusal.
    const cleared = mergeUpdatedFlags(merged, {
      bengaluru_onsite_shift: { status: "true", evidence: "Now agrees" },
    });
    assert.equal(cleared.some((f) => f.refusedOnCall), false);
  });
});

describe("length of experience after a call", () => {
  const vikram = SAMPLE_CANDIDATES.find((c) => c.name === "Vikram Singh")!;
  const judge = (update: Record<string, unknown>, paper: Partial<PolicyFlag> = {}) =>
    mergeUpdatedFlags(
      vikram.flags.map((f) => (f.criterionId === "outbound_experience" ? { ...f, ...paper } : f)),
      { outbound_experience: update },
    ).find((f) => f.criterionId === "outbound_experience")!;

  it("reads how long a requirement asks for", () => {
    const lengths: [string, number | null][] = [
      ["1+ yr outbound calling or inside sales", 12],
      ["2+ years of B2B sales experience", 24],
      ["1-3 years in customer support", 12],
      ["2 to 4 yrs in collections", 24],
      ["At least 6 months of tele-calling", 6],
      ["1.5 years in retail", 18],
      ["Minimum two years handling escalations", 24],
      ["3-year track record in field sales", 36],
      ["Fluent Hinglish & English phone communication", null],
      ["Handles 45+ calls a day", null],
      ["0-2 years of experience", null],
      ["Can join within 1 month", null],
      ["Notice period of 2 months or less", null],
      ["Willing to sign a 2 year bond", null],
      ["3 year degree in commerce", null],
      ["18+ years of age", null],
      ["Freshers or up to 1 year of experience", null],
    ];
    for (const [label, months] of lengths) {
      assert.equal(requiredExperienceMonths(label), months, label);
    }
  });

  it("does not accept 4 or 10 busy months as a year, whatever the model says", () => {
    const four = judge({ status: "true", evidence: "30 calls a day", paperMonths: 4, newMonths: 0 });
    assert.equal(four.status, "false");
    // The model's own note argued for the wrong answer, so it is dropped
    assert.equal(four.evidence, "About 4 months of experience. The job asks for 1 year.");
    assert.equal(four.refusedOnCall, false);
    assert.equal(judge({ status: "true", newMonths: 10 }, { status: "unknown" }).status, "false");
  });

  it("adds the resume and the call together, even when the model forgets to", () => {
    const update = { status: "false", evidence: "Only 6 months", paperMonths: 8, newMonths: 6 };
    const total = judge(update);
    assert.equal(total.status, "true");
    assert.equal(total.evidence, "About 14 months of experience. The job asks for 1 year.");
    assert.equal(judge({ status: "true", paperMonths: "4", newMonths: "12" }).status, "true");
  });

  it("changes nothing when nobody said how long", () => {
    const vague = { status: "true", evidence: "Does lots of calls", paperMonths: null, newMonths: null };
    assert.equal(judge(vague, { status: "unknown" }).status, "unknown");
    assert.equal(judge(vague).status, "false");
    assert.equal(judge({ status: "true", newMonths: "a while" }, { status: "unknown" }).status, "unknown");
  });

  it("never takes away a length the resume already proved", () => {
    const kept = judge({ status: "true", evidence: "22 months", newMonths: 4 }, { status: "true" });
    assert.equal(kept.status, "true");
  });

  it("applies the same check to the resume, so Asha still asks about it", () => {
    const read = (claim: CandidateCriterionClaim, relevantExperienceMonths: number | null = null) =>
      evaluateCandidatePolicy({
        compiledJd: SAMPLE_COMPILED_JD,
        facts: {
          ...vikram.facts!,
          relevantExperienceMonths,
          criterionClaims: { ...vikram.facts!.criterionClaims, outbound_experience: claim },
        },
        phoneNormalized: "+919711445566",
      });
    const flag = (...args: Parameters<typeof read>) =>
      read(...args).flags.find((f) => f.criterionId === "outbound_experience")!;

    const busy = { status: "true", evidence: "50 cold calls a day", months: 4 } as const;
    assert.equal(flag(busy).status, "false");
    assert.ok(read(busy).probeQuestions.includes(SAMPLE_COMPILED_JD.criteria[0].probeHint));
    assert.equal(flag({ status: "true", evidence: "", months: 15 }).status, "true");
    assert.equal(flag({ status: "unknown", evidence: "", months: 15 }).status, "true");
    // No dates: neither passed nor failed
    assert.equal(flag({ status: "true", evidence: "60 calls a day", months: null }).status, "unknown");
    assert.equal(flag({ status: "true", evidence: "60 calls a day", months: 0 }).status, "unknown");
    // Without its own figure, the role-wide one can only rule a length out
    assert.equal(flag({ status: "true", evidence: "" }, 4).status, "false");
    assert.equal(flag({ status: "true", evidence: "" }, 22).status, "true");
    assert.equal(flag({ status: "unknown", evidence: "" }, 22).status, "unknown");
  });

  it("reads the sample applicants the same way as before", () => {
    for (const candidate of SAMPLE_CANDIDATES) {
      const { flags } = evaluateCandidatePolicy({
        compiledJd: SAMPLE_COMPILED_JD,
        facts: candidate.facts!,
        phoneNormalized: candidate.phone!,
      });
      assert.deepEqual(
        flags.map((f) => f.status),
        candidate.flags.map((f) => f.status),
        candidate.name,
      );
    }
  });

  it("does not let a Prism guess stand in for a length, but still uses it elsewhere", () => {
    const unknown = vikram.flags.map((f) => ({ ...f, status: "unknown" as const, required: true }));
    const sure = { choice: "met", probability: 0.99 } as const;
    const after = applyPrismCriterionFallback(unknown, {
      outbound_experience: sure,
      bengaluru_onsite_shift: sure,
    });
    const status = (id: string) => after.find((f) => f.criterionId === id)?.status;
    assert.equal(status("outbound_experience"), "unknown");
    assert.equal(status("bengaluru_onsite_shift"), "true");
  });
});

describe("boundCallTranscript", () => {
  const turn = (text: string, role = "candidate") => ({ role, text, stage: 1, turnNumber: 1 });

  it("keeps a genuine call as is", () => {
    const real = [turn("Hello", "interviewer"), turn("Hi"), turn("Next?", "interviewer")];
    assert.deepEqual(boundCallTranscript(real, 1), real);
  });

  it("allows only the opening plus two lines per counted turn, and caps line length", () => {
    const stuffed = Array.from({ length: 500 }, (_, i) => turn(`line ${i}`));
    assert.equal(boundCallTranscript(stuffed, 0).length, 1);
    const kept = boundCallTranscript(stuffed, 3);
    assert.equal(kept.length, 7);
    assert.equal(kept[6].text, "line 499");
    assert.equal(boundCallTranscript([turn("x".repeat(90_000))], 1)[0].text.length, 2000);
  });

  it("drops malformed entries instead of crashing", () => {
    assert.deepEqual(boundCallTranscript("nope", 2), []);
    assert.deepEqual(boundCallTranscript([null, 4, { role: "candidate" }, turn("ok", "system")], 5), []);
  });
});

describe("formatIstDate", () => {
  it("converts late-night UTC into next calendar day in Asia/Kolkata", () => {
    const utcLateNight = new Date("2026-12-25T20:00:00.000Z"); // 01:30 AM IST on Dec 26
    const formatted = formatIstDate(utcLateNight);
    assert.match(formatted, /26/);
    assert.match(formatted, /December/);
    assert.match(formatted, /2026/);
  });
});

describe("campaign retry, validation & dual CSV helpers", () => {
  it("retries non-final/unknown/short-call outcomes and stops on final outcomes", () => {
    assert.deepEqual(decideRetry({ shortCallGuardTriggered: true }), {
      retry: true,
      reason: "short_call_guard",
    });
    assert.deepEqual(decideRetry({ callOutcome: "busy_callback" }), {
      retry: true,
      reason: "busy_callback",
    });
    assert.deepEqual(decideRetry({ callOutcome: "do_not_call" }), {
      retry: false,
      reason: "",
    });
    assert.deepEqual(decideRetry({ callOutcome: "mystery_status" }), {
      retry: true,
      reason: "unknown_outcome:mystery_status",
    });
    assert.deepEqual(decideRetry({ status: "Shortlisted" }), {
      retry: false,
      reason: "",
    });
    assert.deepEqual(decideRetry({ status: "Hold" }), {
      retry: true,
      reason: "hold_review",
    });
  });

  it("flags duplicate phones, bad E.164 numbers, and missing phones", () => {
    const rows: CandidateRecord[] = [
      {
        id: "c1",
        name: "Aarav",
        phone: "+919876543210",
        fileName: "a.pdf",
        status: "Pending",
        flags: [{ criterionId: "k1", label: "K1", status: "unknown", evidence: "", required: true }],
        probeQuestions: [],
        resumeHash: "hash1",
      },
      {
        id: "c2",
        name: "Neha",
        phone: "+919876543210",
        fileName: "n.pdf",
        status: "Pending",
        flags: [],
        probeQuestions: [],
        resumeHash: "hash1",
      },
      {
        id: "c3",
        name: "Vikram",
        phone: "",
        fileName: "v.pdf",
        status: "Pending",
        flags: [],
        probeQuestions: [],
      },
    ];
    const summary = validateCampaignCandidates(rows);
    assert.equal(summary.valid, false);
    assert.equal(summary.dialableRows, 1);
    assert.deepEqual(summary.duplicatePhoneIds, ["c2"]);
    assert.deepEqual(summary.duplicateResumeIds, ["c2"]);
    assert.deepEqual(summary.missingPhoneIds, ["c3"]);
    assert.equal(summary.unknownRequiredCount, 1);
  });

  it("neutralizes spreadsheet formula prefixes while preserving E.164 phone numbers", () => {
    assert.equal(escapeFormulaSafeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(escapeFormulaSafeCsvCell("+1+1"), "'+1+1");
    assert.equal(escapeFormulaSafeCsvCell("-cmd"), "'-cmd");
    assert.equal(escapeFormulaSafeCsvCell("@evil"), "'@evil");
    // Valid E.164 phone strings MUST NOT receive a leading apostrophe
    assert.equal(escapeFormulaSafeCsvCell("+919876543210"), "+919876543210");
    assert.equal(escapeFormulaSafeCsvCell('Hello, "World"'), '"Hello, ""World"""');

    const pair = buildDualCampaignRows(
      {
        id: "c1",
        name: "Aarav Sharma",
        phone: "+919876543210",
        fileName: "aarav.pdf",
        status: "Needs Probe",
        flags: [{ criterionId: "bengaluru_onsite", label: "Onsite", status: "unknown", evidence: "" }],
        probeQuestions: [],
      },
      TEST_JD,
    );
    assert.equal(pair.campaignRow.phone_number, "+919876543210");
    assert.equal(pair.campaignRow.paper_flags, "bengaluru_onsite:unknown");
    assert.equal(pair.rosterRow.verdict, "UNSCREENED");
  });
});

describe("shouldStartStage2 & shouldWrapUpRoute", () => {
  it("blocks early Stage 2 jump when stageRoute prob is high but readyScore is below 0.45 (4b repro) or prob < 0.82", () => {
    assert.equal(shouldStartStage2("start_stage2", 0.9, 0.152), false);
    assert.equal(shouldStartStage2("start_stage2", 0.95, 0.44), false);
    assert.equal(shouldStartStage2("start_stage2", 0.72, 0.5), false);
    assert.equal(shouldStartStage2("start_stage2", 0.81, 0.5), false);
  });

  it("allows Stage 2 when start_stage2 meets 0.82 probability + 0.45 readiness floors or readyScore >= 0.65", () => {
    assert.equal(shouldStartStage2("start_stage2", 0.82, 0.45), true);
    assert.equal(shouldStartStage2("probe_more", 0.5, 0.65), true);
    assert.equal(shouldStartStage2("probe_more", 0.95, 0.64), false);
  });

  it("enforces 0.86 raw probability threshold for wrap_up routing", () => {
    assert.equal(STAGE_WRAP_UP_MIN_PROB, 0.86);
    assert.equal(shouldWrapUpRoute("wrap_up", 0.85), false);
    assert.equal(shouldWrapUpRoute("wrap_up", 0.86), true);
    assert.equal(shouldWrapUpRoute("wrap_up", 0.94), true);
    assert.equal(shouldWrapUpRoute("probe_more", 0.99), false);
    assert.equal(shouldWrapUpRoute("start_stage2", 0.99), false);
  });
});

describe("Prism score object-legend calibration helpers", () => {
  it("computes score percentage from both live object legends and array legends", () => {
    const objectLegend: Record<string, string> = {
      "2": "Moderate",
      "0": "Poor",
      "4": "Exceptional",
      "1": "Weak",
      "3": "Strong",
    };
    assert.equal(computePrismScorePct(3, objectLegend), 75);
    assert.equal(computePrismScorePct(4, objectLegend), 100);
    assert.equal(computePrismScorePct(0, objectLegend), 0);
    assert.equal(computePrismScorePct(2, ["low", "mid", "high"]), 100);
    assert.equal(computePrismScorePct(1, ["low", "mid", "high"]), 50);
  });

  it("orders 5-bin score probabilities numerically 0..N-1 for object legends (label-keyed and index-keyed)", () => {
    const unorderedLegend: Record<string, string> = {
      "3": "Strong anchor",
      "0": "Poor anchor",
      "4": "Exceptional anchor",
      "1": "Weak anchor",
      "2": "Moderate anchor",
    };

    const byLabel = extractPrismScoreProbabilities(
      {
        "Exceptional anchor": 0.15,
        "Poor anchor": 0.05,
        "Strong anchor": 0.45,
        "Weak anchor": 0.1,
        "Moderate anchor": 0.25,
      },
      unorderedLegend,
    );
    assert.deepEqual(byLabel, [0.05, 0.1, 0.25, 0.45, 0.15]);

    const byIndexKey = extractPrismScoreProbabilities(
      { "4": 0.12, "2": 0.28, "0": 0.04, "3": 0.46, "1": 0.1 },
      unorderedLegend,
    );
    assert.deepEqual(byIndexKey, [0.04, 0.1, 0.28, 0.46, 0.12]);

    const fromArrayLegend = extractPrismScoreProbabilities(
      { "0": 0.1, "1": 0.2, "2": 0.3, "3": 0.25, "4": 0.15 },
      ["Poor anchor", "Weak anchor", "Moderate anchor", "Strong anchor", "Exceptional anchor"],
    );
    assert.deepEqual(fromArrayLegend, [0.1, 0.2, 0.3, 0.25, 0.15]);
  });
});

describe("Checkpoint 3 Stranger Test guards (deleted criteria + Stage 2 off-topic)", () => {
  it("strips deleted criteria from flags and drops orphaned probeQuestions while keeping active & resume probes", () => {
    const editedJd: CompiledJD = {
      ...TEST_JD,
      criteria: [
        {
          id: "outbound_exp",
          label: "1+ yr outbound calling",
          required: true,
          probeHint: "Ask about daily call volume.",
        },
      ],
    };

    const staleFlags: PolicyFlag[] = [
      {
        criterionId: "outbound_exp",
        label: "Old outbound label",
        status: "true",
        evidence: "2 years outbound",
        required: false,
      },
      {
        criterionId: "rci_registration",
        label: "Active RCI registration license",
        status: "false",
        evidence: "Not listed on resume",
        required: true,
      },
    ];

    const reconciled = reconcileCandidateCriteria({
      compiledJd: editedJd,
      flags: staleFlags,
      probeQuestions: [
        "Confirm active RCI registration number and renewal status.",
        "Ask about daily call volume.",
        'Walk through how you handled "Zoho CRM pipeline" step by step.',
      ],
      facts: {
        name: "Aarav Sharma",
        phone: "+919876543210",
        email: null,
        location: "Bengaluru",
        totalExperienceMonths: 24,
        relevantExperienceMonths: 24,
        currentOrLastRole: "Sales Executive",
        skills: [],
        languages: [],
        shiftAvailability: "true",
        noticePeriodDays: null,
        highlights: [],
        criterionClaims: {},
        probeTopic: "Zoho CRM pipeline",
      },
    });

    // Deleted criterion flag is removed and active criterion metadata stays synced
    assert.equal(reconciled.flags.length, 1);
    assert.equal(reconciled.flags[0].criterionId, "outbound_exp");
    assert.equal(reconciled.flags[0].label, "1+ yr outbound calling");
    assert.equal(reconciled.flags[0].required, true);

    // Orphaned RCI probe is dropped; active probe + resume probeTopic stay
    assert.equal(
      reconciled.probeQuestions.some((q) => /rci|registration/i.test(q)),
      false,
    );
    assert.ok(reconciled.probeQuestions.includes("Ask about daily call volume."));
    assert.ok(
      reconciled.probeQuestions.includes(
        'Walk through how you handled "Zoho CRM pipeline" step by step.',
      ),
    );

    // Even when flags were already stripped client-side, orphaned probes are still dropped
    const alreadyFiltered = reconcileCandidateCriteria({
      compiledJd: editedJd,
      flags: [reconciled.flags[0]],
      probeQuestions: ["Verify RCI registration membership.", "Ask about daily call volume."],
    });
    assert.deepEqual(alreadyFiltered.probeQuestions, ["Ask about daily call volume."]);
  });

  it("enforces higher Stage 2 off-topic threshold (0.82) vs Stage 1 (0.65)", () => {
    assert.equal(isOffTopicForStage(1, 0.64), false);
    assert.equal(isOffTopicForStage(1, 0.65), true);
    assert.equal(isOffTopicForStage(2, 0.65), false);
    assert.equal(isOffTopicForStage(2, 0.81), false);
    assert.equal(isOffTopicForStage(2, 0.82), true);
  });
});

describe("buildTurnKeyterms", () => {
  it("keeps only high-signal proper nouns, JD acronyms, and CTC/LPA with case-insensitive dedupe", () => {
    const terms = buildTurnKeyterms({
      compiledJd: {
        roleTitle: "Inside Sales Associate",
        keyterms: ["SaaS", "CRM", "  Zoho CRM  ", "crm"],
      },
      candidate: {
        name: "Aarav Sharma",
        facts: {
          skills: ["CRM", "Lead Generation", "  "],
          location: "Bengaluru",
          currentOrLastRole: "Sales Executive",
          probeTopic: "daily SMB outbound demos",
        },
      },
    });

    assert.ok(terms.includes("Aarav Sharma"));
    assert.ok(terms.includes("Bengaluru"));
    assert.ok(terms.includes("SaaS"));
    assert.ok(terms.includes("CRM"));
    assert.equal(terms.filter((t) => t.toLowerCase() === "crm").length, 1);
    assert.ok(terms.includes("Zoho CRM"));
    assert.ok(terms.includes("CTC"));
    assert.ok(terms.includes("LPA"));

    // Generic/noisy fields excluded to prevent STT over-biasing
    assert.equal(terms.includes("Inside Sales Associate"), false);
    assert.equal(terms.includes("Lead Generation"), false);
    assert.equal(terms.includes("Sales Executive"), false);
    assert.equal(terms.includes("daily SMB outbound demos"), false);
    assert.equal(terms.includes("shift"), false);
    assert.equal(terms.includes("on-site"), false);
    assert.equal(terms.includes("notice period"), false);
  });

  it("enforces slim <=12 keyterms cap and <=64 char clamp", () => {
    const longTerm = "A".repeat(90);
    const manyTerms = Array.from({ length: 20 }, (_, i) => `keyterm_${i + 1}`);
    const terms = buildTurnKeyterms({
      compiledJd: {
        roleTitle: longTerm,
        keyterms: manyTerms,
      },
      candidate: {
        name: "Priya",
        facts: {
          location: "Indiranagar, Koramangala, Bengaluru",
          skills: [longTerm],
        },
      },
    });

    assert.ok(terms.length <= 12);
    assert.ok(terms.every((t) => t.length > 0 && t.length <= 64));

    const clampedOnly = buildTurnKeyterms({
      compiledJd: { keyterms: [longTerm] },
      candidate: { name: "  " + "B".repeat(80) + "  " },
    });
    assert.equal(clampedOnly[0].length, 64);
    assert.equal(clampedOnly[1].length, 64);
  });

  it("splits comma- and semicolon-separated locations/keyterms into separate items (Saaras v4 HTTP 400 regression)", () => {
    for (const sample of SAMPLE_CANDIDATES) {
      const terms = buildTurnKeyterms({
        compiledJd: SAMPLE_COMPILED_JD,
        candidate: sample,
      });
      assert.ok(terms.length > 0 && terms.length <= 12);
      assert.equal(
        terms.some((t) => /[,;]/.test(t)),
        false,
        `${sample.name} keyterms must not contain commas or semicolons: ${terms.join(" | ")}`,
      );
    }

    const vikram = SAMPLE_CANDIDATES.find((c) => c.name === "Vikram Singh");
    const neha = SAMPLE_CANDIDATES.find((c) => c.name === "Neha Patel");
    assert.ok(vikram && neha);

    const vikramTerms = buildTurnKeyterms({
      compiledJd: SAMPLE_COMPILED_JD,
      candidate: vikram,
    });
    assert.ok(vikramTerms.includes("BTM Layout"));
    assert.ok(vikramTerms.includes("Bengaluru"));

    const nehaTerms = buildTurnKeyterms({
      compiledJd: SAMPLE_COMPILED_JD,
      candidate: neha,
    });
    assert.ok(nehaTerms.includes("Indiranagar"));
    assert.ok(nehaTerms.includes("Bengaluru"));

    const semicolonTerms = buildTurnKeyterms({
      compiledJd: { roleTitle: "Support Lead", keyterms: ["CRM, Dialer; Zoho"] },
      candidate: {
        name: "Vikram Singh",
        facts: {
          location: "BTM Layout, Bengaluru",
          skills: ["Cold Calling; Excel, HubSpot"],
        },
      },
    });
    assert.equal(
      semicolonTerms.some((t) => /[,;]/.test(t)),
      false,
    );
    for (const expected of ["Vikram Singh", "BTM Layout", "Bengaluru", "CRM", "Dialer", "Zoho"]) {
      assert.ok(semicolonTerms.includes(expected), `Missing split keyterm: ${expected}`);
    }
  });
});

describe("Scorecard Prism criterion fallback & Doc AI partial OCR note", () => {
  it("applies Prism fallback ONLY to unknown required criteria at >=0.80 probability without overwriting 105B outcomes", () => {
    assert.equal(PRISM_CRITERION_FALLBACK_MIN_PROB, 0.8);

    const postAuditFlags: PolicyFlag[] = [
      { criterionId: "onsite", label: "Bengaluru on-site", status: "unknown", evidence: "Not stated", required: true },
      { criterionId: "shift", label: "6-day shift", status: "unknown", evidence: "Not stated", required: true },
      { criterionId: "commute", label: "Own commute", status: "unknown", evidence: "Not stated", required: true },
      { criterionId: "exp", label: "1+ yr outbound", status: "true", evidence: "105B verified 2 yrs", required: true },
      { criterionId: "crm", label: "CRM tool", status: "unknown", evidence: "Optional", required: false },
    ];

    const updated = applyPrismCriterionFallback(postAuditFlags, {
      onsite: { choice: "met", probability: 0.84 },
      shift: { choice: "unmet", probability: 0.8 },
      commute: { choice: "met", probability: 0.79 },
      exp: { choice: "unmet", probability: 0.99 },
      crm: { choice: "met", probability: 0.95 },
    });

    assert.equal(updated[0].status, "true");
    assert.match(updated[0].evidence, /Prism fallback/);
    assert.equal(updated[1].status, "false");
    assert.match(updated[1].evidence, /Prism fallback/);
    // Below 0.80 threshold remains unknown
    assert.equal(updated[2].status, "unknown");
    // Already resolved by 105B is NEVER overwritten by Prism fallback
    assert.equal(updated[3].status, "true");
    assert.equal(updated[3].evidence, "105B verified 2 yrs");
    // Optional unknown flag is not modified
    assert.equal(updated[4].status, "unknown");
  });

  it("appends Doc AI partially_completed OCR note cleanly without duplicating", () => {
    const fresh = appendExtractionNote(null, DOC_AI_PARTIAL_OCR_NOTE);
    assert.equal(fresh, DOC_AI_PARTIAL_OCR_NOTE);

    const combined = appendExtractionNote("Scanned PDF rotated 90 deg.", DOC_AI_PARTIAL_OCR_NOTE);
    assert.ok(combined.startsWith("Scanned PDF rotated 90 deg. "));
    assert.ok(combined.includes(DOC_AI_PARTIAL_OCR_NOTE));

    const deduped = appendExtractionNote(combined, DOC_AI_PARTIAL_OCR_NOTE);
    assert.equal(deduped, combined);
  });
});
