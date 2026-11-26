/**
 * Invitation-gate contract (DDR-0001, handoff §09.2). Run #111's
 * push-deeplink-open failed because the app and the flow disagreed on the
 * signed-out invitation surface — these cases pin the ONE coherent contract:
 * every well-formed token opens the gate, the gate owns the probe, and every
 * failure reason has a named branch.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { maskEmail, UNAVAILABLE_TITLE, UNAVAILABLE_BODY } from "../inviteGateModel.ts";

// Paths are anchored to this test file so the suite runs identically from the
// repo root and from apps/mobile.
const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

test("every preview status maps to exactly one gate reason", () => {
  const src = read("src/auth.ts");
  for (const marker of ["NOT_IDENTITY_INVITE", "409", "410", "403", "429", "identity_valid", "collaboration", "offline", "server_error"]) {
    assert.match(src, new RegExp(marker), `previewInvite must map ${marker}`);
  }
});

test("gate renders a branch for every reason and nothing generic", () => {
  const src = read("src/screens/InviteGate.tsx");
  for (const id of ["auth-invite-gate", "auth-invite-gate-signin", "auth-invite-gate-probing", "auth-invite-unavailable-"]) {
    assert.match(src, new RegExp(id.replace(/[-]/g, "\\-")));
  }
  assert.doesNotMatch(src, /Something went wrong/i, "the generic page is prohibited as a terminal state");
  assert.doesNotMatch(src, /TODO|not implemented/i);
});

test("doc-04 contract: universal back action in every gate branch + the accepted/persistence/sign-out states", () => {
  const gate = read("src/screens/InviteGate.tsx");
  // The ONE back action (auth-invite-back-to-sign-in) exists in the probing,
  // sign-in and unavailable branches — a learner is never trapped behind the
  // gate, even while the probe hangs.
  const backCount = (gate.match(/auth-invite-back-to-sign-in/g) ?? []).length;
  assert.ok(backCount >= 3, `back-to-sign-in must render in probing + signin + unavailable (found ${backCount})`);
  // Acceptance is a visible, reviewed state with an explicit forward action,
  // never a silent navigation. The signed-in acceptance surface is the
  // adult-journeys workspace since afb50e5c: SignedInAdultInvitation routes a
  // resolved invitation to the INV5 review screen, whose accept command is a
  // labeled, bound action in the shared presenter.
  const signedIn = read("src/adultJourney/SignedInAdultInvitation.tsx");
  assert.match(signedIn, /screen:\s*'INV5'/);
  const invitations = read("../../packages/adult-journeys/src/invitations.ts");
  assert.match(invitations, /invitations\.accept/);
  // Corrupt persisted sign-in state says so once on the sign-in screen…
  const login = read("src/screens/Login.tsx");
  assert.match(login, /auth-persistence-cleared-note/);
  // …and sign-out has a visible in-progress state over the transition.
  const app = read("App.tsx");
  assert.match(app, /auth-signout-progress/);
});

test("every unavailable reason resolves to a title key", () => {
  for (const reason of ["invalid", "unknown", "expired", "consumed", "revoked", "rate_limited", "offline", "server_error"]) {
    assert.ok(UNAVAILABLE_TITLE[reason], `UNAVAILABLE_TITLE missing ${reason}`);
  }
  // Enumeration safety: invalid and unknown draw the IDENTICAL surface.
  assert.equal(UNAVAILABLE_TITLE.invalid, UNAVAILABLE_TITLE.unknown);
});

test("Login routes a pending token to the gate, never to a banner-only sign-in", () => {
  const src = read("src/screens/Login.tsx");
  assert.match(src, /InviteGate/);
  assert.match(src, /setView\("gate"\)/);
  assert.doesNotMatch(src, /previewInvite/, "the probe belongs to the gate now");
});

test("addressee is masked on a pre-auth surface", () => {
  assert.equal(maskEmail("maria.gomez@example.com"), "m•••@example.com");
  assert.equal(maskEmail(null), null);
  assert.equal(maskEmail("not-an-email"), null);
  assert.equal(maskEmail("ab@x.io"), "a••@x.io");
});

test("every gate copy key exists in the catalog", () => {
  const en = JSON.parse(read("../web/messages/en.json"));
  const gate = en.mobile.pages.inviteGate;
  for (const k of ["secure", "probing", "signInTitle", "signInBody", "signInCta", "returnToSignIn",
                   "unavailableTitle", "expiredTitle", "consumedTitle", "rateLimitedTitle",
                   "offlineTitle", "serverErrorTitle", "requestNew", "requestFailed", "safetyNote"]) {
    assert.ok(typeof gate?.[k] === "string" && gate[k].length > 0, `missing mobile.pages.inviteGate.${k}`);
  }
  // …and every reason body the gate can render (explicit map — snake_case
  // reasons never interpolate into camelCase catalog keys).
  for (const reason of Object.keys(UNAVAILABLE_TITLE)) {
    const bodyKey = UNAVAILABLE_BODY[reason];
    assert.ok(bodyKey, `UNAVAILABLE_BODY missing ${reason}`);
    assert.ok(typeof gate?.[bodyKey] === "string" && gate[bodyKey].length > 0, `missing mobile.pages.inviteGate.${bodyKey}`);
  }
});

test("account-mismatch and consumed recovery exist on the signed-in surface (§02.4)", () => {
  // The signed-in surface is SignedInAdultInvitation since afb50e5c (the
  // legacy AcceptInvite screen was retired with the adult-journeys
  // workspace): a token addressed to another account resolves to the
  // identity/unavailable branches, both of which offer switch-account
  // recovery, and consumed/revoked/expired tokens land on the unavailable
  // branch rather than a dead end.
  const src = read("src/adultJourney/SignedInAdultInvitation.tsx");
  assert.match(src, /switchAccount/);
  assert.match(src, /'consumed', 'revoked', 'expired'/);
  assert.match(src, /unavailableTitle/);
  // …and the original web surface stays one tap away for anything the
  // native resolution cannot complete.
  assert.match(src, /continueInBrowser/);
});

test("the authorized invitation handoff is one-shot and later reads remain live", () => {
  const signedIn = read("src/adultJourney/SignedInAdultInvitation.tsx");
  const workspace = read("src/adultJourney/AdultJourneyWorkspace.tsx");
  assert.match(signedIn, /resolvedInvitation:\s*family/);
  assert.match(signedIn, /resolvedInvitation=\{state\.resolvedInvitation\}/);
  assert.match(workspace, /initialInvitation\.current\s*=\s*null/);
  assert.match(workspace, /return resolveInvitationByToken\(token\)/);
});

test("web and mobile agree on reason → copy-key maps (one taxonomy, both platforms)", () => {
  // Web's maps live in a client component the node runner can't import
  // (react/next) — extract the object literals from source instead. Both
  // platforms fixed the handoff's `${reason}Body` interpolation bug with
  // EXPLICIT maps; this guard fails if either side drifts (or regresses to
  // interpolation, which the extraction would no longer find).
  const src = read("../web/src/components/invite/InviteUnavailable.tsx");
  const extract = (name: string): Record<string, string> => {
    const m = src.match(new RegExp(`const ${name}[^=]*=\\s*\\{([^}]*)\\}`));
    assert.ok(m, `web InviteUnavailable must declare an explicit ${name} map`);
    const entries: Record<string, string> = {};
    for (const [, k, v] of m![1].matchAll(/(\w+):\s*"([^"]+)"/g)) entries[k] = v;
    return entries;
  };
  const webTitle = extract("TITLE_KEY");
  const webBody = extract("BODY_KEY");
  assert.doesNotMatch(src, /\$\{\s*reason\s*\}(Body|Title)/, "reason keys are snake_case — interpolation builds nonexistent catalog keys");
  for (const reason of Object.keys(UNAVAILABLE_TITLE)) {
    assert.equal(webTitle[reason], UNAVAILABLE_TITLE[reason], `TITLE_KEY[${reason}] diverges between web and mobile`);
    assert.equal(webBody[reason], UNAVAILABLE_BODY[reason], `BODY_KEY[${reason}] diverges between web and mobile`);
  }
  // Web additionally maps the two non-terminal reasons defensively; they must
  // stay on the shared enumeration-safe surface.
  assert.equal(webTitle.identity_valid, "unavailableTitle");
  assert.equal(webTitle.collaboration, "unavailableTitle");
});
