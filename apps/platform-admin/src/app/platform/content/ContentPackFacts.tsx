import { Badge } from "@/components/primitives";
import Link from "next/link";
import {
  type ContentPackFacts as PackFacts,
} from "@/lib/platform-api/content-lifecycle";
import { useTranslations } from "next-intl";

export function ContentPackFacts({ pack }: { pack: PackFacts }) {
  const copy = useTranslations("paA.content");
  const t = useTranslations("d05Operations");
  return (
    <li className="space-y-2 rounded-xl border border-ws-border bg-ws-surface p-4 text-sm">
      <h3 className="font-bold text-ink">
        <Link
          className="underline"
          href={`/platform/content/${String(encodeURIComponent(pack.id))}`}
        >
          {pack.title}
        </Link>
      </h3>
      <p>
        {" "}{copy("iD2")}{" "}{pack.id} {" "}{copy("version2")}{" "}{pack.version}
      </p>
      <p>
        {" "}{copy("subject2")}{" "}{pack.subject} {" "}{copy("gradeBand2")}{" "}{pack.gradeBand}
      </p>
      <Badge tone="neutral">{copy("lifecycle2")}{" "}{copy(`lifecycles.${pack.lifecycle}`)}</Badge>
      <p>{pack.validationOk == null ? copy("validationMissing") : copy("validationSummary", { ok: String(pack.validationOk), count: pack.validationIssueCount ?? copy("notRecorded"), ranAt: pack.validationRanAt ?? copy("notRecorded") })}</p>
      <p>{copy("review2")}{" "}{pack.reviewDeclared ? copy("packDeclaredReviewNotAnIndependentApproval") : copy("noReviewRecordedInListResponseEmbedded")}</p>
      <p>{copy("originOriginNotExposedSeededVsCMS")}</p>
      <p>{t("contentLoopServing")}</p>
      <p>{copy("qualifiedNoQualificationEvidenceSourceB02B09")}</p>
      <p>{copy("updated2")}{" "}{pack.updatedAt}</p>
    </li>
  );
}
