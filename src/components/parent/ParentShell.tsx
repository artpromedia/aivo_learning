"use client";

import * as React from "react";
import type { User } from "@/lib/contracts/types";
import { ParentLearnerProvider } from "./ParentLearnerContext";
import { ParentTopbar } from "./ParentTopbar";
import { ParentSidebar } from "./ParentSidebar";

export function ParentShell({ user, children }: { user: User; children: React.ReactNode }) {
  return (
    <ParentLearnerProvider parentId={user.id}>
      <div className="theme-warm min-h-screen bg-canvas text-ink">
        <ParentTopbar user={user} />
        <div className="mx-auto grid max-w-[1400px] items-start gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ParentSidebar user={user} />
          <main className="min-w-0">{children}</main>
        </div>
      </div>
    </ParentLearnerProvider>
  );
}
