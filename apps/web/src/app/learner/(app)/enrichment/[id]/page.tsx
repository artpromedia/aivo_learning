import { getTutorShell } from "@aivo/lesson-shell/server";
import { TodayIdSchema, type TodayEnrichmentOffer } from "@aivo/tutor-surface-protocol";
import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/app/learner/inner-pages.module.css";
import { roleHome } from "@/lib/auth/roles";
import { getActor } from "@/server/core/http";
import type { Actor } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { readTodayPlan } from "@/server/services/adaptive-plan/composer";
import {
  FIRST_PARTY_ENRICHMENT_CATALOG,
  isEnrichmentEnabledForEnv,
  resolveOptionalSubjectPractice,
} from "@/server/services/adaptive-plan/enrichmentResolver";
import { EnrichmentActivity } from "./EnrichmentActivity";

function matchesLaunch(offer: TodayEnrichmentOffer, id: string, subject?: string, kind?: string) {
  // Today sends the offer ID; older subject practice links send the content ID.
  return (offer.offerId === id || offer.contentId === id) &&
    (subject === undefined || offer.subjectKey === subject) &&
    (kind === undefined || offer.kind === kind);
}

export default async function EnrichmentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subject?: string; kind?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/signin");
  if (actor.role !== "learner") redirect(roleHome(actor.role));

  const [{ id }, { subject, kind }] = await Promise.all([params, searchParams]);
  const activity = await loadActivity(actor, id, subject, kind);
  const t = await getTranslations("learnerEnrichment");

  return (
    <div className={styles.page}>
      <main id="main" className="mx-auto max-w-2xl space-y-4 p-6">
        <Link href="/learner" className="inline-flex items-center font-semibold text-primary">{t("backToday")}</Link>
        {activity ? <EnrichmentActivity key={activity.offer.offerId} {...activity} /> : <h1>{t("unavailable")}</h1>}
      </main>
    </div>
  );
}

async function loadActivity(actor: Actor, id: string, subject?: string, kind?: string) {
  if (!TodayIdSchema.safeParse(id).success || !isEnrichmentEnabledForEnv()) return null;
  const db = await getDb();
  const { plan } = await readTodayPlan(db, actor, new Date());
  if (!plan.dayCompleteConfirmed || plan.dayStatus !== "day_complete") return null;

  const offer = plan.enrichmentOffer;
  if (offer && matchesLaunch(offer, id, subject, kind)) {
    const item = FIRST_PARTY_ENRICHMENT_CATALOG.find((entry) => entry.contentId === offer.contentId);
    if (item) {
      return {
        offer,
        pages: item.bodyPages.map(({ heading, text }) => ({ heading, paragraphs: [text] })),
        positionUnit: item.positionUnit,
        civilDay: plan.day,
      };
    }
  }

  if (typeof subject !== "string" || (kind !== undefined && kind !== "skill_practice")) return null;
  const [learner] = await db.select({ grade: learners.grade }).from(learners).where(
    and(eq(learners.id, actor.id), eq(learners.tenantId, actor.tenantId)),
  );
  const selection = await resolveOptionalSubjectPractice(db, {
    tenantId: actor.tenantId,
    learnerId: actor.id,
    grade: learner?.grade ?? null,
    subjectKey: subject,
    civilDay: plan.day,
  });
  if (!selection.offer || !selection.pages.length || !matchesLaunch(selection.offer, id, subject, kind)) return null;

  const shell = selection.tutorSlug ? getTutorShell(selection.tutorSlug) : null;
  const tutor = shell && {
    slug: shell.slug,
    name: shell.name,
    emoji: shell.emoji,
    subject: shell.subject,
    color: shell.color,
    tint: shell.tint,
    border: shell.border,
    promise: shell.promise,
    shell: shell.shell,
  };
  return {
    offer: selection.offer,
    pages: selection.pages,
    positionUnit: "step" as const,
    civilDay: plan.day,
    tutor,
  };
}
