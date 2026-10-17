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
  return (
    <section className="overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            Outcome receipts
          </h3>
          <p className="text-xs text-slate-500">{total} receipts returned</p>
        </div>
        <label className="text-sm font-semibold text-slate-600">
          Outcome
          <select
            value={outcome}
            onChange={(event) =>
              onOutcomeChange(event.target.value as ReceiptOutcome | "all")
            }
            className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"
          >
            <option value="all">All</option>
            {OUTCOMES.map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {receipts.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">
          No receipts match this outcome.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-plane-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Record</th>
                <th className="px-4 py-2">Learner</th>
                <th className="px-4 py-2">Outcome</th>
                <th className="px-4 py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-plane-100">
              {receipts.map((receipt) => (
                <tr key={`${receipt.recordKind}:${receipt.recordId}`}>
                  <td className="px-4 py-3">
                    <span>{receipt.recordKind}</span>
                    <code className="block text-xs text-slate-500">
                      {receipt.recordId}
                    </code>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {receipt.learnerId ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    {receipt.outcome.replaceAll("_", " ")}
                  </td>
                  <td className="px-4 py-3">
                    <code className="text-xs">
                      {JSON.stringify(receipt.detail)}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
