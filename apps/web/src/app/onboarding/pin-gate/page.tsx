"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Lock } from "lucide-react";
import { signInLearner } from "@/lib/auth/actions";
import { PinDots, PinKeypad } from "@/components/onboarding/PinPad";

export default function PinGatePage() {
  const t = useTranslations("onboarding.pinGate");
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";

  const [pin, setPin] = React.useState("");
  const [err, setErr] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const press = (d: string) => {
    if (pin.length >= 4 || pending) return;
    const v = pin + d;
    if (v.length < 4) {
      setPin(v);
      setErr(false);
      return;
    }
    // Full PIN entered → verify against the learner's stored hash. signInLearner
    // redirects to the stage on success, or returns { ok:false } on a wrong PIN.
    setPin(v);
    setErr(false);
    const fd = new FormData();
    fd.set("learnerId", learnerId);
    fd.set("pin", v);
    startTransition(async () => {
      const res = await signInLearner(fd);
      if (res && res.ok === false) {
        setPin("");
        setErr(true);
      }
    });
  };
  const del = () => setPin((p) => p.slice(0, -1));

  return (
    <div className="theme-cool font-rounded flex min-h-screen flex-col bg-[radial-gradient(ellipse_80%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      <header className="flex items-center justify-between px-6 py-4 sm:px-8">
        <Link
          href="/parent/home"
          className="flex items-center gap-1.5 rounded-full border border-subtle bg-white px-4 py-2.5 text-sm font-bold text-primary"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("exitToParent")}
        </Link>
        <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-7 w-auto" />
        <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
          <Lock className="size-4" aria-hidden /> {t("kidSafe")}
        </span>
      </header>

      <main className="grid flex-1 place-items-center px-6 pb-16 pt-2">
        <div className="w-[420px] max-w-full text-center">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto h-[130px] w-auto animate-floaty" aria-hidden />
          <div className="mt-1.5 flex items-center justify-center gap-2.5">
            <span className="font-heading text-lg font-semibold text-muted">{t("hi", { name })}</span>
          </div>
          <h1 className="mb-1.5 mt-2 font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
          <p className="mx-auto mb-6 max-w-xs text-[15px] leading-snug text-muted">{t("subtitle")}</p>
          <PinDots filled={pin.length} shake={err} />
          {err && <div className="mb-4 text-[13.5px] font-bold text-red-600">{t("error")}</div>}
          <PinKeypad onPress={press} onDelete={del} disabled={pending} />
          <p className="mt-[22px] text-[13px] text-muted-faint">
            {t("forgot")}{" "}
            <Link href="/parent/home" className="font-bold text-primary">
              {t("askGrownup")}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
