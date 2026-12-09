"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useParentLearners } from "./ParentLearnerContext";

export function VoucherLearnerPicker({ code }: { code: string }) {
  const { learners, status, reload } = useParentLearners();
  const t = useTranslations("familyVoucher");
  const states = useTranslations("common.states");

  return (
    <section className="aivo-access aivo-access-card mx-auto mb-6 space-y-4">
      <h2 className="aivo-access-heading text-center">{t("choose")}</h2>
      {status === "loading" && <p role="status" className="aivo-access-status">{states("loading")}</p>}
      {status === "error" && (
        <>
          <p role="alert" className="aivo-access-alert">{states("errorTitle")}</p>
          <button type="button" className="aivo-access-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3" onClick={reload}>{t("reload")}</button>
        </>
      )}
      {status === "success" && !learners.length && (
        <Link className="aivo-access-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3" href={"/onboarding/learner/new?voucher=" + encodeURIComponent(code)}>
          {t("add")}
        </Link>
      )}
      {learners.map(child => (
        <Link
          className="aivo-access-choice flex min-h-[68px] w-full items-center rounded-input border border-default px-4 text-start font-bold [overflow-wrap:anywhere]"
          key={child.id}
          href={`/parent/billing/upgrade?learnerId=${encodeURIComponent(child.id)}&voucher=${encodeURIComponent(code)}`}
        >
          <bdi>{child.firstName}</bdi>
        </Link>
      ))}
    </section>
  );
}
