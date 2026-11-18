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
import { Plus, Sparkles } from "lucide-react";
import type { CurriculumRequest } from "@/lib/api";
import { Button, Tabs } from "@/components/primitives";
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
  const ta = useTranslations("teacher.assistant");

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
            {tab === "published" && <PublishedTab onOpen={setEditorVersionId} />}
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
