"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { areaStateForError, TEACHER_IDS, type TeacherArea, type TeacherAreaState } from "@aivo/ui-state-contracts";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * TeacherStateRegion (design/e2e-state-contracts docs 05 + 09): one wrapper
 * per teacher content area that renders EXACTLY ONE state at a time under a
 * locale-stable root id (`teacher-<area>-root-<state>` + data-state), so the
 * suites assert semantics, never copy.
 *
 * The typed-failure split is the point: a 403 renders `denied` — a calm
 * "this area belongs to another role" card with NO retry (retrying a 403
 * lies) — while 5xx/network renders `unavailable` with the caller's retry.
 * The caller keeps its existing Loading/Empty/Error JSX as slots, so no
 * visual changes ride along; `ready` children render ONLY on success, which
 * also closes the old stale-rows-beside-an-error gap.
 */
export interface TeacherStateRegionProps {
  area: TeacherArea;
  status: "loading" | "error" | "success";
  /** `useResult().error.code` — SVC_403 splits to denied, all else unavailable. */
  errorCode?: string;
  /** True when a successful read returned nothing to list. */
  empty: boolean;
  loading: React.ReactNode;
  unavailable: React.ReactNode;
  emptyView: React.ReactNode;
  /** Override the default denied card (rarely needed). */
  denied?: React.ReactNode;
  children: React.ReactNode;
}

export function TeacherStateRegion({
  area,
  status,
  errorCode,
  empty,
  loading,
  unavailable,
  emptyView,
  denied,
  children,
}: TeacherStateRegionProps) {
  const t = useTranslations("teacher.states");
  const state: TeacherAreaState =
    status === "loading" ? "loading" : status === "error" ? areaStateForError(errorCode) : empty ? "empty" : "ready";
  return (
    <div data-testid={TEACHER_IDS.rootFor(area, state)} data-state={state} aria-busy={state === "loading" || undefined}>
      {state === "loading" && loading}
      {state === "unavailable" && <div role="alert">{unavailable}</div>}
      {state === "denied" &&
        (denied ?? (
          <PermissionDenied
            title={t("deniedTitle")}
            body={t("deniedBody")}
            actionLabel={t("deniedCta")}
            actionHref="/teacher"
            actionTestId={TEACHER_IDS.deniedHome}
          />
        ))}
      {state === "empty" && emptyView}
      {state === "ready" && children}
    </div>
  );
}
