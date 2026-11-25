/** Standalone, fixed-data practice example. No score or mastery event is emitted. */
export const FIELD_TITLE = 'Does shade always keep the schoolyard cooler?';
export const FIELD_SCOPE = 'Grade 7 · Science · Field investigation';
export const FIELD_NOTE_LIMIT = 2000;
export const readings = [
  { id: 'mon', name: 'Monday', shade: 18, sun: 22 },
  { id: 'tue', name: 'Tuesday', shade: 19, sun: 23 },
  { id: 'wed', name: 'Wednesday', shade: 24, sun: 22 },
] as const;
export type Day = (typeof readings)[number]['id'];
export type Comparison = 'cooler' | 'warmer' | 'equal';
export const comparisons: { id: Comparison; label: string }[] = [
  { id: 'cooler', label: 'Cooler than the sun' },
  { id: 'warmer', label: 'Warmer than the sun' },
  { id: 'equal', label: 'The same temperature as the sun' },
];
export const hints = [
  'Compare the two numbers for one day. Which one is lower?',
  'Find shade in the legend or table heading. Compare it with sun on the same day.',
  'Try the table. Move across each row and check whether shade is below sun.',
];
export interface FieldArtifact {
  days: Day[];
  note: string;
}
export interface FieldDraft extends FieldArtifact {
  version: 1;
  started: boolean;
  view: 'graph' | 'table';
  undo: Day[][];
  builder: boolean;
  relation: Comparison | '';
  hints: number;
  before: FieldArtifact | null;
  phase: 'evidence' | 'explain' | 'transfer' | 'complete';
  feedback: string;
  transferChoice: Comparison | '';
  difference: string;
  transferFeedback: string;
}
export function initialFieldDraft(): FieldDraft {
  return {
    version: 1,
    days: [],
    note: '',
    started: false,
    view: 'graph',
    undo: [],
    builder: false,
    relation: '',
    hints: 0,
    before: null,
    phase: 'evidence',
    feedback: '',
    transferChoice: '',
    difference: '',
    transferFeedback: '',
  };
}
export type FieldAction =
  | { type: 'day'; day: Day }
  | { type: 'undo' }
  | { type: 'builder' }
  | { type: 'hint' }
  | { type: 'check' }
  | { type: 'checkTransfer' }
  | { type: 'view'; view: FieldDraft['view'] }
  | { type: 'note' | 'difference'; text: string }
  | { type: 'relation' | 'transferChoice'; choice: Comparison };
export function dayText(days: readonly Day[]) {
  return readings
    .filter((r) => days.includes(r.id))
    .map((r) => r.name)
    .join(' + ');
}
export function dayLabel(r: (typeof readings)[number]) {
  return r.name + ', shade ' + r.shade + ', sun ' + r.sun + ' degrees Celsius';
}
export function revisionMade(d: FieldDraft) {
  return (
    !!d.before &&
    (dayText(d.before.days) !== dayText(d.days) ||
      (Boolean(d.before.note.trim()) && d.before.note !== d.note))
  );
}
export function artifactText(a: FieldArtifact) {
  return (dayText(a.days) || 'No days marked') + (a.note ? ' · ' + a.note : '');
}
function guidance(days: Day[]) {
  if (!days.length)
    return 'Mark a day. Compare shade and sun on that same day.';
  if (days.length > 2)
    return 'Three days are marked. Look for a day when shade is warmer and remove that mark.';
  if (days.includes('wed'))
    return 'Look at Wednesday again. Which place had the lower reading that day?';
  return 'You found one day. Compare the readings on another day.';
}
const clearTransfer = {
  transferChoice: '' as const,
  difference: '',
  transferFeedback: '',
};
export function reduceFieldNotes(d: FieldDraft, a: FieldAction): FieldDraft {
  if (a.type === 'view') return d.view === a.view ? d : { ...d, view: a.view };
  if (a.type === 'builder') return { ...d, builder: !d.builder };
  if (a.type === 'hint')
    return { ...d, started: true, hints: Math.min(hints.length, d.hints + 1) };
  if (a.type === 'day' || a.type === 'undo') {
    if (a.type === 'undo' && !d.undo.length) return d;
    const days =
      a.type === 'undo'
        ? d.undo[d.undo.length - 1]
        : readings
            .filter((r) =>
              r.id === a.day ? !d.days.includes(r.id) : d.days.includes(r.id),
            )
            .map((r) => r.id);
    const undo =
      a.type === 'undo' ? d.undo.slice(0, -1) : [...d.undo, d.days].slice(-30);
    return {
      ...d,
      started: true,
      days,
      undo,
      phase: 'evidence',
      feedback: '',
      ...clearTransfer,
    };
  }
  if (a.type === 'note' || a.type === 'relation') {
    const choice =
      a.type === 'relation' ? comparisons.find((c) => c.id === a.choice) : null;
    const note =
      a.type === 'note'
        ? a.text.slice(0, FIELD_NOTE_LIMIT)
        : 'On the days I marked, the shade was ' +
          choice!.label.toLowerCase() +
          '.';
    return {
      ...d,
      started: true,
      note,
      relation: choice?.id ?? '',
      feedback: '',
      phase: d.phase === 'evidence' ? 'evidence' : 'explain',
      ...clearTransfer,
    };
  }
  if (a.type === 'check' && d.phase === 'evidence') {
    const accepted =
      d.days.length === 2 &&
      readings.every((r) => r.shade < r.sun === d.days.includes(r.id));
    const before =
      d.before || (d.days.length ? { days: [...d.days], note: d.note } : null);
    return {
      ...d,
      started: true,
      before,
      phase: accepted ? 'explain' : 'evidence',
      feedback: accepted
        ? 'Both marked days support the comparison. Record your observation, then try a new reading.'
        : guidance(d.days),
    };
  }
  if (a.type === 'check' && d.phase === 'explain') {
    if (!d.note.trim())
      return {
        ...d,
        feedback:
          'Add an observation in your own words or build a sentence with choices.',
      };
    if (d.relation && d.relation !== 'cooler')
      return {
        ...d,
        feedback:
          'Compare your sentence with the two marked readings. Do they agree?',
      };
    const before =
      d.before && !d.before.note && dayText(d.before.days) === dayText(d.days)
        ? { days: [...d.days], note: d.note }
        : d.before;
    return {
      ...d,
      before,
      phase: 'transfer',
      feedback: 'Your observation is recorded. Compare a new pair of readings.',
    };
  }
  if (d.phase !== 'transfer') return d;
  if (a.type === 'transferChoice')
    return { ...d, transferChoice: a.choice, transferFeedback: '' };
  if (a.type === 'difference')
    return { ...d, difference: a.text.slice(0, 8), transferFeedback: '' };
  if (a.type !== 'checkTransfer') return d;
  if (!d.transferChoice || !d.difference.trim())
    return {
      ...d,
      transferFeedback:
        'Choose a comparison and enter the difference in degrees.',
    };
  if (
    d.transferChoice !== 'equal' ||
    !/^[+-]?0+(?:[.,]0+)?$/.test(d.difference.trim())
  ) {
    return {
      ...d,
      transferFeedback:
        'Compare Thursday’s two numbers again. How far apart are they on a thermometer?',
    };
  }
  return {
    ...d,
    phase: 'complete',
    feedback: 'Investigation complete. Revisit your evidence and field notes.',
    transferFeedback:
      'You compared a fresh pair of readings and recorded a difference of zero degrees.',
  };
}
export function todayState(d: FieldDraft) {
  if (d.phase === 'complete')
    return {
      action: 'Review investigation',
      title: 'Investigation complete',
      prompt: 'Look back at your observation and Thursday’s comparison.',
    };
  if (!d.started)
    return {
      action: 'Start investigation',
      title: 'Your evidence',
      prompt:
        'Compare temperatures in sun and shade. Which days support your claim?',
    };
  return {
    action: 'Resume investigation',
    title: revisionMade(d) ? 'Revised field notes' : 'Investigation underway',
    prompt:
      d.phase === 'transfer'
        ? 'Return to Thursday’s readings and compare their temperatures.'
        : d.phase === 'explain'
          ? 'Return to your marked days and explain the pattern.'
          : 'Return to your graph and check the marked readings.',
  };
}
export interface FieldNotesPorts {
  load(key: string): Promise<FieldDraft | null>;
  save(key: string, draft: FieldDraft): Promise<void>;
}
export type SaveState =
  | 'loading'
  | 'ready'
  | 'saving'
  | 'saved'
  | 'load-error'
  | 'save-error';
export const saveText: Record<SaveState, string> = {
  loading: 'Opening your field notes…',
  ready: 'Your field notebook is ready.',
  saving: 'Saving your field notes…',
  saved: 'Field notes saved.',
  'load-error': 'Your saved field notes could not be opened.',
  'save-error':
    'Your changes are still open. Saving failed. Try again before closing this activity.',
};
export interface FieldSnapshot {
  draft: FieldDraft;
  status: SaveState;
}
export interface FieldNotesController {
  key: string;
  getSnapshot(): FieldSnapshot;
  subscribe(listener: () => void): () => void;
  dispatch(action: FieldAction): void;
  retry(): void;
  settled(): Promise<void>;
}
function compatibleDraft(v: FieldDraft): boolean {
  const validDays = (value: unknown): value is Day[] =>
    Array.isArray(value) &&
    value.length <= 3 &&
    new Set(value).size === value.length &&
    value.every((k) => readings.some((r) => r.id === k));
  const validChoice = (choice: unknown) =>
    choice === '' || comparisons.some((c) => c.id === choice);
  return (
    v.version === 1 &&
    validDays(v.days) &&
    Array.isArray(v.undo) &&
    v.undo.every(validDays) &&
    typeof v.note === 'string' &&
    typeof v.started === 'boolean' &&
    typeof v.builder === 'boolean' &&
    Number.isInteger(v.hints) &&
    v.hints >= 0 &&
    v.hints <= hints.length &&
    ['graph', 'table'].includes(v.view) &&
    ['evidence', 'explain', 'transfer', 'complete'].includes(v.phase) &&
    validChoice(v.relation) &&
    validChoice(v.transferChoice) &&
    typeof v.difference === 'string' &&
    typeof v.feedback === 'string' &&
    typeof v.transferFeedback === 'string' &&
    (v.before === null ||
      (!!v.before &&
        validDays(v.before.days) &&
        typeof v.before.note === 'string'))
  );
}
export function createFieldNotesController(
  learnerKey: string,
  ports: FieldNotesPorts,
): FieldNotesController {
  if (!learnerKey.trim())
    throw new Error('Field Notes requires a learner-scoped key.');
  const key =
    'aivo:field-notes:schoolyard:v1:' + encodeURIComponent(learnerKey);
  let current: FieldSnapshot = {
    draft: initialFieldDraft(),
    status: 'loading',
  };
  let revision = 0;
  let pending = Promise.resolve();
  const listeners = new Set<() => void>();
  function publish(draft: FieldDraft, status: SaveState) {
    current = { draft, status };
    listeners.forEach((listener) => listener());
  }
  function load() {
    publish(current.draft, 'loading');
    pending = Promise.resolve()
      .then(async () => {
        const stored = await ports.load(key);
        if (stored !== null && !compatibleDraft(stored))
          throw new Error('Unsupported Field Notes draft.');
        publish(stored || initialFieldDraft(), stored ? 'saved' : 'ready');
      })
      .catch(() => publish(current.draft, 'load-error'));
  }
  function persist(draft: FieldDraft) {
    const requested = ++revision;
    publish(draft, 'saving');
    pending = pending.then(async () => {
      if (requested !== revision) return;
      try {
        await ports.save(key, draft);
        if (requested === revision) publish(draft, 'saved');
      } catch {
        if (requested === revision) publish(draft, 'save-error');
      }
    });
  }
  load();
  return {
    key,
    getSnapshot: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(action) {
      if (current.status === 'loading' || current.status === 'load-error')
        return;
      const changed = reduceFieldNotes(current.draft, action);
      if (changed !== current.draft) persist(changed);
    },
    retry() {
      if (current.status === 'load-error') load();
      else if (current.status === 'save-error') persist(current.draft);
    },
    settled: () => pending,
  };
}
export interface SharedFieldProps {
  session: FieldNotesController;
  onExit?: () => void;
  onHomework?: () => void;
}
export interface FieldNotesScreenProps extends SharedFieldProps {
  onToday: () => void;
}
export interface TodayScreenProps extends SharedFieldProps {
  onOpenLesson: () => void;
}
