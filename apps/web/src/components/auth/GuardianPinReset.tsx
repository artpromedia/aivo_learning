"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, LockKeyhole } from "lucide-react";
import { listLearnersForParent, setLearnerPin } from "@/lib/api";
import { signOutAction } from "@/lib/auth/actions";
import { PinKeypad } from "@/components/onboarding/PinPad";
import { matchPinSelection, prepareLearnerReturn, takePinSelection } from "./learnerPinHandoff";

async function resolveSelection() {
  const hint = takePinSelection("reset");
  if (!hint) return null;
  // No id fallback. The BFF scopes the roster to the signed-in parent, and a
  // failed lookup must not be replaced by the first child on the device.
  const roster = await listLearnersForParent("");
  if (roster.status !== "success" || !Array.isArray(roster.data)) throw new Error("roster");
  const learner = await matchPinSelection(hint, roster.data);
  return learner ? { learner, hint } : null;
}

type Selection = Awaited<ReturnType<typeof resolveSelection>>;

export function GuardianPinReset() {
  const t = useTranslations("auth.access");
  const onboarding = useTranslations("onboarding");
  const resolution = React.useRef<Promise<Selection> | null>(null);
  const [selection, setSelection] = React.useState<Selection>(null);
  const [phase, setPhase] = React.useState<"checking" | "denied" | "unavailable" | "new" | "confirm" | "saved">("checking");
  const [pin, setPin] = React.useState("");
  const [first, setFirst] = React.useState("");
  const [mismatch, setMismatch] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const busy = React.useRef(false);

  React.useEffect(() => {
    let active = true;
    // The hint is consumed once, including during React's effect replay.
    resolution.current ??= resolveSelection();
    void resolution.current.then((selected) => {
      if (!active) return;
      setSelection(selected);
      setPhase(selected ? "new" : "denied");
    }, () => { if (active) setPhase("unavailable"); });
    return () => { active = false; };
  }, []);
  React.useEffect(() => { heading.current?.focus(); }, [phase]);
  React.useEffect(() => {
    const mask = () => setVisible(false);
    window.addEventListener("blur", mask);
    return () => window.removeEventListener("blur", mask);
  }, []);

  async function submit() {
    if (busy.current || !selection || !/^\d{4,6}$/.test(pin)) return;
    setVisible(false);
    setPin("");
    setMismatch(false);
    if (Date.now() >= selection.hint.expires) {
      setFirst("");
      setPhase("denied");
      return;
    }
    if (phase === "new") {
      setFirst(pin);
      setPhase("confirm");
      return;
    }
    setFirst("");
    if (first !== pin) {
      setPhase("new");
      setMismatch(true);
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      const result = await setLearnerPin(selection.learner.id, pin);
      if (result.status === "success" && result.data?.saved === true) setPhase("saved");
      else if (result.status === "error" && result.error?.code === "NOT_FOUND") setPhase("denied");
      else setPhase("unavailable");
    } catch {
      setPhase("unavailable");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const editing = selection && (phase === "new" || phase === "confirm");
  return (
    <section className="aivo-access aivo-access-learner aivo-access-card mx-auto max-w-lg space-y-4 p-5 text-center">
      {phase === "saved" ? <Check className="mx-auto size-10 text-success" aria-hidden /> :
        <LockKeyhole className="mx-auto size-10 text-primary" aria-hidden />}
      <h1 ref={heading} tabIndex={-1} className="aivo-access-heading text-2xl font-bold">
        {phase === "checking" ? t("pinChecking") : phase === "denied" ? t("pinDenied") :
          phase === "unavailable" ? t("service") : phase === "saved" ? t("pinSaved") :
            phase === "confirm" ? t("pinRepeat") : t("pinReset")}
      </h1>
      {editing && selection && (
        <form className="space-y-4" autoComplete="off" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <label className="block font-bold" htmlFor="guardian-new-pin">
            {phase === "confirm" ? t("pinRepeat") : t("pinSet", { name: selection.learner.firstName || onboarding("yourChild") })}
          </label>
          <p id="guardian-pin-help">{t("pinHint")}</p>
          <div role="alert">{mismatch && <p className="aivo-access-alert">{t("pinNoMatch")}</p>}</div>
          <div className="mx-auto flex max-w-xs gap-2">
            <input id="guardian-new-pin" type={visible ? "text" : "password"} dir="ltr" inputMode="numeric"
              autoComplete="off" maxLength={6} aria-describedby="guardian-pin-help" disabled={saving}
              className="aivo-access-field min-h-16 min-w-0 flex-1 rounded-input border border-default text-center text-2xl tracking-widest"
              value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} />
            <button className="aivo-access-secondary min-h-16 min-w-16" type="button" disabled={saving}
              onClick={() => setVisible(!visible)}>{visible ? t("pinHide") : t("pinShow")}</button>
          </div>
          <PinKeypad disabled={saving} onPress={(digit) => setPin((value) => (value + digit).slice(0, 6))}
            onDelete={() => setPin((value) => value.slice(0, -1))} />
          <button className="aivo-access-primary min-h-16 w-full rounded-input bg-action font-bold text-action-fg"
            type="submit" disabled={saving || pin.length < 4}>{t("done")}</button>
          <p role="status">{saving ? t("pinChecking") : t("pinProgress", { count: pin.length })}</p>
        </form>
      )}
      {phase !== "checking" && (
        <form action={signOutAction} onSubmit={() => {
          if (selection && (editing || phase === "saved")) prepareLearnerReturn(selection.hint);
          setFirst(""); setPin(""); setVisible(false);
        }}>
          <input type="hidden" name="learnerHandoff" value="1" />
          <button type="submit" disabled={saving} className="aivo-access-secondary min-h-16 w-full rounded-input border border-default px-4 font-bold text-primary">
            {editing ? t("pinCancel") : t("signOutDevice")} · {t("pinReturn")}
          </button>
        </form>
      )}
    </section>
  );
}
