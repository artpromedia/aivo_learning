"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { describeSequenceTrayState, sequenceTrayReducer, createSequenceTrayState, isRtlLang } from "@aivo/lesson-shell/client";
import { primaryButtonStyle, tileStyle } from "../kit/kitStyles";
import type { SupportLadder } from "../band/useSupportLadder";

export interface LiteracyProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  register: AgeBand;
  singleSwitch?: boolean;
  prefersReducedMotion?: boolean;
}

export function Compose({ scene, awaitingNext, ladder, register, singleSwitch }: LiteracyProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const tFn = (key: string, values?: Record<string, string | number>) => t(key, values);
  const activity = scene.bandActivity?.kind === "compose" ? scene.bandActivity : null;
  const tokens = activity?.tokens ?? [];
  const [tray, dispatch] = React.useReducer(
    sequenceTrayReducer,
    tokens.map((token) => token.id),
    createSequenceTrayState,
  );
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [draft, setDraft] = React.useState("");
  const [triedOrder, setTriedOrder] = React.useState<string[]>([]);
  const [triedAssignments, setTriedAssignments] = React.useState<Record<string, string>>({});
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const [scanIndex, setScanIndex] = React.useState(0);
  const hostLandingMessage = ladder.hostLanding?.message;
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const locked = ladder.resolved || awaitingNext || ladder.pending;

  React.useEffect(() => {
    if (hostLandingMessage) setStatus(hostLandingMessage);
  }, [hostLandingMessage, hostLandingSeq]);

  if (!activity) return null;
  const isSequence = activity.mode === "sentence" || activity.mode === "expand";
  const isRevision = activity.mode === "revise";
  const board = activity.board ?? [];
  const rtl = isRtlLang(activity.lang);
  const availableTokens = tokens.filter((token) => !tray.order.includes(token.id));
  const trayDescription = describeSequenceTrayState(
    tray,
    tFn,
    Object.fromEntries(tokens.map((token) => [token.id, token.text])),
  );

  const append = (id: string) => {
    const token = tokens.find((candidate) => candidate.id === id);
    const symbol = board.find((candidate) => candidate.id === id);
    if (activity.mode === "dictate") {
      const text = token?.text ?? symbol?.label;
      if (text) setDraft((current) => `${current}${current ? " " : ""}${text}`);
      return;
    }
    setTriedOrder([]);
    dispatch({ type: "append", itemId: id });
  };
  const moveToken = (id: string, direction: -1 | 1) => {
    setTriedOrder([]);
    dispatch({ type: direction < 0 ? "move-up" : "move-down", itemId: id });
  };

  const submit = async () => {
    if (locked) return;
    const response: SceneResponse =
      activity.mode === "dictate"
        ? { drafts: { dictation: draft } }
        : isRevision
          ? { assignments: { ...assignments }, ...(draft ? { drafts: { [activity.draft?.[0]?.id ?? "revision"]: draft } } : {}) }
          : { sequence: [...tray.order] };
    const before = status;
    setStatus(t("checking"));
    const landing = await ladder.landed(response, { wrongMessage: scene.oops ?? t("keepWorking") });
    if (landing === "dropped") setStatus(before);
    else if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
    else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
    else {
      if (isSequence) setTriedOrder([...tray.order]);
      if (isRevision) setTriedAssignments({ ...assignments });
      setStatus(scene.oops ?? t("keepWorking"));
    }
  };

  const controls = isSequence ? tokens : isRevision ? [] : board;
  const targetStyle = tileStyle(register);
  const scanSelect = () => {
    const item = controls[scanIndex];
    if (item) append(item.id);
  };

  return (
    <section
      data-testid="literacy-compose"
      data-register={register}
      data-rtl={rtl ? "true" : undefined}
      style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}
    >
      <h3 style={{ margin: 0, fontSize: `var(--register-${register}-type-prompt)` }}>{scene.title}</h3>
      {activity.base ? <p dir={rtl ? "rtl" : undefined}>{activity.base}</p> : null}
      {isRevision ? (
        <>
          {activity.draft?.length ? (
            <p aria-label={t("draft")}>{activity.draft.map((item) => item.text).join(" ")}</p>
          ) : null}
          {(activity.dimensions ?? []).map((dimension) => (
            <fieldset key={dimension.id} style={{ display: "grid", gap: "var(--register-" + register + "-gap)", border: 0, padding: 0 }}>
              <legend>{dimension.label}</legend>
              <div role="group" aria-label={dimension.label} style={{ display: "flex", flexWrap: "wrap", gap: "var(--register-" + register + "-gap)" }}>
                {dimension.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={assignments[dimension.id] === option.id}
                    disabled={locked}
                    onClick={() => {
                      setTriedAssignments({});
                      setAssignments((current) => ({ ...current, [dimension.id]: option.id }));
                    }}
                    style={tileStyle(register, { pressed: assignments[dimension.id] === option.id, tried: triedAssignments[dimension.id] === option.id })}
                  >
                    {option.text}
                    {triedAssignments[dimension.id] === option.id ? <small> {t("tried")}</small> : null}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <label style={{ display: "grid", gap: "var(--register-" + register + "-gap)" }}>
            <span>{t("draft")}</span>
              <textarea dir={rtl ? "rtl" : undefined} value={draft} disabled={locked} onChange={(event) => setDraft(event.currentTarget.value)} rows={3} />
          </label>
        </>
      ) : (
        <>
          {activity.mode === "dictate" ? (
            <label style={{ display: "grid", gap: "var(--register-" + register + "-gap)" }}>
              <span>{t("draft")}</span>
              <textarea dir={rtl ? "rtl" : undefined} value={draft} disabled={locked} onChange={(event) => setDraft(event.currentTarget.value)} rows={3} />
            </label>
          ) : null}
          <div role="group" aria-label={t("availableTokens")} style={{ display: "flex", flexWrap: "wrap", gap: "var(--register-" + register + "-gap)" }}>
            {(isSequence ? availableTokens : controls).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={locked}
                onClick={() => append(item.id)}
                style={targetStyle}
              >
                <span dir={rtl ? "rtl" : undefined}>{"text" in item ? item.text : item.label}</span>
              </button>
            ))}
          </div>
          {isSequence ? (
            <div style={{ minHeight: `var(--register-${register}-target)`, border: "1px dashed var(--border-default)", borderRadius: "var(--radius-card)", padding: "var(--space-3)" }}>
            <h4>{t("sequenceTray")}</h4>
            {tray.order.length === 0 ? <p>{t("emptySlot")}</p> : null}
            <ol aria-label={t("sequenceTray")} aria-describedby="literacy-compose-state" style={{ display: "flex", flexWrap: "wrap", gap: "var(--register-" + register + "-gap)" }}>
              {tray.order.map((id, index) => {
                const token = tokens.find((candidate) => candidate.id === id);
                return (
                  <li key={`${id}-${index}`}>
                    <button
                      type="button"
                      aria-label={`${token?.text ?? id}${triedOrder.includes(id) ? `, ${t("tried")}` : ""}`}
                      disabled={locked}
                      onClick={() => {
                        setTriedOrder([]);
                        dispatch({ type: "remove", itemId: id });
                      }}
                      onKeyDown={(event) => {
                        const horizontal = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
                        if (event.key === "ArrowUp" || event.key === "ArrowDown" || horizontal) {
                          event.preventDefault();
                          if (horizontal) moveToken(id, horizontal);
                          else moveToken(id, event.key === "ArrowUp" ? -1 : 1);
                        }
                      }}
                      style={tileStyle(register, { tried: triedOrder.includes(id) })}
                    >
                      <span dir={rtl ? "rtl" : undefined}>{token?.text ?? id}</span>
                      {triedOrder.includes(id) ? <small>{t("tried")}</small> : null}
                    </button>
                    <button type="button" aria-label={t("moveUp")} disabled={locked || index === 0} onClick={() => moveToken(id, -1)} style={targetStyle}>
                      ↑
                    </button>
                    <button type="button" aria-label={t("moveDown")} disabled={locked || index === tray.order.length - 1} onClick={() => moveToken(id, 1)} style={targetStyle}>
                      ↓
                    </button>
                    <button type="button" aria-label={t("remove")} disabled={locked} onClick={() => { setTriedOrder([]); dispatch({ type: "remove", itemId: id }); }} style={targetStyle}>−</button>
                  </li>
                );
              })}
            </ol></div>
          ) : null}
          <p id="literacy-compose-state" role="status">{trayDescription}</p>
        </>
      )}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")} style={{ display: "flex", flexWrap: "wrap", gap: "var(--register-" + register + "-gap)" }}>
        <button type="button" disabled={!controls.length || locked} onClick={() => setScanIndex((index) => (index + 1) % Math.max(controls.length, 1))} style={targetStyle}>{t("scanNext")}</button>
        <button type="button" disabled={!controls.length || locked} onClick={scanSelect} style={targetStyle}>{t("scanSelect")}</button>
        <span aria-live="polite">{controls[scanIndex] ? t("scanPosition", { n: scanIndex + 1, total: controls.length, label: "text" in controls[scanIndex]! ? controls[scanIndex]!.text : controls[scanIndex]!.label }) : ""}</span>
      </div> : null}
      <p aria-live="polite" role="status">{status}</p>
      {isRevision && activity.dimensions?.length ? (
        <details><summary>{t("feedbackNotes")}</summary>{activity.dimensions.map((dimension) => <p key={dimension.id}>{dimension.feedback}</p>)}</details>
      ) : null}
      <button type="button" disabled={locked} onClick={() => void submit()} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>
        {t("check")}
      </button>
    </section>
  );
}
