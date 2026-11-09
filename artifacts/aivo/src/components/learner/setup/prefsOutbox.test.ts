// @vitest-environment jsdom
/**
 * The preference outbox: a write that could not be delivered is kept, and
 * replayed exactly once it can land (design handoff D4 task 2).
 *
 * The locks this file holds:
 *  1. REPLAY IS IDEMPOTENT. The preferences route is a merge, so sending the
 *     same coalesced patch twice lands the same profile. The test replays a
 *     queued patch twice and asserts the resulting profile is identical.
 *  2. COALESCING KEEPS THE LAST INTENT PER FIELD, so an offline on/off/on
 *     never replays as the wrong final answer.
 *  3. A FLOOR REFUSAL DOES NOT STRAND THE REST. The refused fields come back
 *     to the caller and leave the queue; everything else in the patch is sent
 *     straight away.
 *  4. A PERMANENT REFUSAL DROPS THE PATCH. Nothing that can never land is
 *     allowed to wedge the queue.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { ACCESSIBILITY_DEFAULTS, type AccessibilityProfile } from "@aivo/accessibility-contract";
import type { Result } from "@/lib/contracts/types";
import type { LearnerPreferencesWrite } from "@/lib/api/learner-preferences";
import {
  PREFS_OUTBOX_KEY,
  clearPrefsOutbox,
  coalescePatch,
  dropFields,
  readPrefsOutbox,
  reconcilePrefsOutbox,
  sanitizePatch,
  writePrefsOutbox,
} from "./prefsOutbox";

const LEARNER = "learner-1";

/** A fake assessment-svc that merges like the real one does. */
function fakeServer(initial: Partial<AccessibilityProfile> = {}) {
  let profile: AccessibilityProfile = { ...ACCESSIBILITY_DEFAULTS, ...initial };
  const sent: Partial<AccessibilityProfile>[] = [];
  const send = vi.fn(async (patch: Partial<AccessibilityProfile>): Promise<Result<LearnerPreferencesWrite>> => {
    sent.push({ ...patch });
    profile = { ...profile, ...patch };
    return { status: "success", data: { status: "updated", learnerId: LEARNER, prefs: profile } };
  });
  return { send, sent, profile: () => profile };
}

function refuse(error: { code: string; message: string; details?: Record<string, unknown> }) {
  return async (): Promise<Result<LearnerPreferencesWrite>> => ({ status: "error", error });
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("patch algebra", () => {
  it("keeps the last value per field", () => {
    const first = coalescePatch({}, { largeText: true });
    const second = coalescePatch(first, { largeText: false });
    const third = coalescePatch(second, { largeText: true, readAloud: true });
    expect(third).toEqual({ largeText: true, readAloud: true });
  });

  it("drops unknown keys and wrong types read back from the device", () => {
    expect(
      sanitizePatch({ largeText: true, aacScanDelayMs: 900, nope: 1, readAloud: "yes" }),
    ).toEqual({ largeText: true, aacScanDelayMs: 900 });
  });

  it("removes refused fields without touching the rest", () => {
    expect(dropFields({ readAloud: false, largeText: true }, ["readAloud"])).toEqual({
      largeText: true,
    });
  });
});

describe("device storage", () => {
  it("round-trips a pending patch for one learner only", () => {
    writePrefsOutbox(LEARNER, { largeText: true });
    expect(readPrefsOutbox(LEARNER)).toEqual({ largeText: true });
    expect(readPrefsOutbox("someone-else")).toEqual({});
  });

  it("writing an empty patch clears the record", () => {
    writePrefsOutbox(LEARNER, { largeText: true });
    writePrefsOutbox(LEARNER, {});
    expect(window.localStorage.getItem(PREFS_OUTBOX_KEY)).toBeNull();
  });

  it("clearPrefsOutbox empties the queue", () => {
    writePrefsOutbox(LEARNER, { largeText: true });
    clearPrefsOutbox();
    expect(readPrefsOutbox(LEARNER)).toEqual({});
  });
});

describe("reconcile on reconnect", () => {
  it("does nothing when nothing is queued", async () => {
    const server = fakeServer();
    const outcome = await reconcilePrefsOutbox({}, server.send);
    expect(outcome.status).toBe("empty");
    expect(server.send).not.toHaveBeenCalled();
  });

  it("sends the queued patch and clears the queue", async () => {
    const server = fakeServer();
    const outcome = await reconcilePrefsOutbox({ largeText: true, aacScanDelayMs: 900 }, server.send);
    expect(outcome.status).toBe("sent");
    expect(outcome.remaining).toEqual({});
    expect(outcome.prefs?.largeText).toBe(true);
    expect(outcome.prefs?.aacScanDelayMs).toBe(900);
  });

  it("is idempotent: replaying the same patch lands the same profile", async () => {
    const server = fakeServer();
    const patch = { largeText: true, readAloud: true, aacScanDelayMs: 2000 };

    const first = await reconcilePrefsOutbox(patch, server.send);
    const second = await reconcilePrefsOutbox(patch, server.send);

    expect(first.prefs).toEqual(second.prefs);
    expect(server.sent).toEqual([patch, patch]);
    expect(second.remaining).toEqual({});
  });

  it("keeps the patch queued when the network is the problem", async () => {
    const patch = { largeText: true };
    const outcome = await reconcilePrefsOutbox(
      patch,
      refuse({ code: "NETWORK", message: "Network error" }),
    );
    expect(outcome.status).toBe("kept");
    expect(outcome.remaining).toEqual(patch);
    expect(outcome.prefs).toBeNull();
  });

  it("reports floor refusals and still delivers the rest of the patch", async () => {
    const server = fakeServer({ readAloud: true });
    let call = 0;
    const send = vi.fn(async (patch: Partial<AccessibilityProfile>) => {
      call += 1;
      if (call === 1) {
        return {
          status: "error" as const,
          error: {
            code: "SVC_403",
            message: "adult_approval_required",
            details: { fields: ["readAloud"] },
          },
        };
      }
      return server.send(patch);
    });

    const outcome = await reconcilePrefsOutbox({ readAloud: false, largeText: true }, send);

    expect(outcome.status).toBe("refused");
    expect(outcome.refusedFields).toEqual(["readAloud"]);
    expect(outcome.remaining).toEqual({});
    // The refused support is still on; the unrelated change landed.
    expect(outcome.prefs?.readAloud).toBe(true);
    expect(outcome.prefs?.largeText).toBe(true);
    expect(server.sent).toEqual([{ largeText: true }]);
  });

  it("a floor-only patch is refused with nothing left to send", async () => {
    const send = vi.fn(
      refuse({
        code: "SVC_403",
        message: "adult_approval_required",
        details: { fields: ["readAloud"] },
      }),
    );
    const outcome = await reconcilePrefsOutbox({ readAloud: false }, send);
    expect(outcome.status).toBe("refused");
    expect(outcome.refusedFields).toEqual(["readAloud"]);
    expect(outcome.remaining).toEqual({});
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("drops a patch the server will never accept, so nothing wedges the queue", async () => {
    const outcome = await reconcilePrefsOutbox(
      { largeText: true },
      refuse({ code: "SVC_403", message: "Forbidden" }),
    );
    expect(outcome.status).toBe("dropped");
    expect(outcome.remaining).toEqual({});
  });
});
