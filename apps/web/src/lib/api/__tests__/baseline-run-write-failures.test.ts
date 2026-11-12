/**
 * The typed refusals of a Discovery run write, as the shared client hands them
 * to the web and native runners.
 *
 * The transport labels every upstream refusal generically and keeps the
 * server's body in `details`. Only /start relabelled anything, and only a
 * missing consent, so once a run was under way a withdrawal, a finished run
 * and a concurrent write all reached the runners as the same generic error.
 */
import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_CAPABILITY_DENIED,
  BASELINE_AWAITING_FINALIZATION,
  BASELINE_SESSION_STATE_CONFLICT,
  COPPA_CONSENT_REQUIRED,
  classifyRunWriteFailure,
  relabelRunWriteError,
} from "../baseline-new";
import type { Result } from "../../contracts/types";

const refused = (details: unknown, code = "SVC_409"): Result<never> =>
  ({ status: "error", error: { code, message: "refused", details } }) as Result<never>;
const codeOf = (res: Result<unknown>) => (res.status === "error" ? res.error?.code : undefined);

describe("run write refusals", () => {
  it("both consent refusals become the one consent code, whichever layer answered", () => {
    // assessment-svc, after a withdrawal mid-run.
    const service = relabelRunWriteError(
      refused({ error: "guardian_consent_required", code: "guardian_consent_required", action: "record_consent", state: "parked", sessionId: "s-1", responsesPreserved: true }),
    );
    // The BFF gate, nested one level down.
    const bff = relabelRunWriteError(refused({ status: "error", error: { code: "COPPA_CONSENT_REQUIRED", action: "record_consent" } }));
    // A body that carries the code only as its `error` string.
    const bare = relabelRunWriteError(refused({ error: "guardian_consent_required" }));
    for (const res of [service, bff, bare]) {
      expect(codeOf(res)).toBe(COPPA_CONSENT_REQUIRED);
      expect(classifyRunWriteFailure(res.status === "error" ? res.error : undefined)).toBe("consent_required");
    }
    // The server's body is still there for a caller that wants the session id.
    expect(service.status === "error" && (service.error?.details as { sessionId?: string }).sessionId).toBe("s-1");
  });

  it("a finished run, a concurrent write and a denied capability each keep their own code", () => {
    const cases: Array<[Record<string, unknown>, string, ReturnType<typeof classifyRunWriteFailure>]> = [
      [{ error: "Session already completed", code: "baseline_awaiting_finalization", action: "finalize" }, BASELINE_AWAITING_FINALIZATION, "awaiting_finalization"],
      [{ error: "baseline_session_state_conflict", code: "baseline_session_state_conflict", retryable: true, action: "resume" }, BASELINE_SESSION_STATE_CONFLICT, "state_conflict"],
      [{ error: "assessment_capability_denied", code: "assessment_capability_denied", reason: "input_only_contributor" }, ASSESSMENT_CAPABILITY_DENIED, "capability_denied"],
    ];
    for (const [details, code, kind] of cases) {
      const res = relabelRunWriteError(refused(details));
      expect(codeOf(res)).toBe(code);
      expect(classifyRunWriteFailure(res.status === "error" ? res.error : undefined)).toBe(kind);
    }
  });

  it("anything else is left exactly as it was and classifies as an ordinary error", () => {
    const plain403 = refused({ error: "Access denied" }, "SVC_403");
    const stale = refused({ error: "stale_served_item" });
    const noBody = refused(undefined, "SERVICE_UNREACHABLE");
    for (const res of [plain403, stale, noBody]) {
      expect(relabelRunWriteError(res)).toBe(res);
      expect(classifyRunWriteFailure(res.status === "error" ? res.error : undefined)).toBeNull();
    }
    const ok = { status: "success", data: { item: null } } as unknown as Result<unknown>;
    expect(relabelRunWriteError(ok)).toBe(ok);
    expect(classifyRunWriteFailure(undefined)).toBeNull();
  });
});
