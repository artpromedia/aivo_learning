/**
 * BX02 item 6 — candidate item AUTHORING pipeline (never a serving path).
 *
 *   pnpm --filter @aivo/assessment-svc exec tsx scripts/generate-bank-candidates.ts \
 *     --subject geography --grades K-5 [--ai-url http://localhost:8000] [--count 8]
 *
 * Asks ai-svc's /api/ai/generate-baseline for candidate items per
 * (subject, grade) and writes them to
 * `packages/item-bank/data/candidates/<subject>-<grade>.json` with
 * `review.status: "pending_human_review"`. NOTHING pending ever reaches a
 * learner: candidates live outside the bank data files; promotion goes
 * through `scripts/promote-bank-candidates.ts` (an authenticated reviewer,
 * item by item) into a NEW bank version that the standard import guard and
 * freeze rules then govern. `AIVO_BASELINE_ITEM_MODE=reviewed_bank` stays
 * untouched.
 *
 * Self-hosted only (B08/BX03 policy): the script refuses to run unless the
 * operator asserts the ai-svc gateway is in self-hosted-only mode
 * (`AIVO_AI_SELF_HOSTED_ONLY=true`) — candidate authoring must never leak
 * curriculum prompts to a hosted vendor.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const CANDIDATES_DIR = resolve(REPO_ROOT, "packages/item-bank/data/candidates");

/** Bank snake_case subject → the generator's subject vocabulary (ai-svc REQUIRED_SUBJECTS). */
const GENERATOR_SUBJECT: Record<string, string | null> = {
  math: "math",
  reading: "ela",
  writing: "ela",
  science: "science",
  social_studies: null, // not in the generator's schema yet
  sel: "sel",
  speech: "speech",
  life_skills: "life_skills",
  executive_function: "executive_function",
  geography: null,
  coding: null,
  world_languages: null,
  stem_engineering: null,
  creative_arts: null,
  music: null,
  physical_education: null,
};

function parseArgs(argv: string[]): { subjects: string[]; grades: string[]; aiUrl: string; count: number } {
  const subjects: string[] = [];
  const grades: string[] = [];
  let aiUrl = process.env.AI_SVC_URL ?? "http://localhost:8000";
  let count = 8;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--subject") subjects.push(...argv[++i]!.split(","));
    if (argv[i] === "--grades") {
      const raw = argv[++i]!;
      const m = raw.match(/^(K|\d{1,2})-(K|\d{1,2})$/);
      if (m) {
        const toIdx = (g: string) => (g === "K" ? 0 : Number(g));
        for (let g = toIdx(m[1]!); g <= toIdx(m[2]!); g++) grades.push(g === 0 ? "K" : String(g));
      } else {
        grades.push(...raw.split(","));
      }
    }
    if (argv[i] === "--ai-url") aiUrl = argv[++i]!;
    if (argv[i] === "--count") count = Number(argv[++i]);
  }
  return { subjects, grades, aiUrl, count };
}

async function main(): Promise<void> {
  if (String(process.env.AIVO_AI_SELF_HOSTED_ONLY ?? "").toLowerCase() !== "true") {
    console.error(
      "refusing: set AIVO_AI_SELF_HOSTED_ONLY=true only when the ai-svc gateway is configured self-hosted-only (B08). " +
        "Candidate authoring never sends curriculum prompts to a hosted vendor.",
    );
    process.exit(1);
  }
  const { subjects, grades, aiUrl, count } = parseArgs(process.argv.slice(2));
  if (subjects.length === 0 || grades.length === 0) {
    console.error("usage: generate-bank-candidates --subject <bank subject[,..]> --grades K-5 [--ai-url …] [--count n]");
    process.exit(1);
  }

  mkdirSync(CANDIDATES_DIR, { recursive: true });
  const report: Array<{ subject: string; grade: string; outcome: string; items?: number; file?: string }> = [];

  for (const subject of subjects) {
    const generatorSubject = GENERATOR_SUBJECT[subject];
    if (generatorSubject === undefined) {
      report.push({ subject, grade: "*", outcome: "unknown_subject" });
      continue;
    }
    if (generatorSubject === null) {
      // Honest refusal, not a silent skip: the generator's question schema
      // does not know this subject yet (ai-svc REQUIRED_SUBJECTS) — extending
      // it is BX03 pipeline work, recorded in the change summary.
      report.push({ subject, grade: "*", outcome: "unsupported_by_generator" });
      continue;
    }
    for (const grade of grades) {
      const res = await fetch(`${aiUrl}/api/ai/generate-baseline`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parent_assessment: {
            gradeLevel: grade,
            focusSubjects: [generatorSubject],
            purpose: "bank_candidate_authoring",
          },
          functioning_level: "STANDARD",
        }),
      }).catch((err) => {
        report.push({ subject, grade, outcome: `ai_unreachable: ${String(err).slice(0, 120)}` });
        return null;
      });
      if (!res) continue;
      if (!res.ok) {
        report.push({ subject, grade, outcome: `ai_error_${res.status}` });
        continue;
      }
      const body = (await res.json()) as { questions?: Array<Record<string, unknown>>; model?: string };
      const items = (body.questions ?? [])
        .filter((q) => q.subject === generatorSubject)
        .slice(0, count)
        .map((q, i) => ({
          itemKey: `cand.${subject}.${grade}.${i + 1}`,
          subject,
          skillId: typeof q.skillId === "string" ? q.skillId : `${subject}.${grade}.unmapped`,
          gradeBand: grade,
          standardCode: typeof q.standardRef === "string" ? q.standardRef : null,
          prompt: q.questionText,
          choices: Array.isArray(q.options)
            ? (q.options as Array<{ value: string; label: string }>).map((o) => ({ id: o.value, label: o.label }))
            : [],
          answerKey: q.correctAnswer,
          hints: Array.isArray(q.hints) ? q.hints : [],
          modalities: ["visual"],
          lightReading: false,
          // No calibration: a candidate has NO irt block — the authored ladder
          // is assigned at review time, and the import guard refuses an item
          // without review approval anyway.
          calibrationMethod: "uncalibrated_candidate",
          review: {
            status: "pending_human_review",
            authoredBy: `ai-svc:${body.model ?? "self-hosted"}`,
            rationale: "BX02 candidate authoring run; requires SME review before any bank version includes it",
          },
        }));
      if (items.length === 0) {
        report.push({ subject, grade, outcome: "no_items_for_subject" });
        continue;
      }
      const file = resolve(CANDIDATES_DIR, `${subject}-${grade}.json`);
      writeFileSync(
        file,
        JSON.stringify(
          { pipeline: "bank-candidates/1", subject, grade, generatedAt: new Date().toISOString(), review: "pending", items },
          null,
          2,
        ) + "\n",
      );
      report.push({ subject, grade, outcome: "written", items: items.length, file });
    }
  }
  console.log(JSON.stringify({ report }, null, 2));
  const wrote = report.some((r) => r.outcome === "written");
  process.exit(wrote ? 0 : 2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
