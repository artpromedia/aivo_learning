"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import type { PlatformCaseContext, PlatformViewProjection } from "@aivo/admin-contracts";
import { api, StaffError } from "./api";

const reference = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";

export function CaseLookup({ learner }: { learner:boolean }) {
  const t = useTranslations(learner ? "platformB.assignedLearner" : "platformB.ownView");
  const fmt = useFormatter();
  const [result,setResult] = useState<PlatformCaseContext | PlatformViewProjection>();
  const [state,setState] = useState<"loading"|"permission_limited"|"unavailable">();
  const request = useRef<AbortController | null>(null);
  const reset = () => {request.current?.abort(); setResult(undefined); setState(undefined);};
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!result?.data) return;
    const end = "expiresAt" in result.data ? Date.parse(result.data.expiresAt) : Infinity;
    const timer = setTimeout(reset, Math.min(30000, end - Date.now()));
    return () => clearTimeout(timer);
  },[result]);
  const item = result?.data;
  return <section>
    <h2>{t("title")}</h2>
    <form onChange={reset} onSubmit={async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const id = String(data.get("reference")), target = String(data.get("learner"));
      reset();
      const controller = new AbortController();
      request.current = controller;
      setState("loading");
      try {
        const path = learner ? "support/cases/"+encodeURIComponent(id)+"/learners/"+encodeURIComponent(target)+"/context?state="+data.get("state")
          : "support/view-sessions/"+encodeURIComponent(id)+"/projection";
        const read = await api<PlatformCaseContext | PlatformViewProjection>(path,"GET",undefined,undefined,controller.signal);
        if (!controller.signal.aborted) { setResult(read); setState(undefined); }
      } catch (error) {
        if (!controller.signal.aborted) setState(error instanceof StaffError && [403,404].includes(error.status) ? "permission_limited" : "unavailable");
      }
    }}>
      <label>{t("reference")}<input required pattern={reference} autoComplete="off" name="reference" /></label>
      {learner && <>
        <label>{t("learner")}<input required pattern={reference} autoComplete="off" name="learner" /></label>
        <label>{t("window")}<select name="state"><option value="open">{t("open")}</option><option value="recent">{t("recent")}</option></select></label>
      </>}
      <button type="submit" disabled={state==="loading"}>{t("read")}</button>
    </form>
    <div role="status" data-state={state ?? result?.state}>
      {state && t(state)}
      {item && result && <>
        {"items" in item ? item.items.map(row => <p key={row.caseRef}><bdi>{row.caseRef}</bdi> · {t(row.status)} · {t(row.priority)} · {fmt.dateTime(new Date(row.updatedAt),{dateStyle:"medium",timeStyle:"short"})}</p>) :
          <p><bdi>{item.caseRef}</bdi> · {t("active")} <bdi>{item.expiresAt}</bdi></p>}
        <small><bdi>{result.source}</bdi> · <bdi>{result.readAt}</bdi> · {fmt.relativeTime(new Date(result.readAt))}</small>
      </>}
    </div>
    {!learner && <p data-state="not_configured">{t("blocked")}</p>}
  </section>;
}
