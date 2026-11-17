"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { contentTransform, createGestureArbiter, dragActivated, normalizedPoint, releaseSpringRemainder, replaySpatial, snapTarget, SPATIAL_MOTION, type LearnerStageRenderContext, type SpatialScene } from "@aivo/stage-runtime/learner";
import { useSpatialWorkspace } from "@/lib/lesson-shell/useSpatialWorkspace";
import { StageInkLayer } from "./StageInkLayer";
import { StageAction } from "./StageAction";
import { bindPointerInput } from "./pointerInput";
import styles from "./SpatialWorkspace.module.css";

export function SpatialWorkspace({ context, scene }: { context: LearnerStageRenderContext; scene: SpatialScene }) {
  const t = useTranslations("learnerStageCanvas");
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
  const geometry = { left: bounds.left - (workRef.current?.getBoundingClientRect().left ?? bounds.left), top: bounds.top - (workRef.current?.getBoundingClientRect().top ?? bounds.top), width: bounds.width, height: bounds.height };
  return <section className={styles.workspace} data-testid="spatial-workspace" data-kind={scene.representation} data-revision={context.state.snapshot!.ref.revision} data-selecting={Boolean(work.selected)} data-view={view} aria-label={scene.name} onKeyDown={keys}>
    <div className={styles.tabs} role="group" aria-label={t("views")}>
      <StageAction actionId="canvas-work" label={t("work")} selected={view === "work"} onPress={() => setView("work")}>{t("work")}</StageAction>
      <StageAction actionId="canvas-answer" label={t("answer")} selected={view === "answer"} onPress={() => { setView("answer"); requestAnimationFrame(() => responseRef.current?.focus()); }}>{t("answer")}</StageAction>
    </div>
    <div className={styles.toolbar} role="toolbar" aria-label={t("tools")}>
      <StageAction actionId="canvas-undo" label={t("undo")} disabled={!work.canUndo || !work.enabled} onPress={work.undo}>{t("undo")}</StageAction>
      <StageAction actionId="canvas-mode" label={t(work.writing ? "moveMode" : "writeMode")} selected={work.writing} disabled={!work.enabled} onPress={() => { selectedSource.current = document.activeElement as HTMLButtonElement; work.setWriting(!work.writing); }}>{t(work.writing ? "moveMode" : "writeMode")}</StageAction>
      <StageAction actionId="canvas-done" label={t("done")} disabled={!work.enabled} onPress={() => { work.done(); closeWriting(); }}>{t("done")}</StageAction>
    </div>
    <div className={styles.layout}>
      <div className={styles.workColumn}>
        <p className={styles.description}>{scene.description}</p>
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
          {scene.answer.format === "number" && <div className={styles.keypad} role="group" aria-label={t("numberPad")}>{["1", "2", "3", "4", "5", "6", "7", "8", "9", "−", "0", "."].map((key) => <button key={key} type="button" data-action-id={`canvas-key-${key === "−" ? "minus" : key === "." ? "decimal" : key}`} disabled={!work.enabled} onClick={() => work.setEntry((v) => (v + (key === "−" ? "-" : key)).slice(0, scene.answer!.maxLength))}>{key}</button>)}<button type="button" data-action-id="canvas-key-delete" aria-label={t("delete")} onClick={() => work.setEntry((v) => v.slice(0, -1))}>⌫</button></div>}
          <p>{t("doneThenCheck")}</p></>}
        <p>{t("recognitionUnavailable")}</p>
        <StageAction actionId="canvas-keep-writing" label={t("keepWriting")} onPress={() => { work.setWriting(true); setView("work"); }}>{t("keepWriting")}</StageAction>
      </aside>
    </div>
    <p role="status" aria-live="polite" aria-atomic="true" className={styles.status} data-operation-id={work.placement?.id}>{work.status === "placed" && work.placement ? t("placed", { object: work.placement.object, target: work.placement.target }) : t(work.status)}</p>
  </section>;
}
