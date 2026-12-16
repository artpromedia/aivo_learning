"use client";
import * as React from "react";
import { useMessages, useTranslations } from "next-intl";
import { DEFAULT_MATH_KEYPAD_LABELS, MathKeypad, applyMathKeypadKey, type MathKeypadLabels } from "@aivo/learner-ui";
import { contentTransform, createGestureArbiter, dragActivated, normalizedPoint, releaseSpringRemainder, replaySpatial, snapTarget, SPATIAL_MOTION, type LearnerStageRenderContext, type SpatialScene } from "@aivo/stage-runtime/learner";
import { useSpatialWorkspace } from "@/lib/lesson-shell/useSpatialWorkspace";
import { StageInkLayer } from "./StageInkLayer";
import { StageAction } from "./StageAction";
import { bindPointerInput } from "./pointerInput";
import styles from "./SpatialWorkspace.module.css";

export function SpatialWorkspace({ context, scene }: { context: LearnerStageRenderContext; scene: SpatialScene }) {
  const t = useTranslations("learnerStageCanvas");
  const messages = useMessages() as { learner?: { lesson?: { stage?: { mathKeypad?: Partial<MathKeypadLabels> } } } } | undefined;
  const keypadLabels = React.useMemo<Partial<MathKeypadLabels>>(
    () => ({
      ...DEFAULT_MATH_KEYPAD_LABELS,
      ...(messages?.learner?.lesson?.stage?.mathKeypad ?? {}),
      keypadLabel: t("numberPad"),
      backspace: t("delete"),
    }),
    [messages, t],
  );
  const work = useSpatialWorkspace(context, scene, () => crypto.randomUUID());
  const workRef = React.useRef<HTMLDivElement>(null);
  const targetRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const sources = React.useRef(new Map<string, HTMLButtonElement>());
  const controls = React.useRef<HTMLDetailsElement>(null);
  const latest = React.useRef(work); latest.current = work;
  const [bounds, setBounds] = React.useState({ left: 0, top: 0, width: 1280, height: 800 });
  const [view, setView] = React.useState<"work" | "answer">("work");
  const [clearPending, setClearPending] = React.useState(false);
  const [targetIndex, setTargetIndex] = React.useState(0);
  const positions = replaySpatial(scene, work.operations);
  const selectedSource = React.useRef<HTMLButtonElement | null>(null);
  const responseRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    const node = workRef.current!;
    const resize = () => { for (const source of sources.current.values()) source.style.translate = ""; setBounds(contentTransform(node.getBoundingClientRect())); };
    const observer = new ResizeObserver(resize); observer.observe(node); resize();
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    const disposers: Array<() => void> = [];
    const owner = createGestureArbiter();
    for (const object of scene.objects) {
      const source = sources.current.get(object.id)!;
      let start = { x: 0, y: 0 }, dragged = false, gesture = "", suppress = false;
      const adapter = bindPointerInput(source, {
        enabled: () => latest.current.enabled && !latest.current.writing,
        start(sample) { start = sample; dragged = false; gesture = crypto.randomUUID(); latest.current.start(gesture); return true; },
        frame(samples) { const end = samples.at(-1)!; dragged ||= dragActivated(start, end); if (dragged) source.style.translate = `${end.x - start.x}px ${end.y - start.y}px`; },
        end(sample, cancelled) {
          const released = source.getBoundingClientRect();
          source.style.translate = "";
          if (cancelled || !dragged) { latest.current.cancel(gesture); return; }
          suppress = true;
          const area = contentTransform(workRef.current!.getBoundingClientRect());
          // Snap against ACTUAL visible button bounds, including 56/64px minimum targets.
          const visible: SpatialScene = { ...scene, targets: scene.targets.map((target) => {
            const rect = targetRefs.current.get(target.id)!.getBoundingClientRect();
            const point = normalizedPoint(rect.left, rect.top, area);
            return { ...target, ...point, width: rect.width / area.width, height: rect.height / area.height };
          }) };
          const target = snapTarget(visible, object.id, normalizedPoint(sample.x, sample.y, area), area);
          if (target) latest.current.place(object.id, target.id, "drag", gesture);
          else { latest.current.cancel(gesture); latest.current.setStatus("invalid"); }
          if (!source.closest('[data-reduced-motion="true"]') && source.animate) requestAnimationFrame(() => {
            if (!source.isConnected) return;
            const anchor = source.getBoundingClientRect(), dx = released.left - anchor.left, dy = released.top - anchor.top;
            source.animate(Array.from({ length: 15 }, (_, i) => { const remaining = releaseSpringRemainder(i * SPATIAL_MOTION.releaseMaxMs / 14); return { translate: `${dx * remaining}px ${dy * remaining}px`, offset: i / 14 }; }), { duration: SPATIAL_MOTION.releaseMaxMs, easing: "linear" });
          });
        },
      }, owner);
      const click = (event: MouseEvent) => { if (suppress && event.detail > 0) { suppress = false; event.preventDefault(); event.stopImmediatePropagation(); } else suppress = false; };
      source.addEventListener("click", click, true);
      disposers.push(() => { adapter.dispose(); source.removeEventListener("click", click, true); });
    }
    return () => disposers.forEach((dispose) => dispose());
  }, [scene]);
  const closeWriting = () => { work.setWriting(false); selectedSource.current?.focus(); };
  const chooseTarget = (id: string, method: "keyboard" | "select-place" | "switch" = "select-place") => {
    if (!work.selected) return;
    const source = sources.current.get(work.selected); work.place(work.selected, id, method); source?.focus();
  };
  const keys = (event: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key) || !work.selected) return;
    event.preventDefault(); const next = (targetIndex + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : scene.targets.length - 1)) % scene.targets.length;
    setTargetIndex(next); targetRefs.current.get(scene.targets[next].id)?.focus();
  };
  const isFractionBar = scene.representation === "fraction-bar";
  const whole1Denom = scene.objects.find((o) => o.fraction)?.fraction?.denominator ?? 2;
  const whole2Denom = scene.targets.find((tgt) => tgt.fraction)?.fraction?.denominator ?? 4;
  const [alignWholes, setAlignWholes] = React.useState(false);
  const [whole1Placed, setWhole1Placed] = React.useState<number[]>(() => {
    const num = scene.objects.find((o) => o.fraction)?.fraction?.numerator ?? 0;
    return Array.from({ length: Math.min(num, whole1Denom) }, (_, i) => i);
  });
  const [whole2Placed, setWhole2Placed] = React.useState<number[]>([]);
  const toggleWholePiece = (whole: 1 | 2, partIndex: number) => {
    if (!work.enabled) return;
    if (whole === 1) {
      setWhole1Placed((cur) => (cur.includes(partIndex) ? cur.filter((x) => x !== partIndex) : [...cur, partIndex].sort((a, b) => a - b)));
    } else {
      setWhole2Placed((cur) => (cur.includes(partIndex) ? cur.filter((x) => x !== partIndex) : [...cur, partIndex].sort((a, b) => a - b)));
    }
  };
  const equalCoverage =
    whole1Placed.length > 0 &&
    whole2Placed.length > 0 &&
    whole1Placed.length * whole2Denom === whole2Placed.length * whole1Denom;
  const placedBoardSummary = scene.objects
    .map((obj) => {
      const pos = positions.get(obj.id);
      if (!pos?.targetId) return `${obj.label} at start`;
      const targetLabel = scene.targets.find((tgt) => tgt.id === pos.targetId)?.label ?? pos.targetId;
      return `${obj.label} on ${targetLabel}`;
    })
    .join("; ");
  const fractionSrSummary = isFractionBar
    ? `Whole 1: ${whole1Placed.length} of ${whole1Denom} equal parts placed (${whole1Placed.length}/${whole1Denom}). Whole 2: ${whole2Placed.length} of ${whole2Denom} equal parts placed (${whole2Placed.length}/${whole2Denom}). ${
        equalCoverage
          ? "Both wholes cover the same amount of the same-size whole."
          : "Place or revise pieces on both equal wholes to compare their lengths."
      } Board placements: ${placedBoardSummary}.`
    : "";
  const EXPLAIN_STARTERS = [
    "Both cover the same amount of the same-size whole.",
    "The parts are smaller, so it takes more pieces to make the same length.",
  ];
  const geometry = { left: bounds.left - (workRef.current?.getBoundingClientRect().left ?? bounds.left), top: bounds.top - (workRef.current?.getBoundingClientRect().top ?? bounds.top), width: bounds.width, height: bounds.height };
  return <section className={styles.workspace} data-testid="spatial-workspace" data-kind={scene.representation} data-revision={context.state.snapshot!.ref.revision} data-selecting={Boolean(work.selected)} data-view={view} data-aligned-wholes={isFractionBar ? String(alignWholes) : undefined} aria-label={scene.name} onKeyDown={keys}>
    <div className={styles.tabs} role="group" aria-label={t("views")}>
      <StageAction actionId="canvas-work" label={t("work")} selected={view === "work"} onPress={() => setView("work")}>{t("work")}</StageAction>
      <StageAction actionId="canvas-answer" label={t("answer")} selected={view === "answer"} onPress={() => { setView("answer"); requestAnimationFrame(() => responseRef.current?.focus()); }}>{t("answer")}</StageAction>
    </div>
    <div className={styles.toolbar} role="toolbar" aria-label={t("tools")}>
      <StageAction actionId="canvas-undo" label={t("undo")} disabled={!work.canUndo || !work.enabled} onPress={work.undo}>{t("undo")}</StageAction>
      <StageAction actionId="canvas-mode" label={t(work.writing ? "moveMode" : "writeMode")} selected={work.writing} disabled={!work.enabled} onPress={() => { selectedSource.current = document.activeElement as HTMLButtonElement; work.setWriting(!work.writing); }}>{t(work.writing ? "moveMode" : "writeMode")}</StageAction>
      {isFractionBar && (
        <StageAction actionId="canvas-align-wholes" label="Align two equal wholes" selected={alignWholes} disabled={!work.enabled} onPress={() => setAlignWholes((v) => !v)}>
          Align two equal wholes
        </StageAction>
      )}
      <StageAction actionId="canvas-done" label={t("done")} disabled={!work.enabled} onPress={() => { work.done(); closeWriting(); }}>{t("done")}</StageAction>
    </div>
    <div className={styles.layout}>
      <div className={styles.workColumn}>
        <p className={styles.description}>{scene.description}</p>
        {isFractionBar && alignWholes && (
          <div
            data-testid="aligned-wholes-panel"
            role="region"
            aria-label="Aligned equal wholes comparison"
            className="mb-3 rounded-lg border border-subtle bg-card p-3.5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-ink">
                Compare two equal wholes — click, tap, or press Enter/Space to place or revise pieces
              </p>
              <span className="text-xs font-bold text-muted">
                {whole1Placed.length}/{whole1Denom} vs {whole2Placed.length}/{whole2Denom}
              </span>
            </div>
            <div className="space-y-2.5">
              <div>
                <p className="mb-1 text-xs font-bold text-muted">
                  Whole 1 ({whole1Denom} equal parts · {whole1Placed.length}/{whole1Denom} placed)
                </p>
                <div role="group" aria-label={`Whole 1 divided into ${whole1Denom} equal parts`} className="flex w-full gap-1">
                  {Array.from({ length: whole1Denom }, (_, idx) => {
                    const placed = whole1Placed.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        data-testid={`aligned-whole-1-part-${idx}`}
                        aria-pressed={placed}
                        disabled={!work.enabled}
                        onClick={() => toggleWholePiece(1, idx)}
                        className="min-h-[44px] flex-1 rounded-sm border-2 text-xs font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
                        style={{
                          borderColor: placed ? "var(--stage-color-accent)" : "var(--border-default)",
                          background: placed ? "var(--stage-color-accent)" : "var(--aivo-surface)",
                          color: placed ? "var(--stage-color-onAccent)" : "var(--stage-color-ink)",
                        }}
                      >
                        1/{whole1Denom}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs font-bold text-muted">
                  Whole 2 ({whole2Denom} equal parts · {whole2Placed.length}/{whole2Denom} placed)
                </p>
                <div role="group" aria-label={`Whole 2 divided into ${whole2Denom} equal parts`} className="flex w-full gap-1">
                  {Array.from({ length: whole2Denom }, (_, idx) => {
                    const placed = whole2Placed.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        data-testid={`aligned-whole-2-part-${idx}`}
                        aria-pressed={placed}
                        disabled={!work.enabled}
                        onClick={() => toggleWholePiece(2, idx)}
                        className="min-h-[44px] flex-1 rounded-sm border-2 text-xs font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
                        style={{
                          borderColor: placed ? "var(--action-bg)" : "var(--border-default)",
                          background: placed ? "var(--action-bg)" : "var(--aivo-surface)",
                          color: placed ? "var(--action-fg)" : "var(--stage-color-ink)",
                        }}
                      >
                        1/{whole2Denom}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
        {isFractionBar && (
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="fraction-sr-summary"
            className="mb-2 rounded-md bg-surface px-3 py-2 text-xs font-semibold text-ink"
          >
            {fractionSrSummary}
          </p>
        )}
        <div ref={workRef} className={styles.scene} aria-label={t("work")}>
          <svg className={styles.model} viewBox="0 0 1280 800" role="img" aria-label={scene.description}>
            <text x="640" y="110" textAnchor="middle" fill="currentColor" fontSize="42">{scene.modelText}</text>
            {scene.representation === "prism_faces" && <g style={{ transformOrigin: "640px 300px", transform: `rotate(${work.rotation}deg)` }} fill="none" stroke="currentColor" strokeWidth="4"><path d="M550 220 L690 220 L760 170 L620 170 Z M550 220 V370 L690 370 V220 M690 370 L760 320 V170" /></g>}
            {scene.representation === "regrouping" && <path d="M426 160V720 M854 160V720" stroke="currentColor" strokeWidth="2" strokeDasharray="8 8" />}
          </svg>
          <div className={styles.geometry} style={geometry}>
            {scene.targets.map((target) => <button key={target.id} type="button" ref={(node) => { if (node) targetRefs.current.set(target.id, node); }} className={styles.target} data-action-id={`canvas-target-${target.id}`} style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%`, width: `${target.width * 100}%`, height: `${target.height * 100}%` }} disabled={!work.enabled || !work.selected || work.writing} aria-label={`${target.label}. ${target.description}`} onClick={(event) => chooseTarget(target.id, event.detail === 0 ? "keyboard" : "select-place")}><span>{target.label}</span></button>)}
            {scene.objects.map((object) => {
              const position = positions.get(object.id)!;
              return <button key={object.id} type="button" ref={(node) => { if (node) sources.current.set(object.id, node); }} className={styles.object} style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%` }} data-action-id={`canvas-object-${object.id}`} data-selected={work.selected === object.id} aria-pressed={work.selected === object.id} aria-label={`${object.label}. ${object.description}. ${position.targetId ? scene.targets.find((t) => t.id === position.targetId)!.label : t("home")}`} disabled={!work.enabled || work.writing} onClick={() => { selectedSource.current = sources.current.get(object.id)!; work.select(object.id); work.setStatus("chooseTarget"); }}>
                {object.fraction && <span className={styles.fraction} aria-hidden="true">{Array.from({ length: object.fraction.denominator }, (_, i) => <i key={i} data-filled={i < object.fraction!.numerator} />)}</span>}
                <span>{object.label}</span>
              </button>;
            })}
          </div>
          <StageInkLayer draft={work.ink} enabled={work.enabled && work.writing} mode={work.mode} label={t("ink")} onStart={work.start} onEnd={work.finishInk} />
        </div>
        <details ref={controls} className={styles.secondary}>
          <summary>{t("more")}</summary>
          <div className={styles.secondaryActions}>
            <StageAction actionId="canvas-input-mode" label={t(work.mode === "pen" ? "finger" : "pen")} onPress={() => work.setMode(work.mode === "pen" ? "finger" : "pen")}>{t(work.mode === "pen" ? "finger" : "pen")}</StageAction>
            {scene.representation === "prism_faces" && <StageAction actionId="canvas-rotate" label={t("rotate")} onPress={work.rotate}>{t("rotate")}</StageAction>}
            <StageAction actionId="canvas-step-target" label={t("stepTarget")} onPress={() => { const next = (targetIndex + 1) % scene.targets.length; setTargetIndex(next); targetRefs.current.get(scene.targets[next].id)?.focus(); }}>{t("stepTarget")}</StageAction>
            <StageAction actionId="canvas-switch-place" label={t("placeAt", { target: scene.targets[targetIndex].label })} disabled={!work.selected} onPress={() => chooseTarget(scene.targets[targetIndex].id, "switch")}>{t("placeAt", { target: scene.targets[targetIndex].label })}</StageAction>
            <StageAction actionId="canvas-clear" label={t("clear")} onPress={() => work.ink.strokes.length > 1 || work.note ? setClearPending(true) : work.clear()}>{t("clear")}</StageAction>
          </div>
          {clearPending && <div role="group" aria-label={t("clearConfirm")}><p>{t("clearConfirm")}</p><StageAction actionId="canvas-clear-confirm" label={t("clear")} onPress={() => { work.clear(); setClearPending(false); }}>{t("clear")}</StageAction><StageAction actionId="canvas-clear-cancel" label={t("keep")} onPress={() => setClearPending(false)}>{t("keep")}</StageAction></div>}
          <label className={styles.note}>{t("notes")}<textarea value={work.note} maxLength={2000} onChange={(e) => work.setNote(e.target.value)} /></label>
        </details>
      </div>
      <aside className={styles.answer} aria-label={t("answer")}>
        <h3>{t("answer")}</h3><p>{t("separate")}</p>
        {scene.answer && <><label htmlFor={`${scene.sceneId}-answer`}>{scene.answer.label}</label><input ref={responseRef} id={`${scene.sceneId}-answer`} inputMode={scene.answer.format === "number" ? "decimal" : "text"} maxLength={scene.answer.maxLength} value={work.entry} onChange={(event) => work.setEntry(event.target.value)} disabled={!work.enabled} />
          {scene.answer.format === "number" && (
            <MathKeypad
              audience="learner"
              disabled={!work.enabled}
              capabilities={{ fractions: false, parentheses: false }}
              actionIdPrefix="canvas-key"
              labels={keypadLabels}
              testId="spatial-math-keypad"
              onKey={(key) =>
                work.setEntry((v) =>
                  applyMathKeypadKey(v, key, { maxLength: scene.answer!.maxLength }),
                )
              }
            />
          )}
          <p>{t("doneThenCheck")}</p></>}
        {isFractionBar && (
          <div data-testid="fraction-explain-section" className="mt-3 rounded-md border border-subtle bg-surface p-3">
            <label htmlFor={`${scene.sceneId}-explain`} className="block text-xs font-extrabold text-ink">
              Explain or show why they are equal
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Explanation starters">
              {EXPLAIN_STARTERS.map((starter, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={!work.enabled}
                  data-testid={`fraction-explain-starter-${idx}`}
                  onClick={() => work.setNote(work.note ? `${work.note} ${starter}` : starter)}
                  className="min-h-[36px] rounded-sm border border-subtle bg-card px-2.5 py-1 text-left text-xs font-semibold text-ink hover:border-action"
                >
                  {starter}
                </button>
              ))}
            </div>
            <textarea
              id={`${scene.sceneId}-explain`}
              data-testid="fraction-explain-input"
              rows={2}
              maxLength={2000}
              disabled={!work.enabled}
              value={work.note}
              onChange={(e) => work.setNote(e.target.value)}
              placeholder="Explain in your own words why these two fractions are equal..."
              className="mt-2 w-full rounded-sm border border-subtle bg-card p-2 text-xs text-ink"
            />
          </div>
        )}
        <p>{t("recognitionUnavailable")}</p>
        <StageAction actionId="canvas-keep-writing" label={t("keepWriting")} onPress={() => { work.setWriting(true); setView("work"); }}>{t("keepWriting")}</StageAction>
      </aside>
    </div>
    <p role="status" aria-live="polite" aria-atomic="true" className={styles.status} data-operation-id={work.placement?.id}>{work.status === "placed" && work.placement ? t("placed", { object: work.placement.object, target: work.placement.target }) : t(work.status)}</p>
  </section>;
}
