// @vitest-environment jsdom
/**
 * D03 §2 (A08) — the amendment-decision matrix itself, and the honesty rules
 * that keep it from over-claiming:
 *
 *   - the exact change renders from the consent wire's own `boundChange`
 *     (iep-svc routes/consents.ts `attachBoundChanges`, the family's one
 *     authorized read of the bound recommendation): its title, each patch's
 *     own from → to values under the canonical field label, rationale,
 *     impact, evidence count, origin, state and base version number;
 *   - `waiting` / `applied` derive from `boundChange.state`, and "plan
 *     changed" from `boundChange.baseVersionId` against the overview's
 *     active version — an expired or withdrawn recommendation names the next
 *     authorized action instead of being dressed up as a consent state;
 *   - `boundChange` null (and `undefined`, from an older service) keeps the
 *     honest fallback: no title, no diff, no proposer, and a plain statement
 *     that the record is not openable here — never a "load failed" panel for
 *     a read this surface does not make;
 *   - `failed` ("Apply failed") is never derived on ANY surface, because no
 *     read exposes a failed apply/saga state;
 *   - a terminal consent decision outranks a version complaint, and an
 *     applied amendment outranks staleness.
 *
 * next-intl is the REAL translator over messages/en.json, set to throw on a
 * missing key or a bad ICU string, so what renders here is what renders in
 * production for `en` (including the evidence-count plural).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BoundChangeWire, ConsentWire, RecommendationDetailWire } from "@/lib/api/iepCanonical";

vi.mock("next-intl", async () => {
  const actual = await vi.importActual<typeof import("next-intl")>("next-intl");
  const messages = (await import("../../../messages/en.json")).default;
  return {
    useTranslations: (ns?: string) =>
      actual.createTranslator({
        locale: "en",
        messages: messages as never,
        namespace: ns as never,
        onError: (error) => {
          throw error;
        },
        getMessageFallback: ({ namespace, key }) => {
          throw new Error(`Missing i18n key: ${namespace}.${key}`);
        },
      }),
  };
});

import { AmendmentChangeCard, deriveAmendmentDecision, patchChangeRows } from "./AmendmentChangeCard";

/** Real `sped_consents.linked_recommendation_id` shape: a uuid, as iep-svc requires. */
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";

const consent = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c1",
  learnerId: "l1",
  planId: "p1",
  versionId: "v1",
  linkedRecommendationId: REC_ID,
  kind: "amendment",
  state: "pending",
  consentText: "I agree to raise the reading-fluency target.",
  requestedAt: "2026-09-01T00:00:00.000Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  ...over,
});

const ACTIVE = { id: "v1", versionNumber: 3 };

/** `ConsentWire.boundChange` as the consent routes serialize it: the recommendation's own fields, patches unchanged. */
const bound = (over: Partial<BoundChangeWire> = {}): BoundChangeWire => ({
  recommendationId: REC_ID,
  title: "Raise the reading-fluency target",
  rationale: "Three probes show the current target is met.",
  origin: "team_member",
  state: "in_review",
  materiality: "material",
  impact: "A higher weekly fluency target and a seat near the front.",
  baseVersionId: "v1",
  baseVersionNumber: 3,
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "80 words per minute" },
      to: { targetStatement: "90 words per minute" },
    },
    {
      kind: "add_accommodation",
      accommodation: {
        name: "Preferential seating",
        description: "Seat near the front of the room.",
        context: ["instruction"],
        settings: ["general education classroom"],
        evidence: [],
      },
    },
  ],
  evidenceCount: 2,
  createdAt: "2026-08-15T12:00:00.000Z",
  ...over,
});

/** Every `sped_recommendations.state` the wire declares. */
const REC_STATES: RecommendationDetailWire["state"][] = ["open", "in_review", "decided", "applied", "expired", "withdrawn"];
const CONSENT_STATES: ConsentWire["state"][] = ["pending", "granted", "declined", "revoked", "expired"];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(props: Partial<React.ComponentProps<typeof AmendmentChangeCard>> = {}) {
  act(() => {
    root.render(<AmendmentChangeCard consent={consent({})} activeVersion={ACTIVE} learnerName="Jordan Mills" {...props} />);
  });
  return container.querySelector("[data-amendment-decision]")!;
}

describe("AmendmentChangeCard — terminal consent states", () => {
  it.each([
    ["declined", "Consent declined", "Nothing was applied. The team would have to propose the change again."],
    ["revoked", "Consent revoked", "Nothing will be applied. The team would have to request your consent again."],
    ["expired", "Request expired", "Ask the team to send the request again if the change is still proposed."],
  ] as const)("renders %s with its glyph, label and next authorized action", (state, label, next) => {
    // Stale on purpose: a terminal decision is reported as itself, not as a
    // version problem the guardian could act on.
    const card = render({ consent: consent({ state, versionId: "v-old" }) });
    expect(card.getAttribute("data-amendment-decision")).toBe(state);
    expect(card.textContent).toContain(label);
    expect(card.textContent).toContain(`Next: ${next}`);
    expect(card.textContent).not.toContain("Plan changed");
    // Glyph + text + colour, never colour alone.
    const pill = card.querySelector("span[style]")!;
    expect(pill.textContent).toContain(label);
    expect(pill.querySelector('[aria-hidden="true"]')!.textContent).toBeTruthy();
  });

  it("offers Refresh only on the stale state", () => {
    const onRefresh = vi.fn();
    render({ consent: consent({ state: "pending", versionId: "v-old" }), onRefresh });
    const refresh = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Refresh"));
    expect(refresh).toBeDefined();
    act(() => refresh!.click());
    expect(onRefresh).toHaveBeenCalledTimes(1);

    render({ consent: consent({ state: "pending", versionId: "v1" }), onRefresh });
    expect(Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Refresh"))).toBeUndefined();
  });
});

describe("AmendmentChangeCard — the exact change, from the consent wire's boundChange", () => {
  it("renders the title, each patch's own from → to rows, rationale, impact, evidence count, origin and state", () => {
    const card = render({ consent: consent({ boundChange: bound() }) });
    expect(card.getAttribute("data-amendment-change")).toBe("bound");
    expect(card.textContent).toContain("Proposed change");
    expect(card.textContent).toContain("Raise the reading-fluency target");
    // `boundChange.patches[0]` (update_goal_target) — the patch's OWN from/to
    // under the canonical field label, via editorSpecFor/readValue.
    expect(card.textContent).toContain("Target statement: 80 words per minute → 90 words per minute");
    // `boundChange.patches[1]` (add_accommodation) — a new value, not a change away from nothing.
    expect(card.textContent).toContain("Accommodation: New: Preferential seating");
    expect(card.textContent).toContain("Description: New: Seat near the front of the room.");
    expect(card.textContent).toContain("Three probes show the current target is met.");
    expect(card.textContent).toContain("A higher weekly fluency target and a seat near the front.");
    // `boundChange.evidenceCount` — the count is the claim; the citations are not on the wire.
    expect(card.textContent).toContain("2 cited sources");
    // `boundChange.origin` → the responsible source.
    expect(card.textContent).toContain("Proposed by");
    expect(card.textContent).toContain("A member of the school team");
    expect(card.textContent).not.toContain("Not recorded in what this page can read");
    // `boundChange.state` → where the record says it stands.
    expect(card.textContent).toContain("Where it stands");
    expect(card.textContent).toContain("Under review by the team");
    expect(card.querySelector("[data-amendment-change-state]")!.getAttribute("data-amendment-change-state")).toBe("in_review");
    // The binding rows from the consent row itself still render.
    expect(card.textContent).toContain("Jordan Mills");
    expect(card.textContent).toContain(`Recommendation ${REC_ID.slice(0, 8)}`);
    expect(card.textContent).toContain("Version 3 — the plan's current version");
    expect(card.textContent).toContain("Your consent authorizes only this change on version 3.");
    // With the record in hand, the "not readable" fallback is gone and the
    // card says where the content came from instead.
    expect(card.textContent).not.toContain("isn't something this page can open");
    expect(card.textContent).toContain("Shown from the school's own record of this change.");
    expect(card.textContent).not.toContain("couldn't load");
  });

  it("numbers the bound version from the wire even when it is no longer the plan's current one", () => {
    // `boundChange.baseVersionNumber` is `sped_iep_versions.version_number`
    // of the recommendation's base — a number this page previously could not
    // know for anything but the active version.
    const card = render({ consent: consent({ versionId: "v-old", boundChange: bound({ baseVersionId: "v-old", baseVersionNumber: 2 }) }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
    expect(card.textContent).toContain("Plan changed");
    expect(card.textContent).toContain("Version 2 — not the current version; this plan is now on version 3");
    expect(card.textContent).toContain("Your consent authorizes only this change on version 2.");
    expect(card.textContent).toContain("Next: Ask the team to send a new consent request for the plan's current version.");
  });

  it("names the bound version alone when the overview has not answered, and says so when its number is unknown", () => {
    const numbered = render({ consent: consent({ boundChange: bound({ baseVersionNumber: 2 }) }), activeVersion: null });
    expect(numbered.textContent).toContain("Version 2 — the version this change was written against");
    // Unknown on one side is not staleness.
    expect(numbered.getAttribute("data-amendment-decision")).toBe("requested");

    const unnumbered = render({ consent: consent({ boundChange: bound({ baseVersionNumber: null }) }), activeVersion: null });
    expect(unnumbered.textContent).toContain("The plan version this change was written against");
    expect(unnumbered.textContent).toContain("only this change on the plan version it was requested for.");
  });

  it("derives waiting from a granted consent whose recommendation is still live, and names the team's next step", () => {
    const card = render({ consent: consent({ state: "granted", boundChange: bound({ state: "open" }) }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(card.textContent).toContain("Waiting on prerequisite");
    expect(card.textContent).toContain("Proposed — the team has not decided yet");
    expect(card.textContent).toContain(
      "Next: Your consent is in place. The school team still has to apply the change — this page shows it as applied only once the plan record says so.",
    );
  });

  it("derives applied from boundChange.state, ahead of the version having moved on", () => {
    // Applying mints a new active version, so the base legitimately stops
    // matching — "Plan changed" here would be a false alarm.
    const card = render({
      consent: consent({ state: "granted", versionId: "v-old", boundChange: bound({ state: "applied", baseVersionId: "v-old", baseVersionNumber: 2 }) }),
      activeVersion: { id: "v-new", versionNumber: 4 },
    });
    expect(card.getAttribute("data-amendment-decision")).toBe("applied");
    expect(card.textContent).toContain("Amendment applied");
    expect(card.textContent).toContain("Applied to the plan");
    expect(card.textContent).not.toContain("Plan changed");
    expect(card.textContent).not.toContain("Next:");
  });

  it("judges staleness by the recommendation's own base version, not the consent row's versionId", () => {
    // The request route pins the two equal; if they ever disagree, the
    // recommendation's base is what the patches were computed against.
    const card = render({ consent: consent({ versionId: "v1", boundChange: bound({ baseVersionId: "v-old", baseVersionNumber: 2 }) }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
  });

  it.each([
    ["expired", "Expired before it was applied", "Next: This proposal expired, so nothing will be applied from it. If the change is still wanted, the team has to propose it again and send a new request."],
    ["withdrawn", "Withdrawn by the team", "Next: The team withdrew this proposal, so nothing will be applied from it. Any new version of the change would come as a new request."],
  ] as const)("renders a %s recommendation honestly, with the next authorized action, while the consent is still pending", (state, label, next) => {
    const card = render({ consent: consent({ boundChange: bound({ state }) }) });
    // The consent's own state is still what the pill reports.
    expect(card.getAttribute("data-amendment-decision")).toBe("requested");
    expect(card.textContent).toContain("Consent requested");
    expect(card.textContent).toContain(label);
    expect(card.textContent).toContain(next);
    expect(card.textContent).not.toContain("Waiting on prerequisite");
  });

  it("keeps a granted consent at granted when the recommendation lapsed, and names the recommendation's end as the next action", () => {
    const card = render({ consent: consent({ state: "granted", boundChange: bound({ state: "withdrawn" }) }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("granted");
    expect(card.textContent).toContain("Consent granted");
    expect(card.textContent).toContain("Next: The team withdrew this proposal");
    expect(card.textContent).not.toContain("Amendment applied");
  });

  it("lets a closed consent report itself ahead of the recommendation's end-state", () => {
    const card = render({ consent: consent({ state: "declined", boundChange: bound({ state: "withdrawn" }) }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("declined");
    expect(card.textContent).toContain("Next: Nothing was applied. The team would have to propose the change again.");
    expect(card.textContent).not.toContain("The team withdrew this proposal");
    // The recommendation state row still tells the truth about the record.
    expect(card.textContent).toContain("Withdrawn by the team");
  });

  it("says when no sources are cited and when the record carries no typed field changes", () => {
    const card = render({ consent: consent({ boundChange: bound({ evidenceCount: 0, patches: [] }) }) });
    expect(card.textContent).toContain("No sources cited");
    expect(card.textContent).toContain("The record lists no field-by-field changes for this proposal.");
    expect(card.textContent).not.toContain("cited source");
  });
});

describe("AmendmentChangeCard — what a guardian is shown when boundChange is not readable", () => {
  it.each([
    ["null (unbound, or a link the server refused to expose)", null],
    ["undefined (a service older than the field)", undefined],
  ])("with boundChange %s: names the binding from the consent row and says the change record is not readable here", (_label, boundChange) => {
    const card = render({ consent: consent({ boundChange }) });
    expect(card.getAttribute("data-amendment-change")).toBe("unreadable");
    expect(card.textContent).toContain("Jordan Mills");
    // `sped_consents.linked_recommendation_id`, truncated to something quotable.
    expect(card.textContent).toContain(`Recommendation ${REC_ID.slice(0, 8)}`);
    expect(card.textContent).toContain("isn't something this page can open");
    expect(card.textContent).toContain("ask the school team for the written recommendation");
    // The scope sentence names the version this consent is limited to.
    expect(card.textContent).toContain("Your consent authorizes only this change on version 3.");
    expect(card.textContent).toContain("It can't be reused for another child, recommendation or version.");
    // Nothing is invented in place of the missing record.
    expect(card.textContent).not.toContain("Proposed change");
    expect(card.textContent).not.toContain("Where it stands");
    expect(card.textContent).not.toContain("Shown from the school's own record");
  });

  it("never renders a load-failure panel, because nothing here is a failed read", () => {
    const card = render({});
    // The old card showed "We couldn't load the change…" permanently; the
    // guardian has no such read at all, so that claim is gone entirely.
    expect(card.textContent).not.toContain("couldn't load");
    expect(card.textContent).not.toContain("Loading");
    expect(card.querySelector('[role="status"]')).toBeNull();
  });

  it("does not name a proposer it cannot read", () => {
    const card = render({});
    expect(card.textContent).toContain("Proposed by");
    expect(card.textContent).toContain("Not recorded in what this page can read");
  });

  it("omits the learner row rather than inventing a name, and says when the version is unknown", () => {
    const card = render({ consent: consent({ versionId: "" }), activeVersion: null, learnerName: null });
    expect(card.textContent).toContain("This request does not name a plan version");
    expect(card.textContent).toContain("the plan version it was requested for");
    expect(card.textContent).not.toContain("Learner");
    // Unknown on both sides is NOT staleness.
    expect(card.getAttribute("data-amendment-decision")).toBe("requested");
  });

  it("reports a superseded version with the number it CAN read", () => {
    const card = render({ consent: consent({ versionId: "v-old" }) });
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
    expect(card.textContent).toContain("Not the current version — this plan is now on version 3");
  });
});

describe("patchChangeRows — the rows both surfaces print", () => {
  it("pairs a to.* field with its from.* value, reports an add_* field as new, and never prints raw JSON", () => {
    const [update, add] = bound().patches;
    expect(patchChangeRows(update!)).toEqual([{ label: "Target statement", from: "80 words per minute", to: "90 words per minute" }]);
    expect(patchChangeRows(add!)).toEqual([
      { label: "Accommodation", from: null, to: "Preferential seating" },
      { label: "Description", from: null, to: "Seat near the front of the room." },
    ]);
  });
});

describe("deriveAmendmentDecision — the states the recommendation backs", () => {
  it("returns applied from sped_recommendations.state, even when the consent's version is superseded", () => {
    // Applying an amendment mints a NEW active version, so the consent's
    // versionId legitimately stops matching — reporting "plan changed" here
    // would be a false alarm.
    expect(
      deriveAmendmentDecision({
        consent: consent({ state: "granted", versionId: "v-old" }),
        recommendationState: "applied",
        activeVersionId: "v-new",
      }),
    ).toBe("applied");
  });

  it.each(["open", "in_review", "decided"] as const)("returns waiting when granted and the change is still %s", (state) => {
    expect(
      deriveAmendmentDecision({ consent: consent({ state: "granted" }), recommendationState: state, activeVersionId: "v1" }),
    ).toBe("waiting");
  });

  it.each(["expired", "withdrawn"] as const)("falls back to the weaker granted when the change is %s", (state) => {
    // `granted` reports the DECISION only and claims no outcome — the honest
    // reading when the change is no longer live but consent still stands.
    expect(
      deriveAmendmentDecision({ consent: consent({ state: "granted" }), recommendationState: state, activeVersionId: "v1" }),
    ).toBe("granted");
  });

  it("reports staleness ahead of waiting: a moved plan is the more actionable truth", () => {
    expect(
      deriveAmendmentDecision({
        consent: consent({ state: "granted", versionId: "v-old" }),
        recommendationState: "open",
        activeVersionId: "v1",
      }),
    ).toBe("stale");
  });

  it("claims staleness only when BOTH version ids are known", () => {
    const granted = consent({ state: "granted", versionId: "v-old" });
    expect(deriveAmendmentDecision({ consent: granted, recommendationState: null, activeVersionId: null })).toBe("granted");
    expect(
      deriveAmendmentDecision({ consent: consent({ state: "granted", versionId: "" }), recommendationState: null, activeVersionId: "v1" }),
    ).toBe("granted");
  });

  it("compares the bound change's base version when the wire carries one", () => {
    expect(
      deriveAmendmentDecision({
        consent: consent({ state: "pending", versionId: "v1", boundChange: bound({ baseVersionId: "v-old" }) }),
        recommendationState: null,
        activeVersionId: "v1",
      }),
    ).toBe("stale");
    expect(
      deriveAmendmentDecision({
        consent: consent({ state: "pending", versionId: "v-old", boundChange: bound({ baseVersionId: "v1" }) }),
        recommendationState: null,
        activeVersionId: "v1",
      }),
    ).toBe("requested");
  });
});

describe("deriveAmendmentDecision — what is never derived", () => {
  it("never returns failed, for any consent state x recommendation state x bound change", () => {
    // No read exposes a failed apply: the only saga state in the client is the
    // RESPONSE body of the staff-only decision POST, not a read.
    for (const cs of CONSENT_STATES) {
      for (const rs of [...REC_STATES, null]) {
        for (const active of ["v1", "v-new", null]) {
          for (const boundChange of [null, undefined, ...REC_STATES.map((state) => bound({ state }))]) {
            const got = deriveAmendmentDecision({
              consent: consent({ state: cs, versionId: "v1", boundChange }),
              recommendationState: rs,
              activeVersionId: active,
            });
            expect(got).not.toBe("failed");
          }
        }
      }
    }
  });

  it("never returns waiting or applied when no read backs the recommendation state", () => {
    for (const cs of CONSENT_STATES) {
      for (const active of ["v1", "v-new", null]) {
        const got = deriveAmendmentDecision({
          consent: consent({ state: cs, versionId: "v1" }),
          recommendationState: null,
          activeVersionId: active,
        });
        expect(["waiting", "applied", "failed"]).not.toContain(got);
      }
    }
  });

  it("the rendered card never shows a recommendation-backed state without boundChange", () => {
    for (const cs of CONSENT_STATES) {
      for (const boundChange of [null, undefined]) {
        const card = render({ consent: consent({ state: cs, versionId: "v-old", boundChange }) });
        expect(["waiting", "applied", "failed"]).not.toContain(card.getAttribute("data-amendment-decision"));
      }
    }
  });

  it("the rendered card never shows Apply failed, whatever boundChange says", () => {
    for (const cs of CONSENT_STATES) {
      for (const state of REC_STATES) {
        const card = render({ consent: consent({ state: cs, boundChange: bound({ state }) }) });
        expect(card.getAttribute("data-amendment-decision")).not.toBe("failed");
        expect(card.textContent).not.toContain("Apply failed");
      }
    }
  });
});
