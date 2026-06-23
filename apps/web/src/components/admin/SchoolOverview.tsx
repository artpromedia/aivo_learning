"use client";

import * as React from "react";
import { Upload, Link2, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { AdminAccountMenu } from "./AdminAccountMenu";

const KPI_COLOR = ["text-primary", "text-teal-600", "text-sky-500", "text-amber-600"];
const CLASS_STATUS: Record<string, string> = {
  onTrack: "bg-emerald-50 text-emerald-600",
  atRisk: "bg-amber-50 text-amber-700",
  needsSupport: "bg-red-50 text-error",
};

const SIS_PROVIDERS = [
  { id: "clever", name: "Clever" },
  { id: "classlink", name: "ClassLink" },
  { id: "powerschool", name: "PowerSchool" },
] as const;

const IMPORT_SOURCES = [
  { id: "csv", name: "OneRoster CSV" },
  { id: "clever", name: "Clever sync" },
  { id: "sftp", name: "SFTP drop" },
] as const;

type SchoolClass = { name: string; teacher: string; learners: string; mastery: string; iep: string; status: string };

export function SchoolOverview() {
  const t = useTranslations("admin.school");
  const tcol = useTranslations("admin.cols");

  const kpiKeys = ["learners", "classes", "completion", "iep"] as const;
  const kpiValues: Record<string, string> = { learners: "1,240", classes: "52", completion: "78%", iep: "142" };
  const support = t.raw("support") as { label: string; count: string; color: string; pct: number }[];
  const classes = t.raw("classes") as SchoolClass[];

  const [sisOpen, setSisOpen] = React.useState(false);
  const [sisConnected, setSisConnected] = React.useState<string | null>(null);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importQueued, setImportQueued] = React.useState(false);
  const [classesOpen, setClassesOpen] = React.useState(false);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-primary">{t("scopeName")}</div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
          <div className="text-sm text-muted-faint">{t("sub")}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSisOpen(true)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[11px] border px-4 py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              sisConnected ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-default bg-card text-primary hover:bg-surface",
            )}
          >
            {sisConnected ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
            {sisConnected ? `Connected · ${sisConnected}` : "Connect SIS"}
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <Upload className="size-4" aria-hidden /> Import roster
          </button>
          <AdminAccountMenu defaultWorkspace={t("scopeName")} />
        </div>
      </div>

      {importQueued && (
        <div className="mb-5 flex items-center gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-bold text-emerald-700" role="status">
          <Check className="size-4" aria-hidden /> Import started · {kpiValues.learners} students queued.
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpiKeys.map((k, i) => (
          <div key={k} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{t(`kpi.${k}`)}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{kpiValues[k]}</div>
            <div className="text-[11.5px] font-bold text-muted-faint">{t(`kpiDelta.${k}`)}</div>
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{t("supportTitle")}</div>
          <p className="mb-3.5 text-[13px] text-muted-faint">{t("supportSub")}</p>
          <div className="flex flex-col gap-3.5">
            {support.map((s) => (
              <div key={s.label}>
                <div className="mb-1 flex justify-between text-[13px]"><span className="font-bold text-ink">{s.label}</span><span className="font-extrabold" style={{ color: s.color }}>{s.count}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE2]"><div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: s.color }} /></div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="font-heading text-base font-bold text-ink">{t("classesTitle")}</div>
            <button type="button" onClick={() => setClassesOpen(true)} className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("viewAllClasses")}</button>
          </div>
          <div className="grid grid-cols-[1.4fr_1fr_0.7fr] gap-2 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{tcol("classCol")}</span><span>{tcol("teacher")}</span><span>{tcol("status")}</span>
          </div>
          {classes.map((c) => (
            <div key={c.name} className="grid grid-cols-[1.4fr_1fr_0.7fr] items-center gap-2 border-b border-subtle py-2.5 last:border-0">
              <div><div className="text-[13px] font-extrabold text-ink">{c.name}</div><div className="text-[11px] text-muted-faint">{c.learners} · {c.mastery}</div></div>
              <span className="truncate text-[12.5px] text-muted-strong">{c.teacher}</span>
              <span className={cn("justify-self-start rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", CLASS_STATUS[c.status])}>{t(`classStatus.${c.status}`)}</span>
            </div>
          ))}
        </div>
      </div>

      <ConnectSisModal
        open={sisOpen}
        onClose={() => setSisOpen(false)}
        onConnected={(name) => { setSisConnected(name); setSisOpen(false); }}
      />
      <ImportRosterModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onStarted={() => { setImportQueued(true); setImportOpen(false); }}
      />
      <AllClassesModal open={classesOpen} onClose={() => setClassesOpen(false)} classes={classes} t={t} tcol={tcol} />
    </div>
  );
}

function ConnectSisModal({ open, onClose, onConnected }: { open: boolean; onClose: () => void; onConnected: (name: string) => void }) {
  const { toast } = useToast();
  const [provider, setProvider] = React.useState<(typeof SIS_PROVIDERS)[number]>(SIS_PROVIDERS[0]);
  const [busy, setBusy] = React.useState(false);

  const connect = async () => {
    setBusy(true);
    const result = await api.connectIntegration(provider.id);
    setBusy(false);
    if (result.status !== "success") {
      toast("Could not connect SIS", { tone: "error" });
      return;
    }
    toast(`Connected to ${provider.name}`, { tone: "success" });
    onConnected(provider.name);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Connect SIS"
      description="Pick your student information system to sync rosters and identities."
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={connect} disabled={busy}>Connect</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {SIS_PROVIDERS.map((p) => {
          const active = p.id === provider.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setProvider(p)}
              className={cn(
                "rounded-pill border px-3.5 py-2 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "border-primary bg-primary text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {p.name}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function ImportRosterModal({ open, onClose, onStarted }: { open: boolean; onClose: () => void; onStarted: () => void }) {
  const { toast } = useToast();
  const [source, setSource] = React.useState<(typeof IMPORT_SOURCES)[number]>(IMPORT_SOURCES[0]);
  const [busy, setBusy] = React.useState(false);

  const start = async () => {
    setBusy(true);
    const result = await api.runRosterSync(source.id);
    setBusy(false);
    if (result.status !== "success") {
      toast("Could not start import", { tone: "error" });
      return;
    }
    toast(`Import started from ${source.name}`, { tone: "success" });
    onStarted();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import roster"
      description="Choose where to import students from, then start the import."
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={start} disabled={busy}>Start import</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {IMPORT_SOURCES.map((s) => {
          const active = s.id === source.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSource(s)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-[12px] border px-3.5 py-3 text-left text-[13.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "border-primary bg-primary/5 text-ink" : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {s.name}
              {active && <Check className="size-4 text-primary" aria-hidden />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function AllClassesModal({
  open, onClose, classes, t, tcol,
}: {
  open: boolean;
  onClose: () => void;
  classes: SchoolClass[];
  t: ReturnType<typeof useTranslations>;
  tcol: ReturnType<typeof useTranslations>;
}) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title={t("classesTitle")} description={t("sub")}>
      <div className="grid grid-cols-[1.4fr_1fr_0.6fr_0.6fr_0.8fr] gap-2 border-b border-subtle pb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{tcol("classCol")}</span><span>{tcol("teacher")}</span><span>{t("kpi.learners")}</span><span>IEP</span><span>{tcol("status")}</span>
      </div>
      <div className="max-h-[52vh] overflow-y-auto">
        {classes.map((c) => (
          <div key={c.name} className="grid grid-cols-[1.4fr_1fr_0.6fr_0.6fr_0.8fr] items-center gap-2 border-b border-subtle py-2.5 last:border-0">
            <div><div className="text-[13px] font-extrabold text-ink">{c.name}</div><div className="text-[11px] text-muted-faint">{c.mastery}</div></div>
            <span className="truncate text-[12.5px] text-muted-strong">{c.teacher}</span>
            <span className="text-[12.5px] font-bold text-ink">{c.learners}</span>
            <span className="text-[12.5px] text-muted-strong">{c.iep}</span>
            <span className={cn("justify-self-start rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", CLASS_STATUS[c.status])}>{t(`classStatus.${c.status}`)}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
