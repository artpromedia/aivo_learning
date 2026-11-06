"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { WHOLE_LEARNER_PAYLOAD_SCHEMAS, WHOLE_LEARNER_SCHEMAS, type WholeLearnerSchema } from "@aivo/lesson-shell/client";
import type { DomainTaskCtx } from "../index";
import { CheckIn, CalmGuide, Scenario, GoalPlanner } from "./harmony";
import { RoutineBuilder, TimeBar, Allocator, ChangeTray, SortBins } from "./compass";
import { MoveCounter, BodyMap, VigorPlan, InfoCardQuiz } from "./vigor";
import { StaffGrid, ChordLab, ListeningMap } from "./cadence";
import { StudioCanvas, ColorWheel, CritiqueCompare } from "./muse";
import { WholeFrame } from "./shared";
import type { Payload } from "./types";

export function WholeLearnerSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain.wholeLearner");
  const schema = ctx.step.domainTask!.schema as WholeLearnerSchema;
  const raw = ctx.step.domainTask!.payload;
  const parsed = WHOLE_LEARNER_PAYLOAD_SCHEMAS[schema]?.safeParse(raw);
  if (!parsed?.success) return <p role="status">{t("invalidActivity")}</p>;
  const payload = <S extends WholeLearnerSchema>(key: S) => WHOLE_LEARNER_PAYLOAD_SCHEMAS[key].parse(raw) as Payload<S>;
  let content: React.ReactNode;
  switch (schema) {
    case "HAR-CHECK@v1": content = <CheckIn payload={payload(schema)} />; break;
    case "HAR-CALM@v1": content = <CalmGuide payload={payload(schema)} />; break;
    case "HAR-SCEN@v1": case "COMP-SAFE@v1": content = <Scenario payload={payload(schema)} />; break;
    case "HAR-GOAL@v1": content = <GoalPlanner payload={payload(schema)} />; break;
    case "COMP-ROUT@v1": content = <RoutineBuilder payload={payload(schema)} />; break;
    case "COMP-TIME@v1": content = <TimeBar payload={payload(schema)} />; break;
    case "COMP-PLAN@v1": content = <Allocator payload={payload(schema)} />; break;
    case "COMP-CHANGE@v1": content = <ChangeTray payload={payload(schema)} />; break;
    case "COMP-SORT@v1": case "VIG-SORT@v1": case "CAD-SORT@v1": content = <SortBins payload={payload(schema)} />; break;
    case "VIG-MOVE@v1": content = <MoveCounter payload={payload(schema)} />; break;
    case "VIG-BODY@v1": content = <BodyMap payload={payload(schema)} />; break;
    case "VIG-PLAN@v1": content = <VigorPlan payload={payload(schema)} />; break;
    case "VIG-FEEL@v1": content = <CheckIn payload={payload(schema)} privateSharing={false} />; break;
    case "VIG-LIT@v1": content = <InfoCardQuiz payload={payload(schema)} />; break;
    case "CAD-STAFF@v1": content = <StaffGrid payload={payload(schema)} />; break;
    case "CAD-CHORD@v1": content = <ChordLab payload={payload(schema)} />; break;
    case "CAD-LISTEN@v1": content = <ListeningMap payload={payload(schema)} />; break;
    case "MUSE-STUDIO@v1": content = <StudioCanvas payload={payload(schema)} />; break;
    case "MUSE-COLOR@v1": content = <ColorWheel payload={payload(schema)} />; break;
    case "MUSE-CRIT@v1": content = <CritiqueCompare payload={payload(schema)} />; break;
  }
  return <WholeFrame ctx={ctx}>{content}</WholeFrame>;
}

export const WHOLE_LEARNER_SURFACES = Object.fromEntries(WHOLE_LEARNER_SCHEMAS.map(schema => [schema, WholeLearnerSurface])) as Record<WholeLearnerSchema, React.ComponentType<DomainTaskCtx>>;
