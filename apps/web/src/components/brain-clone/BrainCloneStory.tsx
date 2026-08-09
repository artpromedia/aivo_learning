"use client";

/**
 * BrainCloneStory — the 39-second parent trust film ("Brain Clone Story.dc.html", 6 authored
 * scenes, `{"mode":"loop"}`), rebuilt as React + CSS animation.
 *
 * What it is: an EXPLANATORY, silent, captioned film that loops. It answers "how is my child's
 * Learning Brain built?" — warm-up signals, the labeled profile, every tutor reading the one
 * brain, your approval gate, your correction, and the provenance promise.
 *
 * What it is NOT — and the guards that keep it that way:
 *   • not a progress meter. Nothing here reads or implies backend state, and no percentage is
 *     rendered anywhere (`BrainCloneStory.test.tsx` scans the DOM for one). Model progress lives
 *     in `BrainCloneWatch`, which is driven by the durable status; this film is a separate,
 *     stateless explainer that sits next to it.
 *   • not a fixture. The tutor ring is the real registry (`STORY_TUTORS` ← `listTutorShells()`),
 *     and the two numbers the comp hardcoded ("6 conclusions", "revision 4") are optional props:
 *     supplied → the film shows the learner's real values; absent → number-free copy. The film
 *     never invents either.
 *
 * Accessibility: the stage is decorative (`aria-hidden`) — the caption is a live region while the
 * first loop plays, and the whole film is available as a static, scene-by-scene storyboard, which
 * is what renders under `prefers-reduced-motion: reduce` (the surface convention — see
 * `BrainCloneWatch`, which reveals its full storyboard instead of animating).
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import { Clapperboard, FileText, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import {
  CARD_IN_DELAY,
  CARD_IN_DURATION,
  CARD_OUT_DELAY,
  CARD_OUT_DURATION,
  COLORS,
  CORRECTED_NODE_INDEX,
  CUE,
  CX,
  CY,
  FIX_CHECKING_AT,
  FIX_DELAY,
  FIX_DURATION,
  FIX_ORIGIN_X,
  FIX_ORIGIN_Y,
  FIX_UPDATED_AT,
  LINK_DURATION,
  LINK_INNER_R,
  NODE_DURATION,
  NODE_R,
  OUT_DELAY,
  OUT_DURATION,
  PROVENANCE_CHIPS,
  PROVENANCE_DURATION,
  RING_R,
  RING_TURN_SECONDS,
  SIGNAL_DURATION,
  SIGNAL_END_X,
  SIGNAL_END_Y,
  STAGE_H,
  STAGE_W,
  STAMP_DELAY,
  STAMP_DURATION,
  STORY_NODES,
  STORY_SCENES,
  STORY_SIGNALS,
  STORY_TOTAL_SECONDS,
  STORY_TUTORS,
  STORY_TUTOR_COUNT,
  TUTOR_DURATION,
  linkDelay,
  nodeDelay,
  pct,
  provenanceDelay,
  ringPoint,
  signalDelay,
  tutorDelay,
  u,
} from "./brain-clone-story";

/** Mirrors the hook in `BrainCloneWatch` — the surface's reduced-motion convention. */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/* ------------------------------------------------------------------------------------------------
 * Stylesheet — a direct transliteration of the comp's per-element cues. Every timing constant comes
 * from `brain-clone-story.ts`, so the film and the storyboard can never disagree about the timeline.
 * ---------------------------------------------------------------------------------------------- */

const POP = "cubic-bezier(.34,1.56,.64,1)"; // easeOutBack
const GLIDE = "cubic-bezier(.65,0,.35,1)"; // easeInOutCubic
const RISE = "cubic-bezier(.33,1,.68,1)"; // easeOutCubic

const STORY_CSS = `
.bcs-stage{position:relative;container-type:inline-size;aspect-ratio:${STAGE_W}/${STAGE_H};overflow:hidden;border-radius:14px;background:radial-gradient(93.75% 97.22% at 50% 38%,#2E1065 0%,#1E1B4B 55%,#0B0620 100%);}
.bcs-stage[data-playing="false"],.bcs-stage[data-playing="false"] *{animation-play-state:paused;}
.bcs-layer{position:absolute;inset:0;animation:bcs-out ${OUT_DURATION}s linear both;animation-delay:${OUT_DELAY}s;}
@keyframes bcs-out{from{opacity:1}to{opacity:0}}
@keyframes bcs-pop{from{opacity:0;transform:scale(0)}to{opacity:1;transform:scale(1)}}
.bcs-glow{position:absolute;border-radius:999px;filter:blur(${u(90)});}
.bcs-links{position:absolute;inset:0;width:100%;height:100%;color:${COLORS.violet};}
.bcs-link{stroke:currentColor;stroke-width:3;stroke-linecap:round;opacity:.75;stroke-dasharray:1;animation:bcs-draw ${LINK_DURATION}s ${GLIDE} both;}
@keyframes bcs-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.bcs-link-fixed{animation:bcs-fix-color ${STORY_TOTAL_SECONDS}s steps(1,end) both;}
@keyframes bcs-fix-color{0%{color:${COLORS.violet}}${pct(FIX_CHECKING_AT)}{color:${COLORS.amber}}${pct(FIX_UPDATED_AT)}{color:${COLORS.emerald}}100%{color:${COLORS.emerald}}}
.bcs-brain{position:absolute;border-radius:999px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#A78BFA,${COLORS.violet} 60%,#5B21B6);box-shadow:0 0 ${u(90)} rgba(124,58,237,.55),inset 0 ${u(-10)} ${u(30)} rgba(0,0,0,.25);animation:bcs-breathe 4s ease-in-out infinite;}
@keyframes bcs-breathe{0%,100%{transform:scale(1)}25%{transform:scale(1.025)}75%{transform:scale(.975)}}
.bcs-brain-label{position:absolute;text-align:center;color:#fff;font-weight:600;opacity:.92;}
.bcs-signal{position:absolute;animation:bcs-fly ${SIGNAL_DURATION}s ${GLIDE} both;}
@keyframes bcs-fly{from{transform:translate(var(--bcs-dx),var(--bcs-dy))}to{transform:none}}
.bcs-signal-chip{display:block;background:rgba(255,255,255,.92);color:#1E1B4B;font-weight:800;border-radius:999px;white-space:nowrap;box-shadow:0 ${u(10)} ${u(30)} rgba(0,0,0,.3);animation:bcs-absorb ${SIGNAL_DURATION}s linear both;}
@keyframes bcs-absorb{0%{opacity:0;transform:scale(1)}12%{opacity:1}70%{transform:scale(1)}78%{opacity:1}100%{opacity:0;transform:scale(.55)}}
.bcs-node{position:absolute;text-align:center;animation:bcs-pop ${NODE_DURATION}s ${POP} both;}
.bcs-node-pill{display:inline-block;background:${COLORS.violet};color:#fff;font-weight:800;border-radius:999px;white-space:nowrap;box-shadow:0 ${u(8)} ${u(24)} rgba(0,0,0,.35);}
.bcs-node-pill-fixed{animation:bcs-fix-bg ${STORY_TOTAL_SECONDS}s steps(1,end) both;}
@keyframes bcs-fix-bg{0%{background-color:${COLORS.violet}}${pct(FIX_CHECKING_AT)}{background-color:${COLORS.amber}}${pct(FIX_UPDATED_AT)}{background-color:${COLORS.emerald}}100%{background-color:${COLORS.emerald}}}
.bcs-flag{position:absolute;left:0;right:0;top:100%;font-weight:800;}
.bcs-flag-checking{color:#FDE68A;animation:bcs-flag-checking ${STORY_TOTAL_SECONDS}s steps(1,end) both;}
@keyframes bcs-flag-checking{0%{opacity:0}${pct(FIX_CHECKING_AT)}{opacity:1}${pct(FIX_UPDATED_AT)}{opacity:0}100%{opacity:0}}
.bcs-flag-updated{color:#A7F3D0;animation:bcs-flag-updated ${STORY_TOTAL_SECONDS}s steps(1,end) both;}
@keyframes bcs-flag-updated{0%{opacity:0}${pct(FIX_UPDATED_AT)}{opacity:1}100%{opacity:1}}
.bcs-ring{position:absolute;inset:0;transform-origin:50% ${Number(((CY / STAGE_H) * 100).toFixed(4))}%;animation:bcs-spin ${RING_TURN_SECONDS}s linear both;}
@keyframes bcs-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.bcs-dot{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:999px;border-style:solid;border-width:2px;background:rgba(255,255,255,.10);animation:bcs-pop ${TUTOR_DURATION}s ${POP} both;}
.bcs-dot-face{display:block;animation:bcs-spin-rev ${RING_TURN_SECONDS}s linear both;}
@keyframes bcs-spin-rev{from{transform:rotate(0)}to{transform:rotate(-360deg)}}
.bcs-card-out{position:absolute;animation:bcs-card-out ${CARD_OUT_DURATION}s linear both;animation-delay:${CARD_OUT_DELAY}s;}
@keyframes bcs-card-out{from{opacity:1}to{opacity:0}}
.bcs-card{background:rgba(255,255,255,.95);box-shadow:0 ${u(24)} ${u(60)} rgba(0,0,0,.4);animation:bcs-rise ${CARD_IN_DURATION}s ${RISE} both;animation-delay:${CARD_IN_DELAY}s;}
@keyframes bcs-rise{from{opacity:0;transform:translateY(${u(40)})}to{opacity:1;transform:none}}
.bcs-card-title{color:#0F172A;font-weight:600;}
.bcs-card-sub{color:#64748B;font-weight:700;}
.bcs-card-stamp{display:inline-block;background:#ECFDF5;border:2px solid ${COLORS.emerald};color:#047857;font-weight:800;border-radius:999px;animation:bcs-pop ${STAMP_DURATION}s ${POP} both;animation-delay:${STAMP_DELAY}s;}
.bcs-fix{position:absolute;background:${COLORS.amber};color:#422006;font-weight:800;border-radius:999px;white-space:nowrap;box-shadow:0 ${u(10)} ${u(30)} rgba(0,0,0,.35);animation:bcs-fix ${FIX_DURATION}s ${GLIDE} both;animation-delay:${FIX_DELAY}s;}
@keyframes bcs-fix{0%{opacity:0;transform:translate(var(--bcs-dx),var(--bcs-dy))}18%{opacity:1;transform:translate(var(--bcs-dx),var(--bcs-dy))}87%{opacity:1}100%{opacity:0;transform:none}}
.bcs-prov{position:absolute;left:0;right:0;display:flex;flex-wrap:wrap;justify-content:center;}
.bcs-prov-chip{background:rgba(255,255,255,.10);border:1.5px solid rgba(255,255,255,.35);color:#fff;font-weight:800;border-radius:999px;white-space:nowrap;animation:bcs-pop ${PROVENANCE_DURATION}s ${POP} both;}
@media (prefers-reduced-motion:reduce){.bcs-stage,.bcs-stage *{animation:none;}}
`;

/* ------------------------------------------------------------------------------------------------
 * Component
 * ---------------------------------------------------------------------------------------------- */

export interface BrainCloneStoryProps {
  learnerFirstName: string;
  /**
   * Real number of evidenced conclusions in this learner's profile. Omit and the review card drops
   * the count rather than inventing the comp's "6".
   */
  conclusionCount?: number;
  /**
   * Real approved profile revision. Pass it only when the parent has actually approved it — omit
   * and the approval beat renders number-free rather than inventing the comp's "revision 4".
   */
  revision?: number;
  className?: string;
}

const NUMBER_STYLE = { fontVariantNumeric: "tabular-nums" } as const;

export function BrainCloneStory({
  learnerFirstName,
  conclusionCount,
  revision,
  className,
}: BrainCloneStoryProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  const name = learnerFirstName.trim() || t("fallbackName");
  const reducedMotion = usePrefersReducedMotion();

  const [playing, setPlaying] = React.useState(true);
  const [sceneIndex, setSceneIndex] = React.useState(0);
  const [cycle, setCycle] = React.useState(0);
  const [showText, setShowText] = React.useState(false);
  /** Milliseconds left in the current scene when the film was paused (keeps CSS and copy in step). */
  const remainingRef = React.useRef<number | null>(null);

  const running = playing && !reducedMotion;

  React.useEffect(() => {
    if (!running) return;
    const wait = remainingRef.current ?? STORY_SCENES[sceneIndex].duration * 1000;
    const startedAt = Date.now();
    const id = window.setTimeout(() => {
      remainingRef.current = null;
      if (sceneIndex === STORY_SCENES.length - 1) {
        setSceneIndex(0);
        setCycle((c) => c + 1); // remounting the stage restarts every CSS cue — this is the loop
      } else {
        setSceneIndex((i) => i + 1);
      }
    }, wait);
    return () => {
      window.clearTimeout(id);
      const left = wait - (Date.now() - startedAt);
      remainingRef.current = left > 0 ? left : null;
    };
  }, [running, sceneIndex, cycle]);

  const restart = () => {
    remainingRef.current = null;
    setSceneIndex(0);
    setCycle((c) => c + 1);
    setPlaying(true);
  };

  /* ---- copy ------------------------------------------------------------------------------- */

  const caption = (id: (typeof STORY_SCENES)[number]["id"]) =>
    t(`scenes.${id}.caption`, { name, count: STORY_TUTOR_COUNT });
  const sceneName = (id: (typeof STORY_SCENES)[number]["id"]) => t(`scenes.${id}.name`);
  const sceneDesc = (id: (typeof STORY_SCENES)[number]["id"]) =>
    t(`scenes.${id}.desc`, { count: STORY_TUTOR_COUNT });

  const reviewTitle = t("reviewCard.title", { name });
  const reviewSubtitle =
    typeof conclusionCount === "number" && conclusionCount > 0
      ? t("reviewCard.subtitle", { count: conclusionCount })
      : t("reviewCard.subtitleGeneric");
  const reviewStamp =
    typeof revision === "number"
      ? t("reviewCard.stamp", { revision })
      : t("reviewCard.stampGeneric");
  const provenanceText: Record<(typeof PROVENANCE_CHIPS)[number], string> = {
    approved:
      typeof revision === "number"
        ? t("provenance.approved", { revision })
        : t("provenance.approvedGeneric"),
    teachingOnly: t("provenance.teachingOnly"),
    labeled: t("provenance.labeled"),
  };

  /** The text alternative: every scene, with the on-stage detail spelled out. */
  const storyboard = STORY_SCENES.map((scene) => {
    const details: string[] =
      scene.id === "warmup"
        ? STORY_SIGNALS.map((s) => t(`signals.${s.id}`))
        : scene.id === "patterns"
          ? STORY_NODES.map((n) => t(`nodes.${n.id}`))
          : scene.id === "tutors"
            ? STORY_TUTORS.map((tutor) => tutor.name)
            : scene.id === "approval"
              ? [reviewTitle, reviewSubtitle, reviewStamp]
              : scene.id === "correction"
                ? [t("correction"), t("flags.checking"), t("flags.updated")]
                : PROVENANCE_CHIPS.map((id) => provenanceText[id]);
    return { ...scene, details };
  });

  const activeScene = STORY_SCENES[sceneIndex];
  const fixTarget = ringPoint(STORY_NODES[CORRECTED_NODE_INDEX].angle, NODE_R);
  const fixX = fixTarget.x - 60;
  const fixY = fixTarget.y + 10;

  return (
    <section
      aria-labelledby="bcs-heading"
      className={`overflow-hidden rounded-[18px] border border-subtle bg-card p-4 sm:p-5 ${className ?? ""}`}
      data-motion={reducedMotion ? "reduced" : "full"}
    >
      <style>{STORY_CSS}</style>

      <div className="flex flex-wrap items-center gap-2">
        <h3
          id="bcs-heading"
          className="text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-muted-faint"
        >
          {t("eyebrow", { name })}
        </h3>
        <span className="rounded-full border border-subtle bg-surface px-2.5 py-0.5 text-[11px] font-extrabold text-muted-strong">
          {t("badge")}
        </span>
      </div>

      {!reducedMotion && (
        // The stage is decorative: every word inside it is repeated in the caption below and in
        // the scene-by-scene storyboard, so assistive tech reads the story once, in order.
        <div
          key={cycle}
          className="bcs-stage mt-3"
          data-playing={playing ? "true" : "false"}
          data-scene={activeScene.id}
          aria-hidden="true"
        >
          <div className="bcs-layer">
            <div
              className="bcs-glow"
              style={{
                left: u(120),
                top: u(90),
                width: u(340),
                height: u(340),
                background: COLORS.violet,
                opacity: 0.16,
              }}
            />
            <div
              className="bcs-glow"
              style={{
                left: u(870),
                top: u(300),
                width: u(300),
                height: u(300),
                background: COLORS.cyan,
                opacity: 0.13,
              }}
            />

            {/* scene 2 — the profile's links, drawn out from the brain */}
            <svg className="bcs-links" viewBox="0 0 1280 720" focusable="false">
              {STORY_NODES.map((node, i) => {
                const inner = ringPoint(node.angle, LINK_INNER_R);
                const outer = ringPoint(node.angle, NODE_R);
                const line = (
                  <line
                    className="bcs-link"
                    x1={inner.x}
                    y1={inner.y}
                    x2={outer.x}
                    y2={outer.y}
                    pathLength={1}
                    style={{ animationDelay: `${linkDelay(i)}s` }}
                  />
                );
                // The corrected conclusion's link recolours with its label (violet → amber → emerald);
                // `color` inherits, so the group animates it without a second animation on the line.
                return i === CORRECTED_NODE_INDEX ? (
                  <g key={node.id} className="bcs-link-fixed">
                    {line}
                  </g>
                ) : (
                  <React.Fragment key={node.id}>{line}</React.Fragment>
                );
              })}
            </svg>

            {/* scene 3 — every tutor in the registry, around the one brain */}
            <div className="bcs-ring" style={{ animationDelay: `${CUE.tutors}s` }}>
              {STORY_TUTORS.map((tutor, i) => {
                const p = ringPoint(-90 + i * (360 / STORY_TUTOR_COUNT), RING_R);
                return (
                  <div
                    key={tutor.slug}
                    className="bcs-dot"
                    data-tutor={tutor.slug}
                    style={{
                      left: u(p.x - 21),
                      top: u(p.y - 21),
                      width: u(42),
                      height: u(42),
                      fontSize: u(19),
                      borderColor: tutor.color,
                      animationDelay: `${tutorDelay(i)}s`,
                    }}
                  >
                    <span
                      className="bcs-dot-face"
                      style={{ animationDelay: `${CUE.tutors}s` }}
                    >
                      {tutor.emoji}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* scene 2 — labeled conclusions */}
            {STORY_NODES.map((node, i) => {
              const p = ringPoint(node.angle, NODE_R);
              const corrected = i === CORRECTED_NODE_INDEX;
              return (
                <div
                  key={node.id}
                  className="bcs-node"
                  style={{
                    left: u(p.x - 58),
                    top: u(p.y - 19),
                    width: u(116),
                    animationDelay: `${nodeDelay(i)}s`,
                  }}
                >
                  <span
                    className={`bcs-node-pill${corrected ? " bcs-node-pill-fixed" : ""}`}
                    style={{ fontSize: u(15), padding: `${u(8)} ${u(14)}` }}
                  >
                    {t(`nodes.${node.id}`)}
                  </span>
                  {corrected && (
                    <>
                      <span
                        className="bcs-flag bcs-flag-checking"
                        style={{ fontSize: u(12.5), marginTop: u(5) }}
                      >
                        {t("flags.checking")}
                      </span>
                      <span
                        className="bcs-flag bcs-flag-updated"
                        style={{ fontSize: u(12.5), marginTop: u(5) }}
                      >
                        {t("flags.updated")}
                      </span>
                    </>
                  )}
                </div>
              );
            })}

            {/* scene 1 — baseline signals flying in and being absorbed */}
            {STORY_SIGNALS.map((signal, i) => (
              <div
                key={signal.id}
                className="bcs-signal"
                style={
                  {
                    left: u(SIGNAL_END_X),
                    top: u(SIGNAL_END_Y),
                    "--bcs-dx": u(signal.x0 - SIGNAL_END_X),
                    "--bcs-dy": u(signal.y0 - SIGNAL_END_Y),
                    animationDelay: `${signalDelay(i)}s`,
                  } as React.CSSProperties
                }
              >
                <span
                  className="bcs-signal-chip"
                  style={{
                    fontSize: u(16),
                    padding: `${u(10)} ${u(18)}`,
                    animationDelay: `${signalDelay(i)}s`,
                  }}
                >
                  {t(`signals.${signal.id}`)}
                </span>
              </div>
            ))}

            {/* the one brain */}
            <div
              className="bcs-brain"
              style={{
                left: u(CX - 78),
                top: u(CY - 78),
                width: u(156),
                height: u(156),
                fontSize: u(64),
              }}
            >
              🧠
            </div>
            <div
              className="bcs-brain-label font-heading"
              style={{ left: u(CX - 200), top: u(CY + 96), width: u(400), fontSize: u(22) }}
            >
              {t("brainLabel", { name })}
            </div>

            {/* scene 4 — the review + approval gate */}
            <div className="bcs-card-out" style={{ left: u(84), top: u(470), width: u(380) }}>
              <div
                className="bcs-card"
                style={{ padding: `${u(20)} ${u(24)}`, borderRadius: u(24) }}
              >
                <div className="bcs-card-title font-heading" style={{ fontSize: u(20) }}>
                  {reviewTitle}
                </div>
                <div
                  className="bcs-card-sub"
                  style={{ fontSize: u(14.5), marginTop: u(4), ...NUMBER_STYLE }}
                >
                  {reviewSubtitle}
                </div>
                <div
                  className="bcs-card-stamp"
                  style={{
                    fontSize: u(15),
                    marginTop: u(12),
                    padding: `${u(9)} ${u(16)}`,
                    ...NUMBER_STYLE,
                  }}
                >
                  {reviewStamp}
                </div>
              </div>
            </div>

            {/* scene 5 — the parent's correction lands on the conclusion it fixes */}
            <div
              className="bcs-fix"
              style={
                {
                  left: u(fixX),
                  top: u(fixY),
                  fontSize: u(15),
                  padding: `${u(9)} ${u(16)}`,
                  "--bcs-dx": u(FIX_ORIGIN_X - fixX),
                  "--bcs-dy": u(FIX_ORIGIN_Y - fixY),
                } as React.CSSProperties
              }
            >
              {t("correction")}
            </div>

            {/* scene 6 — provenance */}
            <div className="bcs-prov" style={{ top: u(486), gap: u(12) }}>
              {PROVENANCE_CHIPS.map((id, i) => (
                <span
                  key={id}
                  className="bcs-prov-chip"
                  style={{
                    fontSize: u(15.5),
                    padding: `${u(10)} ${u(18)}`,
                    animationDelay: `${provenanceDelay(i)}s`,
                    ...NUMBER_STYLE,
                  }}
                >
                  {provenanceText[id]}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {!reducedMotion && (
        <p
          className="mt-3 text-[14px] font-bold leading-relaxed text-ink"
          // Announce the story once, while the first loop plays. A looping film must not keep
          // re-announcing itself to a screen-reader user forever.
          aria-live={cycle === 0 && playing ? "polite" : "off"}
          aria-atomic="true"
          data-testid="bcs-caption"
        >
          <span className="sr-only">
            {t("sceneAnnounce", {
              index: sceneIndex + 1,
              total: STORY_SCENES.length,
              scene: sceneName(activeScene.id),
            })}{" "}
          </span>
          {caption(activeScene.id)}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!reducedMotion && (
          <>
            <Button
              size="sm"
              shape="rounded"
              variant="ghost"
              aria-pressed={!playing}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? (
                <Pause className="size-4" aria-hidden />
              ) : (
                <Play className="size-4" aria-hidden />
              )}
              <span className="ml-1">{playing ? t("pause") : t("play")}</span>
            </Button>
            <Button size="sm" shape="rounded" variant="ghost" onClick={restart}>
              <RotateCcw className="size-4" aria-hidden />
              <span className="ml-1">{t("restart")}</span>
            </Button>
          </>
        )}
        {!reducedMotion && (
          <Button
            size="sm"
            shape="rounded"
            variant="ghost"
            aria-pressed={showText}
            onClick={() => setShowText((s) => !s)}
          >
            <FileText className="size-4" aria-hidden />
            <span className="ml-1">{showText ? t("hideText") : t("showText")}</span>
          </Button>
        )}
      </div>

      {(reducedMotion || showText) && (
        <div className="mt-3" data-testid="bcs-storyboard">
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">
            {t("storyboardTitle")}
          </div>
          <ol className="mt-2 flex flex-col gap-2">
            {storyboard.map((scene, i) => (
              <li
                key={scene.id}
                className="rounded-[12px] border border-subtle bg-surface px-3 py-2.5"
                data-scene={scene.id}
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-extrabold text-primary-dark">
                    {i + 1}
                  </span>
                  <span className="text-[13px] font-extrabold text-ink">
                    {sceneName(scene.id)}
                  </span>
                  <span className="ml-auto text-[11.5px] font-bold text-muted-faint">
                    {t("sceneSeconds", { seconds: scene.duration })}
                  </span>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-strong">
                  {caption(scene.id)}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">{sceneDesc(scene.id)}</p>
                <p className="mt-1 text-[12.5px] text-muted-faint">{scene.details.join(" · ")}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{t("footnote")}</p>
    </section>
  );
}

/**
 * The optional "Watch how it works · 39s" affordance for the parent console. Collapsed by default —
 * the film never competes with the profile it explains, and it only starts once a parent asks.
 */
export function BrainCloneStoryDisclosure(props: BrainCloneStoryProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  const [open, setOpen] = React.useState(false);
  const { className, ...storyProps } = props;

  return (
    <div className={className}>
      <Button
        size="sm"
        shape="rounded"
        variant="ghost"
        aria-expanded={open}
        aria-controls={open ? "bcs-panel" : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Clapperboard className="size-4" aria-hidden />
        <span className="ml-1">{open ? t("hide") : t("watch")}</span>
      </Button>
      {open && (
        <div id="bcs-panel" className="mt-3">
          <BrainCloneStory {...storyProps} />
        </div>
      )}
    </div>
  );
}

export default BrainCloneStory;
