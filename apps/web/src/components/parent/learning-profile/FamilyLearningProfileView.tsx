"use client";

/**
 * Station J — the guardian's view of the canonical learning profile
 * (assessment-svc family-view, WS5; four-area Discovery D01).
 *
 * Everything renders from the server projection; nothing is re-derived:
 *   - the header keeps FOUR distinct facts apart — enrolled grade, curriculum
 *     target and Discovery coverage (a count of areas with usable evidence);
 *     the aggregate "assessment band" fact is retired (the server filled it
 *     with the enrolled band — implementation contract §1–2);
 *   - each of the four areas renders through its own card
 *     (`SubjectPlacementOverview`): a band level is a working range and never an
 *     exact grade, a point renders only under a valid calibration artifact, a
 *     missing ELA subdomain is "not yet measured" (never its sibling), and
 *     Speech/SEL show the typed "not yet" state until a governed producer
 *     exists — never simulated data;
 *   - the three governance concepts stay separate (ApprovalKindsExplainer);
 *   - guardian acknowledge / request-changes pin to THIS revision: a 409
 *     revision_superseded refetches and shows the newer-version banner, a 403
 *     renders guardian-seat-denied copy, and a newer pending revision from the
 *     read renders its own banner.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { AlertTriangle, BookOpen, Check, CloudOff, Loader2, MessageSquareWarning, ScrollText, ShieldCheck } from "lucide-react";
import type { DiscoveryAreaKey } from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  familyViewSections,
  getFamilyLearningProfile,
  parseDiscoveryCoverage,
  type AcknowledgeDecision,
  type FamilyLearningProfileView as FamilyView,
} from "@/lib/api/family-learning-profile";
import {
  discoveryAreasFor,
  discoveryCoverageCount,
  guardianStatusKey,
  professionalStatusKey,
  sourceChipFor,
} from "@/lib/family/learning-profile-model";
import { ApprovalKindsExplainer } from "./ApprovalKindsExplainer";
import { ProfileRevisionBanner, type ProfileRevisionBannerProps } from "./ProfileRevisionBanner";
import { SubjectPlacementOverview } from "./SubjectPlacementOverview";
import { DiscoveryBundleProgress } from "./DiscoveryBundleProgress";
import { SubjectEvidenceDrawer } from "./SubjectEvidenceDrawer";
import { profileGradeText } from "./grade-label";

type AckPanelState =
  | { kind: "idle" }
  | { kind: "busy"; decision: AcknowledgeDecision }
  | { kind: "done"; status: FamilyView["guardianReviewStatus"]; replayed: boolean }
  | { kind: "superseded" }
  | { kind: "seat_denied" }
  | { kind: "error" };

export function FamilyLearningProfileView({
  learnerId,
  learnerName,
}: {
  learnerId: string;
  learnerName: string;
}) {
  const t = useTranslations("parent.learningProfile");
  const tc = useTranslations("common");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const format = useFormatter();

  const profile = useResult(
    () =>
      learnerId
        ? getFamilyLearningProfile(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );

  const [ack, setAck] = React.useState<AckPanelState>({ kind: "idle" });
  const [note, setNote] = React.useState("");
  const [drawerArea, setDrawerArea] = React.useState<DiscoveryAreaKey | null>(null);

  const acknowledge = async (view: FamilyView, decision: AcknowledgeDecision) => {
    if (ack.kind === "busy") return;
    setAck({ kind: "busy", decision });
    const r = await acknowledgeProfileRevision(
      learnerId,
      view.revisionId,
      decision,
      decision === "changes_requested" ? note : undefined,
    );
    if (r.status === "success" && r.data) {
      setAck({ kind: "done", status: r.data.guardianReviewStatus, replayed: r.data.replayed });
      setNote("");
      profile.reload();
      return;
    }
    const failure = acknowledgeFailure(r);
    if (failure?.kind === "superseded") {
      setAck({ kind: "superseded" });
      profile.reload();
      return;
    }
    if (failure?.kind === "seat_denied") {
      setAck({ kind: "seat_denied" });
      return;
    }
    setAck({ kind: "error" });
  };

  const onResume = () => {
    try {
      window.location.href = `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}`;
    } catch {
      /* navigation is best-effort from here */
    }
  };

  if (profile.status === "loading") {
    return (
      <div className="grid place-items-center py-16" role="status" aria-live="polite">
        <Loader2 className="size-7 animate-spin text-action" aria-label={tc("states.loading")} />
      </div>
    );
  }

  if (profile.status === "error") {
    return (
      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-1 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <CloudOff className="size-[17px] text-muted-strong" aria-hidden />
          {t("unavailableTitle")}
        </div>
        <p className="text-sm leading-relaxed text-muted">{t("unavailableBody")}</p>
        {profile.error?.ref && (
          <p className="mt-2 font-mono text-xs text-muted-faint">
            {tc("states.errorRef", { ref: profile.error.ref })}
          </p>
        )}
        <button
          type="button"
          onClick={() => profile.reload()}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {t("states.retry")}
        </button>
      </section>
    );
  }

  const view = profile.data;
  if (!view) {
    return (
      <section className="rounded-lg border border-default bg-card p-6 text-center ">
        <ScrollText className="mx-auto mb-2 size-8 text-muted" aria-hidden />
        <h2 className="font-heading text-base font-bold text-ink">{t("emptyTitle")}</h2>
        <p className="mx-auto mt-1 max-w-[46ch] text-sm leading-relaxed text-muted">
          {t("emptyBody", { name: learnerName })}
        </p>
      </section>
    );
  }

  const sourceChip = sourceChipFor(view.sourceMode);
  const guardianKey = guardianStatusKey(view.guardianReviewStatus);
  const professionalKey = professionalStatusKey(view.professionalReviewStatus);
  const showActions =
    guardianKey === "pending" &&
    ack.kind !== "done" &&
    ack.kind !== "seat_denied" &&
    ack.kind !== "superseded";

  const areas = discoveryAreasFor(view);
  const coverageCount = discoveryCoverageCount(areas);
  const discovery = parseDiscoveryCoverage(view.discovery);
  const sections = familyViewSections(view);
  const reportedCommunication = sections.reportedCommunication;
  const interests = (view.interestsAndMotivators ?? []).filter((s): s is string => typeof s === "string" && s.trim().length > 0);
  const accessEntries = parseAccessProfileEntries(view.accessProfile);
  const parsedAccommodations = parseAccommodationItems(view.accommodations);
  const iepInstructions = parsedAccommodations.filter((a) => a.isApprovedIep);
  const adultAccommodations = parsedAccommodations.filter((a) => !a.isApprovedIep);
  const parsedMissing = parseMissingEvidenceItems(view.missingEvidence);
  const parsedContradictions = parseContradictionItems(view.contradictions);

  const newerPendingVersion =
    view.newerRevisions?.newestPending?.profileVersion ?? view.newerPendingRevision?.profileVersion ?? null;

  let banner: ProfileRevisionBannerProps | null = null;
  if (ack.kind === "superseded") banner = { kind: "superseded" };
  else if (newerPendingVersion !== null) banner = { kind: "newerPending", version: newerPendingVersion };
  else if (guardianKey === "changesRequested") banner = { kind: "changesRequested" };

  return (
    <div className="flex flex-col gap-4">
      {banner && <ProfileRevisionBanner {...banner} />}

      {/* Header facts — enrolled grade, curriculum target and Discovery
          coverage are three different things and stay labeled. The aggregate
          assessment band is retired. */}
      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-ink">
            {t("headerTitle", { name: learnerName })}
          </h2>
          <span className="rounded-pill bg-surface px-2.5 py-1 text-xs font-extrabold text-muted-strong">
            {t("revisionChip", { version: view.profileVersion })}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-muted-faint">
          {t("effectiveAt", {
            time: format.dateTime(new Date(view.effectiveAt), { dateStyle: "medium" }),
          })}
        </p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <HeaderFact
            label={t("enrolledGrade")}
            value={profileGradeText(tMeta, view.exactEnrolledGrade, t("notSet"))}
            hint={t("fourAreas.enrolledHint", { name: learnerName })}
          />
          <HeaderFact
            label={t("targetCurriculumGrade")}
            value={profileGradeText(tMeta, view.targetCurriculumGrade, t("notSet"))}
            hint={t("fourAreas.targetHint")}
          />
          <HeaderFact
            label={t("fourAreas.coverageFact")}
            value={
              coverageCount === null
                ? t("fourAreas.coverageValueUnknown")
                : t("fourAreas.coverageValue", { count: coverageCount })
            }
            hint={t("fourAreas.coverageHint")}
          />
        </dl>
        {/* Source chip ONLY when the wire carries a sourceMode. */}
        {sourceChip && (
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-surface px-2.5 py-1 text-xs font-extrabold text-muted-strong">
              <BookOpen className="size-[13px]" aria-hidden />
              {sourceChip.kind === "reviewed_bank"
                ? t("sourceReviewedBank")
                : sourceChip.kind === "ai_personalized"
                  ? t("sourceAiPersonalized")
                  : t("sourceOther", { mode: sourceChip.label })}
            </span>
          </div>
        )}
      </section>

      {/* The one Discovery bundle, when the 2.0 server serves coverage. */}
      {discovery && <DiscoveryBundleProgress coverage={discovery} areas={areas} onResume={onResume} />}

      {/* Independently observed skills (visually distinct from parent input and approved IEP instructions). */}
      <div
        data-testid="family-profile-observed-skills"
        className="flex flex-col gap-2 rounded-lg border-l-4 border-l-emerald-500 border border-default bg-card/40 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
            Independently observed skills
          </span>
          <span className="text-xs font-semibold text-muted-faint">
            Direct learner evidence — separate from parent input and IEP instructions
          </span>
        </div>
        <SubjectPlacementOverview view={view} learnerName={learnerName} onOpenEvidence={setDrawerArea} />
      </div>

      {/* Approved IEP instructions — visually distinct authoritative layer. */}
      {iepInstructions.length > 0 && (
        <section
          data-testid="family-profile-iep-instructions"
          aria-label="Approved IEP instructions"
          className="rounded-lg border-l-4 border-l-slate-700 border border-default bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <ShieldCheck className="size-4 text-slate-700" aria-hidden />
              Approved IEP instructions
            </h2>
            <span className="rounded-pill bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-white">
              Official IEP · Required
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Required accommodations from the approved IEP stay active and are never faded automatically.
          </p>
          <ul className="mt-3 space-y-2">
            {iepInstructions.map((item, idx) => (
              <li
                key={`${item.label}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-subtle bg-surface px-3 py-2 text-sm font-semibold text-ink"
              >
                <span>{item.label}</span>
                <span className="rounded-pill bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800">
                  {item.required ? "Required IEP instruction" : "Official IEP"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Confirmed parent & team input — reported interests, communication preferences, access needs. */}
      {(interests.length > 0 || reportedCommunication || accessEntries.length > 0 || adultAccommodations.length > 0) && (
        <section
          data-testid="family-profile-parent-input"
          aria-label="Confirmed parent and team input"
          className="rounded-lg border-l-4 border-l-pink-500 border border-default bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-ink">
              Confirmed parent &amp; team input
            </h2>
            <span className="rounded-pill bg-pink-50 px-2.5 py-1 text-xs font-extrabold text-pink-800">
              Reported input · Not an ability score
            </span>
          </div>

          {interests.length > 0 && (
            <div className="mt-4" data-testid="family-profile-interests">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                Reported interests &amp; motivators
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {interests.map((interest) => (
                  <span
                    key={interest}
                    className="rounded-pill border border-subtle bg-surface px-3 py-1 text-xs font-bold text-ink"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </div>
          )}

          {reportedCommunication && (
            <div className="mt-4 border-t border-subtle pt-4" data-testid="family-profile-reported-communication">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                Communication preferences
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {reportedCommunication.expressiveForms.map((form) => (
                  <span
                    key={form}
                    className="rounded-pill border border-subtle bg-surface px-3 py-1 text-xs font-bold text-ink"
                  >
                    {form}
                  </span>
                ))}
                {reportedCommunication.aacAvailable && (
                  <span className="rounded-pill bg-sky-50 px-2.5 py-1 text-xs font-extrabold text-sky-800">
                    AAC available
                  </span>
                )}
                {reportedCommunication.homeLanguage && (
                  <span className="text-xs font-semibold text-muted">
                    Home language: {reportedCommunication.homeLanguage}
                  </span>
                )}
                {reportedCommunication.languageOfInstruction && (
                  <span className="text-xs font-semibold text-muted">
                    Instruction language: {reportedCommunication.languageOfInstruction}
                  </span>
                )}
              </div>
              {reportedCommunication.receptiveNotes && (
                <p className="mt-2 text-xs leading-relaxed text-muted">{reportedCommunication.receptiveNotes}</p>
              )}
              {reportedCommunication.bySetting.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {reportedCommunication.bySetting.map((entry, idx) => (
                    <li key={`${entry.setting}-${entry.sourceRole}-${idx}`}>
                      <span className="font-bold text-ink">{entry.setting}</span> ({formatRoleLabel(entry.sourceRole)}):{" "}
                      {entry.forms.join(", ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {(accessEntries.length > 0 || adultAccommodations.length > 0) && (
            <div className="mt-4 border-t border-subtle pt-4" data-testid="family-profile-access-needs">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                Access needs &amp; reported supports
              </h3>
              {accessEntries.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {accessEntries.map((entry) => (
                    <span
                      key={entry.key}
                      className="rounded-md border border-subtle bg-surface px-2.5 py-1 text-xs font-semibold text-ink"
                    >
                      {entry.label}: <span className="font-bold">{entry.value}</span>
                    </span>
                  ))}
                </div>
              )}
              {adultAccommodations.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {adultAccommodations.map((item, idx) => (
                    <li
                      key={`${item.label}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      <span>{item.label}</span>
                      <span className="rounded-pill bg-pink-50 px-2 py-0.5 font-bold text-pink-800">
                        {formatRoleLabel(item.source)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* Missing evidence — explicitly distinguish incomplete responses vs declared unsure / not_observed. */}
      {parsedMissing.length > 0 && (
        <section
          data-testid="family-profile-missing-evidence"
          aria-label="What is still needed or not yet observed"
          className="rounded-lg border border-dashed border-default bg-card p-5"
        >
          <h2 className="font-heading text-base font-bold text-ink">
            Still needed &amp; declared not yet observed
          </h2>
          <p className="mt-1 text-xs text-muted">
            Questions marked &ldquo;unsure&rdquo; or &ldquo;not yet observed&rdquo; are kept distinct from incomplete responses.
          </p>
          <ul className="mt-3 space-y-2">
            {parsedMissing.map((item, idx) => (
              <li
                key={`${item.constructId}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-subtle bg-surface px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {item.constructId && (
                    <span className="rounded bg-card px-1.5 py-0.5 font-mono text-xs font-bold text-muted-strong">
                      {item.constructId}
                    </span>
                  )}
                  <span className="font-bold capitalize text-ink">{item.domain}</span>
                  <span className="text-muted">— {item.detail}</span>
                </div>
                <span
                  data-missing-kind={item.kind}
                  className={cn(
                    "rounded-pill px-2.5 py-0.5 text-xs font-extrabold",
                    item.kind === "declared"
                      ? "bg-sky-50 text-sky-800"
                      : "bg-amber-50 text-amber-800",
                  )}
                >
                  {item.kind === "declared" ? "Declared unsure / not observed" : "Incomplete response"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Pending conflicts / contradictions across contributors. */}
      {parsedContradictions.length > 0 && (
        <section
          data-testid="family-profile-contradictions"
          aria-label="Different observations to review"
          className="rounded-lg border border-amber-300 bg-amber-50/40 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
              <AlertTriangle className="size-4 text-amber-700" aria-hidden />
              Different observations across contributors
            </h2>
            <span className="rounded-pill bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
              {parsedContradictions.length} {parsedContradictions.length === 1 ? "conflict" : "conflicts"}
            </span>
          </div>
          <ul className="mt-3 space-y-3">
            {parsedContradictions.map((c, idx) => {
              const dateLabel = formatDateSafe(c.date ?? view.createdAt, format);
              const isResolved = c.status === "resolved";
              return (
                <li
                  key={`${c.constructId}-${idx}`}
                  data-testid={`family-conflict-${c.constructId || idx}`}
                  className="rounded-md border border-amber-200 bg-card p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-pill px-2 py-0.5 text-xs font-extrabold",
                          isResolved ? "bg-emerald-50 text-emerald-800" : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {isResolved ? "Resolved" : "Pending review"}
                      </span>
                      {c.constructId && (
                        <span className="font-mono text-xs font-bold text-muted">{c.constructId}</span>
                      )}
                    </div>
                    {dateLabel && <span className="text-xs font-semibold text-muted-faint">{dateLabel}</span>}
                  </div>
                  {c.summary && <p className="mt-1.5 text-sm font-semibold text-ink">{c.summary}</p>}
                  {c.positions.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {c.positions.map((pos, pIdx) => {
                        const posDate = formatDateSafe(pos.date, format);
                        return (
                          <div key={pIdx} className="flex flex-wrap items-center gap-2 text-xs text-muted">
                            <span className="rounded bg-surface px-2 py-0.5 font-bold text-ink">
                              {formatRoleLabel(pos.sourceRole)}
                            </span>
                            {pos.setting && <span className="font-semibold">{pos.setting}:</span>}
                            <span className="text-ink">{pos.value}</span>
                            {posDate && <span className="text-muted-faint">· {posDate}</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ApprovalKindsExplainer profileVersion={view.profileVersion} />

      {/* Guardian acknowledgement — pinned to THIS revision. */}
      <section
        aria-label={t("ackTitle")}
        className="rounded-lg border border-default bg-card p-5 "
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-ink">{t("ackTitle")}</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusChip
              tone={guardianKey === "acknowledged" ? "good" : guardianKey === "changesRequested" ? "warn" : "muted"}
              label={t(`guardianStatus.${guardianKey}`)}
            />
            <StatusChip
              tone={
                professionalKey === "approved"
                  ? "good"
                  : professionalKey === "pending" || professionalKey === "rejected"
                    ? "warn"
                    : "muted"
              }
              label={t(`professionalStatus.${professionalKey}`)}
            />
          </div>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {t("ackBody", { version: view.profileVersion })}
        </p>

        {view.guardianAcknowledgement && (
          <p className="mt-2 rounded-md bg-surface px-3 py-2 font-mono text-xs text-muted-faint">
            {t("ackReceipt", {
              decision: view.guardianAcknowledgement.decision,
              time: format.dateTime(new Date(view.guardianAcknowledgement.at), {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </p>
        )}

        {ack.kind === "done" && (
          <p role="status" className="mt-3 flex items-center gap-1.5 text-sm font-bold text-emerald-700">
            <Check className="size-4" aria-hidden />
            {ack.status === "changes_requested" ? t("ackDoneChanges") : t("ackDoneApproved")}
          </p>
        )}
        {ack.kind === "superseded" && (
          <p role="status" className="mt-3 text-sm font-bold text-amber-700">
            {t("ackSuperseded")}
          </p>
        )}
        {ack.kind === "seat_denied" && (
          <p role="alert" className="mt-3 text-sm font-bold text-red-700">
            {t("ackSeatDenied")}
          </p>
        )}
        {ack.kind === "error" && (
          <p role="alert" className="mt-3 text-sm font-bold text-red-700">
            {t("ackFailed")}
          </p>
        )}

        {showActions && (
          <div className="mt-4">
            <label htmlFor="ack-note" className="mb-1 block text-xs font-extrabold text-ink-2">
              {t("noteLabel")}
            </label>
            <textarea
              id="ack-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={ack.kind === "busy"}
              placeholder={t("noteHint")}
              className="w-full rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={ack.kind === "busy"}
                onClick={() => void acknowledge(view, "approved")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-action hover:bg-action-hover px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {ack.kind === "busy" && ack.decision === "approved" ? (
                  <Loader2 className="size-[15px] animate-spin" aria-hidden />
                ) : (
                  <Check className="size-[15px]" strokeWidth={3} aria-hidden />
                )}
                {t("ackApprove")}
              </button>
              <button
                type="button"
                disabled={ack.kind === "busy" || note.trim().length === 0}
                onClick={() => void acknowledge(view, "changes_requested")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm font-extrabold text-ink-2 hover:bg-[color-mix(in_srgb,var(--aivo-primary)_6%,transparent)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                {ack.kind === "busy" && ack.decision === "changes_requested" ? (
                  <Loader2 className="size-[15px] animate-spin" aria-hidden />
                ) : (
                  <MessageSquareWarning className="size-[15px]" aria-hidden />
                )}
                {t("ackRequestChanges")}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-muted-faint">{t("requestChangesNeedsNote")}</p>
          </div>
        )}
      </section>

      <SubjectEvidenceDrawer areaKey={drawerArea} view={view} open={drawerArea !== null} onClose={() => setDrawerArea(null)} />
    </div>
  );
}

function HeaderFact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-surface px-3.5 py-2.5">
      <dt className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{label}</dt>
      <dd className="mt-0.5 text-sm font-extrabold text-ink">{value}</dd>
      {hint && <p className="mt-0.5 text-xs leading-snug text-muted-faint">{hint}</p>}
    </div>
  );
}

function StatusChip({ tone, label }: { tone: "good" | "warn" | "muted"; label: string }) {
  return (
    <span
      className={cn(
        "rounded-pill px-2.5 py-1 text-xs font-extrabold",
        tone === "good" && "bg-emerald-50 text-emerald-700",
        tone === "warn" && "bg-amber-50 text-amber-700",
        tone === "muted" && "bg-surface text-muted-strong",
      )}
    >
      {label}
    </span>
  );
}

const ROLE_LABELS: Record<string, string> = {
  parent: "Parent input",
  caregiver: "Caregiver input",
  teacher: "Teacher observation",
  therapist: "Therapist observation",
  learner: "Learner demonstrated",
  iep: "Approved IEP",
  official: "Official record",
};

function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return "Contributor";
  const lower = role.toLowerCase();
  return ROLE_LABELS[lower] ?? role.replaceAll("_", " ");
}

function formatDateSafe(
  iso: string | null | undefined,
  format: ReturnType<typeof useFormatter>,
): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return format.dateTime(d, { dateStyle: "medium" });
}

function humanizeKey(key: string): string {
  const spaced = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();
  return spaced.replace(/^\w/, (c) => c.toUpperCase());
}

function parseAccessProfileEntries(
  raw: Record<string, unknown> | null | undefined,
): Array<{ key: string; label: string; value: string }> {
  if (!raw || typeof raw !== "object") return [];
  const entries: Array<{ key: string; label: string; value: string }> = [];
  for (const [key, val] of Object.entries(raw)) {
    if (val === null || val === undefined || val === false || val === "") continue;
    if (typeof val === "boolean") {
      entries.push({ key, label: humanizeKey(key), value: "Enabled" });
    } else if (typeof val === "string" || typeof val === "number") {
      entries.push({ key, label: humanizeKey(key), value: String(val).replaceAll("_", " ") });
    } else if (Array.isArray(val)) {
      const items = val.filter((v) => typeof v === "string" && v.trim().length > 0);
      if (items.length > 0) entries.push({ key, label: humanizeKey(key), value: items.join(", ") });
    } else if (typeof val === "object") {
      for (const [subKey, subVal] of Object.entries(val as Record<string, unknown>)) {
        if (subVal === null || subVal === undefined || subVal === false || subVal === "") continue;
        entries.push({
          key: `${key}.${subKey}`,
          label: humanizeKey(subKey),
          value: typeof subVal === "boolean" ? "Enabled" : String(subVal).replaceAll("_", " "),
        });
      }
    }
  }
  return entries;
}

function parseAccommodationItems(
  raw: unknown[] | null | undefined,
): Array<{ label: string; source: string; required: boolean; isApprovedIep: boolean }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ label: string; source: string; required: boolean; isApprovedIep: boolean }> = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim()) {
      out.push({ label: entry.trim(), source: "parent", required: false, isApprovedIep: false });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const label =
      typeof obj.accommodation === "string"
        ? obj.accommodation
        : typeof obj.label === "string"
          ? obj.label
          : typeof obj.name === "string"
            ? obj.name
            : null;
    if (!label || !label.trim()) continue;
    const source = typeof obj.source === "string" ? obj.source : "parent";
    const required = obj.required === true;
    const isApprovedIep =
      source.toLowerCase() === "iep" ||
      source.toLowerCase() === "official" ||
      source.toLowerCase() === "approved_iep" ||
      required;
    out.push({ label: label.trim(), source, required, isApprovedIep });
  }
  return out;
}

function parseMissingEvidenceItems(
  raw: unknown[] | null | undefined,
): Array<{ constructId: string; domain: string; detail: string; kind: "declared" | "incomplete" }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ constructId: string; domain: string; detail: string; kind: "declared" | "incomplete" }> = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const constructId = typeof obj.constructId === "string" ? obj.constructId : "";
    const domain = typeof obj.domain === "string" ? obj.domain.replaceAll("_", " ") : "General";
    const reason = typeof obj.reason === "string" ? obj.reason : "";
    const knowledgeState = typeof obj.knowledgeState === "string" ? obj.knowledgeState : "";
    const combined = `${reason} ${knowledgeState}`.toLowerCase();
    const isDeclared =
      combined.includes("unsure") ||
      combined.includes("not_observed") ||
      combined.includes("not_yet_observed") ||
      combined.includes("does_not_apply") ||
      combined.includes("declared");
    const detail = (knowledgeState || reason || "missing").replaceAll("_", " ");
    out.push({ constructId, domain, detail, kind: isDeclared ? "declared" : "incomplete" });
  }
  return out;
}

function parseContradictionItems(
  raw: unknown[] | null | undefined,
): Array<{
  constructId: string;
  summary: string;
  status: string;
  date: string | null;
  positions: Array<{ sourceRole: string; setting?: string; value: string; date?: string | null }>;
}> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{
    constructId: string;
    summary: string;
    status: string;
    date: string | null;
    positions: Array<{ sourceRole: string; setting?: string; value: string; date?: string | null }>;
  }> = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const constructId = typeof obj.constructId === "string" ? obj.constructId : "";
    const summary = typeof obj.summary === "string" ? obj.summary : "";
    const status = typeof obj.status === "string" ? obj.status : "pending";
    const date =
      typeof obj.createdAt === "string"
        ? obj.createdAt
        : typeof obj.detectedAt === "string"
          ? obj.detectedAt
          : null;
    const positions = Array.isArray(obj.positions)
      ? obj.positions.flatMap((p) => {
          if (!p || typeof p !== "object") return [];
          const po = p as Record<string, unknown>;
          const sourceRole = typeof po.sourceRole === "string" ? po.sourceRole : "contributor";
          const setting = typeof po.setting === "string" ? po.setting : undefined;
          const value = Array.isArray(po.value)
            ? po.value.join(", ")
            : po.value !== undefined && po.value !== null
              ? String(po.value)
              : "—";
          const pDate =
            typeof po.createdAt === "string"
              ? po.createdAt
              : typeof po.observedAt === "string"
                ? po.observedAt
                : null;
          return [{ sourceRole, setting, value, date: pDate }];
        })
      : [];
    if (constructId || summary || positions.length > 0) {
      out.push({ constructId, summary, status, date, positions });
    }
  }
  return out;
}
