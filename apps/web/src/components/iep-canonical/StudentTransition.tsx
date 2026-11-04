"use client";

/**
 * Student Transition — the eligible-student self-service view of the
 * transition-plan section of their own IEP.
 *
 * ROUTE NOTE: the design handoff names this screen's route
 * `/student/me/transition`. It ships here at `/family/:learnerId/transition`
 * instead (self-gated to the signed-in learner, exactly like the existing
 * `/family/:learnerId/iep` parent surface): `/student` is NOT a recognized
 * top-level segment in `scripts/generate-journey-inventory.mjs`'s
 * `SEGMENT_PERSONAS` map, which lives outside apps/web (this task's
 * ownership boundary is apps/web exclusively) — unlike Provider Workspace,
 * there is no existing route GROUP whose layout already admits the
 * `learner` role the way `(staff)` admits `therapist` for
 * `/providers/me/services`, so a bare new `/student/...` segment isn't
 * reachable without editing that out-of-boundary file. `/family/:learnerId`
 * is the IA doc's own "Parent / student scope" heading, so this is the
 * closest in-boundary realization of the documented route, not an invented
 * one.
 *
 * BACKEND-TRUTH NOTE (verified against services/iep-svc, read-only for this
 * task): `getIepPlan`, `listLearnerIepPlans`, and `getIepVersion` are ALL
 * gated by `requireStaffOnLearner`, which explicitly excludes `self` and
 * `guardian` relationships (`lib/authz.ts` `STAFF_RELATIONSHIPS`). The ONLY
 * route a bare `self` relationship can reach is `getIepFamilyOverview`
 * (`requireGuardianOnLearner`, which grants a VIEW path to "the guardian OR
 * the eligible learner themself") — and that projection carries version
 * identity, worded goal progress, notices, and meetings, but NOT the
 * `sped_transition_plans` fields (postsecondary goals, courses of study,
 * learner voice). This screen therefore:
 *   - renders everything the family overview DOES carry (goals, meetings,
 *     notices — including any age-of-majority notice, the real signal for
 *     rights-transfer status);
 *   - ATTEMPTS the deeper plan/version read so the code is forward-
 *     compatible the day iep-svc grants self access to it; on the 403 this
 *     produces today, it renders the transition-specific sections (learner
 *     voice, postsecondary goals, courses of study) as an HONEST
 *     "not yet available in your account view" state — never fabricated,
 *     never silently omitted.
 *
 * IRON RULE: `learnerVoiceText`, if ever available, renders VERBATIM in a
 * visually distinct block — never paraphrased, never editable from here or
 * anywhere else (02-roles-and-permissions.md "AI never rewrites the
 * learner's own words").
 */
import * as React from "react";
import {
  getCanonicalFamilyOverview,
  getVersion,
  isCanonicalNotEnabled,
  listLearnerPlans,
  type CanonicalFamilyOverview,
  type TransitionPlanWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { DELIVERY_STATE_META } from "./tokens";
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";

type DeepFetch =
  | { kind: "loading" }
  | { kind: "unavailable"; reason: string }
  | { kind: "ready"; transitionPlan: TransitionPlanWire | null };

function useTransitionPlanDeepRead(learnerId: string): DeepFetch {
  const [state, setState] = React.useState<DeepFetch>({ kind: "loading" });
  React.useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    (async () => {
      const plansRes = await listLearnerPlans(learnerId);
      if (!alive) return;
      if (plansRes.status !== "success") {
        setState({
          kind: "unavailable",
          reason:
            plansRes.error?.code === "SVC_403" || plansRes.error?.code === "SVC_404"
              ? "Your account view cannot open the full plan record directly yet — this read is currently staff-only in the canonical IEP service."
              : (plansRes.error?.message ?? "The plan record is temporarily unavailable."),
        });
        return;
      }
      const plan = (plansRes.data ?? [])[0];
      if (!plan?.activeVersionId) {
        setState({ kind: "unavailable", reason: "There is no active IEP version yet to read a transition plan from." });
        return;
      }
      const versionRes = await getVersion(plan.activeVersionId);
      if (!alive) return;
      if (versionRes.status !== "success" || !versionRes.data) {
        setState({
          kind: "unavailable",
          reason: versionRes.error?.message ?? "The active version's content is temporarily unavailable.",
        });
        return;
      }
      setState({ kind: "ready", transitionPlan: versionRes.data.content.transitionPlans?.[0] ?? null });
    })();
    return () => {
      alive = false;
    };
  }, [learnerId]);
  return state;
}

export function StudentTransition({ learnerId }: { learnerId: string }) {
  const r = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);
  const deep = useTransitionPlanDeepRead(learnerId);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-4 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--brand-600)]">
        <div aria-hidden className="space-y-3">
          <div className="h-8 w-2/3 animate-pulse rounded-md bg-slate-100" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-md bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--brand-600)]"><NotEnabledState /></div>;
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--brand-600)]">
        <section className="rounded-md border border-subtle bg-card p-5"><ErrorState title="Could not load your transition plan" onRetry={r.reload} /></section>
      </div>
    );
  }

  const overview = r.data;
  if (!overview) return null;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--brand-600)]">
      <FamilyPageHeader
        title={overview.learnerName ? `${overview.learnerName}'s transition plan` : "My transition plan"}
        description="Your plan for after high school — your goals, your say, and your rights as you get older."
        primaryAction={<Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />}
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <main className="space-y-4 lg:col-span-8">
          <LearnerVoiceSection deep={deep} />
          <PostsecondaryGoalsSection deep={deep} />
          <MyGoalsSection overview={overview} />
        </main>
        <aside className="space-y-4 lg:col-span-4">
          <RightsAtEighteenSection notices={overview.notices} />
          <MyMeetingSection meetings={overview.meetings} />
        </aside>
      </div>
    </div>
  );
}

function UnavailablePanel({ title, reason }: { title: string; reason: string }) {
  return (
    <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-sm text-muted-strong">
      <span className="font-extrabold text-ink-2">{title}: </span>
      not available yet — {reason}
    </div>
  );
}

function LearnerVoiceSection({ deep }: { deep: DeepFetch }) {
  return (
    <section aria-labelledby="voice-heading" className="rounded-md border border-brand-300 bg-brand-50 p-5">
      <h2 id="voice-heading" className="text-lg font-bold text-ink">
        In my own words
      </h2>
      {deep.kind === "loading" && <p className="mt-1.5 text-xs text-muted">Loading…</p>}
      {deep.kind === "unavailable" && <div className="mt-2"><UnavailablePanel title="Your own words" reason={deep.reason} /></div>}
      {deep.kind === "ready" && deep.transitionPlan?.learnerVoiceText && (
        <>
          <blockquote className="mt-2.5 border-l-4 pl-3.5  italic leading-relaxed text-ink" style={{ borderColor: "#C2410C" }}>
            &ldquo;{deep.transitionPlan.learnerVoiceText}&rdquo;
          </blockquote>
          <p className="mt-2  font-bold" style={{ color: "#C2410C" }}>
            Recorded exactly as you said it
            {deep.transitionPlan.learnerVoiceRecordedAt ? ` on ${new Date(deep.transitionPlan.learnerVoiceRecordedAt).toLocaleDateString()}` : ""}.
            Nobody — not your team, not Aivo&apos;s Agent — can edit these words on your behalf.
          </p>
        </>
      )}
      {deep.kind === "ready" && !deep.transitionPlan?.learnerVoiceText && (
        <p className="mt-1.5 text-xs text-muted">Nothing has been recorded in your own words yet.</p>
      )}
    </section>
  );
}

function PostsecondaryGoalsSection({ deep }: { deep: DeepFetch }) {
  return (
    <section aria-labelledby="postsec-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="postsec-heading" className="text-sm font-extrabold text-ink">
        After high school — my goals and courses
      </h2>
      {deep.kind === "loading" && <p className="mt-1.5  text-muted">Loading…</p>}
      {deep.kind === "unavailable" && (
        <div className="mt-2 flex flex-col gap-2">
          <UnavailablePanel title="Postsecondary goals" reason={deep.reason} />
          <UnavailablePanel title="Courses of study" reason={deep.reason} />
        </div>
      )}
      {deep.kind === "ready" && (
        <div className="mt-2 flex flex-col gap-3">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">Postsecondary goals</h3>
            {(deep.transitionPlan?.postsecondaryGoals.length ?? 0) === 0 ? (
              <p className="mt-1  text-muted">No postsecondary goals recorded yet.</p>
            ) : (
              <ul className="mt-1.5 flex flex-col gap-1">
                {deep.transitionPlan!.postsecondaryGoals.map((g, i) => (
                  <li key={i} className="text-sm text-ink-2">
                    <span className="font-bold">{g.area}: </span>
                    {g.goal}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">Courses of study</h3>
            {(deep.transitionPlan?.coursesOfStudy.length ?? 0) === 0 ? (
              <p className="mt-1  text-muted">No courses of study recorded yet.</p>
            ) : (
              <ul className="mt-1.5 list-disc pl-5 text-sm text-ink-2">
                {deep.transitionPlan!.coursesOfStudy.map((c, i) => (
                  <li key={i}>{JSON.stringify(c)}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function MyGoalsSection({ overview }: { overview: CanonicalFamilyOverview }) {
  return (
    <section aria-labelledby="my-goals-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="my-goals-heading" className="text-sm font-extrabold text-ink">
        My IEP goals
      </h2>
      {overview.goals.length === 0 ? (
        <p className="mt-1.5  text-muted">No goals are on your active plan yet.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {overview.goals.map((g) => (
            <li key={g.id} className="rounded-input border border-default bg-surface p-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{g.domain}</div>
              <div className="text-sm font-bold text-ink-2">{g.statement}</div>
              <div className="mt-1  text-muted-strong">{g.progress}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RightsAtEighteenSection({ notices }: { notices: CanonicalFamilyOverview["notices"] }) {
  const notice = notices.find((n) => n.noticeType === "age_of_majority") ?? null;
  const meta = notice ? (DELIVERY_STATE_META[notice.deliveryState] ?? DELIVERY_STATE_META.draft) : null;
  return (
    <section aria-labelledby="rights-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="rights-heading" className="text-sm font-extrabold text-ink">
        My rights at 18
      </h2>
      <p className="mt-1  leading-relaxed text-muted">
        In most states, your legal right to make your own special-education decisions — including agreeing to
        changes and signing your own IEP — can transfer to you at the age of majority. This notice is how your
        team tells you that&apos;s happening.
      </p>
      {notice ? (
        <div className="mt-2.5 flex items-center gap-2">
          <Pill visual={meta!} />
          <span className="text-xs text-muted-strong">
            Age-of-majority notice{notice.issuedAt ? ` — issued ${new Date(notice.issuedAt).toLocaleDateString()}` : ""}
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">No age-of-majority notice has been issued to you yet.</p>
      )}
    </section>
  );
}

function MyMeetingSection({ meetings }: { meetings: CanonicalFamilyOverview["meetings"] }) {
  return (
    <section aria-labelledby="meeting-heading" className="rounded-md border border-subtle bg-card p-5">
      <h2 id="meeting-heading" className="text-sm font-extrabold text-ink">
        My meetings
      </h2>
      {meetings.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">No meetings are on your plan yet.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {meetings.map((m) => (
            <li key={m.id} className="rounded-input border border-default bg-surface p-3">
              <div className="text-sm font-bold text-ink-2">{m.purpose || m.meetingType}</div>
              <div className="mt-0.5 text-xs text-muted-strong">
                {m.agreedTime ? new Date(m.agreedTime).toLocaleString() : "Time not yet agreed"} — {m.status}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2.5 text-xs text-muted">
        Confirming your attendance isn&apos;t a self-service action in this view yet — your case manager coordinates
        who&apos;s coming.
      </p>
    </section>
  );
}
