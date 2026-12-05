"use client";

/**
 * TEACHER GEN-ED Curriculum workspace ("Curriculum replaces Syllabus" — the
 * /teacher/syllabus route and nav id are kept for registry/mobile parity).
 *
 * One page, four tabs (teacher.curriculum.tabs): the parent request inbox,
 * all of the teacher's curricula, drafts needing review, and published
 * versions with the source-documents panel. Intake (upload / paste / author)
 * lives in a modal reachable from the header and from a request's "Start the
 * plan" action, which pre-links the upload to that curriculumRequestId.
 * Opening a version renders it in-page over the tab area: a draft in the
 * review editor, a published version as read-only detail. `?versionId=`
 * opens exactly that version and is kept in the address while it is open, so
 * a reload or a handoff link lands on the same one.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle, Clock, Plus, RotateCcw, Sparkles, Upload } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumDocumentSummary, CurriculumRequest, CurriculumVersionSummary } from "@/lib/api";
import { parseExtraction } from "@/lib/api/teacher-curriculum";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Button, Tabs, useToast } from "@/components/primitives";
import { RequestsInbox } from "@/components/teacher/curriculum/RequestsInbox";
import { IntakeModal } from "@/components/teacher/curriculum/IntakeModal";
import type { LeaveRequest } from "@/components/teacher/curriculum/ReviewEditor";
import { VersionView } from "@/components/teacher/curriculum/VersionView";
import { MineTab, NeedsReviewTab } from "@/components/teacher/curriculum/VersionLists";
import { PublishedTab } from "@/components/teacher/curriculum/PublishedTab";

type TabId = "requests" | "mine" | "needsReview" | "published";

/** Keeps `?versionId=` in step with the open version without a navigation. */
function syncVersionParam(versionId: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if ((url.searchParams.get("versionId") ?? null) === versionId) return;
  if (versionId) url.searchParams.set("versionId", versionId);
  else url.searchParams.delete("versionId");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function TeacherCurriculumPageClient({
  assistantEnabled = false,
  willTeachEnabled,
  initialVersionId = null,
}: {
  /** `?versionId=` from the address: the exact version to open first. */
  initialVersionId?: string | null;
  /** Server-resolved planningAssistant && syllabusAssistant — off, the
   *  entry point is absent (the assistant route itself stays honest). */
  assistantEnabled?: boolean;
  /** Optional override for tenant teacherWillTeachPreview capability; when
   *  omitted, resolved from /api/bff/identity/api/users/me/flags. */
  willTeachEnabled?: boolean;
}) {
  const t = useTranslations("teacher.curriculum");
  const tw = useTranslations("teacher.willTeach");
  const tcCov = useTranslations("teacher.objectiveCoverage");
  const ta = useTranslations("teacher.assistant");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();

  const [fetchedWillTeach, setFetchedWillTeach] = React.useState(false);
  React.useEffect(() => {
    if (typeof willTeachEnabled === "boolean") return;
    let alive = true;
    void fetch("/api/bff/identity/api/users/me/flags", {
      method: "GET",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { flags?: Record<string, unknown> } | null) => {
        if (!alive) return;
        setFetchedWillTeach(body?.flags?.teacherWillTeachPreview === true);
      })
      .catch(() => {
        if (alive) setFetchedWillTeach(false);
      });
    return () => {
      alive = false;
    };
  }, [willTeachEnabled]);

  const showWillTeach = typeof willTeachEnabled === "boolean" ? willTeachEnabled : fetchedWillTeach;

  const [tab, setTab] = React.useState<TabId>("requests");
  const [editorVersionId, setEditorVersionId] = React.useState<string | null>(initialVersionId);
  // The open editor's leave decision (save and leave / stay / discard). Every
  // exit this page owns goes through it; with no unsaved edits it runs at once.
  const leaveRequestRef = React.useRef<LeaveRequest | null>(null);
  const leaveThen = (action: () => void) => {
    if (leaveRequestRef.current) leaveRequestRef.current(action);
    else action();
  };

  // A link to another version while this page is already open (assistant
  // receipt, class-sync review) arrives as a new prop, not a new mount.
  const openedFromLink = React.useRef(initialVersionId);
  React.useEffect(() => {
    if (!initialVersionId || initialVersionId === openedFromLink.current) return;
    openedFromLink.current = initialVersionId;
    if (leaveRequestRef.current) leaveRequestRef.current(() => setEditorVersionId(initialVersionId));
    else setEditorVersionId(initialVersionId);
  }, [initialVersionId]);

  React.useEffect(() => {
    syncVersionParam(editorVersionId);
  }, [editorVersionId]);
  const [intakeOpen, setIntakeOpen] = React.useState(false);
  const [intakeRequest, setIntakeRequest] = React.useState<CurriculumRequest | null>(null);
  // Remounts the active tab content after cross-cutting writes (publish,
  // parse-complete) so lists re-fetch real state.
  const [refreshTick, setRefreshTick] = React.useState(0);

  // AG3 (U3, U5): surface drafts waiting in NEEDS_REVIEW and failed parses at
  // the workspace top level so teachers do not miss un-published or failed files.
  const [needsReviewDrafts, setNeedsReviewDrafts] = React.useState<CurriculumVersionSummary[]>([]);
  const [failedDocs, setFailedDocs] = React.useState<CurriculumDocumentSummary[]>([]);
  const [retryingDocId, setRetryingDocId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (editorVersionId) return;
    let alive = true;
    void Promise.resolve(api.listCurriculumVersions("NEEDS_REVIEW"))
      .then((res) => {
        if (!alive) return;
        setNeedsReviewDrafts(res && res.status === "success" && Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (alive) setNeedsReviewDrafts([]);
      });
    void Promise.resolve(api.listCurriculumDocuments())
      .then((res) => {
        if (!alive) return;
        if (!res || res.status !== "success" || !Array.isArray(res.data)) {
          setFailedDocs([]);
          return;
        }
        setFailedDocs(
          res.data.filter((doc) => {
            if (doc.malwareScanStatus === "infected") return false;
            const extraction = parseExtraction((doc as { extraction?: unknown }).extraction);
            return doc.parseStatus === "failed" || extraction?.status === "unreadable";
          }),
        );
      })
      .catch(() => {
        if (alive) setFailedDocs([]);
      });
    return () => {
      alive = false;
    };
  }, [editorVersionId, refreshTick]);

  const retryFailedDoc = async (documentId: string) => {
    setRetryingDocId(documentId);
    const r = await api.retryCurriculumParse(documentId);
    setRetryingDocId(null);
    if (r && r.status === "success" && r.data?.queued) {
      toast(t("documents.queued"));
      setRefreshTick((n) => n + 1);
    } else {
      toast(errorText(r?.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  const tabs = [
    { id: "requests", label: t("tabs.requests") },
    { id: "mine", label: t("tabs.mine") },
    { id: "needsReview", label: t("tabs.needsReview") },
    { id: "published", label: t("tabs.published") },
  ];

  const openIntake = (request: CurriculumRequest | null) => {
    setIntakeRequest(request);
    setIntakeOpen(true);
  };

  const onParsed = (versionId: string | null) => {
    setIntakeOpen(false);
    setIntakeRequest(null);
    setRefreshTick((n) => n + 1);
    setTab("needsReview");
    setEditorVersionId(versionId);
  };

  // The receipt names the version that was published: open that one, read-only.
  const onPublished = (versionId: string) => {
    setRefreshTick((n) => n + 1);
    setTab("published");
    setEditorVersionId(versionId);
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-base text-muted">{t("subtitle")}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {assistantEnabled ? (
            <Link
              href="/teacher/syllabus/assistant"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-input border border-violet-300 bg-violet-50 px-4 text-sm font-extrabold text-violet-800 hover:bg-violet-100"
            >
            <Sparkles className="size-4" aria-hidden />
              {ta("entryCta")}
            </Link>
          ) : null}
          <Link
            href="/teacher/objective-coverage"
            className="inline-flex min-h-[40px] items-center rounded-input border border-default bg-card px-4 text-sm font-extrabold text-muted-strong hover:bg-surface"
          >
            {tcCov("navLink")}
          </Link>
          {showWillTeach ? (
            <Link
              href="/teacher/will-teach"
              className="inline-flex min-h-[40px] items-center rounded-input border border-default bg-card px-4 text-sm font-extrabold text-muted-strong hover:bg-surface"
            >
              {tw("navLink")}
            </Link>
          ) : null}
          <Button
            size="sm"
            shape="rounded"
            leftIcon={<Plus className="size-4" aria-hidden />}
            onClick={() => leaveThen(() => openIntake(null))}
          >
            {t("intake.title")}
          </Button>
        </div>
      </div>

      {!editorVersionId && (needsReviewDrafts.length > 0 || failedDocs.length > 0) && (
        <div className="mt-4 flex flex-col gap-2.5">
          {needsReviewDrafts.length > 0 && (
            <div
              role="status"
              data-testid="needs-review-banner"
              className="flex flex-wrap items-center justify-between gap-3 rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                <div>
                  <div className="font-extrabold">
                    {t("banners.needsReviewTitle", { count: needsReviewDrafts.length })}
                  </div>
                  <p className="mt-0.5 text-xs text-amber-900">{t("banners.needsReviewBody")}</p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                shape="rounded"
                data-testid="needs-review-banner-cta"
                onClick={() => {
                  if (needsReviewDrafts.length === 1) {
                    setEditorVersionId(needsReviewDrafts[0].id);
                  } else {
                    setTab("needsReview");
                  }
                }}
              >
                {t("banners.needsReviewCta")}
              </Button>
            </div>
          )}

          {failedDocs.length > 0 && (
            <div
              role="alert"
              data-testid="parse-failure-banner"
              className="flex flex-col gap-2.5 rounded-input border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-700" aria-hidden />
                <div>
                  <div className="font-extrabold">
                    {t("banners.parseFailedTitle", { count: failedDocs.length })}
                  </div>
                  <p className="mt-0.5 text-xs text-red-900">{t("banners.parseFailedBody")}</p>
                </div>
              </div>
              <ul className="flex flex-col gap-2">
                {failedDocs.map((doc) => {
                  const canRetry = doc.parseStatus === "failed";
                  return (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200/80 bg-white/80 px-3 py-2"
                    >
                      <span className="truncate text-xs font-extrabold text-ink" title={doc.fileName}>
                        {doc.fileName}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {canRetry && (
                          <Button
                            size="sm"
                            variant="secondary"
                            shape="rounded"
                            className="h-8 px-3 text-xs"
                            loading={retryingDocId === doc.id}
                            onClick={() => void retryFailedDoc(doc.id)}
                            leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
                          >
                            {t("documents.retryParse")}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          shape="rounded"
                          className="h-8 px-3 text-xs"
                          onClick={() => openIntake(null)}
                          leftIcon={<Upload className="size-3.5" aria-hidden />}
                        >
                          {t("documents.reupload")}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <Tabs
          items={tabs}
          value={tab}
          onValueChange={(id) =>
            leaveThen(() => {
              setTab(id as TabId);
              setEditorVersionId(null);
            })
          }
          aria-label={t("title")}
        />
      </div>

      <div className="mt-4" role="tabpanel" aria-label={tabs.find((x) => x.id === tab)?.label as string}>
        {editorVersionId ? (
          <VersionView
            key={`${editorVersionId}:${refreshTick}`}
            versionId={editorVersionId}
            onBack={() => {
              setEditorVersionId(null);
              setRefreshTick((n) => n + 1);
            }}
            onPublished={onPublished}
            onOpenVersion={setEditorVersionId}
            leaveRequestRef={leaveRequestRef}
          />
        ) : (
          <React.Fragment key={refreshTick}>
            {tab === "requests" && (
              <RequestsInbox onStart={(request) => openIntake(request)} onOpenVersion={setEditorVersionId} />
            )}
            {tab === "mine" && (
              <MineTab onOpen={setEditorVersionId} onAdd={() => openIntake(null)} />
            )}
            {tab === "needsReview" && <NeedsReviewTab onOpen={setEditorVersionId} />}
            {tab === "published" && (
              <PublishedTab onOpen={setEditorVersionId} onReupload={() => openIntake(null)} />
            )}
          </React.Fragment>
        )}
      </div>

      <IntakeModal
        open={intakeOpen}
        onClose={() => {
          setIntakeOpen(false);
          setIntakeRequest(null);
          setRefreshTick((n) => n + 1);
        }}
        linkedRequest={intakeRequest}
        onParsed={onParsed}
      />
    </div>
  );
}
