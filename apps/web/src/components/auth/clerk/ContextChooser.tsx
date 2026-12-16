"use client";

/**
 * Role & context chooser (design contract screen G). Fed EXCLUSIVELY by the
 * server-authorized exchange contexts (the server page maps identity-svc's
 * response before rendering — nothing here comes from client input). States:
 * multi-role, parent-learners, teacher-schools, access-pending.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Hourglass } from "lucide-react";
import type { Role } from "@/lib/contracts/types";
import { roleHome } from "@/lib/auth/roles";
import { writeContextMemory, clearContextMemory } from "@/lib/auth/context-memory";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { documentNavigation } from "@/lib/auth/document-navigation";
import { Banner } from "./Banner";
import { ContextOption, type ContextTint } from "./ContextOption";
import { FocusHeading } from "./FocusHeading";
import { destinationForAccess } from "@/lib/auth/access-destination";
import { AccessStepText } from "../AccessStepText";
import { StatusCard } from "./StatusCard";

export interface ChooserWorkspace {
  tenantId: string;
  tenantName: string;
  /** Already mapped to the web Role union by the SERVER page. */
  role: Role;
  current: boolean;
}

export interface ChooserLearner {
  id: string;
  name: string;
}

const ROLE_TINT: Partial<Record<Role, ContextTint>> = {
  parent: "violet",
  caregiver: "violet",
  teacher: "teal",
  therapist: "sky",
};

export function ContextChooser({
  workspaces,
  learners,
  accessPending,
  schools,
  adultUserId,
  activeTenantId,
  accessV2 = false,
  oneProduct = false,
  preferred = null,
}: {
  workspaces: ChooserWorkspace[];
  learners: ChooserLearner[];
  accessPending: boolean;
  schools: string[];
  /** Adult AIVO UUID — keys the last-learner device memory (contract 05). */
  adultUserId: string;
  /** Active tenant recorded alongside the remembered learner (IDs only). */
  activeTenantId: string | null;
  accessV2?: boolean;
  oneProduct?: boolean;
  preferred?: string | null;
}) {
  const t = useTranslations("auth.context");
  const access = useTranslations("auth.access");
  const tRoles = useTranslations("auth.roles");
  const router = useRouter();
  const [switching, setSwitching] = React.useState<string | null>(null);
  const [switchError, setSwitchError] = React.useState(false);

  if (accessPending) {
    return (
      <StatusCard
        tone="info"
        icon={<Hourglass className="size-8" aria-hidden />}
        title={t("pendingTitle")}
        body={accessV2 ? access("useInvite") : t("pendingBody")}
        primary={accessV2 ? { label: access("contactSupport"), onPress: () => router.push("/contact?topic=access") } : { label: t("pendingCta"), onPress: () => router.push("/signout") }}
      />
    );
  }

  const roleLabel = (role: Role): string => {
    switch (role) {
      case "parent":
      case "caregiver":
      case "teacher":
      case "therapist":
      case "community_facilitator":
      case "learner":
        return tRoles(role);
      default:
        return t("adminRole");
    }
  };

  const chooseWorkspace = async (ws: ChooserWorkspace) => {
    if (switching) return;
    setSwitchError(false);
    trackAuthEvent("auth_role_context_selected", { roleType: ws.role });
    trackAuthEvent("auth_context_selected", { kind: "workspace", method: "chosen" });
    // Switching role/workspace invalidates the last-learner convenience
    // memory (05: roles change capability; multi-role never auto-restores).
    clearContextMemory(adultUserId);
    if (ws.current) {
      // Full document load out of the auth surface (see WelcomeScreen).
      documentNavigation.replace(accessV2 ? destinationForAccess(ws.role, preferred) : roleHome(ws.role));
      return;
    }
    setSwitching(ws.tenantId);
    try {
      // Existing server-authorized re-scope: identity-svc validates the
      // membership and the BFF swaps the cookie — nothing trusted from here.
      const res = await fetch("/api/auth/switch-workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId: ws.tenantId }),
      });
      if (!res.ok) {
        setSwitchError(true);
        return;
      }
      const body = (await res.json()) as { data?: { role?: string } };
      const role = (body.data?.role ?? ws.role) as Role;
      // The BFF just swapped the session cookie: a fresh document request
      // evaluates it and ships the full app catalog.
      documentNavigation.replace(accessV2 ? destinationForAccess(role, preferred) : roleHome(role));
    } catch {
      setSwitchError(true);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <>
      <FocusHeading className="aivo-access-heading text-center font-heading text-3xl font-bold text-ink">
        {oneProduct ? <AccessStepText name="choose" /> : t("multiTitle")}
      </FocusHeading>
      <p className="aivo-access-lede mt-2 text-center text-base text-muted">
        {oneProduct ? <AccessStepText name="options" /> : t("multiSubtitle")}
      </p>

      {switchError && (
        <Banner tone="error" className="mt-4">
          {t("switchError")}
        </Banner>
      )}

      <div className="mt-6 space-y-3" aria-busy={switching !== null}>
        {workspaces.map((ws) => (
          <ContextOption
            key={`${ws.tenantId}:${ws.role}`}
            initial={roleLabel(ws.role).slice(0, 1)}
            name={roleLabel(ws.role)}
            sub={
              schools.length > 1 && (ws.role === "teacher" || ws.role === "therapist")
                ? t("multiSchools", { name: ws.tenantName, count: schools.length })
                : ws.tenantName
            }
            tint={ROLE_TINT[ws.role] ?? "amber"}
            onPress={() => void chooseWorkspace(ws)}
          />
        ))}
      </div>

      {learners.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-muted">
            {t("learnersHeading")}
          </h2>
          <div className="space-y-3">
            {learners.map((learner) => (
              <ContextOption
                key={learner.id}
                initial={learner.name.slice(0, 1) || "?"}
                name={learner.name}
                sub={t("learnerSub")}
                tint="amber"
                onPress={() => {
                  // Last-learner device memory (05): explicit choice writes
                  // IDs ONLY — the learner's name never touches storage.
                  writeContextMemory(adultUserId, {
                    learnerId: learner.id,
                    tenantId: activeTenantId,
                  });
                  // No learner id in analytics — contract §7.
                  trackAuthEvent("auth_learner_context_selected", {});
                  trackAuthEvent("auth_context_selected", { kind: "learner", method: "chosen" });
                  router.push("/signin/learner");
                }}
              />
            ))}
          </div>
        </div>
      )}

      <p className="mt-5 text-center text-sm text-muted">{t("grantNote")}</p>
    </>
  );
}
