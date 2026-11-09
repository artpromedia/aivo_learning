import * as React from "react";
import Link from "next/link";
import { User, Baby } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/cn";

const seg =
  "flex flex-1 items-center justify-center gap-2 rounded-xl h-11 text-sm font-extrabold transition-colors";

/** Segmented Adult / Learner switch that routes between the two sign-in entries. */
export async function AuthAdultLearnerToggle({ active }: { active: "adult" | "learner" }) {
  const t = await getTranslations("auth.signin");
  return (
    <div className="mb-6 flex gap-1.5 rounded-2xl bg-slate-100 p-1.5">
      <Link
        href="/signin"
        aria-current={active === "adult" ? "page" : undefined}
        className={cn(seg, active === "adult" ? "bg-primary text-white shadow-sm" : "text-muted-strong")}
      >
        <User className="size-[17px]" aria-hidden />
        {t("adult")}
      </Link>
      <Link
        href="/signin/learner"
        aria-current={active === "learner" ? "page" : undefined}
        className={cn(seg, active === "learner" ? "bg-primary text-white shadow-sm" : "text-muted-strong")}
      >
        <Baby className="size-[17px]" aria-hidden />
        {t("learner")}
      </Link>
    </div>
  );
}
