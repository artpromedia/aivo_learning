"use client";
import * as React from "react";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { MathWorkbench } from "./MathWorkbench";
import type { SupportLadder } from "./useSupportLadder";

export function MathBandActivity({scene, register, awaitingNext, ladder}: {scene: ClientSceneSpec; register: AgeBand; awaitingNext: boolean; ladder: SupportLadder}) {
  const [status,setStatus] = React.useState(scene.greet ?? scene.prompt);
  React.useEffect(() => { if(ladder.hostLanding) setStatus(ladder.hostLanding.message); }, [ladder.hostLanding]);
  if(scene.bandActivity?.kind !== "mathlab") return null;
  return <MathWorkbench activity={scene.bandActivity} register={register} prompt={scene.prompt} status={status}
    locked={ladder.pending || ladder.resolved || awaitingNext} onHint={()=>{void ladder.stuck();}}
    onSubmit={response=>{void ladder.landed(response,{wrongMessage:scene.oops ?? scene.prompt}).then(landing=>{
      if(landing !== "dropped") setStatus(landing === "right" ? ladder.serverFeedback() ?? scene.prompt : landing === "unverified" ? ladder.unverifiedMessage : scene.oops ?? scene.prompt);
    });}} />;
}
