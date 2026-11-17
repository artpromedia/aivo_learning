"use client";
import * as React from "react";
import type { TeachingStudioProps } from "./teaching/TeachingStudio";
import { ServerCursorBridge } from "./teaching/ServerCursorBridge";
import { getTeachingStudioForSegment } from "./teaching/domains/registry";

export function DeferredTeachingStudio({ fallback, bridge, ...props }: TeachingStudioProps & {
  fallback: React.ReactNode;
  bridge: Omit<React.ComponentProps<typeof ServerCursorBridge>, "children">;
}) {
  const Studio = getTeachingStudioForSegment(props.segment);
  if (!Studio) return <>{fallback}</>;
  return <ServerCursorBridge {...bridge}><Studio {...props} /></ServerCursorBridge>;
}
