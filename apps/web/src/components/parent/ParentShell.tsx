"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { User } from "@/lib/contracts/types";
import { ResponsiveNavigation, CONTENT_BOTTOM_PADDING } from "@/components/shell/ResponsiveNavigation";
import { ParentLearnerProvider, useParentLearners } from "./ParentLearnerContext";
import { ParentEncouragement } from "./ParentEncouragement";
import { ParentTopbar } from "./ParentTopbar";

/**
 * Parent shell.
 *
 * Navigation now comes from the shared registry-driven `ResponsiveNavigation`
 * (sidebar ≥1024px, 88px rail on tablets, labeled bottom tabs on phones) — the
 * hand-maintained `ParentSidebar` was desktop-only and had drifted from the
 * other roles' list. The parent-specific encouragement card survives as the
 * sidebar footer slot.
 */
export function ParentShell({ user, children }: { user: User; children: React.ReactNode }) {
  return (
    <ParentLearnerProvider parentId={user.id}>
      <ParentChrome user={user}>{children}</ParentChrome>
    </ParentLearnerProvider>
  );
}

function ParentChrome({ user, children }: { user: User; children: React.ReactNode }) {
  const t = useTranslations();
  // Learner-scoped destinations (the Living IEP route) resolve against the
  // persisted active learner rather than guessing an id.
  const { activeLearner } = useParentLearners();

  return (
    <div className="theme-warm flex min-h-screen bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-extrabold focus:text-primary focus:shadow-lg"
      >
        {t("nav.skipToContent")}
      </a>
      <ResponsiveNavigation
        role="parent"
        user={{ name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
        activeLearnerId={activeLearner?.id}
        sidebarFooter={<ParentEncouragement />}
      />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <ParentTopbar user={user} />
        <main id="main" className={`mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 ${CONTENT_BOTTOM_PADDING}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
