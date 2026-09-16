"use client";

/**
 * District calendar import (syllabus-sync GAP-8 closure).
 *
 * Districts export closure calendars as ICS and spreadsheets as CSV; this
 * card takes that file, shows the SERVER-parsed inventory (every event
 * becomes a term, a break, or a skipped row with its reason — a board
 * meeting never silently becomes an instructional pause), and only then
 * publishes through the same scope-calendar plane as manual entry:
 * hierarchy shielding, pacing-plan flagging, audit, counters — identical.
 * No client-side parsing: one parser, server truth.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import type { ResultError } from "@/lib/errors/presentation";
import { useResult } from "@/lib/api/useResult";
import { getCurriculumCoverage } from "@/lib/api/curriculum-admin";
import {
  previewCalendarImport,
  publishCalendarImport,
  type CalendarImportPreview,
} from "@/lib/api/calendar-import";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";

export function CalendarImportCard() {
  const t = useTranslations("admin.readiness.import");
  const errorText = useErrorText();
  const tErrors = useTranslations("errors");
  const { toast } = useToast();
  const coverage = useResult(() => getCurriculumCoverage(), []);

  const [districtId, setDistrictId] = React.useState<string>("");
  const [fileName, setFileName] = React.useState<string>("");
  const [content, setContent] = React.useState<string>("");
  const [name, setName] = React.useState<string>("");
  const [academicYear, setAcademicYear] = React.useState<string>("");
  const [preview, setPreview] = React.useState<CalendarImportPreview | null>(null);
  // The FAILURE, so the card can present a localized explanation AND keep the
  // service's row-level validation detail for the admin who uploaded the file.
  const [previewFailure, setPreviewFailure] = React.useState<ResultError | null>(null);
  const [busy, setBusy] = React.useState<"preview" | "publish" | null>(null);

  const districts =
    coverage.status === "success" ? (coverage.data?.districtIds ?? []) : [];
  const effectiveDistrict = districtId || districts[0]?.districtId || "";

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setContent(await file.text());
    setPreview(null);
    setPreviewFailure(null);
  };

  const runPreview = async () => {
    if (!content || !effectiveDistrict) return;
    setBusy("preview");
    setPreview(null);
    setPreviewFailure(null);
    const r = await previewCalendarImport({
      scopeType: "DISTRICT",
      scopeId: effectiveDistrict,
      content,
      ...(name ? { name } : {}),
      ...(academicYear ? { academicYear } : {}),
    });
    setBusy(null);
    if (r.status === "success" && r.data) {
      setPreview(r.data);
    } else {
      setPreviewFailure(r.error ?? null);
    }
  };

  const runPublish = async () => {
    if (!content || !effectiveDistrict || !preview) return;
    setBusy("publish");
    const r = await publishCalendarImport({
      scopeType: "DISTRICT",
      scopeId: effectiveDistrict,
      content,
      ...(name ? { name } : {}),
      ...(academicYear ? { academicYear } : {}),
    });
    setBusy(null);
    if (r.status === "success" && r.data) {
      toast(t("publishedToast", { flagged: r.data.pacingPlansFlagged }), { tone: "success" });
      setPreview(null);
      setContent("");
      setFileName("");
    } else {
      toast(errorText(r.error, t("publishFailedToast")), { tone: "error" });
    }
  };

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-heading text-lg font-bold text-ink">{t("heading")}</h2>
      <p className="mt-1 text-[13px] font-semibold text-muted">{t("subtitle")}</p>

      {districts.length === 0 ? (
        <p className="mt-3 text-[13px] font-semibold text-muted-strong">{t("noDistricts")}</p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-[220px] flex-col gap-1 text-[12.5px] font-extrabold text-muted-strong">
              {t("district")}
              <select
                value={effectiveDistrict}
                onChange={(e) => {
                  setDistrictId(e.target.value);
                  // The preview is scoped to ONE district; switching the
                  // target invalidates it — publish must re-preview.
                  setPreview(null);
                  setPreviewFailure(null);
                }}
                className="min-h-[40px] rounded-lg border border-default bg-card px-3 text-[13px] font-semibold text-ink"
              >
                {districts.map((d) => (
                  <option key={d.districtId} value={d.districtId}>
                    {d.districtName || d.districtId}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-[200px] flex-col gap-1 text-[12.5px] font-extrabold text-muted-strong">
              {t("name")}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
                className="min-h-[40px] rounded-lg border border-default bg-card px-3 text-[13px] font-semibold text-ink"
              />
            </label>
            <label className="flex min-w-[140px] flex-col gap-1 text-[12.5px] font-extrabold text-muted-strong">
              {t("academicYear")}
              <input
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026–27"
                className="min-h-[40px] rounded-lg border border-default bg-card px-3 text-[13px] font-semibold text-ink"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-[12.5px] font-extrabold text-muted-strong">
            {t("fileLabel")}
            <input
              type="file"
              accept=".ics,.csv,text/calendar,text/csv"
              onChange={onFile}
              className="text-[13px] font-semibold text-ink file:mr-3 file:min-h-[36px] file:rounded-pill file:border file:border-default file:bg-card file:px-3 file:font-extrabold file:text-muted-strong"
            />
          </label>
          {fileName ? (
            <p className="text-[12.5px] font-semibold text-muted">{fileName}</p>
          ) : null}

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={runPreview}
              disabled={!content || !effectiveDistrict || busy !== null}
            >
              {busy === "preview" ? t("previewing") : t("preview")}
            </Button>
            <Button
              size="sm"
              onClick={runPublish}
              disabled={
                busy !== null ||
                !preview ||
                preview.validationProblems.length > 0 ||
                (preview.terms.length === 0 && preview.breaks.length === 0)
              }
            >
              {busy === "publish" ? t("publishing") : t("publish")}
            </Button>
          </div>

          {previewFailure ? (
            <div role="alert" className="flex flex-col gap-1">
              <p className="text-[13px] font-bold text-red-700">
                {errorText(previewFailure, t("previewFailedToast"))}
              </p>
              {/* The service's row-level validation text is about THIS admin's
                  own uploaded file, so it is genuinely theirs to read and is
                  kept — as labelled detail under the localized explanation,
                  never as the explanation itself. */}
              {previewFailure.message ? (
                <details className="text-[12px] text-slate-500">
                  <summary className="cursor-pointer font-extrabold uppercase tracking-[0.05em]">
                    {tErrors("detailsLabel")}
                  </summary>
                  <p className="mt-1 font-mono" data-import-detail>
                    {previewFailure.message}
                  </p>
                  {previewFailure.ref ? (
                    <p className="mt-1">{tErrors("supportRef", { ref: previewFailure.ref })}</p>
                  ) : null}
                </details>
              ) : null}
            </div>
          ) : null}

          {preview ? (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-bold text-ink">
                {t("previewSummary", {
                  format: preview.format.toUpperCase(),
                  terms: preview.terms.length,
                  breaks: preview.breaks.length,
                  skipped: preview.skipped.length,
                })}
              </p>
              {preview.validationProblems.length > 0 ? (
                <ul role="alert" className="list-disc pl-5 text-[12.5px] font-semibold text-red-700">
                  {preview.validationProblems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : null}
              {preview.terms.length > 0 || preview.breaks.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left">
                    <thead>
                      <tr className="text-[11.5px] font-extrabold uppercase tracking-wide text-muted">
                        <th className="py-1.5 pr-3">{t("colName")}</th>
                        <th className="py-1.5 pr-3">{t("colKind")}</th>
                        <th className="py-1.5 pr-3">{t("colStart")}</th>
                        <th className="py-1.5">{t("colEnd")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.terms.map((row) => (
                        <tr key={`t-${row.term_number}-${row.start_date}`} className="border-t border-slate-100">
                          <td className="py-1.5 pr-3 text-[13px] font-bold text-ink">
                            {row.title || t("termFallback", { number: row.term_number })}
                          </td>
                          <td className="py-1.5 pr-3 text-[12.5px] font-semibold text-muted-strong">{t("kindTerm")}</td>
                          <td className="py-1.5 pr-3 text-[12.5px] font-semibold text-muted-strong">{row.start_date}</td>
                          <td className="py-1.5 text-[12.5px] font-semibold text-muted-strong">{row.end_date}</td>
                        </tr>
                      ))}
                      {preview.breaks.map((row) => (
                        <tr key={`b-${row.start_date}-${row.name}`} className="border-t border-slate-100">
                          <td className="py-1.5 pr-3 text-[13px] font-bold text-ink">{row.name || t("breakFallback")}</td>
                          <td className="py-1.5 pr-3 text-[12.5px] font-semibold text-muted-strong">{row.kind}</td>
                          <td className="py-1.5 pr-3 text-[12.5px] font-semibold text-muted-strong">{row.start_date}</td>
                          <td className="py-1.5 text-[12.5px] font-semibold text-muted-strong">{row.end_date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {preview.skipped.length > 0 ? (
                <div>
                  <p className="text-[12.5px] font-extrabold text-muted-strong">{t("skippedHeading")}</p>
                  <ul className="list-disc pl-5 text-[12.5px] font-semibold text-muted">
                    {preview.skipped.map((s) => (
                      <li key={`${s.item}-${s.reason}`}>
                        {s.item} — {s.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {preview.warnings.length > 0 ? (
                <ul className="list-disc pl-5 text-[12.5px] font-semibold text-amber-800">
                  {preview.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
