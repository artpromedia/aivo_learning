import type { Attempt, Check, Session, StudioPorts, Work } from './types';

export interface TextStore {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<unknown> | unknown;
}

function record(x: unknown): x is Record<string, unknown> {
  return Boolean(x && typeof x === 'object' && !Array.isArray(x));
}
const strings = (x: unknown) =>
  Array.isArray(x) && x.every((v) => typeof v === 'string');
const textMap = (x: unknown) =>
  record(x) && Object.values(x).every((v) => typeof v === 'string');
function work(x: unknown): x is Work {
  if (
    !record(x) ||
    !strings(x.selected) ||
    !strings(x.ordered) ||
    !textMap(x.fields) ||
    !textMap(x.cells)
  )
    return false;
  if (
    !record(x.quantities) ||
    !Object.values(x.quantities).every(
      (v) => typeof v === 'number' && Number.isFinite(v),
    )
  )
    return false;
  if (x.aacSymbols !== undefined && (
    !record(x.aacSymbols) || Object.keys(x.aacSymbols).length > 16 ||
    !Object.entries(x.aacSymbols).every(([key, symbols]) =>
      key.length > 0 && key.length <= 512 && Array.isArray(symbols) && symbols.length <= 64 &&
      symbols.every(symbol => record(symbol) && typeof symbol.id === 'string' &&
        symbol.id.length > 0 && symbol.id.length <= 512 && typeof symbol.label === 'string' &&
        symbol.label.length > 0 && symbol.label.length <= 128))
  )) return false;
  if (
    x.sourceMarks !== undefined &&
    (!Array.isArray(x.sourceMarks) ||
      !x.sourceMarks.every(
        (m) =>
          record(m) &&
          [m.sourceIndex, m.start, m.end].every(
            (n) => typeof n === 'number' && Number.isInteger(n) && n >= 0,
          ) &&
          typeof m.quote === 'string' &&
          typeof m.note === 'string',
      ))
  )
    return false;
  return (
    typeof x.recordedCounts === 'boolean' &&
    typeof x.description === 'string' &&
    typeof x.observation === 'string' &&
    [
      '',
      'independent',
      'prompted',
      'partner-assisted',
      'not-observed',
    ].includes(String(x.support)) &&
    Array.isArray(x.strokes) &&
    x.strokes.every(
      (stroke) =>
        Array.isArray(stroke) &&
        stroke.every(
          (p) =>
            record(p) &&
            [p.x, p.y].every(
              (n) =>
                typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1,
            ),
        ),
    )
  );
}
function check(x: unknown): x is Check {
  return (
    record(x) &&
    ['empty', 'revise', 'matched', 'review'].includes(String(x.status)) &&
    typeof x.message === 'string'
  );
}
function attempt(x: unknown): x is Attempt {
  return (
    record(x) &&
    work(x.work) &&
    check(x.check) &&
    typeof x.hintUsed === 'boolean'
  );
}
function session(x: unknown): x is Session {
  return (
    record(x) &&
    work(x.work) &&
    typeof x.hintUsed === 'boolean' &&
    typeof x.transferText === 'string' &&
    typeof x.transferOpen === 'boolean' &&
    typeof x.transferSaved === 'boolean' &&
    (x.check === undefined || check(x.check)) &&
    (x.first === undefined || attempt(x.first)) &&
    (x.last === undefined || attempt(x.last)) &&
    (x.transferWork === undefined || work(x.transferWork))
  );
}
export function createDraftPorts(
  storage: TextStore,
  scorer: StudioPorts['check'],
): StudioPorts {
  return {
    async load(key) {
      const raw = await storage.getItem(key);
      if (raw === null) return null;
      const doc: unknown = JSON.parse(raw);
      if (
        !record(doc) ||
        doc.format !== 1 ||
        doc.key !== key ||
        !session(doc.session)
      )
        throw new Error('Unreadable work.');
      return doc.session;
    },
    async save(key, draft) {
      await storage.setItem(
        key,
        JSON.stringify({ format: 1, key, session: draft }),
      );
    },
    check: scorer,
  };
}

/** The native standalone demo retains drafts for this process. A real host injects durable storage. */
export function memoryTextStore(): TextStore {
  const drafts = new Map<string, string>();
  return {
    getItem: (key) => drafts.get(key) ?? null,
    setItem: (key, value) => {
      drafts.set(key, value);
    },
  };
}
