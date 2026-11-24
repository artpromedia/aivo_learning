import type { ConstructAnswer, RoleAssessmentAnswers } from "./constructs.js";
import type { RequestScope } from "./types.js";

export interface DraftContent {
  cells: RoleAssessmentAnswers;
  cursor: string | null;
}

export interface DraftSnapshot extends DraftContent {
  scope: RequestScope;
  version: number;
  savedAt: string | null;
}

export interface LocalDraft extends DraftContent {
  stamp?: string;
  base: DraftSnapshot;
}

export interface DraftStorage {
  read(scope: RequestScope): Promise<LocalDraft | null>;
  write(
    scope: RequestScope,
    draft: LocalDraft,
    expectedStamp?: string | null,
  ): Promise<void>;
  remove(scope: RequestScope): Promise<void>;
  clearOwner(tenantId: string, respondentId: string): Promise<void>;
}

export interface DraftTransport {
  read(scope: RequestScope): Promise<DraftSnapshot>;
  write(
    scope: RequestScope,
    data: DraftContent & { expectedVersion: number },
  ): Promise<DraftSnapshot>;
}

export type DraftStatus =
  | "loading"
  | "ready"
  | "saving-device"
  | "saved-device"
  | "syncing"
  | "synced"
  | "device-error"
  | "sync-error"
  | "auth-required"
  | "conflict"
  | "revoked";

export interface DraftView extends DraftContent {
  version: number;
  status: DraftStatus;
  dirty: boolean;
  savedAt: string | null;
  conflictKeys: string[];
  conflictRemote?: RoleAssessmentAnswers;
}

export interface DraftSession {
  getSnapshot(): DraftView;
  subscribe(listener: () => void): () => void;
  open(): Promise<void>;
  setAnswer(key: string, value: ConstructAnswer | null): void;
  setCursor(key: string | null): void;
  flush(): Promise<boolean>;
  saveAndExit(): Promise<boolean>;
  retry(): Promise<boolean>;
  resolve(choice: "local" | "server"): Promise<boolean>;
  setOnline(online: boolean): void;
  dispose(): void;
  revoke(): Promise<void>;
}

export function draftOwnerKey(tenantId: string, respondentId: string): string {
  return JSON.stringify([tenantId, respondentId]);
}

export function pickDraftScope(s: RequestScope): RequestScope {
  const {
    tenantId,
    learnerId,
    source,
    cycleId,
    requestId,
    respondentId,
    role,
    revision,
  } = s;
  return {
    tenantId,
    learnerId,
    source,
    cycleId,
    requestId,
    respondentId,
    role,
    revision,
  };
}

export function draftScopeKey(s: RequestScope): string {
  return JSON.stringify([
    s.tenantId,
    s.learnerId,
    s.source,
    s.cycleId,
    s.requestId,
    s.respondentId,
    s.role,
    s.revision,
  ]);
}

export class ConcurrentDeviceDraft extends Error {
  constructor() {
    super("This draft changed in another local session");
  }
}
function editStamp(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)
  );
}

export class DraftTransportError extends Error {
  readonly reason: "conflict" | "auth-required" | "revoked" | "unavailable";
  readonly current?: DraftSnapshot;
  constructor(reason: DraftTransportError["reason"], current?: DraftSnapshot) {
    super(reason);
    this.reason = reason;
    this.current = current;
  }
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, ordered(v)]),
    );
  }
  return value;
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const clean = (a: DraftContent, b: DraftContent) =>
  a.cursor === b.cursor && same(a.cells, b.cells);

/** Keep independent answer cells from competing writers; never choose an overlapping answer silently. */
function mergeEdits(
  previous: DraftContent,
  local: DraftContent,
  other: DraftContent,
  choice?: "local" | "server",
) {
  const fields = new Set([
    ...Object.keys(previous.cells),
    ...Object.keys(local.cells),
    ...Object.keys(other.cells),
  ]);
  const cells: RoleAssessmentAnswers = {},
    conflicts: string[] = [];
  for (const key of fields) {
    const mine = local.cells[key],
      theirs = other.cells[key],
      was = previous.cells[key];
    const changed = !same(mine, was),
      clash = changed && !same(theirs, was) && !same(mine, theirs);
    if (clash) conflicts.push(key);
    const value = changed && (!clash || choice === "local") ? mine : theirs;
    if (value !== undefined)
      Object.defineProperty(cells, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
  return {
    conflicts,
    value: {
      cells,
      cursor: local.cursor === previous.cursor ? other.cursor : local.cursor,
    },
  };
}

function validSnap(
  value: unknown,
  scope: RequestScope,
): value is DraftSnapshot {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<DraftSnapshot>;
  return (
    !!s.scope &&
    draftScopeKey(s.scope) === draftScopeKey(scope) &&
    Number.isSafeInteger(s.version) &&
    (s.version ?? -1) >= 0 &&
    !!s.cells &&
    typeof s.cells === "object" &&
    !Array.isArray(s.cells) &&
    (s.cursor === null || typeof s.cursor === "string") &&
    (s.savedAt === null || typeof s.savedAt === "string")
  );
}

export type DraftHttp = (
  path: string,
  init: {
    method: "GET" | "PUT";
    headers: Record<string, string>;
    body?: string;
    cache?: "no-store";
  },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function createDraftTransport(request: DraftHttp): DraftTransport {
  async function send(
    scope: RequestScope,
    input?: DraftContent & { expectedVersion: number },
  ) {
    scope = pickDraftScope(scope);
    const query = Object.entries(scope)
      .map(
        ([key, value]) =>
          encodeURIComponent(key) + "=" + encodeURIComponent(String(value)),
      )
      .join("&");
    const url =
      "/api/prelearner/requests/" +
      encodeURIComponent(scope.requestId) +
      "/draft";
    const response = await request(
      input ? url : url + "?" + query,
      input
        ? {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ ...input, scope }),
            cache: "no-store",
          }
        : {
            method: "GET",
            headers: { Accept: "application/json" },
            cache: "no-store",
          },
    );
    if (response.status === 401) throw new DraftTransportError("auth-required");
    if ([403, 404, 410].includes(response.status))
      throw new DraftTransportError("revoked");
    if (response.status === 409) {
      const data = (await response.json()) as { current?: unknown } | null;
      if (validSnap(data?.current, scope))
        throw new DraftTransportError("conflict", data.current);
      // The request version/consent/collection itself is no longer writable.
      throw new DraftTransportError("revoked");
    }
    if (!response.ok) throw new DraftTransportError("unavailable");
    const result = await response.json();
    if (!validSnap(result, scope)) throw new DraftTransportError("unavailable");
    return result;
  }
  return {
    read: (scope) => send(scope),
    write: (scope, payload) => send(scope, payload),
  };
}

// Both adapters call this synchronously before they erase an account. Late acknowledgements or
// timers from the previous account cannot repopulate the cache after sign-out.
const sessions = new WeakMap<DraftStorage, Map<string, Set<() => void>>>();
export function invalidateDraftSessions(
  storage: DraftStorage,
  tenantId: string,
  respondentId: string,
): void {
  const set = sessions.get(storage)?.get(draftOwnerKey(tenantId, respondentId));
  if (set) for (const invalidate of [...set]) invalidate();
}

export function invalidateActorDraftSessions(
  storage: DraftStorage,
  respondentId?: string,
): void {
  const owners = sessions.get(storage);
  if (!owners) return;
  for (const [id, set] of [...owners]) {
    if (respondentId === undefined || JSON.parse(id)[1] === respondentId)
      for (const invalidate of [...set]) invalidate();
  }
}

export function createDraftSession(
  scope: RequestScope,
  storage: DraftStorage,
  transport: DraftTransport,
  delay = 600,
): DraftSession {
  scope = pickDraftScope(scope);
  const blank = (): DraftSnapshot => ({
    scope,
    version: 0,
    cells: {},
    cursor: null,
    savedAt: null,
  });
  let base = blank(),
    working: DraftContent = { cells: {}, cursor: null };
  let view: DraftView,
    status: DraftStatus = "loading",
    initialized = false,
    online = true,
    disposed = false;
  let pendingRemote: DraftSnapshot | undefined,
    conflictKeys: string[] = [];
  let disk: LocalDraft | null = null,
    pendingDisk: LocalDraft | null = null;
  let backoff = 1500;
  let generation = 0,
    localSequence = 0,
    durableSequence = 0,
    deviceFailed = false,
    detached = false;
  let localWork: Promise<boolean> = Promise.resolve(true),
    networkWork: Promise<boolean> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const ownerKey = draftOwnerKey(scope.tenantId, scope.respondentId);
  const byOwner = sessions.get(storage) ?? new Map<string, Set<() => void>>();
  sessions.set(storage, byOwner);
  const active = byOwner.get(ownerKey) ?? new Set<() => void>();
  byOwner.set(ownerKey, active);

  function removeSession() {
    active.delete(invalidate);
    if (active.size === 0 && byOwner.get(ownerKey) === active)
      byOwner.delete(ownerKey);
  }
  function publish(next: DraftStatus = status) {
    status = next;
    const hidden =
      !initialized || ["revoked", "auth-required", "loading"].includes(status);
    view = {
      cells: hidden ? {} : working.cells,
      cursor: hidden ? null : working.cursor,
      version: hidden ? 0 : base.version,
      savedAt: hidden ? null : base.savedAt,
      status,
      dirty: !hidden && !clean(base, working),
      conflictKeys: hidden ? [] : [...conflictKeys],
      conflictRemote:
        (pendingDisk || pendingRemote) && !hidden
          ? Object.fromEntries(
              conflictKeys.flatMap((key) => {
                const cell = (pendingDisk || pendingRemote)?.cells[key];
                return cell ? [[key, clone(cell)]] : [];
              }),
            )
          : undefined,
    };

    for (const listener of listeners) listener();
  }
  function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
  }
  function invalidate() {
    generation++;
    disposed = true;
    initialized = false;
    cancelTimer();
    pendingRemote = undefined;
    pendingDisk = null;
    disk = null;
    conflictKeys = [];
    working = { cells: {}, cursor: null };
    base = blank();
    removeSession();
    publish("revoked");
  }
  active.add(invalidate);
  publish();
  const live = (g: number) => !disposed && g === generation;
  const editable = () =>
    initialized &&
    !detached &&
    !disposed &&
    status !== "auth-required" &&
    status !== "revoked";
  const resting = (): DraftStatus =>
    deviceFailed
      ? "device-error"
      : pendingRemote || pendingDisk
        ? "conflict"
        : !clean(base, working)
          ? "saved-device"
          : base.savedAt
            ? "synced"
            : "ready";

  // Snapshot writes are serialized. The most recent in-memory view is immutable across awaits.
  // Superseded queued writes are coalesced; a persisted status is emitted only after completion.
  function persist(): Promise<boolean> {
    const g = generation,
      seq = ++localSequence;

    const write = async (): Promise<boolean> => {
      if (!live(g) || seq < localSequence) return false;
      try {
        for (let i = 0; i < 4; i++) {
          if (!live(g) || pendingDisk || seq !== localSequence) return false;
          const next: LocalDraft = {
            base,
            cells: working.cells,
            cursor: working.cursor,
            stamp: editStamp(),
          };
          try {
            await storage.write(scope, next, disk?.stamp ?? null);
            if (!live(g)) return false;
            disk = next;
            break;
          } catch (error) {
            if (!(error instanceof ConcurrentDeviceDraft) || i === 3)
              throw error;
            const other = await storage.read(scope);
            if (!live(g)) return false;
            if (!other) {
              invalidate();
              return false;
            }
            if (!validSnap(other.base, scope))
              throw new Error("Draft scope changed");
            const result = mergeEdits(disk ?? base, working, other);
            if (result.conflicts.length) {
              pendingDisk = other;
              conflictKeys = result.conflicts;
              publish("conflict");
              return false;
            }
            if (other.base.version > base.version) base = other.base;
            working = result.value;
            disk = other;
          }
        }
        durableSequence = seq;
        deviceFailed = false;
        if (
          initialized &&
          !detached &&
          seq === localSequence &&
          status !== "syncing"
        )
          publish(resting());
        return true;
      } catch {
        if (live(g) && seq === localSequence) {
          deviceFailed = true;
          if (initialized && !detached) publish("device-error");
        }
        return false;
      }
    };
    localWork = localWork.then(write, write);
    return localWork;
  }

  async function waitLocal(): Promise<boolean> {
    // A keystroke can arrive while a previous write is settling.
    for (;;) {
      const p = localWork;
      await p;
      if (p === localWork)
        return editable() && !deviceFailed && durableSequence === localSequence;
    }
  }
  function schedule() {
    cancelTimer();
    if (online && editable() && !pendingRemote && !pendingDisk)
      timer = setTimeout(() => {
        void flush();
      }, delay);
  }
  function edit(next: DraftContent) {
    if (!editable() || clean(next, working)) return;
    working = next;
    publish("saving-device");
    void persist();
    schedule();
  }

  function reconcile(
    remote: DraftSnapshot,
    choice?: "local" | "server",
  ): boolean {
    const merge = mergeEdits(base, working, remote, choice);
    if (merge.conflicts.length && !choice) {
      pendingRemote = remote;
      conflictKeys = merge.conflicts;
      publish("conflict");
      return false;
    }
    base = remote;
    working = merge.value;
    pendingRemote = undefined;
    conflictKeys = [];
    return true;
  }

  async function handleError(error: unknown, g: number): Promise<boolean> {
    if (!live(g)) return false;
    if (error instanceof DraftTransportError) {
      if (error.reason === "revoked") {
        await revoke();
        return false;
      }
      if (error.reason === "auth-required") {
        // Keep already queued local edits. Hide content immediately; a fresh authorized open restores it.
        cancelTimer();
        initialized = false;
        publish("auth-required");
        return false;
      }
    }
    if (!deviceFailed) {
      publish(online ? "sync-error" : resting());
      if (
        online &&
        editable() &&
        !clean(base, working) &&
        !pendingRemote &&
        !pendingDisk
      ) {
        cancelTimer();
        timer = setTimeout(() => {
          void flush();
        }, backoff);
        backoff = Math.min(backoff * 2, 30000);
      }
    }
    return false;
  }
  async function open() {
    if (detached || disposed || (initialized && status !== "auth-required"))
      return;
    const g = ++generation;
    initialized = false;
    cancelTimer();
    publish("loading");
    await localWork;
    if (!live(g)) return;
    let local: LocalDraft | null;
    try {
      local = await storage.read(scope);
      if (
        local &&
        (!validSnap(local.base, scope) ||
          !local.cells ||
          typeof local.cells !== "object" ||
          Array.isArray(local.cells) ||
          (local.cursor !== null && typeof local.cursor !== "string"))
      )
        throw new Error("Invalid local assessment draft");
    } catch {
      if (live(g)) publish("device-error");
      return;
    }
    if (!live(g)) return;
    disk = local;
    pendingDisk = null;
    base = local?.base ?? blank();
    working = { cells: local?.cells ?? {}, cursor: local?.cursor ?? null };
    if (!online) {
      initialized = true;
      publish(resting());
      return;
    }
    try {
      const remote = await transport.read(scope);
      if (!live(g)) return;
      if (!validSnap(remote, scope) || remote.version < base.version)
        throw new DraftTransportError("unavailable");
      initialized = true;
      if (!reconcile(remote)) return;
      await persist();
      if (live(g) && !deviceFailed && !clean(base, working)) schedule();
    } catch (error) {
      if (!live(g)) return;
      initialized = true;
      await handleError(error, g);
    }
  }

  async function sync(): Promise<boolean> {
    const g = generation;
    if (
      !editable() ||
      pendingRemote ||
      pendingDisk ||
      !online ||
      !(await waitLocal())
    )
      return false;
    // A bounded contention loop handles unrelated concurrent fields without spinning on a hot request.
    for (let attempt = 0; attempt < 4 && live(g) && editable(); attempt++) {
      if (!online || pendingRemote || pendingDisk) return false;
      if (clean(base, working)) {
        publish(resting());
        return !deviceFailed;
      }
      const sent = {
        cells: working.cells,
        cursor: working.cursor,
        expectedVersion: base.version,
      };
      publish("syncing");
      try {
        const result = await transport.write(scope, sent);
        if (!live(g) || detached) return false;
        if (
          !validSnap(result, scope) ||
          result.version <= sent.expectedVersion ||
          !clean(result, sent)
        )
          throw new DraftTransportError("unavailable");
        base = result;
        backoff = 1500;
        await persist();
        if (!live(g) || !(await waitLocal())) return false;
        publish(resting());
        if (clean(base, working)) return true;
      } catch (error) {
        if (!live(g)) return false;
        if (
          error instanceof DraftTransportError &&
          error.reason === "conflict" &&
          error.current &&
          validSnap(error.current, scope) &&
          error.current.version >= sent.expectedVersion
        ) {
          if (!reconcile(error.current)) return false;
          if (!(await persist()) && !(await waitLocal())) return false;
        } else return handleError(error, g);
      }
    }
    if (live(g) && editable() && !pendingRemote) {
      publish("saved-device");
      schedule();
    }
    return false;
  }

  function flush(): Promise<boolean> {
    cancelTimer();
    if (networkWork) return networkWork;
    networkWork = sync().finally(() => {
      networkWork = undefined;
    });
    return networkWork;
  }
  async function saveAndExit() {
    if (!editable()) return false;
    if (deviceFailed) await persist();
    const saved = await waitLocal();
    if (saved && online && !pendingRemote && !pendingDisk) {
      // A slow network cannot strand an adult on a form already saved on the device.
      let expiry: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        flush(),
        new Promise<void>((done) => {
          expiry = setTimeout(done, 1800);
        }),
      ]).finally(() => clearTimeout(expiry));
    }
    return (
      saved && editable() && !deviceFailed && !pendingRemote && !pendingDisk
    );
  }
  async function retry() {
    if (disposed || status === "auth-required") return false;
    if (!initialized) await open();
    if (!editable()) return false;
    if (deviceFailed && !(await persist())) return false;
    return flush();
  }
  async function resolve(choice: "local" | "server") {
    if (!editable() || (!pendingRemote && !pendingDisk)) return false;
    if (pendingDisk) {
      working = mergeEdits(disk ?? base, working, pendingDisk, choice).value;
      if (pendingDisk.base.version > base.version) base = pendingDisk.base;
      disk = pendingDisk;
      pendingDisk = null;
      conflictKeys = [];
    }
    if (pendingRemote) reconcile(pendingRemote, choice);
    publish("saving-device");
    if (!(await persist())) return false;
    return flush();
  }
  async function revoke() {
    invalidate();
    await localWork;
    await storage.remove(scope);
  }
  return {
    getSnapshot: () => view,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open,
    flush,
    retry,
    resolve,
    saveAndExit,
    revoke,
    setCursor: (cursor) => edit({ cells: working.cells, cursor }),
    setAnswer: (key, value) => {
      if (!key || !editable()) return;
      const cells = { ...working.cells };
      if (value === null) delete cells[key];
      else
        Object.defineProperty(cells, key, {
          value: clone(value),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      edit({ cells, cursor: working.cursor });
    },
    setOnline(value) {
      online = value;
      if (online && editable()) schedule();
    },
    dispose() {
      // Leave already accepted local writes alone on unmount; stop all future network/UI work.
      detached = true;
      cancelTimer();
      listeners.clear();
      void localWork.finally(() => {
        disposed = true;
        generation++;
        removeSession();
      });
    },
  };
}
