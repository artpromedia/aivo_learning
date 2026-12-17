/**
 * B6.7 delivery enforcement for confirmed `first_then` and `visual_timer`
 * regulation supports.
 *
 * - Confirmed (`iep` / `parent`) supports set `renderProfile.firstThen` and
 *   `renderProfile.visualTimer` when the client advertises `first_then` and
 *   `visual_timer`.
 * - When an older client omits those capabilities (or sends `false`), the
 *   readiness evaluation blocks recoverably and produces a typed
 *   `support_undeliverable` refusal with an adult-facing reason.
 * - Unconfirmed / learner-preference-only supports never refuse the session.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { standardRenderProfile } from "@aivo/lesson-shell";
import {
  capabilitiesOrNull,
  enforceRequiredRenderFlags,
  reevaluateReadiness,
  resolveSessionSupports,
  supportUndeliverableRefusal,
} from "../src/services/support-delivery.js";

function approvedLookup(required: Array<{ accommodation: string; authority: string }>) {
  return {
    status: "approved" as const,
    revision: { id: "rev-b67" } as never,
    requiredAccommodationSources: required,
  } as never;
}

function noneOnFileLookup(required: Array<{ accommodation: string; authority: string }>) {
  return {
    status: "none_on_file" as const,
    requiredAccommodationSources: required,
  } as never;
}

test("B6.7: confirmed first_then and visual_timer set render flags and serve when client advertises both capabilities", () => {
  const { supports } = resolveSessionSupports({
    lookup: approvedLookup([
      { accommodation: "first_then", authority: "parent" },
      { accommodation: "visual_timer", authority: "iep" },
    ]),
    tutorSlug: "nova",
    skillCode: "3.NF.A.2",
    activeAccommodations: [],
    accessPlan: null,
    prefs: null,
  });
  assert.deepEqual(supports.unmappedRequired, []);

  const renderProfile = enforceRequiredRenderFlags(standardRenderProfile(), supports);
  assert.equal(renderProfile.firstThen, true);
  assert.equal(renderProfile.visualTimer, true);

  const clientCapabilities = capabilitiesOrNull({ first_then: true, visual_timer: true });
  assert.deepEqual(clientCapabilities, { first_then: true, visual_timer: true });

  const readiness = reevaluateReadiness({
    supports,
    renderProfile,
    explainerServed: false,
    describedVariant: false,
    clientCapabilities,
    adultAttestations: [],
  });
  assert.equal(readiness.status, "ready");
  assert.equal(supportUndeliverableRefusal(readiness), null);
});

test("B6.7: older client omitting first_then / visual_timer refuses with support_undeliverable and an adult-facing reason", () => {
  const { supports } = resolveSessionSupports({
    lookup: noneOnFileLookup([
      { accommodation: "first_then", authority: "parent" },
      { accommodation: "visual_timer", authority: "iep" },
    ]),
    tutorSlug: "sage",
    skillCode: "ELA.3.R.7",
    activeAccommodations: [],
    accessPlan: null,
    prefs: null,
  });

  const renderProfile = enforceRequiredRenderFlags(standardRenderProfile(), supports);
  assert.equal(renderProfile.firstThen, true);
  assert.equal(renderProfile.visualTimer, true);

  // Older app sends only legacy capabilities (omits first_then and visual_timer).
  const olderCaps = capabilitiesOrNull({ tts: true });
  const readiness = reevaluateReadiness({
    supports,
    renderProfile,
    explainerServed: false,
    describedVariant: false,
    clientCapabilities: olderCaps,
    adultAttestations: [],
  });
  assert.equal(readiness.status, "blocked_recoverable");

  const refusal = supportUndeliverableRefusal(readiness);
  assert.ok(refusal, "expected support_undeliverable refusal");
  assert.equal(refusal.code, "support_undeliverable");
  assert.deepEqual(refusal.missingSupports, ["visual_timer", "first_then"]);
  assert.match(refusal.adultReason, /update the app|open .*web/i);
});

test("B6.7: unconfirmed first_then / visual_timer (recommended only) does not refuse an older client", () => {
  const { supports } = resolveSessionSupports({
    lookup: noneOnFileLookup([]),
    tutorSlug: "nova",
    skillCode: "3.NF.A.2",
    activeAccommodations: ["first_then", "visual_timer"],
    accessPlan: null,
    prefs: null,
  });

  const renderProfile = enforceRequiredRenderFlags(standardRenderProfile(), supports);
  const readiness = reevaluateReadiness({
    supports,
    renderProfile,
    explainerServed: false,
    describedVariant: false,
    clientCapabilities: capabilitiesOrNull({ tts: true }),
    adultAttestations: [],
  });
  assert.notEqual(readiness.status, "blocked_recoverable");
  assert.equal(supportUndeliverableRefusal(readiness), null);
});
