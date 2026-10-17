import type {
  ImpactClassification,
  ImpactRecord,
} from "@/lib/platform-api/corrections";

const CLASSIFICATIONS: ImpactClassification[] = [
  "known_affected",
  "uncertain_lineage",
  "already_corrected",
  "unaffected",
];

export function ImpactRecordsTable({
  records,
  classification,
  onClassificationChange,
}: {
  records: ImpactRecord[];
  classification: ImpactClassification | "all";
  onClassificationChange: (
    classification: ImpactClassification | "all",
  ) => void;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            Impact records
          </h3>
          <p className="text-xs text-slate-500">
            {records.length} records in this view
          </p>
        </div>
        <label className="text-sm font-semibold text-slate-600">
          Classification
          <select
            value={classification}
            onChange={(event) =>
              onClassificationChange(
                event.target.value as ImpactClassification | "all",
              )
            }
            className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"
          >
            <option value="all">All</option>
            {CLASSIFICATIONS.map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {records.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">
          No impact records for this classification.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-plane-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Record</th>
                <th className="px-4 py-2">Learner</th>
                <th className="px-4 py-2">Classification</th>
                <th className="px-4 py-2">Lineage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-plane-100">
              {records.map((record) => (
                <tr key={`${record.recordKind}:${record.recordId}`}>
                  <td className="px-4 py-3">
                    <span className="block">{record.recordKind}</span>
                    <code className="text-xs text-slate-500">
                      {record.recordId}
                    </code>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {record.learnerId ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    {record.classification.replaceAll("_", " ")}
                  </td>
                  <td className="px-4 py-3">
                    <code className="text-xs">
                      {JSON.stringify(record.lineage)}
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
