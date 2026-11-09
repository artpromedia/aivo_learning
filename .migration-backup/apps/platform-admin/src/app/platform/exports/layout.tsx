import type { ReactNode } from "react";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";

export default function Layout({ children }: { children: ReactNode }) {
  return <ScopedClientMessages namespaces={["exports", "exportsWork", "exportWizard", "exportJob"]}>{children}</ScopedClientMessages>;
}
