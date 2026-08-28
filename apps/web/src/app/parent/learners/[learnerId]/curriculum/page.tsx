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
import { useTranslations } from "next-intl";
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
import { CurriculumStatusBadge } from "@/components/parent/curriculum/CurriculumStatusBadge";
import { RequestTimeline } from "@/components/parent/curriculum/RequestTimeline";
import {
  CurriculumRequestComposer,
  useSubjectLabel,
} from "@/components/parent/curriculum/CurriculumRequestComposer";
import { SchoolAffiliationForm } from "@/components/parent/curriculum/SchoolAffiliationForm";

/** Server reason codes → plain readable text (no i18n keys exist for these). */
function humanizeReason(reason: string): string {
  const plain = reason.replace(/[_-]+/g, " ").trim();
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

const OPEN_REQUEST_STATUSES: ReadonlySet<string> = new Set([
  "SENT",
  "DELIVERED",
  "ACCEPTED",
  "IN_PROGRESS",
  "NEEDS_REVIEW",
]);

export default function CurriculumTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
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

  if (showEmpty) {
    return (
      <>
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
        {readOnly && (
          <p className="mt-3 flex items-center gap-2 text-[13px] font-bold text-muted" role="note">
            <Eye className="size-4 shrink-0" aria-hidden /> {t("readOnly", { name })}
          </p>
        )}
        {changeSchoolModal}
      </>
    );
  }

  return (
    <div className="space-y-5">
      {/* ---- honest degradation banners ---- */}
      {anyResolverDown && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <CloudOff className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />
          <p className="text-[13px] font-bold leading-relaxed text-amber-900">{t("resolverDown")}</p>
        </div>
      )}
      {readOnly && (
        <div role="note" className="flex items-start gap-2.5 rounded-[14px] border border-default bg-surface px-4 py-3">
          <Eye className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
          <p className="text-[13px] font-bold leading-relaxed text-muted-strong">{t("readOnly", { name })}</p>
        </div>
      )}

      {/* ---- finish-setup card (CTX): ONLY the missing facts, one real
              action into the canonical editor — never a re-assessment ---- */}
      {!readOnly && eduCtx.status === "success" && eduCtx.data && !eduCtx.data.complete && (
        <div
          role="note"
          data-testid="context-setup-card"
          className="flex flex-wrap items-center gap-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-extrabold text-amber-900">{t("contextSetup.title")}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-amber-900">
              {t("contextSetup.body", {
                facts: eduCtx.data.missing
                  .map((f) =>
                    ["schooling_mode", "affiliation", "subject_sources", "academic_year", "curriculum_framework", "schedule_rhythm"].includes(f)
                      ? tEdu(`facts.${f}`)
                      : f.replace(/_/g, " "),
                  )
                  .join(", "),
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
            <p className="mt-0.5 text-[13px] text-muted">{t("subtitle", { name })}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[14px] font-extrabold text-ink">
                <School className="size-4 text-primary" aria-hidden />
                {aff.districtName ||
                  (typeof aff.externalSchool?.name === "string" ? (aff.externalSchool.name as string) : null) ||
                  (aff.schoolingMode ? tSchool(`modes.${aff.schoolingMode}`) : tSchool("modes.unknown"))}
              </span>
              {aff.academicYear && <span className="text-[13px] font-bold text-muted">{aff.academicYear}</span>}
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

      {/* ---- per-subject truth table ---- */}
      <Card padding="lg">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-subtle text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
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
                const sourceKnown =
                  row.source &&
                  ["teacher_uploaded_plan", "school_curriculum", "district_curriculum", "jurisdictional_curriculum", "homeschool_framework", "grade_level_fallback"].includes(row.source.type);
                return (
                  <React.Fragment key={row.subject}>
                    <tr className="border-b border-subtle align-top last:border-0">
                      <th scope="row" className="py-3.5 pr-3 text-[14px] font-extrabold text-ink">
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
                          <p className="mt-1.5 max-w-[240px] text-[12px] font-semibold leading-snug text-muted">
                            {humanizeReason(row.degradationReason)}
                          </p>
                        )}
                        {upcomingDate && row.state !== "SCHEDULED" && (
                          <p className="mt-1.5 text-[12px] font-bold text-primary-dark">
                            {t("upcoming", { date: formatDate(upcomingDate) })}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        {row.nowLearning?.unit ? (
                          <div className="max-w-[260px]">
                            <div className="text-[13.5px] font-bold text-ink">{row.nowLearning.unit}</div>
                            {row.nowLearning.objectives.length > 0 && (
                              <ul className="mt-1 space-y-0.5">
                                {row.nowLearning.objectives.slice(0, 3).map((o) => (
                                  <li key={o.id} className="text-[12.5px] leading-snug text-muted">
                                    {o.text}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : (
                          <span className="text-[13px] text-muted-faint">—</span>
                        )}
                      </td>
                      <td className="py-3.5">
                        {row.source ? (
                          <div className="text-[13px] font-bold text-muted-strong">
                            {sourceKnown ? t(`sources.${row.source.type}`) : row.source.type}
                            {row.source.status && (
                              <span className="ml-1.5 text-[11.5px] font-semibold text-muted-faint">
                                {row.source.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[13px] text-muted-faint">—</span>
                        )}
                        {!readOnly && !row.request && (
                          <button
                            type="button"
                            onClick={() => {
                              setComposerSubject(row.subject);
                              setComposerOpen(true);
                            }}
                            className="mt-1.5 inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-extrabold text-primary hover:underline"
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
                          <div className="rounded-[14px] border border-default bg-surface px-4 py-3">
                            {fullReq ? (
                              <RequestTimeline request={fullReq} />
                            ) : (
                              <p className="text-[12.5px] font-bold text-muted">{row.request.status}</p>
                            )}
                            <div className="mt-2.5 flex flex-wrap items-center gap-3">
                              {row.request.expiresAt && (
                                <span className="text-[12px] font-semibold text-muted-faint">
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
                                      "inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-extrabold text-primary hover:underline",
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
                                      "inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-extrabold text-muted-strong hover:underline",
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
            <History className="size-4 text-primary" aria-hidden /> {t("history")}
          </h2>
          <ul className="mt-3 divide-y divide-subtle">
            {data.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="text-[13.5px] font-extrabold text-ink">{v.title}</span>
                <span className="text-[12.5px] font-bold text-muted">{subjectLabel(v.subject)}</span>
                <Badge tone={v.status === "published" ? "success" : "neutral"} dot>
                  {v.status} · v{v.versionNumber}
                </Badge>
                {v.publishedAt && (
                  <span className="text-[12px] text-muted-faint">{formatDate(v.publishedAt)}</span>
                )}
                {v.changeSummary && (
                  <span className="w-full text-[12.5px] leading-snug text-muted">{v.changeSummary}</span>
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
            <School className="size-4 text-primary" aria-hidden /> {t("affiliationHistory")}
          </h2>
          <ul className="mt-3 divide-y divide-subtle">
            {data.affiliationHistory.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="text-[13.5px] font-bold text-ink">{humanizeReason(h.changeType)}</span>
                <span className="text-[12px] text-muted-faint">{formatDate(h.at)}</span>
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
              <span className="text-[13.5px] font-extrabold text-ink">{subjectLabel(r.subject)}</span>
              <RequestTimeline request={r} />
            </div>
          </Card>
        ))}
    </div>
  );
}
