import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import {
  capabilityTruthTier,
  isFocusCapability,
  isFocusReleaseRole,
  type FocusCapability,
} from "@aivo/focus-contract";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import type { Db } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import * as s from "@/server/db/schema";
import {
  activeFocusSession,
  focusSessionNeedsRecovery,
  focusSessionsAwaitingRecovery,
  type FocusSessionView,
} from "@/server/services/focus/sessions";
import {
  latestBrowserFocusSession,
  type BrowserFocusSessionView,
} from "@/server/services/focus/browserSessions";
import { shellOf } from "@/server/services/lesson-shell/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/learn/focus/session?learnerId= is a lightweight learner-scoped read
 * of the learner's ACTIVE Focus session, if any. The web lesson shell mounts
 * its Focus chip and navigation guard from this server truth; absence of a
 * session (or of any Focus data at all) is a normal, non-breaking answer of
 * { active: null }. Same learn:participate + learner-access scoping as the
 * lesson-shell routes; lazy expiry is applied through the session service so
 * a stale row never blocks a child's exit.
 *
 * D8 (focus states) adds a SECOND, purely additive top-level object,
 * `learnerFocus`, carrying the learner-facing reading of the same evidence:
 *
 *   { state, scope, engagedAt, expiresAt, releasedBy, degradedReason,
 *     settledAt } | null
 *
 * It is a sibling rather than extra keys on `active` on purpose. `active` is
 * the FocusSessionView the guard already consumes, and `active.state` is its
 * transport lifecycle ("active" | "settled"), the exact value
 * `isSessionCurrentlyProtected` compares against, and therefore the value
 * `guardDecision`'s fail-open behavior depends on. Redefining it with the
 * eight-state learner vocabulary would silently turn every guard decision
 * into "don't block". Every existing field keeps its meaning; the new
 * vocabulary lives next door.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId") ?? "";
    if (!learnerId) return fail("VALIDATION", "learnerId is required", 400);
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    // THIS browser's own session (audit F10): the web surface's chip and
    // guard bind to it — never to a linked native device's projection. It is
    // an additive sibling; `active`/`learnerFocus` keep their device-derived
    // meaning for existing consumers and the remote-devices panel.
    const browser = browserFocusWire(await latestBrowserFocusSession(db, auth.actor.tenantId, learnerId));

    const links = await db
      .select({ deviceId: s.learnerDeviceLinks.deviceId })
      .from(s.learnerDeviceLinks)
      .where(
        and(
          eq(s.learnerDeviceLinks.tenantId, auth.actor.tenantId),
          eq(s.learnerDeviceLinks.learnerId, learnerId),
          eq(s.learnerDeviceLinks.state, "active"),
        ),
      );
    if (links.length === 0) return ok({ active: null, learnerFocus: null, browser, devices: [] });

    const devices = await db
      .select()
      .from(s.devices)
      .where(and(eq(s.devices.tenantId, auth.actor.tenantId), inArray(s.devices.id, links.map((l) => l.deviceId))));

    // Remote attribution (audit F10): every linked device's LIVE session,
    // named for the device it is actually on. This is what a remote-devices
    // panel renders; it must never drive this browser's own badge or guard.
    const remote: Array<{ deviceId: string; deviceName: string; platform: string; learnerFocus: LearnerFocusView }> = [];
    let primary: { active: FocusSessionView; learnerFocus: LearnerFocusView } | null = null;
    for (const device of devices) {
      const session = await activeFocusSession(db, device);
      if (session && session.learnerId === learnerId) {
        const view = await learnerFocusView(db, device, session);
        remote.push({ deviceId: device.id, deviceName: device.name, platform: device.platform, learnerFocus: view });
        if (!primary) primary = { active: session, learnerFocus: view };
      }
    }
    if (primary) {
      return ok({ active: primary.active, learnerFocus: primary.learnerFocus, browser, devices: remote });
    }
    // No live device session. The learner may still have just come out of
    // one, and "you're free now" is a state the UI has to be able to show
    // honestly, so the newest SETTLED session is reported with its own
    // timestamps. It is a fact with a date attached, not a claim about right
    // now: the client decides how long that fact stays worth showing.
    return ok({
      active: null,
      learnerFocus: await settledLearnerFocusView(db, auth.actor.tenantId, learnerId),
      browser,
      devices: remote,
    });
  });
}

/**
 * The browser session in learner-facing vocabulary. Scope is ALWAYS "tab" —
 * the ceiling a browser can honestly claim — and the ended states collapse
 * to "released" (a browser session that hit its deadline simply ended; the
 * offline_expiry wording belongs to devices that could not check in).
 */
function browserFocusWire(view: BrowserFocusSessionView | null): (LearnerFocusView & {
  sessionId: string;
  sessionRef: string;
  sessionType: string;
}) | null {
  if (!view) return null;
  return {
    state: view.state === "active" ? "engaged" : "released",
    scope: "tab",
    engagedAt: view.startedAt,
    expiresAt: view.localDeadline,
    releasedBy: null,
    degradedReason: null,
    settledAt: view.settledAt,
    sessionId: view.id,
    sessionRef: view.sessionRef,
    sessionType: view.sessionType,
  };
}

// ---------------------------------------------------------------------------
// D8: the learner-facing reading of Focus truth
// ---------------------------------------------------------------------------

/**
 * The eight states the learner surfaces render (design handoff D8), named for
 * what the LEARNER experiences rather than for the protocol step. They map
 * onto the @aivo/focus-contract session machine: engaged←active,
 * break←active-while-the-lesson-is-paused, degraded←degraded,
 * recovery_required←recovery_required, quarantine←quarantined,
 * released←released, offline_expiry←expired via offline_deadline, and
 * adult_release←an adult's release rail (in flight or completed).
 */
const LEARNER_FOCUS_STATES = [
  "engaged",
  "break",
  "released",
  "degraded",
  "recovery_required",
  "quarantine",
  "offline_expiry",
  "release_requested",
  "adult_release",
] as const;
type LearnerFocusState = (typeof LEARNER_FOCUS_STATES)[number];

/**
 * How far the protection actually reaches. The UI writes its copy from THIS
 * and may never claim more. This route describes NATIVE device sessions, so
 * its floor is "app" (the in-app guard on the device); "tab" is reserved for
 * the browser-owned session, which is not what a linked device is running.
 */
type LearnerFocusScope = "tab" | "app" | "app_pinned" | "apps_shielded" | "managed_device";

/** Closed reasons a session is running with less protection than requested. */
type LearnerFocusDegradedReason = "capability_not_verified" | "capability_downgraded";

interface LearnerFocusView {
  state: LearnerFocusState;
  scope: LearnerFocusScope;
  /** When the protected session started. */
  engagedAt: string;
  /** The session's hard local deadline. */
  expiresAt: string;
  /** Role of the adult who asked for the release; null when nobody did. */
  releasedBy: string | null;
  degradedReason: LearnerFocusDegradedReason | null;
  /**
   * When the session settled, for the three ended states; null while live.
   * The server states the fact and dates it. Only the client knows whether
   * the learner has already seen the session end, so only the client can
   * decide when an ended state stops being worth showing.
   */
  settledAt: string | null;
}

/**
 * Verified capability -> the honest scope of protection (audit F10).
 *
 * The floor is "app": an unverified or unavailable capability on a device
 * session proves only the in-app guard, so it reads exactly like
 * in_app_focus_only. Screen pinning holds the app in front and is exitable,
 * so it is "app_pinned". The iOS Family Controls family shields the apps a
 * grown-up CHOSE — it does not pin AIVO and does not lock the device — so it
 * is "apps_shielded", never pinning (that was the F10 overstatement). Only
 * the lock-capable tiers (AivoOS, managed lock task, supervised single app)
 * are "managed_device". "tab" belongs to the browser-owned session alone.
 */
function scopeForCapability(capability: FocusCapability | null): LearnerFocusScope {
  switch (capability) {
    case "aivoos_verified":
    case "managed_android_lock_task":
    case "ios_supervised_single_app":
      return "managed_device";
    case "android_screen_pinning":
      return "app_pinned";
    case "ios_family_controls":
    case "ios_family_controls_guided_access":
      return "apps_shielded";
    default:
      return "app";
  }
}

function asCapability(value: string | null): FocusCapability | null {
  return value && isFocusCapability(value) ? value : null;
}

/**
 * Is the session running with less than the policy asked for? Verified-vs-
 * requested is the only honest comparison: an unverified capability proves
 * nothing, and a weaker verified tier is a real downgrade.
 */
function degradedReasonFor(session: FocusSessionView): LearnerFocusDegradedReason | null {
  const verified = asCapability(session.verifiedCapability);
  if (!verified || verified === "unavailable") return "capability_not_verified";
  const requested = asCapability(session.requestedCapability);
  if (!requested || requested === "unavailable") return null;
  const verifiedTier = capabilityTruthTier(verified);
  const requestedTier = capabilityTruthTier(requested);
  if (verifiedTier === null) return "capability_not_verified";
  if (requestedTier === null) return null;
  // Tier 1 is strongest, so a HIGHER number is weaker protection.
  return verifiedTier > requestedTier ? "capability_downgraded" : null;
}

/**
 * The adult who asked for this session to end, by role. Null when nobody did.
 *
 * `allowUntargeted` covers the command shape that names no session ("release
 * whatever is active on acknowledge"): that is the LIVE session by
 * definition, so it counts there and is ignored for a session that has
 * already ended, where it could only be a guess about which ending it caused.
 */
async function releaseRequest(
  db: Db,
  tenantId: string,
  deviceId: string,
  sessionId: string,
  allowUntargeted: boolean,
): Promise<{ role: string } | null> {
  const rows = await db
    .select({
      sessionId: s.focusReleaseCommands.sessionId,
      requestedRole: s.focusReleaseCommands.requestedRole,
      state: s.focusReleaseCommands.state,
    })
    .from(s.focusReleaseCommands)
    .where(and(eq(s.focusReleaseCommands.tenantId, tenantId), eq(s.focusReleaseCommands.deviceId, deviceId)))
    .orderBy(desc(s.focusReleaseCommands.requestedAt))
    .limit(10);
  for (const row of rows) {
    if (row.sessionId ? row.sessionId !== sessionId : !allowUntargeted) continue;
    // A command that timed out or failed released nothing; saying an adult
    // released the session would be a claim the rail explicitly denied.
    if (row.state === "timed_out" || row.state === "failed") continue;
    const role = isFocusReleaseRole(row.requestedRole) ? row.requestedRole : null;
    if (!role) continue;
    return { role };
  }
  return null;
}

/** Is the learner on a break inside the lesson this session protects? */
async function lessonIsPaused(db: Db, session: FocusSessionView): Promise<boolean> {
  // sessionRef is opaque unless it names a LOCAL lesson-shell session (the
  // same posture sessionRefValid takes). A ref served elsewhere tells this
  // topology nothing, and "nothing" is not evidence of a break.
  const [row] = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(eq(s.webLessonShellSessions.id, session.sessionRef));
  if (!row || row.learnerId !== session.learnerId || row.status !== "in_progress") return false;
  return shellOf(row)?.state.paused === true;
}

/**
 * The learner-facing reading of a LIVE protected session.
 *
 * Priority runs from the most-constraining truth down: a quarantined device
 * or an offline recovery challenge outranks everything, an adult's release
 * request outranks the running session, reduced protection outranks the break
 * (a learner must never be told they are more protected than they are), and
 * only then does the break/engaged distinction matter.
 */
async function learnerFocusView(
  db: Db,
  device: s.DeviceRow,
  session: FocusSessionView,
): Promise<LearnerFocusView> {
  const degradedReason = degradedReasonFor(session);
  const base = {
    scope: scopeForCapability(asCapability(session.verifiedCapability)),
    engagedAt: session.startedAt,
    expiresAt: session.localDeadline,
    degradedReason,
    settledAt: null,
  };

  if (device.quarantined) {
    return { ...base, state: "quarantine", releasedBy: null };
  }

  // A PRIOR session on this device that settled without a verified release
  // outranks the fresh one: the platform may still be holding something an
  // adult needs to resolve, and a new lesson starting must not paper over it.
  const stranded = await focusSessionsAwaitingRecovery(db, device);
  if (stranded.some((s2) => s2.id !== session.id)) {
    return { ...base, state: "recovery_required", releasedBy: null };
  }

  const [challenge] = await db
    .select({ id: s.focusRecoveryChallenges.id })
    .from(s.focusRecoveryChallenges)
    .where(
      and(
        eq(s.focusRecoveryChallenges.tenantId, device.tenantId),
        eq(s.focusRecoveryChallenges.deviceId, device.id),
        eq(s.focusRecoveryChallenges.state, "issued"),
        gt(s.focusRecoveryChallenges.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (challenge) return { ...base, state: "recovery_required", releasedBy: null };

  // A PENDING adult release is release_requested, never adult_release: the
  // session is still live and protection still holds, so no copy may say an
  // adult ENDED it until the release verifies (audit F11). adult_release is
  // reserved for the settled view below.
  const release = await releaseRequest(db, device.tenantId, device.id, session.id, true);
  if (release) return { ...base, state: "release_requested", releasedBy: release.role };

  if (degradedReason) return { ...base, state: "degraded", releasedBy: null };

  if (await lessonIsPaused(db, session)) return { ...base, state: "break", releasedBy: null };

  return { ...base, state: "engaged", releasedBy: null };
}

/**
 * The learner-facing reading of the newest SETTLED session, so the surfaces
 * can say "that's finished" truthfully. Timestamps travel with it; this
 * function does not decide how recent is recent enough, because the server
 * cannot know when the learner last looked.
 */
async function settledLearnerFocusView(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<LearnerFocusView | null> {
  const [row] = await db
    .select()
    .from(s.focusSessions)
    .where(
      and(
        eq(s.focusSessions.tenantId, tenantId),
        eq(s.focusSessions.learnerId, learnerId),
        eq(s.focusSessions.state, "settled"),
      ),
    )
    .orderBy(desc(s.focusSessions.settledAt))
    .limit(1);
  if (!row) return null;

  // A settled row whose release the device never VERIFIED is not an ended
  // session — it is a device that may still be holding this learner. Every
  // ended-state word below ("released", "adult released", "expired") is a
  // claim that the protection is gone, and none of them may render off a row
  // the platform never confirmed. This is the same fail-closed reading the
  // recovery queue uses (focusSessionNeedsRecovery); rows from before the
  // release_verified column (null) read as unverified too, never as released.
  // Unresolved outranks quarantine: "an adult is needed" is the truth that
  // matters to the learner; the quarantine label renders once the release
  // verified (focusSessionNeedsRecovery is quarantine-blind on purpose).
  if (focusSessionNeedsRecovery(row)) {
    return {
      state: "recovery_required",
      scope: scopeForCapability(asCapability(row.verifiedCapability)),
      engagedAt: row.startedAt.toISOString(),
      expiresAt: row.localDeadline.toISOString(),
      releasedBy: null,
      degradedReason: null,
      settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    };
  }

  if (row.quarantined) {
    return {
      state: "quarantine",
      scope: scopeForCapability(asCapability(row.verifiedCapability)),
      engagedAt: row.startedAt.toISOString(),
      expiresAt: row.localDeadline.toISOString(),
      releasedBy: null,
      degradedReason: null,
      settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    };
  }

  const release = await releaseRequest(db, tenantId, row.deviceId, row.id, false);
  // An adult's release rail names the ending; an offline deadline names its
  // own; everything else is simply over.
  const state: LearnerFocusState =
    row.outcome === "overridden" || release
      ? "adult_release"
      : row.releaseReason === "adult_release_local" || row.releaseReason === "adult_release_remote"
        ? "adult_release"
        : row.outcome === "expired" && row.releaseReason === "offline_deadline"
          ? "offline_expiry"
          : "released";

  return {
    state,
    scope: scopeForCapability(asCapability(row.verifiedCapability)),
    engagedAt: row.startedAt.toISOString(),
    expiresAt: row.localDeadline.toISOString(),
    releasedBy: release?.role ?? null,
    degradedReason: null,
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
  };
}
