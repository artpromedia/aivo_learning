/**
 * BK-F4 — GET /api/learning/domain-items through the REAL route on migrated
 * Postgres (docs/admin/bk-f4-item-bank-paging-design.md): paging (default 50,
 * maximum 200, cursors both ways, exact total, offset), every filter alone
 * and combined (subject, grade, sub-domain, review state, surface, schema,
 * flag), the grid `f=` form, search (key, construct, schema; wildcards
 * literal), both sorts in both directions, 400s for unknown values and
 * foreign cursors, auth, and the create route's catalogue metadata.
 *
 * Every row this suite writes carries a unique marker in its item key and
 * every list call searches for it, so other suites' rows never count.
 * Skips without DATABASE_URL; REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const M = `bkf4${randomUUID().slice(0, 8)}`;
const N = 120;
const SUBJECTS = ["math", "science", "life"] as const;
const GRADES = ["K", "4", "12"] as const;
const SUB_DOMAINS = ["fractions", "ecosystems", null] as const;
const SURFACES = ["multiple_choice", "tap_image", null] as const;
const STATUSES = ["draft", "in_review", "approved", "retired"] as const;

interface Seed {
  itemKey: string;
  schema: string;
  construct: string;
  status: string;
  subject: string;
  grade: string;
  subDomain: string | null;
  surface: string | null;
}

const seeds: Seed[] = Array.from({ length: N }, (_, i) => ({
  itemKey: `${M}.item.${String(i).padStart(3, "0")}`,
  schema: `${M}-SCHEMA-${i % 2}@v1`,
  construct: `${M}-construct-${i % 5}`,
  status: STATUSES[i % 4],
  subject: SUBJECTS[i % 3],
  grade: GRADES[i % 3 === 0 ? 0 : i % 7 === 0 ? 2 : 1],
  subDomain: SUB_DOMAINS[i % 3],
  surface: SURFACES[i % 3],
}));
/** Two keys whose wildcard characters must match literally. */
const PCT_KEY = `${M}.pct%.001`;
const UNDERSCORE_KEY = `${M}.under_score.001`;
/** Items flagged by calibration stats — all past the first page. */
const FLAGGED = [101, 110, 119].map((i) => seeds[i].itemKey);

let app: any;
let db: any;
let admin = "";
let teacher = "";

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { createDb, domainItems, domainItemStats } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  const Fastify = (await import("fastify")).default;
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  app = Fastify({ logger: false });
  registerDomainItemRoutes(app, db);
  await app.ready();
  admin = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" } as never);
  teacher = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "TEACHER" } as never);

  const base = Date.parse("2026-11-01T00:00:00.000Z");
  const rows = [
    ...seeds.map((s, i) => ({
      ...s,
      version: 1,
      payload: { prompt: `Synthetic item ${i}` },
      answerKey: { order: ["SECRET-ANSWER-KEY"] },
      scoringMode: "auto",
      authoredBy: "bkf4-test",
      // distinct instants, but out of key order, so the two sorts differ
      createdAt: new Date(base + ((i * 37) % N) * 1000),
    })),
    { itemKey: PCT_KEY, version: 1, schema: `${M}-PCT@v1`, construct: "wildcard", status: "draft", createdAt: new Date(base) },
    { itemKey: UNDERSCORE_KEY, version: 1, schema: `${M}-USC@v1`, construct: "wildcard", status: "draft", createdAt: new Date(base) },
  ];
  const inserted = await db.insert(domainItems).values(rows).returning({ id: domainItems.id, itemKey: domainItems.itemKey });
  const idOf = new Map(inserted.map((r: { id: string; itemKey: string }) => [r.itemKey, r.id]));
  await db.insert(domainItemStats).values(
    FLAGGED.map((k) => ({ itemId: idOf.get(k), itemVersion: 1, attempts: 40, correct: 1, flaggedAt: new Date(), flagReason: "p_low" })),
  );
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM domain_item_stats WHERE item_id IN (SELECT id FROM domain_items WHERE item_key LIKE ${`${M}%`})`);
  await db.execute(sql`DELETE FROM domain_items WHERE item_key LIKE ${`${M}%`}`);
  await app?.close();
  await (db as any)?.$client?.end?.({ timeout: 2 });
});

async function list(query: string, token = admin) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?q=${encodeURIComponent(M)}${query ? `&${query}` : ""}`,
    headers: { authorization: `Bearer ${token}` },
  });
  return { res, body: res.json() as any };
}

const keysOf = (body: any): string[] => body.rows.map((r: any) => r.itemKey);
const allKeys = [...seeds.map((s) => s.itemKey), PCT_KEY, UNDERSCORE_KEY].sort();
const count = (pred: (s: Seed) => boolean) => seeds.filter(pred).length;

test("auth: no token 401, a non-admin 403", { skip: SKIP }, async () => {
  const anon = await app.inject({ method: "GET", url: "/api/learning/domain-items" });
  assert.equal(anon.statusCode, 401);
  const { res } = await list("", teacher);
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "platform_admin_required");
});

test("default page: 50 rows in item-key order, exact total, offset, cursors, `items` mirrors `rows`, no answer key", { skip: SKIP }, async () => {
  const { res, body } = await list("");
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(body.total, N + 2);
  assert.equal(body.pageSize, 50);
  assert.equal(body.offset, 1);
  assert.equal(body.sort, "itemKey:asc");
  assert.deepEqual(keysOf(body), allKeys.slice(0, 50));
  assert.deepEqual(body.items, body.rows);
  assert.equal(typeof body.nextCursor, "string");
  assert.equal(body.prevCursor, null);
  assert.deepEqual(body.hiddenColumns, []);
  assert.deepEqual(body.missingSources, []);
  assert.ok(!Number.isNaN(Date.parse(body.asOf)));
  assert.equal(res.body.includes("SECRET-ANSWER-KEY"), false, "the answer key is never serialized");
  assert.equal(res.body.includes('"answerKey"'), false);
  const first = body.rows[0];
  for (const k of ["subject", "grade", "subDomain", "surface", "createdAt", "hasAnswerKey", "status", "itemId"]) assert.ok(k in first, k);
});

test("paging: forward then back over every row exactly once, in order, with offsets", { skip: SKIP }, async () => {
  const seen: string[] = [];
  const offsets: number[] = [];
  let cursor: string | null = null;
  let last: any = null;
  do {
    const { body }: { body: any } = await list(cursor ? `cursor=${encodeURIComponent(cursor)}` : "");
    assert.equal(body.total, N + 2);
    offsets.push(body.offset);
    seen.push(...keysOf(body));
    last = body;
    cursor = body.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, allKeys);
  assert.deepEqual(offsets, [1, 51, 101]);
  assert.equal(last.rows.length, N + 2 - 100);
  // back from the last page
  const back: string[][] = [];
  let prev: string | null = last.prevCursor;
  while (prev) {
    const { body }: { body: any } = await list(`cursor=${encodeURIComponent(prev)}`);
    back.unshift(keysOf(body));
    prev = body.prevCursor;
  }
  assert.deepEqual(back.flat(), allKeys.slice(0, 100));
});

test("page size bounds: 201 is clamped to 200; 0, negative and non-numeric are 400", { skip: SKIP }, async () => {
  const { body } = await list("size=201");
  assert.equal(body.pageSize, 200);
  assert.equal(body.rows.length, N + 2);
  assert.equal(body.nextCursor, null);
  assert.equal((await list("size=1")).body.rows.length, 1);
  assert.equal((await list("pageSize=7")).body.rows.length, 7);
  for (const size of ["0", "-3", "abc", "2.5"]) {
    const { res, body: err } = await list(`size=${size}`);
    assert.equal(res.statusCode, 400, size);
    assert.deepEqual([err.error, err.field], ["invalid_query", "size"]);
  }
});

test("each filter alone, with its exact total", { skip: SKIP }, async () => {
  const cases: Array<[string, number]> = [
    ["subject=math", count((s) => s.subject === "math")],
    ["subject=life_skills", count((s) => s.subject === "life")],
    ["grade=k", count((s) => s.grade === "K")],
    ["grade=12", count((s) => s.grade === "12")],
    ["subDomain=fractions", count((s) => s.subDomain === "fractions")],
    ["status=approved", count((s) => s.status === "approved")],
    ["status=draft", count((s) => s.status === "draft") + 2],
    ["surface=tap_image", count((s) => s.surface === "tap_image")],
    [`schema=${encodeURIComponent(`${M}-SCHEMA-1@v1`)}`, count((s) => s.schema.endsWith("-1@v1"))],
    ["flagged=true", FLAGGED.length],
  ];
  for (const [query, expected] of cases) {
    const { res, body } = await list(`${query}&size=200`);
    assert.equal(res.statusCode, 200, `${query}: ${res.body}`);
    assert.equal(body.total, expected, query);
    assert.equal(body.rows.length, expected, query);
  }
  // flagged items sit past the first page and are still found, with the right total
  const flagged = await list("flagged=true&size=1");
  assert.equal(flagged.body.total, FLAGGED.length);
  assert.deepEqual(keysOf(flagged.body), [FLAGGED[0]]);
  // canonical echo
  assert.deepEqual((await list("subject=life_skills&grade=k")).body.filters, { subject: "life", grade: "K" });
});

test("filters combine; the grid `f=` form equals the direct form", { skip: SKIP }, async () => {
  const pred = (s: Seed) => s.subject === "science" && s.status === "in_review" && s.surface === "tap_image";
  const direct = await list("subject=science&status=in_review&surface=tap_image&size=200");
  const grid = await list(`${["subject:eq:science", "status:eq:in_review", "surface:eq:tap_image"].map((f) => `f=${encodeURIComponent(f)}`).join("&")}&size=200`);
  assert.equal(direct.body.total, count(pred));
  assert.ok(direct.body.total > 0);
  assert.deepEqual(keysOf(grid.body), keysOf(direct.body));
  assert.deepEqual(keysOf(direct.body), seeds.filter(pred).map((s) => s.itemKey).sort());
});

test("unknown filter values, operators and conflicts are 400s — never an unfiltered list", { skip: SKIP }, async () => {
  for (const [query, field] of [
    ["subject=basket-weaving", "subject"],
    ["grade=13", "grade"],
    ["subDomain=Not%20A%20Slug", "subDomain"],
    ["status=published", "status"],
    ["surface=Drag-Sort", "surface"],
    ["flagged=maybe", "flagged"],
    [`f=${encodeURIComponent("grade:gt:4")}`, "f"],
    [`subject=math&f=${encodeURIComponent("subject:eq:science")}`, "subject"],
    ["sort=answerKey:asc", "sort"],
  ] as const) {
    const { res, body } = await list(query);
    assert.equal(res.statusCode, 400, query);
    assert.deepEqual([body.error, body.field], ["invalid_query", field], query);
  }
});

test("search: item key, construct and schema, case-insensitive; `%` and `_` match literally", { skip: SKIP }, async () => {
  const byConstruct = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?q=${encodeURIComponent(`${M}-CONSTRUCT-3`)}&size=200`,
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.equal(byConstruct.json().total, seeds.filter((s) => s.construct.endsWith("-3")).length);
  const bySchema = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?search=${encodeURIComponent(`${M}-schema-0@`)}&size=200`,
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.equal(bySchema.json().total, seeds.filter((s) => s.schema.endsWith("-0@v1")).length);
  const pct = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?q=${encodeURIComponent(`${M}.pct%`)}`,
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.deepEqual(keysOf(pct.json()), [PCT_KEY]);
  const usc = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?q=${encodeURIComponent(`${M}.under_`)}`,
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.deepEqual(keysOf(usc.json()), [UNDERSCORE_KEY]);
  const tooLong = await app.inject({
    method: "GET",
    url: `/api/learning/domain-items?q=${"x".repeat(201)}`,
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.equal(tooLong.statusCode, 400);
});

test("sorts: item key descending, created-at both ways — each a total order", { skip: SKIP }, async () => {
  const desc = await list("sort=itemKey:desc&size=200");
  assert.deepEqual(keysOf(desc.body), [...allKeys].reverse());
  const asc = await list("sort=createdAt:asc&size=200");
  const byCreated = [...asc.body.rows].map((r: any) => [Date.parse(r.createdAt), r.itemId, r.itemKey] as const);
  const sorted = [...byCreated].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  assert.deepEqual(byCreated.map((r) => r[2]), sorted.map((r) => r[2]));
  const createdDesc = await list("sort=createdAt:desc&size=200");
  assert.deepEqual(keysOf(createdDesc.body), [...keysOf(asc.body)].reverse());
  assert.notDeepEqual(keysOf(asc.body), allKeys, "the created-at order is not the key order");
  // paging under a non-default sort is stable too
  const p1 = await list("sort=createdAt:asc&size=50");
  const p2 = await list(`sort=createdAt:asc&size=50&cursor=${encodeURIComponent(p1.body.nextCursor)}`);
  assert.deepEqual([...keysOf(p1.body), ...keysOf(p2.body)], keysOf(asc.body).slice(0, 100));
});

test("a cursor from another query, or a malformed one, is a 400 invalid_cursor", { skip: SKIP }, async () => {
  const { body } = await list("subject=math&size=10");
  const foreign = await list(`subject=science&size=10&cursor=${encodeURIComponent(body.nextCursor)}`);
  assert.equal(foreign.res.statusCode, 400);
  assert.equal(foreign.body.error, "invalid_cursor");
  const resorted = await list(`subject=math&sort=itemKey:desc&cursor=${encodeURIComponent(body.nextCursor)}`);
  assert.equal(resorted.res.statusCode, 400);
  const junk = await list("cursor=%%%");
  assert.equal(junk.res.statusCode, 400);
});

test("create: catalogue metadata is stored normalized and listed; an invalid value names its field", { skip: SKIP }, async () => {
  const post = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/learning/domain-items", headers: { authorization: `Bearer ${admin}` }, payload });
  const created = await post({
    itemKey: `${M}.created.001`,
    schema: `${M}-CREATED@v1`,
    construct: "created",
    subject: "social_studies",
    grade: "k",
    subDomain: "civics",
    surface: "multiple_choice",
  });
  assert.equal(created.statusCode, 200, created.body);
  assert.deepEqual(
    (({ subject, grade, subDomain, surface, status }) => ({ subject, grade, subDomain, surface, status }))(created.json()),
    { subject: "social-studies", grade: "K", subDomain: "civics", surface: "multiple_choice", status: "draft" },
  );
  const listed = await list("subject=social-studies&grade=K&subDomain=civics");
  assert.deepEqual(keysOf(listed.body), [`${M}.created.001`]);
  const bare = await post({ itemKey: `${M}.created.002`, schema: `${M}-CREATED@v1`, construct: "created" });
  assert.equal(bare.statusCode, 200, bare.body);
  assert.deepEqual([bare.json().subject, bare.json().grade, bare.json().subDomain, bare.json().surface], [null, null, null, null]);
  for (const [field, value] of [["subject", "basket-weaving"], ["grade", "13"], ["subDomain", "Civics!"], ["surface", "Tap Image"]]) {
    const refused = await post({ itemKey: `${M}.created.bad`, schema: `${M}-CREATED@v1`, construct: "created", [field]: value });
    assert.equal(refused.statusCode, 400, field);
    assert.deepEqual(refused.json(), { error: "invalid_item", field });
  }
});
