/**
 * W-01 — the parent onboarding submit is BLOCKING.
 *
 * The page's flow decisions are extracted into the pure seam
 * (onboarding/assessment/submit-gate.ts) precisely so this can be pinned
 * deterministically: only an inspected SUCCESS envelope advances; a 422
 * INCOMPLETE routes back into the runner at the first missing section; a
 * parked sync (sync_failed) blocks with retry; sync_pending advances but is
 * labeled as still syncing — never as confirmed.
 */
import { describe, it, expect } from "vitest";
import type { Result } from "@/lib/contracts/types";
import { afterSubmitHref, decideAfterSubmit, stepForMissing, isLegacyDraft } from "../assessment/submit-gate";
import { ASSESSMENT_SECTIONS } from "@/lib/assessment/instrument";

const KEYS = ASSESSMENT_SECTIONS.map((s) => s.key);
const success = (syncStatus: string): Result<{ syncStatus?: string }> => ({
  status: "success",
  data: { syncStatus },
});

describe("decideAfterSubmit", () => {
  it("synced success advances as CONFIRMED", () => {
    const d = decideAfterSubmit(success("synced"), KEYS);
    expect(d).toEqual({ kind: "advance", syncStatus: "synced", syncing: false });
  });

  it("sync_pending success advances but stays labeled as syncing (honest, durable outbox)", () => {
    const d = decideAfterSubmit(success("sync_pending"), KEYS);
    expect(d).toEqual({ kind: "advance", syncStatus: "sync_pending", syncing: true });
  });

  it("submitted (no sync signal yet) advances, labeled unconfirmed", () => {
    const d = decideAfterSubmit(success("submitted"), KEYS);
    expect(d).toEqual({ kind: "advance", syncStatus: "submitted", syncing: true });
  });

  it("sync_failed BLOCKS — the flow must not advance past a parked sync", () => {
    expect(decideAfterSubmit(success("sync_failed"), KEYS)).toEqual({ kind: "blocked_sync_failed" });
  });

  it("422 INCOMPLETE routes back to the first missing section, never advances", () => {
    const missingSection = KEYS[2];
    const res: Result<{ syncStatus?: string }> = {
      status: "error",
      error: {
        code: "INCOMPLETE",
        message: "unanswered",
        // The submit route attaches missing[] beside the typed fields.
        ...( { missing: [`${missingSection}.q1`, `${KEYS[3]}.q2`] } as object),
      },
    };
    const d = decideAfterSubmit(res, KEYS);
    expect(d.kind).toBe("incomplete");
    if (d.kind === "incomplete") {
      expect(d.step).toBe(3); // 1-based index of KEYS[2]
      expect(d.missing).toHaveLength(2);
    }
  });

  it("any other error is an honest error state (does NOT advance)", () => {
    const d = decideAfterSubmit(
      { status: "error", error: { code: "NETWORK", message: "Network error" } },
      KEYS,
    );
    expect(d).toEqual({ kind: "error", code: "NETWORK" });
  });

  it("a success envelope with no data still never crashes and stays unconfirmed", () => {
    const d = decideAfterSubmit({ status: "success" } as Result<{ syncStatus?: string }>, KEYS);
    expect(d).toEqual({ kind: "advance", syncStatus: "submitted", syncing: true });
  });
});

describe("stepForMissing", () => {
  it("maps the first RESOLVABLE missing key to its 1-based step", () => {
    expect(stepForMissing([`${KEYS[1]}.x`], KEYS)).toBe(2);
    // Unknown section first → falls through to the next resolvable one.
    expect(stepForMissing(["ghost.q", `${KEYS[4]}.y`], KEYS)).toBe(5);
  });
  it("falls back to step 1 when nothing resolves (never a dead screen)", () => {
    expect(stepForMissing(["any_section"], KEYS)).toBe(1);
  });
});

describe("isLegacyDraft (instrument-version pinning)", () => {
  it("empty / missing drafts are NOT legacy → role instrument runs", () => {
    expect(isLegacyDraft(null)).toBe(false);
    expect(isLegacyDraft({})).toBe(false);
  });
  it("plain string/array answers = in-flight legacy draft → legacy runner keeps it", () => {
    expect(isLegacyDraft({ "communicationMode.mode": "verbal" })).toBe(true);
    expect(isLegacyDraft({ "diagnoses.list": ["ADHD"] })).toBe(true);
  });
  it("construct cells ({v,k}) = role instrument", () => {
    expect(isLegacyDraft({ "strengths.STR-01": { v: ["Patterns"] } })).toBe(false);
    expect(isLegacyDraft({ "attention.REG-01": { k: "not_observed" } })).toBe(false);
    // Mixed bags (legacy rehydrated into cells mid-migration) count as role.
    expect(isLegacyDraft({ a: "x", b: { v: "y" } })).toBe(false);
  });
});

describe("afterSubmitHref (the contributor step follows every parent assessment)", () => {
  it("opens the contributor step, never the setup home, when no caller asked for a return", () => {
    const href = afterSubmitHref("", "learner-1", "Mila Rose");
    expect(href).toBe("/onboarding/contributors?learnerId=learner-1&name=Mila%20Rose");
    expect(href).not.toContain("/onboarding/setup");
  });

  it("carries a name only when the page has a real one", () => {
    expect(afterSubmitHref("", "learner-1", "")).toBe("/onboarding/contributors?learnerId=learner-1");
  });

  it("encodes the learner id", () => {
    expect(afterSubmitHref("", "a/b c", "")).toBe("/onboarding/contributors?learnerId=a%2Fb%20c");
  });

  it("hands a settled caller back to its own returnTo", () => {
    expect(afterSubmitHref("/parent/home?tab=brain", "learner-1", "Mila")).toBe("/parent/home?tab=brain");
  });
});
