"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useParentLearners } from "./ParentLearnerContext";

export function VoucherLearnerPicker({ code }: { code: string }) {
  const { learners, status, reload } = useParentLearners();
  const t = useTranslations("familyVoucher");
  return <section className="space-y-2 rounded-lg border border-default bg-card p-4">
    <h2>{t("choose")}</h2>
    {status === "error" && <button onClick={reload}>{t("reload")}</button>}
    {status === "success" && !learners.length && <Link href={"/onboarding/learner/new?voucher=" + encodeURIComponent(code)}>{t("add")}</Link>}
    {learners.map(child => <Link className="block underline" key={child.id}
      href={`/parent/billing/upgrade?learnerId=${encodeURIComponent(child.id)}&voucher=${encodeURIComponent(code)}`}>{child.firstName}</Link>)}
  </section>;
}
