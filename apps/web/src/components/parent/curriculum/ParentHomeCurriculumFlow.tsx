"use client";

/**
 * AG4 (U4, after D2) — Parent home-curriculum upload, review, publish and
 * archive flow.
 *
 * Shown ONLY when:
 *   1. DV3's `parentHomeschoolCurriculum` feature flag is enabled, AND
 *   2. The learner has NO school enrollment (`isEligibleForParentHomeCurriculum`).
 *
 * Calls DV3's `/api/parent/curriculum/learners/:learnerId/...` endpoints only.
 * Never infers parse completion or publication on the client.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Archive, BookOpen, CheckCircle2, FileText, Plus, RefreshCw, RotateCcw, Trash2, Upload } from "lucide-react";
import {
  archiveParentCurriculumVersion,
  encodeTextToBase64,
  getParentCurriculumVersion,
  isEligibleForParentHomeCurriculum,
  isSchoolEnrolledError,
  publishParentCurriculumVersion,
  readFileAsBase64,
  requeueParentCurriculumParse,
  saveParentCurriculumUnits,
  uploadParentCurriculumDocument,
  type ParentCurriculumUploadReceipt,
} from "@/lib/api/parent-curriculum";
import type { TeacherCurriculumDetail } from "@/lib/api/teacher-curriculum";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Badge, Button, Card, Input, Label, useToast } from "@/components/primitives";
import { ConfirmDialog, FormErrorBanner, Loading } from "@/components/states";

const SUBJECTS = ["math", "reading", "science", "social_studies"] as const;
const EDITABLE_STATUSES: ReadonlySet<string> = new Set(["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"]);

export interface HubVersionSummary {
  id: string;
  title: string;
  subject: string;
  status: string;
  versionNumber: number;
}

export interface ParentHomeCurriculumFlowProps {
  learnerId: string;
  learnerName: string;
  readOnly: boolean;
  schoolingMode: string | null | undefined;
  schoolId: string | null | undefined;
  gradeLevel?: string | null;
  versions: readonly HubVersionSummary[];
  /** Called after upload, save, publish, or archive so the hub reloads truth. */
  onChanged: () => void;
  /** Optional override for DV3's `parentHomeschoolCurriculum` flag (tests). */
  flagEnabled?: boolean;
}

interface EditableHomeUnit {
  key: string;
  title: string;
  durationWeeks: number;
  objectives: Array<{ key: string; text: string }>;
}

let keyCounter = 0;
const nextId = () => `hc-${++keyCounter}`;

function toEditableHomeUnits(detail: TeacherCurriculumDetail): EditableHomeUnit[] {
  return detail.units.map((u) => ({
    key: u.id || nextId(),
    title: u.title,
    durationWeeks: u.durationWeeks || 1,
    objectives: u.objectives.map((o) => ({ key: o.id || nextId(), text: o.text })),
  }));
}

export function ParentHomeCurriculumFlow({
  learnerId,
  learnerName,
  readOnly,
  schoolingMode,
  schoolId,
  gradeLevel,
  versions,
  onChanged,
  flagEnabled,
}: ParentHomeCurriculumFlowProps) {
  const t = useTranslations("parent.curriculum.homeUpload");
  const tSubj = useTranslations("teacher.curriculum.subjects");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();

  const [fetchedFlag, setFetchedFlag] = React.useState(false);
  React.useEffect(() => {
    if (typeof flagEnabled === "boolean") return;
    let alive = true;
    void fetch("/api/bff/identity/api/users/me/flags", {
      method: "GET",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { flags?: Record<string, unknown> } | null) => {
        if (!alive) return;
        setFetchedFlag(body?.flags?.parentHomeschoolCurriculum === true);
      })
      .catch(() => {
        if (alive) setFetchedFlag(false);
      });
    return () => {
      alive = false;
    };
  }, [flagEnabled]);

  const featureOn = typeof flagEnabled === "boolean" ? flagEnabled : fetchedFlag;
  const eligible = isEligibleForParentHomeCurriculum({ readOnly, schoolingMode, schoolId });

  // Upload form state
  const [inputMode, setInputMode] = React.useState<"file" | "paste">("file");
  const [subject, setSubject] = React.useState<string>("math");
  const [title, setTitle] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [pastedText, setPastedText] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<ParentCurriculumUploadReceipt | null>(null);
  const [retryingParse, setRetryingParse] = React.useState(false);
  const [enrolledConflict, setEnrolledConflict] = React.useState(false);

  // Draft / version review state
  const [openVersionId, setOpenVersionId] = React.useState<string | null>(null);
  const [loadingVersion, setLoadingVersion] = React.useState(false);
  const [detail, setDetail] = React.useState<TeacherCurriculumDetail | null>(null);
  const [units, setUnits] = React.useState<EditableHomeUnit[]>([]);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);
  const [archiveTargetId, setArchiveTargetId] = React.useState<string | null>(null);
  const [archiving, setArchiving] = React.useState(false);
  const [reviewError, setReviewError] = React.useState<string | null>(null);

  if (!featureOn || !eligible) return null;

  const canUpload =
    !uploading &&
    !enrolledConflict &&
    title.trim().length > 0 &&
    (inputMode === "file" ? selectedFile !== null : pastedText.trim().length > 0);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpload) return;
    setUploading(true);
    setUploadError(null);
    try {
      const payload =
        inputMode === "file" && selectedFile
          ? {
              filename: selectedFile.name,
              contentType: selectedFile.type || "application/octet-stream",
              contentBase64: await readFileAsBase64(selectedFile),
              subject,
              title: title.trim(),
              ...(gradeLevel ? { gradeLevel } : {}),
            }
          : {
              filename: `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48) || "home-curriculum"}.txt`,
              contentType: "text/plain",
              contentBase64: encodeTextToBase64(pastedText.trim()),
              subject,
              title: title.trim(),
              ...(gradeLevel ? { gradeLevel } : {}),
            };
      const res = await uploadParentCurriculumDocument(learnerId, payload);
      if (res.status === "success" && res.data) {
        setReceipt(res.data);
        setSelectedFile(null);
        setPastedText("");
        setTitle("");
        toast(t("uploadedToast"), { tone: "success" });
        onChanged();
      } else if (isSchoolEnrolledError(res)) {
        setEnrolledConflict(true);
      } else {
        setUploadError(errorText(res.error, t("uploadFailed")));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRetryParse = async (documentId: string) => {
    setRetryingParse(true);
    const res = await requeueParentCurriculumParse(learnerId, documentId);
    setRetryingParse(false);
    if (res.status === "success" && res.data?.queued) {
      toast(t("parseQueuedToast"), { tone: "success" });
      onChanged();
    } else if (isSchoolEnrolledError(res)) {
      setEnrolledConflict(true);
    } else {
      toast(errorText(res.error, t("retryParseFailed")), { tone: "error" });
    }
  };

  const openVersion = async (versionId: string) => {
    setOpenVersionId(versionId);
    setLoadingVersion(true);
    setReviewError(null);
    setDetail(null);
    const res = await getParentCurriculumVersion(learnerId, versionId);
    setLoadingVersion(false);
    if (res.status === "success" && res.data) {
      setDetail(res.data);
      setUnits(toEditableHomeUnits(res.data));
      setDirty(false);
    } else if (isSchoolEnrolledError(res)) {
      setEnrolledConflict(true);
      setOpenVersionId(null);
    } else {
      setReviewError(errorText(res.error, t("loadVersionFailed")));
    }
  };

  const saveUnits = async () => {
    if (!detail || !detail.revision || saving) return;
    setSaving(true);
    setReviewError(null);
    const res = await saveParentCurriculumUnits(learnerId, detail.version.id, {
      expectedRevision: detail.revision.number,
      units: units.map((u, idx) => ({
        title: u.title.trim() || t("untitledUnit"),
        orderIndex: idx,
        durationWeeks: Math.max(1, u.durationWeeks),
        objectives: u.objectives
          .map((o) => o.text.trim())
          .filter(Boolean)
          .map((objectiveText) => ({ objectiveText })),
      })),
    });
    setSaving(false);
    if (res.status === "success" && res.data) {
      setDetail((prev) => (prev ? { ...prev, revision: res.data!.revision } : prev));
      setDirty(false);
      toast(t("savedToast"), { tone: "success" });
      onChanged();
    } else if (isSchoolEnrolledError(res)) {
      setEnrolledConflict(true);
    } else {
      setReviewError(errorText(res.error, t("saveFailed")));
    }
  };

  const publishVersion = async () => {
    if (!detail || !detail.revision || dirty || publishing) return;
    setPublishing(true);
    setReviewError(null);
    const res = await publishParentCurriculumVersion(learnerId, detail.version.id, {
      expectedRevision: detail.revision.number,
    });
    setPublishing(false);
    if (res.status === "success" && res.data?.ok) {
      toast(t("publishedToast", { name: learnerName }), { tone: "success" });
      setOpenVersionId(null);
      setDetail(null);
      onChanged();
    } else if (isSchoolEnrolledError(res)) {
      setEnrolledConflict(true);
    } else {
      setReviewError(errorText(res.error, t("publishFailed")));
    }
  };

  const confirmArchive = async () => {
    if (!archiveTargetId || archiving) return;
    setArchiving(true);
    const res = await archiveParentCurriculumVersion(learnerId, archiveTargetId);
    setArchiving(false);
    setArchiveTargetId(null);
    if (res.status === "success" && res.data?.archived) {
      toast(t("archivedToast"), { tone: "success" });
      if (openVersionId === archiveTargetId) {
        setOpenVersionId(null);
        setDetail(null);
      }
      onChanged();
    } else if (isSchoolEnrolledError(res)) {
      setEnrolledConflict(true);
    } else {
      toast(errorText(res.error, t("archiveFailed")), { tone: "error" });
    }
  };

  const manageableVersions = versions.filter(
    (v) => EDITABLE_STATUSES.has(v.status) || v.status === "PUBLISHED",
  );
  const versionEditable = detail !== null && !detail.readOnly && EDITABLE_STATUSES.has(detail.version.status);

  return (
    <Card padding="lg" as="section" aria-label={t("title")} data-testid="parent-home-curriculum-flow" className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="size-4 text-action" aria-hidden />
          <h2 className="font-heading text-base font-bold text-ink">{t("title")}</h2>
        </div>
        <p className="mt-1 text-sm text-muted">{t("subtitle", { name: learnerName })}</p>
      </div>

      {enrolledConflict && (
        <div role="alert" data-testid="parent-home-enrolled-notice" className="rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
          {t("schoolEnrolledNotice", { name: learnerName })}
        </div>
      )}

      {!enrolledConflict && (
        <form onSubmit={(e) => void handleUpload(e)} className="space-y-3 rounded-input border border-default bg-surface/40 p-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("inputModeLabel")}>
            <Button
              type="button"
              size="sm"
              shape="rounded"
              variant={inputMode === "file" ? "primary" : "secondary"}
              data-testid="home-curriculum-mode-file"
              onClick={() => setInputMode("file")}
            >
              {t("modeFile")}
            </Button>
            <Button
              type="button"
              size="sm"
              shape="rounded"
              variant={inputMode === "paste" ? "primary" : "secondary"}
              data-testid="home-curriculum-mode-paste"
              onClick={() => setInputMode("paste")}
            >
              {t("modePaste")}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="hc-subject">{t("subjectLabel")}</Label>
              <select
                id="hc-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                data-testid="home-curriculum-subject"
                className="h-10 w-full rounded-input border border-default bg-white px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {SUBJECTS.map((key) => (
                  <option key={key} value={key}>
                    {tSubj(key)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="hc-title">{t("titleLabel")}</Label>
              <Input
                id="hc-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("titlePlaceholder")}
                data-testid="home-curriculum-title"
              />
            </div>
          </div>

          {inputMode === "file" ? (
            <div>
              <Label htmlFor="hc-file">{t("fileLabel")}</Label>
              <input
                id="hc-file"
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg"
                data-testid="home-curriculum-file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-input border border-default bg-white px-3 py-2 text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-extrabold file:text-primary"
              />
              <p className="mt-1 text-xs text-muted">{t("fileHint")}</p>
            </div>
          ) : (
            <div>
              <Label htmlFor="hc-paste">{t("pasteLabel")}</Label>
              <textarea
                id="hc-paste"
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={t("pastePlaceholder")}
                data-testid="home-curriculum-paste"
                className="w-full rounded-input border border-default bg-white px-3 py-2 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}

          {uploadError && <FormErrorBanner title={t("uploadFailedTitle")}>{uploadError}</FormErrorBanner>}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">{t("reviewBeforeLessonsNote", { name: learnerName })}</p>
            <Button
              type="submit"
              size="sm"
              shape="rounded"
              loading={uploading}
              disabled={!canUpload}
              data-testid="home-curriculum-upload-submit"
              leftIcon={<Upload className="size-4" aria-hidden />}
            >
              {uploading ? t("uploading") : t("uploadCta")}
            </Button>
          </div>
        </form>
      )}

      {receipt && (
        <div
          role="status"
          data-testid="home-curriculum-upload-receipt"
          className="flex flex-wrap items-center justify-between gap-3 rounded-input border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950"
        >
          <div className="flex items-start gap-2.5">
            <FileText className="mt-0.5 size-4 shrink-0 text-blue-700" aria-hidden />
            <div>
              <div className="font-extrabold">{receipt.document.fileName}</div>
              <p className="mt-0.5 text-xs text-blue-900">
                {receipt.document.malwareScanStatus === "scan_pending"
                  ? t("scanPendingBody")
                  : t("parseQueuedBody")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              shape="rounded"
              className="h-8 px-3 text-xs"
              loading={retryingParse}
              data-testid="home-curriculum-retry-parse"
              onClick={() => void handleRetryParse(receipt.document.id)}
              leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
            >
              {t("retryParse")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              shape="rounded"
              className="h-8 px-3 text-xs"
              onClick={onChanged}
              leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
            >
              {t("refreshDrafts")}
            </Button>
          </div>
        </div>
      )}

      {manageableVersions.length > 0 && (
        <div className="space-y-2" data-testid="home-curriculum-versions">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
            {t("versionsHeading")}
          </h3>
          <ul className="divide-y divide-subtle rounded-input border border-default bg-card">
            {manageableVersions.map((v) => {
              const isDraft = EDITABLE_STATUSES.has(v.status);
              return (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-ink">{v.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span>{tSubj(SUBJECTS.includes(v.subject as (typeof SUBJECTS)[number]) ? v.subject : "math")}</span>
                      <Badge tone={isDraft ? "warning" : "success"} dot>
                        {isDraft ? t("statusDraft") : t("statusPublished")}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={isDraft ? "primary" : "secondary"}
                      shape="rounded"
                      className="h-8 px-3 text-xs"
                      data-testid={`home-curriculum-open-${v.id}`}
                      onClick={() => void openVersion(v.id)}
                    >
                      {isDraft ? t("reviewDraftCta") : t("viewPublishedCta")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      shape="rounded"
                      className="h-8 px-3 text-xs"
                      data-testid={`home-curriculum-archive-${v.id}`}
                      onClick={() => setArchiveTargetId(v.id)}
                      leftIcon={<Archive className="size-3.5" aria-hidden />}
                    >
                      {t("archiveCta")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {openVersionId && (
        <div
          data-testid="home-curriculum-review-editor"
          className="space-y-3 rounded-input border border-default bg-surface/50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base font-bold text-ink">
              {detail ? detail.version.title : t("reviewTitle")}
            </h3>
            <Button
              size="sm"
              variant="ghost"
              shape="rounded"
              onClick={() => {
                setOpenVersionId(null);
                setDetail(null);
              }}
            >
              {tc("actions.close")}
            </Button>
          </div>

          {loadingVersion && <Loading label={tc("states.loading")} card={false} />}
          {reviewError && <FormErrorBanner title={t("reviewErrorTitle")}>{reviewError}</FormErrorBanner>}

          {detail && (
            <>
              <div className="space-y-3">
                {units.map((unit, uIdx) => (
                  <div key={unit.key} className="space-y-2 rounded-input border border-default bg-card p-3">
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Label htmlFor={`hc-unit-${unit.key}`}>{t("unitTitleLabel", { n: uIdx + 1 })}</Label>
                        <Input
                          id={`hc-unit-${unit.key}`}
                          value={unit.title}
                          disabled={!versionEditable}
                          onChange={(e) => {
                            const nextTitle = e.target.value;
                            setUnits((prev) => prev.map((u) => (u.key === unit.key ? { ...u, title: nextTitle } : u)));
                            setDirty(true);
                          }}
                        />
                      </div>
                      {versionEditable && units.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          shape="rounded"
                          aria-label={t("removeUnit")}
                          onClick={() => {
                            setUnits((prev) => prev.filter((u) => u.key !== unit.key));
                            setDirty(true);
                          }}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-extrabold text-muted-strong">{t("objectivesLabel")}</div>
                      {unit.objectives.map((obj, oIdx) => (
                        <div key={obj.key} className="flex items-center gap-2">
                          <Input
                            aria-label={t("objectiveItemLabel", { n: oIdx + 1 })}
                            value={obj.text}
                            disabled={!versionEditable}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              setUnits((prev) =>
                                prev.map((u) =>
                                  u.key === unit.key
                                    ? {
                                        ...u,
                                        objectives: u.objectives.map((o) =>
                                          o.key === obj.key ? { ...o, text: nextText } : o,
                                        ),
                                      }
                                    : u,
                                ),
                              );
                              setDirty(true);
                            }}
                          />
                          {versionEditable && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              shape="rounded"
                              aria-label={t("removeObjective")}
                              onClick={() => {
                                setUnits((prev) =>
                                  prev.map((u) =>
                                    u.key === unit.key
                                      ? { ...u, objectives: u.objectives.filter((o) => o.key !== obj.key) }
                                      : u,
                                  ),
                                );
                                setDirty(true);
                              }}
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </Button>
                          )}
                        </div>
                      ))}
                      {versionEditable && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          shape="rounded"
                          className="h-8 px-3 text-xs"
                          leftIcon={<Plus className="size-3.5" aria-hidden />}
                          onClick={() => {
                            setUnits((prev) =>
                              prev.map((u) =>
                                u.key === unit.key
                                  ? { ...u, objectives: [...u.objectives, { key: nextId(), text: "" }] }
                                  : u,
                              ),
                            );
                            setDirty(true);
                          }}
                        >
                          {t("addObjective")}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {versionEditable && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    shape="rounded"
                    leftIcon={<Plus className="size-3.5" aria-hidden />}
                    onClick={() => {
                      setUnits((prev) => [
                        ...prev,
                        { key: nextId(), title: "", durationWeeks: 1, objectives: [{ key: nextId(), text: "" }] },
                      ]);
                      setDirty(true);
                    }}
                  >
                    {t("addUnit")}
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      shape="rounded"
                      loading={saving}
                      disabled={!dirty || saving || !detail.revision}
                      data-testid="home-curriculum-save-units"
                      onClick={() => void saveUnits()}
                    >
                      {tc("actions.save")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      shape="rounded"
                      loading={publishing}
                      disabled={dirty || publishing || !detail.revision || units.length === 0}
                      data-testid="home-curriculum-publish"
                      leftIcon={<CheckCircle2 className="size-4" aria-hidden />}
                      onClick={() => void publishVersion()}
                    >
                      {t("publishCta", { name: learnerName })}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={archiveTargetId !== null}
        onClose={() => setArchiveTargetId(null)}
        onConfirm={() => void confirmArchive()}
        title={t("archiveConfirmTitle")}
        body={t("archiveConfirmBody", { name: learnerName })}
        confirmLabel={t("archiveCta")}
        cancelLabel={tc("actions.cancel")}
        loading={archiving}
      />
    </Card>
  );
}
