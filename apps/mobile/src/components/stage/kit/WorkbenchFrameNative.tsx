import * as React from "react";
import { useKitTranslations, KitNativeFrame } from "./kitNativeUi";
import type { AgeBand } from "@aivo/learner-ui/presentation";

export interface WorkbenchFrameNativeProps {
  register: AgeBand;
  title?: string;
  children: React.ReactNode;
}

export function WorkbenchFrameNative({ register, title, children }: WorkbenchFrameNativeProps) {
  const t = useKitTranslations();
  return <KitNativeFrame register={register} title={title ?? t("title")}>{children}</KitNativeFrame>;
}
