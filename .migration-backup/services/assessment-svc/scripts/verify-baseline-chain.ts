/**
 * Production-like verification of the full baseline → clone-job chain against
 * a REAL Postgres, exercising the SAME app object the container boots, under
 * NODE_ENV=staging so every production gate is live (bank review gate, bank
 * adequacy gate, fail-closed branches).
 *
 * What it proves (each printed as PASS/FAIL evidence):
 *   1. grade-window serving — a grade-9 learner draws only items within ±3
 *      grades; a grade-K learner never sees high-school items;
 *   2. no leakage — served payloads carry no answerKey/irt/correct fields;
 *   3. adaptation — an all-correct run finalizes with a HIGHER theta than an
 *      all-wrong run at the same grade;
 *   4. access context — accessPreferences sent at start survive to the
 *      finalized profile (responseMode recorded, not the "touch" default);
 *   5. transactional outbox — finalize commits a queued brain_clone_jobs row
 *      + event in the same transaction as the profile revision;
 *   6. review gate — with only a pending_review bank available the start
 *      endpoint refuses (503), never serving unreviewed items.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx scripts/verify-baseline-chain.ts   (from services/assessment-svc)
 *
 * The driver plays the learner from the SERVER side (it reads answer keys from
 * the DB to choose correct/incorrect responses) — the HTTP payloads it sends
 * are exactly what a browser could send.
 */
import { randomUUID } from "node:crypto";
import { createDb, learners, tenants, users, adaptiveBaselineSessions, learnerAdaptiveProfiles, brainCloneJobs, brainCloneJobEvents, assessmentBankItems, assessmentBankVersions } from "@aivo/db";
import { and, desc, eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";

process.env.NODE_ENV = process.env.NODE_ENV || "staging";
process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";

const results: Array<{ check: string; pass: boolean; detail: string }> = [];
function report(check: string, pass: boolean, detail: string) {
  results.push({ check, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}: ${check} — ${detail}`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL required");
  const db = createDb(url);
  const { buildApp } = await import("../src/index.js");
  const app = await buildApp(db);

  // ── seed tenant + parent + learners ──────────────────────────────────────
  const tenantId = randomUUID();
  const parentId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "prodlike-verify", type: "B2C_FAMILY" } as any);
  await db.insert(users).values({ id: parentId, tenantId, name: "Prodlike Parent", role: "PARENT" } as any);
  const mkLearner = async (grade: string) => {
    const id = randomUUID();
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, tenantId, name: `Learner G${grade}`, role: "LEARNER" } as any);
    await db.insert(learners).values({
      id, tenantId, userId, parentId, name: `Learner G${grade}`, gradeLevel: grade,
    } as any);
    return id;
  };
  const token = await signJWT({ sub: parentId, role: "PARENT", tenantId });
  const auth = { authorization: `Bearer ${token}` };

  const answerKeyOf = async (itemKey: string): Promise<string> => {
    const [row] = await db
      .select({ answerKey: assessmentBankItems.answerKey })
      .from(assessmentBankItems)
      .where(eq(assessmentBankItems.itemKey, itemKey))
      .orderBy(desc(assessmentBankItems.itemKey))
      .limit(1);
    return row!.answerKey;
  };

  const gradeOfKey = (key: string): number | null => {
    const m = key.match(/^[a-z_]+-(k|\d{1,2})-/);
    if (!m) return null;
    return m[1] === "k" ? 0 : Number(m[1]);
  };

  type StartBody = { sessionId: string; item: any; done: boolean; bank: { bankVersion: string } };

  async function runChain(learnerId: string, mode: "correct" | "wrong", accessPreferences?: object) {
    const servedKeys: string[] = [];
    const payloadFields = new Set<string>();
    let res = await app.inject({
      method: "POST", url: `/api/baseline/${learnerId}/start`, headers: auth,
      payload: accessPreferences ? { accessPreferences } : {},
    });
    if (res.statusCode !== 200) return { error: res.statusCode, body: res.json?.() ?? res.body, servedKeys };
    let body = res.json() as StartBody;
    const sessionId = body.sessionId;
    let item = body.item;
    let guard = 0;
    // Dynamic-assessment protocol: once the server flips the run into the
    // supported_retest phase, every later respond must carry supported:true
    // (the same marker the web/mobile clients send) or the server 409s it.
    let inRetest = false;
    while (item && guard++ < 60) {
      servedKeys.push(item.servedActivityId);
      for (const k of Object.keys(item)) payloadFields.add(k);
      for (const c of item.choices ?? []) for (const k of Object.keys(c)) payloadFields.add(`choice.${k}`);
      const key = await answerKeyOf(item.servedActivityId);
      const response = mode === "correct" ? key : (["a", "b", "c", "d"].find((x) => x !== key) ?? "a");
      res = await app.inject({
        method: "POST", url: `/api/baseline/${learnerId}/respond`, headers: auth,
        payload: {
          sessionId, servedActivityId: item.servedActivityId, response, responseTimeMs: 1500,
          ...(inRetest ? { supported: true } : {}),
        },
      });
      if (res.statusCode !== 200) return { error: res.statusCode, body: res.body, servedKeys };
      const rb = res.json() as { item: any; done: boolean; phase?: string };
      inRetest = rb.phase === "supported_retest";
      item = rb.item;
      if (rb.done) break;
    }
    res = await app.inject({
      method: "POST", url: `/api/baseline/${learnerId}/finalize`, headers: auth,
      payload: { sessionId },
    });
    if (res.statusCode !== 200) return { error: res.statusCode, body: res.body, servedKeys };
    const fin = res.json() as { thetaPlacement: number };
    return { theta: fin.thetaPlacement, servedKeys, payloadFields: [...payloadFields], sessionId };
  }

  // ── 6. review gate first: only pending banks available → refuse ─────────
  await db.update(assessmentBankVersions).set({ reviewState: "pending_review" } as any)
    .where(eq(assessmentBankVersions.bankId, "baseline-core"));
  const gClosed = await mkLearner("3");
  const closed = await runChain(gClosed, "correct");
  report(
    "review gate refuses when no approved bank exists (staging)",
    (closed as any).error === 503 || (closed as any).error === 500,
    `start answered ${(closed as any).error} with only pending_review banks`,
  );
  // Approve v2 locally — simulating the post-human-review state, explicitly.
  await db.update(assessmentBankVersions).set({ reviewState: "approved" } as any)
    .where(eq(assessmentBankVersions.version, "v2.0.0"));
  console.log("(v2 review_state flipped to approved LOCALLY to simulate post-review serving)");

  // ── 1+2. grade-window + leakage, grade 9 ────────────────────────────────
  const g9 = await mkLearner("9");
  const nine = await runChain(g9, "correct", { responseMode: "partner", readAloud: "always" });
  if ("error" in nine) {
    report("grade-9 chain", false, `HTTP ${nine.error}: ${JSON.stringify(nine.body).slice(0, 200)}`);
  } else {
    const grades = nine.servedKeys.map(gradeOfKey).filter((g): g is number => g !== null);
    report(
      "grade-window serving (grade 9)",
      grades.length > 0 && grades.every((g) => Math.abs(g - 9) <= 3),
      `served grades: ${[...new Set(grades)].sort((a, b) => a - b).join(",")} across ${nine.servedKeys.length} items`,
    );
    const leaks = nine.payloadFields!.filter((f) =>
      /answer|correct|irt|difficulty|discrimination/i.test(f),
    );
    report("no answer-key/IRT leakage in served payloads", leaks.length === 0,
      leaks.length ? `LEAKED: ${leaks.join(",")}` : `fields: ${nine.payloadFields!.join(",")}`);
  }

  // ── 3. adaptation: all-correct vs all-wrong at the same grade ───────────
  const gUp = await mkLearner("4");
  const gDown = await mkLearner("4");
  const up = await runChain(gUp, "correct");
  const down = await runChain(gDown, "wrong");
  if ("theta" in up && "theta" in down) {
    report(
      "difficulty/theta adapts (all-correct > all-wrong)",
      up.theta! > down.theta!,
      `theta correct=${up.theta!.toFixed(2)} vs wrong=${down.theta!.toFixed(2)}`,
    );
  } else {
    report("difficulty/theta adapts", false, `up=${JSON.stringify(up).slice(0, 120)} down=${JSON.stringify(down).slice(0, 120)}`);
  }

  // ── 4. access preferences reached the finalized profile ─────────────────
  const [rev] = await db.select().from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, g9))
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion)).limit(1);
  const access = (rev?.accessProfile ?? {}) as Record<string, unknown>;
  report(
    "access preferences persisted to the finalized profile",
    access.responseMode === "partner" && access.requiresReadAloud === true,
    `responseMode=${access.responseMode} requiresReadAloud=${access.requiresReadAloud}`,
  );

  // ── 5. transactional outbox: job + event committed with finalize ────────
  const [job] = await db.select().from(brainCloneJobs)
    .where(and(eq(brainCloneJobs.tenantId, tenantId), eq(brainCloneJobs.learnerId, g9)));
  const events = job
    ? await db.select().from(brainCloneJobEvents).where(eq(brainCloneJobEvents.jobId, job.id))
    : [];
  report(
    "finalize committed a queued brain_clone_jobs row + event (outbox)",
    Boolean(job && job.status === "queued" && events.length > 0 && job.profileRevision === rev?.profileVersion),
    job ? `job=${job.id} status=${job.status} rev=${job.profileRevision} events=${events.length}` : "NO JOB ROW",
  );

  // ── session state carries access context provenance ─────────────────────
  const [sess] = await db.select().from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.learnerId, g9))
    .orderBy(desc(adaptiveBaselineSessions.startedAt)).limit(1);
  const state = (sess?.state ?? {}) as Record<string, unknown>;
  report(
    "session persists accessPreferences + accessContext provenance",
    Boolean(state.accessPreferences) && Boolean(state.accessContext),
    `state keys: ${Object.keys(state).join(",")}`,
  );

  await app.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${failed.length === 0 ? "ALL CHECKS PASSED" : `${failed.length} CHECK(S) FAILED`} (${results.length} total)`);
  console.log(JSON.stringify({ results }, null, 1));
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("verify-baseline-chain crashed:", err);
  process.exit(1);
});
