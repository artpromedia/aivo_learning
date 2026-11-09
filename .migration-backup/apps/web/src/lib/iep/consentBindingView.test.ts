/**
 * D01 §3 / C07 — the binding view is a pure translation of the server's
 * `binding` verdict: it never re-derives staleness from ids and never shows a
 * number the server did not send.
 */
import { describe, it, expect } from "vitest";
import { consentBindingView, mergeConsentRow, refusalWarrantsReread, tagConsentsWithLearner, CONSENT_DECISION_REFUSAL_CODES, type ConsentBindingLike } from "./consentBindingView";

const bound = (over: Partial<NonNullable<Parameters<typeof consentBindingView>[0]["binding"]>> = {}) => ({
  planId: "p1",
  versionId: "v7",
  versionNumber: 7,
  activeVersionId: "v7",
  activeVersionNumber: 7,
  state: "waiting" as const,
  ...over,
});

describe("consentBindingView", () => {
  it("waiting: the base version number is the server's, and only the server's", () => {
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: bound() })).toEqual({ kind: "waiting", baseVersionNumber: 7 });
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: bound({ versionNumber: null }) })).toEqual({
      kind: "waiting",
      baseVersionNumber: null,
    });
  });

  it("stale: carries the base and the plan's current version numbers as the server sent them", () => {
    expect(
      consentBindingView({ planId: "p1", versionId: "v7", binding: bound({ state: "stale", activeVersionId: "v9", activeVersionNumber: 9 }) }),
    ).toEqual({ kind: "stale", baseVersionNumber: 7, activeVersionNumber: 9 });
    // Content drift in place: same id, still stale — the server said so.
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: bound({ state: "stale" }) })).toEqual({
      kind: "stale",
      baseVersionNumber: 7,
      activeVersionNumber: 7,
    });
  });

  it("unreadable: binding null on a row that names a plan, version or change — nothing is guessed from those ids", () => {
    // `reference` is the server's own classification (iep-svc `resolveConsentBindings`):
    // a plan / version it could not resolve is `invalid` (a grant AND a decline are refused
    // with 409 CONSENT_REFERENCE_INVALID until the team corrects it); a row that only names
    // a change binds nothing (`none`) and is decidable on its verbatim text.
    expect(consentBindingView({ planId: "p-foreign", versionId: "v-foreign", binding: null })).toEqual({ kind: "unreadable", reference: "invalid" });
    expect(consentBindingView({ planId: "p1", versionId: null, binding: null })).toEqual({ kind: "unreadable", reference: "invalid" });
    // A plan-less row naming a version is a reference the schema no longer admits — invalid, not bare.
    expect(consentBindingView({ planId: null, versionId: "v-x", binding: null })).toEqual({ kind: "unreadable", reference: "invalid" });
    expect(consentBindingView({ planId: null, versionId: null, linkedRecommendationId: "r1", binding: null })).toEqual({ kind: "unreadable", reference: "none" });
  });

  it("none: a plan-less consent (records release), nothing outstanding, or a service older than the field", () => {
    expect(consentBindingView({ planId: null, versionId: null, binding: null })).toEqual({ kind: "none" });
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: bound({ state: null }) })).toEqual({ kind: "none" });
    expect(consentBindingView({ planId: "p1", versionId: "v7" })).toEqual({ kind: "none" });
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: undefined })).toEqual({ kind: "none" });
  });

  it("never reports stale from an id mismatch the server did not call stale", () => {
    // activeVersionId ≠ versionId but state says waiting (e.g. a newer draft that is not active yet).
    expect(consentBindingView({ planId: "p1", versionId: "v7", binding: bound({ activeVersionId: "v6", activeVersionNumber: 6 }) })).toEqual({
      kind: "waiting",
      baseVersionNumber: 7,
    });
  });
});

describe("refusalWarrantsReread", () => {
  it("re-reads after a refusal that changed the row's standing; a 403 denial changes nothing", () => {
    expect(refusalWarrantsReread("CONSENT_BINDING_STALE")).toBe(true);
    expect(refusalWarrantsReread("CONSENT_REFERENCE_INVALID")).toBe(true);
    expect(refusalWarrantsReread("already_decided")).toBe(true);
    expect(refusalWarrantsReread("not_granted")).toBe(true);
    expect(refusalWarrantsReread("CONSENT_DECISION_DENIED")).toBe(false);
    expect(refusalWarrantsReread("SVC_403")).toBe(false);
    expect(refusalWarrantsReread("SERVICE_UNREACHABLE")).toBe(false);
    expect(refusalWarrantsReread(undefined)).toBe(false);
  });

  it("lists exactly the C07 consent refusal codes", () => {
    expect([...CONSENT_DECISION_REFUSAL_CODES]).toEqual(["CONSENT_DECISION_DENIED", "CONSENT_BINDING_STALE", "CONSENT_REFERENCE_INVALID"]);
  });
});

describe("mergeConsentRow — a decision / revoke response applied over the row on screen (shared with mobile)", () => {
  type Row = { id: string; state: string; binding?: ConsentBindingLike | null; boundChange?: unknown };
  const read: Row = { id: "c1", state: "pending", binding: bound(), boundChange: { title: "Reading fluency goal" } };

  it("takes the response row whole when it carries both fields", () => {
    const response: Row = { id: "c1", state: "granted", binding: bound({ state: null }), boundChange: null };
    expect(mergeConsentRow(read, response)).toEqual(response);
  });

  it("keeps a READ `binding` / `boundChange` only when the response OMITS the field (older service)", () => {
    const older: Row = { id: "c1", state: "granted" };
    expect(mergeConsentRow(read, older)).toEqual({ id: "c1", state: "granted", binding: bound(), boundChange: read.boundChange });
  });

  it("honours a server-sent null as-is — it is a verdict, not an omission", () => {
    const response: Row = { id: "c1", state: "granted", binding: null, boundChange: null };
    expect(mergeConsentRow(read, response)).toEqual(response);
  });

  it("never mutates the response or the row it was read with", () => {
    const older: Row = { id: "c1", state: "granted" };
    const merged = mergeConsentRow(read, older);
    expect(older).toEqual({ id: "c1", state: "granted" });
    expect(read.state).toBe("pending");
    expect(merged).not.toBe(older);
  });
});

describe("tagConsentsWithLearner — a consent list carries the learner it was read FOR (shared with mobile, D01 fix round 4)", () => {
  it("tags a success envelope with the request's learner and keeps the rows", () => {
    const result = { status: "success" as const, data: [{ id: "c-A" }] };
    expect(tagConsentsWithLearner("L1", result)).toEqual({ status: "success", data: { learnerId: "L1", rows: [{ id: "c-A" }] } });
    // A success with no body is an empty list for that learner, never a missing tag.
    expect(tagConsentsWithLearner("L1", { status: "success" as const })).toEqual({ status: "success", data: { learnerId: "L1", rows: [] } });
  });

  it("passes loading / error envelopes through untouched and never invents rows for them", () => {
    expect(tagConsentsWithLearner("L1", { status: "loading" as const })).toEqual({ status: "loading" });
    const error = { status: "error" as const, error: { code: "CONSENT_DECISION_DENIED", message: "no", ref: "AIVO-IEP-CANONICAL-403" } };
    expect(tagConsentsWithLearner("L1", error)).toEqual(error);
    expect(tagConsentsWithLearner("L1", error)).not.toHaveProperty("data");
  });

  it("never mutates the envelope it was given", () => {
    const result = { status: "success" as const, data: [{ id: "c-A" }] };
    const tagged = tagConsentsWithLearner("L1", result);
    expect(result).toEqual({ status: "success", data: [{ id: "c-A" }] });
    expect(tagged.data!.rows).toBe(result.data);
  });
});
