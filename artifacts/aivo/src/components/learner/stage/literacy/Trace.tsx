"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { isRtlLang } from "@aivo/lesson-shell/client";
import type { LiteracyProps } from "./Compose";
import { primaryButtonStyle, tileStyle } from "../kit/kitStyles";

export function Trace({ scene, awaitingNext, ladder, register, prefersReducedMotion, singleSwitch }: LiteracyProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "trace" ? scene.bandActivity : null;
  const [order, setOrder] = React.useState<string[]>([]);
  const [triedOrder, setTriedOrder] = React.useState<string[]>([]);
  const [visibleCount, setVisibleCount] = React.useState(1);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const hostLandingMessage = ladder.hostLanding?.message;
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const locked = ladder.resolved || awaitingNext || ladder.pending;
  const targetStyle = tileStyle(register);

  React.useEffect(() => {
    if (hostLandingMessage) setStatus(hostLandingMessage);
  }, [hostLandingMessage, hostLandingSeq]);

  if (!activity || !activity.strokes.length) return null;
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice ?? (activity.script === "arabic" ? "ar" : undefined));
  const ordered = order.map((id) => activity.strokes.find((stroke) => stroke.id === id)?.label ?? id);
  const submit = async () => {
    if (locked) return;
    const response: SceneResponse = activity.showOrder
      ? { sequence: [...order] }
      : scene.answer.kind === "none"
        ? { drafts: { trace: activity.glyph } }
        : { sequence: [...order] };
    const before = status;
    setStatus(t("checking"));
    const landing = await ladder.landed(response, { wrongMessage: scene.oops ?? t("keepWorking") });
    if (landing === "dropped") setStatus(before);
    else if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
    else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
    else {
      setTriedOrder([...order]);
      setStatus(scene.oops ?? t("keepWorking"));
    }
  };
  const revealNext = () => setVisibleCount((current) => Math.min(activity.strokes.length, current + 1));
  const selectStroke = (id: string) => {
    setTriedOrder([]);
    setOrder((current) => (current.includes(id) ? current : [...current, id]));
  };
  const scanTarget = activity.strokes[order.length % activity.strokes.length];

  return (
    <section
      data-testid="literacy-trace"
      data-register={register}
      data-reduced-motion={prefersReducedMotion ? "true" : "false"}
      style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}
    >
      <h3 dir={rtl ? "rtl" : undefined} style={{ margin: 0, fontSize: `var(--register-${register}-type-prompt)` }}>{activity.glyph}</h3>
      {rtl ? <p role="note">{t("rtlDirection")}</p> : null}
      <svg role="img" aria-label={t("glyphPreview", { glyph: activity.glyph })} viewBox="0 0 100 100" style={{ width: "min(100%, 20rem)", aspectRatio: "1", border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)" }}>
        {activity.strokes.slice(0, activity.showOrder ? activity.strokes.length : visibleCount).map((stroke) => (
          <polyline
            key={stroke.id}
            points={stroke.path.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {!activity.showOrder ? (
        <button type="button" disabled={locked || visibleCount >= activity.strokes.length} onClick={revealNext} style={targetStyle}>
          {t("watchNext")}
        </button>
      ) : (
        <>
          <p>{t("orderPrompt")}</p>
          <div role="group" aria-label={t("strokeChoices")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
            {activity.strokes.map((stroke, index) => (
              <button
                key={stroke.id}
                type="button"
                aria-pressed={order.includes(stroke.id)}
                disabled={locked}
                onClick={() => selectStroke(stroke.id)}
                style={tileStyle(register, { pressed: order.includes(stroke.id), tried: triedOrder.includes(stroke.id) })}
              >
                {index + 1}. {stroke.label}{order.includes(stroke.id) ? " ✓" : ""}{triedOrder.includes(stroke.id) ? <small> {t("tried")}</small> : null}
              </button>
            ))}
          </div>
          <ol aria-label={t("sequenceTray")}>
            {order.length === 0 ? <li>{t("emptySlot")}</li> : null}
            {order.map((id, index) => (
              <li key={`${id}-${index}`}>
                <button
                  type="button"
                  style={targetStyle}
                  onKeyDown={(event) => {
                    const next = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : index;
                    if (next < 0 || next >= order.length) return;
                    event.preventDefault();
                    setTriedOrder([]);
                    const nextOrder = [...order];
                    [nextOrder[index], nextOrder[next]] = [nextOrder[next]!, nextOrder[index]!];
                    setOrder(nextOrder);
                  }}
                >
                  {ordered[index]}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")} style={{ display: "flex", gap: `var(--register-${register}-gap)` }}>
        <button type="button" disabled={locked} onClick={() => setVisibleCount((current) => (current % activity.strokes.length) + 1)} style={targetStyle}>{t("scanNext")}</button>
        <button type="button" disabled={locked || !scanTarget} onClick={() => scanTarget && selectStroke(scanTarget.id)} style={targetStyle}>{t("scanSelect")}</button>
      </div> : null}
      <p aria-live="polite" role="status">{status}</p>
      <button type="button" disabled={locked} onClick={() => void submit()} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>
        {t("check")}
      </button>
    </section>
  );
}
