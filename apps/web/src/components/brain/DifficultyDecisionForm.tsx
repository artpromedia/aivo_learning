"use client";
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { DifficultyChoice, ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import { difficultyBands, difficultyChoices, useDifficultyDecision } from "@/lib/api/useDifficultyDecision";

export function DifficultyDecisionForm({ recommendation, reload }: { recommendation: ProfileRecommendation; reload: () => void }) {
  const locale = useLocale();
  const t = useTranslations("difficultyReview");
  const form = useDifficultyDecision(recommendation);
  const bands = difficultyBands(recommendation);
  const terminal = !form.allowed ? "forbidden"
    : form.state === "saved" || form.state === "closed" || form.state === "forbidden" ? form.state : null;
  const busy = form.state === "busy";
  const choices = [...difficultyChoices.filter(choice => choice !== "decline"),
    "narrower_scope", "slower_pace", "extra_scaffolding", "modality_preference", "decline"] as const;
  const scopeRequired = form.choice === "narrower_scope";
  return <div className="mt-3 space-y-3">
    {bands && <p className="text-sm font-semibold">{t("level", bands)}</p>}
    {(form.postApproval || form.followUps.length > 0) && <p>{t("approvalStands")}</p>}
    {form.followUps.length > 0 && <div>
      <p className="font-semibold">{t("followUpResponses")}</p>
      <ul>{form.followUps.map((response, index) => <li key={`${response.actorId}-${response.recordedAt}-${index}`}>
        <time dateTime={response.recordedAt}>{new Date(response.recordedAt).toLocaleDateString(locale)}</time>
        {response.context.freeText && <span> · {response.context.freeText}</span>}
      </li>)}</ul>
    </div>}
    {terminal ? <div role="status">
      {t(terminal)}
      {terminal === "closed" && <button type="button" className="ml-2 underline" onClick={reload}>{t("retry")}</button>}
    </div> : <form onSubmit={event => { event.preventDefault(); void form.submit(); }} className="space-y-3">
      {!form.postApproval && <label className="block text-sm font-semibold">{t("choice")}
        <select disabled={busy} required className="mt-1 block w-full rounded border border-default bg-card p-2"
          value={form.choice} onChange={e => form.setChoice(e.target.value as DifficultyChoice | "")}>
          <option value="">{t("select")}</option>
          {choices.map(option => <option key={option} value={option}>{t(option)}</option>)}
        </select>
      </label>}
      {!form.postApproval && scopeRequired && <label className="block text-sm">{t("skillStrand")}
        <input required maxLength={120} disabled={busy} className="mt-1 block w-full rounded border border-default bg-card p-2"
          value={form.skillStrand} onChange={event => form.setSkillStrand(event.target.value)} />
      </label>}
      <label className="block text-sm">{t("note")}
        <textarea maxLength={500} disabled={busy} className="mt-1 block w-full rounded border border-default bg-card p-2"
          value={form.note} onChange={e => form.setNote(e.target.value)} />
      </label>
      {form.state === "failed" && <p role="alert">{t("failed")}</p>}
      <button type="submit" disabled={busy || (!form.postApproval && (!form.choice || (scopeRequired && !form.skillStrand.trim())))} className="min-h-11 rounded-pill bg-primary px-4 py-2 font-bold text-white disabled:opacity-60">
        {t(busy ? "busy" : form.postApproval ? "recordFollowUp" : "submit")}
      </button>
    </form>}
  </div>;
}
