/**
 * G9: Quiet optional post-completion enrichment resolver (web-local & BFF).
 *
 * Rules:
 *   - Offered ONLY after the daily plan is confirmed complete (`day_complete`).
 *   - Never offered when entitlement, catalog, rights, grade band, or access
 *     suitability are unknown or disabled (`null` offer).
 *   - Prefers an approved first-party reading chapter or gentle project with
 *     narration controls; also allows learner-selected skill practice across
 *     subjects with an honest content-availability state.
 *   - Saved position and progress live in `web_learner_enrichment_progress`,
 *     strictly isolated from `brain_states` mastery, `active_seconds` Free
 *     weekly instructional quota, and daily completion requirements.
 *   - Immediate "Done" or declining enrichment always succeeds with zero penalty.
 */
import { and, desc, eq } from "drizzle-orm";
import { getTemplatesForTutor, getTutorShell, visualSchema, type StepVisual } from "@aivo/lesson-shell/server";
import { getTutorKeyForSubject, isSubjectId, type TutorKey } from "@aivo/billing-entitlements";
import { todayTargetHrefV2 } from "@aivo/stage-runtime/learner/today";
import {
  TodayEnrichmentOfferSchema,
  type TodayEnrichmentOffer,
} from "@aivo/tutor-surface-protocol";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { resolvePlanAccess } from "../lesson-shell/store";

export interface EnrichmentCatalogItem {
  contentId: string;
  contentVersion: string;
  kind: "reading_chapter" | "project" | "skill_practice";
  title: string;
  subjectKey: string;
  tutorSlug: TutorKey;
  gradeBands: readonly ("prek2" | "g35" | "g68" | "g912")[];
  rightsStatus: "first_party_authored" | "licensed_verified";
  narrationAvailable: boolean;
  positionUnit: "chapter" | "page" | "step" | "milestone";
  totalUnits: number;
  bodyPages: readonly { index: number; heading: string; text: string }[];
}

/** First-party authored quiet reading chapters & mini-projects with verified rights & narration. */
export const FIRST_PARTY_ENRICHMENT_CATALOG: readonly EnrichmentCatalogItem[] = [
  {
    contentId: "enrichment-reading-prek2-lantern-bug",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Pip and the Porch Lantern",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["prek2"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Dusk on the Steps", text: "When the sky turned soft purple, Pip watched the warm porch lantern blink on." },
      { index: 1, heading: "A Tiny Glow", text: "A firefly drifted past the railing and answered the lantern with two gentle flashes." },
      { index: 2, heading: "Time to Rest", text: "Pip waved goodnight to the garden and tucked the story safely away for tomorrow." },
    ],
  },
  {
    contentId: "enrichment-reading-g35-tide-pool-log",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Notes from the Low-Tide Pool",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["g35"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Morning Tide", text: "As the ocean pulled back from the basalt ledge, clear pools stayed behind like quiet windows." },
      { index: 1, heading: "Hidden Neighbors", text: "A hermit crab tested a speckled shell while green anemones tucked in their tentacles." },
      { index: 2, heading: "Sketchbook Entry", text: "Mina drew three tide-line shapes and closed her notebook before the water returned." },
    ],
  },
  {
    contentId: "enrichment-reading-g68-observatory-hill",
    contentVersion: "2026.11.1",
    kind: "reading_chapter",
    title: "Chapter 1: Quiet Dome on Observatory Hill",
    subjectKey: "reading",
    tutorSlug: "sage",
    gradeBands: ["g68"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "page",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Calibration", text: "Inside the copper dome, the shutter slid open to a crisp strip of autumn stars." },
      { index: 1, heading: "First Starlight", text: "Light that left Vega twenty-five years ago focused into a steady silver point." },
      { index: 2, heading: "Closing Log", text: "Eli recorded the sky clarity and powered down the mount for a calm night." },
    ],
  },
  {
    contentId: "enrichment-project-g912-field-acoustics",
    contentVersion: "2026.11.1",
    kind: "project",
    title: "Quiet Exploration: Soundscapes & Echoes",
    subjectKey: "science",
    tutorSlug: "spark",
    gradeBands: ["g912"],
    rightsStatus: "first_party_authored",
    narrationAvailable: true,
    positionUnit: "milestone",
    totalUnits: 3,
    bodyPages: [
      { index: 0, heading: "Listen & Notice", text: "Compare how a room with curtains softens reflections compared with a tiled hallway." },
      { index: 1, heading: "Sketch a Space", text: "Place two soft surfaces in a study corner to reduce echo without blocking light." },
      { index: 2, heading: "Wrap Up", text: "Save your layout note whenever you feel finished—nothing here is graded." },
    ],
  },
];

export function enrichmentBandForGrade(
  grade: string | null | undefined,
): "prek2" | "g35" | "g68" | "g912" | null {
  if (!grade || !grade.trim()) return null;
  const g = grade.trim().toUpperCase().replace(/^GRADE\s+/i, "");
  if (g === "PK" || g === "PRE-K" || g === "PREK" || g === "TK" || g === "K" || g === "KINDERGARTEN") {
    return "prek2";
  }
  const n = Number.parseInt(g, 10);
  if (!Number.isFinite(n)) return null;
  if (n >= 1 && n <= 2) return "prek2";
  if (n >= 3 && n <= 5) return "g35";
  if (n >= 6 && n <= 8) return "g68";
  if (n >= 9 && n <= 12) return "g912";
  return null;
}

export function isEnrichmentEnabledForEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.AIVO_DISABLE_ENRICHMENT !== "true" && env.AIVO_ENRICHMENT_ENTITLEMENT !== "disabled";
}

export interface SubjectPracticeSelection {
  subjectKey: string;
  tutorSlug: TutorKey | null;
  availability:
    | "available"
    | "unavailable_entitlement"
    | "unavailable_grade_coverage"
    | "unknown_subject";
  offer: TodayEnrichmentOffer | null;
  href: string | null;
  pages: readonly EnrichmentActivityPage[];
}

export interface EnrichmentActivityPage {
  heading?: string;
  paragraphs: readonly string[];
  visual?: StepVisual;
  choices?: readonly string[];
}

export async function resolveOptionalSubjectPractice(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    grade: string | null;
    subjectKey: string;
    civilDay: string;
  },
): Promise<SubjectPracticeSelection> {
  const normalized = args.subjectKey.trim().toLowerCase();
  if (!isSubjectId(normalized)) {
    return {
      subjectKey: normalized,
      tutorSlug: null,
      availability: "unknown_subject",
      offer: null,
      href: null,
      pages: [],
    };
  }
  const tutorSlug = getTutorKeyForSubject(normalized);
  const access = await resolvePlanAccess(db, args.tenantId, args.learnerId);
  if (!access.active && access.planId !== "free") {
    return {
      subjectKey: normalized,
      tutorSlug,
      availability: "unavailable_entitlement",
      offer: null,
      href: null,
      pages: [],
    };
  }
  if (!access.unlocked.has(tutorSlug)) {
    return {
      subjectKey: normalized,
      tutorSlug,
      availability: "unavailable_entitlement",
      offer: null,
      href: null,
      pages: [],
    };
  }
  const band = enrichmentBandForGrade(args.grade);
  if (!band) {
    return {
      subjectKey: normalized,
      tutorSlug,
      availability: "unavailable_grade_coverage",
      offer: null,
      href: null,
      pages: [],
    };
  }
  const templates = getTemplatesForTutor(tutorSlug);
  if (templates.length === 0) {
    return {
      subjectKey: normalized,
      tutorSlug,
      availability: "unavailable_grade_coverage",
      offer: null,
      href: null,
      pages: [],
    };
  }
  const chosenTemplate = templates[0]!;
  const contentId = `enrichment-skill:${tutorSlug}:${chosenTemplate.id}`;
  const [saved] = await db
    .select()
    .from(s.webLearnerEnrichmentProgress)
    .where(
      and(
        eq(s.webLearnerEnrichmentProgress.tenantId, args.tenantId),
        eq(s.webLearnerEnrichmentProgress.learnerId, args.learnerId),
        eq(s.webLearnerEnrichmentProgress.contentId, contentId),
      ),
    )
    .limit(1);

  const shell = getTutorShell(tutorSlug);
  const offerId = `enrich:${args.civilDay}:${contentId}`;
  const offer = TodayEnrichmentOfferSchema.parse({
    offerId,
    kind: "skill_practice",
    title: `Optional ${shell?.subject ?? normalized}: ${chosenTemplate.lesson.title}`,
    subjectKey: normalized,
    tutorId: tutorSlug,
    contentId,
    contentVersion: `v${chosenTemplate.version ?? 1}`,
    narrationAvailable: true,
    savedPosition: saved
      ? {
          unit: saved.positionUnit as "chapter" | "page" | "step" | "milestone",
          index: saved.positionIndex,
          updatedAt: saved.updatedAt.toISOString(),
        }
      : null,
    finishAnytime: true,
    affectsMastery: false,
    affectsDailyRequirement: false,
  });
  return {
    subjectKey: normalized,
    tutorSlug,
    availability: "available",
    offer,
    href: todayTargetHrefV2({
      kind: "enrichment",
      activityKind: offer.kind,
      offerId,
      contentId,
      subjectKey: normalized,
      tutorId: tutorSlug,
    }),
    // Use the authored explanation and guided example without serving the
    // template's independent checks or their answer keys.
    pages: chosenTemplate.lesson.steps
      .filter((step) => step.kind === "teach" || (step.kind === "guided" && step.choices?.length))
      .map((step) => ({
        heading: step.title,
        paragraphs: [step.prompt, ...(step.chunks ?? [])].filter(Boolean),
        visual: visualSchema.safeParse(step.visual).data,
        choices: step.choices?.map((choice) => choice.t),
      })),
  };
}

export async function resolvePostCompletionEnrichmentOffer(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    grade: string | null;
    civilDay: string;
    accessCompatible?: boolean;
    env?: Record<string, string | undefined>;
  },
): Promise<TodayEnrichmentOffer | null> {
  if (!isEnrichmentEnabledForEnv(args.env)) return null;
  if (args.accessCompatible === false) return null;

  const band = enrichmentBandForGrade(args.grade);
  if (!band) return null;

  const planAccess = await resolvePlanAccess(db, args.tenantId, args.learnerId);
  if (!planAccess.active && planAccess.planId !== "free") return null;

  // Check if learner has an in-progress enrichment item on another client/session first.
  const [inProgress] = await db
    .select()
    .from(s.webLearnerEnrichmentProgress)
    .where(
      and(
        eq(s.webLearnerEnrichmentProgress.tenantId, args.tenantId),
        eq(s.webLearnerEnrichmentProgress.learnerId, args.learnerId),
        eq(s.webLearnerEnrichmentProgress.status, "in_progress"),
      ),
    )
    .orderBy(desc(s.webLearnerEnrichmentProgress.updatedAt))
    .limit(1);

  if (inProgress) {
    const matchingCatalog = FIRST_PARTY_ENRICHMENT_CATALOG.find(
      (c) => c.contentId === inProgress.contentId,
    );
    if (matchingCatalog && planAccess.unlocked.has(matchingCatalog.tutorSlug)) {
      return TodayEnrichmentOfferSchema.parse({
        offerId: inProgress.offerId,
        kind: matchingCatalog.kind,
        title: matchingCatalog.title,
        subjectKey: matchingCatalog.subjectKey,
        tutorId: matchingCatalog.tutorSlug,
        contentId: matchingCatalog.contentId,
        contentVersion: matchingCatalog.contentVersion,
        narrationAvailable: matchingCatalog.narrationAvailable,
        savedPosition: {
          unit: inProgress.positionUnit as "chapter" | "page" | "step" | "milestone",
          index: inProgress.positionIndex,
          updatedAt: inProgress.updatedAt.toISOString(),
        },
        finishAnytime: true,
        affectsMastery: false,
        affectsDailyRequirement: false,
      });
    }
  }

  // Otherwise pick the first grade-suitable, rights-verified, unlocked item not yet declined/completed today.
  const recentRows = await db
    .select()
    .from(s.webLearnerEnrichmentProgress)
    .where(
      and(
        eq(s.webLearnerEnrichmentProgress.tenantId, args.tenantId),
        eq(s.webLearnerEnrichmentProgress.learnerId, args.learnerId),
      ),
    );
  const settledToday = new Set(
    recentRows
      .filter((r) => r.civilDay === args.civilDay && (r.status === "done" || r.status === "declined"))
      .map((r) => r.contentId),
  );

  const candidate = FIRST_PARTY_ENRICHMENT_CATALOG.find(
    (item) =>
      item.gradeBands.includes(band) &&
      (item.rightsStatus === "first_party_authored" || item.rightsStatus === "licensed_verified") &&
      item.narrationAvailable &&
      planAccess.unlocked.has(item.tutorSlug) &&
      !settledToday.has(item.contentId),
  );
  if (!candidate) return null;

  const saved = recentRows.find(
    (r) => r.contentId === candidate.contentId && r.status !== "done" && r.status !== "declined",
  );
  return TodayEnrichmentOfferSchema.parse({
    offerId: `enrich:${args.civilDay}:${candidate.contentId}`,
    kind: candidate.kind,
    title: candidate.title,
    subjectKey: candidate.subjectKey,
    tutorId: candidate.tutorSlug,
    contentId: candidate.contentId,
    contentVersion: candidate.contentVersion,
    narrationAvailable: candidate.narrationAvailable,
    savedPosition: saved
      ? {
          unit: saved.positionUnit as "chapter" | "page" | "step" | "milestone",
          index: saved.positionIndex,
          updatedAt: saved.updatedAt.toISOString(),
        }
      : null,
    finishAnytime: true,
    affectsMastery: false,
    affectsDailyRequirement: false,
  });
}
