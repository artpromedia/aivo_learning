"use client";

import * as React from "react";
import { trackHomeEvent } from "@/components/home/contract";

/** The RoleHomeShell `home.viewed` analytics event for the admin command center. */
export function AdminHomeViewed({ role }: { role: string }) {
  React.useEffect(() => {
    trackHomeEvent({ event: "home.viewed", role, platform: "web" });
  }, [role]);
  return null;
}
