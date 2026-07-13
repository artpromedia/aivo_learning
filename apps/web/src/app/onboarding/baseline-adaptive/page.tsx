"use client";

/**
 * Server-authoritative adaptive baseline runner (adaptiveBaselineV2).
 *
 * Unlike the legacy `/onboarding/baseline` page — which holds a fixed question
 * list and computes `correct` client-side — this runner asks the server for one
 * render-safe item at a time and submits ONLY the chosen option. The server
 * (assessment-svc `/api/baseline/*`) owns the bank, the answer key, the item
 * parameters, item selection, scoring, and the stopping rule. Reached via the
 * BFF proxy with the learner/parent JWT.
 *
 * The onboarding flow routes here instead of `/onboarding/baseline` when
 * GET /api/onboarding/baseline-config reports `adaptive: true` — i.e. when the
 * server resolves the `adaptiveBaselineV2` enterprise flag
 * (AIVO_FEATURE_ADAPTIVE_BASELINE_V2, via @aivo/feature-flags) as ON **and**
 * ASSESSMENT_SVC_URL is configured. Either signal missing → legacy baseline.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  finalizeAdaptiveBaseline,
  type RenderItem,
} from "@/lib/api/baseline-new";

const SHELL = "font-rounded flex min-h-screen flex-col bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] text-[#1C1733]";

export default function AdaptiveBaselinePage() {
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";

  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [phase, setPhase] = React.useState<
    "intro" | "loading" | "item" | "finalizing" | "finalizeError" | "done" | "error"
  >("intro");
  const [busy, setBusy] = React.useState(false);
  const shownAt = React.useRef<number>(0);
  // True once the server flips the run into the supported-retest phase — the
  // item on screen was served WITH support and its answer must carry
  // supported:true (the server 409s a mismatched marker).
  const inRetest = React.useRef(false);

  async function start() {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setPhase("loading");
    const r = await startAdaptiveBaseline(learnerId);
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        setItem(r.data.item);
        shownAt.current = Date.now();
        setPhase("item");
      }
    } else {
      // Truthful topology fallback: assessment-svc being unconfigured or
      // unreachable is a DISTINGUISHABLE error (the BFF's SERVICE_UNCONFIGURED /
      // SERVICE_UNREACHABLE envelope surfaced by the transport). No session or
      // answers exist yet, so hand the flow to the legacy local baseline —
      // which persists via the web BFF — instead of dead-ending the parent on
      // a generic retry card that can never succeed.
      const code = r.status === "error" ? r.error?.code : undefined;
      if (
        code === "SERVICE_UNCONFIGURED" ||
        code === "SERVICE_UNREACHABLE" ||
        code === "ADAPTIVE_BASELINE_UNAVAILABLE" // fixture-fallback alias for the same condition
      ) {
        // The legacy quiz is only a valid hand-off where the server allows it
        // (dev / explicitly self-contained topologies). In production a
        // missing assessment-svc is an operator error — show the honest
        // error card rather than silently downgrading the baseline.
        let allowLegacy = true;
        try {
          const res = await fetch("/api/onboarding/baseline-config", { headers: { accept: "application/json" } });
          const json = (await res.json()) as { data?: { allowLegacy?: boolean } };
          allowLegacy = json?.data?.allowLegacy !== false;
        } catch {
          /* probe unreachable → keep the legacy hand-off (matches the assessment page) */
        }
        if (allowLegacy) {
          router.replace(
            `/onboarding/baseline?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`,
          );
          return;
        }
      }
      setPhase("error");
    }
  }

  async function finish(sid: string) {
    setPhase("finalizing");
    // Finalize builds the learning profile server-side. A failed finalize must
    // NOT advance to brain-review with a fake "All done!" — the answers are
    // persisted server-side, so surface an honest, retryable error instead.
    const r = await finalizeAdaptiveBaseline(learnerId, sid);
    if (r.status !== "success") {
      setPhase("finalizeError");
      return;
    }
    setPhase("done");
  }

  async function pick(choiceId: string) {
    if (busy || !item || !sessionId) return;
    setBusy(true);
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      Math.max(0, Date.now() - shownAt.current),
      inRetest.current,
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      setPhase("error");
      return;
    }
    // The phase AFTER this answer governs how the NEXT item must be answered.
    inRetest.current = r.data.phase === "supported_retest";
    setAnswered(r.data.itemsAnswered);
    if (r.data.done || !r.data.item) {
      await finish(sessionId);
    } else {
      setItem(r.data.item);
      shownAt.current = Date.now();
    }
  }


  if (phase === "intro") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[560px] rounded-[28px] bg-white px-9 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#F4F1FB] text-primary">
            <Sparkles className="size-7" aria-hidden />
          </div>
          <p className="mt-5 text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">Parent part complete</p>
          <h1 className="mt-2 font-heading text-[32px] font-bold text-[#1C1733]">Now it’s {name}’s turn for a gentle discovery</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#5B5470]">
            Take a quick stretch or hand off the device. AIVO will ask one friendly activity at a time and adapt each next question from the Brain service—no fixed worksheet and no pass/fail score.
          </p>
          <button
            type="button"
            onClick={start}
            className="mt-7 inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Start {name}’s discovery <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => { /* baseline-intro-safe: pre-session exit (intro handoff / start-failed) — no session or answers exist yet, so there is nothing to persist */ router.push("/parent/home"); }}
            className="ml-0 mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline sm:ml-4 sm:inline sm:w-auto"
          >
            Save and come back later
          </button>
        </div>
      </div>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <div className={cn(SHELL, "items-center justify-center")}>
        <p className="text-lg font-semibold text-[#5B5470]">
          {phase === "loading" ? "Setting up the activities…" : "Building the learning profile…"}
        </p>
      </div>
    );
  }

  if (phase === "finalizeError") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">We couldn’t build the learning profile</h1>
          <p className="mt-2 text-[#5B5470]">
            The activities are finished and {name}’s answers are saved — the last step just didn’t go
            through. Please try again.
          </p>
          <button
            type="button"
            onClick={() => { if (sessionId) void finish(sessionId); }}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            Try again <ArrowRight className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => router.push("/parent/home")}
            className="mt-3 block w-full text-sm font-bold text-[#7A728D] hover:underline"
          >
            Back home — you can retry later
          </button>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className={cn(SHELL, "items-center justify-center px-6 text-center")}>
        <div className="max-w-[480px] rounded-[24px] bg-white px-8 py-10 shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-2xl font-bold">We couldn’t start the baseline</h1>
          <p className="mt-2 text-[#5B5470]">Please try again in a moment.</p>
          <button
            type="button"
            onClick={() => { /* baseline-intro-safe: pre-session exit (intro handoff / start-failed) — no session or answers exist yet, so there is nothing to persist */ router.push("/parent/home"); }}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-7 py-3.5 font-bold text-white shadow-purple"
          >
            Back home
          </button>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className={cn(SHELL, "place-items-center grid px-6")}>
        <div className="max-w-[520px] rounded-[28px] bg-white px-9 py-11 text-center shadow-[0_20px_50px_rgba(60,40,110,0.14)]">
          <h1 className="font-heading text-[32px] font-bold">All done!</h1>
          <p className="mx-auto mb-5 mt-2 max-w-md text-base leading-relaxed text-[#5B5470]">
            We adapted {answered} activities to find the right starting point for {name}.
          </p>
          <button
            type="button"
            onClick={() => router.push(`/onboarding/brain-review?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`)}
            className="inline-flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-4 text-lg font-bold text-white shadow-purple"
          >
            See the plan <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // phase === "item"
  return (
    <div className={SHELL}>
      <header className="flex items-center justify-between px-6 py-5 sm:px-8">
        <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-teal-600 shadow-[0_6px_18px_rgba(60,40,110,0.08)]">
          Discovery
        </span>
        <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-primary shadow-[0_6px_18px_rgba(60,40,110,0.08)]">
          {answered} answered
        </span>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-16 sm:px-10">
        <div className="w-full max-w-[680px]">
          <div className="rounded-[22px] bg-white px-7 py-6 shadow-[0_16px_40px_rgba(60,40,110,0.12)]">
            <div className="font-heading text-[23px] font-semibold leading-snug">{item?.prompt}</div>
          </div>
          <div className="mt-5 flex flex-col gap-4">
            {item?.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={busy}
                onClick={() => pick(c.id)}
                className="flex w-full items-center rounded-[22px] border-2 border-[#EFEAFA] bg-white p-5 text-left text-2xl font-semibold shadow-[0_8px_22px_rgba(60,40,110,0.07)] transition-all hover:border-primary-light disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                style={{ minHeight: 80 }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
