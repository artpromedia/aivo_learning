"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { registerSurface } from "./kitStyles";

export interface WorkbenchFrameProps {
  register: AgeBand;
  title?: string;
  titleTestId?: string;
  children: React.ReactNode;
}

export function WorkbenchFrame({ register, title, titleTestId, children }: WorkbenchFrameProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  return (
    <section aria-label={title ?? t("title")} data-register={register} style={registerSurface(register)}>
      <h2 data-testid={titleTestId} style={{ margin: 0, fontSize: `var(--register-${register}-type-prompt)` }}>
        {title ?? t("title")}
      </h2>
      {children}
    </section>
  );
}
