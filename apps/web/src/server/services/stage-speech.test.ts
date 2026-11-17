import { describe, expect, it, vi } from "vitest";
import { submitStageSpeechAttempt, readStageSpeechCapabilities } from "./stage-speech";

const ref = { sessionId: "s-1", problemId: "p-1", revision: 2 };
const body = { ref, commandId: "cmd-1", purpose: "assessed-speech", locale: "es-ES", mimeType: "audio/webm", audioBase64: "QUJDREVGR0hJSktMTU5PUA==" };
const learner = { userId: "learner-1", role: "learner", tenantId: "t-1" };
const receipt = { version: "speech-attempt-receipt@v1", receiptId: "r", attemptId: "6f1c3a7e-1b2c-4d5e-8f90-123456789abc", digest: "c".repeat(64) };
const upstream = (json: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(json), { status }));
const deps = (fetch: ReturnType<typeof vi.fn>, over: Record<string, unknown> = {}) => ({ captureEnabled: true, consented: async () => true, baseUrl: "http://speech", token: async () => "tok", fetch: fetch as unknown as typeof globalThis.fetch, ...over });

describe("stage speech attempts BFF", () => {
  it("binds the learner from auth, forwards the stage key and returns only the versioned receipt", async () => {
    const fetch = upstream({ status: "accepted", transcript: "hola", receipt, binding: { learnerId: "learner-1", sessionId: "s-1", stepId: "p-1", attemptKey: "cmd-1" } });
    const out = await submitStageSpeechAttempt(learner, { ...body }, deps(fetch));
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ ref, commandId: "cmd-1", status: "accepted", transcript: "hola", receipt: { version: receipt.version, attemptId: receipt.attemptId, digest: receipt.digest } });
    const sent = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent).toMatchObject({ learnerId: "learner-1", sessionId: "s-1", stepId: "p-1", attemptKey: "cmd-1", targetLang: "es-ES" });
  });
  it("fails closed without auth, consent, service or on a learnerId in the body", async () => {
    const fetch = upstream({});
    expect((await submitStageSpeechAttempt(null, body, deps(fetch))).status).toBe(401);
    expect((await submitStageSpeechAttempt({ ...learner, role: "parent" }, body, deps(fetch))).status).toBe(401);
    expect((await submitStageSpeechAttempt(learner, { ...body, learnerId: "other" }, deps(fetch))).status).toBe(400);
    expect(await submitStageSpeechAttempt(learner, body, deps(fetch, { consented: async () => false }))).toMatchObject({ status: 403, body: { reason: "no-consent" } });
    expect(await submitStageSpeechAttempt(learner, body, deps(fetch, { baseUrl: null }))).toMatchObject({ status: 503, body: { reason: "service-unavailable", retryable: true } });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("maps revoked consent and rejects mismatched bindings or receipts", async () => {
    expect(await submitStageSpeechAttempt(learner, body, deps(upstream({}, 403)))).toMatchObject({ status: 403, body: { reason: "revoked" } });
    expect((await submitStageSpeechAttempt(learner, body, deps(upstream({ status: "accepted", receipt, binding: { learnerId: "x", sessionId: "s-1", stepId: "p-1", attemptKey: "cmd-1" } })))).status).toBe(502);
    expect((await submitStageSpeechAttempt(learner, body, deps(upstream({ status: "accepted", receipt: { ...receipt, version: "v0" }, binding: { learnerId: "learner-1", sessionId: "s-1", stepId: "p-1", attemptKey: "cmd-1" } })))).status).toBe(502);
    expect(await submitStageSpeechAttempt(learner, body, deps(vi.fn(async () => { throw new Error("down"); })))).toMatchObject({ status: 503, body: { retryable: true } });
  });
  it("offers only live languages on a bound, non-mock provider", async () => {
    const live = upstream({ mode: "live", provider: { bound: true }, scoringMethod: { id: "speech", version: "2" }, languages: [{ language: "es-ES", state: "live" }, { language: "fr-FR", state: "degraded" }] });
    expect((await readStageSpeechCapabilities(learner, deps(live))).body).toEqual({ policyVersion: "speech-2", languages: ["es-ES"], consented: true });
    const mock = upstream({ mode: "mock", provider: { bound: true }, scoringMethod: { id: "speech", version: "2" }, languages: [{ language: "es-ES", state: "live" }] });
    expect((await readStageSpeechCapabilities(learner, deps(mock))).body).toEqual({ policyVersion: null, languages: [], consented: true });
  });
  it("reports missing consent to native and web clients without reaching the provider", async () => {
    const fetch = upstream({ mode: "live" });
    expect((await readStageSpeechCapabilities(learner, deps(fetch, { consented: async () => false }))).body).toEqual({ policyVersion: null, languages: [], consented: false });
    expect((await readStageSpeechCapabilities(learner, deps(fetch, { captureEnabled: false }))).body).toEqual({ policyVersion: null, languages: [], consented: false });
    expect(fetch).not.toHaveBeenCalled();
  });
});
