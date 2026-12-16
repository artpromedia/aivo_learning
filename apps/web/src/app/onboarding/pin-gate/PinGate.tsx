"use client";

import { SetupFrame, useSetupPresentation } from "@/components/onboarding/SetupFrame";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Lock } from "lucide-react";
import { signInLearner } from "@/lib/auth/actions";
import * as api from "@/lib/api";
import { LearnerEntrySupports } from "@/components/auth/LearnerEntrySupports";
import { PinDots, PinKeypad } from "@/components/onboarding/PinPad";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * The three ways signInLearner refuses, kept apart so each shows its own
 * line. A locked gate or an unreachable PIN service must not read as "wrong
 * PIN": the child may have typed the right one.
 */
type GateFailure = "badPin" | "locked" | "unavailable";

export function PinGate({ accessV2 }: { accessV2: boolean }) {
  const switched = useSetupPresentation();
  const t = useTranslations("onboarding.pinGate");
  // The locked and unavailable lines are the learner profile form's
  // (components/auth/LearnerProfileForm.tsx): the same two states of the same
  // sign-in, so they read the same in both places.
  const tProfile = useTranslations("auth.profile");
  const tOnboarding = useTranslations("onboarding");
  const access = useTranslations("auth.access");
  const router = useRouter();
  const params = useSearchParams();
  const urlLearnerId = params.get("learnerId") ?? "";
  const urlName = params.get("name") ?? "";
  // Destination after a correct PIN (e.g. /learner/stage/nova from a homework
  // row). Forwarded verbatim into the signInLearner FormData — the server
  // action validates it (safeLearnerReturnTo) and falls back to /learner.
  const returnTo = params.get("returnTo") ?? "";

  // When ?learnerId is supplied the gate is scoped to EXACTLY that learner —
  // no roster lookup, no substitution. If a stale/foreign learnerId somehow
  // arrives (not in this parent's roster), signInLearner verifies the PIN
  // against THAT learner's stored hash (or finds no learner at all) and fails
  // with the generic bad-PIN error — the fail-closed backstop: the gate can
  // never silently open a DIFFERENT child's session.
  //
  // Only a legacy link with NO ?learnerId (bookmark, back-nav) consults the
  // parent's roster: a single-child roster resolves unambiguously, while a
  // multi-child roster renders a picker below — NEVER auto-picking the first
  // learner (which used to send every sibling to the firstborn's PIN gate).
  const [roster, setRoster] = React.useState<Array<{ id: string; name: string }> | null>(null);
  const [picked, setPicked] = React.useState<{ id: string; name: string } | null>(null);
  React.useEffect(() => {
    if (urlLearnerId) return;
    let active = true;
    (async () => {
      const res = await api.listLearnersForParent("");
      if (!active || res.status !== "success" || !res.data) return;
      const list = res.data.map((l) => ({ id: l.id, name: l.firstName ?? "" }));
      setRoster(list);
      if (list.length === 1) setPicked(list[0]); // sole learner → unambiguous
    })();
    return () => { active = false; };
  }, [urlLearnerId]);

  const learnerId = urlLearnerId || picked?.id || "";
  const name = urlName || picked?.name || tOnboarding("yourChild");
  const needsPicker = !urlLearnerId && !picked && (roster?.length ?? 0) > 1;

  const [pin, setPin] = React.useState("");
  const [err, setErr] = React.useState<GateFailure | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [askingHelp, setAskingHelp] = React.useState(false);

  const askGrownup = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (askingHelp) return;
    setAskingHelp(true);
    // Tell the parent the kid is stuck — preserves the typed-PIN attempts the
    // server tracks for rate-limiting and triggers a parent-side notification.
    if (learnerId) await api.requestPinHelp(learnerId);
    router.push("/parent/home");
  };

  const press = (d: string) => {
    if (pending || pin.length + d.length > (accessV2 ? 6 : 4)) return;
    const value = pin + d;
    setPin(value);
    setErr(null);
    if (!accessV2 && value.length === 4) submitPin(value);
  };

  const submitPin = (v: string) => {
    if (pending || v.length < 4 || v.length > 6) return;
    const fd = new FormData();
    fd.set("learnerId", learnerId);
    fd.set("pin", v);
    if (returnTo) fd.set("returnTo", returnTo);
    startTransition(async () => {
      const res = await signInLearner(fd);
      if (res && res.ok === false) {
        setPin("");
        setErr(res.error === "locked" ? "locked" : res.error === "unavailable" ? "unavailable" : "badPin");
      }
    });
  };
  const del = () => setPin((p) => p.slice(0, -1));

  const exitButton = (
    <button
      type="button"
      onClick={askGrownup}
      disabled={askingHelp}
      className="flex min-h-16 items-center gap-1.5 rounded-full border border-subtle bg-white px-4 py-2.5 text-sm font-bold text-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ChevronLeft className="size-4" aria-hidden /> {t("exitToParent")}
    </button>
  );

  const content = (
    <div className="aivo-access aivo-access-learner theme-cool font-rounded flex min-h-screen flex-col bg-canvas-cool text-ink">
      {!switched && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-8">
          {exitButton}
          <AivoLogo className="h-7 w-auto" />
          <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
            <Lock className="size-4" aria-hidden /> {t("kidSafe")}
          </span>
        </header>
      )}

      <main className="grid flex-1 place-items-center px-3 pb-8 sm:px-6 pt-2">
        <div className="aivo-access-card w-full max-w-[420px] text-center"
          onKeyDown={(event) => {
            if (event.altKey || event.metaKey || event.ctrlKey || needsPicker || pending) return;
            if (event.key === "Backspace") { event.preventDefault(); del(); }
            else if (/^\d$/.test(event.key)) { event.preventDefault(); press(event.key); }
          }}
          onPaste={(event) => {
            const digits = event.clipboardData.getData("text").trim();
            if (!needsPicker && /^\d+$/.test(digits)) press(digits);
          }}
        >
          <img src="/assets/cloud-coach/adult.svg" alt="" className="mx-auto h-[130px] w-auto motion-reduce:animate-none" aria-hidden />
          {needsPicker ? (
            <>
              {/* Legacy link without ?learnerId + several kids on the roster:
                  the child picks who they are before any PIN is typed. */}
              <h1 className="mb-1.5 mt-4 font-heading text-2xl font-bold text-ink">{t("pickLearner")}</h1>
              <div className="mt-5 flex flex-col gap-3">
                {roster!.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setPicked(l)}
                    className="aivo-access-choice min-h-16 w-full rounded-2xl border border-subtle bg-white px-6 py-4 font-heading text-lg font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="mt-1.5 flex items-center justify-center gap-2.5">
                <span className="font-heading text-lg font-semibold text-muted">{t("hi", { name })}</span>
              </div>
              <h1 className="mb-1.5 mt-2 font-heading text-2xl font-bold text-ink">{t("title")}</h1>
              <p className="mx-auto mb-6 max-w-xs text-base leading-snug text-muted">{accessV2 ? access("pinHint") : t("subtitle")}</p>
              <p role="status" className="sr-only">{access("pinProgress", { count: pin.length })}</p>
              <PinDots filled={pin.length} count={accessV2 ? 6 : 4} shake={err === "badPin"} />
              {err && (
                <div data-testid="pin-gate-error" role="alert" className="aivo-access-alert mb-4 font-bold text-ink">
                  {err === "locked" ? tProfile("lockedTryLater") : err === "unavailable" ? tProfile("unavailable") : t("error")}
                </div>
              )}
              <PinKeypad onPress={press} onDelete={del} disabled={pending} />
              {accessV2 && <button type="button" className="aivo-access-primary mt-4 min-h-16 w-full max-w-[300px] rounded-input bg-action px-6 font-bold text-white" disabled={pending || pin.length < 4} onClick={() => submitPin(pin)}>{access("done")}</button>}
              <p className="mt-[22px] text-sm text-muted">
                {t("forgot")}{" "}
                <button
                  type="button"
                  onClick={askGrownup}
                  disabled={askingHelp}
                  className="min-h-16 font-bold text-primary underline-offset-2 hover:underline disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("askGrownup")}
                </button>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );

  return (
    <LearnerEntrySupports enabled={accessV2}>
      <SetupFrame learner secure={t("kidSafe")} exit={exitButton}>{content}</SetupFrame>
    </LearnerEntrySupports>
  );
}
