import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveDeepRoute } from "../routeParity.ts";
import { resolveNotificationRouting } from "../notificationDestination.ts";

test("real recommendation push query targets parent suggestion detail with learner context", () => {
  const r = resolveDeepRoute("parent", ["parent", "learners", "learner-1"], { query: { recommendation: "rec_1-a" } });
  assert.equal(r?.status, "match");
  assert.equal(r?.intent.screen, "parent-suggestion-detail");
  assert.equal(r?.intent.learnerContext, "learner-1");
  assert.equal(r?.intent.query.recommendation, "rec_1-a");
});
test("absent and invalid query ids preserve original LearnerDetail destination", () => {
  for (const id of [undefined, "", "bad/id", "x".repeat(129), "<script>", "a b"]) {
    const r = resolveDeepRoute("parent", ["parent", "learners", "learner-1"], { query: id === undefined ? {} : { recommendation: id } });
    assert.equal(r?.intent.screen, "learner-detail");
  }
});
test("query destination is parent-only", () => {
  assert.equal(resolveDeepRoute("teacher", ["parent", "learners", "learner-1"], { query: { recommendation: "rec-1" } })?.status, "wrong_role");
});
test("notification routing carries the real suggestion and its own learner", () => {
  const r = resolveNotificationRouting("parent", { v: 1, kind: "learner", path: "/parent/learners/learner-2?recommendation=rec-1", learnerId: "learner-2", resourceId: "learner-2" });
  assert.equal(r.status, "match");
  if (r.status !== "match") return;
  assert.equal(r.intent.screen, "parent-suggestion-detail");
  assert.equal(r.intent.params.learnerId, "learner-2");
  assert.equal(r.intent.query.recommendation, "rec-1");
});
test("invalid suggestion notification preserves learner destination", () => {
  const r = resolveNotificationRouting("parent", { v: 1, kind: "learner", path: "/parent/learners/learner-1?recommendation=bad%2Fid", learnerId: "learner-1", resourceId: "learner-1" });
  assert.equal(r.status, "match");
  if (r.status === "match") assert.equal(r.intent.screen, "learner-detail");
});

test("all new screen translation keys exist and all ten catalogs have the same key set for them", () => {
  const leaves = (value: unknown, prefix = ""): string[] => typeof value === "string" ? [prefix] : Object.entries(value as object).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
  const load = (locale: string) => {
    const catalog = JSON.parse(readFileSync(new URL(`../../../web/messages/${locale}.json`, import.meta.url), "utf8"));
    return { mobile: { pages: { parentSuggestions: catalog.mobile.pages.parentSuggestions } }, demo: { adaptiveApprovals: catalog.demo.adaptiveApprovals } };
  };
  const english = load("en");
  const keys = new Set(Object.keys(english.mobile.pages.parentSuggestions));
  for (const file of ["ParentSuggestions.tsx", "ParentSuggestionDetail.tsx"]) {
    const source = readFileSync(new URL(`../screens/${file}`, import.meta.url), "utf8");
    for (const match of source.matchAll(/\bt\("([A-Za-z]+)"/g)) assert.ok(keys.has(match[1]), match[1]);
  }
  for (const key of ["loading", "empty", "offline", "unavailable", "notConfigured", "denied", "notFound", "elsewhere", "stale", "school", "notAllowed", "failed", "unknownAck", "expired", "iep", "applied", "applyFailed", "approved", "amended", "declined", "saving", "approve", "amend", "decline", "notNow"]) assert.ok(keys.has(key), key);
  for (const locale of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) assert.deepEqual(leaves(load(locale)).sort(), leaves(english).sort(), locale);
});
