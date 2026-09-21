// @vitest-environment jsdom
/**
 * D03 §2 (A08) — the amendment-decision matrix itself, and the honesty rules
 * that keep it from over-claiming:
 *
 *   - the family card never derives a state that needs the recommendation,
 *     because no guardian-authorized read carries one (it passes
 *     `recommendationState: null` by construction, not by omission);
 *   - it never renders the change's content either, and says so in words
 *     rather than showing a permanent "load failed" panel;
 *   - `failed` ("Apply failed") is never derived on ANY surface, because no
 *     read exposes a failed apply/saga state;
 *   - a terminal consent decision outranks a version complaint, and an
 *     applied amendment outranks staleness.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ConsentWire, RecommendationDetailWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { AmendmentChangeCard, deriveAmendmentDecision } from "./AmendmentChangeCard";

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

describe("AmendmentChangeCard — what a guardian is actually shown", () => {
  it("names the binding from the consent row and says the change record is not readable here", () => {
    const card = render({});
    expect(card.textContent).toContain("Jordan Mills");
    // `sped_consents.linked_recommendation_id`, truncated to something quotable.
    expect(card.textContent).toContain(`Recommendation ${REC_ID.slice(0, 8)}`);
    expect(card.textContent).toContain("isn't something this page can open");
    expect(card.textContent).toContain("ask the school team for the written recommendation");
    // The scope sentence names the version this consent is limited to.
    expect(card.textContent).toContain("Your consent authorizes only this change on version 3.");
    expect(card.textContent).toContain("It can't be reused for another child, recommendation or version.");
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

describe("deriveAmendmentDecision — the states the recommendation backs (staff only)", () => {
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
});

describe("deriveAmendmentDecision — what is never derived", () => {
  it("never returns failed, for any consent state x recommendation state", () => {
    // No read exposes a failed apply: the only saga state in the client is the
    // RESPONSE body of the staff-only decision POST, not a read.
    for (const cs of CONSENT_STATES) {
      for (const rs of [...REC_STATES, null]) {
        for (const active of ["v1", "v-new", null]) {
          const got = deriveAmendmentDecision({
            consent: consent({ state: cs, versionId: "v1" }),
            recommendationState: rs,
            activeVersionId: active,
          });
          expect(got).not.toBe("failed");
        }
      }
    }
  });

  it("never returns waiting or applied when the surface has no recommendation read", () => {
    // This is the family surface's entire input space: `recommendationState`
    // is always null there, so the two recommendation-backed states are
    // unreachable by construction.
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

  it("the rendered family card never shows a recommendation-backed state", () => {
    for (const cs of CONSENT_STATES) {
      const card = render({ consent: consent({ state: cs, versionId: "v-old" }) });
      expect(["waiting", "applied", "failed"]).not.toContain(card.getAttribute("data-amendment-decision"));
    }
  });
});
