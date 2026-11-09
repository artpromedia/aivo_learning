import * as React from "react";
import { View } from "react-native";
import { NovaMathWorkbenchNative } from "./NovaMathWorkbenchNative";
import { useTranslations } from "@mobile/i18n";
import { BandStatusNative, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";

export function NovaMathBandNative({scene,register="g35",ladder,awaitingNext,t}:BandRendererNativeProps) {
  const nova=useTranslations("learningPatterns.nova");
  const {status,check,checking}=useBandStatus(scene,ladder,t);
  if(scene.bandActivity?.kind!=="novaMath")return null;
  return <View>
    <BandStatusNative>{status}</BandStatusNative>
    <NovaMathWorkbenchNative key={scene.sceneId} activity={scene.bandActivity} prompt={scene.prompt} register={register} disabled={awaitingNext||checking||ladder.pending||ladder.resolved} onSubmit={response=>void check(response,nova("recovery"))}/>
  </View>;
}
