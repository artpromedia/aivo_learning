import { describe, expect, it } from "vitest";
import { AudioGuidanceSchema, AudioSegmentSchema, CapturePolicySchema, SpeechAttemptReceiptSchema, StageSpeechAttemptRequestSchema, StageSpeechAttemptResultSchema } from "../learner-stage-v1.js";

const ref = { sessionId: "s-1", problemId: "p-1", revision: 2 };
const digest = "a".repeat(64);
describe("learner-stage/v1 audio and capture boundary", () => {
  it("parses a strict source-dependent audio segment", () => {
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "en-US", text: "Tap the cat", captionText: "Tap the cat", source: "tts" }).success).toBe(true);
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "en", text: "Tap", captionText: "Tap", source: "authored-media", mediaAssetId: "asset_1" }).success).toBe(true);
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "en", text: "Tap", captionText: "Tap", source: "authored-media" }).success).toBe(false);
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "en", text: "Tap", captionText: "Tap", source: "tts", mediaAssetId: "asset_1" }).success).toBe(false);
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "../en", text: "Tap", captionText: "Tap", source: "tts" }).success).toBe(false);
    expect(AudioSegmentSchema.safeParse({ id: "c", locale: "en", text: "<script>x</script>", captionText: "x", source: "tts" }).success).toBe(false);
  });
  it("bounds guidance availability and labels", () => {
    const segment = { id: "c", locale: "ar", text: "اضغط القطة", captionText: "اضغط القطة", source: "tts" };
    expect(AudioGuidanceSchema.safeParse({ cueId: "c", segment, availability: "restricted", a11yLabel: "Listen" }).success).toBe(true);
    expect(AudioGuidanceSchema.safeParse({ cueId: "c", segment, availability: "always", a11yLabel: "Listen" }).success).toBe(false);
  });
  it("keeps capture policy closed and receipts versioned", () => {
    expect(CapturePolicySchema.safeParse({ kind: "enabled", purpose: "assessed-speech", locale: "es-ES", policyVersion: "v1" }).success).toBe(true);
    expect(CapturePolicySchema.safeParse({ kind: "disabled", reason: "no-consent" }).success).toBe(true);
    expect(CapturePolicySchema.safeParse({ kind: "disabled", reason: "timeout-as-wrong" }).success).toBe(false);
    expect(SpeechAttemptReceiptSchema.safeParse({ version: "speech-attempt-receipt@v1", attemptId: "a-1", digest }).success).toBe(true);
    expect(SpeechAttemptReceiptSchema.safeParse({ version: "speech-attempt-receipt@v2", attemptId: "a-1", digest }).success).toBe(false);
    expect(SpeechAttemptReceiptSchema.safeParse({ version: "speech-attempt-receipt@v1", attemptId: "a-1", digest: "short" }).success).toBe(false);
  });
  it("never accepts a learner id, transcript or oversized audio on the upload", () => {
    const body = { ref, commandId: "cmd-1", purpose: "assessed-speech", locale: "es-ES", mimeType: "audio/webm", audioBase64: "QUJDREVGR0hJSktMTU5PUA==" };
    expect(StageSpeechAttemptRequestSchema.safeParse(body).success).toBe(true);
    expect(StageSpeechAttemptRequestSchema.safeParse({ ...body, learnerId: "other" }).success).toBe(false);
    expect(StageSpeechAttemptRequestSchema.safeParse({ ...body, purpose: "dictation" }).success).toBe(false);
    expect(StageSpeechAttemptRequestSchema.safeParse({ ...body, mimeType: "text/html" }).success).toBe(false);
    expect(StageSpeechAttemptRequestSchema.safeParse({ ...body, audioBase64: "A".repeat(1_400_000) }).success).toBe(false);
    expect(StageSpeechAttemptResultSchema.safeParse({ ref, commandId: "cmd-1", status: "accepted", receipt: { version: "speech-attempt-receipt@v1", attemptId: "a", digest }, transcript: null }).success).toBe(true);
  });
});
