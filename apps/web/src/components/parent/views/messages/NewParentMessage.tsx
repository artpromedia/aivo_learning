"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { useParentMessageDraft } from "@/lib/messaging/useParentMessageDraft";

export function NewParentMessage({ learnerId, name, onSent }: { learnerId: string; name: string; onSent: () => void }) {
  const t = useTranslations("parent.messages");
  const [state, setState] = React.useState<"closed" | "open" | "sent">("closed");
  return state === "open"
    ? <Draft learnerId={learnerId} name={name} cancel={() => setState("closed")} sent={() => { setState("sent"); onSent(); }} />
    : <div className="mt-3">
        <button type="button" className="rounded-md bg-action px-4 py-2 text-white" onClick={() => setState("open")}>{t("start.open")}</button>
        {state === "sent" && <p role="status">{t("start.sent")}</p>}
      </div>;
}

function Draft({ learnerId, name, sent, cancel }: { learnerId: string; name: string; sent: () => void; cancel: () => void }) {
  const t = useTranslations("parent.messages");
  const common = useTranslations("common.actions");
  const d = useParentMessageDraft(learnerId, sent);
  const locked = d.status === "sending";
  return <form className="my-4 grid max-w-lg gap-3 rounded-lg border border-default bg-card p-4"
    onSubmit={(event) => { event.preventDefault(); void d.send(); }}>
    <h2 className="font-heading font-bold">{t("start.heading", { learner: name })}</h2>
    {d.recipients.status === "loading" ? <p role="status">{t("start.loading")}</p>
      : d.recipients.status === "error" ? <p role="alert">{t("start.loadError")} <button type="button" onClick={d.recipients.reload}>{common("tryAgain")}</button></p>
      : d.recipients.data?.length ? <>
        <label>{t("start.recipient")}<select className="block w-full" value={d.recipient} disabled={locked} required onChange={(e) => d.setRecipient(e.target.value)}>
          <option value="">{t("start.choose")}</option>
          {d.recipients.data.map((r) => <option key={r.userId} value={r.userId}>{t("participants.entry", {
            name: r.name, role: t(`participants.roles.${r.role === "guardian" ? "parent" : r.role}`),
          })}</option>)}
        </select></label>
        <label>{t("start.subject")}<input className="block w-full rounded border p-2" required maxLength={200} disabled={locked} value={d.subject} onChange={(e) => d.setSubject(e.target.value)} /></label>
        <label>{t("start.body")}<textarea className="block w-full rounded border p-2" required maxLength={4000} disabled={locked} value={d.body} onChange={(e) => d.setBody(e.target.value)} /></label>
      </> : <p>{t("start.none")}</p>}
    {d.status === "failed" && <p role="alert">{t("start.failed")}</p>}
    <div className="flex gap-4"><button type="submit" className="rounded-md bg-action px-3 py-2 text-white disabled:opacity-50" disabled={!d.ready}>{locked ? t("start.sending") : common("send")}</button>
      <button type="button" disabled={locked} onClick={cancel}>{common("cancel")}</button></div>
  </form>;
}
