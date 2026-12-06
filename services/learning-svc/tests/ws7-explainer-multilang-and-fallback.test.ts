import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { requestExplainerRender } from "../src/services/explainer-render-jobs.js";
import { mediaForAsset, renderInfoFor } from "../src/services/lesson-explanations.js";

function makeRenderRequestDb(args: {
  asset: { id: string; status: string; generationStrategy: string; locale: string; tutorSlug: string } | null;
  existingJob?: any | null;
  queueDepth?: number;
  quotaUsed?: number;
}) {
  let selectCall = 0;
  let insertedJob: any = null;
  return {
    select() {
      const callIndex = selectCall++;
      return {
        from() {
          return {
            where() {
              if (callIndex === 0) return Promise.resolve(args.asset ? [args.asset] : []);
              if (callIndex === 1) return Promise.resolve(args.existingJob ? [args.existingJob] : []);
              if (callIndex === 2) return Promise.resolve([{ depth: args.queueDepth ?? 0 }]);
              if (callIndex === 3) {
                return Promise.resolve([
                  insertedJob ?? { id: "job-created-1", status: "queued" },
                ]);
              }
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    insert() {
      return {
        values(vals: any) {
          if (vals?.assetId) {
            insertedJob = { id: "job-created-1", status: vals.status ?? "queued", ...vals };
          }
          return {
            onConflictDoUpdate() {
              return {
                returning() {
                  return Promise.resolve([{ used: args.quotaUsed ?? 1 }]);
                },
              };
            },
            onConflictDoNothing() {
              return Promise.resolve([]);
            },
          };
        },
      };
    },
    update() {
      return {
        set() {
          return {
            where() {
              return Promise.resolve([]);
            },
          };
        },
      };
    },
  };
}

function makeRenderStateDb(args: {
  job: any | null;
  renditions?: any[];
}) {
  let selectCall = 0;
  return {
    select() {
      const callIndex = selectCall++;
      return {
        from() {
          return {
            leftJoin() {
              return this;
            },
            where() {
              if (callIndex === 0) return Promise.resolve(args.job ? [args.job] : []);
              if (callIndex === 1) return Promise.resolve(args.renditions ?? []);
              return Promise.resolve([]);
            },
          };
        },
      };
    },
  };
}

describe("WS7 — multi-language explainer render admission and timeout storyboard fallback", () => {
  it("refuses Spanish (es) assets when only English libflite fallback is configured", async () => {
    const db = makeRenderRequestDb({
      asset: {
        id: "asset-es-1",
        status: "active",
        generationStrategy: "profile_cell",
        locale: "es",
        tutorSlug: "gauss",
      },
    });
    const outcome = await requestExplainerRender(db, {
      assetId: "asset-es-1",
      tenantId: "tenant-1",
      env: {},
    });
    assert.deepEqual(outcome, { status: "unavailable", reasonCode: "language_unsupported" });
  });

  it("admits Spanish (es) and world-language (lingua) assets when owned multi-language TTS is configured", async () => {
    const esDb = makeRenderRequestDb({
      asset: {
        id: "asset-es-2",
        status: "active",
        generationStrategy: "profile_cell",
        locale: "es-MX",
        tutorSlug: "gauss",
      },
    });
    const esOutcome = await requestExplainerRender(esDb, {
      assetId: "asset-es-2",
      tenantId: "tenant-1",
      env: { AIVO_OWNED_TTS_URL: "http://ai-svc:3000" },
    });
    assert.equal(esOutcome.status, "queued");

    const linguaDb = makeRenderRequestDb({
      asset: {
        id: "asset-lingua-1",
        status: "active",
        generationStrategy: "profile_cell",
        locale: "es",
        tutorSlug: "lingua",
      },
    });
    const linguaOutcome = await requestExplainerRender(linguaDb, {
      assetId: "asset-lingua-1",
      tenantId: "tenant-1",
      env: { AIVO_OWNED_TTS_ENABLED: "true", AI_SVC_URL: "http://ai-svc:3000" },
    });
    assert.equal(linguaOutcome.status, "queued");
  });

  it("refuses lingua tutor when owned multi-language TTS is absent", async () => {
    const db = makeRenderRequestDb({
      asset: {
        id: "asset-lingua-en",
        status: "active",
        generationStrategy: "profile_cell",
        locale: "en",
        tutorSlug: "lingua",
      },
    });
    const outcome = await requestExplainerRender(db, {
      assetId: "asset-lingua-en",
      tenantId: "tenant-1",
      env: {},
    });
    assert.deepEqual(outcome, {
      status: "unavailable",
      reasonCode: "target_language_voice_unqualified",
    });
  });

  it("keeps a scaled render pending through its retry budget, then falls back to the storyboard", async () => {
    const job = {
      id: "job-stuck-1",
      status: "running",
      durationMs: 240_000,
      maxAttempts: 3,
      startedAt: new Date("2026-11-27T12:00:00.000Z"),
      queuedAt: new Date("2026-11-27T11:59:50.000Z"),
      lastError: "render_timeout:720000ms",
    };
    const args = {
      lessonSessionId: "session-1",
      assetId: "asset-1",
      env: { EXPLAINER_RENDER_JOB_TIMEOUT_MS: "300000", EXPLAINER_RENDER_JOB_TIMEOUT_CAP_MS: "1200000" },
    };
    const pending = await mediaForAsset(makeRenderStateDb({ job }), {
      ...args,
      now: new Date("2026-11-27T12:13:00.000Z"),
    });
    assert.equal(pending.render.status, "running");
    assert.equal(pending.render.pending, true);

    const result = await mediaForAsset(makeRenderStateDb({ job }), {
      ...args,
      now: new Date("2026-11-27T12:40:00.000Z"),
    });
    assert.equal(result.render.status, "failed");
    assert.equal(result.render.pending, false);
    assert.equal(result.render.reasonCode, "render_timeout");
    assert.equal(result.fallbackReason, "render_timeout");
    assert.equal(result.playbackMode, "storyboard_client_tts");
    assert.equal(result.media, undefined);
  });

  it("reports render_dead_lettered and storyboard_client_tts on dead-lettered failed jobs", async () => {
    const db = makeRenderStateDb({
      job: {
        id: "job-dlq-1",
        status: "failed",
        startedAt: new Date("2026-11-27T12:00:00.000Z"),
        queuedAt: new Date("2026-11-27T11:59:50.000Z"),
        lastError: "dead_letter:attempts_exhausted:ffmpeg_crash",
      },
    });
    const result = await mediaForAsset(db, {
      lessonSessionId: "session-1",
      assetId: "asset-2",
    });
    assert.equal(result.render.status, "failed");
    assert.equal(result.render.pending, false);
    assert.equal(result.fallbackReason, "render_dead_lettered");
    assert.equal(result.playbackMode, "storyboard_client_tts");
  });

  it("returns encoded_video playbackMode when ready unexpired renditions exist and propagates via renderInfoFor", async () => {
    const now = new Date("2026-11-27T12:05:00.000Z");
    const db = makeRenderStateDb({
      job: {
        id: "job-ready-1",
        status: "ready",
        startedAt: new Date("2026-11-27T12:00:00.000Z"),
        queuedAt: new Date("2026-11-27T12:00:00.000Z"),
        lastError: null,
      },
      renditions: [
        {
          id: "rend-1",
          kind: "video_mp4",
          bytes: 204800,
          width: 1280,
          height: 720,
          checksum: "sha256:abc",
          contentType: "video/mp4",
          durationMs: 42000,
          language: "es",
          expiresAt: new Date("2026-12-27T12:05:00.000Z"),
        },
      ],
    });
    const info = await renderInfoFor(db, {
      lessonSessionId: "session-9",
      assetId: "asset-9",
      tenantId: "tenant-1",
      request: false,
      env: { AIVO_LESSON_EXPLAINER_MODE: "deterministic_video" },
      now,
    });
    assert.equal(info.render?.status, "ready");
    assert.equal(info.render?.pending, false);
    assert.equal(info.playbackMode, "encoded_video");
    assert.equal(info.media?.length, 1);
    assert.equal(info.media?.[0]?.language, "es");
  });
});
