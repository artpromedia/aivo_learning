import {
  platformEvaluationResponseFor,platformEvaluationSectionSchema,platformEvaluationQuerySchema,
  type PlatformEvaluationResponse,
} from "@aivo/admin-contracts";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { readIntelSummary } from "@/lib/platform-api/intel-summary";
import { IntelOrigin } from "./IntelOrigin";
import css from "./Pipeline.module.css";

export async function EvaluationEvidence({ search }: {search:{section?:string|string[];cursor?:string|string[]}}) {
  const t = await getTranslations("platformB.intelPages.evals");
  const copy = await getTranslations("platformB.registryProof");
  const labels = {suites:t("registry.suiteVersions"),holdouts:t("registry.holdoutSets"),checks:t("registry.contamination")};
  const parsed = platformEvaluationQuerySchema.safeParse({section:search.section ?? "suites",cursor:search.cursor});
  if (!parsed.success) return <Link href="/platform/intel/evals">{copy("reset")}</Link>;
  const query = parsed.data;
  const params = new URLSearchParams({section:query.section,limit:String(query.limit)});
  if (query.cursor) params.set("cursor",query.cursor);
  const { result } = await readIntelSummary<PlatformEvaluationResponse>(
    "evaluation-registry?"+params,"admin-svc.evaluation-registry",
    raw => platformEvaluationResponseFor(query).parse(raw), result => ({section:query.section,result}),
  );
  const headings = [copy("ref"),t("cols.version"),t("cols.status"),t("cols.signed"),t("cols.checked")];
  return <section className={css.evidence} id="registry">
    <h2>{t("registry.heading")}</h2>
    <nav className={css.tabs} aria-label={t("registry.heading")}>{platformEvaluationSectionSchema.options.map(section =>
      <Link key={section} prefetch={false} href={"/platform/intel/evals?section="+section+"#registry"}
        aria-current={query.section===section ? "page" : undefined}>{labels[section]}</Link>)}</nav>
    <IntelOrigin result={result}/>
    {result.data?.items.length ? <table className={css.grid} aria-label={labels[query.section]}>
      <thead><tr>{headings.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{result.data.items.map(row=><tr key={row.ref}>
        <th scope="row"><bdi>{row.ref}</bdi></th>
        {[row.version,row.state,row.signed === null ? null : t(row.signed?"registry.signed":"registry.unsigned"),row.checkedAt]
          .map((v,i)=><td data-label={headings[i+1]} key={i}><bdi>{v ?? "—"}</bdi></td>)}
      </tr>)}</tbody>
    </table> : null}
    {query.cursor && <Link href={"/platform/intel/evals?section="+query.section+"#registry"}>{copy("reset")}</Link>}
    {result.data?.nextCursor && <Link prefetch={false}
      href={"/platform/intel/evals?section="+query.section+"&cursor="+encodeURIComponent(result.data.nextCursor)+"#registry"}>
      {copy("more")}</Link>}
  </section>;
}
