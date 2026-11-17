"use client";
import * as React from "react";
const Scratchpad = React.lazy(() => import("./StageScratchpad").then((module) => ({ default: module.StageScratchpad })));
export function StageScratchpad(props: React.ComponentProps<typeof import("./StageScratchpad").StageScratchpad>) {
  const [activated, setActivated] = React.useState(false);
  React.useEffect(() => { if (props.open) setActivated(true); }, [props.open]);
  return activated || props.open ? <React.Suspense fallback={null}><Scratchpad {...props} /></React.Suspense> : null;
}
