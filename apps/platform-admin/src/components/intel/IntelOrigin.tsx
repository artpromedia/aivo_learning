import { getTranslations } from "next-intl/server";
import type { PlatformSource } from "@aivo/admin-contracts";
import { ageBetween } from "@/lib/dashboard/provenance";
import css from "./Pipeline.module.css";

export async function IntelOrigin({ result }: { result: PlatformSource<unknown> }) {
  const t = await getTranslations("platformB.pipeline");
  const overview = await getTranslations("platformOverview");
  return <p className={css.meta} data-state={result.state}>
    <strong>{t(result.state)}</strong> · <bdi>{result.source}</bdi>
    {" · "}<bdi>{overview("readFromSource",{time:result.readAt})}</bdi>
    {" · "}{t("age")} <bdi>{ageBetween(result.sourceAsOf ?? undefined,result.readAt) ?? "—"}</bdi>
    {result.reasonCode && <> · <bdi>{result.reasonCode}</bdi></>}
    {result.missingSources.map(source => <bdi key={source}> · {source}</bdi>)}
  </p>;
}
