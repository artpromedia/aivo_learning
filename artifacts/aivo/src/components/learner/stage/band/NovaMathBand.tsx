"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { NovaMathWorkbench } from "./NovaMathWorkbench";
import type { AngleToolProps } from "./AngleTool";

export function NovaMathBand({scene,register = "g35",ladder,awaitingNext}:AngleToolProps) {
  const t=useTranslations("learningPatterns.nova");
  const [status,setStatus]=React.useState(scene.prompt);
  React.useEffect(()=>{if(ladder.hostLanding)setStatus(ladder.hostLanding.message);},[ladder.hostLanding]);
  if(scene.bandActivity?.kind!=="novaMath")return null;
  return <div>
    <p role="status" aria-live="polite">{status}</p>
    <NovaMathWorkbench key={scene.sceneId} activity={scene.bandActivity} prompt={scene.prompt} register={register} disabled={awaitingNext||ladder.pending||ladder.resolved} onSubmit={async response=>{
      setStatus(t("checking"));
      const landed=await ladder.landed(response,{wrongMessage:t("recovery")});
      setStatus(landed==="right" ? ladder.serverFeedback() ?? t("complete") : landed==="unverified" ? ladder.unverifiedMessage : landed==="dropped" ? scene.prompt : t("recovery"));
    }}/>
  </div>;
}
