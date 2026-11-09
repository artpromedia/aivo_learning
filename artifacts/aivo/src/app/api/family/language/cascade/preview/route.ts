/**
 * `POST /api/family/language/cascade/preview` — what a family cascade WOULD do.
 *
 * Read-only and side-effect free, so the review screen may re-run it every time the parent
 * ticks an override checkbox. The result is rendered verbatim: the client never computes
 * inheritance for itself, because a preview computed by one code path and an apply performed
 * by another is exactly how a parent comes to be shown "Mateo keeps English" and then finds
 * Mateo in Spanish. Both sides call `planCascade` from `@aivo/i18n-contract`.
 */
import { NextResponse } from "next/server";
import { authorize, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { WebLearnerLanguageRepository } from "@/server/services/family/learner-language-repository";
import {
  LEARNER_SCOPE_FIELD,
  normalizeToSupported,
  planCascade,
  type LearnerLanguageScope,
  type SupportedLocale,
} from "@aivo/i18n-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The scopes a family cascade may touch in this topology.
 *
 * `assessment` is absent deliberately — a scored benchmark may only run in a certified
 * locale, and no translated locale is certified today, so sweeping it along with a family
 * preference would quietly change the language a child is measured in. It stays a
 * per-learner decision. The web store carries only the instructional axis, so that is what
 * this topology can honestly cascade.
 */
const WEB_CASCADE_SCOPES: LearnerLanguageScope[] = ["instructional"];

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;

    const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const locale = normalizeToSupported(
      typeof input.locale === "string" ? input.locale : null,
    ) as SupportedLocale | null;
    if (!locale) {
      return NextResponse.json(
        { status: "error", code: "LOCALE_UNSUPPORTED", hint: "Unsupported locale" },
        { status: 400 },
      );
    }

    const overrideLearnerIds = Array.isArray(input.overrideLearnerIds)
      ? input.overrideLearnerIds.filter((v): v is string => typeof v === "string")
      : [];

    const db = await getDb();
    const repo = new WebLearnerLanguageRepository({
      db,
      tenantId: auth.actor.tenantId,
    });
    const family = await repo.listForFamily(auth.actor.id);
    // Same guardianship gate as the apply endpoint: a caller who guards no learners gets a
    // refusal, not an empty preview a client could mistake for a permitted-but-quiet state.
    if (family.length === 0) {
      return NextResponse.json(
        { status: "error", code: "LANGUAGE_PREFERENCE_FORBIDDEN", hint: "Caller has no guarded learners" },
        { status: 403 },
      );
    }
    const plans = planCascade(family, WEB_CASCADE_SCOPES, overrideLearnerIds);
    const byId = new Map(family.map((l) => [l.learnerId, l]));

    const learners = plans.map((plan) => {
      const record = byId.get(plan.learnerId)!;
      const preservedValues: Partial<Record<LearnerLanguageScope, SupportedLocale>> = {};
      for (const scope of plan.preservedScopes) {
        const value = record[LEARNER_SCOPE_FIELD[scope]];
        // A preserved scope always has a value — that IS what preserved means here — but the
        // narrowing keeps the type honest rather than asserting it.
        if (value !== null) preservedValues[scope] = value;
      }
      return { ...plan, preservedValues, setAt: record.setAt };
    });

    return NextResponse.json({
      status: "ok",
      data: {
        locale,
        scopes: WEB_CASCADE_SCOPES,
        learners,
        counts: {
          willChange: learners.filter((l) => l.outcome === "will_change").length,
          preserved: learners.filter((l) => l.outcome === "preserved").length,
          partiallyPreserved: learners.filter((l) => l.outcome === "partially_preserved").length,
        },
      },
    });
  });
}
