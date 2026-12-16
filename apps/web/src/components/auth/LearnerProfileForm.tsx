"use client";

/**
 * Learner PIN gate (design handoff D11, board 4f). Rendered by /learner/pin
 * and by /signin/learner, both of which are anonymous routes.
 *
 * WHAT THIS SCREEN HAS TO GET RIGHT.
 *
 *  1. THE PICKER IS A REAL RADIOGROUP. It used to be a row of buttons wearing
 *     aria-pressed, which tells a screen reader "toggle", not "one of these".
 *     Now it is role=radiogroup with roving tabindex, arrow keys and Home/End,
 *     so the choice is announced as the single choice it is.
 *  2. IT WORKS WITH NOTHING BUT NATIVE SEMANTICS. There is no AAC provider and
 *     no support tray outside a session, so every control here is a plain
 *     button a switch scanner can reach and fire with Enter or Space, in a
 *     sensible order, with a visible focus ring. Nothing is a div listening
 *     for clicks, and no control the learner still needs is ever disabled.
 *  3. WRONG ENTRIES STAY CALM. A wrong PIN gets a plain retry. There is no
 *     attempt counter on screen, no countdown and no shaming: after
 *     HELP_AFTER_ATTEMPTS tries the screen quietly offers a grown-up instead.
 *  4. THE THREE FAILURE STATES STAY DISTINCT AND HONEST. A locked gate and a
 *     service outage must never read as "your PIN is wrong": a child should
 *     not be told they got it wrong when the auth service is down.
 *
 * ON ASKING FOR AN ADULT: family-svc POST /api/family/notify (reason
 * "pin_help") runs on a LEARNER token, and at this gate nobody has signed in
 * yet, so there is no session to call it with. A button that could only ever
 * fail would be a promise this screen cannot keep, so the offer is the real
 * thing a grown-up needs instead: the adult sign-in. The parent-session
 * variant of that notification still exists for the in-app gate
 * (/onboarding/pin-gate), which does run inside a parent session.
 */

import * as React from "react";
import Link from "next/link";
import { LearnerEntrySupports } from "./LearnerEntrySupports";
import { matchPinSelection, rememberPinSelection, takePinSelection } from "./learnerPinHandoff";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bird, Cat, Check, Cloud, Delete, Dog, Fish, Flower2, Moon, Plus, Rabbit, Snail, Star, Sun, Turtle, Volume2 } from "lucide-react";
import { signInLearner, signInLearnerWithBadge } from "@/lib/auth/actions";
import { resolveLearnerPictureKey, type LearnerPictureKey } from "@/lib/auth/learner-picture";
import { Button } from "@/components/primitives/Button";
import { cn } from "@/lib/cn";
import { configureLearnerAnalytics, trackLearnerEvent } from "@/lib/learner-analytics";

/** Digits 1 to 9. Zero sits in the last row, between clear and delete. */
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const PIN_LENGTH = 4;
const PICTURE_ICON_BY_KEY: Record<LearnerPictureKey, typeof Cat> = {
  cat: Cat,
  dog: Dog,
  bird: Bird,
  fish: Fish,
  turtle: Turtle,
  rabbit: Rabbit,
  snail: Snail,
  flower: Flower2,
  star: Star,
  sun: Sun,
  moon: Moon,
  cloud: Cloud,
};
/**
 * Wrong tries before the screen offers a grown-up. Five is late enough that an
 * ordinary slip does not trigger it, and early enough that a learner who
 * genuinely cannot get in is not left tapping on their own.
 */
const HELP_AFTER_ATTEMPTS = 5;

/** One ring definition, so every control in here shows focus the same way. */
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
/** Board 4f: 56px minimum on every pad key. */
const KEY_BASE = cn(
  "min-h-[56px] rounded-lg transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none",
  FOCUS_RING,
);
/** Same 64px minimum as a profile target, so the row reads as one row. */
const ADD_PROFILE = cn(
  "flex min-h-[64px] w-[92px] flex-col items-center justify-center gap-2 self-center",
  "rounded-lg border-[1.5px] border-dashed border-slate-300 p-2.5 text-muted",
  FOCUS_RING,
);

/**
 * The three outcomes the sign-in action distinguishes, kept as a state of
 * their own rather than as a rendered sentence: the offer of a grown-up keys
 * off the LOCKED case, and comparing translated prose to decide that would
 * break in every locale but this one.
 */
type SignInFailure = "badPin" | "locked" | "unavailable";

const FAILURE_KEY: Record<SignInFailure, string> = {
  badPin: "badPin",
  locked: "lockedTryLater",
  unavailable: "unavailable",
};

export interface LearnerProfileSummary {
  id: string;
  name: string;
  avatarUrl?: string;
  initials?: string;
  pictureKey?: LearnerPictureKey;
}

export function LearnerProfileForm({
  profiles = [],
  accessV2 = false,
  continueLabel,
}: {
  profiles?: readonly LearnerProfileSummary[];
  accessV2?: boolean;
  /** The one-product picker also lets a keyboard user continue from a roving selection. */
  continueLabel?: string;
}) {
  const access = useTranslations("auth.access");
  const [findExisting, setFindExisting] = React.useState(false);
  const [learnerId, setLearnerId] = React.useState("");
  const maxDigits = accessV2 || findExisting ? 6 : PIN_LENGTH;
  const t = useTranslations("auth.profile");
  const [profile, setProfile] = React.useState<string>(profiles[0]?.id ?? "");
  const [showPin, setShowPin] = React.useState(!accessV2);
  const [canSpeak, setCanSpeak] = React.useState(false);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const learnerIdRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (!accessV2 || !window.speechSynthesis) return;
    const update = () => setCanSpeak(window.speechSynthesis.getVoices().some(voice => voice.localService && voice.lang.toLowerCase().split("-")[0] === document.documentElement.lang.toLowerCase().split("-")[0]));
    update();
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => { window.speechSynthesis.removeEventListener("voiceschanged", update); window.speechSynthesis.cancel(); };
  }, [accessV2]);
  React.useEffect(() => { if (accessV2) titleRef.current?.focus(); }, [accessV2,showPin]);
  React.useEffect(() => { if (findExisting) learnerIdRef.current?.focus(); }, [findExisting]);
  const [pin, setPin] = React.useState("");
  const [revealed, setRevealed] = React.useState(false);
  const [handoff, setHandoff] = React.useState(false);
  const [handoffError, setHandoffError] = React.useState(false);
  const [preparing, setPreparing] = React.useState(false);
  const returning = React.useRef<Promise<LearnerProfileSummary | null> | null>(null);
  React.useEffect(() => {
    if (!accessV2 || showPin || !profiles.length) return;
    if (!returning.current) {
      const hint = takePinSelection("return");
      if (!hint) return;
      returning.current = matchPinSelection(hint, profiles).catch(() => null);
    }
    let active = true;
    void returning.current.then((match) => {
      if (!active) return;
      returning.current = null;
      if (match && profiles.some((row) => row.id === match.id)) {
        setProfile(match.id);
        setShowPin(true);
      }
    });
    return () => { active = false; };
  }, [accessV2, profiles, showPin]);
  React.useEffect(() => {
    if (!accessV2) return;
    const mask = () => setRevealed(false);
    window.addEventListener("blur", mask);
    return () => window.removeEventListener("blur", mask);
  }, [accessV2]);
  React.useEffect(() => { setRevealed(false); }, [profile, showPin, findExisting]);
  const [err, setErr] = React.useState<SignInFailure | null>(null);
  const [hint, setHint] = React.useState<string | null>(null);
  const [attempts, setAttempts] = React.useState(0);
  /** Latched: once the gate has paused, the offer of a grown-up stays put. */
  const [pausedSeen, setPausedSeen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const radioRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const headingId = React.useId();

  /**
   * The learner analytics transport, without a flush timer.
   *
   * This surface is anonymous, and /api/learner-analytics resolves the subject
   * from a learner session, so a POST from here would be refused and the batch
   * dropped. Configuring without a cadence enqueues into the durable device
   * queue instead: the event ships on the next authenticated learner flush,
   * carrying no identity of its own (the server attaches the subject). On a
   * shared device that makes it a device-level fact rather than a per-learner
   * one, which is the honest reading of "someone at this gate asked for help".
   */
  React.useEffect(() => {
    configureLearnerAnalytics({ surface: "web", autoFlushMs: null });
  }, []);

  const press = (d: string) => {
    setHint(null);
    setPin((p) => (p + d).slice(0, maxDigits));
  };
  const back = () => {
    setHint(null);
    setPin((p) => p.slice(0, -1));
  };

  const ids = profiles.map((p) => p.id);
  const checkedIndex = Math.max(0, ids.indexOf(profile));

  /** APG radio-group keys: arrows move and select, Home/End jump to the ends. */
  const onPickerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (ids.length === 0) return;
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (checkedIndex + 1) % ids.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (checkedIndex - 1 + ids.length) % ids.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = ids.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setPin("");
    setErr(null);
    setHint(null);
    setProfile(ids[next]);
    radioRefs.current[next]?.focus();
  };

  const toggleExisting = (open: boolean) => {
    setFindExisting(open);
    setLearnerId("");
    setPin("");
    setErr(null);
    setHint(null);
    setShowPin(open || !accessV2);
  };

  const pickProfile = (id: string) => {
    setPin(""); setErr(null); setHint(null);
    if (accessV2) setShowPin(true);
    setProfile(id);
  };

  const speakInstructions = () => {
    const lang = document.documentElement.lang;
    const voice = window.speechSynthesis.getVoices().find(item => item.localService && item.lang.split("-")[0].toLowerCase() === lang.split("-")[0].toLowerCase());
    if (!voice) return;
    const message = new SpeechSynthesisUtterance(showPin ? access("pinHint") : profiles.length ? t("subtitle") : t("sharedDeviceHint"));
    message.voice = voice; message.lang = lang;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(message);
  };

  const askForHelp = () => {
    // Fires on the ask itself, never on merely showing the offer, and carries
    // nothing but how many tries it took. Bounded integer, no free text.
    trackLearnerEvent("pin_help_requested", { attempt: Math.min(attempts, 100) });
  };

  const startReset = () => {
    if (!showPin || !profile || findExisting || pending) return;
    askForHelp();
    setRevealed(false);
    setPin("");
    setHandoffError(false);
    setHandoff(true);
  };

  const verifyAdult = async () => {
    if (preparing) return;
    setPreparing(true);
    if (await rememberPinSelection(profile)) {
      // Only a fixed return destination is passed through the existing auth
      // flow. Its normal context chooser, step-up and redirects stay in force.
      window.location.assign("/signin?adult=1&returnTo=%2Fparent%2Fhome%3FpinReset%3D1");
      return;
    }
    setPreparing(false);
    setHandoffError(true);
  };

  const submit = (fd: FormData) => {
    setRevealed(false);
    setErr(null);
    // Nothing here is disabled into a dead end for a switch user, so an
    // incomplete entry is answered on the client with a plain instruction
    // rather than sent to the server and returned as "that PIN did not work".
    if (!(findExisting ? learnerId.trim() : profile)) {
      setHint(t(findExisting ? "learnerIdHint" : "pickFirst"));
      return;
    }
    if (pin.length < PIN_LENGTH || pin.length > maxDigits) {
      setHint(accessV2 || findExisting ? access("pinHint") : t("pinIncomplete", { total: PIN_LENGTH }));
      return;
    }
    setHint(null);
    startTransition(async () => {
      const res = await signInLearner(fd);
      if (res && res.ok === false) {
        setPin("");
        // Honest, distinct copy per outcome: a locked gate and a service
        // outage must NOT read as "wrong PIN". Only a genuinely wrong PIN
        // counts toward the offer of a grown-up; an outage is not the
        // learner's doing and must not accumulate against them.
        if (res.error === "locked") {
          setErr("locked");
          setPausedSeen(true);
        } else if (res.error === "unavailable") setErr("unavailable");
        else {
          setErr("badPin");
          setAttempts((n) => n + 1);
        }
      }
    });
  };

  // A paused gate is exactly the moment a grown-up is useful, so the offer
  // appears there too rather than only on a client-side count. Neither input
  // ever counts back down: help that appears and then vanishes is worse than
  // help that was never offered.
  const showHelp = attempts >= HELP_AFTER_ATTEMPTS || pausedSeen;
  const chosen = profiles.find((item) => item.id === profile);
  const SelectedPicture = continueLabel && chosen
    ? PICTURE_ICON_BY_KEY[resolveLearnerPictureKey(chosen)]
    : null;
  React.useEffect(() => {
    if (accessV2) titleRef.current?.focus();
  }, [accessV2, handoff]);

  if (handoff) return (
    <LearnerEntrySupports>
      <section className="space-y-4 text-center">
        <h1 tabIndex={-1} ref={titleRef} className="aivo-access-heading text-2xl font-bold">{access("pinGive")}</h1>
        <p>{access("pinAdultCheck")}</p>
        {handoffError && <p className="aivo-access-alert" role="alert">{access("service")}</p>}
        <button type="button" disabled={preparing} onClick={() => void verifyAdult()} className="aivo-access-primary min-h-16 w-full rounded-input bg-action font-bold text-action-fg">
          {preparing ? access("pinChecking") : access("pinAdult")}
        </button>
        <button type="button" disabled={preparing} onClick={() => setHandoff(false)} className="aivo-access-secondary min-h-16 w-full font-bold text-primary">{access("pinCancel")}</button>
      </section>
    </LearnerEntrySupports>
  );

  return (
    <LearnerEntrySupports enabled={accessV2}>
      {accessV2 && showPin && !findExisting && chosen && (
        <p className="mb-2 text-center text-lg font-bold text-primary" data-selected-picture={SelectedPicture ? true : undefined}>
          {SelectedPicture && <SelectedPicture aria-hidden />}
          <bdi>{chosen.name}</bdi>
        </p>
      )}
      <h1 ref={titleRef} tabIndex={accessV2 ? -1 : undefined} id={headingId} className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {accessV2 ? (showPin ? t("enterPin") : access("who")) : t("title")}
      </h1>
      <p className="aivo-access-lede mt-1.5 text-center text-base text-muted">{findExisting ? access("pinHint") : !profiles.length ? t("sharedDeviceHint") : accessV2 && showPin ? access("pinHint") : accessV2 ? access("pinPick") : t("subtitle")}</p>

      {accessV2 && canSpeak && <div className="text-center"><button type="button" className="inline-flex min-h-16 min-w-16 items-center justify-center font-bold text-primary" aria-label={access("listen")} onClick={speakInstructions}><Volume2 aria-hidden /></button></div>}
      {!findExisting && (!accessV2 || !showPin) && <div className="mt-6 flex flex-wrap items-start justify-center gap-3">
        {profiles.length > 0 && (
          <div
            role="radiogroup"
            aria-labelledby={headingId}
            onKeyDown={onPickerKeyDown}
            className={accessV2 ? "grid w-full grid-cols-2 gap-3" : "flex flex-wrap items-start justify-center gap-3"}
          >
            {profiles.map((u, i) => {
              const on = profile === u.id;
              const pictureKey = resolveLearnerPictureKey(u);
              const Picture = PICTURE_ICON_BY_KEY[pictureKey];
              return (
                <button
                  key={u.id}
                  ref={(el) => {
                    radioRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  // Roving tabindex: the group is one stop, arrows move inside it.
                  tabIndex={i === checkedIndex ? 0 : -1}
                  onClick={() => pickProfile(u.id)}
                  className={cn(
                    "relative flex flex-col items-center gap-2 rounded-lg p-2.5",
                    accessV2 ? "aivo-access-choice min-w-0 border border-default" : "w-[92px]",
                    "transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none",
                    FOCUS_RING,
                    on ? "bg-primary/5" : "hover:bg-surface",
                  )}
                >
                  <span className="relative block">
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt=""
                        className={cn(
                          "size-16 rounded-full object-cover",
                          on && "outline outline-[3px] outline-offset-[3px] outline-primary",
                        )}
                      />
                    ) : (
                      <span
                        className={cn(
                          "grid size-16 place-items-center rounded-full font-heading text-xl font-bold",
                          on
                            ? "bg-primary text-white outline outline-[3px] outline-offset-[3px] outline-primary"
                            : "bg-primary/10 text-primary",
                        )}
                        aria-hidden
                      >
                        {accessV2 ? <Picture aria-hidden className="size-10" /> : (u.initials ?? u.name.slice(0, 1).toUpperCase())}
                      </span>
                    )}
                    {on && (
                      <span className="absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full border-2 border-white bg-primary">
                        <Check className="size-3.5 text-white" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className={cn(accessV2 ? "max-w-full break-words text-lg font-extrabold" : "text-xs font-extrabold", on ? "text-primary" : "text-slate-700")}>
                    {u.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {accessV2 && continueLabel && chosen && (
          <Button
            type="button"
            data-learner-continue
            size="lg"
            fullWidth
            className="aivo-access-primary"
            onClick={() => pickProfile(chosen.id)}
          >
            {continueLabel}
          </Button>
        )}
        {/* Adding a profile is a PARENT flow (onboarding requires a parent
            session, so /onboarding/create-pin would just bounce to /signin).
            Send the grown-up to the parent sign-in, returning into the
            add-learner onboarding step, and say so honestly below. It sits
            OUTSIDE the radiogroup: it is a link to somewhere else, not one of
            the people who could be learning. */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" data-testid="existing-learner-pin-toggle" className={ADD_PROFILE} onClick={() => toggleExisting(true)}>{t("existingPinToggle")}</button>
          <SchoolBadgeSignInToggle />
          {(!accessV2 || profiles.length === 0) && (
            <Link href="/signin?returnTo=/onboarding/learner/new" className={ADD_PROFILE}>
              <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><Plus className="size-5" aria-hidden /></span>
              <span className="text-sm font-bold">{t("addProfile")}</span>
            </Link>
          )}
        </div>
      </div>}
      {!accessV2 && <p className="mx-auto mt-3 max-w-[430px] text-center text-sm font-semibold text-muted">{t("addProfileNote")}</p>}

      {(!accessV2 || showPin) && <form action={submit} className="mt-6 flex flex-col items-center">
        {findExisting ? (
          <div className="mb-4 w-full max-w-[430px]">
            <label htmlFor="existing-learner-id" className="block font-semibold text-ink">{t("learnerIdLabel")}</label>
            <input ref={learnerIdRef} id="existing-learner-id" name="learnerId" value={learnerId} maxLength={128} autoComplete="off"
              autoCapitalize="none" spellCheck={false} aria-describedby="existing-learner-id-hint"
              className={cn("mt-1 min-h-16 w-full rounded-lg border border-default px-3", FOCUS_RING)}
              onChange={(event) => { setLearnerId(event.target.value); setPin(""); setErr(null); setHint(null); }} />
            <p id="existing-learner-id-hint" className="mt-1 text-sm text-muted">{t("learnerIdHint")}</p>
          </div>
        ) : <input type="hidden" name="learnerId" value={profile} />}
        {accessV2 ? (
          <div className="mb-4 flex w-full max-w-[300px] gap-2">
            <input type={revealed ? "text" : "password"} name="pin" inputMode="numeric" autoComplete="off"
              maxLength={maxDigits} value={pin} dir="ltr" aria-label={t("enterPin")}
              className="aivo-access-field min-h-16 min-w-0 flex-1 rounded-input border border-default text-center text-2xl tracking-widest"
              onChange={(event) => { setHint(null); setPin(event.target.value.replace(/\D/g, "").slice(0, maxDigits)); }} />
            <button type="button" className="aivo-access-secondary min-h-16 min-w-16 text-primary" onClick={() => setRevealed(!revealed)}>
              {revealed ? access("pinHide") : access("pinShow")}
            </button>
          </div>
        ) : <input type="hidden" name="pin" value={pin} />}
        {!accessV2 && <>
        <p className="mb-3 font-heading text-base font-semibold text-slate-700">{t("enterPin")}</p>
        <div className="mb-4 flex items-center gap-3" aria-hidden>
          {Array.from({ length: maxDigits }, (_, i) => (
            <span
              key={i}
              className={cn(
                "size-4 rounded-full transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none",
                i < pin.length ? "bg-primary" : "border-2 border-slate-300",
                i === pin.length && "ring-4 ring-primary/15",
              )}
            />
          ))}
        </div>
        </>}
        {/* The dots are decorative, so the count is spoken instead. */}
        <p className="sr-only" role="status">
          {accessV2 || findExisting ? access("pinProgress", { count: pin.length }) : t("pinProgress", { count: pin.length, total: PIN_LENGTH })}
        </p>
        {/* Both regions are in the DOM from the first render, empty. A live
            region created at the same moment as its text is the classic way
            to lose the announcement entirely. */}
        <div role="alert">
          {err && (
            <p className="aivo-access-alert mb-3 text-center font-bold text-ink">{t(FAILURE_KEY[err])}</p>
          )}
        </div>
        <div role="status">
          {hint && (
            <p className="mb-3 text-center text-sm font-semibold text-muted-strong">{hint}</p>
          )}
        </div>

        <div role="group" aria-label={t("padLabel")} dir="ltr" className="grid w-full max-w-[280px] grid-cols-3 gap-2.5">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className={cn(
                KEY_BASE,
                "border-[1.5px] border-default bg-card font-heading text-xl font-semibold text-ink hover:bg-surface",
              )}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setHint(null);
              setPin("");
            }}
            className={cn(KEY_BASE, "bg-primary/10 text-xs font-extrabold text-primary hover:bg-primary/15")}
          >
            {t("clear")}
          </button>
          <button
            type="button"
            onClick={() => press("0")}
            className={cn(
              KEY_BASE,
              "border-[1.5px] border-default bg-card font-heading text-xl font-semibold text-ink hover:bg-surface",
            )}
          >
            0
          </button>
          <button
            type="button"
            onClick={back}
            aria-label={t("deleteDigit")}
            className={cn(KEY_BASE, "grid place-items-center bg-primary/10 text-primary hover:bg-primary/15")}
          >
            <Delete className="size-5" aria-hidden />
          </button>
        </div>

        {/* Never disabled on an incomplete PIN: a control that vanishes from
            the focus order mid-entry strands a switch or keyboard user, and
            after a failed try it would take focus with it. */}
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={pending}
          loading={pending}
          className="aivo-access-primary mt-5 min-h-16 max-w-[430px]"
          leftIcon={<Check className="size-5" aria-hidden />}
        >
          {accessV2 ? access("done") : t("signin")}
        </Button>
      </form>}

      {findExisting && <button type="button" onClick={() => toggleExisting(false)}
        className={cn("mx-auto mt-3 block min-h-16 font-bold text-primary", FOCUS_RING)}>{t("existingPinCancel")}</button>}

      {accessV2 && <nav className="mt-3 flex flex-wrap items-center justify-center gap-4">
        {showPin && !findExisting && <button type="button" className="inline-flex min-h-16 items-center font-bold text-primary" onClick={() => {setPin("");setShowPin(false);setErr(null);setHint(null);}}>{access("who")}</button>}
        <Link className="inline-flex min-h-16 items-center font-bold text-primary" href="/signin?adult=1">{access("adult")}</Link>
        {showPin && chosen && !findExisting && <button className="inline-flex min-h-16 items-center font-bold text-primary" type="button" onClick={startReset}>{access("forgotPin")}</button>}
      </nav>}
      {!accessV2 && <p className="mx-auto mt-4 max-w-[430px] text-center text-sm font-bold text-muted">
        <span aria-hidden>🙋</span> {t("helpLine")}
      </p>}

      {/* Present from the first render so the offer is announced when it
          arrives, rather than appearing silently for a screen-reader user. */}
      <div role="status" className="mx-auto max-w-[430px]">
        {showHelp && (
          <div
            data-testid="pin-help-offer"
            className="mt-3 rounded-lg border border-default bg-surface p-4 text-center"
          >
            <h2 className="font-heading text-base font-bold text-ink">{t("help.title")}</h2>
            <p className="mt-1 text-sm font-semibold text-muted-strong">{t("help.body")}</p>
            {accessV2 && showPin && chosen && !findExisting ? (
              <button className="min-h-16 font-bold text-primary" type="button" onClick={startReset}>{t("help.cta")}</button>
            ) : <Link
              href="/signin"
              onClick={askForHelp}
              className={cn(
                "mt-3 inline-flex min-h-16 items-center justify-center rounded-pill px-5 text-sm font-extrabold text-primary hover:underline",
                FOCUS_RING,
              )}
            >
              {t("help.cta")}
            </Link>}
          </div>
        )}
      </div>
    </LearnerEntrySupports>
  );
}

/**
 * Shared-device school badge sign-in toggle (PR2). Lets a rostered student
 * sign in with a teacher-issued revocable QR or badge code without creating a
 * new learner record. All strings come from auth.profile i18n keys.
 */
function SchoolBadgeSignInToggle() {
  const t = useTranslations("auth.profile");
  const [open, setOpen] = React.useState(false);
  const [badgeCode, setBadgeCode] = React.useState("");
  const [badgeErr, setBadgeErr] = React.useState<"invalid_badge" | "unavailable" | "unreadable" | null>(null);
  const [canReadPhoto, setCanReadPhoto] = React.useState(false);
  type Reader = { detect(source: ImageBitmap): Promise<{ rawValue: string }[]> };
  const reader = React.useRef<Reader | null>(null);
  React.useEffect(() => {
    const Detector = (window as Window & { BarcodeDetector?: new (opts: { formats: string[] }) => Reader }).BarcodeDetector;
    if (!Detector || typeof createImageBitmap !== "function") return;
    try { reader.current = new Detector({ formats: ["qr_code"] }); setCanReadPhoto(true); } catch { /* Code entry remains available. */ }
  }, []);
  const [pending, setPending] = React.useState(false);

  async function redeem(code: string) {
    setBadgeErr(null);
    const trimmed = code.trim();
    if (!trimmed) {
      setBadgeErr("invalid_badge");
      return;
    }
    setPending(true);
    try {
      const fd = new FormData();
      fd.set("badgeToken", trimmed);
      const res = await signInLearnerWithBadge(fd);
      if (res && !res.ok) {
        setBadgeErr(res.error);
      }
    } catch (error) {
      unstable_rethrow(error);
      setBadgeErr("unavailable");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        data-testid="school-badge-toggle"
        onClick={() => {
          setBadgeErr(null);
          setOpen(true);
        }}
        className={ADD_PROFILE}
      >
        <span className="text-sm font-bold">{t("schoolBadgeToggle")}</span>
      </button>
    );
  }

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); void redeem(badgeCode); }}
      data-testid="school-badge-form"
      className="mt-2 flex w-full max-w-[430px] flex-col gap-2 rounded-lg border border-default bg-surface p-3"
    >
      <label htmlFor="learner-school-badge-input" className="text-sm font-bold text-ink">
        {t("schoolBadgeTitle")}
      </label>
      <input
        id="learner-school-badge-input"
        name="badgeToken"
        type="text"
        autoComplete="off"
        value={badgeCode}
        onChange={(e) => {
          setBadgeCode(e.target.value);
          setBadgeErr(null);
        }}
        placeholder={t("schoolBadgePlaceholder")}
        aria-label={t("schoolBadgeLabel")}
        className={cn(
          "min-h-16 w-full rounded-md border border-default bg-card px-3 text-sm text-ink",
          FOCUS_RING,
        )}
      />
      {canReadPhoto && <label className="text-sm font-bold">
        {t("scanBadge")}
        <input type="file" accept="image/*" capture="environment" disabled={pending}
          className={cn("mt-1 block min-h-16 w-full", FOCUS_RING)}
          onChange={async (event) => {
            const image = event.target.files?.[0];
            event.target.value = "";
            if (!image || !reader.current) return;
            setBadgeErr(null);
            setPending(true);
            let bitmap: ImageBitmap | undefined;
            try {
              bitmap = await createImageBitmap(image);
              const codes = await reader.current.detect(bitmap);
              if (codes.length !== 1 || !codes[0]?.rawValue) { setBadgeErr("unreadable"); return; }
              await redeem(codes[0].rawValue);
            } catch (error) { unstable_rethrow(error); setBadgeErr("unreadable"); }
            finally { bitmap?.close(); setPending(false); }
          }} />
      </label>}
      <div role="alert">
        {badgeErr && (
          <p className="aivo-access-alert font-bold text-ink">
            {t(badgeErr === "unreadable" ? "unreadableBadge" : badgeErr === "unavailable" ? "schoolBadgeUnavailable" : "schoolBadgeInvalid")}
          </p>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setBadgeCode("");
            setBadgeErr(null);
          }}
          className={cn("min-h-16 rounded-pill px-4 text-xs font-bold text-muted hover:text-ink", FOCUS_RING)}
        >
          {t("schoolBadgeCancel")}
        </button>
        <Button type="submit" size="sm" disabled={pending} loading={pending}>
          {t("schoolBadgeSubmit")}
        </Button>
      </div>
    </form>
  );
}
