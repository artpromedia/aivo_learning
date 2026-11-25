"use client";

import * as React from "react";
import * as api from "@/lib/api";
import type { HomeworkSessionStateSnapshot } from "@/lib/api";
import type {
  HomeworkProblem,
  HomeworkWorkRecord,
  HomeworkWorkView,
} from "@/lib/contracts/types";
import { homeworkProblemNumber } from "@/lib/contracts/types";
import { buildHomeworkWorkEnvelope, type HomeworkWorkDraft } from "./homeworkWorkModel";

type SaveState = "idle" | "saving" | "saved" | "failed" | "too_large" | "artifact_local" | "stale" | "stale_question" | "rebind";
type WorkSnapshot = { problem: HomeworkProblem; draft: HomeworkWorkDraft };

function errorCode(result: { status: string; error?: { code?: string; details?: unknown } }): string | null {
  if (result.status !== "error") return null;
  if (typeof result.error?.code === "string") return result.error.code;
  const details = result.error?.details;
  if (!details || typeof details !== "object") return null;
  const code = (details as Record<string, unknown>).code;
  return typeof code === "string" ? code : null;
}

export function useHomeworkServerWork(input: {
  sessionId: string;
  sessionWork?: HomeworkWorkView | null;
  assignmentId: string;
  learnerId: string;
  problems: HomeworkProblem[];
  onSessionState?: (snapshot: HomeworkSessionStateSnapshot) => void;
}) {
  const [records, setRecords] = React.useState<Record<string, HomeworkWorkRecord>>(
    () => input.sessionWork?.items ?? {},
  );
  const [states, setStates] = React.useState<Record<string, SaveState>>({});
  const [conflicts, setConflicts] = React.useState<Record<string, HomeworkWorkRecord>>({});
  const recordsRef = React.useRef(records);
  const acknowledgedRef = React.useRef<Record<string, number>>(
    Object.fromEntries(Object.entries(input.sessionWork?.items ?? {}).map(([key, record]) => [key, record.workRevision])),
  );
  const pendingRef = React.useRef<Record<string, WorkSnapshot>>({});
  const timersRef = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const queuesRef = React.useRef<Record<string, Promise<unknown>>>({});
  const scopeRef = React.useRef(`${input.learnerId}:${input.assignmentId}:${input.sessionId}`);
  const onSessionStateRef = React.useRef(input.onSessionState);
  onSessionStateRef.current = input.onSessionState;
  const problemsRef = React.useRef(input.problems);
  problemsRef.current = input.problems;
  const sessionWorkRef = React.useRef(input.sessionWork);
  sessionWorkRef.current = input.sessionWork;
  const hasServerWork = input.sessionWork != null;
  const problemReadKey = input.problems
    .map((problem, index) => `${homeworkProblemNumber(problem, index + 1)}:${problem.questionId ?? ""}:${problem.questionRevision ?? ""}`)
    .join("|");
  const sessionWorkReadKey = input.sessionWork
    ? `${input.sessionWork.adapter}:${input.sessionWork.contract}:${Object.entries(input.sessionWork.items)
        .map(([itemNumber, record]) => `${itemNumber}:${record.workId}:${record.workRevision}:${record.questionId}:${record.questionRevision}`)
        .join("|")}`
    : "absent";

  React.useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  React.useEffect(() => {
    const scope = `${input.learnerId}:${input.assignmentId}:${input.sessionId}`;
    const problems = problemsRef.current;
    const sessionWork = sessionWorkRef.current;
    if (scopeRef.current !== scope) {
      scopeRef.current = scope;
      recordsRef.current = sessionWork?.items ?? {};
      acknowledgedRef.current = {};
      pendingRef.current = {};
      setRecords(recordsRef.current);
      setStates({});
      setConflicts({});
    }
    const incoming = sessionWork?.items;
    if (incoming) {
      recordsRef.current = incoming;
      for (const [itemNumber, record] of Object.entries(incoming)) {
        acknowledgedRef.current[itemNumber] = record.workRevision;
      }
      setRecords(incoming);
      const knownRevisions = { ...acknowledgedRef.current };
      void Promise.all(problems.map(async (problem, index) => {
        const itemNumber = String(homeworkProblemNumber(problem, index + 1));
        const result = await api.getHomeworkWork(input.sessionId, itemNumber);
        return result.status === "success" ? result.data?.items?.[itemNumber] : undefined;
      })).then((loaded) => {
        if (scopeRef.current !== scope) return;
        const next = { ...recordsRef.current };
        let changed = false;
        loaded.forEach((record, index) => {
          if (!record) return;
          const problem = problems[index];
          if (!problem) return;
          const itemNumber = String(homeworkProblemNumber(problem, index + 1));
          if (acknowledgedRef.current[itemNumber] !== knownRevisions[itemNumber]) return;
          next[itemNumber] = record;
          acknowledgedRef.current[itemNumber] = record.workRevision;
          changed = true;
        });
        if (changed) {
          recordsRef.current = next;
          setRecords(next);
        }
      });
    }
  }, [input.learnerId, input.assignmentId, input.sessionId, problemReadKey, sessionWorkReadKey]);

  React.useEffect(
    () => () => {
      for (const timer of Object.values(timersRef.current)) clearTimeout(timer);
    },
    [],
  );

  const updateRecord = React.useCallback((itemNumber: string, record: HomeworkWorkRecord) => {
    acknowledgedRef.current[itemNumber] = record.workRevision;
    recordsRef.current = { ...recordsRef.current, [itemNumber]: record };
    setRecords(recordsRef.current);
  }, []);

  const save = React.useCallback(async (itemNumber: string, snapshot: WorkSnapshot, baseRevisionOverride?: number) => {
    if (!hasServerWork) return false;
    const prior = queuesRef.current[itemNumber] ?? Promise.resolve();
    const operation = prior.catch(() => undefined).then(async () => {
      const { problem, draft } = snapshot;
      if (typeof problem.questionRevision !== "number" || !problem.questionId) {
        setStates((current) => ({ ...current, [itemNumber]: "failed" }));
        return false;
      }
      setStates((current) => ({ ...current, [itemNumber]: "saving" }));
      const result = await api.saveHomeworkWork(input.sessionId, {
        itemNumber,
        questionRevision: problem.questionRevision,
        questionId: problem.questionId,
        baseRevision: baseRevisionOverride ?? acknowledgedRef.current[itemNumber] ?? 0,
        value: buildHomeworkWorkEnvelope(draft),
      });
    if (result.status === "success" && result.data?.work) {
        updateRecord(itemNumber, result.data.work);
        setConflicts((current) => {
          const next = { ...current };
          delete next[itemNumber];
          return next;
        });
        setStates((current) => ({ ...current, [itemNumber]: "saved" }));
        return true;
      }

      const code = errorCode(result);
      if (code === "stale_work_revision") {
        const refreshed = await api.getHomeworkWork(input.sessionId, itemNumber);
        const record = refreshed.status === "success" ? refreshed.data?.items?.[itemNumber] : undefined;
        if (record) {
          updateRecord(itemNumber, record);
          setConflicts((current) => ({ ...current, [itemNumber]: record }));
        }
        setStates((current) => ({ ...current, [itemNumber]: "stale" }));
      } else if (code === "work_rebind_required") {
        const refreshed = await api.getHomeworkWork(input.sessionId, itemNumber);
        const record = refreshed.status === "success" ? refreshed.data?.items?.[itemNumber] : undefined;
        if (record) updateRecord(itemNumber, record);
        setStates((current) => ({ ...current, [itemNumber]: "rebind" }));
      } else if (code === "work_too_large") {
        setStates((current) => ({ ...current, [itemNumber]: "too_large" }));
      } else if (code === "work_artifact_kind_not_supported" || code === "work_artifact_not_authorized") {
        setStates((current) => ({ ...current, [itemNumber]: "artifact_local" }));
      } else if (code === "stale_question_revision") {
        const refreshed = await api.getHomeworkSessionState(input.sessionId);
        if (refreshed.status === "success" && refreshed.data) {
          onSessionStateRef.current?.(refreshed.data);
        }
        const refreshedWork = refreshed.status === "success" ? refreshed.data?.work : null;
        if (refreshedWork?.items) {
          recordsRef.current = refreshedWork.items;
          for (const [key, record] of Object.entries(refreshedWork.items)) {
            acknowledgedRef.current[key] = record.workRevision;
          }
          setRecords(refreshedWork.items);
        }
        setStates((current) => ({ ...current, [itemNumber]: "stale_question" }));
      } else {
        setStates((current) => ({ ...current, [itemNumber]: "failed" }));
      }
      if (!pendingRef.current[itemNumber]) pendingRef.current[itemNumber] = snapshot;
      return false;
    });
    queuesRef.current[itemNumber] = operation;
    return operation;
  }, [hasServerWork, input.sessionId, updateRecord]);

  const schedule = React.useCallback((problem: HomeworkProblem, index: number, draft: HomeworkWorkDraft, immediate = false) => {
    if (!hasServerWork) return;
    const itemNumber = String(homeworkProblemNumber(problem, index + 1));
    const snapshot = { problem, draft };
    pendingRef.current[itemNumber] = snapshot;
    if (timersRef.current[itemNumber]) clearTimeout(timersRef.current[itemNumber]);
    setStates((current) => ({ ...current, [itemNumber]: "saving" }));
    const run = () => {
      delete timersRef.current[itemNumber];
      const latest = pendingRef.current[itemNumber];
      if (!latest) return;
      delete pendingRef.current[itemNumber];
      void save(itemNumber, latest);
    };
    if (immediate) run();
    else timersRef.current[itemNumber] = setTimeout(run, 450);
  }, [hasServerWork, save]);

  const flushItem = React.useCallback(async (problem: HomeworkProblem, index: number) => {
    const itemNumber = String(homeworkProblemNumber(problem, index + 1));
    if (hasServerWork && !recordsRef.current[itemNumber] && !pendingRef.current[itemNumber] && !queuesRef.current[itemNumber]) {
      const saved = await save(itemNumber, {
        problem,
        draft: { selectedChoiceIndex: null, answerText: "", notes: "" },
      });
      if (!saved) return false;
    }
    if (timersRef.current[itemNumber]) {
      clearTimeout(timersRef.current[itemNumber]);
      delete timersRef.current[itemNumber];
    }
    const snapshot = pendingRef.current[itemNumber];
    if (snapshot) {
      delete pendingRef.current[itemNumber];
      const saved = await save(itemNumber, snapshot);
      if (!saved) return false;
    }
    const inFlight = await queuesRef.current[itemNumber];
    return inFlight !== false;
  }, [hasServerWork, save]);

  const retryMine = React.useCallback(async (problem: HomeworkProblem, index: number, draft: HomeworkWorkDraft) => {
    const itemNumber = String(homeworkProblemNumber(problem, index + 1));
    const record = conflicts[itemNumber];
    if (!record) return false;
    const snapshot = { problem, draft };
    pendingRef.current[itemNumber] = snapshot;
    const saved = await save(itemNumber, snapshot, record.workRevision);
    return saved;
  }, [conflicts, save]);

  const acceptSaved = React.useCallback((itemNumber: string) => {
    const record = conflicts[itemNumber];
    if (!record) return null;
    setConflicts((current) => {
      const next = { ...current };
      delete next[itemNumber];
      return next;
    });
    setStates((current) => ({ ...current, [itemNumber]: "saved" }));
    return record;
  }, [conflicts]);

  const getRecord = React.useCallback((itemNumber: string) => recordsRef.current[itemNumber], []);

  const refreshSessionState = React.useCallback(async () => {
    const result = await api.getHomeworkSessionState(input.sessionId);
    if (result.status === "success" && result.data) {
      onSessionStateRef.current?.(result.data);
      if (result.data.work?.items) {
        recordsRef.current = result.data.work.items;
        for (const [itemNumber, record] of Object.entries(result.data.work.items)) {
          acknowledgedRef.current[itemNumber] = record.workRevision;
        }
        setRecords(result.data.work.items);
      }
      return result.data;
    }
    return null;
  }, [input.sessionId]);

  const reloadItem = React.useCallback(async (itemNumber: string) => {
    const result = await api.getHomeworkWork(input.sessionId, itemNumber);
    const record = result.status === "success" ? result.data?.items?.[itemNumber] : undefined;
    if (!record) return null;
    updateRecord(itemNumber, record);
    if (!record.current || !record.rebindRequired) {
      setConflicts((current) => ({ ...current, [itemNumber]: record }));
    }
    setStates((current) => ({ ...current, [itemNumber]: record.rebindRequired ? "rebind" : "stale" }));
    return record;
  }, [input.sessionId, updateRecord]);

  const rebind = React.useCallback(async (problem: HomeworkProblem, index: number) => {
    const itemNumber = String(homeworkProblemNumber(problem, index + 1));
    const record = recordsRef.current[itemNumber];
    if (!record || typeof problem.questionRevision !== "number" || !problem.questionId) return false;
    const result = await api.rebindHomeworkWork(input.sessionId, {
      itemNumber,
      questionRevision: problem.questionRevision,
      questionId: problem.questionId,
      baseRevision: record.workRevision,
    });
    if (result.status !== "success" || !result.data?.work) return false;
    updateRecord(itemNumber, result.data.work);
    setStates((current) => ({ ...current, [itemNumber]: "saved" }));
    return true;
  }, [input.sessionId, updateRecord]);

  const flushAll = React.useCallback(async () => {
    const itemNumbers = Object.keys(pendingRef.current);
    const results = await Promise.all(itemNumbers.map(async (itemNumber) => {
      if (timersRef.current[itemNumber]) {
        clearTimeout(timersRef.current[itemNumber]);
        delete timersRef.current[itemNumber];
      }
      const snapshot = pendingRef.current[itemNumber];
      if (!snapshot) return true;
      delete pendingRef.current[itemNumber];
      return save(itemNumber, snapshot);
    }));
    const inFlight = await Promise.all(Object.values(queuesRef.current));
    return results.every(Boolean) && inFlight.every((result) => result !== false);
  }, [save]);

  return {
    hasServerWork,
    records,
    getRecord,
    refreshSessionState,
    reloadItem,
    states,
    conflicts,
    schedule,
    flushItem,
    flushAll,
    retryMine,
    acceptSaved,
    rebind,
  };
}
