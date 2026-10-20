import { useEffect, useState } from "react";
import { lxCall } from "./transport";

export type LxCapabilityState = "enabled" | "disabled" | "unsupported" | "pending_consent";

export interface LxCapabilities {
  contractVersion: "lx.v1";
  coLearning: { state: LxCapabilityState; reasonCode?: string };
  projects: { state: LxCapabilityState; reasonCode?: string };
  classroom: { state: LxCapabilityState; reasonCode?: string };
  offlinePackages: { state: LxCapabilityState; platforms: Array<"ios" | "android" | "web">; reasonCode?: string };
  learnerVoice: { state: LxCapabilityState; reasonCode?: string };
}

export interface LxCapabilitiesRead {
  status: "loading" | "ready" | "failed";
  caps: LxCapabilities | null;
}

export function useLxCapabilities(learnerId?: string): LxCapabilitiesRead {
  const [read, setRead] = useState<LxCapabilitiesRead>({ status: "loading", caps: null });

  useEffect(() => {
    let active = true;
    setRead({ status: "loading", caps: null });
    const query = learnerId ? `?learnerId=${encodeURIComponent(learnerId)}` : "";
    void lxCall<LxCapabilities>(`/api/bff/learning/api/learning/experience-capabilities${query}`).then((result) => {
      if (!active) return;
      if (result.ok && result.data.contractVersion === "lx.v1") {
        setRead({ status: "ready", caps: result.data });
      } else {
        setRead({ status: "failed", caps: null });
      }
    });
    return () => {
      active = false;
    };
  }, [learnerId]);

  return read;
}

export type LxExperience = keyof Omit<LxCapabilities, "contractVersion">;

export function isLxEnabled(read: LxCapabilitiesRead, experience: LxExperience): boolean {
  return read.status === "ready" && read.caps?.[experience].state === "enabled";
}
