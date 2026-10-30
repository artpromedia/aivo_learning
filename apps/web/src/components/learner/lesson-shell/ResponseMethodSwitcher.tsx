"use client";

/**
 * Response methods (board 2c): the learner picks from the methods available
 * for this step. Opened in place from the tray's "AAC and input" row, so
 * changing how you answer never costs you the lesson you are in.
 *
 * Two rules the sheet exists to keep:
 *  1. ADDING or SWITCHING an available method is instant. The choice
 *     applies to this session the moment it is made; the server write only
 *     makes it survive a resume, and a failed write is reported honestly
 *     instead of being hidden or retried behind the learner's back.
 *  2. A method an adult set up is never removed from their profile here;
 *     making a change permanent
 *     is an adult workflow (the accommodation-change request), and the sheet
 *     says so and links there rather than quietly rewriting the profile.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { RESPONSE_METHODS, type ResponseMethod } from "@aivo/lesson-shell";
import { focusTrapDialogProps, useFocusTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import type { RepresentationState } from "@/lib/lesson-shell/representations";
import { FOCUS_RING } from "./identity";

/** Board 2c order and glyphs. The glyph is decoration; the label is the name. */
const METHOD_EMOJI: Readonly<Record<ResponseMethod, string>> = {
  tap: "👆",
  voice: "🎤",
  type: "⌨️",
  move: "🧮",
  aac: "🅰️",
  switch: "🔘",
  partner: "🤝",
  look: "👀",
};

/** Board 2c lists them in this order; the wire enum happens to differ. */
const METHOD_ORDER: readonly ResponseMethod[] = ["tap", "voice", "type", "move", "aac", "switch", "partner", "look"];

export function compatibleRepresentationMethods(state?: RepresentationState): ResponseMethod[] | undefined {
  if (!state?.offers || state.status === "unavailable" || state.status === "unauthorized") return undefined;
  return state.offers.responseMethods.filter((method) => method.compatible).map((method) => method.method);
}

export interface ResponseMethodSwitcherProps {
  open: boolean;
  onClose: () => void;
  /** The method in force for this session, or null when none was chosen. */
  current: ResponseMethod | null;
  /**
   * Methods an adult configured in the learner's accessibility profile.
   * Listed here ONLY so a permanent change routes to the adult workflow;
   * nothing on this sheet is ever hidden or disabled because of it.
   */
  adultRequired?: readonly ResponseMethod[];
  /** Applies an available method to this session immediately. */
  onChoose: (method: ResponseMethod) => void;
  /**
   * True when the last choice is live in this lesson but did not persist for
   * next time (offline, or the server refused the write). Absent = nothing to
   * say, and the sheet says nothing.
   */
  notSaved?: boolean;
  /** Where a permanent change is requested from an adult. */
  changeRequestHref?: string;
  compatibleMethods?: readonly ResponseMethod[];
}

export function ResponseMethodSwitcher({
  open,
  onClose,
  current,
  adultRequired = [],
  onChoose,
  notSaved = false,
  changeRequestHref = "/learner/setup",
  compatibleMethods,
}: ResponseMethodSwitcherProps) {
  const t = useTranslations("learner.lesson.responseMethod");
  const headingId = React.useId();
  // Which adult-configured method the learner has just moved away from. Set
  // only by a real choice, so the note never appears unprompted.
  const [movedAwayFrom, setMovedAwayFrom] = React.useState<ResponseMethod | null>(null);

  const containerRef = useFocusTrap<HTMLDivElement>({
    active: open,
    onClose,
    fallbackFocus: "container",
  });

  React.useEffect(() => {
    if (!open) setMovedAwayFrom(null);
  }, [open]);

  if (!open) return null;

  const choose = (method: ResponseMethod) => {
    if (method !== current) {
      trackLearnerEvent("response_method_changed", {
        ...(current ? { from: current } : {}),
        to: method,
      });
    }
    // An adult-configured method is never removed from here. The switch still
    // happens (that is rule 1); what routes to the adult is making it stick.
    setMovedAwayFrom(current && current !== method && adultRequired.includes(current) ? current : null);
    onChoose(method);
  };

  return (
    <>
      {/* The overlay kit already makes the page behind inert; this only makes
          that visible. Decorative, so it carries no name and no handlers: the
          way out is the close button or Escape, both of which are announced. */}
      <div aria-hidden className="fixed inset-0 z-40 bg-[rgba(26,26,46,0.35)]" />
      <div
        ref={containerRef}
        {...focusTrapDialogProps(t("title"))}
        aria-labelledby={headingId}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[86%] overflow-y-auto rounded-t-[22px] bg-white p-4 shadow-[0_-12px_40px_rgba(26,26,46,0.25)] sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[calc(100%-3rem)] sm:w-[460px] sm:rounded-[22px]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={headingId} className="font-heading text-[19px] font-bold text-ink">
              {t("title")}
            </h2>
            <p className="mt-1 text-[13px] font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
              {t("intro")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className={cn("grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface", FOCUS_RING)}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {METHOD_ORDER.filter((method) => !compatibleMethods || compatibleMethods.includes(method)).map((method) => {
            const selected = current === method;
            return (
              <li key={method}>
                <button
                  type="button"
                  data-method={method}
                  aria-pressed={selected}
                  onClick={() => choose(method)}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-[16px] bg-white p-3 text-left",
                    FOCUS_RING,
                  )}
                  style={{
                    minHeight: 64,
                    border: selected
                      ? "2px solid var(--learner-floor-fg)"
                      : "1.5px solid var(--learner-warm-card-border)",
                    background: selected ? "var(--learner-floor-bg)" : undefined,
                  }}
                >
                  <span aria-hidden className="text-[24px] leading-none">
                    {METHOD_EMOJI[method]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-extrabold text-ink">{t(`methods.${method}.label`)}</span>
                    <span className="block text-[12.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                      {t(`methods.${method}.sub`)}
                    </span>
                    {selected && (
                      <span className="mt-1 block text-[12px] font-extrabold" style={{ color: "var(--learner-floor-fg)" }}>
                        {t("current")}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Honest persistence state. Silence means the choice is simply in
            force; this line appears only when the write really did not land. */}
        {notSaved && (
          <p role="status" className="mt-3 text-[12.5px] font-bold" style={{ color: "var(--state-degraded-fg)" }}>
            {t("notSaved")}
          </p>
        )}

        {movedAwayFrom && (
          <div
            role="status"
            className="mt-3 rounded-[16px] p-3"
            style={{ background: "var(--state-degraded-bg)", border: "1.5px solid var(--state-degraded-fg)" }}
          >
            <p className="text-[13px] font-extrabold" style={{ color: "var(--state-degraded-fg)" }}>
              {t("adultSetUp", { method: t(`methods.${movedAwayFrom}.label`) })}
            </p>
            <p className="mt-1 text-[12.5px] font-semibold" style={{ color: "var(--state-degraded-fg)" }}>
              {t("adultNote")}
            </p>
            <a
              href={changeRequestHref}
              className={cn(
                "mt-2 inline-flex min-h-[44px] items-center rounded-pill bg-white px-4 text-[13px] font-extrabold",
                FOCUS_RING,
              )}
              style={{ border: "1.5px solid var(--state-degraded-fg)", color: "var(--state-degraded-fg)" }}
            >
              {t("adultChange")}
            </a>
          </div>
        )}
      </div>
    </>
  );
}

/** Exported for tests and for the shell's method-to-input-mode wiring. */
export const ALL_RESPONSE_METHODS: readonly ResponseMethod[] = RESPONSE_METHODS;
