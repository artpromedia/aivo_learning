import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { composeExplainerScript, deriveExplainerProfile, type LessonExplainerDescriptor } from "@aivo/lesson-media";
import { getTemplateById } from "@aivo/lesson-shell";
import {
  buildTimedOutStoryboardFallbackDescriptor,
  runRenderWorkerOnce,
  type ExplainerDeadLetterEntry,
  type ExplainerQueueDepthSnapshot,
  type RenderWorkerOptions,
} from "../src/workers/explainer-render-worker.js";
import type { ExplainerMediaStorage } from "../src/services/explainer-media-storage.js";
import { scaledRenderJobTimeoutMs } from "../src/services/explainer-render-jobs.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function makeStoryboard() {
  const tpl = getTemplateById("nova.comparing-fractions.v1")!;
  return composeExplainerScript({
    lesson: tpl.lesson as never,
    profile: deriveExplainerProfile({
      renderProfile: {
        readAloudAuto: false,
        chunking: false,
        reducedChoices: false,
        largeText: false,
        visualsFirst: true,
        simplifiedCopy: false,
        confidenceGoal: false,
        extraWaitTime: false,
      },
      pacing: "moderate",
      locale: "en",
      tutorSlug: "nova",
    }),
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: tpl.id,
    lessonVersion: tpl.version,
    lessonContentHash: "sha256:" + "9".repeat(64),
  });
}

function makeFakeStorage(): ExplainerMediaStorage {
  return {
    put: async () => undefined,
    get: async () => null,
    delete: async () => undefined,
  };
}

describe("WS7 §1 explainer render worker staging Helm values, timeout, dead-letter, and storyboard fallback", () => {
  it("defines staging Helm values with required timeout, retry, dead-letter, queue-depth, and /health settings without flipping prod flags", async () => {
    const helmPath = path.join(REPO_ROOT, "infra/helm/aivo-service/values-staging-explainer-render-worker.yaml");
    const yaml = await readFile(helmPath, "utf8");
    assert.match(yaml, /serviceName:\s*explainer-render-worker/);
    assert.match(yaml, /aivo-explainer-render-worker/);
    assert.match(yaml, /path:\s*\/health/);
    assert.match(yaml, /EXPLAINER_MEDIA_S3_BUCKET:/);
    assert.match(yaml, /EXPLAINER_RENDER_JOB_TIMEOUT_MS:/);
    assert.match(yaml, /EXPLAINER_RENDER_JOB_TIMEOUT_CAP_MS:\s*"1200000"/);
    assert.match(yaml, /EXPLAINER_RENDER_MAX_ATTEMPTS:/);
    assert.match(yaml, /EXPLAINER_RENDER_DEAD_LETTER_ENABLED:/);
    assert.match(yaml, /EXPLAINER_RENDER_MAX_QUEUE_DEPTH:/);
    // Production rollout flags must never be flipped here
    assert.doesNotMatch(yaml, /^\s*AIVO_LESSON_EXPLAINER_MODE:/m);
    assert.doesNotMatch(yaml, /^\s*AIVO_FEATURE_LESSON_EXPLAINERS:/m);
    assert.doesNotMatch(yaml, /^\s*AIVO_LESSON_SCRIPT_MODE:/m);
  });

  it("scales the timeout up to the cap while keeping a minimum for short scripts", () => {
    assert.equal(scaledRenderJobTimeoutMs(75_000), 300_000);
    assert.equal(scaledRenderJobTimeoutMs(240_000), 720_000);
    assert.equal(scaledRenderJobTimeoutMs(240_000, 300_000, 600_000), 600_000);
    assert.equal(scaledRenderJobTimeoutMs(600_000), 1_200_000);
  });

  it("aborts a timed-out attempt, requeues it once and dead-letters a second timeout", async () => {
    const storyboard = makeStoryboard();
    const depthSnapshots: ExplainerQueueDepthSnapshot[] = [];
    const deadLetters: ExplainerDeadLetterEntry[] = [];
    const failCalls: Array<{ jobId: string; error: string; retryable: boolean }> = [];
    let abortedAttempts = 0;
    let attempts = 0;
    let lastError: string | null = null;

    const options: RenderWorkerOptions = {
      workerId: "worker-test-1",
      storage: makeFakeStorage(),
      leaseMs: 10_000,
      jobTimeoutMs: 60,
      jobTimeoutCapMs: 60,
      maxAttempts: 3,
      deadLetterEnabled: true,
      maxQueueDepth: 50,
      queryQueueDepth: async (_db, maxQueueDepth) => ({
        queued: 4,
        running: 1,
        qualityCheck: 0,
        activeTotal: 5,
        failedOrDeadLettered: 0,
        maxQueueDepth,
        saturated: false,
        observedAt: new Date().toISOString(),
      }),
      onQueueDepth: (snap) => depthSnapshots.push(snap),
      onDeadLetter: (entry) => {
        deadLetters.push(entry);
      },
      claimJob: async () =>
        ({
          id: "job-timeout-1",
          assetId: "asset-1",
          attempts: ++attempts,
          maxAttempts: 3,
          status: "running",
          lastError,
        }) as never,
      loadAsset: async () => ({ id: "asset-1", status: "active", storyboard }),
      heartbeatJob: async () => true,
      failJob: async (_db, args) => {
        failCalls.push({ jobId: args.jobId, error: args.error, retryable: args.retryable });
        lastError = args.error;
        return args.retryable ? "requeued" : "failed";
      },
      render: async (_script, opts) =>
        new Promise((_resolve, reject) => {
          opts.signal?.addEventListener("abort", () => {
            abortedAttempts++;
            reject(opts.signal?.reason ?? new Error("aborted"));
          });
        }),
    };

    assert.equal(await runRenderWorkerOnce({} as never, options), "requeued");
    assert.equal(deadLetters.length, 0);
    assert.equal(await runRenderWorkerOnce({} as never, options), "dead_lettered");
    assert.equal(abortedAttempts, 2);
    assert.equal(depthSnapshots.length, 2);
    assert.equal(depthSnapshots[0]!.activeTotal, 5);
    assert.equal(failCalls.length, 2);
    assert.equal(failCalls[0]!.retryable, true);
    assert.equal(failCalls[0]!.error, "render_timeout:60ms");
    assert.equal(failCalls[1]!.retryable, false);
    assert.equal(failCalls[1]!.error, "dead_letter:render_timeout:60ms");
    assert.equal(deadLetters.length, 1);
    assert.equal(deadLetters[0]!.reason, "render_timeout");
  });

  it("dead-letters jobs once maxAttempts is exhausted", async () => {
    const storyboard = makeStoryboard();
    const deadLetters: ExplainerDeadLetterEntry[] = [];

    const outcome = await runRenderWorkerOnce({} as never, {
      workerId: "worker-test-2",
      storage: makeFakeStorage(),
      leaseMs: 10_000,
      jobTimeoutMs: 5_000,
      maxAttempts: 3,
      deadLetterEnabled: true,
      onDeadLetter: (entry) => {
        deadLetters.push(entry);
      },
      claimJob: async () =>
        ({
          id: "job-exhausted-1",
          assetId: "asset-2",
          attempts: 3,
          maxAttempts: 3,
          status: "running",
        }) as never,
      loadAsset: async () => ({ id: "asset-2", status: "active", storyboard }),
      heartbeatJob: async () => true,
      failJob: async (_db, args) => (args.retryable ? "requeued" : "failed"),
      render: async () => {
        throw new Error("ffmpeg_encoder_oom");
      },
    });

    assert.equal(outcome, "dead_lettered");
    assert.equal(deadLetters.length, 1);
    assert.equal(deadLetters[0]!.reason, "render_dead_lettered");
    assert.equal(deadLetters[0]!.attempts, 3);
  });

  it("buildTimedOutStoryboardFallbackDescriptor clears pending and marks storyboard + client-TTS playback", () => {
    const script = makeStoryboard();
    const pendingDescriptor: LessonExplainerDescriptor = {
      schemaVersion: "lesson-explainer/1",
      explainerId: "exp-timeout-1",
      status: "ready",
      lessonTemplateId: script.lessonTemplateId,
      lessonVersion: script.lessonVersion,
      contentHash: script.lessonContentHash,
      durationSec: Math.round(script.totalDurationMs / 1000),
      script,
      transcript: script.transcript,
      keyIdeas: script.keyIdeas,
      render: { status: "running", pending: true, narration: "synthetic_voice" },
      posterKind: "diagram",
      profileHash: "fp-1",
      canSkip: true,
      playback: { state: "not_started", progressMs: null, completedAt: null, skippedAt: null },
      source: "deterministic",
    };

    const fallback = buildTimedOutStoryboardFallbackDescriptor(pendingDescriptor, "render_timeout");
    assert.equal(fallback.status, "ready");
    assert.equal(fallback.media, undefined);
    assert.equal(fallback.render?.pending, false);
    assert.equal(fallback.render?.status, "failed");
    assert.equal(fallback.render?.reasonCode, "render_timeout");
    assert.equal(fallback.fallbackReason, "render_timeout");
    assert.equal(fallback.playbackMode, "storyboard_client_tts");
  });
});

describe("WS7 §5(a) open-weight video model candidate acquisition records", () => {
  it("records the aivo-video candidates in aivo.model-stack-candidate/1 schema with unverified fields honestly null", async () => {
    const files = ["wan-video.json", "longcat-video.json", "hunyuan-video.json", "ltx-video.json"];
    for (const file of files) {
      const raw = await readFile(path.join(REPO_ROOT, "ml/model-stack-candidates/video", file), "utf8");
      const doc = JSON.parse(raw) as Record<string, any>;
      assert.equal(doc.schema, "aivo.model-stack-candidate/1");
      // HunyuanVideo is rejected by the 2026-11-28 license screen (EU/UK/KR territory exclusion).
      assert.equal(doc.admissionClass, file === "hunyuan-video.json" ? "rejected" : "challenger_pending_acquisition");
      assert.deepEqual(doc.learnerServingAliases, []);
      assert.equal(doc.sourceRevision, null);
      assert.equal(doc.weightLicenseRecord.licenseVerificationStatus, "pending_legal_verification");
      assert.equal(doc.weightLicenseRecord.licenseTextDigest, null);
      assert.equal(doc.weightLicenseRecord.noticeDigest, null);
      assert.equal(doc.weightLicenseRecord.reviewed, false);
      assert.equal(Array.isArray(doc.artifacts), true);
      assert.ok(doc.artifacts.length > 0);
      for (const art of doc.artifacts) {
        assert.equal(art.weightsDigest, null);
        assert.equal(art.runtimeImageDigest, null);
      }
    }
  });
});
