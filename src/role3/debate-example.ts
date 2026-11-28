import {
  DEBATE_CRITERIA,
  DEBATE_BOSS,
  type DebateSession,
} from "../../shared/debate.mjs";
export const EXAMPLE_MATCH_ID = "example-completed-debate";
const createdAt = "2026-11-28T04:00:00.000Z";
const lines = [
  [
    "user",
    "opening",
    "Schools should offer a student garden because it turns science into something we can observe. Students could compare plant growth in sunny and shaded areas, record changes, and discuss why they differ. A small shared garden would make this possible without using an entire field.",
  ],
  [
    "ai",
    "opening",
    "A garden also needs space, water and care during holidays. Why should a school choose it over improving an existing science lab?",
  ],
  [
    "user",
    "rebuttal",
    "That is a fair concern. I would start with a few raised beds and a volunteer club rather than a large garden. The garden complements the lab: students can observe changes over several weeks. If maintenance is too costly, the school should pause expansion.",
  ],
  [
    "ai",
    "rebuttal",
    "A small trial reduces the risk, but relying on volunteers can leave gaps. How would you decide whether the trial deserves to continue?",
  ],
  [
    "user",
    "closing",
    "The school should try one term, with a staff supervisor and a clear holiday care plan. It should track participation, running costs and student observations. Continue only if the learning benefits justify the upkeep. This gives students a practical opportunity while keeping the commitment manageable.",
  ],
  [
    "ai",
    "closing",
    "A limited trial with clear responsibilities is more workable than an immediate large garden. Schools should still compare its cost and learning value with other options before continuing.",
  ],
] as const;
const strengths = [
  "Your position stays clear throughout the debate.",
  "You respond to maintenance concerns with a smaller trial and a review point.",
];
const improvements = [
  "Explain who covers holiday care and how much time it takes.",
  "Add one concrete comparison with another use of the same budget.",
];
export const EXAMPLE_MATCH: DebateSession = {
  version: "example",
  id: EXAMPLE_MATCH_ID,
  mode: "practice",
  topic: {
    id: "example-school-garden",
    title: "Every school should offer a student garden.",
    context: "Consider learning benefits, space and upkeep.",
    category: "Education",
    forReason: "Hands-on learning",
    againstReason: "Maintenance and competing uses of space",
  },
  opponent: DEBATE_BOSS,
  position: "for",
  proficiency: "developing",
  providerMode: "openai",
  providerLabel: "Illustrative example",
  stage: "complete",
  status: "completed",
  round: 1,
  createdAt,
  updatedAt: createdAt,
  completedAt: createdAt,
  recovery: null,
  reward: null,
  turns: lines.map(([speaker, stage, text], i) => ({
    id: `example-turn-${i}`,
    speaker,
    stage,
    text,
    createdAt,
    provider: speaker === "user" ? "learner" : "openai",
  })),
  evaluation: {
    version: "example",
    provider: "openai",
    uncertain: false,
    outcome: "win",
    totals: { user: 19, ai: 15 },
    judgedAt: createdAt,
    explanation:
      "The learner keeps a clear position, acknowledges the opposing concern and adapts the proposal into a manageable trial. More specific evidence and a clearer staffing plan would strengthen the case.",
    strengths,
    improvements,
    limitations: [
      "Illustrative sample only. These scores and comments were written to demonstrate the report; they are not an AI assessment of your speaking.",
    ],
    criteria: DEBATE_CRITERIA.map((c, i) => ({
      key: c.key,
      label: c.label,
      user: {
        score: i === 1 ? 4 : 3,
        confidence: "medium",
        evidence: [],
        strength: strengths[i % 2],
        improvement: [
          "Keep each point tied to whether every school should offer a garden.",
          "Your position is clear; keep the same focus in future debates.",
          "Explain how the observations would improve students’ understanding.",
          "Give a specific lesson example or a realistic cost comparison.",
          "Answer the volunteer-care concern with a named role and schedule.",
          "Use a short transition to connect the trial plan with your conclusion.",
        ][i],
      },
      ai: {
        score: i < 3 ? 3 : 2,
        confidence: "medium",
        evidence: [],
        strength: "Raises practical trade-offs.",
        improvement: "Compare the learning value of the alternatives.",
      },
    })),
  },
};
