import { StageCommandSchema } from "@aivo/tutor-surface-protocol";
import type { CommandStatus, StageCommand } from "./events.js";
import type { CommandJournal, JournalEntry, JournalScope, ProtectedJournalStorage } from "./ports.js";

export const JOURNAL_TTL_MS = 24 * 60 * 60 * 1000;
export function journalScopeKey(scope: JournalScope): string {
  return `aivo.stage.commands.v1.${[scope.accountId, scope.tenantId, scope.learnerId, scope.sessionId].map(encodeURIComponent).join(".")}`;
}
export function createCommandJournal(options: {
  scope: JournalScope; now: () => number; storage?: ProtectedJournalStorage; ttlMs?: number;
}): CommandJournal {
  const scope = Object.freeze({ ...options.scope });
  const key = journalScopeKey(scope);
  const ttl = Math.min(JOURNAL_TTL_MS, Math.max(1000, options.ttlMs ?? JOURNAL_TTL_MS));
  let memory: JournalEntry[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<JournalEntry[]> => {
    if (!options.storage) return memory.filter((entry) => entry.expiresAt > options.now());
    const raw = await options.storage.getItem(key);
    if (!raw) return [];
    try {
      if (raw.length > 524288) throw new Error("invalid_journal");
      const data = JSON.parse(raw) as { scope?: JournalScope; entries?: unknown };
      if (!data.scope || Object.keys(scope).some((field) => scope[field as keyof JournalScope] !== data.scope![field as keyof JournalScope]) || !Array.isArray(data.entries) || data.entries.length > 64) throw new Error("invalid_journal");
      const valid: JournalEntry[] = [];
      for (const value of data.entries) {
        const entry = value as JournalEntry;
        const command = StageCommandSchema.safeParse(entry?.command);
        if (!command.success || command.data.ref.sessionId !== scope.sessionId || !["queued", "sending", "receipt-uncertain", "acknowledged"].includes(entry.status) || !Number.isInteger(entry.attempts) || entry.attempts < 0 || !Number.isFinite(entry.createdAt) || !Number.isFinite(entry.expiresAt) || entry.createdAt > options.now() || entry.expiresAt - entry.createdAt > JOURNAL_TTL_MS) throw new Error("invalid_journal");
        if (entry.expiresAt > options.now()) valid.push({ ...entry, command: command.data });
      }
      return valid;
    } catch {
      throw new Error("journal_requires_reconciliation");
    }
  };
  const write = async (entries: JournalEntry[]) => {
    if (!options.storage) { memory = entries; return; }
    const raw = JSON.stringify({ scope, entries });
    await options.storage.setItem(key, raw);
    if (await options.storage.getItem(key) !== raw) throw new Error("journal_not_saved");
  };
  function locked<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.catch(() => {}).then(() => options.storage ? options.storage.withLock(key, work) : work());
    queue = next;
    return next;
  }
  return {
    scope, durable: !!options.storage,
    append: (input) => locked(async () => {
      const command = StageCommandSchema.parse(input);
      if (command.ref.sessionId !== scope.sessionId || JSON.stringify(command).length > 32768) throw new Error("command_scope_invalid");
      const entries = await read();
      const existing = entries.find((entry) => entry.command.commandId === command.commandId);
      if (existing) {
        if (JSON.stringify(existing.command) !== JSON.stringify(command)) throw new Error("command_id_collision");
        return existing;
      }
      if (entries.some((entry) => entry.status !== "acknowledged")) throw new Error("command_outstanding");
      const now = options.now();
      const entry: JournalEntry = { command, status: "queued", createdAt: now, expiresAt: now + ttl, attempts: 0 };
      await write([...entries.slice(-31), entry]);
      return entry;
    }),
    pending: () => locked(async () => (await read()).filter((entry) => entry.status !== "acknowledged")),
    status: (commandId: string, status: CommandStatus) => locked(async () => {
      const entries = await read();
      const entry = entries.find((entry) => entry.command.commandId === commandId);
      if (!entry) throw new Error("command_expired");
      if (entry.status === "acknowledged") return;
      await write(entries.map((entry) => entry.command.commandId === commandId ? { ...entry, status, attempts: entry.attempts + (status === "sending" ? 1 : 0) } : entry));
    }),
    purge: () => locked(async () => { memory = []; await options.storage?.removeItem(key); }),
  };
}
