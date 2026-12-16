"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { User } from "@/lib/contracts/types";
import type { NavDestination } from "@aivo/nav-registry";
import { ResponsiveNavigation, CONTENT_BOTTOM_PADDING } from "@/components/shell/ResponsiveNavigation";
import { webDestinationVisible } from "@/components/shell/nav-config";
import { useFocusRollout } from "./focus/FocusRolloutContext";
import { AccessRevoked } from "@/components/states/AccessStates";
import { ParentLearnerProvider, useParentLearners } from "./ParentLearnerContext";
import { ParentTopbar } from "./ParentTopbar";
import { ThirdPartyAiConsentPrompt } from "./privacy/ThirdPartyAiConsentPrompt";

/**
 * Parent shell.
 *
 * Navigation now comes from the shared registry-driven `ResponsiveNavigation`
 * (sidebar ≥1024px, 88px rail on tablets, labeled bottom tabs on phones).
 */
export function ParentShell({ user, children, accessV2 = false }: { user: User; children: React.ReactNode; accessV2?: boolean }) {
  const shell = (
    <ParentLearnerProvider parentId={user.id}>
      <ParentChrome user={user}>{children}</ParentChrome>
    </ParentLearnerProvider>
  );
  return accessV2 ? <ParentAccessFrame shell={shell}>{children}</ParentAccessFrame> : shell;
}

export function ParentAccessFrame({ shell, children }: { shell: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const query = useSearchParams();
  // ParentLayout still verifies the role. Keep the usual navigation, active
  // learner, and dashboard out of the device handoff until it has ended.
  if (path?.replace(/\/$/, "").endsWith("/parent/home") && query?.get("pinReset") === "1") {
    return <main id="main" className="aivo-access aivo-access-stage justify-center p-4">{children}</main>;
  }

  return <>{shell}</>;
}

function ParentChrome({ user, children }: { user: User; children: React.ReactNode }) {
  const t = useTranslations();
  // Learner-scoped destinations (the Living IEP route) resolve against the
  // persisted active learner rather than guessing an id.
  const { activeLearner } = useParentLearners();
  const { focusSessions } = useFocusRollout();
  const isVisible = React.useCallback(
    (destination: NavDestination) => webDestinationVisible(destination, { focusSessions }),
    [focusSessions],
  );

  return (
    <div data-aivo-workspace="parent" className="theme-workspace flex min-h-screen bg-canvas text-ink">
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
        isVisible={isVisible}
      />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <ParentTopbar user={user} />
        {/* Left-anchored against the sidebar (design: one ~24px gutter, no
            centered float) — max-w only stops ultra-wide stretching. */}
        <main id="main" className={`w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 ${CONTENT_BOTTOM_PADDING}`}>
          <RevokedNotice />
          {/* One-time third-party-AI question for families whose consent
              predates the AI disclosure (owner decision 2026-12-03). */}
          <ThirdPartyAiConsentPrompt />
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * The learner the parent had selected is no longer authorized — the grant was
 * revoked, or the learner was removed. We fell back to their first authorized
 * learner; saying so is the point. Swapping which child's data is on screen
 * without a word is how a parent ends up reading the wrong report.
 */
export function RevokedNotice() {
  const { notice, dismissNotice, activeLearner } = useParentLearners();
  if (notice !== "access.revoked") return null;
  return (
    <div className="mb-5">
      <AccessRevoked learnerName={activeLearner?.firstName} onDismiss={dismissNotice} />
    </div>
  );
}
