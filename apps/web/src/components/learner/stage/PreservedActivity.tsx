"use client";

import type { ReactNode } from "react";

export function PreservedActivity({ activity, support }: { activity: ReactNode; support: ReactNode }) {
  return <><div data-testid="lesson-activity-anchor">{activity}</div>{support}</>;
}
