import * as React from "react";
import { getLxCapabilities } from "./api";
import type { LxCapabilities, LxExperience } from "./types";

export interface LxCapabilitiesRead {
  status: "loading" | "ready" | "failed";
  caps: LxCapabilities | null;
}

export function useLxCapabilities(learnerId?: string): LxCapabilitiesRead {
  const [read, setRead] = React.useState<LxCapabilitiesRead>({ status: "loading", caps: null });
  React.useEffect(() => {
    let active = true;
    setRead({ status: "loading", caps: null });
    void getLxCapabilities(learnerId).then((result) => {
      if (!active) return;
      if (result.ok && result.data.contractVersion === "lx.v1") setRead({ status: "ready", caps: result.data });
      else setRead({ status: "failed", caps: null });
    }).catch(() => {
      if (active) setRead({ status: "failed", caps: null });
    });
    return () => { active = false; };
  }, [learnerId]);
  return read;
}

export function isLxEnabled(read: LxCapabilitiesRead, experience: LxExperience): boolean {
  return read.status === "ready" && read.caps?.[experience].state === "enabled";
}
