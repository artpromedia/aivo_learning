"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/primitives";
import {
  importContentPack,
  validateContentPack,
  type PackValidation,
} from "@/lib/platform-api";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import type { ContentPackFacts as PackFacts } from "@/lib/platform-api/content-lifecycle";
import { ContentPackFacts } from "./ContentPackFacts";
import { DialogTrap } from "@aivo/overlay-kit";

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
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import content pack"
        className="flex max-h-[85vh] w-[min(640px,100%)] flex-col rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">
          Import content pack
        </h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Paste the pack document (JSON). Validation runs server-side; import
          persists the pack and records an audited{" "}
          <code className="text-[12px]">content_pack.imported</code> receipt.
        </p>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setValidation(null);
            setErr(null);
          }}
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
              <p className="font-semibold">
                {validation.issueCount} validation issue
                {validation.issueCount === 1 ? "" : "s"} — the pack was not
                stored.
              </p>
              <ul className="mt-1 list-inside list-disc">
                {validation.issues.slice(0, 8).map((i, n) => (
                  <li key={n}>
                    <code className="text-[12px]">{i.code}</code>
                    {i.detail ? ` — ${i.detail}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : null}
        {err ? (
          <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">
            {err}
          </div>
        ) : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            disabled={busy !== null || !text.trim()}
            onClick={async () => {
              const pack = parse();
              if (pack == null) return;
              setBusy("validate");
              setErr(null);
              const res = await validateContentPack(pack);
              setBusy(null);
              if (res.status === "success") {
                setValidation(res.data);
                setValidatedText(text);
              } else
                setErr(
                  res.status === "error"
                    ? res.error
                    : "Validation is unavailable.",
                );
            }}
          >
            {busy === "validate" ? "Validating…" : "Validate"}
          </Button>
          <Button
            disabled={
              busy !== null || !validation?.ok || validatedText !== text
            }
            onClick={async () => {
              const pack = parse();
              if (pack == null) return;
              setBusy("import");
              setErr(null);
              const res = await importContentPack(pack);
              setBusy(null);
              if (res.status === "success") onImported();
              else
                setErr(
                  res.status === "error"
                    ? res.error
                    : "The pack could not be imported.",
                );
            }}
          >
            {busy === "import" ? "Importing…" : "Import pack"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ContentClient({
  canManage,
  source,
}: {
  canManage: boolean;
  source: OverviewSourceResult<PackFacts[]>;
}) {
  const router = useRouter();
  const [importing, setImporting] = useState(false);

  return (
    <>
      {canManage ? (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setImporting(true)}>Import pack…</Button>
        </div>
      ) : null}
      <section
        id="pack-details"
        aria-label="CMS content packs"
        className="my-4 space-y-3"
      >
        <h2 className="text-lg font-bold">CMS content packs</h2>
        <p className="text-sm">
          All records returned by the CMS list. This endpoint does not provide
          cursor paging or tab/search filters.
        </p>
        {source.data === null ? (
          <p role="status">
            {source.state === "permission_limited"
              ? "Permission-limited — the CMS requires content.manage even for list reads."
              : "Content unavailable — no source reading; this is not an empty library."}
          </p>
        ) : source.data.length === 0 ? (
          <p>No packs returned by the CMS.</p>
        ) : (
          <ul className="space-y-3">
            {source.data.map((pack) => (
              <ContentPackFacts key={pack.id} pack={pack} />
            ))}
          </ul>
        )}
      </section>
      {importing ? (
        <ImportPackDialog
          onCancel={() => setImporting(false)}
          onImported={() => {
            setImporting(false);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
