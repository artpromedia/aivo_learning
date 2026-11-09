/**
 * BK-F4 — the admin item-bank list query (services/domain-item-list.ts),
 * pure: page-size bounds, every filter's vocabulary, the grid `f=` grammar,
 * search, sort and the cursor. No database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOMAIN_ITEM_PAGE_SIZE_DEFAULT,
  DOMAIN_ITEM_PAGE_SIZE_MAX,
  DOMAIN_ITEM_SEARCH_MAX,
  containsPattern,
  decodeDomainItemCursor,
  domainItemCursors,
  domainItemQuerySignature,
  encodeDomainItemCursor,
  normalizeDomainItemGrade,
  parseDomainItemListQuery,
  type DomainItemListQuery,
} from "../src/services/domain-item-list.js";

const ok = (raw: Record<string, unknown>): DomainItemListQuery => {
  const r = parseDomainItemListQuery(raw);
  assert.ok(r.ok, JSON.stringify(r));
  return r.query;
};
const bad = (raw: Record<string, unknown>) => {
  const r = parseDomainItemListQuery(raw);
  assert.equal(r.ok, false, JSON.stringify(raw));
  return r as Extract<typeof r, { ok: false }>;
};

test("defaults: page size 50, first page, item-key order, no search, no filters", () => {
  assert.equal(DOMAIN_ITEM_PAGE_SIZE_DEFAULT, 50);
  assert.equal(DOMAIN_ITEM_PAGE_SIZE_MAX, 200);
  assert.deepEqual(ok({}), { pageSize: 50, offset: 0, sort: "itemKey:asc", search: null, filters: {} });
});

test("page size bounds: 1..200 accepted, above 200 clamped, anything else refused", () => {
  assert.equal(ok({ size: "1" }).pageSize, 1);
  assert.equal(ok({ size: "200" }).pageSize, 200);
  assert.equal(ok({ size: "201" }).pageSize, 200);
  assert.equal(ok({ size: "1000000" }).pageSize, 200);
  assert.equal(ok({ pageSize: "25" }).pageSize, 25, "pageSize is an alias");
  assert.equal(ok({ size: "25", pageSize: "25" }).pageSize, 25);
  for (const size of ["0", "-5", "2.5", "abc", "", "1e3", " 10"]) {
    assert.deepEqual(
      { field: bad({ size }).field, error: bad({ size }).error },
      { field: "size", error: "invalid_query" },
      `size=${JSON.stringify(size)}`,
    );
  }
  assert.equal(bad({ size: "10", pageSize: "20" }).reason, "size_and_pageSize_differ");
  assert.equal(bad({ size: ["10", "20"] }).reason, "repeated");
});

test("subject: any known spelling is stored canonical; unknown is a 400", () => {
  assert.equal(ok({ subject: "social_studies" }).filters.subject, "social-studies");
  assert.equal(ok({ subject: "life-skills" }).filters.subject, "life");
  assert.equal(ok({ subject: "Math" }).filters.subject, "math");
  assert.equal(bad({ subject: "basket-weaving" }).field, "subject");
});

test("grade: catalogue spellings, case-insensitive; unknown is a 400", () => {
  assert.equal(ok({ grade: "k" }).filters.grade, "K");
  assert.equal(ok({ grade: "pre-k" }).filters.grade, "PRE_K");
  assert.equal(ok({ grade: "PREK" }).filters.grade, "PRE_K");
  assert.equal(ok({ grade: "12" }).filters.grade, "12");
  assert.equal(ok({ grade: "adult" }).filters.grade, "ADULT");
  for (const grade of ["13", "0", "Grade 4", "04", "9-12"]) assert.equal(normalizeDomainItemGrade(grade), null, grade);
  assert.equal(bad({ grade: "13" }).field, "grade");
});

test("subDomain and surface: slugs only", () => {
  assert.equal(ok({ subDomain: "informational-text" }).filters.subDomain, "informational-text");
  assert.equal(ok({ surface: "multiple_choice" }).filters.surface, "multiple_choice");
  for (const subDomain of ["Informational Text", "a--b", "-x", "x".repeat(65), "x;drop"]) {
    assert.equal(bad({ subDomain }).field, "subDomain", subDomain);
  }
  for (const surface of ["Multiple Choice", "drag-sort", "_x", "x".repeat(65)]) assert.equal(bad({ surface }).field, "surface", surface);
});

test("review state (status): the four lifecycle states; an unknown one is a 400, not an empty list", () => {
  for (const status of ["draft", "in_review", "approved", "retired"]) assert.equal(ok({ status }).filters.status, status);
  assert.equal(bad({ status: "published" }).field, "status");
  // The console sends `?status=` for "all statuses": no filter.
  assert.equal(ok({ status: "" }).filters.status, undefined);
});

test("flagged: `true` filters, `false` / empty do not, anything else is a 400; schema is exact", () => {
  assert.equal(ok({ flagged: "true" }).filters.flagged, true);
  assert.equal(ok({ flagged: "false" }).filters.flagged, undefined);
  assert.equal(ok({ flagged: "" }).filters.flagged, undefined);
  assert.equal(bad({ flagged: "yes" }).field, "flagged");
  assert.equal(ok({ schema: "NOVA-WP@v1" }).filters.schema, "NOVA-WP@v1");
});

test("grid filters: f=field:eq:value for the same fields; unknown field or operator is a 400", () => {
  const q = ok({ f: ["subject:eq:sel", "grade:eq:4", "subDomain:eq:informational-text", "status:eq:approved", "surface:eq:tap_image", "schema:eq:CHR-SEQ@v1", "flagged:eq:true"] });
  assert.deepEqual(q.filters, {
    subject: "social",
    grade: "4",
    subDomain: "informational-text",
    status: "approved",
    surface: "tap_image",
    schema: "CHR-SEQ@v1",
    flagged: true,
  });
  assert.equal(ok({ f: "subject:eq:math" }).filters.subject, "math", "a single f is a string");
  assert.equal(bad({ f: "answerKey:eq:x" }).reason, "unknown_field");
  assert.equal(bad({ f: "grade:gt:4" }).reason, "unsupported_operator");
  assert.equal(bad({ f: "grade:eq:99" }).field, "grade");
  assert.equal(bad({ f: "nonsense" }).reason, "unknown_field");
});

test("one value per field: agreeing duplicates are fine, conflicting ones are a 400", () => {
  assert.equal(ok({ subject: "math", f: "subject:eq:mathematics" }).filters.subject, "math");
  assert.equal(bad({ subject: "math", f: "subject:eq:science" }).reason, "conflicting_values");
  assert.equal(bad({ f: ["grade:eq:3", "grade:eq:4"] }).reason, "conflicting_values");
  assert.equal(bad({ status: ["draft", "approved"] }).reason, "repeated");
});

test("search: trimmed, empty is none, at most 200 characters, `q` or `search`", () => {
  assert.equal(ok({ q: "  nova.wp  " }).search, "nova.wp");
  assert.equal(ok({ search: "chr" }).search, "chr");
  assert.equal(ok({ q: "   " }).search, null);
  assert.equal(ok({ q: "x".repeat(DOMAIN_ITEM_SEARCH_MAX) }).search?.length, 200);
  assert.equal(bad({ q: "x".repeat(DOMAIN_ITEM_SEARCH_MAX + 1) }).reason, "too_long");
  assert.equal(bad({ q: "a", search: "b" }).reason, "q_and_search_differ");
  // wildcards match literally
  assert.equal(containsPattern("50%_off\\"), "%50\\%\\_off\\\\%");
});

test("sort: the four total orders; a bare column is ascending; anything else is a 400", () => {
  for (const sort of ["itemKey:asc", "itemKey:desc", "createdAt:asc", "createdAt:desc"]) assert.equal(ok({ sort }).sort, sort);
  assert.equal(ok({ sort: "createdAt" }).sort, "createdAt:asc");
  assert.equal(ok({ sort: "" }).sort, "itemKey:asc");
  for (const sort of ["answerKey:asc", "itemKey:sideways", "payload"]) assert.equal(bad({ sort }).field, "sort", sort);
});

test("cursor: round-trips its offset, and is refused when malformed or minted for another query", () => {
  const q = ok({ subject: "math", q: "nova" });
  const sig = domainItemQuerySignature(q);
  const cursor = encodeDomainItemCursor(100, sig);
  assert.equal(decodeDomainItemCursor(cursor, sig), 100);
  assert.equal(ok({ subject: "math", q: "nova", cursor }).offset, 100);
  // the same cursor under another filter, search or sort is foreign
  for (const other of [{ subject: "science", q: "nova" }, { subject: "math" }, { subject: "math", q: "nova", sort: "createdAt:asc" }]) {
    const r = bad({ ...other, cursor });
    assert.deepEqual([r.error, r.field], ["invalid_cursor", "cursor"]);
  }
  assert.equal(bad({ cursor: "not-a-cursor" }).error, "invalid_cursor");
  assert.equal(bad({ cursor: encodeDomainItemCursor(-1, domainItemQuerySignature(ok({}))) }).error, "invalid_cursor");
  // the page size is not part of the signature: a client may change it mid-browse
  assert.equal(ok({ subject: "math", q: "nova", cursor, size: "10" }).offset, 100);
});

test("envelope cursors: none past the ends; prev steps back one page, never below the start", () => {
  const first = ok({ size: "50" });
  assert.deepEqual(domainItemCursors(first, 50, 50), { nextCursor: null, prevCursor: null });
  const firstOf120 = domainItemCursors(first, 50, 120);
  assert.equal(decodeDomainItemCursor(firstOf120.nextCursor!, domainItemQuerySignature(first)), 50);
  assert.equal(firstOf120.prevCursor, null);
  const third = { ...first, offset: 100 };
  const last = domainItemCursors(third, 20, 120);
  assert.equal(last.nextCursor, null);
  assert.equal(decodeDomainItemCursor(last.prevCursor!, domainItemQuerySignature(first)), 50);
  const odd = domainItemCursors({ ...first, offset: 30 }, 50, 120);
  assert.equal(decodeDomainItemCursor(odd.prevCursor!, domainItemQuerySignature(first)), 0);
});
