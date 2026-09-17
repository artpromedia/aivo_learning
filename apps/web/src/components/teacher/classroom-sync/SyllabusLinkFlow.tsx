"use client";

/**
 * D03 — the syllabus link flow: choose the class → add the syllabus
 * (upload a file / use a published syllabus / link the LMS course) →
 * ordinary save. Linking establishes usable instructional context with NO
 * per-item approval step afterwards. An upload rides the durable parse
 * pipeline (jobId in the URL so a reload resumes the SERVER-persisted
 * status), lands as a reviewable draft, and the teacher publishes it via
 * the existing curriculum workspace — AI output is never silently
 * published.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import {
  listAssignableCurriculumTargets,
  listCurriculumVersions,
  uploadCurriculumDocument,
} from "@/lib/api";
import { postSyllabusLink } from "@/lib/api/class-sync";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { SyllabusParseStatus } from "./SyllabusParseStatus";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

type LinkOutcome =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "linked"; versionId?: string }
  /** B10: a 200 whose payload says syllabusLinked:false — the course is
   *  connected but NO syllabus guides scope yet. Never rendered as done. */
  | { kind: "courseConnectedOnly" }
  | { kind: "parsing"; jobId: string }
  | { kind: "conflict" }
  | { kind: "failed" };

export function SyllabusLinkFlow() {
  const t = useTranslations("teacher.classSync.link");
  const router = useRouter();
  const params = useSearchParams();
  const preselectedClass = params.get("classId") ?? "";
  const resumeJobId = params.get("jobId");

  const targets = useResult(() => listAssignableCurriculumTargets(), []);
  const published = useResult(() => listCurriculumVersions("PUBLISHED"), []);

  const [classId, setClassId] = React.useState(preselectedClass);
  const [outcome, setOutcome] = React.useState<LinkOutcome>(
    resumeJobId ? { kind: "parsing", jobId: resumeJobId } : { kind: "idle" },
  );
  const [uploadBusy, setUploadBusy] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<"tooLarge" | "failed" | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  async function linkPublished(curriculumVersionId: string) {
    setOutcome({ kind: "saving" });
    const result = await postSyllabusLink({ classId, source: "published", curriculumVersionId });
    if (result.status === "success" && result.data) {
      setOutcome({ kind: "linked", versionId: result.data.versionId });
    } else if (result.status === "error" && result.error?.code === "SVC_409") {
      setOutcome({ kind: "conflict" });
    } else {
      setOutcome({ kind: "failed" });
    }
  }

  async function linkLmsCourse() {
    setOutcome({ kind: "saving" });
    const result = await postSyllabusLink({ classId, source: "lms_course" });
    if (result.status !== "success" || !result.data) {
      setOutcome({ kind: "failed" });
      return;
    }
    // B10: course-connected is not syllabus-linked. A 200 with
    // syllabusLinked:false renders the honest pending card, never success.
    if (result.data.syllabusLinked === false) {
      setOutcome({ kind: "courseConnectedOnly" });
      return;
    }
    setOutcome({ kind: "linked", versionId: result.data.versionId });
  }

  async function handleUpload(file: File) {
    setUploadError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("tooLarge");
      return;
    }
    setUploadBusy(true);
    try {
      // Browser-safe base64 (no Node Buffer): chunked to keep the argument
      // list bounded for large files.
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      const CHUNK = 0x8000;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      }
      const contentBase64 = btoa(binary);
      const uploaded = await uploadCurriculumDocument({
        filename: file.name,
        contentBase64,
        contentType: file.type || "application/octet-stream",
      });
      if (uploaded.status !== "success" || !uploaded.data) {
        setUploadError("failed");
        return;
      }
      const documentId = uploaded.data.document.id;
      const linked = await postSyllabusLink({ classId, source: "upload", documentId });
      const outcome = linked.status === "success" ? linked.data : undefined;
      if (outcome?.jobId) {
        // jobId in the URL: the durable status survives reload.
        router.replace(
          `/teacher/classroom-sync/link?classId=${encodeURIComponent(classId)}&jobId=${encodeURIComponent(outcome.jobId)}`,
        );
        setOutcome({ kind: "parsing", jobId: outcome.jobId });
      } else if (outcome) {
        setOutcome({ kind: "linked", versionId: outcome.versionId });
      } else {
        setUploadError("failed");
      }
    } finally {
      setUploadBusy(false);
    }
  }

  if (targets.status === "loading") return <Loading label={t("title")} />;
  if (targets.status === "error") return <ErrorState onRetry={targets.reload} />;
  const classrooms = targets.data?.classrooms ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <h1 className="font-heading text-[24px] font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 text-[13px] leading-5 text-muted-strong">{t("lead")}</p>
      </header>

      <section aria-labelledby="pick-class-title">
        <h2 id="pick-class-title" className="text-[15px] font-bold text-ink">
          {t("pickClass")}
        </h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {classrooms.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setClassId(c.id)}
              aria-pressed={classId === c.id}
              className={cn(
                "min-h-[44px] rounded-input border px-4 py-2 text-left text-[13px] font-bold",
                classId === c.id
                  ? "border-sky-400 bg-sky-50 text-sky-900"
                  : "border-default bg-card text-ink hover:bg-slate-50",
              )}
            >
              {c.name}
              {c.subject ? <span className="ml-2 font-normal text-muted-strong">{c.subject}</span> : null}
            </button>
          ))}
          {classrooms.length === 0 && (
            <p className="text-[13px] text-muted-strong">{t("noClasses")}</p>
          )}
        </div>
      </section>

      {classId && outcome.kind !== "parsing" && outcome.kind !== "linked" && (
        <section aria-labelledby="pick-source-title" className="space-y-3">
          <h2 id="pick-source-title" className="text-[15px] font-bold text-ink">
            {t("pickSource")}
          </h2>

          <div className="rounded-card border border-default bg-card p-4">
            <p className="text-[13px] font-bold text-ink">{t("upload.title")}</p>
            <p className="text-[12px] text-muted-strong">{t("upload.hint")}</p>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
              }}
            />
            <button
              type="button"
              disabled={uploadBusy}
              onClick={() => fileRef.current?.click()}
              className="mt-2 min-h-[44px] rounded-input border border-default bg-card px-4 text-[13px] font-bold text-ink hover:bg-slate-50 disabled:opacity-60"
            >
              {uploadBusy ? t("upload.uploading") : t("upload.choose")}
            </button>
            {uploadError && (
              <p role="alert" className="mt-2 text-[12px] font-bold text-rose-700">
                {t(`upload.${uploadError}`)}
              </p>
            )}
          </div>

          <div className="rounded-card border border-default bg-card p-4">
            <p className="text-[13px] font-bold text-ink">{t("published.title")}</p>
            <p className="text-[12px] text-muted-strong">{t("published.hint")}</p>
            {published.status === "success" && (published.data?.length ?? 0) > 0 ? (
              <ul className="mt-2 grid gap-2">
                {(published.data ?? []).map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      disabled={outcome.kind === "saving"}
                      onClick={() => void linkPublished(v.id)}
                      className="min-h-[44px] w-full rounded-input border border-default bg-card px-4 text-left text-[13px] font-bold text-ink hover:bg-slate-50 disabled:opacity-60"
                    >
                      {v.title}
                      <span className="ml-2 font-normal text-muted-strong">{v.subject}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted-strong">{t("published.empty")}</p>
            )}
          </div>

          <div className="rounded-card border border-default bg-card p-4">
            <p className="text-[13px] font-bold text-ink">{t("lms.title")}</p>
            <p className="text-[12px] text-muted-strong">{t("lms.hint")}</p>
            <button
              type="button"
              disabled={outcome.kind === "saving"}
              onClick={() => void linkLmsCourse()}
              className="mt-2 min-h-[44px] rounded-input border border-default bg-card px-4 text-[13px] font-bold text-ink hover:bg-slate-50 disabled:opacity-60"
            >
              {t("lms.action")}
            </button>
          </div>

          {outcome.kind === "conflict" && (
            <p role="alert" className="text-[12px] font-bold text-amber-800">
              {t("authorityConflict")}
            </p>
          )}
          {outcome.kind === "failed" && (
            <p role="alert" className="text-[12px] font-bold text-rose-700">
              {t("failed")}
            </p>
          )}
        </section>
      )}

      {outcome.kind === "parsing" && (
        <SyllabusParseStatus
          jobId={outcome.jobId}
          onReady={(versionId) => {
            if (versionId) router.push(`/teacher/syllabus?versionId=${encodeURIComponent(versionId)}`);
          }}
        />
      )}

      {outcome.kind === "courseConnectedOnly" && (
        <div role="status" className="rounded-card border border-amber-200 bg-amber-50 p-4">
          <p className="text-[13px] font-bold text-amber-900">◐ {t("courseConnectedTitle")}</p>
          <p className="mt-1 text-[12px] leading-5 text-amber-800">{t("courseConnectedBody")}</p>
          <button
            type="button"
            onClick={() => setOutcome({ kind: "idle" })}
            className="mt-2 min-h-[44px] rounded-input border border-amber-300 bg-card px-4 text-[13px] font-bold text-amber-900"
          >
            {t("courseConnectedAction")}
          </button>
        </div>
      )}

      {outcome.kind === "linked" && (
        <div role="status" className="rounded-card border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-[13px] font-bold text-emerald-800">✓ {t("linkedTitle")}</p>
          <p className="mt-1 text-[12px] leading-5 text-emerald-800">
            {outcome.versionId ? t("linkedBodyVersioned", { versionId: outcome.versionId }) : t("linkedBody")}
          </p>
          <button
            type="button"
            onClick={() => router.push(`/teacher/classroom-sync?classId=${encodeURIComponent(classId)}`)}
            className="mt-2 min-h-[44px] rounded-input border border-emerald-300 bg-card px-4 text-[13px] font-bold text-emerald-800"
          >
            {t("backToOverview")}
          </button>
        </div>
      )}
    </div>
  );
}
