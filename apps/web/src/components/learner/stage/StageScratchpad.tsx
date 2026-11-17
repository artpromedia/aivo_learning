"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { appendStroke, EMPTY_INK, undoInk, type InkDraft, type InputMode } from "@aivo/stage-runtime/learner";
import { StageInkLayer } from "./StageInkLayer";
import { StageAction } from "./StageAction";
import type { StagePreferences } from "../../../../../../packages/stage-ui/src/learner-stage-types";
import styles from "./SpatialWorkspace.module.css";

/** Kept mounted for this authorized problem. Never reads legacy/unscoped storage. */
export function StageScratchpad({ open, onClose, preferences }: { open: boolean; onClose(): void; preferences?: Pick<StagePreferences, "theme" | "band" | "dir" | "reducedMotion"> }) {
  const t = useTranslations("learnerStageCanvas");
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [ink, setInk] = React.useState<InkDraft>(EMPTY_INK);
  const [mode, setMode] = React.useState<InputMode>("finger");
  const [note, setNote] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);
  const [limited, setLimited] = React.useState(false);
  const [drawing, setDrawing] = React.useState(false);
  const source = React.useRef<HTMLElement | null>(null);
  const latestClose = React.useRef(onClose); latestClose.current = onClose;
  React.useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    source.current = document.activeElement as HTMLElement;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); requestAnimationFrame(() => { const target = source.current?.isConnected && source.current !== document.body ? source.current : document.getElementById("stage-action-help"); target?.focus(); }); };
  }, [open]);
  const clear = () => { setInk(EMPTY_INK); setNote(""); setConfirm(false); };
  return <dialog ref={dialog} data-learner-stage data-theme={preferences?.theme ?? "light"} data-band={preferences?.band ?? "middle"} data-reduced-motion={preferences?.reducedMotion} dir={preferences?.dir} className={styles.scratch} aria-busy={drawing} aria-label={t("scratchpad")} onCancel={(e) => { e.preventDefault(); latestClose.current(); }}>
    <h2>{t("scratchpad")}</h2><p>{t("separate")}</p>
    <div className={styles.toolbar}>
      <StageAction actionId="scratch-undo" label={t("undo")} disabled={!ink.strokes.length} onPress={() => setInk((d) => undoInk(d))}>{t("undo")}</StageAction>
      <StageAction actionId="scratch-mode" label={t(mode === "pen" ? "finger" : "pen")} onPress={() => setMode(mode === "pen" ? "finger" : "pen")}>{t(mode === "pen" ? "finger" : "pen")}</StageAction>
      <StageAction actionId="scratch-done" label={t("done")} onPress={onClose}>{t("done")}</StageAction>
    </div>
    <div className={styles.scene}><StageInkLayer draft={ink} mode={mode} enabled={open} label={t("ink")} onStart={() => setDrawing(true)} onEnd={(_id, stroke) => { setDrawing(false); if (stroke) setInk((draft) => { const result = appendStroke(draft, stroke); setLimited(result.limited); return result.draft; }); }} /></div>
    <label className={styles.note}>{t("notes")}<textarea value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} /></label>
    <StageAction actionId="scratch-clear" label={t("clear")} onPress={() => ink.strokes.length > 1 || note ? setConfirm(true) : clear()}>{t("clear")}</StageAction>
    {confirm && <div role="group" aria-label={t("clearConfirm")}><p>{t("clearConfirm")}</p><StageAction actionId="scratch-clear-confirm" label={t("clear")} onPress={clear}>{t("clear")}</StageAction><StageAction actionId="scratch-clear-cancel" label={t("keep")} onPress={() => setConfirm(false)}>{t("keep")}</StageAction></div>}
    <p role="status">{t(limited ? "limited" : "localOnly")}</p>
  </dialog>;
}
