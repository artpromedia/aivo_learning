import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Check, Session, Studio, StudioPorts, Work } from './types';
import { cloneWork, draftKey, emptySession, hasAnyWork, hasWork } from './work';

type SaveState = 'loading' | 'saving' | 'saved' | 'error';
type State = {
  session: Session;
  practiceAttempt?: import("./practiceCoach").PracticeAttempt;
  ready: boolean;
  busy: boolean;
  error: string;
  saveState: SaveState;
};
// The read after a quick exit/re-entry waits for writes from the preceding screen.
const writers = new WeakMap<StudioPorts, Map<string, Promise<void>>>();
function queueFor(ports: StudioPorts) {
  let map = writers.get(ports);
  if (!map) {
    map = new Map();
    writers.set(ports, map);
  }
  return map;
}

export async function readStudioDraft(ports: StudioPorts, key: string) {
  await queueFor(ports)
    .get(key)
    ?.catch(() => {});
  return ports.load(key);
}

export class StudioController {
  private state: State = {
    session: emptySession(),
    ready: false,
    busy: false,
    error: '',
    saveState: 'loading',
  };
  private listeners = new Set<() => void>();
  private editNumber = 0;
  private checkNumber = 0;
  private saveNumber = 0;
  private loadNumber = 0;
  private attached = true;
  readonly key: string;
  constructor(
    readonly studio: Studio,
    learnerKey: string,
    readonly ports: StudioPorts,
  ) {
    this.key = draftKey(learnerKey, studio);
  }
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private update(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  hydrate = async () => {
    this.attached = true;
    const n = ++this.loadNumber;
    try {
      const loaded = await readStudioDraft(this.ports, this.key);
      if (n !== this.loadNumber || !this.attached) return;
      this.update({
        session: loaded ?? emptySession(),
        ready: true,
        saveState: 'saved',
        error: '',
      });
    } catch {
      if (n === this.loadNumber && this.attached)
        this.update({
          ready: false,
          saveState: 'error',
          error: 'Your draft could not be opened. Retry to recover your work.',
        });
    }
  };
  detach = () => {
    this.attached = false;
    ++this.loadNumber;
    ++this.checkNumber;
  };
  private store(session: Session) {
    const n = ++this.saveNumber;
    this.update({ session, saveState: 'saving' });
    const queue = queueFor(this.ports);
    const previous = queue.get(this.key) ?? Promise.resolve();
    const saving = previous
      .catch(() => {})
      .then(() => this.ports.save(this.key, session));
    queue.set(this.key, saving);
    void saving
      .then(
        () => {
          if (n === this.saveNumber) this.update({ saveState: 'saved' });
        },
        () => {
          if (n === this.saveNumber)
            this.update({
              saveState: 'error',
              error:
                'Your latest changes are still on this screen. Retry saving.',
            });
        },
      )
      .finally(() => {
        if (queue.get(this.key) === saving) queue.delete(this.key);
      });
  }
  retrySave = () => {
    if (!this.state.ready) {
      void this.hydrate();
      return;
    }
    this.update({ error: '' });
    this.store(this.state.session);
  };
  edit = (work: Work) => {
    if (!this.state.ready) return;
    this.editNumber++;
    this.checkNumber++;
    this.update({ busy: false, error: '' });
    this.store({
      ...this.state.session,
      work: cloneWork(work),
      check: undefined,
      transferOpen: false,
      transferSaved: false,
    });
  };
  hint = () => {
    if (this.state.ready && !this.state.session.hintUsed) {
      // A request made before help was opened must not return an unaided check.
      this.checkNumber++;
      this.update({ busy: false, error: '' });
      this.store({ ...this.state.session, hintUsed: true });
    }
  };
  check = async () => {
    if (!this.state.ready || this.state.busy) return;
    const { work, hintUsed } = this.state.session;
    if (!hasWork(this.studio.tool, work)) {
      this.update({
        session: {
          ...this.state.session,
          check: {
            status: 'empty',
            message: 'Show one part of your work before checking it.',
          },
        },
      });
      return;
    }
    const submittedAt = Date.now();
    const n = ++this.checkNumber,
      edit = this.editNumber,
      copy = cloneWork(work);
    this.update({ busy: true, error: '' });
    try {
      // Source highlights and margin notes are private scratch work, not the submitted answer.
      const submitted = cloneWork(copy);
      delete submitted.sourceMarks;
      const check: Check = await this.ports.check(this.studio, submitted, {
        key: this.key,
        hintUsed,
      });
      if (!this.attached || n !== this.checkNumber || edit !== this.editNumber)
        return;
      if (
        !check ||
        !['empty', 'revise', 'matched', 'review'].includes(check.status) ||
        typeof check.message !== 'string'
      )
        throw new Error('Invalid check.');
      const attempt = { work: copy, check, hintUsed };
      const old = this.state.session;
      this.update({ busy: false, practiceAttempt: check.status === 'revise' || check.status === 'matched'
        ? { id: String(n), at: submittedAt, outcome: check.status, choice: this.studio.tool === 'mark' }
        : undefined });
      this.store(
        check.status === 'empty'
          ? { ...old, check }
          : { ...old, check, first: old.first ?? attempt, last: attempt },
      );
    } catch {
      if (this.attached && n === this.checkNumber)
        this.update({
          busy: false,
          error:
            'The check did not finish. Your work is still available. Try checking again.',
        });
    }
  };
  openTransfer = () => {
    const s = this.state.session;
    if (
      !this.state.ready ||
      !s.check ||
      !['matched', 'review'].includes(s.check.status)
    )
      return;
    this.store({ ...s, transferOpen: true });
  };
  setTransferText = (text: string) => {
    const s = this.state.session;
    if (s.transferOpen)
      this.store({ ...s, transferText: text, transferSaved: false });
  };
  setTransferWork = (work: Work) => {
    const s = this.state.session;
    if (s.transferOpen)
      this.store({ ...s, transferWork: cloneWork(work), transferSaved: false });
  };
  saveTransfer = () => {
    const s = this.state.session;
    if (!s.transferOpen) return;
    if (
      !s.transferText.trim() &&
      !(s.transferWork && hasAnyWork(s.transferWork))
    ) {
      this.update({
        error: 'Add your fresh response or record what was observed.',
      });
      return;
    }
    this.update({ error: '' });
    this.store({ ...s, transferSaved: true });
  };
}
export function useStudioSession(
  studio: Studio,
  learnerKey: string,
  ports: StudioPorts,
) {
  const key = draftKey(learnerKey, studio);
  // A served version and occurrence uniquely identify immutable materials.
  const ctl = useMemo(
    () => new StudioController(studio, learnerKey, ports),
    [key, ports],
  );
  const view = useSyncExternalStore(ctl.subscribe, ctl.snapshot, ctl.snapshot);
  useEffect(() => {
    void ctl.hydrate();
    return ctl.detach;
  }, [ctl]);
  return {
    ...view,
    edit: ctl.edit,
    hint: ctl.hint,
    check: ctl.check,
    openTransfer: ctl.openTransfer,
    setTransferText: ctl.setTransferText,
    setTransferWork: ctl.setTransferWork,
    saveTransfer: ctl.saveTransfer,
    retrySave: ctl.retrySave,
  };
}
