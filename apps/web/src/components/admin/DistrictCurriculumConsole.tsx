"use client";

import * as React from "react";
import { BookOpen, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { CurriculumPolicy, CurriculumLocationPreview } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

const fmt = (n: number) => n.toLocaleString();

// Enum → guaranteed flat i18n key (avoids next-intl missing-key throws + keeps
// the audit happy — every value below has a real translation in all locales).
const MODE_KEY: Record<string, string> = {
  location_based: "curModeLocationBased",
  district_default: "curModeDistrictDefault",
  manual: "curModeManual",
};
const UNMAPPED_KEY: Record<string, string> = {
  manual_review: "curUnmappedReview",
  auto_default: "curUnmappedAutoDefault",
  block: "curUnmappedBlock",
};

/**
 * District curriculum console (DoD §15). Every figure is real + tenant-scoped
 * from GET /api/district/curriculum (mapping distribution, sources, per-school
 * status, policy). The policy editor is a real PUT /api/district/curriculum/policy
 * mutation (UserManage + audit). The location preview calls the real
 * curriculum-lookup service. Unmapped learners are the real learners with no
 * framework mapped. No mock data, no fake counts.
 */
export function DistrictCurriculumConsole() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const res = useResult(() => api.getDistrictCurriculum(), []);
  const data = res.status === "success" ? res.data : undefined;

  const [editOpen, setEditOpen] = React.useState(false);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
            <BookOpen className="size-7 text-primary" aria-hidden />
            {t("curTitle")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-faint">{t("curSub")}</p>
        </div>
        {data && (
          <Button variant="dark" size="sm" onClick={() => setEditOpen(true)}>
            {t("curEditPolicy")}
          </Button>
        )}
      </div>

      {res.status === "loading" && <Loading label={tc("states.loading")} />}
      {res.status === "error" && (
        <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}

      {res.status === "success" && data && (
        <div className="space-y-5">
          {/* Summary tiles — real counts */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label={t("curTotalLearners")} value={fmt(data.summary.totalLearners)} />
            <Tile
              label={t("curMapped")}
              value={`${fmt(data.summary.mapped)} · ${data.summary.mappedPct}%`}
              tone="text-emerald-600"
            />
            <Tile label={t("curUnmapped")} value={fmt(data.summary.unmapped)} tone="text-amber-600" />
            <Tile label={t("curManualOverrides")} value={fmt(data.summary.manualOverrides)} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <PolicyCard policy={data.policy} t={t} />
            <LocationPreviewTool t={t} tc={tc} />
          </div>

          {/* Curriculum distribution */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="mb-3 font-heading text-base font-bold text-ink">{t("curDistributionTitle")}</div>
            {data.distribution.length === 0 ? (
              <EmptyState title={t("curDistributionEmpty")} />
            ) : (
              <div className="space-y-2.5">
                {data.distribution.map((d) => {
                  const pct =
                    data.summary.mapped > 0 ? Math.round((d.learners / data.summary.mapped) * 100) : 0;
                  return (
                    <div key={d.framework}>
                      <div className="mb-1 flex items-center justify-between text-[13px]">
                        <span className="font-bold text-ink">{d.framework}</span>
                        <span className="tabular-nums text-muted-strong">{fmt(d.learners)}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-default/30">
                        <div className="h-full bg-teal-500" style={{ width: `${pct}%` }} aria-hidden />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Per-school mapping status */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="mb-3 font-heading text-base font-bold text-ink">{t("curBySchoolTitle")}</div>
            {data.bySchool.length === 0 ? (
              <EmptyState title={t("curBySchoolEmpty")} />
            ) : (
              <div className="overflow-hidden rounded-[14px] border border-subtle">
                <div className="grid grid-cols-[2fr_1fr_1fr] gap-2.5 border-b border-subtle bg-surface px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                  <span>{t("curColSchool")}</span>
                  <span className="text-right">{t("curMapped")}</span>
                  <span className="text-right">{t("curUnmapped")}</span>
                </div>
                {data.bySchool.map((s) => (
                  <div
                    key={s.schoolId ?? "unassigned"}
                    className="grid grid-cols-[2fr_1fr_1fr] items-center gap-2.5 border-b border-subtle px-3.5 py-2.5 last:border-0"
                  >
                    <span className="truncate text-[13.5px] font-extrabold text-ink">
                      {s.schoolName ?? t("curUnassigned")}
                    </span>
                    <span className="text-right tabular-nums text-[13px] text-emerald-700">{fmt(s.mapped)}</span>
                    <span className="text-right tabular-nums text-[13px] text-amber-700">{fmt(s.unmapped)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Unmapped learners — real, paged list for follow-up */}
          <UnmappedLearners t={t} tc={tc} />
        </div>
      )}

      {data && (
        <EditPolicyModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          policy={data.policy}
          t={t}
          tc={tc}
          onSaved={() => {
            setEditOpen(false);
            toast(t("curPolicySaved"), { tone: "success" });
            res.reload();
          }}
          onError={(m) => toast(m, { tone: "error" })}
        />
      )}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone ?? "text-ink"}`}>{value}</div>
    </div>
  );
}

function PolicyCard({
  policy,
  t,
}: {
  policy: CurriculumPolicy;
  t: ReturnType<typeof useTranslations>;
}) {
  const modeLabel = MODE_KEY[policy.mode] ? t(MODE_KEY[policy.mode]) : policy.mode;
  const unmappedLabel = UNMAPPED_KEY[policy.unmappedLearnerBehavior]
    ? t(UNMAPPED_KEY[policy.unmappedLearnerBehavior])
    : policy.unmappedLearnerBehavior;
  const rows: Array<[string, string]> = [
    [t("curPolicyMode"), modeLabel],
    [t("curPolicyDefault"), policy.defaultCurriculum ?? t("curNone")],
    [t("curPolicySchoolOverrides"), policy.allowSchoolOverrides ? t("settingsYes") : t("settingsNo")],
    [t("curPolicyManualOverrides"), policy.allowManualOverrides ? t("settingsYes") : t("settingsNo")],
    [t("curPolicyUnmapped"), unmappedLabel],
  ];
  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <div className="font-heading text-base font-bold text-ink">{t("curPolicyTitle")}</div>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            policy.source === "configured" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"
          }`}
        >
          {policy.source === "configured" ? t("curSourceConfigured") : t("curSourceDefault")}
        </span>
      </div>
      <dl className="space-y-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 text-[13px]">
            <dt className="text-muted-faint">{k}</dt>
            <dd className="font-bold text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LocationPreviewTool({
  t,
  tc,
}: {
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
}) {
  const [zip, setZip] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<CurriculumLocationPreview | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !zip.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.previewCurriculumLocation(zip.trim());
      if (r.status === "success") setResult(r.data ?? null);
      else {
        setResult(null);
        setErr(r.error?.message ?? t("curLocationError"));
      }
    } catch {
      setResult(null);
      setErr(t("curLocationError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center gap-2 font-heading text-base font-bold text-ink">
        <MapPin className="size-4 text-primary" aria-hidden />
        {t("curLocationTitle")}
      </div>
      <p className="mb-3 text-[13px] text-muted-faint">{t("curLocationSub")}</p>
      <form onSubmit={run} className="flex gap-2">
        <input
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          placeholder={t("curLocationZip")}
          aria-label={t("curLocationZip")}
          className="flex-1 rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <Button type="submit" variant="dark" size="sm" disabled={busy || !zip.trim()}>
          {busy ? tc("states.loading") : t("curLocationCheck")}
        </Button>
      </form>
      {err && <p className="mt-3 text-[13px] text-red-600">{err}</p>}
      {result && (
        <div className="mt-3 rounded-[12px] border border-subtle bg-surface p-3 text-[13px]">
          <div className="font-bold text-ink">{result.curriculumFramework}</div>
          <div className="text-muted-faint">
            {[result.districtName, result.state, result.region].filter(Boolean).join(" · ") || result.standards}
          </div>
          <div className="mt-1 text-[11px] uppercase tracking-wide text-muted-faint">
            {t("curLocationSource", { source: result.source })}
          </div>
        </div>
      )}
    </div>
  );
}

function UnmappedLearners({
  t,
  tc,
}: {
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
}) {
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () => api.listDistrictCurriculumUnmapped({ page, pageSize: 10, search: search || undefined }),
    [page, search],
  );
  const rows = res.status === "success" && res.data ? res.data.items : [];
  const total = res.status === "success" && res.data ? res.data.total : 0;
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="font-heading text-base font-bold text-ink">{t("curUnmappedTitle")}</div>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("curUnmappedSearch")}
          aria-label={t("curUnmappedSearch")}
          className="w-full max-w-xs rounded-[11px] border border-default bg-card px-3.5 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>
      {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
      {res.status === "error" && <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} />}
      {res.status === "success" &&
        (rows.length === 0 ? (
          <EmptyState title={t("curUnmappedEmptyTitle")} body={t("curUnmappedEmptyBody")} />
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1fr_1.5fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("curColLearner")}</span>
              <span>{t("curColGrade")}</span>
              <span>{t("curColSchool")}</span>
            </div>
            {rows.map((l) => (
              <div
                key={l.id}
                className="grid grid-cols-[2fr_1fr_1.5fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0"
              >
                <span className="truncate text-[13.5px] font-extrabold text-ink">{l.name}</span>
                <span className="text-[13px] text-muted-strong">{l.gradeLevel ?? "—"}</span>
                <span className="truncate text-[13px] text-muted-strong">{l.schoolName ?? "—"}</span>
              </div>
            ))}
            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-[13px]">
                <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {tc("actions.prev")}
                </Button>
                <span className="text-muted-faint">
                  {t("curPageOf", { page, totalPages })}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {tc("actions.next")}
                </Button>
              </div>
            )}
          </>
        ))}
    </div>
  );
}

function EditPolicyModal({
  open,
  onClose,
  policy,
  t,
  tc,
  onSaved,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  policy: CurriculumPolicy;
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
  onSaved: () => void;
  onError: (m: string) => void;
}) {
  const [mode, setMode] = React.useState(policy.mode);
  const [defaultCurriculum, setDefaultCurriculum] = React.useState(policy.defaultCurriculum ?? "");
  const [allowSchool, setAllowSchool] = React.useState(policy.allowSchoolOverrides);
  const [allowManual, setAllowManual] = React.useState(policy.allowManualOverrides);
  const [unmapped, setUnmapped] = React.useState(policy.unmappedLearnerBehavior);
  const [busy, setBusy] = React.useState(false);

  // Reset local form state whenever the source policy changes (after a save).
  React.useEffect(() => {
    setMode(policy.mode);
    setDefaultCurriculum(policy.defaultCurriculum ?? "");
    setAllowSchool(policy.allowSchoolOverrides);
    setAllowManual(policy.allowManualOverrides);
    setUnmapped(policy.unmappedLearnerBehavior);
  }, [policy]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.updateDistrictCurriculumPolicy({
        mode,
        defaultCurriculum: defaultCurriculum.trim() || null,
        allowSchoolOverrides: allowSchool,
        allowManualOverrides: allowManual,
        unmappedLearnerBehavior: unmapped,
      });
      if (r.status === "success" && r.data?.success) onSaved();
      else onError(r.status === "error" ? (r.error?.message ?? t("curPolicySaveFailed")) : t("curPolicySaveFailed"));
    } catch {
      onError(t("curPolicySaveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const MODES = ["location_based", "district_default", "manual"];
  const UNMAPPED = ["manual_review", "auto_default", "block"];

  return (
    <Modal open={open} onClose={onClose} title={t("curEditPolicy")}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-[13px] font-bold text-ink">{t("curPolicyMode")}</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_KEY[m] ? t(MODE_KEY[m]) : m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-bold text-ink">{t("curPolicyDefault")}</label>
          <input
            value={defaultCurriculum}
            onChange={(e) => setDefaultCurriculum(e.target.value)}
            placeholder={t("curPolicyDefaultPlaceholder")}
            className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <label className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <input type="checkbox" checked={allowSchool} onChange={(e) => setAllowSchool(e.target.checked)} />
          {t("curPolicySchoolOverrides")}
        </label>
        <label className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <input type="checkbox" checked={allowManual} onChange={(e) => setAllowManual(e.target.checked)} />
          {t("curPolicyManualOverrides")}
        </label>
        <div>
          <label className="block text-[13px] font-bold text-ink">{t("curPolicyUnmapped")}</label>
          <select
            value={unmapped}
            onChange={(e) => setUnmapped(e.target.value)}
            className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {UNMAPPED.map((u) => (
              <option key={u} value={u}>
                {UNMAPPED_KEY[u] ? t(UNMAPPED_KEY[u]) : u}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button type="submit" variant="dark" size="sm" disabled={busy}>
            {busy ? tc("states.loading") : tc("actions.save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
