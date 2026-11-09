/**
 * GET /api/evidence — the operator evidence dashboard model (EVIDENCE E1).
 *
 * AUDIT-read gated, tenant-scoped. Returns AGGREGATES ONLY: the PMF scorecard,
 * per-metric evaluations with their exact definitions, the accessibility matrix
 * coverage for the running release SHA, and data-quality/provenance. No event
 * rows, no learner ids, no cohort keys leave this route; cells below the k
 * threshold are already suppressed in the models.
 *
 * Query: ?days=… (window), and any of ?ageBand ?profile ?inputMethod ?locale
 * ?deviceClass ?context to filter to one cohort. Release identity is the running
 * build's GIT_SHA (null in dev = "unknown", never a match).
 */
import { NextResponse } from "next/server";
import { authorize, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { buildEvidenceModels } from "@/server/services/analytics/learningModels";
import { buildEvidenceDashboardViewModel } from "@/server/services/analytics/evidenceDashboard";
import { matrixCoverageForSha } from "@aivo/accessibility-evidence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COHORT_KEYS = ["ageBand", "profile", "inputMethod", "locale", "deviceClass", "context"] as const;

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("audit:read");
    if (auth instanceof NextResponse) return auth;

    const url = new URL(req.url);
    const days = Math.min(400, Math.max(1, Number(url.searchParams.get("days") ?? 42) || 42));
    const cohortFilter: Record<string, string> = {};
    for (const k of COHORT_KEYS) {
      const v = url.searchParams.get(k);
      if (v) cohortFilter[k] = v;
    }
    const filter = Object.keys(cohortFilter).length > 0 ? cohortFilter : undefined;

    const nowIso = new Date().toISOString();
    const gitSha = process.env.GIT_SHA || null;
    const buildNumber = process.env.BUILD_NUMBER || null;

    const db = await getDb();
    const models = await buildEvidenceModels(db, {
      tenantId: auth.actor.tenantId,
      sinceDays: days,
      nowIso,
      cohortFilter: filter,
    });

    // Accessibility matrix coverage is computed for the EXACT running SHA. With
    // no GIT_SHA (dev), coverage is empty by construction — never a match.
    const coverage = matrixCoverageForSha(gitSha ?? "unknown", nowIso);

    const vm = buildEvidenceDashboardViewModel({
      models,
      accessibility: {
        sha: gitSha ?? "unknown",
        total: coverage.total,
        satisfied: coverage.satisfied,
        complete: coverage.complete,
        unsatisfied: coverage.unsatisfied,
      },
      release: { gitSha, buildNumber },
      cohortFilter: filter ?? null,
      generatedAtIso: nowIso,
    });

    return ok(vm);
  });
}
