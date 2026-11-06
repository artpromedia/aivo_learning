/**
 * BK-F2 — paging, filters and search for the adult skill lists (pure).
 *
 * Pins the query contract (limit clamp, 422 codes, grade and subject
 * spellings, comma lists) and the per-domain tile list: each filter, search
 * by label / framework code / id, both sorts, page bounds with cursors that
 * neither repeat nor skip, and groups that ignore `state` so "X of Y" is
 * stable under a state chip.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSkillCatalogue, type SkillCatalogue } from "../src/services/skill-catalogue.js";
import {
  clampListLimit,
  decodeEvidenceCursor,
  encodeCursor,
  normalizeGradeToken,
  pageTiles,
  parseSkillListQuery,
  type ListableTile,
  type SkillListQuery,
} from "../src/services/skill-list-query.js";

const CATALOGUE: SkillCatalogue = createSkillCatalogue([
  { id: "aivo.reading.3.main-idea", label: "Find the main idea", subject: "reading", subDomain: "comprehension", gradeBand: "3", frameworkRefs: [{ framework: "CCSS-ELA", code: "RI.3.2" }] },
  { id: "aivo.reading.3.context-clues", label: "Use context clues", subject: "reading", subDomain: "vocabulary", gradeBand: "3", frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.4a" }] },
  { id: "aivo.reading.4.theme", label: "Determine a theme", subject: "reading", subDomain: "comprehension", gradeBand: "4", frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.4.2" }] },
  { id: "aivo.writing.3.paragraph", label: "Write a paragraph", subject: "writing", subDomain: "composition", gradeBand: "3", frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2" }] },
  { id: "aivo.writing.3.opinion", label: "State an opinion", subject: "writing", subDomain: "composition", gradeBand: "3", frameworkRefs: [] },
  { id: "aivo.reading.3.fluency", label: "Read aloud smoothly", subject: "reading", subDomain: "fluency", gradeBand: "3", frameworkRefs: [] },
]);

function tile(skillId: string, state: string, lastAt: string, standardCode: string | null = null): ListableTile {
  return { skillId, standardCode, state, lastAt, ...CATALOGUE.fieldsFor(skillId) };
}

// Sage's domain (subject key "reading"): five catalogue skills (one recorded
// in seed casing) and one skill the catalogue does not know.
const TILES: ListableTile[] = [
  tile("aivo.reading.3.main-idea", "mastered_independent", "2026-10-10T10:00:00.000Z", "RI.3.2"),
  tile("AIVO-reading.3.context-clues", "emerging", "2026-10-12T10:00:00.000Z", "L.3.4a"),
  tile("aivo.reading.4.theme", "mastered_with_support", "2026-10-11T10:00:00.000Z", "RL.4.2"),
  tile("aivo.writing.3.paragraph", "mastered_independent", "2026-10-09T10:00:00.000Z", "W.3.2"),
  tile("aivo.writing.3.opinion", "emerging", "2026-10-13T10:00:00.000Z"),
  tile("sage.legacy.spelling", "emerging", "2026-10-08T10:00:00.000Z", "AIVO.ELA.3.9"),
];
const CTX = { domainSubjectKey: "reading", tutorKey: "sage", catalogue: CATALOGUE };

function q(raw: Record<string, unknown>): SkillListQuery {
  const parsed = parseSkillListQuery(raw, { withSort: true });
  assert.ok(parsed.ok, JSON.stringify(parsed));
  return parsed.value;
}

function page(raw: Record<string, unknown>) {
  const res = pageTiles(TILES, q(raw), CTX);
  assert.ok(res.ok, JSON.stringify(res));
  return res.value;
}

test("limit: absent, 0 or junk → 50; clamped to [1, 200] — the route's pre-BK-F2 rule", () => {
  assert.equal(clampListLimit(undefined), 50);
  assert.equal(clampListLimit(""), 50);
  assert.equal(clampListLimit("abc"), 50);
  assert.equal(clampListLimit("0"), 50); // `Number("0") || 50` before BK-F2
  assert.equal(clampListLimit("-4"), 1);
  assert.equal(clampListLimit("1"), 1);
  assert.equal(clampListLimit("200"), 200);
  assert.equal(clampListLimit("201"), 200);
  assert.equal(clampListLimit("1000"), 200);
  assert.equal(clampListLimit("7.9"), 7);
});

test("new filters reject malformed values with a typed code; subject accepts any spelling", () => {
  const code = (raw: Record<string, unknown>) => {
    const r = parseSkillListQuery(raw, { withSort: true });
    return r.ok ? "ok" : r.code;
  };
  assert.equal(code({ state: "mastered" }), "invalid_state");
  assert.equal(code({ grade: "13" }), "invalid_grade");
  assert.equal(code({ grade: "first" }), "invalid_grade");
  assert.equal(code({ subDomain: "Not a token!" }), "invalid_subDomain");
  assert.equal(code({ q: "x".repeat(201) }), "invalid_q");
  assert.equal(code({ sort: "random" }), "invalid_sort");
  assert.equal(code({ cursor: "x".repeat(1025) }), "invalid_cursor");
  assert.equal(code({ state: Array.from({ length: 33 }, (_, i) => `s${i}`).join(",") }), "invalid_state");
  assert.equal(code({ subject: "anything at all" }), "ok");
  assert.equal(code({ q: "x".repeat(200) }), "ok");
});

test("grade spellings fold to the catalogue's grade bands; comma lists are de-duplicated", () => {
  assert.equal(normalizeGradeToken("k"), "K");
  assert.equal(normalizeGradeToken("Pre-K"), "PRE_K");
  assert.equal(normalizeGradeToken("prek"), "PRE_K");
  assert.equal(normalizeGradeToken("PK"), "PRE_K");
  assert.equal(normalizeGradeToken("grade 3"), "3");
  assert.equal(normalizeGradeToken("03"), "3");
  assert.equal(normalizeGradeToken("adult"), "ADULT");
  assert.equal(normalizeGradeToken("0"), null);
  const parsed = q({ grade: "3, 3,K", state: "EMERGING,emerging" });
  assert.deepEqual(parsed.filters.grade, ["3", "K"]);
  assert.deepEqual(parsed.filters.state, ["emerging"]);
});

test("subject spellings canonicalize; the old row key always stays a match", () => {
  const parsed = q({ subject: "ela,Life Skills,history" });
  assert.deepEqual(parsed.filters.subject, ["reading", "life", "social-studies"]);
  for (const key of ["reading", "life-skills", "social-studies"]) {
    assert.ok(parsed.subjectRowKeys!.includes(key), `${key} in ${parsed.subjectRowKeys}`);
  }
  const unknown = q({ subject: "Underwater Basket Weaving" });
  assert.deepEqual(unknown.filters.subject, ["underwater-basket-weaving"]);
  assert.deepEqual(unknown.subjectRowKeys, ["underwater-basket-weaving"]);
});

test("evidence cursor: round-trips; anything else is rejected", () => {
  const id = "5a0c2f7e-1b3d-4e6f-8a9b-0c1d2e3f4a5b";
  const raw = encodeCursor({ t: "2026-10-10T10:00:00.123Z", id });
  assert.deepEqual(decodeEvidenceCursor(raw), { t: "2026-10-10T10:00:00.123Z", id });
  assert.equal(decodeEvidenceCursor("not-base64-json"), null);
  assert.equal(decodeEvidenceCursor(encodeCursor({ t: "yesterday", id })), null);
  assert.equal(decodeEvidenceCursor(encodeCursor({ t: "2026-10-10T10:00:00.123Z", id: "1; drop table" })), null);
});

test("default sort groups by sub-domain then label; unknown skills last", () => {
  const all = page({});
  assert.deepEqual(all.items.map((t) => t.skillId), [
    "aivo.writing.3.opinion", // composition · State an opinion
    "aivo.writing.3.paragraph", // composition · Write a paragraph
    "aivo.reading.4.theme", // comprehension · Determine a theme
    "aivo.reading.3.main-idea", // comprehension · Find the main idea
    "AIVO-reading.3.context-clues", // vocabulary · Use context clues
    "sage.legacy.spelling", // not in the catalogue
  ]);
  assert.equal(all.matched, 6);
  assert.equal(all.nextCursor, null);
});

test("sort=recent is the detail's order (newest evidence first)", () => {
  const recent = page({ sort: "recent" });
  assert.deepEqual(recent.items.map((t) => t.lastAt), [...TILES.map((t) => t.lastAt!)].sort().reverse());
});

test("paging: every limit walks every tile exactly once and the last page has no cursor", () => {
  for (const limit of [1, 2, 4, 6, 200]) {
    for (const sort of ["subdomain", "recent"]) {
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const p = page({ limit, sort, ...(cursor ? { cursor } : {}) });
        assert.ok(p.items.length <= limit);
        seen.push(...p.items.map((t) => t.skillId));
        cursor = p.nextCursor;
        pages += 1;
        assert.ok(pages <= 10, "paging terminates");
      } while (cursor);
      assert.equal(seen.length, TILES.length, `limit ${limit} ${sort}`);
      assert.equal(new Set(seen).size, TILES.length, `no repeats at limit ${limit} ${sort}`);
      assert.equal(pages, Math.ceil(TILES.length / limit));
    }
  }
});

test("a cursor from the other sort, or a garbage cursor, is invalid_cursor", () => {
  const first = page({ limit: 2 });
  assert.ok(first.nextCursor);
  const other = pageTiles(TILES, q({ limit: 2, sort: "recent", cursor: first.nextCursor }), CTX);
  assert.deepEqual(other, { ok: false, code: "invalid_cursor" });
  const junk = pageTiles(TILES, q({ cursor: "abc" }), CTX);
  assert.deepEqual(junk, { ok: false, code: "invalid_cursor" });
});

test("subject: a catalogue skill answers to its own subject; an unknown skill to its domain", () => {
  assert.deepEqual(
    page({ subject: "writing" }).items.map((t) => t.skillId).sort(),
    ["aivo.writing.3.opinion", "aivo.writing.3.paragraph"],
  );
  // Reading = the reading catalogue skills + the unknown skill recorded under Sage's "reading" key.
  assert.deepEqual(
    page({ subject: "reading" }).items.map((t) => t.skillId).sort(),
    ["AIVO-reading.3.context-clues", "aivo.reading.3.main-idea", "aivo.reading.4.theme", "sage.legacy.spelling"].sort(),
  );
  assert.equal(page({ subject: "math" }).matched, 0);
});

test("subDomain, grade and state filter on the catalogue fields and the tile state", () => {
  assert.deepEqual(page({ subDomain: "comprehension" }).items.map((t) => t.label), ["Determine a theme", "Find the main idea"]);
  assert.deepEqual(page({ subDomain: "composition,vocabulary" }).matched, 3);
  assert.deepEqual(page({ grade: "4" }).items.map((t) => t.skillId), ["aivo.reading.4.theme"]);
  assert.equal(page({ grade: "3" }).matched, 4); // the unknown skill has no grade, so it never matches a grade
  assert.deepEqual(page({ state: "mastered_independent" }).items.map((t) => t.skillId).sort(), ["aivo.reading.3.main-idea", "aivo.writing.3.paragraph"]);
  assert.equal(page({ state: "emerging", grade: "3", subject: "writing" }).matched, 1);
});

test("search matches the label, a framework code, the standard code or the skill id — case-insensitive", () => {
  assert.deepEqual(page({ q: "MAIN idea" }).items.map((t) => t.skillId), ["aivo.reading.3.main-idea"]);
  assert.deepEqual(page({ q: "rl.4" }).items.map((t) => t.skillId), ["aivo.reading.4.theme"]); // framework code
  assert.deepEqual(page({ q: "AIVO.ELA.3.9" }).items.map((t) => t.skillId), ["sage.legacy.spelling"]); // standardCode of an unknown skill
  assert.deepEqual(page({ q: "context-clues" }).items.map((t) => t.skillId), ["AIVO-reading.3.context-clues"]); // id
  assert.equal(page({ q: "nothing like this" }).matched, 0);
});

test("groups count every filter except state, per sub-domain, with the catalogue's own denominator", () => {
  const all = page({ state: "mastered_independent" });
  assert.equal(all.matched, 2);
  const comprehension = all.groups.find((g) => g.subDomain === "comprehension")!;
  assert.equal(comprehension.skills, 2); // state chip does not shrink the group
  assert.equal(comprehension.byState.mastered_independent, 1);
  assert.equal(comprehension.byState.mastered_with_support, 1);
  assert.equal(comprehension.catalogueSkills, 2);
  const fluency = all.groups.find((g) => g.subDomain === "fluency");
  assert.equal(fluency, undefined); // no evidence → no group (the catalogue count lives on groups with evidence)
  const unknown = all.groups[all.groups.length - 1]!;
  assert.equal(unknown.subDomain, null);
  assert.equal(unknown.catalogueSkills, null);
  // Grade narrows both the list and the denominator.
  const g3 = page({ grade: "3" }).groups.find((g) => g.subDomain === "comprehension")!;
  assert.equal(g3.skills, 1);
  assert.equal(g3.catalogueSkills, 1);
  // Subject narrows the denominator to that subject (Sage spans two).
  const writing = page({ subject: "writing" }).groups;
  assert.deepEqual(writing.map((g) => [g.subDomain, g.skills, g.catalogueSkills]), [["composition", 2, 2]]);
});
