/**
 * P4 (D01 handoff) — the ONE constraint engine for representation.v1.
 *
 * learning-svc owns the lesson (position, offers, receipts, atomic apply) and
 * supplies the AUTHORED presentation sources it holds (prompt, simplePrompt,
 * anotherWay, visual, readAloud — reviewed template content, never composed
 * text). THIS route owns the constraints: interest stop/pause, sensory
 * cautions, age bands and repetition fatigue all come from the same
 * `resolveInterestContext` the planner uses — learning-svc never re-reads the
 * interest/sensory stores and re-decides (contract ruling D01 §1).
 *
 *   POST /api/internal/tutor/representations/generate
 *     mode "probe":    availability per kind (offers read; no side effects)
 *     mode "generate": the final presentation for ONE kind; a THEMED
 *                      delivery records `learner_theme_uses` (fatigue, B10)
 *
 * Named internal service callers only (the global auth hook maps a valid
 * x-service-token to role "service"); a human bearer token is refused —
 * learners reach representations only through learning-svc's authorized
 * routes. Generation is deterministic: the themed prompt is a fixed framing
 * template over the theme registry's reviewed nouns plus the authored base
 * text — no model composes learner copy here (B03.2's validated model path
 * can replace this generator later without changing the wire).
 */
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { explainThemeChoice } from "@aivo/special-interest-engine";
import { emitTutorAudit } from "../lib/audit.js";
import { resolveInterestContext, recordThemeDeliveries } from "../lib/interestLoader.js";

export const GENERATABLE_KINDS = ["nature_example", "plain_example", "another_example"] as const;
export type GeneratableKind = (typeof GENERATABLE_KINDS)[number];

interface SourceTexts {
  prompt: string;
  simplePrompt?: string | null;
  anotherWay?: string | null;
  readAloud?: string | null;
  stepKind: string;
  /** The authored step visual, passed through verbatim when kept. */
  visual?: unknown;
}

/** Offers-read availability for one kind (no side effects). */
export interface KindAvailability {
  kind: string;
  available: boolean;
  unavailableReason:
    | "content_unavailable"
    | "theme_stopped"
    | "theme_paused"
    | "quota_exhausted"
    | "profile_withdrawn"
    | "not_supported_for_step"
    | null;
}

const LOOSE = { type: "object", additionalProperties: true } as const;

/** Deterministic rng from a seed string — same request, same noun. */
function seededRng(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return () => {
    // xorshift over the fnv seed — stable, test-reproducible.
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 10_000) / 10_000;
  };
}

function themeAvailability(explain: ReturnType<typeof explainThemeChoice>): KindAvailability {
  if (explain.theme) return { kind: "nature_example", available: true, unavailableReason: null };
  if (explain.blockedSkipped.length > 0) {
    return { kind: "nature_example", available: false, unavailableReason: "theme_stopped" };
  }
  if (explain.fatigueSkipped.length > 0) {
    return { kind: "nature_example", available: false, unavailableReason: "theme_paused" };
  }
  return { kind: "nature_example", available: false, unavailableReason: "content_unavailable" };
}

export function registerInternalRepresentationRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/internal/tutor/representations/generate",
    {
      schema: {
        tags: ["internal"],
        operationId: "generateRepresentation",
        summary: "Constraint-checked representation presentation for learning-svc (internal)",
        body: LOOSE,
        response: { 200: LOOSE, 403: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const auth = (request as { auth?: { role?: string } }).auth;
      if (auth?.role !== "service") {
        return reply.code(403).send({
          error: "representation generation is an internal service surface",
          code: "internal_only",
        });
      }
      const body = (request.body ?? {}) as Record<string, unknown>;
      const tenantId = typeof body.tenantId === "string" ? body.tenantId : null;
      const learnerId = typeof body.learnerId === "string" ? body.learnerId : null;
      const tutorSlug = typeof body.tutorSlug === "string" ? body.tutorSlug : null;
      const gradeBand = typeof body.gradeBand === "string" ? body.gradeBand : undefined;
      const mode = body.mode === "probe" ? "probe" : "generate";
      const seed = typeof body.seed === "string" ? body.seed : `${learnerId}:${tutorSlug}`;
      const sources = (body.sources ?? null) as SourceTexts | null;
      if (!tenantId || !learnerId || !tutorSlug || (mode === "generate" && !sources?.prompt)) {
        return reply.code(422).send({ error: "tenantId, learnerId, tutorSlug and sources are required", code: "validation" });
      }

      // The ONE constraint engine: stop/pause (excludeSlugs), sensory
      // cautions, age band and the persisted fatigue window, exactly as the
      // planner resolves them. Unreadable constraints → no theming, honestly.
      const ctx = await resolveInterestContext(db, learnerId, undefined, { gradeBand });
      const explain =
        ctx.interestProfile && ctx.themeOptions
          ? explainThemeChoice(ctx.interestProfile, ctx.themeOptions)
          : { theme: null, reasonCode: null, fatigueSkipped: [], blockedSkipped: [] };

      const plainOk = typeof sources?.simplePrompt === "string" && sources.simplePrompt.length > 0;
      const anotherOk = typeof sources?.anotherWay === "string" && sources.anotherWay.length > 0;
      const offers: KindAvailability[] = [
        themeAvailability(explain),
        { kind: "plain_example", available: plainOk, unavailableReason: plainOk ? null : "not_supported_for_step" },
        { kind: "another_example", available: anotherOk, unavailableReason: anotherOk ? null : "not_supported_for_step" },
      ];
      if (mode === "probe") return { mode: "probe", offers };

      const kind = body.kind as GeneratableKind;
      if (!(GENERATABLE_KINDS as readonly string[]).includes(kind)) {
        return reply.code(422).send({ error: "kind must be a generatable representation kind", code: "validation" });
      }
      const availableAlternatives = offers
        .filter((o) => o.available && o.kind !== kind)
        .map((o) => o.kind);
      const refuse = (reason: KindAvailability["unavailableReason"]) => ({
        mode: "generate" as const,
        ok: false as const,
        // The receipt Failure vocabulary is fixed; offer-level reasons map
        // onto content_unavailable for the learner-facing failure while the
        // offers read keeps the precise reason.
        code: "content_unavailable" as const,
        offersReason: reason,
        retryable: false,
        alternatives: availableAlternatives,
      });

      const base = sources!;
      let prompt: string;
      let visual: unknown = base.visual ?? null;
      let themeSlug: string | null = null;
      let themeLabel: string | null = null;

      if (kind === "plain_example") {
        if (!plainOk) return refuse("not_supported_for_step");
        // The authored plain wording IS the representation — theme removed,
        // reviewed copy only.
        prompt = base.simplePrompt!;
      } else if (kind === "another_example") {
        if (!anotherOk) return refuse("not_supported_for_step");
        // The authored alternate representation; on an asking step the ask
        // survives after it.
        prompt = base.stepKind === "teach" ? base.anotherWay! : `${base.anotherWay!} ${base.prompt}`;
      } else {
        const theme = explain.theme;
        if (!theme) return refuse(themeAvailability(explain).unavailableReason);
        const rng = seededRng(seed);
        const noun = theme.nouns.length
          ? theme.nouns[Math.floor(rng() * theme.nouns.length)]!
          : theme.label.toLowerCase();
        // Deterministic framing over REGISTERED theme vocabulary + the
        // authored base — never model-composed learner copy.
        const framing = `Picture ${noun} while you work on this.`;
        const baseText = base.anotherWay ?? base.simplePrompt ?? base.prompt;
        prompt = base.stepKind === "teach" ? `${framing} ${baseText}` : `${framing} ${base.prompt}`;
        visual = { type: "scene", emoji: "✨", caption: `${theme.label}` };
        themeSlug = theme.slug;
        themeLabel = theme.label;
        // A DELIVERED themed representation is a theme delivery: the fatigue
        // window must see it (ruling D01 §6b; migration 0360).
        await recordThemeDeliveries(db, { tenantId, learnerId, tutorKey: tutorSlug, slugs: [theme.slug] });
        // Hash-chained audit: which service generated which themed
        // representation for which learner — attribution only, no content.
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_REPRESENTATION_GENERATED",
          tenantId,
          learnerId,
          details: { tutorSlug, kind, themeSlug: theme.slug, requestedVia: "learning-svc" },
        });
      }

      const narrationText = base.readAloud && kind !== "plain_example" ? `${prompt}` : prompt;
      return {
        mode: "generate",
        ok: true,
        presentation: {
          prompt,
          visual,
          narration: { text: narrationText },
          themeSlug,
          themeLabel,
        },
        constraintDigest: createHash("sha256")
          .update(JSON.stringify({ kind, prompt, themeSlug }))
          .digest("hex")
          .slice(0, 24),
      };
    },
  );
}
