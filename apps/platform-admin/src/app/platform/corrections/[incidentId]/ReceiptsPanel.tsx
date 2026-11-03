import { useTranslations } from "next-intl";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
import type {
  CorrectionReceipt,
  ReceiptOutcome,
} from "@/lib/platform-api/corrections";

const OUTCOMES: ReceiptOutcome[] = [
  "recomputed",
  "retracted",
  "review_required",
  "preserved_newer",
  "skipped_unaffected",
  "already_corrected",
  "quarantined",
  "superseded",
  "failed",
];

export function ReceiptsPanel({
  receipts,
  total,
  outcome,
  onOutcomeChange,
}: {
  receipts: CorrectionReceipt[];
  total: number;
  outcome: ReceiptOutcome | "all";
  onOutcomeChange: (outcome: ReceiptOutcome | "all") => void;
}) {
  const copy = useTranslations("paA.corrections");
  return (
    <section className="overflow-hidden rounded-xl border border-plane-200 bg-white ">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            {" "}{copy("outcomeReceipts")}{" "}</h3>
          <p className="text-xs text-slate-500">{total} {" "}{copy("receiptsReturned")}</p>
        </div>
        <label className="text-sm font-semibold text-slate-600">
          {" "}{copy("outcome")}{" "}<select
            value={outcome}
            onChange={(event) =>
              onOutcomeChange(event.target.value as ReceiptOutcome | "all")
            }
            className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"
          >
            <option value="all">{copy("all")}</option>
            {OUTCOMES.map((item) => (
              <option key={item} value={item}>
                {copy(`enums.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <SnapshotGrid sourceId={SOURCE_IDS.correctionReceipts} heading={copy("outcomeReceiptsFirst100")} rows={receipts} asOf={null} emptyTitle={copy("noReceiptsMatchThisOutcome")} emptyBody={copy("theServerReturnedNoReceiptsForThis")} columns={[
        { key: "createdAt", label: copy("when"), cardRole: "meta", cell: (receipt) => new Date(receipt.createdAt).toLocaleString() },
        { key: "recordId", label: copy("record"), cardRole: "title", cell: (receipt) => <code className="break-all text-xs">{receipt.recordId}</code> },
        { key: "outcome", label: copy("outcome"), cardRole: "badge", cell: (receipt) => copy(`enums.${receipt.outcome}`) },
        { key: "learnerId", label: copy("learner"), cell: (receipt) => receipt.learnerId ?? copy("unavailable") },
        { key: "detail", label: copy("detail"), cell: (receipt) => <code className="break-all text-xs">{JSON.stringify(receipt.detail)}</code> },
      ]} />
    </section>
  );
}
