"use client";
import { useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { Button, Badge } from "@/components/primitives";
import {
  importContentPack,
  validateContentPack,
  type PackValidation,
} from "@/lib/platform-api";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import type { ContentPackFacts as PackFacts } from "@/lib/platform-api/content-lifecycle";
import { ContentPackFacts } from "./ContentPackFacts";
import { DialogTrap } from "@aivo/overlay-kit";
import { LessonContentReviewClient } from "./LessonContentReviewClient";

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
  const copy = useTranslations("paA.content");
  const [text, setText] = useState("");
  const [validation, setValidation] = useState<PackValidation | null>(null);
  const [validatedText, setValidatedText] = useState<string | null>(null);
  const [busy, setBusy] = useState<"validate" | "import" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const parse = (): unknown | null => {
    try {
      return JSON.parse(text);
    } catch {
      setErr(copy("theDocumentIsNotValidJSON"));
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
        aria-label={copy("importContentPack")}
        className="flex max-h-[85vh] w-[min(640px,100%)] flex-col rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">
          {" "}{copy("importContentPack")}{" "}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {" "}{copy("pasteThePackDocumentJSONValidationRuns")}{" "}
          <code className="text-xs">{"content_pack.imported"}</code> {" "}{copy("receipt")}{" "}</p>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setValidation(null);
            setErr(null);
          }}
          rows={12}
          spellCheck={false}
          placeholder='{ "id": "...", "title": "..." }'
          className="mt-4 min-h-0 flex-1 rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-xs text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
        />
        {validation ? (
          validation.ok ? (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-700">
              {" "}{copy("structurallyValid")}{" "}
              {validation.publishable
                ? copy("meetsThePublishableFloor")
                : copy("draftFloor", { count: validation.floorIssueCount ?? copy("unknown") })}
            </div>
          ) : (
            <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <p className="font-semibold">
                {copy("validationIssues", { count: validation.issueCount })}
              </p>
              <ul className="mt-1 list-inside list-disc">
                {validation.issues.slice(0, 8).map((issue, index) => (
                  <li key={index}><code className="text-xs">{issue.code}</code>{issue.detail ? ` — ${issue.detail}` : ""}</li>
                ))}
              </ul>
            </div>
          )
        ) : null}
        {err ? <div role="alert" className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{copy("cancel")}</Button>
          <Button variant="secondary" disabled={busy !== null || !text.trim()} onClick={async () => {
            const pack = parse();
            if (pack == null) return;
            setBusy("validate");
            setErr(null);
            const result = await validateContentPack(pack);
            setBusy(null);
            if (result.status === "success") {
              setValidation(result.data);
              setValidatedText(text);
            } else setErr(result.status === "error" ? result.error : copy("validationIsUnavailable"));
          }}>{busy === "validate" ? copy("validating") : copy("validate")}</Button>
          <Button disabled={busy !== null || !validation?.ok || validatedText !== text} onClick={async () => {
            const pack = parse();
            if (pack == null) return;
            setBusy("import");
            setErr(null);
            const result = await importContentPack(pack);
            setBusy(null);
            if (result.status === "success") onImported();
            else setErr(result.status === "error" ? result.error : copy("thePackCouldNotBeImported"));
          }}>{busy === "import" ? copy("importing") : copy("importPack")}</Button>
        </div>
      </div>
    </div>
  );
}

export function ContentClient({
  canManage,
  actorId,
  source,
  inReview = false,
}: {
  canManage: boolean;
  actorId: string;
  source: OverviewSourceResult<PackFacts[]>;
  inReview?: boolean;
}) {
  const copy = useTranslations("paA.content");
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [importing, setImporting] = useState(false);
  useEffect(() => setHydrated(true), []);
  const display = (value: string) => value === "Not recorded" ? copy("notRecorded") : value;
  return <>
    <nav role="tablist" aria-label="Content review tabs" className="my-4 flex gap-3 border-b border-plane-200">
      <Link
        href="/platform/content"
        role="tab"
        aria-selected={!inReview}
        className={`border-b-2 px-3 py-2 text-sm font-semibold ${inReview ? "border-transparent text-slate-500" : "border-aivo-primary text-aivo-primary"}`}
      >
        {copy("cMSContentPacks")}
      </Link>
      <Link
        href="/platform/content?tab=In%20review"
        role="tab"
        aria-selected={inReview}
        className={`border-b-2 px-3 py-2 text-sm font-semibold ${inReview ? "border-aivo-primary text-aivo-primary" : "border-transparent text-slate-500"}`}
      >
        In review
      </Link>
    </nav>
    {inReview ? <LessonContentReviewClient actorId={actorId} canManage={canManage} /> : <>
    {canManage ? <div className="mb-4 flex justify-end"><Button onClick={() => setImporting(true)}>{copy("importPack2")}</Button></div> : null}
    <section id="pack-details" aria-label={copy("cMSContentPacks")} className="my-4 space-y-3">
      <h2 className="text-lg font-bold">{copy("cMSContentPacks")}</h2>
      <p className="text-sm">{copy("allRecordsReturnedByTheCMSList")}</p>
      {source.data === null ? <div role="status"><p>{source.state === "permission_limited" ? copy("permissionLimitedTheCMSRequiresContentManage") : copy("contentUnavailableNoSourceReadingThisIs")}</p><Button variant="secondary" onClick={() => router.refresh()}>{copy("retry")}</Button></div>
        : source.data.length === 0 ? <p>{copy("noPacksReturnedByTheCMS")}</p>
        : !hydrated ? <ul className="space-y-3">{source.data.map((pack) => <ContentPackFacts key={pack.id} pack={pack} />)}</ul>
        : <SnapshotGrid sourceId={CONTENT_SOURCE_IDS.packs} asOf={null} heading={copy("cMSContentPacks")} rows={source.data} emptyTitle={copy("noContentPacks")} emptyBody={copy("contentCmsConfirmedNoPackRecords")} columns={[
          { key: "id", label: copy("iD"), cardRole: "title", cell: (pack) => <Link className="font-semibold underline" href={`/platform/content/${encodeURIComponent(pack.id)}`}>{pack.title}<code className="block text-xs">{pack.id}</code></Link> },
          { key: "version", label: copy("version"), cell: (pack) => display(pack.version) },
          { key: "subject", label: copy("subject"), cell: (pack) => display(pack.subject) },
          { key: "gradeBand", label: copy("gradeBand"), cell: (pack) => display(pack.gradeBand) },
          { key: "lifecycle", label: copy("lifecycle"), cardRole: "badge", cell: (pack) => <Badge tone={pack.lifecycle === "Published" ? "ok" : pack.lifecycle === "Draft" ? "info" : "warn"}>{pack.lifecycle === "Published" ? copy("publishedCMSOnly") : pack.lifecycle === "Draft" ? copy("draft") : copy("unknownLifecycle")}</Badge> },
          { key: "validation", label: copy("validation"), cell: (pack) => <Badge tone={pack.validationOk === true ? "ok" : "warn"}>{pack.validationOk === true ? copy("passed") : pack.validationOk === false ? copy("failed") : copy("unknown")}</Badge> },
          { key: "review", label: copy("review"), cell: (pack) => pack.reviewDeclared ? copy("packDeclared") : copy("notProvided") },
          { key: "updated", label: copy("updated"), cell: (pack) => pack.updatedAt === "Not recorded" ? copy("unavailable") : pack.updatedAt },
        ]} />}
    </section>
    {importing ? <ImportPackDialog onCancel={() => setImporting(false)} onImported={() => { setImporting(false); router.refresh(); }} /> : null}
    </>}
  </>;
}
