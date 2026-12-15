"use client";

import { areaStateForError } from "@aivo/ui-state-contracts";
import { useTranslations } from "next-intl";
import { readAccessIssue, ReadAccessMessage, SignInLink } from "@/components/states/ReadAccess";
import { useResult } from "@/lib/api/useResult";
import type { Result } from "@/lib/contracts/types";
import { TeacherStatePanel } from "./ui/TeacherPage";

/** Only an explicit successful array can establish an empty classroom or report list. */
export function useTeacherList<T>(read: () => Promise<Result<T[]>>) {
  const result = useResult(read, []);
  const rows = result.status === "success" && Array.isArray(result.data) ? result.data : undefined;
  return {
    rows,
    loading: result.status === "loading",
    failed: result.status !== "loading" && !rows,
    errorCode: result.error?.code,
    reload: result.reload,
  };
}

export function TeacherReadFailure({ title, read }: {
  title: string;
  read: { errorCode?: string; reload: () => void };
}) {
  const t = useTranslations("teacher.states");
  const states = useTranslations("states.data");
  const tc = useTranslations("common");
  const access = readAccessIssue(read.errorCode);
  if (access === "signedOut") {
    return (
      <TeacherStatePanel
        kind="denied"
        title={title}
        body={<ReadAccessMessage issue={access} />}
        action={<SignInLink />}
      />
    );
  }
  if (access === "denied" || areaStateForError(read.errorCode) === "denied") {
    return <TeacherStatePanel kind="denied" title={t("deniedTitle")} body={t("deniedBody")} />;
  }
  return (
    <TeacherStatePanel
      kind="unavailable"
      title={title}
      body={states("unavailable")}
      onRetry={read.reload}
      retryLabel={tc("actions.tryAgain")}
    />
  );
}
