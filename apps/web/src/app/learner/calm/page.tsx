"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import { useToast } from "@/components/primitives/Toast";

export default function CalmPage() {
  const t = useTranslations("learner.calm");
  const { toast } = useToast();
  return (
    <div className="mx-auto max-w-[680px] px-6 pb-16 pt-2 text-center sm:px-8">
      <div className="text-left">
        <Link href="/learner" className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
      </div>
      <h1 className="mt-10 font-heading text-[34px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1.5 text-base text-muted">{t("subtitle")}</p>
      <img src="/assets/mascot-coach.png" alt="" className="mx-auto mt-4 h-[170px] w-auto animate-floaty motion-reduce:animate-none" aria-hidden />
      <p className="my-5 text-lg font-semibold text-muted">
        {t("breathePrefix")} <span className="text-primary">{t("in")}</span> <span className="text-teal-500">{t("hold")}</span> {t("breatheMid")} <span className="text-primary">{t("out")}</span>
      </p>
      <button
        type="button"
        onClick={() => toast("🫧 …")}
        className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-primary px-9 py-4 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("startBreathing")}
      </button>
    </div>
  );
}
