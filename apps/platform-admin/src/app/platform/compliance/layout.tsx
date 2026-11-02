import type { ReactNode } from "react";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import { mayManage, requireConsole } from "@/lib/auth/console";

export default async function Layout({ children }: { children: ReactNode }) {
  const session = await requireConsole("compliance");
  const omitPaths = mayManage(session, "compliance") ? [] : ["complianceWork.evidence"];
  return (
    <ScopedClientMessages
      namespaces={["compliance", "complianceWork"]}
      omitPaths={omitPaths}
    >
      {children}
    </ScopedClientMessages>
  );
}
