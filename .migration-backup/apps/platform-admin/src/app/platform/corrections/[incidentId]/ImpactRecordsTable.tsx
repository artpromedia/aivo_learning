import { useTranslations } from "next-intl";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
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
  const copy = useTranslations("paA.corrections");
  return (
    <section className="overflow-hidden rounded-xl border border-plane-200 bg-white ">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            {" "}{copy("impactRecords")}{" "}</h3>
          <p className="text-xs text-slate-500">
            {records.length} {" "}{copy("recordsInThisView")}{" "}</p>
        </div>
        <label className="text-sm font-semibold text-slate-600">
          {" "}{copy("classification")}{" "}<select
            value={classification}
            onChange={(event) =>
              onClassificationChange(
                event.target.value as ImpactClassification | "all",
              )
            }
            className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"
          >
            <option value="all">{copy("all")}</option>
            {CLASSIFICATIONS.map((item) => (
              <option key={item} value={item}>
                {copy(`enums.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <SnapshotGrid sourceId={SOURCE_IDS.correctionImpact} heading={copy("impactRecordsFirst100")} rows={records} asOf={null} emptyTitle={copy("noImpactRecordsForThisClassification")} emptyBody={copy("theServerReturnedNoRecordsForThis")} columns={[
        { key: "recordId", label: copy("record"), cardRole: "title", cell: (record) => <span><span className="block">{record.recordKind}</span><code className="break-all text-xs">{record.recordId}</code></span> },
        { key: "learnerId", label: copy("learner"), cell: (record) => record.learnerId ?? copy("unavailable") },
        { key: "classification", label: copy("classification"), cardRole: "badge", cell: (record) => copy(`enums.${record.classification}`) },
        { key: "lineage", label: copy("lineage"), cell: (record) => <code className="break-all text-xs">{JSON.stringify(record.lineage)}</code> },
      ]} />
    </section>
  );
}
