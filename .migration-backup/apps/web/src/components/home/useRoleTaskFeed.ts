"use client";

import * as React from "react";
import * as api from "@/lib/api";
import { unreadableFeed, type RoleTask, type RoleTaskFeed, type RoleTaskRole } from "@aivo/role-tasks";
import type { Result } from "@/lib/contracts/types";
import { READ_TIMEOUT_MS, timeoutError } from "@/lib/api/wire/timeout";

type FeedState = { status: "loading" | "error" | "success"; data?: RoleTaskFeed; error?: Result<RoleTaskFeed>["error"] };

function boundedRead<T>(request: Promise<Result<T>>): Promise<Result<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ status: "error", error: timeoutError() });
    }, READ_TIMEOUT_MS);
    request.then(
      (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Could not load tasks" } });
      },
    );
  });
}

export function useRoleTaskFeed(role: RoleTaskRole, learnerId?: string, enabled = true) {
  const [state, setState] = React.useState<FeedState>({ status: "loading" });
  const requestId = React.useRef(0);
  const civilDay = React.useRef(new Date().toDateString());
  const [, setDayTick] = React.useState(0);
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      const next = new Date().toDateString();
      if (civilDay.current !== next) {
        civilDay.current = next;
        setDayTick((value) => value + 1);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const reload = React.useCallback(async () => {
    const id = ++requestId.current;
    if (!enabled) {
      setState({ status: "success", data: unreadableFeed(role, "learner_not_selected") });
      return;
    }
    setState((current) => current.data ? { ...current, status: "loading" } : { status: "loading" });
    const first = await boundedRead(api.getRoleTasks(role, { ...(learnerId ? { learnerId } : {}), limit: 50 }));
    if (id !== requestId.current) return;
    if (first.status !== "success" || !first.data) {
      setState({ status: "error", error: first.error });
      return;
    }
    const feed = first.data;
    const collected = new Map<string, RoleTask>(feed.tasks.map((task) => [task.id, task]));
    const coverage = new Map(feed.coverage.map((item) => [item.kind, item]));
    for (const item of feed.coverage) {
      if (item.verdict !== "available" || !item.nextCursor) continue;
      let cursor: string | null = item.nextCursor;
      const seenCursors = new Set<string>();
      let restarted = false;
      let failed = false;
      while (cursor) {
        if (seenCursors.has(cursor)) {
          coverage.set(item.kind, { ...item, verdict: "unavailable", reason: "continuation_failed", complete: false, nextCursor: null });
          failed = true;
          break;
        }
        seenCursors.add(cursor);
        let page: Result<RoleTaskFeed> = await boundedRead(api.getRoleTasks(role, {
          ...(learnerId ? { learnerId } : {}),
          kind: item.kind,
          limit: 50,
          cursor,
        }));
        if (page.status !== "success" && page.error?.code === "SVC_400" && !restarted) {
          restarted = true;
          page = await boundedRead(api.getRoleTasks(role, {
            ...(learnerId ? { learnerId } : {}),
            kind: item.kind,
            limit: 50,
          }));
          for (const [taskId, task] of collected) if (task.kind === item.kind) collected.delete(taskId);
        }
        if (id !== requestId.current) return;
        if (page.status !== "success" || !page.data) {
          coverage.set(item.kind, { ...item, verdict: "unavailable", reason: "continuation_failed", complete: false, nextCursor: null });
          failed = true;
          break;
        }
        for (const task of page.data.tasks) collected.set(task.id, task);
        const next = page.data.coverage.find((entry) => entry.kind === item.kind);
        if (next) {
          coverage.set(item.kind, next);
          cursor = next.nextCursor ?? null;
        } else {
          cursor = null;
        }
      }
      if (!failed) {
        const totalCount = [...collected.values()].filter((task) => task.kind === item.kind).length;
        coverage.set(item.kind, {
          ...(coverage.get(item.kind) ?? item),
          complete: true,
          nextCursor: null,
          totalCount,
        });
      }
    }
    if (id === requestId.current) {
      setState({ status: "success", data: { ...feed, tasks: [...collected.values()], coverage: [...coverage.values()] } });
    }
  }, [role, learnerId, enabled, civilDay.current]);

  React.useEffect(() => {
    void reload();
    const refresh = () => void reload();
    window.addEventListener("aivo:role-task-feed-reload", refresh);
    return () => {
      requestId.current += 1;
      window.removeEventListener("aivo:role-task-feed-reload", refresh);
    };
  }, [reload]);

  return { ...state, reload };
}
