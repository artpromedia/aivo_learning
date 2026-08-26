"use client";

import { useMemo, useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { importContentPack, validateContentPack, type PackValidation } from "@/lib/platform-api";
import type { ContentItemRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const statusTone = (s: ContentItemRow["status"]) =>
  s === "published" ? "ok" : s === "in_review" ? "warn" : "neutral";

// Client-safe mirror of the server getter's row adapter (server.ts getContentRows):
// same field fallbacks, same status normalisation, no server-only imports.
const adaptContentItem = (wire: unknown): ContentItemRow => {
  const r = wire as Record<string, unknown>;
  const status = String(r?.status ?? "").toLowerCase();
  const updated = r?.updatedAt ?? r?.createdAt;
  return {
    id: String(r?.id ?? ""),
    title: String(r?.title ?? r?.name ?? ""),
    kind: "pack",
    status: status.includes("publish") ? "published" : status.includes("review") ? "in_review" : "draft",
    owner: String(r?.owner ?? r?.createdBy ?? "—"),
    updatedAt: (typeof updated === "string" ? updated : updated ? String(updated) : "").slice(0, 10),
  };
};

/**
 * Real pack creation = the content-cms import flow: paste a pack document,
 * dry-run it against POST /packs/validate, then persist via POST /packs
 * (transactional upsert, audited `content_pack.imported`). Import is enabled
 * only after a passing validation of the exact text that will be submitted.
 */
function ImportPackDialog({
  onCancel,
  onImported,
}: {
  onCancel: () => void;
  onImported: () => void;
}) {
  const [text, setText] = useState("");
  const [validation, setValidation] = useState<PackValidation | null>(null);
  const [validatedText, setValidatedText] = useState<string | null>(null);
  const [busy, setBusy] = useState<"validate" | "import" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const parse = (): unknown | null => {
    try {
      return JSON.parse(text);
    } catch {
      setErr("The document is not valid JSON.");
      return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Import content pack" className="flex max-h-[85vh] w-[min(640px,100%)] flex-col rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">Import content pack</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Paste the pack document (JSON). Validation runs server-side; import persists the pack and records
          an audited <code className="text-[12px]">content_pack.imported</code> receipt.
        </p>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setValidation(null); setErr(null); }}
          rows={12}
          spellCheck={false}
          placeholder='{"id": "pack-fractions-01", "title": "Fractions — visual models", …}'
          className="mt-4 min-h-0 flex-1 rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[12.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
        />
        {validation ? (
          validation.ok ? (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-semibold text-emerald-700">
              Structurally valid.{" "}
              {validation.publishable
                ? "Meets the publishable floor."
                : `Draft only — ${validation.floorIssueCount ?? 0} publishable-floor issue${(validation.floorIssueCount ?? 0) === 1 ? "" : "s"} remain.`}
            </div>
          ) : (
            <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              <p className="font-semibold">{validation.issueCount} validation issue{validation.issueCount === 1 ? "" : "s"} — the pack was not stored.</p>
              <ul className="mt-1 list-inside list-disc">
                {validation.issues.slice(0, 8).map((i, n) => (
                  <li key={n}><code className="text-[12px]">{i.code}</code>{i.detail ? ` — ${i.detail}` : ""}</li>
                ))}
              </ul>
            </div>
          )
        ) : null}
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            variant="secondary"
            disabled={busy !== null || !text.trim()}
            onClick={async () => {
              const pack = parse();
              if (pack == null) return;
              setBusy("validate"); setErr(null);
              const res = await validateContentPack(pack);
              setBusy(null);
              if (res.status === "success") { setValidation(res.data); setValidatedText(text); }
              else setErr(res.status === "error" ? res.error : "Validation is unavailable.");
            }}
          >
            {busy === "validate" ? "Validating…" : "Validate"}
          </Button>
          <Button
            disabled={busy !== null || !validation?.ok || validatedText !== text}
            onClick={async () => {
              const pack = parse();
              if (pack == null) return;
              setBusy("import"); setErr(null);
              const res = await importContentPack(pack);
              setBusy(null);
              if (res.status === "success") onImported();
              else setErr(res.status === "error" ? res.error : "The pack could not be imported.");
            }}
          >
            {busy === "import" ? "Importing…" : "Import pack"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Global content list on the server-cursor grid: search, tabs, sort and paging
 * round-trip through the BFF, so the browser holds one page — never the whole
 * library (D20). Tab keys equal the old DataTable tab labels so existing ?tab=
 * deep links keep resolving.
 */
export function ContentClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin/content-cms/packs", adaptContentItem), []);
  const [importing, setImporting] = useState(false);
  const [reload, setReload] = useState(0);

  const columns: GridColumn<ContentItemRow>[] = [
    { key: "title", label: "Title", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "kind", label: "Kind", sortable: true, cardRole: "badge", cell: (r) => <Badge tone="neutral">{r.kind}</Badge> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "owner", label: "Owner", sortable: true, cell: (r) => <span className="text-slate-700">{r.owner}</span> },
    { key: "updatedAt", label: "Updated", sortable: true, cell: (r) => <span className="text-slate-400">{r.updatedAt}</span> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setImporting(true)}>Import pack…</Button>
        </div>
      ) : null}
      <AdminDataGrid
        heading="All content"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.title}
        canManage={canManage}
        reloadKey={reload}
        tabs={[
          { key: "Published", label: "Published" },
          { key: "In review", label: "In review" },
          { key: "Draft", label: "Draft" },
        ]}
        emptyTitle="No content yet"
        emptyBody="Packs appear here as authors publish them to the platform library."
      />
      {importing ? (
        <ImportPackDialog
          onCancel={() => setImporting(false)}
          onImported={() => { setImporting(false); setReload((n) => n + 1); }}
        />
      ) : null}
    </>
  );
}
