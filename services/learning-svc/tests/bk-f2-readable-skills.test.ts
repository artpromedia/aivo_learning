/**
 * BK-F2 — readable skill data on the adult reads, real Postgres.
 *
 *   - mastery-evidence: every row carries the catalogue's label / subject /
 *     subDomain / gradeBand / frameworkRefs (nulls for a skill the catalogue
 *     does not know) and keeps every v2 field; keyset paging (`nextCursor`,
 *     `matched`, clamped `limit`) never repeats or skips a row; filters
 *     `subject` (the skill's own subject), `subDomain`, `grade`, `state` and
 *     search `q`, alone and with a cursor; malformed new params are 422;
 *   - adaptive domain detail: tiles and ledger rows carry the same fields;
 *   - GET /adaptive/domains/:tutor/skills: paged / filtered / searchable
 *     tiles with sub-domain groups, typed 404s and a typed 503;
 *   - catalogue unreadable: nulls + `skillCatalogue: "unavailable"`, and a
 *     503 only for a filter that needs the catalogue.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let brokenApp: any;
let db: any;
let closeDb: any;

/** A db handle whose reads of the named tables throw, as during an outage of that read. */
function failingOn(real: any, tables: unknown[]): any {
  const wrapBuilder = (builder: any) =>
    new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "from") {
          return (table: unknown, ...rest: unknown[]) => {
            if (tables.includes(table)) throw new Error("simulated read outage");
            return value.call(target, table, ...rest);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select" || prop === "selectDistinct") return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function buildTestApp(handle: any) {
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerAdaptiveRoutes } = await import("../src/routes/adaptive.js");
  const a = Fastify({ logger: false });
  registerAuthHook(a);
  registerAdaptiveRoutes(a, handle);
  await a.ready();
  return a;
}

interface Fam {
  tenantId: string;
  learnerId: string;
  parentToken: string;
  strangerToken: string;
}

async function seed(): Promise<Fam> {
  const { signJWT } = await import("@aivo/security");
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = randomUUID().slice(0, 8);
  const [t] = await db.insert(tenants).values({ name: `bkf2-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "BKF2 Parent", email: `bkf2-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [stranger] = await db.insert(users).values({ tenantId: t.id, name: "BKF2 Stranger", email: `bkf2-s-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "BKF2 Kid", email: `bkf2-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "BKF2 Kid", gradeLevel: "4" } as any).returning();
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    strangerToken: await signJWT({ sub: stranger.id, tenantId: t.id, role: "PARENT" }),
  };
}

async function get(a: any, url: string, token: string) {
  const res = await a.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
  return { status: res.statusCode, body: res.json(), headers: res.headers };
}

const BASE = Date.parse("2026-10-01T10:00:00.000Z");
const at = (minutes: number) => new Date(BASE + minutes * 60_000);

/**
 * Seven rows, newest first by minute: math (Nova's "math" key) and Sage's
 * "reading" key, which also carries a WRITING skill — the umbrella case.
 * Ids are the seed's original casing, as lessons write them.
 */
async function seedEvidence(fam: Fam) {
  const { adaptiveMasteryEvidence } = await import("@aivo/db");
  const mathSession = randomUUID();
  const readingSession = randomUUID();
  const row = (over: Record<string, unknown>) => ({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    targetGrade: "4",
    supportLevel: 1,
    attempted: 4,
    correct: 3,
    ...over,
  });
  await db.insert(adaptiveMasteryEvidence).values([
    row({ lessonSessionId: mathSession, subjectKey: "math", skillId: "ccss-math.6.RP.A.3", standardCode: "6.RP.A.3", outcome: "mastered_independent", createdAt: at(7) }),
    row({ lessonSessionId: mathSession, subjectKey: "math", skillId: "ccss-math.4.NF.A.1", standardCode: "4.NF.A.1", outcome: "emerging", createdAt: at(6) }),
    row({ lessonSessionId: mathSession, subjectKey: "math", skillId: "ccss-math.3.G.A.2", standardCode: "3.G.A.2", outcome: "mastered_with_support", createdAt: at(5) }),
    row({ lessonSessionId: mathSession, subjectKey: "math", skillId: "math.b1", standardCode: null, outcome: "prerequisite_gap", createdAt: at(4) }),
    row({ lessonSessionId: readingSession, subjectKey: "reading", skillId: "ccss-ela.3.L.4a", standardCode: "L.3.4a", outcome: "mastered_independent", createdAt: at(3) }),
    row({ lessonSessionId: readingSession, subjectKey: "reading", skillId: "aivo.writing.1.space-between-words", standardCode: "W.1.X", outcome: "emerging", createdAt: at(2) }),
    row({ lessonSessionId: readingSession, subjectKey: "reading", skillId: "reading.s1", standardCode: "AIVO.ELA.3.1", outcome: "emerging", createdAt: at(1) }),
  ]);
}

const V2_FIELDS = [
  "id", "subjectKey", "skillId", "standardCode", "isBridgeSkill", "targetGrade", "supportLevel", "inputMode",
  "attempted", "correct", "hintsUsed", "promptLevel", "responseLatencyMs", "outcome", "confidence",
  "profileVersion", "observedStateVersion", "sourceSurface", "createdAt",
];

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  app = await buildTestApp(db);
  brokenApp = await buildTestApp(failingOn(db, [dbmod.adaptiveMasteryEvidence]));
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await brokenApp?.close();
  await closeDb?.();
});

test("mastery-evidence rows carry the catalogue fields; unknown skills get nulls; every v2 field stays", { skip: SKIP }, async () => {
  const fam = await seed();
  await seedEvidence(fam);
  const res = await get(app, `/api/learning/learners/${fam.learnerId}/mastery-evidence`, fam.parentToken);
  assert.equal(res.status, 200);
  assert.equal(res.body.contract, "mastery-evidence.v2");
  assert.equal(res.body.state, "ok");
  assert.equal(res.body.skillCatalogue, "available");
  assert.equal(res.body.limit, 50);
  assert.equal(res.body.nextCursor, null);
  assert.equal(res.body.matched, 7);
  assert.equal(res.body.evidence.length, 7);
  for (const r of res.body.evidence) {
    for (const k of V2_FIELDS) assert.ok(k in r, `${k} kept on ${r.skillId}`);
  }
  // Newest first, unchanged.
  assert.deepEqual(res.body.evidence.map((r: any) => r.createdAt), [7, 6, 5, 4, 3, 2, 1].map((m) => at(m).toISOString()));
  const ratio = res.body.evidence.find((r: any) => r.skillId === "ccss-math.6.RP.A.3");
  assert.deepEqual(
    { label: ratio.label, subject: ratio.subject, subDomain: ratio.subDomain, gradeBand: ratio.gradeBand, frameworkRefs: ratio.frameworkRefs },
    { label: "Use ratio and rate reasoning", subject: "math", subDomain: "ratios-proportional-relationships", gradeBand: "6", frameworkRefs: [{ framework: "CCSS-Math", code: "6.RP.A.3" }] },
  );
  const writing = res.body.evidence.find((r: any) => r.skillId === "aivo.writing.1.space-between-words");
  assert.equal(writing.subjectKey, "reading"); // recorded under Sage's umbrella key…
  assert.equal(writing.subject, "writing"); // …the catalogue says what the skill is
  const unknown = res.body.evidence.find((r: any) => r.skillId === "math.b1");
  assert.equal(unknown.isBridgeSkill, true);
  assert.deepEqual(
    { label: unknown.label, subject: unknown.subject, subDomain: unknown.subDomain, gradeBand: unknown.gradeBand, frameworkRefs: unknown.frameworkRefs },
    { label: null, subject: null, subDomain: null, gradeBand: null, frameworkRefs: null },
  );
});

test("mastery-evidence paging: keyset pages never repeat or skip; limit is clamped; a bad cursor is 422", { skip: SKIP }, async () => {
  const fam = await seed();
  await seedEvidence(fam);
  // Two rows in the same millisecond: the id tie-break keeps both reachable.
  const { adaptiveMasteryEvidence } = await import("@aivo/db");
  await db.insert(adaptiveMasteryEvidence).values([
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "math", skillId: "tie.a", supportLevel: 0, attempted: 1, correct: 1, outcome: "emerging", createdAt: at(0) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "math", skillId: "tie.b", supportLevel: 0, attempted: 1, correct: 1, outcome: "emerging", createdAt: at(0) },
  ] as any);
  const url = `/api/learning/learners/${fam.learnerId}/mastery-evidence`;
  const seen: string[] = [];
  const sizes: number[] = [];
  let cursor: string | null = null;
  do {
    const res = await get(app, `${url}?limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, fam.parentToken);
    assert.equal(res.status, 200);
    assert.equal(res.body.matched, 9);
    assert.equal(res.body.limit, 2);
    sizes.push(res.body.evidence.length);
    seen.push(...res.body.evidence.map((r: any) => r.id));
    cursor = res.body.nextCursor;
  } while (cursor && sizes.length < 10);
  assert.deepEqual(sizes, [2, 2, 2, 2, 1]);
  assert.equal(new Set(seen).size, 9);

  const zero = await get(app, `${url}?limit=0`, fam.parentToken);
  assert.equal(zero.body.limit, 50); // `Number("0") || 50`, as before BK-F2
  assert.equal(zero.body.evidence.length, 9);
  const one = await get(app, `${url}?limit=-3`, fam.parentToken);
  assert.equal(one.body.limit, 1);
  assert.equal(one.body.evidence.length, 1);
  assert.ok(one.body.nextCursor);
  const capped = await get(app, `${url}?limit=1000`, fam.parentToken);
  assert.equal(capped.body.limit, 200);
  assert.equal(capped.body.evidence.length, 9);
  assert.equal(capped.body.nextCursor, null);

  const bad = await get(app, `${url}?cursor=not-a-cursor`, fam.parentToken);
  assert.equal(bad.status, 422);
  assert.deepEqual(bad.body, { error: "validation", code: "invalid_cursor" });
});

test("mastery-evidence filters: subject is the skill's own subject; subDomain, grade, state and q; with a cursor", { skip: SKIP }, async () => {
  const fam = await seed();
  await seedEvidence(fam);
  const url = `/api/learning/learners/${fam.learnerId}/mastery-evidence`;
  const ids = async (qs: string) => {
    const res = await get(app, `${url}?${qs}`, fam.parentToken);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.evidence.map((r: any) => r.skillId);
  };

  // The umbrella: Sage's writing skill answers `writing`, not `reading`;
  // the unknown skill recorded under `reading` keeps its old match.
  assert.deepEqual(await ids("subject=writing"), ["aivo.writing.1.space-between-words"]);
  assert.deepEqual(await ids("subject=reading"), ["ccss-ela.3.L.4a", "reading.s1"]);
  assert.deepEqual(await ids("subject=ela"), ["ccss-ela.3.L.4a", "reading.s1"]);
  assert.deepEqual(await ids("subject=Mathematics"), ["ccss-math.6.RP.A.3", "ccss-math.4.NF.A.1", "ccss-math.3.G.A.2", "math.b1"]);
  assert.deepEqual(await ids("subject=math,writing&state=emerging"), ["ccss-math.4.NF.A.1", "aivo.writing.1.space-between-words"]);

  assert.deepEqual(await ids("subDomain=fractions-decimals"), ["ccss-math.4.NF.A.1"]);
  assert.deepEqual(await ids("subDomain=vocabulary,geometry-k5"), ["ccss-math.3.G.A.2", "ccss-ela.3.L.4a"]);
  assert.deepEqual(await ids("grade=3"), ["ccss-math.3.G.A.2", "ccss-ela.3.L.4a"]);
  assert.deepEqual(await ids("grade=grade%201"), ["aivo.writing.1.space-between-words"]);
  assert.deepEqual(await ids("state=mastered_independent"), ["ccss-math.6.RP.A.3", "ccss-ela.3.L.4a"]);

  assert.deepEqual(await ids("q=ratio%20rate"), []);
  assert.deepEqual(await ids("q=RATE%20reasoning"), ["ccss-math.6.RP.A.3"]); // label
  assert.deepEqual(await ids("q=l.3.4a"), ["ccss-ela.3.L.4a"]); // framework / standard code
  assert.deepEqual(await ids("q=AIVO.ELA.3"), ["reading.s1"]); // standard code of an unknown skill
  assert.deepEqual(await ids("q=math.b"), ["math.b1"]); // id
  assert.deepEqual(await ids("q=100%25"), []); // LIKE metacharacters are literal

  // A filter combined with a cursor continues the same filtered list.
  const first = await get(app, `${url}?subject=math&limit=3`, fam.parentToken);
  assert.equal(first.body.matched, 4);
  assert.deepEqual(first.body.filters.subject, ["math"]);
  const rest = await get(app, `${url}?subject=math&limit=3&cursor=${encodeURIComponent(first.body.nextCursor)}`, fam.parentToken);
  assert.deepEqual(rest.body.evidence.map((r: any) => r.skillId), ["math.b1"]);
  assert.equal(rest.body.nextCursor, null);

  const none = await get(app, `${url}?subDomain=chemistry`, fam.parentToken);
  assert.equal(none.body.state, "empty");
  assert.equal(none.body.reason, "no_match_for_filter");
  assert.equal(none.body.matched, 0);

  for (const [qs, code] of [["state=mastered", "invalid_state"], ["grade=13", "invalid_grade"], ["subDomain=Bad%20Token", "invalid_subDomain"], [`q=${"x".repeat(201)}`, "invalid_q"]]) {
    const res = await get(app, `${url}?${qs}`, fam.parentToken);
    assert.equal(res.status, 422, qs);
    assert.equal(res.body.code, code, qs);
  }
});

test("adaptive domain detail: tiles and ledger rows carry the catalogue fields", { skip: SKIP }, async () => {
  const fam = await seed();
  await seedEvidence(fam);
  const res = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/nova`, fam.parentToken);
  assert.equal(res.status, 200);
  assert.equal(res.body.skillCatalogue, "available");
  const tiles = [...res.body.independent, ...res.body.supported];
  assert.equal(tiles.length, 4);
  const fractions = tiles.find((t: any) => t.skillId === "ccss-math.4.NF.A.1");
  assert.equal(fractions.label, "Why multiplying top and bottom works");
  assert.equal(fractions.subDomain, "fractions-decimals");
  assert.equal(fractions.gradeBand, "4");
  assert.equal(tiles.find((t: any) => t.skillId === "math.b1").label, null);
  assert.equal(res.body.ledger.length, 4);
  assert.ok(res.body.ledger.every((r: any) => "label" in r && "subDomain" in r && "frameworkRefs" in r));
});

test("GET /adaptive/domains/:tutor/skills: paged, filtered, searchable tiles with sub-domain groups", { skip: SKIP }, async () => {
  const fam = await seed();
  await seedEvidence(fam);
  const url = `/api/learning/learners/${fam.learnerId}/adaptive/domains/nova/skills`;
  const all = await get(app, url, fam.parentToken);
  assert.equal(all.status, 200);
  assert.equal(all.headers["cache-control"], "private, no-store");
  assert.equal(all.body.contract, "adaptive-domain-skills.v1");
  assert.equal(all.body.tutorSlug, "nova");
  assert.equal(all.body.subjectKey, "math");
  assert.equal(all.body.state, "ok");
  assert.equal(all.body.sort, "subdomain");
  assert.equal(all.body.matched, 4);
  assert.deepEqual(all.body.evidenceWindow, { rows: 4, rowLimit: 200, truncated: false });
  // Sub-domain order, the skill the catalogue does not know last.
  assert.deepEqual(all.body.skills.map((t: any) => t.subDomain), ["fractions-decimals", "geometry-k5", "ratios-proportional-relationships", null]);
  // Same tile shape as the detail, plus the catalogue fields.
  const detail = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/nova`, fam.parentToken);
  const byId = new Map([...detail.body.independent, ...detail.body.supported].map((t: any) => [t.skillId, t]));
  for (const t of all.body.skills) assert.deepEqual(t, byId.get(t.skillId));
  // Groups: one per sub-domain, six-state counts, the catalogue's denominator.
  const ratios = all.body.groups.find((g: any) => g.subDomain === "ratios-proportional-relationships");
  assert.equal(ratios.skills, 1);
  assert.equal(ratios.byState.mastered_independent, 1);
  assert.ok(ratios.catalogueSkills >= 1);
  assert.equal(all.body.groups[all.body.groups.length - 1].catalogueSkills, null);

  // Paging walks every tile once.
  const seen: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const p = await get(app, `${url}?limit=1&sort=recent${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, fam.parentToken);
    assert.equal(p.status, 200);
    seen.push(...p.body.skills.map((t: any) => t.skillId));
    cursor = p.body.nextCursor;
    pages += 1;
  } while (cursor && pages < 10);
  assert.deepEqual(seen, ["ccss-math.6.RP.A.3", "ccss-math.4.NF.A.1", "ccss-math.3.G.A.2", "math.b1"]);

  // Filters and search.
  const ids = async (qs: string) => (await get(app, `${url}?${qs}`, fam.parentToken)).body.skills.map((t: any) => t.skillId);
  assert.deepEqual(await ids("grade=3,4"), ["ccss-math.4.NF.A.1", "ccss-math.3.G.A.2"]);
  assert.deepEqual(await ids("subDomain=geometry-k5"), ["ccss-math.3.G.A.2"]);
  assert.deepEqual(await ids("state=prerequisite_gap"), ["math.b1"]);
  assert.deepEqual(await ids("q=EQUAL-area%20parts"), ["ccss-math.3.G.A.2"]);
  assert.deepEqual(await ids("q=area%20parts%20named%20as%20decimals"), []);
  assert.deepEqual(await ids("q=6.rp"), ["ccss-math.6.RP.A.3"]);
  const stateChip = await get(app, `${url}?state=emerging`, fam.parentToken);
  assert.equal(stateChip.body.matched, 1);
  assert.equal(stateChip.body.groups.reduce((n: number, g: any) => n + g.skills, 0), 4); // groups ignore state
  const empty = await get(app, `${url}?subject=writing`, fam.parentToken);
  assert.equal(empty.body.state, "empty");
  assert.equal(empty.body.reason, "no_match_for_filter");

  // Sage: the writing skill recorded under "reading" answers subject=writing.
  const sage = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/sage/skills?subject=writing`, fam.parentToken);
  assert.deepEqual(sage.body.skills.map((t: any) => t.skillId), ["aivo.writing.1.space-between-words"]);
  const quiet = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/muse/skills`, fam.parentToken);
  assert.equal(quiet.body.state, "empty");
  assert.equal(quiet.body.reason, "no_evidence_recorded");
});

test("GET /adaptive/domains/:tutor/skills: typed 404s, 422s and a typed 503", { skip: SKIP }, async () => {
  const fam = await seed();
  const base = `/api/learning/learners/${fam.learnerId}/adaptive/domains`;
  const unknownTutor = await get(app, `${base}/nobody/skills`, fam.parentToken);
  assert.equal(unknownTutor.status, 404);
  assert.equal(unknownTutor.body.code, "unknown_tutor");
  const stranger = await get(app, `${base}/nova/skills`, fam.strangerToken);
  assert.equal(stranger.status, 404);
  assert.equal(stranger.body.code, "learner_not_found");
  for (const [qs, code] of [["sort=random", "invalid_sort"], ["cursor=abc", "invalid_cursor"], ["state=done", "invalid_state"]]) {
    const res = await get(app, `${base}/nova/skills?${qs}`, fam.parentToken);
    assert.equal(res.status, 422, qs);
    assert.equal(res.body.code, code);
  }
  const down = await get(brokenApp, `${base}/nova/skills`, fam.parentToken);
  assert.equal(down.status, 503);
  assert.equal(down.body.code, "temporarily_unavailable");
  assert.equal(down.body.retryable, true);
});

test("catalogue unreadable: rows still serve with nulls; only catalogue filters are a 503", { skip: SKIP }, async () => {
  const { setSkillCatalogueForTests, UNAVAILABLE_SKILL_CATALOGUE } = await import("../src/services/skill-catalogue.js");
  const fam = await seed();
  await seedEvidence(fam);
  setSkillCatalogueForTests(UNAVAILABLE_SKILL_CATALOGUE);
  try {
    const url = `/api/learning/learners/${fam.learnerId}/mastery-evidence`;
    const plain = await get(app, url, fam.parentToken);
    assert.equal(plain.status, 200);
    assert.equal(plain.body.skillCatalogue, "unavailable");
    assert.ok(plain.body.evidence.every((r: any) => r.label === null && r.frameworkRefs === null));
    // subject falls back to the recorded key — the pre-catalogue behaviour.
    const reading = await get(app, `${url}?subject=reading`, fam.parentToken);
    assert.equal(reading.body.evidence.length, 3);
    for (const qs of ["subDomain=vocabulary", "grade=3", "q=ratio"]) {
      const res = await get(app, `${url}?${qs}`, fam.parentToken);
      assert.equal(res.status, 503, qs);
      assert.equal(res.body.code, "skill_catalogue_unavailable");
      const skills = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/nova/skills?${qs}`, fam.parentToken);
      assert.equal(skills.status, 503, qs);
    }
  } finally {
    setSkillCatalogueForTests(null);
  }
});

test("G3 learner-register Path read: active learner ('me', users.id, learners.id) gets honest per-skill states without adult-only placement fields, and sibling reads are denied", { skip: SKIP }, async () => {
  const { signJWT } = await import("@aivo/security");
  const { users, learners, adaptiveMasteryEvidence } = await import("@aivo/db");
  const fam = await seed();
  await seedEvidence(fam);
  await db.insert(adaptiveMasteryEvidence).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    lessonSessionId: randomUUID(),
    subjectKey: "math",
    skillId: "ccss-math.4.NBT.A.1",
    standardCode: "4.NBT.A.1",
    supportLevel: 1,
    attempted: 2,
    correct: 0,
    outcome: "access_barrier",
    sourceSurface: "lesson_shell",
    createdAt: at(8),
  } as any);

  const [learnerRow] = await db.select().from(learners).where((await import("drizzle-orm")).eq(learners.id, fam.learnerId));
  const learnerToken = await signJWT({ sub: learnerRow.userId, tenantId: fam.tenantId, role: "LEARNER" });

  // Sibling learner in same family tenant cannot read this learner's Path
  const [sibUser] = await db.insert(users).values({ tenantId: fam.tenantId, name: "Sibling", email: `sib-${randomUUID()}@test.local`, role: "LEARNER" } as any).returning();
  await db.insert(learners).values({ tenantId: fam.tenantId, userId: sibUser.id, parentId: learnerRow.parentId, name: "Sibling", gradeLevel: "2" } as any);
  const sibToken = await signJWT({ sub: sibUser.id, tenantId: fam.tenantId, role: "LEARNER" });
  const denied = await get(app, `/api/learning/learners/${fam.learnerId}/adaptive/domains/nova/skills`, sibToken);
  assert.ok([403, 404].includes(denied.status), `expected 403/404 for sibling, got ${denied.status}`);

  // Learner self read works identically via "me", users.id, and learners.id
  for (const idParam of ["me", learnerRow.userId, fam.learnerId]) {
    const res = await get(app, `/api/learning/learners/${idParam}/adaptive/domains/nova/skills`, learnerToken);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.learnerId, fam.learnerId);
    assert.equal(res.body.state, "ok");
    for (const tile of res.body.skills) {
      assert.equal("isBridge" in tile, false, "adult-only isBridge omitted");
      assert.equal("standardCode" in tile, false, "adult-only standardCode omitted");
      assert.equal("gradeBand" in tile, false, "adult-only gradeBand omitted");
      assert.equal("frameworkRefs" in tile, false, "adult-only frameworkRefs omitted");
      assert.equal(typeof tile.source, "string");
      if (tile.evidence) {
        assert.equal("latestScore" in tile.evidence, false, "adult-only latestScore omitted");
        assert.equal("bestScore" in tile.evidence, false, "adult-only bestScore omitted");
      }
    }
    const states = new Map(res.body.skills.map((t: any) => [t.skillId, t.state]));
    assert.equal(states.get("math.b1"), "building_foundation");
    assert.equal(states.get("ccss-math.4.NBT.A.1"), "needs_different_tool");
    assert.equal(states.get("ccss-math.6.RP.A.3"), "mastered_independent");
    assert.equal(states.get("ccss-math.3.G.A.2"), "mastered_with_support");
    const progress = new Map(res.body.skills.map((t: any) => [t.skillId, t.learnerProgress]));
    assert.equal(progress.get("ccss-math.4.NBT.A.1"), null);
    assert.equal(progress.get("ccss-math.6.RP.A.3"), "demonstrated");
    assert.equal(progress.get("ccss-math.3.G.A.2"), "emerging");
  }

  const skillId = "ccss-ela.4.W.1";
  await db.insert(adaptiveMasteryEvidence).values([
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "writing", skillId,
      supportLevel: 1, attempted: 4, correct: 1, outcome: "emerging", createdAt: at(9) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "reading", skillId,
      supportLevel: 0, attempted: 20, correct: 20, outcome: "mastered_independent", createdAt: at(10) },
  ]);
  const writing = await get(app, "/api/learning/learners/me/adaptive/domains/sage/skills?subject=writing", learnerToken);
  assert.equal(writing.status, 200, JSON.stringify(writing.body));
  assert.equal(writing.body.subject, "writing");
  assert.equal(writing.body.skills.find((tile: any) => tile.skillId === skillId)?.learnerProgress, "emerging");

  const lifeSkill = "fixture.compass.life";
  await db.insert(adaptiveMasteryEvidence).values([
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "life-skills", skillId: lifeSkill,
      supportLevel: 0, attempted: 3, correct: 3, outcome: "mastered_independent", createdAt: at(9) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectKey: "executive-function", skillId: lifeSkill,
      supportLevel: 1, attempted: 4, correct: 1, outcome: "emerging", createdAt: at(10) },
  ]);
  const life = await get(app, "/api/learning/learners/me/adaptive/domains/compass/skills?subject=life", learnerToken);
  assert.equal(life.status, 200, JSON.stringify(life.body));
  assert.equal(life.body.subject, "life");
  assert.equal(life.body.skills.find((tile: any) => tile.skillId === lifeSkill)?.learnerProgress, "demonstrated");
  const executive = await get(app, "/api/learning/learners/me/adaptive/domains/compass/skills?subject=executive-function", learnerToken);
  assert.equal(executive.status, 200, JSON.stringify(executive.body));
  assert.equal(executive.body.skills.find((tile: any) => tile.skillId === lifeSkill)?.learnerProgress, "emerging");

  // Learner-register state filter aliases work directly
  const filtered = await get(app, `/api/learning/learners/me/adaptive/domains/nova/skills?state=building_foundation,needs_different_tool`, learnerToken);
  assert.equal(filtered.status, 200);
  assert.deepEqual(
    new Set(filtered.body.skills.map((t: any) => t.skillId)),
    new Set(["math.b1", "ccss-math.4.NBT.A.1"]),
  );

  // Domain with zero evidence returns state: "empty", reason: "no_evidence_recorded"
  const emptyDomain = await get(app, `/api/learning/learners/me/adaptive/domains/muse/skills`, learnerToken);
  assert.equal(emptyDomain.status, 200);
  assert.equal(emptyDomain.body.state, "empty");
  assert.equal(emptyDomain.body.reason, "no_evidence_recorded");
});
