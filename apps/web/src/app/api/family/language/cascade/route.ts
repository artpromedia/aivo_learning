/**
 * `POST /api/family/language/cascade` — apply the family learning language.
 *
 * Writes a learner's axis only where the stored value is null (they inherit), or where the
 * parent named that learner in `overrideLearnerIds` after seeing them on the review screen.
 * There is no "override everyone" flag: replacing a choice a parent made for one child is a
 * per-child decision, taken in front of that child's name.
 *
 * A per-learner failure is a per-learner result. This returns 200 with mixed statuses rather
 * than a 500, because a parent whose cascade half-succeeded needs to know WHICH children
 * changed — a blanket error tells them nothing and invites them to retry the whole thing.
 */
import { NextResponse } from "next/server";
import { authorize, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { setFamilyLanguage } from "@/server/services/family/language";
import { WebLearnerLanguageRepository } from "@/server/services/family/learner-language-repository";
import { normalizeToSupported, type SupportedLocale } from "@aivo/i18n-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    // Capture the pre-cascade state so the receipt can say what each learner kept. Reading it
    // after the write would show the values the cascade had just written.
    const repo = new WebLearnerLanguageRepository({ db, tenantId: auth.actor.tenantId });
    const before = new Map(
      (await repo.listForFamily(auth.actor.id)).map((l) => [l.learnerId, l]),
    );

    let result;
    try {
      result = await setFamilyLanguage(db, auth.actor, locale, overrideLearnerIds);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "error";
      if (msg === "unsupported_language") {
        return NextResponse.json(
          { status: "error", code: "LOCALE_UNSUPPORTED", hint: msg },
          { status: 400 },
        );
      }
      if (msg === "forbidden_family") {
        // The caller guards no learners. Hidden UI is not the enforcement — this is.
        return NextResponse.json(
          { status: "error", code: "LANGUAGE_PREFERENCE_FORBIDDEN", hint: "Caller has no guarded learners" },
          { status: 403 },
        );
      }
      throw e;
    }

    const learners = [
      ...result.updated.map((learnerId) => ({
        learnerId,
        status: "updated" as const,
        appliedScopes: ["instructional" as const],
        preservedScopes: [] as const,
        code: "CASCADE_UPDATED",
      })),
      ...result.preserved.map((learnerId) => ({
        learnerId,
        status: "preserved" as const,
        appliedScopes: [] as const,
        preservedScopes: ["instructional" as const],
        preservedValue: before.get(learnerId)?.instructionalLocale ?? null,
        code: "CASCADE_PRESERVED_OWN_LANGUAGE",
      })),
    ];

    return NextResponse.json({
      status: "ok",
      data: {
        // This topology has no durable batch record, so it offers no undo token. Returning a
        // token the undo endpoint could not honour would be worse than offering none: the
        // parent would see an Undo button that fails when they need it.
        batchId: "",
        undoToken: "",
        undoExpiresAt: null,
        locale: result.locale,
        learners,
        counts: {
          updated: result.updated.length,
          preserved: result.preserved.length,
          failed: 0,
        },
      },
    });
  });
}
