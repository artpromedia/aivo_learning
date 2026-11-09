"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LabRecord, type LabState } from "./MatterView";

export interface ReactionState extends LabState { reactants: { formula: string; coefficient: number }[] }
export function ReactionView({ state, task = false }: { state: ReactionState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark");
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid="spark-reactions">
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    <LabRecord state={state} task={task} />
  </figure>;
}
