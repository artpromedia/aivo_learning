import { randomUUID } from "node:crypto";
import { getTranslations } from "next-intl/server";
import { changePrivateView, privateViews, safeChoice, type PrivateEdit } from "@/lib/platform-api/private-workspace";
import { Save } from "./Save";

export async function TenantViews() {
  const [source,t]=await Promise.all([privateViews(),getTranslations()]);
  const copy=(key:string)=>t("platformB.privateWorkspace."+key);
  if(source.state==="permission_limited") return null;
  if(source.state!=="ok") return <p data-read-state={source.state} className="my-3 text-sm">
    {source.state==="not_configured"?copy("unavailable"):t("platformB.common.readUnavailable")}
  </p>;
  const {actor,items,actions}=source;
  const href=(label:string,size:number)=>"/platform/tenants?records=1&order="+label+"&size="+size;
  function button(edit:PrivateEdit,verb:"save"|"edit"|"remove") {
    const key=randomUUID();
    async function commit() {
      "use server";
      const receipt=await changePrivateView(actor,edit,key);
      if(!receipt) return "";
      const text=await getTranslations("platformB.operationReceipt");
      return [text("title"),receipt.operationId,receipt.actionKey,receipt.actor.id,receipt.at,
        text("results.success"),text("audit.confirmed"),receipt.deliveryStatus].join(" · ");
    }
    return <Save submit={commit} label={copy(verb)} failed={copy("failed")} />;
  }
  return <details className="my-4 rounded-lg border p-3 text-sm">
    <summary className="min-h-11 cursor-pointer font-semibold">{copy("title")}</summary>
    {!actions.some(Boolean) && <p>{copy("readonly")}</p>}
    {(["newest","oldest"] as const).map(label=>{
      const row=items.find(item=>item.label===label);
      const active=row && safeChoice(row);
      if(!row && !actions.includes("create")) return null;
      return <section key={label} className="my-2 border-t pt-2">
        <h3 className="font-semibold">{copy(label)}</h3>
        <div className="flex flex-wrap items-center gap-3">
          {active && <a className="inline-flex min-h-11 items-center underline" href={href(label,active.size)}>
            {t("schoolDeployments.open")} · {t("adminDataGrid.rowsPerPage")} {active.size}
          </a>}
          {row && active && actions.includes("delete") && button({choice:active,id:row.id,revision:row.revision,remove:true},"remove")}
        </div>
        {actions.includes(row?"edit":"create") && <div className="flex flex-wrap gap-3">
          {([25,50,100] as const).map(size=>size===active?.size?null:<div key={size}>
            <p>{t("adminDataGrid.rowsPerPage")} {size}</p>
            {button({choice:{label,size},id:row?.id,revision:row?.revision},row?"edit":"save")}
          </div>)}
        </div>}
      </section>;
    })}
    <small><bdi>{source.source.source}</bdi> · {t("crossServiceReads.fields.readAt")} <bdi>{source.source.readAt}</bdi>
      {" · "}<a className="inline-flex min-h-11 items-center underline" href="/platform/tenants?records=1">{t("schoolDeployments.reload")}</a>
    </small>
  </details>;
}
