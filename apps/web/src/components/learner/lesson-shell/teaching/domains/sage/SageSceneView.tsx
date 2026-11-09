import * as React from "react";
import { useTranslations } from "next-intl";
import type { SageState } from "./sage-types";

export function SageSceneView({ kind, state, largeText, mini = false }: { kind: string; state: SageState; largeText: boolean; reducedMotion?: boolean; mini?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.sage");
  const concealed = !state.reveal && (state.oral || state.mode.startsWith("encode"));
  const units = concealed ? [] : (state.units ?? []).slice(0, state.visibleUnits);
  return <figure className={`m-0 min-w-0 space-y-3 rounded-xl border-2 border-current p-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="sage-scene-view" data-kind={kind}>
    <figcaption className="text-sm font-bold">{t("englishStudy")}</figcaption>
    {!state.oral && !state.mode.startsWith("encode") && <p className="break-words font-bold">{state.content}</p>}
    <ol aria-label={t("units")} className="flex list-none flex-wrap gap-2 p-0">
      {units.map((unit, index) => <li key={index} aria-current={index === state.focusIndex ? "step" : undefined} className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 px-3 py-2 font-bold ${index === state.focusIndex ? "border-current ring-2 ring-current ring-offset-2" : "border-current/30"}`}>{unit}</li>)}
    </ol>
    {state.reveal && !state.oral && state.sounds && !mini && <p className="break-words">{state.sounds.map((sound) => `/${sound}/`).join(" • ")}</p>}
  </figure>;
}
