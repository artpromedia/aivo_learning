"use client";

import * as React from "react";
import type {
  DiscoveryActivity,
  DiscoveryAnswer,
  DiscoveryPoint,
} from "@aivo/aivo-intelligence-contracts";
import styles from "./Discovery.module.css";

type Props = {
  activity: DiscoveryActivity;
  value: DiscoveryAnswer | null;
  onChange: (value: DiscoveryAnswer | null) => void;
};

/** Never initialize a response from the correct key, first option or slider position. */
export function ActivityEditor({ activity, value, onChange }: Props) {
  const spec = activity.interaction;
  if (spec.kind === "choice" || spec.kind === "highlight") {
    const options = spec.kind === "choice" ? spec.options : spec.segments;
    const selected =
      value?.kind === spec.kind && "selected" in value ? value.selected : [];
    return (
      <fieldset className={styles.choices}>
        <legend>
          {spec.kind === "highlight"
            ? "Mark the parts you choose"
            : "Choose your response"}
        </legend>
        {options.map((option) => (
          <label key={option.id} className={styles.option}>
            <input
              type={spec.maxSelections === 1 ? "radio" : "checkbox"}
              name={activity.id}
              checked={selected.includes(option.id)}
              disabled={
                !selected.includes(option.id) &&
                spec.maxSelections > 1 &&
                selected.length >= spec.maxSelections
              }
              onChange={(e) =>
                onChange({
                  kind: spec.kind,
                  selected: e.target.checked
                    ? spec.maxSelections === 1
                      ? [option.id]
                      : [...selected, option.id]
                    : selected.filter((id) => id !== option.id),
                })
              }
            />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>
    );
  }
  if (spec.kind === "number" || spec.kind === "numberLine") {
    return (
      <NumberEditor
        spec={spec}
        initial={value && "value" in value ? String(value.value) : ""}
        onChange={onChange}
      />
    );
  }
  if (spec.kind === "group") {
    const assignments = value?.kind === "group" ? value.assignments : [];
    return (
      <fieldset className={styles.stack}>
        <legend>Choose a group for each item</legend>
        {spec.items.map((item) => (
          <label key={item.id}>
            {item.label}
            <select
              value={
                assignments.find((a) => a.itemId === item.id)?.groupId ?? ""
              }
              onChange={(e) =>
                onChange({
                  kind: "group",
                  assignments: [
                    ...assignments.filter((a) => a.itemId !== item.id),
                    ...(e.target.value
                      ? [{ itemId: item.id, groupId: e.target.value }]
                      : []),
                  ],
                })
              }
            >
              <option value="">Choose a group</option>
              {spec.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </fieldset>
    );
  }
  if (spec.kind === "order") {
    const order = value?.kind === "order" ? value.ordered : [];
    const sequence = order.length ? order : spec.items.map((it) => it.id);
    function move(index: number, direction: number) {
      const next = [...sequence];
      [next[index], next[index + direction]] = [
        next[index + direction],
        next[index],
      ];
      onChange({ kind: "order", ordered: next });
    }
    return (
      <fieldset className={styles.stack}>
        <legend>Arrange the steps</legend>
        <ol>
          {sequence.map((id, index) => {
            const label = spec.items.find((it) => it.id === id)?.label;
            return (
              <li key={id}>
                <span>{label}</span>
                <span className={styles.tools}>
                  <button
                    type="button"
                    aria-label={"Move " + label + " earlier"}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    Earlier
                  </button>
                  <button
                    type="button"
                    aria-label={"Move " + label + " later"}
                    disabled={index === sequence.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    Later
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        {!order.length && (
          <button
            type="button"
            onClick={() => onChange({ kind: "order", ordered: sequence })}
          >
            Use this order
          </button>
        )}
      </fieldset>
    );
  }
  if (spec.kind === "draw")
    return (
      <Drawing
        value={value?.kind === "draw" ? value : { kind: "draw", strokes: [] }}
        prompt={spec.alternativePrompt}
        onChange={onChange}
      />
    );
  if (spec.kind === "speech") {
    const answer =
      value?.kind === "speech"
        ? value
        : {
            kind: "speech" as const,
            transcript: "",
            inputMode: "typed" as const,
          };
    return (
      <div className={styles.stack}>
        <p>{spec.alternativePrompt}</p>
        <label>
          How are you sharing your words?
          <select
            value={answer.inputMode}
            onChange={(e) =>
              onChange({
                ...answer,
                inputMode: e.target.value as typeof answer.inputMode,
              })
            }
          >
            <option value="typed">Keyboard</option>
            <option value="confirmed_transcript">
              Device dictation with my edits
            </option>
            <option value="aac">Communication device (AAC)</option>
          </select>
        </label>
        <label>
          Your words
          <textarea
            rows={4}
            maxLength={4000}
            value={answer.transcript}
            onChange={(e) =>
              onChange({ ...answer, transcript: e.target.value })
            }
          />
        </label>
        <small>Read or listen back and edit your words before sending.</small>
      </div>
    );
  }
  return (
    <label>
      Your response
      <textarea
        rows={4}
        maxLength={spec.maxLength}
        value={value?.kind === "text" ? value.text : ""}
        onChange={(e) => onChange({ kind: "text", text: e.target.value })}
      />
    </label>
  );
}

function NumberEditor({
  spec,
  initial,
  onChange,
}: {
  spec: Extract<
    DiscoveryActivity["interaction"],
    { kind: "number" | "numberLine" }
  >;
  initial: string;
  onChange: Props["onChange"];
}) {
  const [raw, setRaw] = React.useState(initial);
  function update(next: string) {
    setRaw(next);
    onChange(
      next.trim() && Number.isFinite(Number(next))
        ? { kind: spec.kind, value: Number(next) }
        : null,
    );
  }
  return (
    <div className={styles.stack}>
      {spec.kind === "numberLine" && (
        <label>
          Number line from {spec.min} to {spec.max}
          <input
            type="range"
            min={spec.min}
            max={spec.max}
            step={spec.step}
            value={raw === "" ? spec.min : Number(raw)}
            onChange={(e) => update(e.target.value)}
          />
          <span>Move the marker or enter a number below.</span>
        </label>
      )}
      <label>
        Your number {spec.unit && "(" + spec.unit + ")"}
        <input
          type="number"
          min={spec.min}
          max={spec.max}
          step={spec.kind === "numberLine" ? spec.step : "any"}
          value={raw}
          onChange={(e) => update(e.target.value)}
        />
      </label>
    </div>
  );
}

type DrawingAnswer = Extract<DiscoveryAnswer, { kind: "draw" }>;
function Drawing({
  value,
  onChange,
  prompt,
}: {
  value: DrawingAnswer;
  onChange: (v: DiscoveryAnswer) => void;
  prompt: string;
}) {
  const live = React.useRef<DiscoveryPoint[]>([]);
  const [preview, setPreview] = React.useState<DiscoveryPoint[]>([]);
  const pointsSoFar = value.strokes.reduce((n, s) => n + s.length, 0);
  function sample(e: React.PointerEvent<SVGSVGElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    if (
      !bounds.width ||
      !bounds.height ||
      live.current.length >= 512 ||
      pointsSoFar + live.current.length >= 4096
    )
      return;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    live.current.push({
      x: clamp((e.clientX - bounds.left) / bounds.width),
      y: clamp((e.clientY - bounds.top) / bounds.height),
    });
    setPreview([...live.current]);
  }
  function finish() {
    if (live.current.length)
      onChange({ ...value, strokes: [...value.strokes, [...live.current]] });
    live.current = [];
    setPreview([]);
  }
  return (
    <div className={styles.stack}>
      <svg
        className={styles.ink}
        aria-label="Drawing area. You can also describe your work below."
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        role="img"
        onPointerDown={(e) => {
          if (
            !e.isPrimary ||
            live.current.length ||
            value.strokes.length >= 128 ||
            pointsSoFar >= 4096
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          sample(e);
        }}
        onPointerMove={(e) => {
          if (e.isPrimary && live.current.length) sample(e);
        }}
        onPointerUp={finish}
        onLostPointerCapture={finish}
      >
        {[...value.strokes, ...(preview.length ? [preview] : [])].map(
          (stroke, i) =>
            stroke.length === 1 ? (
              <circle
                key={i}
                cx={stroke[0].x * 1000}
                cy={stroke[0].y * 500}
                r={4}
              />
            ) : (
              <polyline
                key={i}
                points={stroke
                  .map((p) => p.x * 1000 + "," + p.y * 500)
                  .join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            ),
        )}
      </svg>
      <button
        type="button"
        disabled={!value.strokes.length}
        onClick={() =>
          onChange({ ...value, strokes: value.strokes.slice(0, -1) })
        }
      >
        Undo last stroke
      </button>
      <label>
        {prompt}
        <textarea
          maxLength={4000}
          value={value.description ?? ""}
          rows={3}
          onChange={(e) =>
            onChange({
              kind: "draw",
              strokes: value.strokes,
              ...(e.target.value ? { description: e.target.value } : {}),
            })
          }
        />
      </label>
    </div>
  );
}
