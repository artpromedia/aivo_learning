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
import { useTranslations } from "next-intl";
import { Check, Delete, Plus } from "lucide-react";
import { signInLearner } from "@/lib/auth/actions";
import { Button } from "@/components/primitives/Button";
import { cn } from "@/lib/cn";
import { configureLearnerAnalytics, trackLearnerEvent } from "@/lib/learner-analytics";

/** Digits 1 to 9. Zero sits in the last row, between clear and delete. */
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const PIN_LENGTH = 4;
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
  "min-h-[56px] rounded-[16px] transition-colors duration-[var(--dur-fast)] motion-reduce:transition-none",
  FOCUS_RING,
);
/** Same 64px minimum as a profile target, so the row reads as one row. */
const ADD_PROFILE = cn(
  "flex min-h-[64px] w-[92px] flex-col items-center justify-center gap-2 self-center",
  "rounded-[18px] border-[1.5px] border-dashed border-slate-300 p-2.5 text-muted-faint",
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
}

export function LearnerProfileForm({ profiles = [] }: { profiles?: readonly LearnerProfileSummary[] }) {
  const t = useTranslations("auth.profile");
  const [profile, setProfile] = React.useState<string>(profiles[0]?.id ?? "");
  const [pin, setPin] = React.useState("");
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
    setPin((p) => (p + d).slice(0, PIN_LENGTH));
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
    setProfile(ids[next]);
    radioRefs.current[next]?.focus();
  };

  const askForHelp = () => {
    // Fires on the ask itself, never on merely showing the offer, and carries
    // nothing but how many tries it took. Bounded integer, no free text.
    trackLearnerEvent("pin_help_requested", { attempt: Math.min(attempts, 100) });
  };

  const submit = (fd: FormData) => {
    setErr(null);
    // Nothing here is disabled into a dead end for a switch user, so an
    // incomplete entry is answered on the client with a plain instruction
    // rather than sent to the server and returned as "that PIN did not work".
    if (!profile) {
      setHint(t("pickFirst"));
      return;
    }
    if (pin.length !== PIN_LENGTH) {
      setHint(t("pinIncomplete", { total: PIN_LENGTH }));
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

  return (
    <>
      <h1 id={headingId} className="text-center font-heading text-3xl font-bold text-ink">
        {t("title")}
      </h1>
      <p className="mt-1.5 text-center text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-6 flex flex-wrap items-start justify-center gap-3">
        {profiles.length > 0 && (
          <div
            role="radiogroup"
            aria-labelledby={headingId}
            onKeyDown={onPickerKeyDown}
            className="flex flex-wrap items-start justify-center gap-3"
          >
            {profiles.map((u, i) => {
              const on = profile === u.id;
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
                  onClick={() => setProfile(u.id)}
                  className={cn(
                    "relative flex w-[92px] flex-col items-center gap-2 rounded-[18px] p-2.5",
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
                          "grid size-16 place-items-center rounded-full font-heading text-[22px] font-bold",
                          on
                            ? "bg-primary text-white outline outline-[3px] outline-offset-[3px] outline-primary"
                            : "bg-primary/10 text-primary",
                        )}
                        aria-hidden
                      >
                        {u.initials ?? u.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    {on && (
                      <span className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full border-2 border-white bg-primary">
                        <Check className="size-3.5 text-white" strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className={cn("text-[12.5px] font-extrabold", on ? "text-primary" : "text-slate-700")}>
                    {u.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {/* Adding a profile is a PARENT flow (onboarding requires a parent
            session, so /onboarding/create-pin would just bounce to /signin).
            Send the grown-up to the parent sign-in, returning into the
            add-learner onboarding step, and say so honestly below. It sits
            OUTSIDE the radiogroup: it is a link to somewhere else, not one of
            the people who could be learning. */}
        <Link href="/signin?returnTo=/onboarding/learner/new" className={ADD_PROFILE}>
          <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><Plus className="size-5" aria-hidden /></span>
          <span className="text-[13px] font-bold">{t("addProfile")}</span>
        </Link>
      </div>
      <p className="mx-auto mt-3 max-w-[430px] text-center text-[13px] font-semibold text-muted-faint">
        {t("addProfileNote")}
      </p>

      <form action={submit} className="mt-6 flex flex-col items-center">
        <input type="hidden" name="learnerId" value={profile} />
        <input type="hidden" name="pin" value={pin} />
        <p className="mb-3 font-heading text-[15px] font-semibold text-slate-700">{t("enterPin")}</p>
        <div className="mb-4 flex items-center gap-3" aria-hidden>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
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
        {/* The dots are decorative, so the count is spoken instead. */}
        <p className="sr-only" role="status">
          {t("pinProgress", { count: pin.length, total: PIN_LENGTH })}
        </p>
        {/* Both regions are in the DOM from the first render, empty. A live
            region created at the same moment as its text is the classic way
            to lose the announcement entirely. */}
        <div role="alert">
          {err && (
            <p className="mb-3 text-center text-[13.5px] font-bold text-red-600">{t(FAILURE_KEY[err])}</p>
          )}
        </div>
        <div role="status">
          {hint && (
            <p className="mb-3 text-center text-[13.5px] font-semibold text-muted-strong">{hint}</p>
          )}
        </div>

        <div role="group" aria-label={t("padLabel")} className="grid w-full max-w-[280px] grid-cols-3 gap-2.5">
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
          className="mt-5 max-w-[430px]"
          leftIcon={<Check className="size-5" aria-hidden />}
        >
          {t("signin")}
        </Button>
      </form>

      <p className="mx-auto mt-4 max-w-[430px] text-center text-[13px] font-bold text-muted-faint">
        <span aria-hidden>🙋</span> {t("helpLine")}
      </p>

      {/* Present from the first render so the offer is announced when it
          arrives, rather than appearing silently for a screen-reader user. */}
      <div role="status" className="mx-auto max-w-[430px]">
        {showHelp && (
          <div
            data-testid="pin-help-offer"
            className="mt-3 rounded-[18px] border border-default bg-surface p-4 text-center"
          >
            <h2 className="font-heading text-[15px] font-bold text-ink">{t("help.title")}</h2>
            <p className="mt-1 text-[13.5px] font-semibold text-muted">{t("help.body")}</p>
            <Link
              href="/signin"
              onClick={askForHelp}
              className={cn(
                "mt-3 inline-flex min-h-[44px] items-center justify-center rounded-pill px-5 text-sm font-extrabold text-primary hover:underline",
                FOCUS_RING,
              )}
            >
              {t("help.cta")}
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
