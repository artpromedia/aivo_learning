"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

type BridgeTool = NonNullable<ClientStep["bridgeTool"]>;

/**
 * Cross-domain bridge tool: a short, UNSCORED try-it of a routine the learner
 * already used in another subject, set in THIS subject's own terms. Each kind
 * is a real working tool, not a text card:
 *
 *   evidence_highlighter — tap the sentences that support the claim;
 *   given_unknown_sorter — put each statement under what we know / what is
 *                          asked / not needed;
 *   observation_table    — choose the recorded row that supports the claim,
 *                          with the target's own variables and units.
 *
 * "Check my thinking" shows the reviewed model answer and why; nothing is
 * sent to the server and nothing is scored (the lesson's own items stay the
 * evidence). Keyboard and screen-reader operable: every choice is a button
 * with aria-pressed, the result is announced politely.
 */
export function BridgeToolView({ tool, tutor, largeText }: { tool: BridgeTool; tutor: TutorShellIdentity; largeText: boolean }) {
  const t = useTranslations("learner.lesson");
  const [checked, setChecked] = React.useState(false);
  const [picked, setPicked] = React.useState<number[]>([]);
  const [sorted, setSorted] = React.useState<Record<number, "given" | "asked" | "extra">>({});
  const body = cn("font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-lg" : "text-base");
  const chip = (on: boolean) =>
    cn("min-h-11 rounded-lg border-2 px-3 py-2 text-left font-semibold", FOCUS_RING, on ? "bg-white" : "border-subtle bg-surface");
  const onStyle = (on: boolean) => (on ? { borderColor: tutor.color, color: tutor.color, ...ringStyle(tutor.color) } : ringStyle(tutor.color));
  const toggle = (i: number, single = false) =>
    setPicked((p) => (single ? [i] : p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  const reset = () => {
    setChecked(false);
    setPicked([]);
    setSorted({});
  };

  return (
    <section className="space-y-3 rounded-lg border border-subtle bg-surface px-4 py-4" data-testid="bridge-tool" data-tool={tool.kind}>
      <h4 className="font-heading text-base font-extrabold text-ink">{t("bridgeTryIt")}</h4>
      <p className={body}>{tool.instruction}</p>

      {tool.kind === "evidence_highlighter" && (
        <>
          <p className={cn(body, "italic")}>
            <span className="font-extrabold not-italic">{t("bridgeClaim")}:</span> {tool.claim}
          </p>
          <ul className="space-y-2">
            {tool.sentences.map((sentence, i) => {
              const on = picked.includes(i);
              const proof = checked && tool.supportingIndexes.includes(i);
              return (
                <li key={i}>
                  <button type="button" aria-pressed={on} data-proof={proof ? "true" : undefined} className={cn(chip(on), "w-full", proof && "underline decoration-[3px] underline-offset-4")} style={onStyle(on)} onClick={() => toggle(i)}>
                    {sentence}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {tool.kind === "given_unknown_sorter" && (
        <ul className="space-y-2">
          {tool.statements.map((statement, i) => (
            <li key={i} className="rounded-lg border border-subtle bg-white px-3 py-2">
              <p className={body}>{statement.text}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={statement.text}>
                {(["given", "asked", "extra"] as const).map((role) => {
                  const on = sorted[i] === role;
                  const right = checked && statement.role === role;
                  return (
                    <button key={role} type="button" aria-pressed={on} data-model={right ? "true" : undefined} className={cn(chip(on), right && "underline decoration-[3px] underline-offset-4")} style={onStyle(on)} onClick={() => setSorted((s) => ({ ...s, [i]: role }))}>
                      {t(role === "given" ? "bridgeGiven" : role === "asked" ? "bridgeAsked" : "bridgeExtra")}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tool.kind === "observation_table" && (
        <>
          <p className={cn(body, "italic")}>
            <span className="font-extrabold not-italic">{t("bridgeClaim")}:</span> {tool.claim}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  {tool.columns.map((c) => (
                    <th key={c} scope="col" className="border-b border-subtle px-2 py-1.5 font-extrabold text-ink">{c}</th>
                  ))}
                  <th scope="col" className="border-b border-subtle px-2 py-1.5"><span className="sr-only">{t("bridgeChoose")}</span></th>
                </tr>
              </thead>
              <tbody>
                {tool.rows.map((row, i) => {
                  const on = picked.includes(i);
                  const proof = checked && tool.supportingRowIndex === i;
                  return (
                    <tr key={i} data-proof={proof ? "true" : undefined} className={cn(proof && "font-extrabold")}>
                      {row.map((cell, j) => (
                        <td key={j} className="border-b border-subtle px-2 py-1.5 text-ink">{cell}</td>
                      ))}
                      <td className="border-b border-subtle px-2 py-1.5">
                        <button type="button" aria-pressed={on} className={chip(on)} style={onStyle(on)} onClick={() => toggle(i, true)}>
                          {on ? t("bridgePicked") : t("bridgeChoose")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div aria-live="polite">{checked ? <p className={body} data-testid="bridge-explanation">{tool.explanation}</p> : null}</div>
      <div className="flex flex-wrap gap-2">
        {!checked ? (
          <button type="button" className={cn("min-h-11 rounded-lg border-2 bg-white px-4 font-heading text-sm font-bold", FOCUS_RING)} style={{ borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }} onClick={() => setChecked(true)}>
            {t("bridgeCheck")}
          </button>
        ) : (
          <button type="button" className={cn("min-h-11 rounded-lg border-2 bg-white px-4 font-heading text-sm font-bold", FOCUS_RING)} style={{ borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }} onClick={reset}>
            {t("bridgeAgain")}
          </button>
        )}
      </div>
    </section>
  );
}
