"use client";
import * as React from "react";
import { useTranslations, useLocale } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { canWithdrawLearnerRequest } from "@/lib/api/learner-deletion";
import { useLearnerDeletion } from "@/lib/api/useLearnerDeletion";

export function LearnerDeletionSection() {
  const t = useTranslations("parent.privacy.childDeletion");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { learners, status, reload } = useParentLearners();
  const { history, busy, failed, submit, reasonFor } = useLearnerDeletion();
  const [formError, setFormError] = React.useState(false);
  const [selected, setSelected] = React.useState("");
  const [confirmation, setConfirmation] = React.useState("");
  const records = history.data ?? [];
  const candidates = learners.filter((learner) => !records.some((row) =>
    row.learnerId === learner.id && row.status !== "cancelled"));
  const child = candidates.find((learner) => learner.id === selected);
  return <section aria-labelledby="delete-child-title" className="mt-6 space-y-3 rounded-lg border border-default bg-card p-5">
    <h2 className="font-heading text-lg font-bold" id="delete-child-title">{t("title")}</h2>
    <p>{t("impact")}</p>
    <p>{t("billing")}</p>
    <div className="flex flex-wrap gap-3">
      <a className="underline" href="https://apps.apple.com/account/subscriptions">App Store</a>
      <a className="underline" href="https://play.google.com/store/account/subscriptions">Google Play</a>
    </div>
    {status === "error" && <Button variant="secondary" onClick={reload}>{tc("actions.tryAgain")}</Button>}
    {history.status === "error" && <p role="alert">{t("error")}</p>}
    <Button variant="secondary" onClick={history.reload} disabled={busy || history.status === "loading"}>{t("refresh")}</Button>
    {history.status === "success" && <>
      {records.length > 0 && <ul className="space-y-2" aria-live="polite">
        {records.map((row) => {
          const reason = reasonFor(row.progressCode);
          return <li key={row.id} data-testid={`learner-deletion-${row.id}`} className="rounded-md border border-default p-3">
          <strong>{learners.find((l) => l.id === row.learnerId)?.firstName ?? t("record", { id: row.id })}</strong>
          <p>{t(row.status)}</p>
          {reason && <p>{t(reason)}</p>}
          {row.status === "pending" && <>
            <p>{t("eligible", { date: new Date(row.eligibleAt).toLocaleDateString(locale) })}</p>
            <Button variant="secondary" disabled={busy || !canWithdrawLearnerRequest(row)} onClick={() => void submit(row.learnerId)}>{t("withdraw")}</Button>
          </>}
          {row.receipt && <p>{t("receipt", { id: row.receipt })}</p>}
        </li>; })}
      </ul>}
      {candidates.length > 0 && <form className="space-y-2" onSubmit={async (event) => {
        event.preventDefault();
        if (!child || confirmation !== "DELETE") return;
        setFormError(false);
        try {
          if (await submit(child.id, confirmation)) {
            setSelected("");
            setConfirmation("");
          }
        } catch {
          setFormError(true);
        }
      }}>
        <Label htmlFor="deletion-learner">{t("choose")}</Label>
        <select className="block rounded-md border border-default p-2" id="deletion-learner" disabled={busy} value={child?.id ?? ""}
          onChange={(event) => { setSelected(event.target.value); setConfirmation(""); }}>
          <option value="">{t("choose")}</option>
          {candidates.map((l) => <option key={l.id} value={l.id}>{l.firstName} {l.lastName}</option>)}
        </select>
        {child && <>
          <Label htmlFor="deletion-intent">{t("confirm", { name: child.firstName })}</Label>
          <Input id="deletion-intent" value={confirmation} disabled={busy} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" />
          <Button type="submit" disabled={busy || confirmation !== "DELETE"}>{t("request")}</Button>
        </>}
      </form>}
    </>}
    {(failed || formError) && <p role="alert">{t("error")}</p>}
  </section>;
}
