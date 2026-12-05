"use client";

/**
 * Parent Curriculum hub (GEN-ED Curriculum Alignment, ADR 0013; board 1c).
 * One composite read (family-svc curriculum-hub) renders: the confirmed
 * affiliation header, the 10-state per-subject truth table, the request
 * lifecycle (composer + tracker fold into THIS page — no separate route),
 * and the version/affiliation history. Every state string arrives computed
 * server-side from persisted conditions; this page never invents a
 * "connected" claim.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { School, History, CloudOff, Eye, Send, RotateCcw, XCircle } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { Badge, Button, Card, Modal, useToast } from "@/components/primitives";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { ParentWeekSources } from "@/components/parent/curriculum/ParentWeekSources";
import { ParentHomeCurriculumFlow } from "@/components/parent/curriculum/ParentHomeCurriculumFlow";
import { CurriculumStatusBadge } from "@/components/parent/curriculum/CurriculumStatusBadge";
import { RequestTimeline } from "@/components/parent/curriculum/RequestTimeline";
import {
  CurriculumRequestComposer,
  useSubjectLabel,
} from "@/components/parent/curriculum/CurriculumRequestComposer";
import { SchoolAffiliationForm } from "@/components/parent/curriculum/SchoolAffiliationForm";
import {
  changeTypeDisplay,
  contextFactDisplay,
  degradationReasonDisplay,
  requestStatusDisplay,
  sourceStatusDisplay,
  sourceTypeDisplay,
  versionStatusDisplay,
  REQUEST_STATUS_TONE,
  VERSION_STATUS_TONE,
} from "@/lib/curriculum/display";

const OPEN_REQUEST_STATUSES: ReadonlySet<string> = new Set([
  "SENT",
  "DELIVERED",
  "ACCEPTED",
  "IN_PROGRESS",
  "NEEDS_REVIEW",
]);

export default function CurriculumTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const locale = useLocale();
  const t = useTranslations("parent.curriculum");
  const tSchool = useTranslations("onboarding.school");
  const tc = useTranslations("common");
  const subjectLabel = useSubjectLabel();
  const { toast } = useToast();

  const hub = useResult(() => api.getCurriculumHub(learnerId), [learnerId]);
  const requests = useResult(() => api.listCurriculumRequests(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  // Canonical resolved education context (CTX): drives the finish-setup
  // card, which asks ONLY for the missing facts — never a re-assessment.
  const eduCtx = useResult(() => api.getEducationContext(learnerId), [learnerId]);
  const tEdu = useTranslations("assistant.shared.educationContext");
  const name = learner.data?.firstName ?? tc("aLearner");

  const [changeOpen, setChangeOpen] = React.useState(false);
  const [composerOpen, setComposerOpen] = React.useState(false);
  const [composerSubject, setComposerSubject] = React.useState<string | undefined>(undefined);
  const [cancelTarget, setCancelTarget] = React.useState<string | null>(null);
  const [rowBusy, setRowBusy] = React.useState<string | null>(null);

  const reloadAll = () => {
    hub.reload();
    requests.reload();
  };

  if (hub.status === "loading") return <Loading label={tc("states.loading")} />;
  if (hub.status === "error" || !hub.data) {
    return <ErrorState onRetry={hub.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const data = hub.data;
  const aff = data.affiliation;
  const readOnly = data.readOnly;
  const requestRows = requests.data ?? [];
  const openRequests = requestRows.filter((r) => OPEN_REQUEST_STATUSES.has(r.status));
  const anyResolverDown = data.subjects.some((s) => s.resolverUnavailable);
  const noSchool = !aff.confirmed && !aff.schoolingMode && !aff.districtName && !aff.externalSchool;
  const showEmpty = noSchool && requestRows.length === 0;

  const fullRequestFor = (id: string | undefined | null) =>
    id ? requestRows.find((r) => r.id === id) ?? null : null;

  /* ---- display adapters ------------------------------------------------
     Every backend code reaches the page through one of these. Each returns
     reviewed, localized copy for a value we recognise, and this subject's
     own honest unknown message otherwise. None of them invents a state, and
     none of them alters the stored value — the raw code stays on the element
     as a data attribute for support and for the route-level tests. */

  const listFormat = (parts: string[]) => {
    try {
      return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(parts);
    } catch {
      return parts.join(", ");
    }
  };

  const reasonText = (code: string) => {
    const reason = degradationReasonDisplay(code);
    return reason.known ? t(reason.messageKey!, { name }) : t("degradationReason.unknown");
  };

  const requestStatusText = (code: string) => {
    const status = requestStatusDisplay(code);
    return status.known ? t(status.messageKey!) : t("requestStatus.unknown");
  };
  const requestTone = (code: string) => {
    const status = requestStatusDisplay(code);
    // An unrecognised status is neutral: a green badge would claim a publish
    // that may never have happened.
    return status.value ? REQUEST_STATUS_TONE[status.value] : "neutral";
  };

  const versionStatusText = (code: string) => {
    const status = versionStatusDisplay(code);
    return status.known ? t(status.messageKey!) : t("versionStatus.unknown");
  };
  const versionTone = (code: string) => {
    const status = versionStatusDisplay(code);
    return status.value ? VERSION_STATUS_TONE[status.value] : "neutral";
  };

  const changeTypeText = (code: string) => {
    const change = changeTypeDisplay(code);
    // An unknown change type still happened, so it is reported as a school
    // record update — truthful without naming a change we cannot describe.
    return change.known ? t(change.messageKey!) : t("changeType.unknown");
  };

  const resend = async (requestId: string) => {
    setRowBusy(requestId);
    const res = await api.resendCurriculumRequest(requestId);
    setRowBusy(null);
    if (res.status === "success" && res.data?.request) {
      if (res.data.emailDelivery?.status === "failed") {
        // Saved but not delivered — never claim the email went out.
        toast(t("composer.deliveryFailed"), { tone: "error" });
      } else {
        toast(
          t("requestResentToast", {
            date: res.data.request.expiresAt ? formatDate(res.data.request.expiresAt) : "—",
          }),
          { tone: "success" },
        );
      }
      reloadAll();
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  const cancel = async (requestId: string) => {
    setRowBusy(requestId);
    const res = await api.cancelCurriculumRequest(requestId);
    setRowBusy(null);
    setCancelTarget(null);
    if (res.status === "success" && res.data) {
      toast(t("requestCancelledToast"), { tone: "success" });
      reloadAll();
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  const changeSchoolModal = (
    <Modal open={changeOpen} onClose={() => setChangeOpen(false)} title={t("changeSchool")} size="lg">
      <SchoolAffiliationForm
        learnerId={learnerId}
        learnerName={learner.data?.firstName ?? null}
        initial={{
          schoolingMode: aff.schoolingMode,
          districtId: aff.districtId,
          districtName: aff.districtName,
          externalSchool: (aff.externalSchool ?? null) as api.LearnerAffiliation["externalSchool"],
          academicYear: aff.academicYear,
          // Education-context CTX prefill — the canonical editor reopens
          // with the stored truth; nothing is re-captured from scratch.
          curriculumFramework: aff.curriculumFramework ?? null,
          scheduleRhythm: aff.scheduleRhythm ?? null,
          subjectSourcePolicies: aff.subjectSourcePolicies ?? null,
        }}
        onConfirmed={() => {
          setChangeOpen(false);
          toast(tSchool("confirmedToast", { name }), { tone: "success" });
          reloadAll();
          eduCtx.reload();
        }}
      />
    </Modal>
  );

  const homeCurriculumSection = (
    <ParentHomeCurriculumFlow
      learnerId={learnerId}
      learnerName={name}
      readOnly={readOnly}
      schoolingMode={aff.schoolingMode}
      schoolId={aff.schoolId}
      gradeLevel={learner.data?.gradeLevel ?? null}
      versions={data.versions}
      onChanged={reloadAll}
    />
  );

  if (showEmpty) {
    return (
      <div className="space-y-5">
        <EmptyState
          title={t("empty.title")}
          body={t("empty.body", { name })}
          action={
            readOnly ? undefined : (
              <Button shape="rounded" leftIcon={<School className="size-4" aria-hidden />} onClick={() => setChangeOpen(true)}>
                {t("empty.cta")}
              </Button>
            )
          }
        />
        {homeCurriculumSection}
        {readOnly && (
          <p className="mt-3 flex items-center gap-2 text-sm font-bold text-muted" role="note">
            <Eye className="size-4 shrink-0" aria-hidden /> {t("readOnly", { name })}
          </p>
        )}
        {changeSchoolModal}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ---- honest degradation banners ---- */}
      {anyResolverDown && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <CloudOff className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
          <p className="text-sm font-bold leading-relaxed text-amber-900">{t("resolverDown")}</p>
        </div>
      )}
      {readOnly && (
        <div role="note" className="flex items-start gap-2.5 rounded-lg border border-default bg-surface px-4 py-3">
          <Eye className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
          <p className="text-sm font-bold leading-relaxed text-muted-strong">{t("readOnly", { name })}</p>
        </div>
      )}

      {/* ---- finish-setup card (CTX): ONLY the missing facts, one real
              action into the canonical editor — never a re-assessment ---- */}
      {!readOnly && eduCtx.status === "success" && eduCtx.data && !eduCtx.data.complete && (
        <div
          role="note"
          data-testid="context-setup-card"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-amber-900">{t("contextSetup.title")}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-amber-900">
              {t("contextSetup.body", {
                // An unrecognised fact code is named as "another detail" rather
                // than shown with its underscores swapped for spaces: a machine
                // code with nicer punctuation is still a machine code.
                facts: listFormat(
                  eduCtx.data.missing.map((f) => {
                    const fact = contextFactDisplay(f);
                    return fact.known ? tEdu(fact.messageKey!) : t("contextSetup.unknownFact");
                  }),
                ),
              })}
            </p>
          </div>
          <Button size="sm" shape="rounded" onClick={() => setChangeOpen(true)}>
            {t("contextSetup.cta")}
          </Button>
        </div>
      )}

      {/* ---- affiliation header ---- */}
      <Card padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-bold text-ink">{t("title")}</h2>
            <p className="mt-0.5 text-sm text-muted">{t("subtitle", { name })}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink">
                <School className="size-4 text-action" aria-hidden />
                {aff.districtName ||
                  (typeof aff.externalSchool?.name === "string" ? (aff.externalSchool.name as string) : null) ||
                  (aff.schoolingMode ? tSchool(`modes.${aff.schoolingMode}`) : tSchool("modes.unknown"))}
              </span>
              {aff.academicYear && <span className="text-sm font-bold text-muted">{aff.academicYear}</span>}
              {aff.confirmed && aff.parentConfirmedAt ? (
                <Badge tone="success" dot>
                  {t("verifiedLabel", { date: formatDate(aff.parentConfirmedAt) })}
                </Badge>
              ) : (
                <Badge tone="neutral" dot>
                  {t("notVerified")}
                </Badge>
              )}
            </div>
          </div>
          {!readOnly && (
            <Button variant="ghost" size="sm" shape="rounded" onClick={() => setChangeOpen(true)}>
              {t("changeSchool")}
            </Button>
          )}
        </div>
      </Card>

      {/* ---- AG4 (U4, after D2): parent home-curriculum upload & review,
              shown only when DV3's flag is on and learner has no school enrollment ---- */}
      {homeCurriculumSection}

      {/* ---- RT D1 screen 5: this week & sources (weekly plans, conflicts,
              direct upload) — real family-svc state, adult-only provenance ---- */}
      <ParentWeekSources
        learnerId={learnerId}
        learnerName={name}
        readOnly={readOnly}
        versionNumbers={new Map(data.versions.map((v) => [v.id, v.versionNumber]))}
      />

      {/* ---- per-subject truth table ---- */}
      <Card padding="lg">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-subtle text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                <th scope="col" className="py-2.5 pr-3">{t("composer.subjectLabel")}</th>
                <th scope="col" className="py-2.5 pr-3">{t("title")}</th>
                <th scope="col" className="py-2.5 pr-3">{t("nowLearning")}</th>
                <th scope="col" className="py-2.5">{t("sourceLabel")}</th>
              </tr>
            </thead>
            <tbody>
              {data.subjects.map((row) => {
                const fullReq = fullRequestFor(row.request?.id);
                const teacherName = row.request?.teacherEmail ?? row.source?.authority ?? null;
                const upcomingDate = row.upcoming[0]?.effectiveFrom ?? null;
                const sourceType = sourceTypeDisplay(row.source?.type);
                const sourceStatus = sourceStatusDisplay(row.source?.status);
                return (
                  <React.Fragment key={row.subject}>
                    <tr className="border-b border-subtle align-top last:border-0">
                      <th scope="row" className="py-3.5 pr-3 text-sm font-extrabold text-ink">
                        {subjectLabel(row.subject)}
                      </th>
                      <td className="py-3.5 pr-3">
                        <CurriculumStatusBadge
                          state={row.state}
                          values={{
                            district: aff.districtName ?? row.source?.authority ?? null,
                            teacherOrClass: teacherName,
                            framework: row.framework,
                            teacher: teacherName,
                            date: upcomingDate ? formatDate(upcomingDate) : null,
                          }}
                        />
                        {row.degradationReason && (
                          <p
                            className="mt-1.5 max-w-[240px] text-xs font-semibold leading-snug text-muted"
                            data-degradation-reason={row.degradationReason}
                          >
                            {reasonText(row.degradationReason)}
                          </p>
                        )}
                        {upcomingDate && row.state !== "SCHEDULED" && (
                          <p className="mt-1.5 text-xs font-bold text-ink">
                            {t("upcoming", { date: formatDate(upcomingDate) })}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        {row.nowLearning?.unit ? (
                          <div className="max-w-[260px]">
                            <div className="text-sm font-bold text-ink">{row.nowLearning.unit}</div>
                            {row.nowLearning.objectives.length > 0 && (
                              <ul className="mt-1 space-y-0.5">
                                {row.nowLearning.objectives.slice(0, 3).map((o) => (
                                  <li key={o.id} className="text-xs leading-snug text-muted">
                                    {o.text}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-faint">—</span>
                        )}
                      </td>
                      <td className="py-3.5">
                        {row.source ? (
                          <div
                            className="text-sm font-bold text-muted-strong"
                            data-source-type={row.source.type}
                            data-source-status={row.source.status ?? ""}
                          >
                            {sourceType.known ? t(sourceType.messageKey!) : t("sources.unknown")}
                            {row.source.status && (
                              <span className="ml-1.5 text-xs font-semibold text-muted-faint">
                                {sourceStatus.known
                                  ? t(sourceStatus.messageKey!)
                                  : t("sourceStatus.unknown")}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-faint">—</span>
                        )}
                        {!readOnly && !row.request && (
                          <button
                            type="button"
                            onClick={() => {
                              setComposerSubject(row.subject);
                              setComposerOpen(true);
                            }}
                            className="mt-1.5 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-extrabold text-action hover:underline"
                          >
                            <Send className="size-3.5" aria-hidden /> {t("requestCta")}
                          </button>
                        )}
                      </td>
                    </tr>
                    {/* ---- request lifecycle block ---- */}
                    {row.request && (
                      <tr className="border-b border-subtle last:border-0">
                        <td colSpan={4} className="pb-4 pl-3 pt-0.5">
                          <div className="rounded-lg border border-default bg-surface px-4 py-3">
                            {fullReq ? (
                              <RequestTimeline request={fullReq} />
                            ) : (
                              // Detail hydration failed. Show the status we DO
                              // have through the same localized adapter, and say
                              // plainly that the timeline is missing — absence is
                              // never dressed up as completion.
                              <div data-request-status={row.request.status}>
                                <Badge tone={requestTone(row.request.status)} dot>
                                  {requestStatusText(row.request.status)}
                                </Badge>
                                <p className="mt-1 text-xs font-semibold text-muted-faint">
                                  {t("requestStatus.detailUnavailable")}
                                </p>
                              </div>
                            )}
                            <div className="mt-2.5 flex flex-wrap items-center gap-3">
                              {row.request.expiresAt && (
                                <span className="text-xs font-semibold text-muted-faint">
                                  {t("requestExpires", { date: formatDate(row.request.expiresAt) })}
                                </span>
                              )}
                              {!readOnly && (
                                <>
                                  <button
                                    type="button"
                                    disabled={rowBusy === row.request.id}
                                    onClick={() => void resend(row.request!.id)}
                                    className={cn(
                                      "inline-flex min-h-[44px] items-center gap-1.5 text-xs font-extrabold text-action hover:underline",
                                      rowBusy === row.request.id && "pointer-events-none opacity-60",
                                    )}
                                  >
                                    <RotateCcw className="size-3.5" aria-hidden /> {t("resendRequest")}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy === row.request.id}
                                    onClick={() => setCancelTarget(row.request!.id)}
                                    className={cn(
                                      "inline-flex min-h-[44px] items-center gap-1.5 text-xs font-extrabold text-muted-strong hover:underline",
                                      rowBusy === row.request.id && "pointer-events-none opacity-60",
                                    )}
                                  >
                                    <XCircle className="size-3.5" aria-hidden /> {t("cancelRequest")}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ---- curriculum version history ---- */}
      {data.versions.length > 0 && (
        <Card padding="lg">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <History className="size-4 text-action" aria-hidden /> {t("history")}
          </h2>
          <ul className="mt-3 divide-y divide-subtle">
            {data.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="text-sm font-extrabold text-ink">{v.title}</span>
                <span className="text-xs font-bold text-muted">{subjectLabel(v.subject)}</span>
                <Badge tone={versionTone(v.status)} dot>
                  {versionStatusText(v.status)} · {t("versionLabel", { number: v.versionNumber })}
                </Badge>
                {v.publishedAt && (
                  <span className="text-xs text-muted-faint">{formatDate(v.publishedAt)}</span>
                )}
                {v.changeSummary && (
                  <span className="w-full text-xs leading-snug text-muted">{v.changeSummary}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* ---- school changes (affiliation history) ---- */}
      {data.affiliationHistory.length > 0 && (
        <Card padding="lg">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <School className="size-4 text-action" aria-hidden /> {t("affiliationHistory")}
          </h2>
          <ul className="mt-3 divide-y divide-subtle">
            {data.affiliationHistory.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="text-sm font-bold text-ink" data-change-type={h.changeType}>
                  {changeTypeText(h.changeType)}
                </span>
                <span className="text-xs text-muted-faint">{formatDate(h.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {changeSchoolModal}

      <CurriculumRequestComposer
        learnerId={learnerId}
        learnerName={name}
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        subjects={data.subjects.map((s) => s.subject)}
        defaultSubject={composerSubject}
        defaultGrade={null}
        defaultYear={aff.academicYear}
        onChanged={reloadAll}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelTarget && void cancel(cancelTarget)}
        title={t("cancelRequest")}
        confirmLabel={t("cancelRequest")}
        cancelLabel={tc("actions.close")}
        tone="primary"
        loading={rowBusy === cancelTarget}
      />
      {/* Open requests that no longer map to a hub subject row (edge:
          subject removed server-side) still surface so nothing silently
          disappears. */}
      {openRequests
        .filter((r) => !data.subjects.some((s) => s.request?.id === r.id))
        .map((r) => (
          <Card key={r.id} padding="md">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-extrabold text-ink">{subjectLabel(r.subject)}</span>
              <RequestTimeline request={r} />
            </div>
          </Card>
        ))}
    </div>
  );
}
