import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { attestationProblem } from "../../../../../../../../scripts/curriculum/attestation-rule.mjs";
import { TEACHING_STUDIOS } from "@aivo/lesson-shell/client";
import { REGISTERED_STUDIO_RENDERER_KEYS } from "@aivo/tutor-surface-protocol";
import { TEACHING_STUDIO_DOMAINS_BY_TUTOR, getTeachingStudioForSegment } from "./registry";

interface Row { tutor: string; model_kind: string; renderer_dispatch: string; authored_prepare: string; web_journey: string; native_journey: string }
const checklist = JSON.parse(readFileSync(resolve(__dirname, "../../../../../../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as { tutor_kind_count: number; studio_kind_attestation?: { reviewer: string }; journey_evidence: { web: unknown[]; native: unknown[] }; rows: Row[] };
const domainsOf = (tutor: string) => Object.entries(TEACHING_STUDIOS).filter(([, studio]) => studio.tutor === tutor).map(([domain]) => domain);

describe("studio kind checklist (web)", () => {
  it("matches the protocol renderer allowlist exactly", () => {
    expect(Object.keys(TEACHING_STUDIO_DOMAINS_BY_TUTOR).sort()).toEqual([...REGISTERED_STUDIO_RENDERER_KEYS].sort());
  });
  it("lists every tutor-kind membership once", () => {
    expect(checklist.rows).toHaveLength(checklist.tutor_kind_count);
    expect(new Set(checklist.rows.map((r) => `${r.tutor}:${r.model_kind}`)).size).toBe(checklist.rows.length);
  });
  it.each(checklist.rows.map((r) => [r.tutor, r.model_kind] as const))("%s %s renders with its own tutor's studio for every domain it owns", (tutor, kind) => {
    const studio = TEACHING_STUDIO_DOMAINS_BY_TUTOR[tutor as keyof typeof TEACHING_STUDIO_DOMAINS_BY_TUTOR];
    expect(studio, tutor).toBeTruthy();
    expect(studio.kinds).toContain(kind);
    const domains = domainsOf(tutor);
    expect(domains.length, tutor).toBeGreaterThan(0);
    for (const domain of domains) expect(getTeachingStudioForSegment({ domain, model: { kind } }), `${domain}/${kind}`).toBe(studio.Studio);
  });
  it("no journey column claims evidence nobody recorded", () => {
    // A journey value is "unverified" or the recorded attestation
    // (studio_kind_attestation.reviewer), a human approval and not a browser
    // or device run, in the one attestation form shared with the K12 bank
    // validator (scripts/curriculum/attestation-rule.mjs, O9).
    // "journey-tested" needs a run in journey_evidence, and none is recorded
    // (packages/lesson-shell/tests/studio-kind-checklist.test.ts).
    const attested = checklist.studio_kind_attestation?.reviewer;
    expect(attestationProblem(attested)).toBeNull();
    expect(checklist.journey_evidence).toEqual({ web: [], native: [] });
    for (const row of checklist.rows) {
      for (const value of [row.web_journey, row.native_journey]) expect(["unverified", attested]).toContain(value);
    }
  });
  it("authored_prepare carries only values the backend suites hold to their evidence", () => {
    // 'compose-tested' is asserted by packages/lesson-shell/tests/studio-kind-checklist.test.ts
    // and 'prepare-route-tested' by services/learning-svc/tests/studio-authored-only-prepare.integration.test.ts;
    // 'practice-route-tested' (a compiled, unscored studio-practice/v1 lesson the route
    // served) by services/learning-svc/tests/studio-practice-prepare.integration.test.ts;
    // each fails if the column claims more or less than it proves.
    for (const row of checklist.rows) expect(["unverified", "compose-tested", "prepare-route-tested", "practice-route-tested"]).toContain(row.authored_prepare);
    // Authored delivery is not a journey: a served studio still has no browser evidence here.
    expect(checklist.rows.some((row) => row.web_journey === "journey-tested" || row.native_journey === "journey-tested")).toBe(false);
  });
});
