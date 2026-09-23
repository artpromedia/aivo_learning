/**
 * P05 — the canonical session-note write through the SHARED client (web and
 * mobile), with fetch stubbed at the wire and family-svc's real bodies.
 *
 * family-svc refuses a note with a 409 whose body names the reason; the
 * transport used to report every one of them as a bare SVC_409, so each
 * composer's `learner_mismatch` / `version_conflict` branch was unreachable
 * and the reader only saw "Something changed while you were working".
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as api from "@/lib/api";
import { versionConflictDetail } from "@/lib/api/wire/session-notes";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const INPUT = {
  sessionId: "22222222-2222-4222-8222-222222222222",
  learnerId: "11111111-1111-4111-8111-111111111111",
  body: "Worked /s/ blends.",
  state: "final" as const,
  clientRequestId: "sn-abc-123",
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("api.saveSessionNote typed refusals", () => {
  it("learner_mismatch becomes the code, the session's learner stays in details", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "learner_mismatch", detail: "…", sessionLearnerId: "other" }));
    const res = await api.saveSessionNote(INPUT);
    expect(res.error?.code).toBe("learner_mismatch");
    expect(res.error?.details).toMatchObject({ sessionLearnerId: "other" });
  });

  it("version_conflict becomes the code and carries the current note", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "version_conflict", currentVersion: 3, currentBody: "v3" }));
    const res = await api.saveSessionNote(INPUT);
    expect(res.error?.code).toBe("version_conflict");
    expect(versionConflictDetail(res.error)).toEqual({ currentVersion: 3, currentBody: "v3" });
  });

  it("idempotency_key_conflict becomes the code", async () => {
    fetchMock.mockResolvedValue(respond(409, { error: "idempotency_key_conflict", detail: "…" }));
    expect((await api.saveSessionNote(INPUT)).error?.code).toBe("idempotency_key_conflict");
  });

  it("a denial and a server failure keep their transport codes (and their reviewed copy)", async () => {
    fetchMock.mockResolvedValue(respond(403, { error: "not_authorized" }));
    expect((await api.saveSessionNote(INPUT)).error?.code).toBe("SVC_403");
    fetchMock.mockResolvedValue(respond(500, { error: "session_note_write_failed", ref: "req-1" }));
    const failed = await api.saveSessionNote(INPUT);
    expect(failed.error?.code).toBe("SVC_500");
    expect(failed.error?.details).toMatchObject({ error: "session_note_write_failed", ref: "req-1" });
  });

  it("success passes through untouched", async () => {
    const note = { id: "n1", sessionId: INPUT.sessionId, learnerId: INPUT.learnerId, state: "final", version: 1 };
    fetchMock.mockResolvedValue(respond(201, { note, clearedNotesDue: true, deduped: false }));
    const res = await api.saveSessionNote(INPUT);
    expect(res.status).toBe("success");
    expect(res.data?.clearedNotesDue).toBe(true);
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toMatchObject({ clientRequestId: "sn-abc-123" });
  });
});
