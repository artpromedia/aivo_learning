import { WHOLE_LEARNER_EXAMPLE_DEFINITIONS } from "./whole-learner-exemplars.js";

export const WHOLE_LEARNER_PATTERN_COVERAGE = WHOLE_LEARNER_EXAMPLE_DEFINITIONS.map(d => ({
  id: `P-WHOLE${d.schema.split("@")[0]!.replace(/-/g, "")}`,
  name: d.schema,
  schema: d.schema,
  subjects: [d.subject],
  subDomains: d.subDomains,
  bands: d.bands,
  status: "domain-task" as const,
  web: ["apps/web/src/components/learner/lesson-shell/domain/wholeLearner/index.tsx"],
  native: ["apps/mobile/src/components/lessonShellWholeLearner.tsx"],
  answerRule: d.rule,
  tests: ["packages/lesson-shell/tests/whole-learner.test.ts", "packages/content-pack/src/__tests__/whole-learner.test.ts", "apps/web/src/components/learner/lesson-shell/domain/wholeLearner/WholeLearner.test.tsx", "apps/mobile/src/__tests__/components/lessonShellWholeLearner.test.tsx"],
  exemplars: [...new Set(d.bands.map(band => d.skills[band]!))],
  owningSession: "P8",
}));
