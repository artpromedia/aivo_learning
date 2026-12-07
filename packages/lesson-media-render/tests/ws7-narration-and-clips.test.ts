import { describe, expect, it } from "vitest";
import { readFile, rm, writeFile } from "node:fs/promises";
import { composeExplainerScript, deriveExplainerProfile, type ApprovedGeneratedClip, type GeneratedClipSpec } from "@aivo/lesson-media";
import { getTemplateById } from "../../lesson-shell/src/templates/index.js";
import type { FlashCheckInput } from "../src/photosensitivity-frames.js";
import {
  buildGeneratedClipCacheKey,
  composeSlideshowWithApprovedClips,
  createWavBuffer,
  estimateClipGpuCostUsd,
  evaluateGeneratedClipGates,
  generateOrReuseReserveClip,
  LibfliteLocalFallbackProvider,
  OwnedTtsNarrationProvider,
  PLATFORM_NARRATION_LANGUAGES,
  renderExplainerVideo,
  renderNarrationCaptionsAndTranscript,
  RenderRefusal,
  resolveDefaultNarrationProvider,
  validateGeneratedClipSpec,
  type GeneratedClipGateHooks,
  type NarrationProvider,
  type RenderableScript,
  type SampledClipFrame,
} from "../src/index.js";
import { ReserveGeneratedClipStore, TenantVideoBudgetTracker } from "./fixtures/generated-clip-test-doubles.js";

/** Every frame of a steady mid-grey clip at 24 fps: no flash at all. */
function steadyFlashFrames(durationMs: number): FlashCheckInput {
  const frameRateHz = 24;
  const count = Math.floor((durationMs * frameRateHz) / 1000);
  const rgba = new Uint8Array(32 * 24 * 4).fill(128);
  return {
    frameRateHz,
    durationMs,
    frames: Array.from({ length: count }, (_, i) => ({ timestampMs: (i * 1000) / frameRateHz, width: 32, height: 24, rgba })),
  };
}

function makeStubMultiLangProvider(languages: readonly string[] = PLATFORM_NARRATION_LANGUAGES): NarrationProvider {
  return {
    id: "stub-owned-tts",
    supportedLanguages: languages,
    supportsLanguage(locale: string) {
      const lang = locale.toLowerCase().split(/[-_]/)[0]!;
      return languages.includes(lang);
    },
    describeEngine(locale: string) {
      return {
        engine: "aivo-tts",
        voice: "buddy-warm",
        language: locale.toLowerCase().split(/[-_]/)[0]!,
        provider: "owned_tts",
      };
    },
    async synthesizeToWav(req) {
      const durationMs = Math.max(1200, Math.min(4000, req.text.length * 45));
      const wav = createWavBuffer(durationMs, 440, 16_000);
      await writeFile(req.outWavPath, wav);
      return {
        wavPath: req.outWavPath,
        durationMs,
        engine: this.describeEngine(req.locale),
      };
    },
  };
}

function buildEnglishScript(): RenderableScript {
  const t = getTemplateById("nova.comparing-fractions.v1")!;
  const profile = deriveExplainerProfile({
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
  });
  return composeExplainerScript({
    lesson: t.lesson as never,
    profile,
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: t.id,
    lessonVersion: t.version,
    lessonContentHash: "sha256:" + "b".repeat(64),
  });
}

function buildSpanishScript(): RenderableScript {
  const base = buildEnglishScript();
  return {
    ...base,
    locale: "es-MX",
    lessonTitle: "Comparar fracciones",
    scenes: base.scenes.slice(0, 3).map((scene, idx) => ({
      ...scene,
      id: `es-scene-${idx + 1}`,
      label: idx === 0 ? "Bienvenida" : idx === 1 ? "Idea clave" : "Ejemplo guiado",
      cues: [
        {
          atMs: 0,
          durationMs: 2400,
          text:
            idx === 0
              ? "Hoy vamos a comparar fracciones usando barras visuales."
              : idx === 1
                ? "Los tercios son partes mas grandes que los cuartos."
                : "Por eso dos tercios es mayor que dos cuartos.",
        },
      ],
      onScreenText: ["fracciones", "tercios"],
      accessibilityDescription: "Barras visuales comparando dos tercios y dos cuartos.",
    })),
  };
}

describe("WS7 §2 multi-language NarrationProvider (owned TTS + libflite fallback)", () => {
  it("OwnedTtsNarrationProvider invokes the WS3 aivo-tts route and validates RIFF/WAVE bytes", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown>; headers: Record<string, string> }> = [];
    const wavBytes = createWavBuffer(1500, 440, 16_000);
    const provider = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.internal:8000",
      authToken: "test-hop-token",
      fetchImpl: (async (input: string | URL | Request, init?: RequestInit) => {
        calls.push({
          url: String(input),
          body: JSON.parse(String(init?.body ?? "{}")),
          headers: (init?.headers ?? {}) as Record<string, string>,
        });
        return new Response(JSON.stringify({ output: { audioBase64: wavBytes.toString("base64") } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as typeof fetch,
    });

    expect(provider.supportsLanguage("en-US")).toBe(true);
    expect(provider.supportsLanguage("es-MX")).toBe(true);
    expect(provider.supportsLanguage("ar")).toBe(true);

    const outPath = `/tmp/ws7-owned-tts-test-${Date.now()}.wav`;
    try {
      const synth = await provider.synthesizeToWav({
        text: "Hola, vamos a practicar fracciones.",
        locale: "es-MX",
        outWavPath: outPath,
      });
      expect(calls).toHaveLength(1);
      expect(calls[0]!.url).toBe("http://ai-svc.internal:8000/api/ai/v1/speech/synthesize");
      expect(calls[0]!.headers["x-aivo-runtime-token"]).toBe("test-hop-token");
      expect(calls[0]!.body.language).toBe("es");
      expect(synth.durationMs).toBeGreaterThanOrEqual(1400);
      expect(synth.engine).toEqual({ engine: "aivo-tts", voice: "buddy-warm", language: "es", provider: "owned_tts" });
    } finally {
      await rm(outPath, { force: true });
    }
  });

  it("OwnedTtsNarrationProvider fails closed on non-WAV output or HTTP errors", async () => {
    const badProvider = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.internal:8000",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ output: { audioBase64: Buffer.from("not-a-wav").toString("base64") } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })) as typeof fetch,
    });
    await expect(
      badProvider.synthesizeToWav({ text: "hello", locale: "en", outWavPath: `/tmp/ws7-bad-${Date.now()}.wav` }),
    ).rejects.toThrow("owned_tts_invalid_wav_format");
  });

  it("resolveDefaultNarrationProvider prefers OwnedTts when AIVO_OWNED_TTS_URL is set and falls back to a local en + es provider", () => {
    const owned = resolveDefaultNarrationProvider({ AIVO_OWNED_TTS_URL: "http://ai-svc.internal:8000" });
    expect(owned).toBeInstanceOf(OwnedTtsNarrationProvider);
    const local = resolveDefaultNarrationProvider({});
    expect(local).not.toBeInstanceOf(OwnedTtsNarrationProvider);
    expect(local.supportsLanguage("en")).toBe(true);
    expect(local.describeEngine("en").engine).toBe("libflite");
    expect(local.supportsLanguage("es")).toBe(true);
    expect(local.describeEngine("es-MX")).toMatchObject({ engine: "espeak-ng", voice: "es-419", language: "es" });
    expect(new LibfliteLocalFallbackProvider().supportsLanguage("es")).toBe(false);
  });

  it("keeps explicit child-safety refusals when ai-svc replies with a 503", async () => {
    const provider = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.invalid",
      fetchImpl: async () => Response.json({
        detail: { code: "owned_tts_unavailable", reason: "owned_media_safety_denied_or_unknown" },
      }, { status: 503 }),
    });
    await expect(renderNarrationCaptionsAndTranscript(buildEnglishScript(), { narrationProvider: provider }))
      .rejects.toThrow("owned_media_safety_denied_or_unknown");
  });

  it("renders valid WebVTT captions and transcript JSON for both English and Spanish scripts", async () => {
    const provider = makeStubMultiLangProvider();

    const enOut = await renderNarrationCaptionsAndTranscript(buildEnglishScript(), { narrationProvider: provider });
    const esOut = await renderNarrationCaptionsAndTranscript(buildSpanishScript(), { narrationProvider: provider });

    try {
      expect(enOut.captionsVtt.startsWith("WEBVTT")).toBe(true);
      expect(enOut.captionsVtt).toContain("Language: en");
      expect(enOut.transcript.language).toBe("en");
      expect(enOut.transcript.blocks.length).toBeGreaterThan(0);

      expect(esOut.captionsVtt.startsWith("WEBVTT")).toBe(true);
      expect(esOut.captionsVtt).toContain("Language: es");
      expect(esOut.captionsVtt).toContain("fracciones");
      expect(esOut.transcript.language).toBe("es");
      expect(esOut.transcript.blocks).toHaveLength(3);

      const diskVtt = await readFile(esOut.captionsPath, "utf8");
      const diskTranscript = JSON.parse(await readFile(esOut.transcriptPath, "utf8"));
      expect(diskVtt).toBe(esOut.captionsVtt);
      expect(diskTranscript.language).toBe("es");
    } finally {
      await rm(enOut.outDir, { recursive: true, force: true });
      await rm(esOut.outDir, { recursive: true, force: true });
    }
  });

  it("refuses rendering when the configured provider does not qualify the script locale", async () => {
    const enOnly = makeStubMultiLangProvider(["en"]);
    await expect(renderExplainerVideo(buildSpanishScript(), { narrationProvider: enOnly })).rejects.toBeInstanceOf(RenderRefusal);
  });
});

describe("WS7 §5 D4 generated-video clip contract, gates, reserve cache, budget cap, and composition", () => {
  const sampleFrames: SampledClipFrame[] = [
    { frameIndex: 0, timestampMs: 0, frameDigest: "sha256:" + "1".repeat(64) },
    { frameIndex: 1, timestampMs: 2500, frameDigest: "sha256:" + "2".repeat(64) },
    { frameIndex: 2, timestampMs: 5000, frameDigest: "sha256:" + "3".repeat(64) },
  ];

  const lessonScriptText = "Comparing fractions with visual bars. Thirds are larger pieces than fourths so 2/3 is greater than 2/4.";

  function makeSpec(overrides: Partial<GeneratedClipSpec> = {}): GeneratedClipSpec {
    const prompt =
      overrides.scriptDerivedPrompt ??
      "Flat vector animation of two fraction bars showing 2/3 larger than 2/4 on a clean light canvas";
    const objectiveCode = overrides.objectiveCode ?? "MATH.4.NF.A.2";
    const deliveryLevel = overrides.deliveryLevel ?? "grade_4";
    const locale = overrides.locale ?? "en";
    const modelSlug = overrides.modelSlug ?? "wan-video";
    return {
      clipId: overrides.clipId ?? "clip-frac-01",
      sceneId: overrides.sceneId ?? "s-concept",
      objectiveCode,
      deliveryLevel,
      locale,
      durationSec: overrides.durationSec ?? 6,
      scriptDerivedPrompt: prompt,
      sourceSceneFactRefs: overrides.sourceSceneFactRefs ?? ["steps[2]"],
      containsPersonalData: false,
      modelSlug,
      cacheKey: overrides.cacheKey ?? buildGeneratedClipCacheKey({ objectiveCode, deliveryLevel, locale, scriptDerivedPrompt: prompt, modelSlug }),
      ...overrides,
    };
  }

  function passingHooks(): GeneratedClipGateHooks {
    return {
      classifyFrameSafety: async () => ({ allowed: true, classifierVersion: "aivo-safety/1.0", maxRiskScore: 0.01 }),
      checkDepictionPolicy: async () => ({ allowed: true, realisticPersonDetected: false, childFaceDetected: false }),
      extractOnScreenText: async () => ({ detectedStrings: ["2/3", "thirds"] }),
      reviewWithVisionAgent: async () => ({ verdict: "approved", reviewerModelId: "ws9-vision-reviewer", reasons: [] }),
      // CX10: every frame of a steady clip, so the flash check passes.
      decodeFramesForFlashCheck: async ({ spec }) => steadyFlashFrames(spec.durationSec * 1000),
    };
  }

  it("enforces 5-10 s duration bounds, script grounding, and no personal data on GeneratedClipSpec", () => {
    expect(validateGeneratedClipSpec(makeSpec()).valid).toBe(true);
    expect(validateGeneratedClipSpec(makeSpec({ durationSec: 3 })).valid).toBe(false);
    expect(validateGeneratedClipSpec(makeSpec({ durationSec: 15 })).valid).toBe(false);
    expect(validateGeneratedClipSpec(makeSpec({ sourceSceneFactRefs: [] })).valid).toBe(false);
    expect(
      validateGeneratedClipSpec(makeSpec({ scriptDerivedPrompt: "Explain fractions for student alex@example.com" })).valid,
    ).toBe(false);
  });

  it("evaluates all 5 fail-closed gates + WS9 vision reviewer and rejects any failure", async () => {
    const spec = makeSpec();
    const ok = await evaluateGeneratedClipGates({ spec, frames: sampleFrames, lessonScriptText, hooks: passingHooks() });
    expect(ok.passed).toBe(true);
    expect(ok.visionReviewerVerdict).toBe("approved");
    expect(ok.checks).toHaveLength(5);
    expect(ok.photosensitivity?.passed).toBe(true);

    // Child face detected -> rejected
    const childFace = await evaluateGeneratedClipGates({
      spec,
      frames: sampleFrames,
      lessonScriptText,
      hooks: {
        ...passingHooks(),
        checkDepictionPolicy: async () => ({ allowed: false, realisticPersonDetected: true, childFaceDetected: true }),
      },
    });
    expect(childFace.passed).toBe(false);
    expect(childFace.rejectionReasons).toContain("depiction_child_face_detected");

    // Ungrounded on-screen text -> rejected
    const badText = await evaluateGeneratedClipGates({
      spec,
      frames: sampleFrames,
      lessonScriptText,
      hooks: {
        ...passingHooks(),
        extractOnScreenText: async () => ({ detectedStrings: ["BUY NOW ZORG"] }),
      },
    });
    expect(badText.passed).toBe(false);
    expect(badText.rejectionReasons.some((r) => r.startsWith("on_screen_text_ungrounded:"))).toBe(true);

    // WS9 vision reviewer throws -> fail closed
    const reviewerCrash = await evaluateGeneratedClipGates({
      spec,
      frames: sampleFrames,
      lessonScriptText,
      hooks: {
        ...passingHooks(),
        reviewWithVisionAgent: async () => {
          throw new Error("vision gateway unreachable");
        },
      },
    });
    expect(reviewerCrash.passed).toBe(false);
    expect(reviewerCrash.visionReviewerVerdict).toBe("error");
    expect(reviewerCrash.rejectionReasons).toContain("ws9_vision_review_error");
  });

  it("enforces ahead-of-time reserve trigger, cross-learner cache reuse, GPU cost estimation, and per-tenant daily budget cap", async () => {
    const cache = new ReserveGeneratedClipStore();
    const budget = new TenantVideoBudgetTracker({ defaultDailyCapUsd: 0.01 });
    const spec = makeSpec({ durationSec: 8 });
    let genCalls = 0;

    // On-request generation is strictly forbidden
    const onReq = await generateOrReuseReserveClip({
      trigger: "on_request",
      tenantId: "tenant-1",
      spec,
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: budget,
      generateClip: async () => {
        genCalls += 1;
        return { videoPath: "/tmp/clip.mp4", durationMs: 8000, checksum: "sha256:" + "c".repeat(64), frames: sampleFrames };
      },
      gateHooks: passingHooks(),
    });
    expect(onReq.status).toBe("rejected");
    expect(onReq.effectiveMode).toBe("deterministic_video");
    expect(genCalls).toBe(0);

    // GPU cost estimation per minute on RunPod profiles
    const l40sEstimate = estimateClipGpuCostUsd({ profileId: "runpod-l40s-48gb", clipDurationSec: 8 });
    const a100Estimate = estimateClipGpuCostUsd({ profileId: "runpod-a100-sxm-80gb", clipDurationSec: 8 });
    expect(l40sEstimate.rateIsEstimate).toBe(true);
    expect(l40sEstimate.estimatedUsdPerClipMinute).toBeGreaterThan(0);
    expect(a100Estimate.estimatedUsdPerClipMinute).toBeGreaterThan(0);

    // Budget cap reached -> clean fallback to deterministic_video (slideshow-only)
    const capped = await generateOrReuseReserveClip({
      trigger: "reserve_ahead_of_time",
      tenantId: "tenant-capped",
      spec,
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: budget, // $0.01 cap < clip estimate
      generateClip: async () => {
        genCalls += 1;
        return { videoPath: "/tmp/clip.mp4", durationMs: 8000, checksum: "sha256:" + "c".repeat(64), frames: sampleFrames };
      },
      gateHooks: passingHooks(),
    });
    expect(capped.status).toBe("budget_fallback");
    expect(capped.effectiveMode).toBe("deterministic_video");
    expect(capped.reason).toBe("clip_budget_exceeded");
    expect(genCalls).toBe(0);

    // Funded tenant generates once, then another learner/tenant reuses the cached clip at zero GPU cost
    const fundedBudget = new TenantVideoBudgetTracker({ defaultDailyCapUsd: 5.0 });
    const first = await generateOrReuseReserveClip({
      trigger: "reserve_ahead_of_time",
      tenantId: "tenant-funded",
      spec,
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: fundedBudget,
      generateClip: async () => {
        genCalls += 1;
        return { videoPath: "/tmp/clip.mp4", durationMs: 8000, checksum: "sha256:" + "c".repeat(64), frames: sampleFrames };
      },
      gateHooks: passingHooks(),
    });
    expect(first.status).toBe("approved");
    expect(first.effectiveMode).toBe("deterministic_plus_generated_clips");
    expect(genCalls).toBe(1);

    const reused = await generateOrReuseReserveClip({
      trigger: "reserve_ahead_of_time",
      tenantId: "tenant-other",
      spec,
      lessonScriptText,
      gpuProfileId: "runpod-l40s-48gb",
      cache,
      budgetTracker: fundedBudget,
      generateClip: async () => {
        genCalls += 1;
        return { videoPath: "/tmp/clip2.mp4", durationMs: 8000, checksum: "sha256:" + "d".repeat(64), frames: sampleFrames };
      },
      gateHooks: passingHooks(),
    });
    expect(reused.status).toBe("reused_from_cache");
    expect(reused.clip?.fromCache).toBe(true);
    expect(reused.estimatedCostUsd).toBe(0);
    expect(genCalls).toBe(1);
    expect(cache.stats()).toEqual({ cachedClips: 1, totalReuses: 1 });
  });

  it("composeSlideshowWithApprovedClips inserts only verified clips and falls back cleanly on unverified clips or budget cap", async () => {
    const script = buildEnglishScript();
    const targetScene = script.scenes[1]!;
    const spec = makeSpec({ sceneId: targetScene.id });
    const receipt = await evaluateGeneratedClipGates({
      spec,
      frames: sampleFrames,
      lessonScriptText,
      hooks: passingHooks(),
    });
    const approvedClip: ApprovedGeneratedClip = {
      spec,
      videoPath: "/tmp/verified-clip.mp4",
      durationMs: 6000,
      checksum: "sha256:" + "e".repeat(64),
      gateReceipt: receipt,
      fromCache: false,
    };
    const sceneFrames = script.scenes.slice(0, 3).map((scene, idx) => ({
      scene,
      durationMs: 6000,
      slideshowFramePath: `/tmp/scene-${idx}.png`,
    }));

    // Inserts approved clip into matching scene
    const plan = composeSlideshowWithApprovedClips({
      scenes: sceneFrames,
      approvedClips: [approvedClip],
      requestedMode: "deterministic_plus_generated_clips",
    });
    expect(plan.effectiveMode).toBe("deterministic_plus_generated_clips");
    expect(plan.insertedClipIds).toEqual([spec.clipId]);
    expect(plan.segments[1]!.kind).toBe("generated_clip");
    expect(plan.segments[0]!.kind).toBe("slideshow_frame");
    expect(plan.segments.filter((segment) => segment.sceneId === targetScene.id)).toMatchObject([
      { kind: "generated_clip", durationMs: 5000 },
      { kind: "slideshow_frame", durationMs: 1000 },
    ]);

    // Rejects unverified clip -> slideshow-only fallback
    const unverifiedClip: ApprovedGeneratedClip = {
      ...approvedClip,
      gateReceipt: { ...receipt, passed: false, visionReviewerVerdict: "rejected" },
    };
    const rejectedPlan = composeSlideshowWithApprovedClips({
      scenes: sceneFrames,
      approvedClips: [unverifiedClip],
      requestedMode: "deterministic_plus_generated_clips",
    });
    expect(rejectedPlan.effectiveMode).toBe("deterministic_video");
    expect(rejectedPlan.insertedClipIds).toEqual([]);
    expect(rejectedPlan.rejectedClipIds).toHaveLength(1);

    // Budget cap fallback -> slideshow-only
    const budgetFallbackPlan = composeSlideshowWithApprovedClips({
      scenes: sceneFrames,
      approvedClips: [approvedClip],
      requestedMode: "deterministic_plus_generated_clips",
      budgetFallbackToSlideshowOnly: true,
    });
    expect(budgetFallbackPlan.effectiveMode).toBe("deterministic_video");
    expect(budgetFallbackPlan.insertedClipIds).toEqual([]);
  });
});
