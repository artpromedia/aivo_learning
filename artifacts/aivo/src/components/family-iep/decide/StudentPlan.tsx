"use client";

/**
 * W5 §6.13 — Student participation (`/student/:learnerId/plan`): the
 * eligible student's own view of their plan, in the student register
 * ("my plan", first person, plain words — §7).
 *
 * AUTHORITY (composed within EXACTLY the envelope `StudentTransition`
 * established — the GET-only learner-role exception on the canonical BFF
 * proxy, with iep-svc re-enforcing per-route):
 *   - `GET /family/:learnerId/overview` is the ONE canonical read a bare
 *     `self` relationship reaches today (`requireGuardianOnLearner` grants
 *     the learner's own `self` a view path). Goals (worded progress),
 *     meetings, and notices on this screen are that real read.
 *   - The deeper plan/version reads (`listLearnerPlans` → `getVersion`) are
 *     `requireStaffOnLearner`-gated — 403 for a student today. This screen
 *     ATTEMPTS them (forward-compatible, same pattern as
 *     `StudentTransition`) and renders the strengths / what-helps /
 *     my-voice sections as an HONEST not-available state on the denial —
 *     never fabricated, never silently omitted.
 *
 * NOTHING the student can't really do is shown: the prototype's "Send to my
 * team" / "Record it instead" voice actions have NO server route (the
 * transition-plan learner-voice field is read-only on this plane), so no
 * such controls exist here — the my-voice section says who records it and
 * renders it VERBATIM if it ever becomes readable. The privacy caption
 * states only what this view really serves (the prototype's "their
 * decisions always show here" is dropped: the family overview deliberately
 * excludes meeting decisions).
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import {
  getCanonicalFamilyOverview,
  getVersion,
  isCanonicalNotEnabled,
  listLearnerPlans,
  type CanonicalFamilyOverview,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { isPermissionDenied } from "./shared";

/* ------------------------- deep read (attempted) ------------------------- */

interface DeepContent {
  strengths: string[];
  helps: string[];
  voiceText: string | null;
  voiceRecordedAt: string | null;
}

type DeepFetch =
  | { kind: "loading" }
  | { kind: "unavailable"; staffOnly: boolean; reason: string | null }
  | { kind: "ready"; content: DeepContent };

const asStringArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** Defensive projection of `getVersion().content` child tables. */
function projectContent(content: Record<string, unknown>): DeepContent {
  const strengths: string[] = [];
  for (const pl of Array.isArray(content.presentLevels) ? content.presentLevels : []) {
    if (pl && typeof pl === "object") strengths.push(...asStringArray((pl as Record<string, unknown>).strengths));
  }
  const helps: string[] = [];
  for (const key of ["accommodations", "supplementaryAids"]) {
    for (const row of Array.isArray(content[key]) ? (content[key] as unknown[]) : []) {
      if (row && typeof row === "object") {
        const r = row as Record<string, unknown>;
        const label = [r.title, r.description, r.aid, r.name].find((v): v is string => typeof v === "string" && v.length > 0);
        if (label) helps.push(label);
      }
    }
  }
  const tp = Array.isArray(content.transitionPlans) ? (content.transitionPlans[0] as Record<string, unknown> | undefined) : undefined;
  return {
    strengths,
    helps,
    voiceText: typeof tp?.learnerVoiceText === "string" && tp.learnerVoiceText ? tp.learnerVoiceText : null,
    voiceRecordedAt: typeof tp?.learnerVoiceRecordedAt === "string" ? tp.learnerVoiceRecordedAt : null,
  };
}

function useStudentDeepRead(learnerId: string): DeepFetch {
  const [state, setState] = React.useState<DeepFetch>({ kind: "loading" });
  React.useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    void (async () => {
      const plansRes = await listLearnerPlans(learnerId);
      if (!alive) return;
      if (plansRes.status !== "success") {
        setState({
          kind: "unavailable",
          staffOnly: plansRes.status === "error" && isPermissionDenied(plansRes.error),
          reason: plansRes.status === "error" ? (plansRes.error?.message ?? null) : null,
        });
        return;
      }
      const plan = (plansRes.data ?? [])[0];
      if (!plan?.activeVersionId) {
        setState({ kind: "unavailable", staffOnly: false, reason: null });
        return;
      }
      const versionRes = await getVersion(plan.activeVersionId);
      if (!alive) return;
      if (versionRes.status !== "success" || !versionRes.data) {
        setState({
          kind: "unavailable",
          staffOnly: versionRes.status === "error" && isPermissionDenied(versionRes.error),
          reason: versionRes.status === "error" ? (versionRes.error?.message ?? null) : null,
        });
        return;
      }
      setState({ kind: "ready", content: projectContent(versionRes.data.content as Record<string, unknown>) });
    })();
    return () => {
      alive = false;
    };
  }, [learnerId]);
  return state;
}

/* --------------------------------- screen -------------------------------- */

export function StudentPlan({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.student");
  const r = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);
  const deep = useStudentDeepRead(learnerId);

  if (r.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-4 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--brand-600)]">
        <div aria-hidden className="space-y-3">
          <div className="h-8 w-2/3 animate-pulse rounded-md bg-slate-100" />
          <div className="h-28 animate-pulse rounded-md bg-slate-100" />
          <div className="h-40 animate-pulse rounded-md bg-slate-100" />
        </div>
        <Loading label={t("loading")} />
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--brand-600)]"><NotEnabledState /></div>;
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--brand-600)]">
        <section className="rounded-md border border-subtle bg-card p-5"><ErrorState title={t("loadFailed")} onRetry={r.reload} /></section>
      </div>
    );
  }
  const overview = r.data;
  if (!overview) return null;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--brand-600)]">
      <FamilyPageHeader
        title={overview.learnerName ? t("titleNamed", { name: overview.learnerName }) : t("title")}
        description={t("subtitle")}
      />

      <div className="grid gap-5 lg:grid-cols-12">
      <main className="space-y-4 lg:col-span-8">
      <MyGoals t={t} overview={overview} />
      <div className="grid gap-4 sm:grid-cols-2">
        <DeepListSection
          t={t}
          deep={deep}
          heading={t("strengthsHeading")}
          items={deep.kind === "ready" ? deep.content.strengths : []}
          emptyLabel={t("strengthsEmpty")}
        />
        <DeepListSection
          t={t}
          deep={deep}
          heading={t("helpsHeading")}
          items={deep.kind === "ready" ? deep.content.helps : []}
          emptyLabel={t("helpsEmpty")}
        />
      </div>

      <MyVoice t={t} deep={deep} />
      </main>
      <aside className="space-y-4 lg:col-span-4">
      <MyMeetings t={t} overview={overview} />
      <TransitionLink t={t} learnerId={learnerId} />
      </aside>
      </div>

      <p className="text-xs font-semibold leading-relaxed text-muted" role="note">
        {t("privacyNote")}
      </p>
    </div>
  );
}

type T = ReturnType<typeof useTranslations>;

function MyGoals({ t, overview }: { t: T; overview: CanonicalFamilyOverview }) {
  return (
    <section aria-labelledby="student-goals-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="student-goals-heading" className="text-sm font-extrabold text-ink">
        {t("goalsHeading")}
      </h2>
      {overview.goals.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">{t("goalsEmpty")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {overview.goals.map((g) => (
            <li key={g.id} className="rounded-input border border-default bg-surface p-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{g.domain}</div>
              <div className="text-sm font-bold text-ink-2">{g.statement}</div>
              {/* Worded progress straight from the server — never a bare number. */}
              <div className="mt-1 text-xs text-muted-strong">{g.progress}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DeepUnavailable({ t, deep }: { t: T; deep: DeepFetch }) {
  if (deep.kind !== "unavailable") return null;
  return (
    <p role="status" className="mt-1.5 text-xs leading-relaxed text-muted">
      {deep.staffOnly ? t("deepStaffOnly") : (deep.reason ?? t("deepUnavailable"))}
    </p>
  );
}

function DeepListSection({
  t,
  deep,
  heading,
  items,
  emptyLabel,
}: {
  t: T;
  deep: DeepFetch;
  heading: string;
  items: string[];
  emptyLabel: string;
}) {
  return (
    <section className="rounded-md border border-subtle bg-card p-5">
      <h2 className="text-sm font-extrabold text-ink">{heading}</h2>
      {deep.kind === "loading" && <p className="mt-1.5 text-xs text-muted">{t("deepLoading")}</p>}
      <DeepUnavailable t={t} deep={deep} />
      {deep.kind === "ready" &&
        (items.length === 0 ? (
          <p className="mt-1.5 text-xs text-muted">{emptyLabel}</p>
        ) : (
          <ul className="mt-2 list-disc pl-5 text-sm leading-relaxed text-ink-2">
            {items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ))}
    </section>
  );
}

function MyVoice({ t, deep }: { t: T; deep: DeepFetch }) {
  return (
    <section
      aria-labelledby="student-voice-heading"
      className="rounded-lg p-4"
      style={{ backgroundColor: "#ECFEFF", border: "1.5px solid #A5F3FC" }}
    >
      <h2 id="student-voice-heading" className="text-xs font-extrabold uppercase tracking-wide" style={{ color: "var(--learner-warm-calm-fg)" }}>
        {t("voiceHeading")}
      </h2>
      {deep.kind === "loading" && <p className="mt-1.5 text-xs text-muted">{t("deepLoading")}</p>}
      <DeepUnavailable t={t} deep={deep} />
      {deep.kind === "ready" && deep.content.voiceText && (
        <blockquote className="mt-2 border-l-4 pl-3 text-sm italic leading-relaxed text-ink" style={{ borderColor: "var(--learner-warm-calm-fg)" }}>
          &ldquo;{deep.content.voiceText}&rdquo;
        </blockquote>
      )}
      {deep.kind === "ready" && !deep.content.voiceText && (
        <p className="mt-1.5 text-xs text-muted">{t("voiceEmpty")}</p>
      )}
      {/* No send/record controls: no server route lets a student write or edit
          this from here. Saying so is the honest affordance. */}
      <p className="mt-2 text-xs font-bold leading-relaxed" style={{ color: "var(--learner-warm-calm-fg)" }}>
        {t("voiceVerbatimNote")}
      </p>
    </section>
  );
}

function TransitionLink({ t, learnerId }: { t: T; learnerId: string }) {
  return (
    <section aria-labelledby="student-transition-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="student-transition-heading" className="text-sm font-extrabold text-ink">
        {t("transitionHeading")}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">{t("transitionBody")}</p>
      <Link
        href={`/family/${encodeURIComponent(learnerId)}/transition`}
        className="mt-2 inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {t("transitionLink")}
      </Link>
    </section>
  );
}

function MyMeetings({ t, overview }: { t: T; overview: CanonicalFamilyOverview }) {
  return (
    <section aria-labelledby="student-meetings-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="student-meetings-heading" className="text-sm font-extrabold text-ink">
        {t("meetingsHeading")}
      </h2>
      {overview.meetings.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">{t("meetingsEmpty")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {overview.meetings.map((m) => (
            <li key={m.id} className="rounded-input border border-default bg-surface p-3">
              <div className="text-sm font-bold text-ink-2">{m.purpose || m.meetingType.replace(/_/g, " ")}</div>
              <div className="mt-0.5 text-xs text-muted-strong">
                {m.agreedTime ? new Date(m.agreedTime).toLocaleString() : t("meetingTimeTbd")} — {m.status}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2.5 text-xs text-muted">{t("attendanceNote")}</p>
    </section>
  );
}
