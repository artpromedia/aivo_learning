"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, Check, ArrowRight } from "lucide-react";
import * as api from "@/lib/api";
import { PinDots, PinKeypad } from "@/components/onboarding/PinPad";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

export default function CreatePinPage() {
  const t = useTranslations("onboarding.createPin");
  const tOnboarding = useTranslations("onboarding");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  // A link without a name gets a translated stand-in on this page. It is
  // copy, not a name, so the link onwards carries only a real one.
  const givenName = params.get("name") || "";
  const name = givenName || tOnboarding("yourChild");
  const qs = `learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`;

  const [stage, setStage] = React.useState<"create" | "confirm" | "done">("create");
  const [pin, setPin] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [err, setErr] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState(false);
  const [exiting, setExiting] = React.useState(false);

  const backToDashboard = async () => {
    if (exiting) return;
    setExiting(true);
    // Re-confirm PIN persisted (we're in done stage so it should be saved)
    // before navigating — branch on Result so we surface upstream hiccups.
    const res = learnerId && pin.length === 4 ? await api.setLearnerPin(learnerId, pin) : { status: "success" as const };
    if (res.status !== "success") { setSaveErr(true); setStage("create"); setPin(""); setConfirm(""); setExiting(false); return; }
    router.push("/parent/home");
  };

  const cur = stage === "confirm" ? confirm : pin;

  const confirmPin = async (v: string) => {
    setConfirm(v);
    setSaveErr(false);
    const res = await api.setLearnerPin(learnerId, v);
    if (res.status === "success") {
      // Register this learner on the device so the PIN sign-in chooser lists them next time (F-07).
      // Best-effort: a failed registration must not block finishing setup — the PIN itself is saved.
      if (learnerId) await api.addDeviceLearnerProfile(learnerId);
      setStage("done");
    } else {
      setConfirm("");
      setPin("");
      setStage("create");
      setSaveErr(true);
    }
  };

  const press = (d: string) => {
    if (stage === "create") {
      if (pin.length >= 4) return;
      const v = pin + d;
      if (v.length === 4) {
        setPin(v);
        setStage("confirm");
        setErr(false);
      } else setPin(v);
    } else if (stage === "confirm") {
      if (confirm.length >= 4) return;
      const v = confirm + d;
      if (v.length === 4) {
        if (v === pin) {
          void confirmPin(v);
        } else {
          setConfirm("");
          setPin("");
          setStage("create");
          setErr(true);
        }
      } else setConfirm(v);
    }
  };
  const del = () => (stage === "confirm" ? setConfirm((c) => c.slice(0, -1)) : setPin((p) => p.slice(0, -1)));

  return (
    <div className="theme-cool font-rounded flex min-h-screen flex-col bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1080px] items-center justify-between px-6 sm:px-9">
          <div className="flex items-center gap-2.5">
            <AivoLogo className="h-7 w-auto" />
            <span className="font-bold text-muted-faint">| {t("setup")}</span>
          </div>
          <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
            <Lock className="size-4" aria-hidden /> {t("securePrivate")}
          </span>
        </div>
      </header>

      <main className="grid flex-1 place-items-center px-6 pb-16 pt-8">
        {stage !== "done" ? (
          <div className="w-[420px] max-w-full text-center">
            <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-1.5 h-[120px] w-auto animate-floaty" aria-hidden />
            <h1 className="font-heading text-2xl font-bold text-ink">
              {stage === "confirm" ? t("confirmTitle") : t("createTitle", { name })}
            </h1>
            <p className="mx-auto mb-[26px] mt-2 max-w-sm text-base leading-relaxed text-muted">
              {stage === "confirm" ? t("confirmSubtitle") : t("createSubtitle", { name })}
            </p>
            <PinDots filled={cur.length} shake={(err || saveErr) && stage === "create"} />
            {err && <div className="mb-4 text-sm font-bold text-red-600">{t("mismatch")}</div>}
            {saveErr && <div className="mb-4 text-sm font-bold text-red-600">{t("saveError")}</div>}
            <PinKeypad onPress={press} onDelete={del} />
          </div>
        ) : (
          <div className="w-[460px] max-w-full animate-pop-in rounded-lg bg-white px-9 py-10 text-center shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
            <div className="mx-auto mb-3.5 grid size-[78px] place-items-center rounded-full bg-emerald-50">
              <Check className="size-10 text-emerald-500" strokeWidth={2.4} aria-hidden />
            </div>
            <h1 className="font-heading text-2xl font-bold text-ink">{t("doneTitle", { name })}</h1>
            <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">{t("doneBody", { name })}</p>
            <div className="my-6 inline-flex items-center gap-2.5 rounded-lg bg-[#F4F1FB] px-5 py-3">
              <span className="text-sm font-bold text-muted-faint">{t("pinLabel", { name })}</span>
              <span className="font-heading text-xl font-bold tracking-[6px] text-primary">{pin}</span>
            </div>
            <div className="flex flex-col gap-2.5">
              <Link
                href={`/onboarding/pin-gate?${qs}`}
                className="flex items-center justify-center gap-2.5 rounded-full bg-gradient-primary px-6 py-4 text-lg font-bold text-white shadow-purple"
              >
                {t("enterStage")} <ArrowRight className="size-5" aria-hidden />
              </Link>
              <button type="button" onClick={backToDashboard} disabled={exiting} className="py-2 text-sm font-bold text-muted-faint disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {t("backToDashboard")}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
