"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, Delete, Plus } from "lucide-react";
import { signInLearner } from "@/lib/auth/actions";
import { Button } from "@/components/primitives/Button";
import { cn } from "@/lib/cn";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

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
  const [err, setErr] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const press = (d: string) => setPin((p) => (p + d).slice(0, 4));
  const back = () => setPin((p) => p.slice(0, -1));

  const submit = (fd: FormData) => {
    setErr(null);
    startTransition(async () => {
      const res = await signInLearner(fd);
      if (res && res.ok === false) {
        setPin("");
        // Honest, distinct copy per outcome: a locked gate and a service outage
        // must NOT read as "wrong PIN" (a child shouldn't be told their PIN is
        // wrong when the auth service is down). Falls back to the generic
        // bad-PIN message for the ordinary case.
        if (res.error === "locked") setErr(t("lockedTryLater"));
        else if (res.error === "unavailable") setErr(t("unavailable"));
        else setErr(t("badPin"));
      }
    });
  };

  return (
    <>
      <h1 className="text-center font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1.5 text-center text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {profiles.map((u) => {
          const on = profile === u.id;
          return (
            <button
              key={u.id}
              type="button"
              aria-pressed={on}
              onClick={() => setProfile(u.id)}
              className={cn(
                "relative flex w-[96px] flex-col items-center gap-2 rounded-[18px] border-[1.5px] p-3 transition-all",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                on ? "border-primary ring-4 ring-primary/15" : "border-default hover:border-primary-light",
              )}
            >
              <span className="relative block">
                {u.avatarUrl ? (
                  <img src={u.avatarUrl} alt="" className="size-[72px] rounded-xl object-cover" />
                ) : (
                  <span className="grid size-[72px] place-items-center rounded-xl bg-primary/10 font-heading text-2xl font-bold text-primary">
                    {u.initials ?? u.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                {on && (
                  <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border-2 border-white bg-primary">
                    <Check className="size-3.5 text-white" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              <span className={cn("text-sm font-extrabold", on ? "text-primary" : "text-slate-700")}>
                {u.name}
              </span>
            </button>
          );
        })}
        {/* Adding a profile is a PARENT flow (onboarding requires a parent
            session — /onboarding/create-pin would just bounce to /signin).
            Send the grown-up to the parent sign-in, returning into the
            add-learner onboarding step, and say so honestly below. */}
        <Link href="/signin?returnTo=/onboarding/learner/new" className="flex w-[96px] flex-col items-center justify-center gap-2 rounded-[18px] border-[1.5px] border-dashed border-slate-300 text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><Plus className="size-5" aria-hidden /></span>
          <span className="text-[13px] font-bold">{t("addProfile")}</span>
        </Link>
      </div>
      <p className="mx-auto mt-3 max-w-[430px] text-center text-[13px] font-semibold text-muted-faint">
        {t.has("addProfileNote")
          ? t("addProfileNote")
          : "New profiles are set up by a grown-up — “Add profile” goes to the parent sign-in first."}
      </p>

      <form action={submit} className="mt-6 flex flex-col items-center">
        <input type="hidden" name="learnerId" value={profile} />
        <input type="hidden" name="pin" value={pin} />
        <p className="mb-3 font-heading text-[15px] font-semibold text-slate-700">{t("enterPin")}</p>
        <div className="mb-4 flex items-center gap-4" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={cn(
                "size-3 rounded-full transition-all",
                i < pin.length ? "bg-primary" : "bg-slate-300",
                i === pin.length && "ring-4 ring-primary/15",
              )}
            />
          ))}
        </div>
        {err && (
          <p role="alert" className="mb-3 text-[13.5px] font-bold text-red-600">{err}</p>
        )}

        <div className="grid w-full max-w-[280px] grid-cols-3 gap-2.5">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="h-12 rounded-[13px] border-[1.5px] border-default bg-card font-heading text-xl font-semibold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin("")}
            className="h-12 rounded-[13px] bg-primary/10 text-xs font-extrabold text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("clear")}
          </button>
          <button
            type="button"
            onClick={() => press("0")}
            className="h-12 rounded-[13px] border-[1.5px] border-default bg-card font-heading text-xl font-semibold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            0
          </button>
          <button
            type="button"
            onClick={back}
            aria-label="Delete"
            className="grid h-12 place-items-center rounded-[13px] bg-primary/10 text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <Delete className="size-5" aria-hidden />
          </button>
        </div>

        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={pin.length !== 4 || !profile || pending}
          loading={pending}
          className="mt-5 max-w-[430px]"
          leftIcon={<Check className="size-5" aria-hidden />}
        >
          {t("signin")}
        </Button>
      </form>
    </>
  );
}
