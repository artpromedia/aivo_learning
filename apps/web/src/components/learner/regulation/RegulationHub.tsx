"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { ChevronLeft } from "lucide-react";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { useLearnerReadingPrefs } from "@/hooks/useLearnerReadingPrefs";
import { useCalmDimEverything } from "@/lib/a11y/low-stimulation";
import { readingSurfaceStyle } from "@/lib/a11y/accessibility-profile";
import {
  LEARNER_SURFACE_IDS,
  learnerDurationBucket,
  trackLearnerEvent,
} from "@/lib/learner-analytics";
import {
  REGULATION_TOOLS,
  isRegulationToolId,
  regulationToolsFor,
  type RegulationTool,
  type RegulationToolId,
} from "./registry";
import { Breathe } from "./tools/Breathe";
import { QuietTimer } from "./tools/QuietTimer";
import { Grounding } from "./tools/Grounding";
import { Move } from "./tools/Move";
import { Stretch } from "./tools/Stretch";
import { CalmAudio } from "./tools/CalmAudio";
import { LowStim } from "./tools/LowStim";
import { AacNeedBoard } from "./tools/AacNeedBoard";
import { GetMyAdult } from "./tools/GetMyAdult";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

/**
 * The Calm Space regulation hub (design handoff D5, board 3b).
 *
 * This replaces a single fixed breathing screen with a menu. The old screen
 * decided for the learner what "calm" was, ran a four-count hold and stopped
 * them after sixty seconds; the hub offers nine plain-language options and
 * lets the learner pick, stay, or leave.
 *
 * The invariants this component owns:
 *
 *   NOTHING HERE NEEDS THE NETWORK. The hub opens with no read. The tool list
 *   comes from a pure registry, every tool runs on the device, and the profile
 *   read the shell already has only ever changes which options are offered,
 *   never whether the page works. Adult help is the one thing that reaches a
 *   server, and it queues honestly when it cannot.
 *
 *   THE WAY BACK IS ALWAYS OPEN. The return control is never disabled, in any
 *   state, and carries no countdown, no "you have N minutes left" and no
 *   nudging. "Whenever you're ready, no rush." is the whole footer.
 *
 *   THE SAVED-SPOT LINE IS EARNED. "Your lesson is saved" is rendered ONLY
 *   when the learner actually arrived from a lesson that handed us its return
 *   path. Opened from the navigation with nothing in flight, the hub says the
 *   plain thing instead, because a saved lesson that does not exist is exactly
 *   the fabricated state this redesign removes.
 *
 *   NOTHING MEASURED IS SHOWN BACK. The hub records that it opened, which tool
 *   was picked and a BUCKETED band for how long the visit lasted. None of it
 *   is rendered, scored, compared or mentioned to the learner, and no raw
 *   duration ever leaves the device.
 */

/** Analytics `from` values are the closed learner-surface vocabulary. */
function safeFrom(value: string | null | undefined): string {
  return value && (LEARNER_SURFACE_IDS as readonly string[]).includes(value) ? value : "unknown";
}

/**
 * A return path we are willing to navigate to.
 *
 * Same-origin learner routes only: one leading slash, the /learner prefix, and
 * no scheme, host or protocol-relative form. A caller that hands us anything
 * else gets no link at all rather than a redirect off the product.
 */
export function safeLearnerReturnHref(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  if (!value.startsWith("/learner")) return null;
  if (value.startsWith("//") || value.includes("://") || value.includes("\\")) return null;
  return value;
}

export interface RegulationHubProps {
  learnerId: string;
  /** Which surface sent the learner here, for calm_opened{from}. */
  from?: string | null;
  /** The lesson path to go back to, when the caller had one. */
  returnHref?: string | null;
  /** Deep link straight into one tool, e.g. ?tool=aac_need from the home. */
  initialTool?: string | null;
}

export function RegulationHub({ learnerId, from, returnHref, initialTool }: RegulationHubProps) {
  const t = useTranslations("learner.calm");
  const presentation = useLearnerPresentation(learnerId);
  const readingVars = useLearnerReadingPrefs(learnerId);
  const [tool, setTool] = React.useState<RegulationToolId | null>(
    isRegulationToolId(initialTool) ? initialTool : null,
  );
  const { dimmed: lowStim, toggleDimmed } = useCalmDimEverything(learnerId);
  const [offline, setOffline] = React.useState(false);

  const backHref = safeLearnerReturnHref(returnHref);
  const openedAtRef = React.useRef<number>(Date.now());

  /*
   * The menu, resolved ONCE per visit.
   *
   * An unresolved profile widens rather than narrows (the registry's rule), so
   * the hub paints every tool immediately instead of waiting on a read. The
   * moment the read settles the filtered list is locked for the rest of the
   * visit, so the grid can never rearrange itself under a learner's finger
   * halfway through choosing.
   */
  const lockedTools = React.useRef<readonly RegulationTool[] | null>(null);
  if (lockedTools.current === null && presentation.learner.status !== "loading") {
    lockedTools.current = regulationToolsFor({
      ageBand: presentation.ageBand,
      mode: presentation.resolution.mode,
    });
  }
  const tools = lockedTools.current ?? REGULATION_TOOLS;

  React.useEffect(() => {
    trackLearnerEvent("calm_opened", { from: safeFrom(from) });
  }, [from]);

  // The device's own connectivity claim. It only ever adds an honest line; no
  // tool is withheld while offline, because none of them needs the network.
  React.useEffect(() => {
    const sync = () => setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  // Dimming is a switch, not a screen, so the grid card and the header chip
  // drive the same app-wide state and only the ON edge counts as picking the tool.
  const toggleLowStim = React.useCallback(() => {
    const next = toggleDimmed();
    if (next) trackLearnerEvent("regulation_selected", { tool: "low_stim" });
  }, [toggleDimmed]);

  const openTool = (id: RegulationToolId) => {
    if (id === "low_stim") {
      toggleLowStim();
      return;
    }
    setTool(id);
    trackLearnerEvent("regulation_selected", { tool: id });
  };

  const onReturn = () => {
    trackLearnerEvent("regulation_return", {
      bucket: learnerDurationBucket(Date.now() - openedAtRef.current),
    });
  };

  const active = tool;

  return (
    <main
      data-lowstim={lowStim ? "on" : "off"}
      data-low-stimulation={lowStim ? "true" : "false"}
      data-testid="regulation-hub"
      data-learner-reading-surface={readingVars["--learner-font-family"] ? "dyslexia" : "default"}
      aria-labelledby="calm-hub-title"
      className="relative isolate mx-auto max-w-[960px] px-5 pb-16 pt-2 sm:px-8"
      style={readingSurfaceStyle(readingVars) as React.CSSProperties}
    >
      {/* The page ground. Teal-50 is board 3b's default; low-stimulation swaps
          it for the --lowstim-page token and stills the decorative motion. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-teal-50"
        style={lowStim ? { background: "var(--lowstim-page)" } : undefined}
      />
      <style>{`[data-lowstim="on"] *{animation:none!important}`}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {active ? (
          <button
            type="button"
            onClick={() => setTool(null)}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-input border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ChevronLeft className="size-4" aria-hidden /> {t("hub.title")}
          </button>
        ) : (
          <Link
            href="/learner"
            className="inline-flex min-h-12 items-center gap-1.5 rounded-input border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ChevronLeft className="size-4" aria-hidden /> {t("hub.home")}
          </Link>
        )}

        <button
          type="button"
          onClick={toggleLowStim}
          aria-pressed={lowStim}
          data-testid="lowstim-chip"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-input border border-subtle bg-white px-5 py-2.5 text-sm font-bold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <LearnerUiIcon name="moon" className="size-4" />
          {lowStim ? t("hub.lowStimOn") : t("hub.lowStimOff")}
        </button>
      </div>

      <header className="mb-6 border-b border-subtle pb-6">
      <h1 id="calm-hub-title" className="mt-6 font-heading text-2xl font-bold text-ink">
        {t("hub.title")}{" "}
        <LearnerUiIcon name="waves" className="ml-1 inline size-5 align-text-bottom" />
      </h1>
      <p className="mt-1.5 text-base font-semibold text-muted">
        {backHref ? t("hub.subtitleSaved") : t("hub.subtitle")}
      </p>
      </header>
      {offline ? (
        <p data-testid="calm-offline" className="mt-2 text-sm font-bold text-muted">
          {t("hub.offline")}
        </p>
      ) : null}

      <div className="mt-6">
        {active === null ? (
          <div className="grid grid-cols-1 gap-3 min-[375px]:grid-cols-2 sm:grid-cols-3" role="group" aria-label={t("hub.toolsAria")}>
            {tools.map((entry) => (
              <CalmToolCard
                key={entry.id}
                entry={entry}
                label={t(entry.labelKey)}
                subLabel={t(entry.subKey)}
                lowStim={lowStim}
                onSelect={() => openTool(entry.id)}
              />
            ))}
          </div>
        ) : (
          <ActiveTool
            id={active}
            learnerId={learnerId}
            lowStim={lowStim}
            onToggleLowStim={toggleLowStim}
            onDone={() => setTool(null)}
          />
        )}
      </div>

      {/* The way back. No countdown, no timer, never disabled, in every state. */}
      <footer className="mt-9 flex flex-col items-center gap-3 rounded-lg border border-subtle bg-white/70 px-5 py-6 text-center">
        <img src="/assets/cloud-coach/icon.svg" alt="" aria-hidden className="h-11 w-auto" />
        <p className="text-base font-semibold text-muted">{t("return")}</p>
        <Link
          href={backHref ?? "/learner"}
          onClick={onReturn}
          data-testid="calm-return-cta"
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-primary px-9 py-3 font-heading text-lg font-semibold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {backHref ? t("hub.returnLesson") : t("hub.returnHome")}
          <span aria-hidden>→</span>
        </Link>
      </footer>
    </main>
  );
}

function CalmToolCard({
  entry,
  label,
  subLabel,
  lowStim,
  onSelect,
}: {
  entry: RegulationTool;
  label: string;
  subLabel: string;
  lowStim: boolean;
  onSelect: () => void;
}) {
  const access = useLearnerAccessTarget(`calm-tool-${entry.id}`, label, onSelect, true);
  return (
    <button
      ref={access.ref}
      type="button"
      data-tool={entry.id}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      data-dwell-active={access.isDwelling ? "true" : undefined}
      aria-pressed={entry.id === "low_stim" ? lowStim : undefined}
      onClick={onSelect}
      className={`flex min-h-[110px] flex-col items-center justify-center gap-1 rounded-lg border border-subtle bg-white px-2.5 py-3 text-center hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-[128px]${
        access.isHighlighted ? " ring-[3px] ring-primary ring-offset-2" : ""
      }`}
    >
      <LearnerUiIcon name={entry.icon} className="size-6" />
      <span className="text-base font-bold text-ink">{label}</span>
      <span className="text-xs font-semibold leading-snug text-muted">{subLabel}</span>
    </button>
  );
}

/** Renders the chosen tool. One switch, so a new tool has exactly one home. */
function ActiveTool({
  id,
  learnerId,
  lowStim,
  onToggleLowStim,
  onDone,
}: {
  id: RegulationToolId;
  learnerId: string;
  lowStim: boolean;
  onToggleLowStim: () => void;
  onDone: () => void;
}) {
  switch (id) {
    case "breathe":
      return <Breathe onDone={onDone} />;
    case "quiet_timer":
      return <QuietTimer onDone={onDone} />;
    case "grounding":
      return <Grounding onDone={onDone} />;
    case "move":
      return <Move onDone={onDone} />;
    case "stretch":
      return <Stretch onDone={onDone} />;
    case "calm_audio":
      return <CalmAudio onDone={onDone} />;
    case "low_stim":
      return <LowStim lowStim={lowStim} onToggle={onToggleLowStim} onDone={onDone} />;
    case "aac_need":
      return <AacNeedBoard learnerId={learnerId} onDone={onDone} />;
    case "get_my_adult":
      return <GetMyAdult learnerId={learnerId} onDone={onDone} />;
    default:
      return null;
  }
}
