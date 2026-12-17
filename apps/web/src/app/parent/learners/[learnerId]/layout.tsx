import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, UserRound } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveParentLearnerAccess } from "@/server/services/family/access";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { learnerGradeLabel, unknownPlacementText } from "@/lib/family/learner-placement-text";
import { gradeLabelText } from "@/components/parent/learning-profile/grade-label";
import { Avatar } from "@/components/primitives/Avatar";
import { Badge } from "@/components/primitives/Badge";
import { Button } from "@/components/primitives/Button";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyProfileHeader } from "./FamilyProfileHeader";
import { LearnerTabs } from "@/components/parent/learner-profile/LearnerTabs";

export default async function LearnerProfileLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");

  const t = await getTranslations("parent.learnerProfile");
  // Server component: resolve access in-process (local roster or family-svc
  // direct) — routing this through the client API layer's HTTP BFF fails for
  // every parent server-side (no absolute origin, no cookie forwarding).
  // The header states the age and grade from the guardian's local row and
  // never calls identity-svc on a render (O30). Child settings saves to
  // identity-svc only, so right after a save it asks the detail route to
  // read the learner back once (?readBack=canonical), which updates that
  // row before this layout is refreshed. A change made elsewhere shows on
  // the next roster read.
  const access = await resolveParentLearnerAccess(user, learnerId);
  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied actionLabel={t("back")} actionHref="/parent/home" />
      </div>
    );
  }

  const learner = access.learner;
  if (!learner) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("notFound")} body="" actionLabel={t("back")} actionHref="/parent/home" />
      </div>
    );
  }

  // An unknown age or grade is said as unknown, never printed as "Age 0" or
  // an empty grade; the profile's own sentence is for when both are known.
  // The header states the SAVED grade (gradeLevel) when the read carries
  // one and falls back to the band, so a save that moves the grade inside
  // one band (4 to 5) shows here (C6). It is worded through the shared grade
  // vocabulary: a single grade goes into the profile's own sentence, which
  // supplies the grade label; any other label ("Kindergarten", "Pre-K",
  // "Grades 3–5") carries its own and goes into metaNamedGrade.
  const tMeta = await getTranslations("mobile.components.learnerMeta");
  const unknownPlacement = unknownPlacementText(tMeta, learner, { savedGrade: true });
  const gradeLabel = learnerGradeLabel(learner, { savedGrade: true });
  const knownMeta =
    gradeLabel?.key === "single"
      ? t("meta", { age: learner.age, grade: gradeLabel.params.grade, streak: learner.streakDays })
      : t("metaNamedGrade", {
          age: learner.age,
          grade: gradeLabel ? gradeLabelText(tMeta, gradeLabel) : "",
          streak: learner.streakDays,
        });

  return (
    <div data-testid="learner-detail-root" data-record={learnerId}>
      <FamilyProfileHeader
        learnerId={learnerId}
        name={[learner.firstName, learner.lastName].filter(Boolean).join(" ")}
        avatarUrl={learner.avatarUrl}
        status={learner.status}
        placement={unknownPlacement ?? tMeta("age", { age: learner.age }) + " · " +
          (gradeLabel ? gradeLabelText(tMeta, gradeLabel) : "")}
      >
        <Link
          href="/parent/home"
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-muted"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {initialsFrom(`${learner.firstName} ${learner.lastName}`) || learner.avatarUrl ? (
            <Avatar
              src={learner.avatarUrl}
              initials={initialsFrom(`${learner.firstName} ${learner.lastName}`)}
              alt=""
              size="lg"
            />
          ) : (
            <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-surface text-ink">
              <UserRound className="size-6" aria-hidden />
            </span>
          )}
          <div className="flex-1">
            <div className="flex items-center gap-2.5">
              <h1 className="font-heading text-2xl font-bold text-ink">
                {learner.firstName} {learner.lastName}
              </h1>
              <Badge tone="success">{t("activeLearning")}</Badge>
            </div>
            <div className="mt-0.5  text-muted" data-testid="learner-profile-meta">
              {unknownPlacement
                ? `${unknownPlacement} · ${tMeta("streak", { streak: learner.streakDays })}`
                : knownMeta}
            </div>
          </div>
          <Link
            href={`/parent/learners/${learnerId}/edit`}
            className="inline-flex items-center rounded-full border border-default bg-card px-4 py-2  font-extrabold text-ink-2 hover:bg-surface"
          >
            {t("editProfile")}
          </Link>
          {/* Carry the profile's learner into the PIN gate so the greeting and
              PIN verification target THIS child, not the roster's first entry. */}
          <Button
            shape="rounded"
            size="sm"
            href={`/onboarding/pin-gate?${new URLSearchParams({ learnerId, name: learner.firstName }).toString()}`}
          >
            {t("openLearning")}
          </Button>
        </div>
      </FamilyProfileHeader>

      <LearnerTabs
        learnerId={learnerId}
        // Syllabus-sync S4: the Holiday tab exists only while the
        // holidayPlans flag is on for this tenant — off, the surface is absent.
        showHoliday={await isWebTenantFlagEnabled(
          (() => {
            const rawTenantId =
              (learner as { tenantId?: string | null }).tenantId || user.tenantId;
            return rawTenantId && rawTenantId !== "tenant-demo" ? rawTenantId : null;
          })(),
          "holidayPlans",
        )}
      />

      <div className="mt-5">{children}</div>
    </div>
  );
}
