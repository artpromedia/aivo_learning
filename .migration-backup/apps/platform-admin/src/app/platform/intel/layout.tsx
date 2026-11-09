import type { ReactNode } from "react";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";

export default function IntelLayout({ children }: { children: ReactNode }) {
  return <ScopedClientMessages namespaces={["intel", "intelRights", "intelPages", "intelExecution", "intelRoles"]}>
    {children}
  </ScopedClientMessages>;
}
