/**
 * BX05 — coverage reality as a committed, repeatable measurement.
 *
 * The 09-coverage-reality report was produced by uncommitted scripts; this
 * harness is that measurement as code: it boots the REAL learning-svc app
 * against the database in DATABASE_URL (production lesson configuration,
 * peer services stubbed to 503), seeds one learner per grade (PreK, K,
 * 1–12), runs all 14 tutors × 14 grades = 196 real prepares in `record`
 * mode and again under `enforce`, reads the persisted sessions, and emits
 * the matrix.
 *
 *   pnpm --filter @aivo/learning-svc coverage:matrix --out docs/release/coverage-matrix.json
 *   pnpm --filter @aivo/learning-svc coverage:matrix --check   # CI gate: compare to the committed baseline
 *
 * Cell codes (09 report vocabulary):
 *   S  objective-bound serve (servedRole target or bridge)
 *   P  unbound serve whose template's grade span intersects the learner's band group
 *   O  unbound serve outside the learner's band group (should be extinct post-B23)
 *   E  typed empty/refusal state (empty_curriculum, content_variant_unavailable, …)
 *   U  unexpected failure (non-2xx / unknown state)
 *
 * The --check gate re-measures ALL 196 cells and fails when ANY cell moves
 * down the ladder S > P > E > O > U (losing a bound lesson, losing in-band
 * practice, an honest refusal turning into an off-band serve or an error),
 * or when the total servedRole=target count drops below the committed
 * baseline — so marketing claims and the matrix cannot drift apart silently.
 * Improvements (anything moving up the ladder) pass; refresh the baseline by
 * re-running without --check when they land.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const DEFAULT_OUT = resolve(REPO_ROOT, "docs/release/coverage-matrix.json");

const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

type CellCode = "S" | "P" | "O" | "E" | "U";

interface CoverageMatrix {
  policy: "coverage-matrix/1";
  grades: string[];
  tutors: string[];
  /** record-mode matrix: tutor → grade → cell code. */
  record: Record<string, Record<string, CellCode>>;
  /** enforce-mode matrix (AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT=enforce). */
  enforce: Record<string, Record<string, CellCode>>;
  /** Cells served with servedRole target (the BX01 headline). */
  servedRoleTargetCount: number;
  /** Cells served with servedRole bridge. */
  servedRoleBridgeCount: number;
  totals: { record: Record<CellCode, number>; enforce: Record<CellCode, number> };
  /** Per-tutor registered templates and how many declare graphSkillIds. */
  templates: Record<string, { templates: number; withGraphSkillIds: number }>;
}

function parseArgs(argv: string[]): { out: string; check: boolean } {
  let out = DEFAULT_OUT;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = resolve(process.cwd(), argv[++i]!);
    if (argv[i] === "--check") check = true;
  }
  return { out, check };
}

async function main(): Promise<void> {
  const { out, check } = parseArgs(process.argv.slice(2));
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required (scratch DB with migrations + item banks)");
    process.exit(1);
  }
  // CC-08: this eval SEEDS learners (and their brain_states row) to measure
  // first-target projections — a fixture write the write-authority gate
  // classifies as test_fixture on the condition that it can never run
  // against a production database.
  if (process.env.AIVO_DEPLOY_ENV === "production" || process.env.NODE_ENV === "production") {
    console.error("coverage-matrix seeds fixture learners and refuses to run against a production environment");
    process.exit(1);
  }

  // Production lesson configuration (09 report "How it was measured").
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "false";
  delete process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT;
  // Measure content, not plans/entitlements.
  process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";

  // Peer services are stubbed to 503: the planner uses its internal graphs.
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: "stubbed_offline" }), { status: 503 })) as typeof fetch;

  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  const db = dbmod.createDb(process.env.DATABASE_URL);
  const { buildApp } = await import("../src/index.js");
  const app = await buildApp();
  await app.ready();

  const { ALL_TUTOR_KEYS } = await import("@aivo/billing-entitlements");
  const { getTemplatesForTutor } = await import("@aivo/lesson-shell");
  const { allowedGradeRange } = await import("@aivo/lesson-shell");
  const { parseGradeSpan, normalizeGradeBand } = await import("@aivo/scoring");

  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod as any;

  async function seedLearner(grade: string): Promise<{ learnerId: string; token: string }> {
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tenants).values({ name: `covmx-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Coverage Parent", email: `covmx-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
    const [child] = await db.insert(users).values({ tenantId: t.id, name: "Coverage Learner", email: `covmx-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: `Coverage ${grade}`, gradeLevel: grade } as any).returning();
    await db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: {},
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: grade, delivery_level: grade },
      approvalStatus: "approved",
      version: 1,
    } as any);
    // learner_profiles.baseline_completed_at defaults to now() — the "one
    // baseline unlocks all 14 tutors" reality the matrix measures (P-03).
    await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
    await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
    return { learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
  }

  const { eq } = await import("drizzle-orm");
  const { lessonSessions } = dbmod as any;

  async function prepareCell(
    fam: { learnerId: string; token: string },
    tutorSlug: string,
    grade: string,
  ): Promise<{ code: CellCode; role: string | null; refusal?: string }> {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${fam.token}` },
      payload: { learnerId: fam.learnerId, tutorSlug, mode: "lesson", startFresh: true },
    });
    if (res.statusCode !== 200) return { code: "U", role: null, refusal: `${res.statusCode}: ${res.body}` };
    const body = res.json() as Record<string, any>;
    if (body.status !== "ready") {
      const typed =
        body.status === "empty_curriculum" ||
        body.status === "content_variant_unavailable" ||
        body.status === "support_unavailable";
      return { code: typed ? "E" : "U", role: null, refusal: JSON.stringify(body) };
    }
    const role = body.lessonGoal?.role ?? null;
    if (role === "target" || role === "bridge") return { code: "S", role };
    // Unbound: P when the served template's grade span intersects the
    // learner's allowed band group, O otherwise (read from the persisted row,
    // like the 09 harness did).
    const [row] = await db
      .select({ sessionData: lessonSessions.sessionData })
      .from(lessonSessions)
      .where(eq(lessonSessions.id, body.sessionId))
      .limit(1);
    const templateId = (row?.sessionData as any)?.lessonShell?.templateId ?? null;
    const template = getTemplatesForTutor(tutorSlug as never).find((t: any) => t.id === templateId) ?? null;
    const span = template ? parseGradeSpan(template.gradeBand) : null;
    const normalized = normalizeGradeBand(grade === "PreK" ? "PRE_K" : grade);
    const allowed = allowedGradeRange({ targetGrade: normalized, deliveryLevel: normalized }, "on_grade");
    if (!span || !allowed) return { code: "P", role };
    return { code: span.lo <= allowed.hi && span.hi >= allowed.lo ? "P" : "O", role };
  }

  function emptyTotals(): Record<CellCode, number> {
    return { S: 0, P: 0, O: 0, E: 0, U: 0 };
  }

  const matrix: CoverageMatrix = {
    policy: "coverage-matrix/1",
    grades: [...GRADES],
    tutors: [...ALL_TUTOR_KEYS],
    record: {},
    enforce: {},
    servedRoleTargetCount: 0,
    servedRoleBridgeCount: 0,
    totals: { record: emptyTotals(), enforce: emptyTotals() },
    templates: {},
  };

  for (const tutor of ALL_TUTOR_KEYS) {
    const templates = getTemplatesForTutor(tutor);
    matrix.templates[tutor] = {
      templates: templates.length,
      withGraphSkillIds: templates.filter((t: any) => (t.graphSkillIds ?? []).length > 0).length,
    };
  }

  for (const pass of ["record", "enforce"] as const) {
    if (pass === "enforce") process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT = "enforce";
    else delete process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT;
    for (const grade of GRADES) {
      const fam = await seedLearner(grade);
      for (const tutor of ALL_TUTOR_KEYS) {
        const { code, role, refusal } = await prepareCell(fam, tutor, grade);
        (matrix[pass][tutor] ??= {})[grade] = code;
        matrix.totals[pass][code] += 1;
        if (pass === "record") {
          if (role === "target") matrix.servedRoleTargetCount += 1;
          else if (role === "bridge") matrix.servedRoleBridgeCount += 1;
        }
        process.stdout.write(`${pass} ${tutor}×${grade}: ${code}${role ? ` (${role})` : ""}${refusal ? ` ${refusal}` : ""}\n`);
      }
    }
  }

  globalThis.fetch = realFetch;
  await app.close();

  if (check) {
    let baseline: CoverageMatrix;
    try {
      baseline = JSON.parse(readFileSync(out, "utf8"));
    } catch {
      console.error(`--check: no committed baseline at ${out}; run without --check first`);
      process.exit(1);
    }
    // Severity ladder over ALL 196 cells: S (bound) > P (in-band practice) >
    // E (honest refusal) > O (off-band serve — dishonest) > U (failure). Any
    // downward move in any cell is a regression, not only S cells.
    const RANK: Record<CellCode, number> = { S: 4, P: 3, E: 2, O: 1, U: 0 };
    const regressions: string[] = [];
    // The UNION of baseline and current tutors/grades: iterating only the
    // current roster let a renamed or dropped tutor silently remove its 28
    // baseline cells from the gate (launch red-team review, confirmed P2).
    // A baseline cell with no current measurement is itself a regression.
    const tutorUnion = [...new Set([...matrix.tutors, ...Object.keys(baseline.record ?? {})])];
    const gradeUnion = [
      ...new Set([
        ...matrix.grades,
        ...Object.values(baseline.record ?? {}).flatMap((row) => Object.keys(row ?? {})),
      ]),
    ];
    for (const pass of ["record", "enforce"] as const) {
      for (const tutor of tutorUnion) {
        for (const grade of gradeUnion) {
          const was = baseline[pass]?.[tutor]?.[grade] as CellCode | undefined;
          const now = matrix[pass]?.[tutor]?.[grade];
          if (was && !now) {
            regressions.push(`${pass} ${tutor}×${grade}: ${was} → MISSING (cell left the measurement)`);
          } else if (was && now && RANK[now] < RANK[was]) {
            regressions.push(`${pass} ${tutor}×${grade}: ${was} → ${now}`);
          }
        }
      }
    }
    if (matrix.servedRoleTargetCount < (baseline.servedRoleTargetCount ?? 0)) {
      regressions.push(
        `servedRole=target count dropped: ${baseline.servedRoleTargetCount} → ${matrix.servedRoleTargetCount}`,
      );
    }
    if (regressions.length > 0) {
      console.error(`coverage-matrix REGRESSED:\n${regressions.map((r) => `  - ${r}`).join("\n")}`);
      process.exit(1);
    }
    console.log(
      `coverage-matrix check OK: servedRole=target ${matrix.servedRoleTargetCount} (baseline ${baseline.servedRoleTargetCount}), S cells ${matrix.totals.record.S}`,
    );
    process.exit(0);
  }

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(matrix, null, 2) + "\n");
  console.log(
    `wrote ${out}\nheadline: servedRole=target ${matrix.servedRoleTargetCount}, bridge ${matrix.servedRoleBridgeCount}; record totals ${JSON.stringify(matrix.totals.record)}`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
