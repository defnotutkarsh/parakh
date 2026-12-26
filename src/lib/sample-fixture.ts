/**
 * 0-credit generic SaaS Inside Sales sample JD & pre-parsed fictional candidates.
 * Browser-safe (`import type` only from `./types`) so Frontend can import directly
 * for 1-click "Load Sample JD & PDF" without spending any Sarvam AI credits.
 */
import type { CandidateRecord, CompiledJD } from "./types";

export const SAMPLE_JD_TEXT = `Inside Sales Associate — CloudBreeze SaaS (Bengaluru)
We are hiring an Inside Sales Associate to run outbound product discovery calls and SMB demos for our cloud billing software across India.

Must-Have Requirements:
- 1+ year of outbound calling, inside sales, or B2B customer support experience
- Comfortable speaking natural Hinglish and English on daily prospect calls
- Proven experience handling price objections, follow-ups, and CRM pipeline hygiene
- Willing to work on-site in Bengaluru (Mon–Sat day shifts)

Good to Have:
- Experience selling SaaS, fintech, or subscription software to Indian SMB owners`;

export const SAMPLE_COMPILED_JD: CompiledJD = {
  roleTitle: "Inside Sales Associate",
  summary:
    "Outbound SMB discovery and demo specialist for a Bengaluru cloud billing SaaS team, handling daily calling, CRM follow-ups, and pricing objections.",
  criteria: [
    {
      id: "outbound_experience",
      label: "1+ yr outbound calling or inside sales",
      required: true,
      probeHint: "Ask about daily call volume, quota, and outbound sales process.",
    },
    {
      id: "bilingual_fluency",
      label: "Fluent Hinglish & English phone communication",
      required: true,
      probeHint: "Verify comfort switching between Hinglish and English with SMB callers.",
    },
    {
      id: "objection_crm",
      label: "Handles pricing objections & CRM follow-ups",
      required: true,
      probeHint: "Ask how they tracked follow-ups and handled a tough price objection.",
    },
    {
      id: "bengaluru_onsite_shift",
      label: "Bengaluru on-site availability (Mon–Sat)",
      required: true,
      probeHint: "Confirm Bengaluru on-site presence and Mon–Sat shift availability.",
    },
    {
      id: "saas_smb_background",
      label: "SaaS or subscription SMB sales exposure",
      required: false,
      probeHint: "Ask if they have pitched recurring software subscriptions before.",
    },
  ],
  stage2Enabled: true,
  stage2Type: "roleplay",
  stage2Brief:
    "You are pitching a 999 rupees per month cloud billing app to a busy café owner who currently tracks bills in a notebook and feels the price is too high. The candidate plays the Inside Sales Associate calling the café owner.",
  keyterms: [
    "Inside Sales",
    "SaaS",
    "SMB",
    "outbound calling",
    "CRM",
    "pipeline",
    "objection handling",
    "Bengaluru",
    "Mon-Sat",
    "Hinglish",
  ],
  rawJd: SAMPLE_JD_TEXT,
};

export const SAMPLE_CANDIDATES: CandidateRecord[] = [
  {
    id: "sample-aarav-sharma",
    name: "Aarav Sharma",
    phone: "+919876543210",
    fileName: "Aarav_Sharma_Inside_Sales_CV.pdf",
    status: "Needs Probe",
    isSample: true,
    cached: true,
    resumeHash: "sample-aarav-sharma-v1",
    flags: [
      {
        criterionId: "outbound_experience",
        label: "1+ yr outbound calling or inside sales",
        status: "true",
        evidence: "22 months as Outbound Sales Executive running 45+ SMB calls/day.",
        required: true,
      },
      {
        criterionId: "bilingual_fluency",
        label: "Fluent Hinglish & English phone communication",
        status: "true",
        evidence: "Lists Hindi and English; handled North & West India SMB territory.",
        required: true,
      },
      {
        criterionId: "objection_crm",
        label: "Handles pricing objections & CRM follow-ups",
        status: "true",
        evidence: "Managed Zoho CRM pipeline of 180 SMB leads with 19% demo-to-close.",
        required: true,
      },
      {
        criterionId: "bengaluru_onsite_shift",
        label: "Bengaluru on-site availability (Mon–Sat)",
        status: "unknown",
        evidence: "Resume lists Pune address; Bengaluru relocation and Mon–Sat shift not stated.",
        required: true,
      },
      {
        criterionId: "saas_smb_background",
        label: "SaaS or subscription SMB sales exposure",
        status: "true",
        evidence: "Sold subscription payroll and invoicing tools to retail merchants.",
        required: false,
      },
    ],
    probeQuestions: [
      "Confirm Bengaluru on-site presence and Mon–Sat shift availability.",
      'Walk through how you handled "180 SMB leads in Zoho CRM" step by step.',
    ],
    facts: {
      name: "Aarav Sharma",
      spokenName: "आरव",
      phone: "+919876543210",
      email: "aarav.sharma.demo@example.com",
      location: "Pune",
      gender: "male",
      genderBasis: "name",
      honorific: "sir",
      highestQualification: "B.Com",
      totalExperienceMonths: 22,
      relevantExperienceMonths: 22,
      currentOrLastRole: "Outbound Sales Executive",
      skills: ["Outbound Calling", "Zoho CRM", "SMB Demos", "Objection Handling", "Excel"],
      languages: ["Hindi", "English"],
      shiftAvailability: "unknown",
      noticePeriodDays: 15,
      highlights: [
        "Averaged 45+ outbound discovery calls per day for SMB invoicing software",
        "Converted 19% of booked product demos into paid annual plans",
        "Managed 180-account pipeline hygiene and renewal follow-ups in Zoho CRM",
      ],
      probeLine: "Managed Zoho CRM pipeline of 180 SMB leads with 19% demo-to-close ratio.",
      probeTopic: "180 SMB leads in Zoho CRM",
      extractionNotes: "Address is Pune; verify Bengaluru relocation and Saturday shift readiness.",
      criterionClaims: {
        outbound_experience: {
          status: "true",
          evidence: "22 months as Outbound Sales Executive running 45+ SMB calls/day.",
        },
        bilingual_fluency: {
          status: "true",
          evidence: "Lists Hindi and English across North & West India SMB territory.",
        },
        objection_crm: {
          status: "true",
          evidence: "Managed Zoho CRM pipeline of 180 SMB leads with 19% demo-to-close.",
        },
        bengaluru_onsite_shift: {
          status: "unknown",
          evidence: "Address is Pune; relocation and Mon–Sat shifts not stated.",
        },
        saas_smb_background: {
          status: "true",
          evidence: "Sold subscription payroll and invoicing tools to retail merchants.",
        },
      },
    },
    parseLatencyMs: { docAiMs: 0, llmMs: 0, totalMs: 0 },
  },
  {
    id: "sample-neha-patel",
    name: "Neha Patel",
    phone: "+919820112233",
    fileName: "Neha_Patel_B2B_Sales_Resume.pdf",
    status: "Pending",
    isSample: true,
    cached: true,
    resumeHash: "sample-neha-patel-v1",
    flags: [
      {
        criterionId: "outbound_experience",
        label: "1+ yr outbound calling or inside sales",
        status: "true",
        evidence: "30 months as Inside Sales Specialist in B2B cloud software.",
        required: true,
      },
      {
        criterionId: "bilingual_fluency",
        label: "Fluent Hinglish & English phone communication",
        status: "true",
        evidence: "Fluent in English, Hindi, and Gujarati for pan-India SMB sales.",
        required: true,
      },
      {
        criterionId: "objection_crm",
        label: "Handles pricing objections & CRM follow-ups",
        status: "true",
        evidence: "Owned HubSpot sequences and resolved pricing objections for 35 accounts/month.",
        required: true,
      },
      {
        criterionId: "bengaluru_onsite_shift",
        label: "Bengaluru on-site availability (Mon–Sat)",
        status: "true",
        evidence: "Based in Indiranagar, Bengaluru; notes availability for 6-day day shifts.",
        required: true,
      },
      {
        criterionId: "saas_smb_background",
        label: "SaaS or subscription SMB sales exposure",
        status: "true",
        evidence: "2.5 years selling subscription POS and inventory software.",
        required: false,
      },
    ],
    probeQuestions: [
      'Walk through how you handled "HubSpot objection sequences for 35 accounts" step by step.',
    ],
    facts: {
      name: "Neha Patel",
      spokenName: "नेहा",
      phone: "+919820112233",
      email: "neha.patel.demo@example.com",
      location: "Indiranagar, Bengaluru",
      gender: "female",
      genderBasis: "name",
      honorific: "ma'am",
      highestQualification: "BBA",
      totalExperienceMonths: 30,
      relevantExperienceMonths: 30,
      currentOrLastRole: "Inside Sales Specialist",
      skills: ["Inside Sales", "HubSpot CRM", "SaaS Demos", "Negotiation", "Pipeline Forecasting"],
      languages: ["English", "Hindi", "Gujarati"],
      shiftAvailability: "true",
      noticePeriodDays: 0,
      highlights: [
        "2.5 years selling subscription POS and billing software to retail SMBs",
        "Consistently hit 112% quarterly quota across 35 monthly closures",
        "Based in Bengaluru and immediately available for on-site Mon–Sat shifts",
      ],
      probeLine: "Owned HubSpot sequences and closed 35 subscription SMB accounts per month.",
      probeTopic: "HubSpot objection sequences for 35 accounts",
      extractionNotes: null,
      criterionClaims: {
        outbound_experience: {
          status: "true",
          evidence: "30 months as Inside Sales Specialist in B2B cloud software.",
        },
        bilingual_fluency: {
          status: "true",
          evidence: "Fluent in English, Hindi, and Gujarati.",
        },
        objection_crm: {
          status: "true",
          evidence: "Owned HubSpot sequences and resolved pricing objections.",
        },
        bengaluru_onsite_shift: {
          status: "true",
          evidence: "Based in Indiranagar, Bengaluru; available for 6-day shifts.",
        },
        saas_smb_background: {
          status: "true",
          evidence: "2.5 years selling subscription POS and inventory software.",
        },
      },
    },
    parseLatencyMs: { docAiMs: 0, llmMs: 0, totalMs: 0 },
  },
  {
    id: "sample-vikram-singh",
    name: "Vikram Singh",
    phone: "+919711445566",
    fileName: "Vikram_Singh_Fresher_CV.pdf",
    status: "Needs Probe",
    isSample: true,
    cached: true,
    resumeHash: "sample-vikram-singh-v1",
    flags: [
      {
        criterionId: "outbound_experience",
        label: "1+ yr outbound calling or inside sales",
        status: "false",
        evidence: "Resume shows 4-month campus marketing internship only; under 1 year.",
        required: true,
      },
      {
        criterionId: "bilingual_fluency",
        label: "Fluent Hinglish & English phone communication",
        status: "true",
        evidence: "Lists Hindi and English.",
        required: true,
      },
      {
        criterionId: "objection_crm",
        label: "Handles pricing objections & CRM follow-ups",
        status: "unknown",
        evidence: "No CRM tool or objection-handling work mentioned on resume.",
        required: true,
      },
      {
        criterionId: "bengaluru_onsite_shift",
        label: "Bengaluru on-site availability (Mon–Sat)",
        status: "true",
        evidence: "Currently residing in BTM Layout, Bengaluru.",
        required: true,
      },
      {
        criterionId: "saas_smb_background",
        label: "SaaS or subscription SMB sales exposure",
        status: "unknown",
        evidence: "Not mentioned on resume.",
        required: false,
      },
    ],
    probeQuestions: [
      "Ask how they tracked follow-ups and handled a tough price objection.",
      'Walk through how you handled "campus event sponsor outreach calls" step by step.',
      "Ask about daily call volume, quota, and outbound sales process.",
    ],
    facts: {
      name: "Vikram Singh",
      spokenName: "विक्रम",
      phone: "+919711445566",
      email: "vikram.singh.demo@example.com",
      location: "BTM Layout, Bengaluru",
      gender: "male",
      genderBasis: "name",
      honorific: "sir",
      highestQualification: "B.A. Economics",
      totalExperienceMonths: 4,
      relevantExperienceMonths: 4,
      currentOrLastRole: "Campus Outreach Intern",
      skills: ["Cold Calling", "Google Sheets", "Lead Research"],
      languages: ["Hindi", "English"],
      shiftAvailability: "unknown",
      noticePeriodDays: 0,
      highlights: [
        "4-month campus marketing internship contacting 30 local sponsors weekly",
        "Residing in BTM Layout, Bengaluru and available immediately",
      ],
      probeLine: "Contacted 30 local business sponsors weekly via cold calls during campus fest.",
      probeTopic: "campus event sponsor outreach calls",
      extractionNotes: "Only 4 months internship listed; verify if unlisted calling work exists.",
      criterionClaims: {
        outbound_experience: {
          status: "false",
          evidence: "Only 4-month campus marketing internship listed on resume.",
        },
        bilingual_fluency: {
          status: "true",
          evidence: "Lists Hindi and English.",
        },
        objection_crm: {
          status: "unknown",
          evidence: "No CRM or objection handling mentioned.",
        },
        bengaluru_onsite_shift: {
          status: "true",
          evidence: "Residing in BTM Layout, Bengaluru.",
        },
        saas_smb_background: {
          status: "unknown",
          evidence: "Not mentioned on resume.",
        },
      },
    },
    parseLatencyMs: { docAiMs: 0, llmMs: 0, totalMs: 0 },
  },
];

function normalizeTextForMatch(input: string): string {
  return input.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Returns the 0-credit pre-compiled sample JD when pasted text matches the bundled sample JD.
 */
export function matchSampleCompiledJd(jdText: string): CompiledJD | null {
  const norm = normalizeTextForMatch(jdText);
  const sampleNorm = normalizeTextForMatch(SAMPLE_JD_TEXT);
  if (!norm) return null;
  if (
    norm === sampleNorm ||
    (norm.includes("inside sales associate") && norm.includes("cloudbreeze"))
  ) {
    return structuredClone(SAMPLE_COMPILED_JD);
  }
  return null;
}

/**
 * Returns a 0-credit pre-parsed sample candidate if fileName matches one of the bundled sample CVs.
 */
export function matchSampleCandidateByFileName(fileName: string): CandidateRecord | null {
  const target = fileName.trim().toLowerCase();
  if (!target) return null;
  const hit = SAMPLE_CANDIDATES.find((c) => c.fileName.toLowerCase() === target);
  return hit ? structuredClone(hit) : null;
}
