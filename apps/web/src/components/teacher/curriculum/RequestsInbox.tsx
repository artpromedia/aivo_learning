"use client";

/**
 * Teacher curriculum request inbox (teacher.curriculum.inbox.*).
 *
 * Privacy invariant: a card shows ONLY learnerName / learnerGrade / subject
 * (minimal disclosure — exactly what family-svc returns), plus the parent's
 * message and the request expiry. Accept / Decline (optional reason) / Start
 * PATCH the request; 403/409 answers are rendered honestly via the server's
 * own message, never masked as success.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Inbox, Clock } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumRequest } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Badge, Button, Card, Label, Modal, useToast, type BadgeTone } from "@/components/primitives";
import { EmptyState, ErrorState, Loading } from "@/components/states";
import { formatDate } from "@/lib/time";
import { subjectLabel, textareaClass } from "./shared";

/** Request lifecycle chip — dot + translated text (teacher.curriculum.inbox.status.*). */
function requestStatusChip(
  status: string,
  t: (key: string) => string,
): { tone: BadgeTone; label: string } {
  switch (status) {
    case "ACCEPTED":
      return { tone: "info", label: t("inbox.status.accepted") };
    case "IN_PROGRESS":
      return { tone: "primary", label: t("inbox.status.inProgress") };
    case "NEEDS_REVIEW":
      return { tone: "warning", label: t("inbox.status.needsReview") };
    case "PUBLISHED":
      return { tone: "success", label: t("inbox.status.published") };
    case "DECLINED":
      return { tone: "error", label: t("inbox.status.declined") };
    case "EXPIRED":
      return { tone: "neutral", label: t("inbox.status.expired") };
    case "CANCELLED":
      return { tone: "neutral", label: t("inbox.status.cancelled") };
    case "SENT":
    case "DELIVERED":
      return { tone: "primary", label: t("inbox.status.new") };
    default:
      // A status this client does not know is not "New".
      return { tone: "neutral", label: t("inbox.status.unknown") };
  }
}

export function RequestsInbox({
  onStart,
  onOpenVersion,
}: {
  onStart: (request: CurriculumRequest) => void;
  /** Open the exact version a request is linked to (draft → editor, published → read-only). */
  onOpenVersion?: (versionId: string) => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const requests = useResult(() => api.listTeacherCurriculumRequests(), []);

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [declining, setDeclining] = React.useState<CurriculumRequest | null>(null);
  const [declineReason, setDeclineReason] = React.useState("");

  const act = async (
    request: CurriculumRequest,
    action: "accept" | "decline" | "start",
    reason?: string,
  ) => {
    setBusyId(request.id);
    const r = await api.actOnCurriculumRequest(request.id, action, reason);
    setBusyId(null);
    if (r.status === "success" && r.data) {
      if (action === "accept") toast(t("inbox.acceptedToast"), { tone: "success" });
      if (action === "decline") {
        toast(t("inbox.declinedToast"), { tone: "success" });
        setDeclining(null);
        setDeclineReason("");
      }
      if (action === "start") onStart({ ...request, status: r.data.status });
      requests.reload();
      return;
    }
    // Honest failure: surface the service's own 403/409 message when present.
    toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    requests.reload();
  };

  if (requests.status === "loading") return <Loading label={tc("states.loading")} />;
  if (requests.status === "error") {
    return (
      <ErrorState
        onRetry={requests.reload}
        refText={requests.error?.ref ? tc("states.errorRef", { ref: requests.error.ref }) : undefined}
      />
    );
  }

  const rows = requests.data ?? [];
  if (rows.length === 0) {
    return (
      <EmptyState
        variant="compact"
        icon={<Inbox className="size-7" aria-hidden />}
        title={t("inbox.empty")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.map((req) => {
        const chip = requestStatusChip(req.status, t);
        const actionable = ["SENT", "DELIVERED", "ACCEPTED"].includes(req.status);
        // A started request always has a way back: to its exact draft or
        // published plan when one is linked, otherwise to the intake it was
        // started for (no second status change, no unlinked duplicate).
        const linkedVersionId = onOpenVersion ? req.linkedVersionId : null;
        const resume =
          req.status === "PUBLISHED"
            ? linkedVersionId
              ? { label: t("inbox.viewPublished"), run: () => onOpenVersion?.(linkedVersionId) }
              : null
            : req.status === "NEEDS_REVIEW" || req.status === "IN_PROGRESS"
              ? linkedVersionId
                ? { label: t("inbox.reviewDraft"), run: () => onOpenVersion?.(linkedVersionId) }
                : req.status === "IN_PROGRESS"
                  ? { label: t("inbox.continue"), run: () => onStart(req) }
                  : null
              : null;
        return (
          <Card key={req.id} padding="sm" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-heading text-base font-bold text-ink">
                  {req.learnerName || "—"}
                  {req.learnerGrade && (
                    <span className="ml-2 text-sm font-extrabold text-muted">
                      {t("inbox.grade", { grade: req.learnerGrade })}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="teal" dot>{subjectLabel(req.subject, t, tsn)}</Badge>
                  {req.courseName && <Badge tone="neutral">{req.courseName}</Badge>}
                  {req.academicYear && <Badge tone="neutral">{req.academicYear}</Badge>}
                </div>
              </div>
              <Badge tone={chip.tone} dot>{chip.label}</Badge>
            </div>

            {req.message && (
              <blockquote className="rounded-input border-l-4 border-primary-light/60 bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-muted-strong">
                {req.message}
              </blockquote>
            )}

            {req.status === "DECLINED" && req.declineReason && (
              <p className="text-sm text-muted">
                {t("inbox.decline")}: {req.declineReason}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {req.expiresAt ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted">
                  <Clock className="size-3.5" aria-hidden />
                  {t("inbox.expires", { date: formatDate(req.expiresAt) })}
                </span>
              ) : (
                <span />
              )}
              {resume && (
                <Button size="sm" shape="rounded" onClick={resume.run} data-request-resume={req.status}>
                  {resume.label}
                </Button>
              )}
              {actionable && (
                <div className="flex flex-wrap gap-2">
                  {["SENT", "DELIVERED"].includes(req.status) && (
                    <Button
                      size="sm"
                      shape="rounded"
                      loading={busyId === req.id}
                      onClick={() => act(req, "accept")}
                    >
                      {t("inbox.accept")}
                    </Button>
                  )}
                  {req.status === "ACCEPTED" && (
                    <Button
                      size="sm"
                      shape="rounded"
                      loading={busyId === req.id}
                      onClick={() => act(req, "start")}
                    >
                      {t("inbox.start")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    shape="rounded"
                    variant="ghost"
                    disabled={busyId === req.id}
                    onClick={() => {
                      setDeclineReason("");
                      setDeclining(req);
                    }}
                  >
                    {t("inbox.decline")}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}

      <Modal
        open={declining !== null}
        onClose={() => setDeclining(null)}
        title={t("inbox.decline")}
        footer={
          declining && (
            <>
              <Button
                variant="danger"
                shape="rounded"
                fullWidth
                loading={busyId === declining.id}
                onClick={() => act(declining, "decline", declineReason.trim() || undefined)}
              >
                {t("inbox.decline")}
              </Button>
              <Button
                variant="ghost"
                shape="rounded"
                fullWidth
                disabled={busyId === declining.id}
                onClick={() => setDeclining(null)}
              >
                {tc("actions.cancel")}
              </Button>
            </>
          )
        }
      >
        <Label htmlFor="curriculum-decline-reason">{t("inbox.declineReason")}</Label>
        <textarea
          id="curriculum-decline-reason"
          rows={3}
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          className={textareaClass}
        />
      </Modal>
    </div>
  );
}
