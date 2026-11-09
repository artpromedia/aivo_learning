"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import {
  createSlotPlacementState,
  describeSlotPlacementState,
  isRtlLang,
  slotPlacementReducer,
} from "@aivo/lesson-shell/client";
import { primaryButtonStyle, tileStyle } from "../kit/kitStyles";
import type { SupportLadder } from "../band/useSupportLadder";

export interface OrganizerProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  register: AgeBand;
  singleSwitch?: boolean;
  prefersReducedMotion?: boolean;
}

export function Organizer({ scene, awaitingNext, ladder, register, singleSwitch }: OrganizerProps) {
  const t = useTranslations("learner.lesson.stage.literacy");
  const activity = scene.bandActivity?.kind === "organizer" ? scene.bandActivity : null;
  const [placement, dispatch] = React.useReducer(
    (state, action) => slotPlacementReducer(state, action),
    undefined,
    () => createSlotPlacementState(),
  );
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [triedAssignments, setTriedAssignments] = React.useState<Record<string, string>>({});
  const [scanIndex, setScanIndex] = React.useState(0);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  const hostLandingMessage = ladder.hostLanding?.message;
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  const locked = ladder.resolved || awaitingNext || ladder.pending;

  React.useEffect(() => {
    if (hostLandingMessage) setStatus(hostLandingMessage);
  }, [hostLandingMessage, hostLandingSeq]);

  if (!activity || !activity.slots.length) return null;
  const slots = activity.slots;
  const cards = activity.cards ?? [];
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const slotLabels = Object.fromEntries(slots.map((slot) => [slot.id, slot.label]));
  const description = describeSlotPlacementState(
    placement,
    (key, values) => t(key, values),
    {
      items: Object.fromEntries(cards.map((card) => [card.id, card.text])),
      slots: slotLabels,
    },
  );
  const targets = [
    ...cards.map((card) => ({ type: "card" as const, id: card.id, label: card.text })),
    ...slots.map((slot) => ({ type: "slot" as const, id: slot.id, label: slot.label })),
  ];
  const targetStyle = tileStyle(register);

  const submit = async () => {
    if (locked) return;
    const response: SceneResponse =
      scene.answer.kind === "assignments"
        ? {
            assignments: { ...placement.assignments },
            ...(Object.keys(drafts).length ? { drafts: { ...drafts } } : {}),
          }
        : { drafts: { ...drafts } };
    const before = status;
    setStatus(t("checking"));
    const landing = await ladder.landed(response, { wrongMessage: scene.oops ?? t("keepWorking") });
    if (landing === "dropped") setStatus(before);
    else if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
    else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
    else {
      if (scene.answer.kind === "assignments") setTriedAssignments({ ...placement.assignments });
      setStatus(scene.oops ?? t("keepWorking"));
    }
  };

  const activateTarget = (target: (typeof targets)[number]) => {
    setTriedAssignments({});
    if (target.type === "card") dispatch({ type: "select", itemId: target.id });
    else dispatch({ type: "place", slotId: target.id, capacity: slots.find((slot) => slot.id === target.id)?.capacity ?? 1 });
  };

  return (
    <section
      data-testid="literacy-organizer"
      data-register={register}
      style={{ display: "grid", gap: `var(--register-${register}-gap)`, color: "var(--ink)" }}
    >
      <h3 style={{ margin: 0, fontSize: `var(--register-${register}-type-prompt)` }}>{activity.template}</h3>
      {activity.passages?.map((passage) => (
        <article key={passage.id} style={{ border: "1px solid var(--border-default)", padding: "var(--space-3)" }}>
          {passage.title ? <h4>{passage.title}</h4> : null}
          {passage.source ? <p>{passage.source}</p> : null}
          <p dir={rtl ? "rtl" : undefined}>{passage.text}</p>
        </article>
      ))}
      {cards.length ? (
        <div role="group" aria-label={t("availableCards")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              aria-pressed={placement.selectedItemId === card.id}
              disabled={locked}
              onClick={() => activateTarget({ type: "card", id: card.id, label: card.text })}
              style={tileStyle(register, { pressed: placement.selectedItemId === card.id, tried: Boolean(triedAssignments[card.id]) })}
            >
              <span dir={rtl ? "rtl" : undefined}>{card.glyph ? <span aria-hidden="true">{card.glyph} </span> : null}{card.text}{placement.selectedItemId === card.id ? " ✓" : ""}</span>
              {triedAssignments[card.id] ? <small> {t("tried")}</small> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div
        data-layout={activity.layout}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
          gap: `var(--register-${register}-gap)`,
        }}
      >
        {slots.map((slot) => {
          const isText = slot.kind === "text";
          const assigned = Object.entries(placement.assignments).filter(([, slotId]) => slotId === slot.id).map(([cardId]) => cardId);
          return (
            <div key={slot.id} style={{ display: "grid", gap: "var(--register-" + register + "-gap)", minHeight: `var(--register-${register}-target)`, border: "1px dashed var(--border-default)", borderRadius: "var(--radius-card)", padding: "var(--space-3)" }}>
              <h4 style={{ margin: 0 }}>{slot.label}</h4>
              {!assigned.length && !isText ? <p>{t("emptySlot")}</p> : null}
              {isText ? (
                <textarea
                  aria-label={slot.label}
                  dir={rtl ? "rtl" : undefined}
                  value={drafts[`text:${slot.id}`] ?? ""}
                  disabled={locked}
                  rows={3}
                  style={targetStyle}
                  onChange={(event) => setDrafts((current) => ({ ...current, [`text:${slot.id}`]: event.currentTarget.value }))}
                />
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={t("placeInSlot", { slot: slot.label })}
                    aria-pressed={Boolean(placement.selectedItemId)}
                    disabled={locked || !placement.selectedItemId}
                    onClick={() => activateTarget({ type: "slot", id: slot.id, label: slot.label })}
                    style={targetStyle}
                  >
                    {t("placeCard")}
                  </button>
                  <ul aria-label={slot.label}>
                    {assigned.map((cardId) => (
                      <li key={cardId}>
                        <button type="button" disabled={locked} aria-label={t("moveCardBack", { card: cards.find((card) => card.id === cardId)?.text ?? cardId })} onClick={() => { setTriedAssignments({}); dispatch({ type: "return", itemId: cardId }); }} style={tileStyle(register, { tried: triedAssignments[cardId] === slot.id })}>
                          {cards.find((card) => card.id === cardId)?.text ?? cardId} −
                          {triedAssignments[cardId] === slot.id ? <small> {t("tried")}</small> : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          );
        })}
      </div>
      {singleSwitch ? <div role="group" aria-label={t("singleSwitch")} style={{ display: "flex", gap: "var(--register-" + register + "-gap)" }}>
        <button type="button" disabled={!targets.length || locked} onClick={() => setScanIndex((index) => (index + 1) % Math.max(targets.length, 1))} style={targetStyle}>{t("scanNext")}</button>
        <button type="button" disabled={!targets.length || locked} onClick={() => activateTarget(targets[scanIndex]!)} style={targetStyle}>{t("scanSelect")}</button>
        <span aria-live="polite">{targets[scanIndex]?.label ?? ""}</span>
      </div> : null}
      <p role="status" aria-live="polite">{description}</p>
      <p role="status" aria-live="polite">{status}</p>
      <button type="button" disabled={locked} onClick={() => void submit()} style={{ ...targetStyle, ...primaryButtonStyle(register) }}>
        {t("check")}
      </button>
    </section>
  );
}
