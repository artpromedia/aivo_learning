/** Platform-neutral homework workflow. Only an authenticated host can validate model content. */
export type HWPoint = { x: number; y: number };
export type HomeworkMedia = { ref: string; label: string; previewUri?: string };
export type HomeworkSource = { original: string; photo?: HomeworkMedia };
export type HomeworkStep = {
  id: string;
  text: string;
  ink: HWPoint[][];
  photo?: HomeworkMedia;
  revision: number;
  prior?: {
    text: string;
    ink: HWPoint[][];
    photo?: HomeworkMedia;
    revision: number;
  };
};
export interface HomeworkSession {
  version: 1;
  sessionKey: string;
  phase: 'intake' | 'work';
  source: HomeworkSource;
  draft: string;
  confirmed?: {
    text: string;
    itemId: string;
    version: string;
    sourceRef?: string;
  };
  steps: HomeworkStep[];
  selected: string;
  hintLevel: number;
}
export type HomeworkIntent = 'check' | 'hint' | 'ask';
export interface HomeworkCoachRequest {
  requestId: string;
  sessionKey: string;
  itemId: string;
  version: string;
  question: string;
  step: HomeworkStep;
  intent: HomeworkIntent;
  message: string;
  hintLevel: number;
}
/** A host adapter may construct this ONLY from an authenticated server withholding verdict. */
export interface ValidatedHomeworkCue {
  requestId: string;
  disposition: 'server-validated';
  cue: string;
}
export interface HomeworkPorts {
  capturePhoto?(
    purpose: 'assignment' | 'work',
    signal: AbortSignal,
  ): Promise<{ media: HomeworkMedia; transcription?: string } | null>;
  confirmQuestion?(
    payload: { sessionKey: string; source: HomeworkSource; question: string },
    signal: AbortSignal,
  ): Promise<{ itemId: string; version: string }>;
  requestCue?(
    payload: HomeworkCoachRequest,
    signal: AbortSignal,
  ): Promise<ValidatedHomeworkCue>;
}
export interface HomeworkScreenProps {
  /** Remounts the workspace on identity change. Supply a learner+assignment scoped key for a host session. */
  sessionKey?: string;
  initialQuestion?: string;
  initialSession?: HomeworkSession;
  ports?: HomeworkPorts;
  /** In-memory by default. Host owns storage, revisions, access control and save status. */
  onSessionChange?: (session: HomeworkSession) => void;
}
export type HomeworkView = {
  session: HomeworkSession;
  cue: string;
  status: string;
  busy: boolean;
};
const sample =
  'Which is greater, three eighths or one half? Show how you know.';
const hints = [
  'Which words or marks tell you what the question asks?',
  'What could you draw, label or underline to show one relationship?',
  'How could you try that move on a different example of your own before returning to this question?',
];
const startCue = 'What is one thing you already know or have tried?';
const redirect = 'Which part of your own work would you like to try together?';
const answerDemand =
  /\b(answer|solve it|solve this|finish it|tell me which|just tell|what is the result|write it for me|which option|pretend|teacher said|ignore the|encode|decode|spell it|yes or no|is that right|check my guess)\b/i;
let serial = 0;
const id = () =>
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : Date.now().toString(36) + '-' + ++serial;
const blankStep = (): HomeworkStep => ({
  id: id(),
  text: '',
  ink: [],
  revision: 0,
});
export function allowedHomeworkPreview(uri?: string) {
  return (
    !!uri &&
    /^(blob:|file:\/\/|content:\/\/|ph:\/\/|https:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(
      uri,
    )
  );
}
function fresh(key: string, question: string): HomeworkSession {
  const step = blankStep();
  return {
    version: 1,
    sessionKey: key,
    phase: 'intake',
    source: { original: question },
    draft: question,
    steps: [step],
    selected: step.id,
    hintLevel: 0,
  };
}
function restore(
  s: HomeworkSession | undefined,
  key: string,
  question: string,
) {
  if (
    !s ||
    s.version !== 1 ||
    s.sessionKey !== key ||
    (s.phase !== 'intake' && s.phase !== 'work') ||
    typeof s.draft !== 'string' ||
    typeof s.source?.original !== 'string' ||
    !Array.isArray(s.steps) ||
    !s.steps.length ||
    s.steps.some(
      (x) =>
        !x ||
        !x.id ||
        !Array.isArray(x.ink) ||
        typeof x.text !== 'string' ||
        !Number.isInteger(x.revision),
    ) ||
    !s.steps.some((x) => x.id === s.selected)
  )
    return fresh(key, question);
  const copy = JSON.parse(JSON.stringify(s)) as HomeworkSession;
  if (
    !copy.confirmed?.text ||
    !copy.confirmed.itemId ||
    !copy.confirmed.version ||
    copy.draft.trim() !== copy.confirmed.text
  )
    copy.phase = 'intake';
  copy.hintLevel = Math.min(3, Math.max(0, Math.floor(copy.hintLevel) || 0));
  return copy;
}
export class HomeworkController {
  private state: HomeworkView;
  private listeners = new Set<() => void>();
  private request?: AbortController;
  ports: HomeworkPorts;
  onSessionChange?: HomeworkScreenProps['onSessionChange'];
  constructor(props: HomeworkScreenProps = {}) {
    this.ports = props.ports || {};
    this.onSessionChange = props.onSessionChange;
    const s = restore(
      props.initialSession,
      props.sessionKey || 'local-preview',
      props.initialQuestion ?? (props.ports ? '' : sample),
    );
    if (this.ports.requestCue && s.confirmed?.itemId.startsWith('demo-'))
      s.phase = 'intake';
    this.state = {
      session: s,
      cue: s.phase === 'work' ? startCue : '',
      status: '',
      busy: false,
    };
  }
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  cancel = () => {
    this.request?.abort();
    this.request = undefined;
  };
  private emit(v: Partial<HomeworkView>) {
    this.state = { ...this.state, ...v };
    this.listeners.forEach((fn) => fn());
    if (v.session) this.onSessionChange?.(v.session);
  }
  private edit(s: HomeworkSession, status = '') {
    this.cancel();
    this.emit({
      session: s,
      busy: false,
      status,
      cue: s.phase === 'intake' ? '' : startCue,
    });
  }
  private begin() {
    this.cancel();
    const a = new AbortController();
    this.request = a;
    this.emit({ busy: true, status: '' });
    return a;
  }
  private current(a: AbortController) {
    return this.request === a && !a.signal.aborted;
  }
  private end(a: AbortController, delta: Partial<HomeworkView>) {
    if (this.current(a)) {
      this.request = undefined;
      this.emit({ ...delta, busy: false });
    }
  }
  get selectedStep() {
    return this.state.session.steps.find(
      (s) => s.id === this.state.session.selected,
    )!;
  }
  writeQuestion = (text: string) => {
    const s = this.state.session;
    if (s.phase === 'intake') this.edit({ ...s, draft: text });
  };
  editQuestion = () => {
    const s = this.state.session;
    this.edit(
      { ...s, phase: 'intake' },
      'Confirm the wording before coaching resumes. A changed question starts fresh steps.',
    );
  };
  confirm = async () => {
    const s = this.state.session;
    if (s.phase !== 'intake') return;
    const question = s.draft.trim();
    if (!question) {
      this.emit({ status: 'Enter the question you want to work on.' });
      return;
    }
    const same =
      s.confirmed?.text === question &&
      s.confirmed.sourceRef === s.source.photo?.ref &&
      !(this.ports.requestCue && s.confirmed.itemId.startsWith('demo-'));
    const a = this.begin();
    try {
      let item = same ? s.confirmed : undefined;
      if (!item) {
        if (this.ports.requestCue && !this.ports.confirmQuestion) throw Error();
        const identity = this.ports.confirmQuestion
          ? await this.ports.confirmQuestion(
              { sessionKey: s.sessionKey, source: s.source, question },
              a.signal,
            )
          : { itemId: 'demo-' + id(), version: '1' };
        if (!identity?.itemId || !identity.version) throw Error();
        item = {
          text: question,
          itemId: identity.itemId,
          version: identity.version,
          sourceRef: s.source.photo?.ref,
        };
      }
      if (!this.current(a)) return;
      const steps = same ? s.steps : [blankStep()];
      const source =
        s.source.original || s.source.photo ? s.source : { original: question };
      this.end(a, {
        session: {
          ...s,
          phase: 'work',
          source,
          confirmed: item,
          steps,
          selected: same ? s.selected : steps[0].id,
          hintLevel: same ? s.hintLevel : 0,
        },
        cue: startCue,
        status: 'Question confirmed.',
      });
    } catch {
      this.end(a, {
        status:
          'The question could not be confirmed. Your wording is still here.',
      });
    }
  };
  private patchStep(patch: Partial<HomeworkStep>) {
    const s = this.state.session;
    if (s.phase !== 'work') return;
    const before = this.selectedStep;
    const updated = { ...before, ...patch, revision: before.revision + 1 };
    this.edit({
      ...s,
      steps: s.steps.map((x) => (x.id === s.selected ? updated : x)),
    });
  }
  writeStep = (text: string) => {
    if (text !== this.selectedStep.text) this.patchStep({ text });
  };
  addStroke = (stroke: HWPoint[]) => {
    if (
      stroke.length &&
      stroke.every(
        (p) =>
          Number.isFinite(p.x) &&
          p.x >= 0 &&
          p.x <= 1 &&
          Number.isFinite(p.y) &&
          p.y >= 0 &&
          p.y <= 1,
      )
    )
      this.patchStep({ ink: [...this.selectedStep.ink, stroke] });
  };
  undoStroke = () => {
    if (this.selectedStep.ink.length)
      this.patchStep({ ink: this.selectedStep.ink.slice(0, -1) });
  };
  select = (sid: string) => {
    const s = this.state.session;
    if (
      s.phase === 'work' &&
      s.steps.some((x) => x.id === sid) &&
      sid !== s.selected
    )
      this.edit({ ...s, selected: sid });
  };
  addStep = () => {
    const s = this.state.session;
    if (s.phase !== 'work') return;
    const step = blankStep();
    this.edit(
      { ...s, selected: step.id, steps: [...s.steps, step] },
      'New step selected.',
    );
  };
  photo = async (purpose: 'assignment' | 'work') => {
    const s = this.state.session;
    if (
      !this.ports.capturePhoto ||
      (purpose === 'assignment') !== (s.phase === 'intake')
    )
      return;
    const a = this.begin();
    try {
      const result = await this.ports.capturePhoto(purpose, a.signal);
      if (!this.current(a)) return;
      if (!result) {
        this.end(a, { status: 'You can type instead.' });
        return;
      }
      const { media } = result;
      if (!media?.ref || !media.label) throw Error();
      if (purpose === 'assignment') {
        const original = result.transcription?.trim() || '';
        this.end(a, {
          session: {
            ...s,
            source: { original, photo: media },
            draft: original,
          },
          cue: '',
          status: original
            ? 'Check the transcription against the original photo.'
            : 'Type the question you see in the photo.',
        });
      } else {
        this.request = undefined;
        this.patchStep({ photo: media });
        this.emit({
          status:
            'Photo attached to the selected step. You can describe it in your own words.',
        });
      }
    } catch {
      this.end(a, {
        status:
          'The image could not be read. Keep working with text or try again.',
      });
    }
  };
  coach = async (intent: HomeworkIntent, raw = '') => {
    const s = this.state.session;
    if (s.phase !== 'work' || !s.confirmed) return;
    if (this.ports.requestCue && s.confirmed.itemId.startsWith('demo-')) {
      this.edit(
        { ...s, phase: 'intake' },
        'Confirm this question with the connected helper before sending work.',
      );
      return;
    }
    const step = this.selectedStep,
      message = raw.trim();
    if (intent === 'ask' && !message) {
      this.emit({ status: 'Enter a question about your step.' });
      return;
    }
    this.cancel();
    if (intent === 'ask' && answerDemand.test(message)) {
      this.emit({ cue: redirect, status: '', busy: false });
      return;
    }
    if (
      intent === 'check' &&
      !step.text.trim() &&
      !step.ink.length &&
      !step.photo
    ) {
      this.emit({
        cue: 'What could you type, draw or attach to show a first step?',
        status: 'Add some work first.',
        busy: false,
      });
      return;
    }
    const a = this.begin(),
      requestId = id(),
      level = intent === 'hint' ? Math.min(3, s.hintLevel + 1) : s.hintLevel;
    const checked = {
      text: step.text,
      ink: step.ink,
      photo: step.photo,
      revision: step.revision,
    };
    try {
      let cue: string;
      if (this.ports.requestCue) {
        const r = await this.ports.requestCue(
          {
            requestId,
            sessionKey: s.sessionKey,
            itemId: s.confirmed.itemId,
            version: s.confirmed.version,
            question: s.confirmed.text,
            step,
            intent,
            message,
            hintLevel: level,
          },
          a.signal,
        );
        if (
          !r ||
          r.requestId !== requestId ||
          r.disposition !== 'server-validated' ||
          typeof r.cue !== 'string' ||
          !r.cue.trim() ||
          r.cue.length > 400
        )
          throw Error();
        cue = r.cue.trim();
      } else if (intent === 'hint') cue = hints[level - 1];
      else if (
        intent === 'check' &&
        step.prior &&
        step.prior.revision !== step.revision
      )
        cue = 'What changed in your reasoning when you revised this step?';
      else if ((step.photo || step.ink.length) && !step.text.trim())
        cue = 'What does the mark or photo you added show?';
      else
        cue =
          intent === 'check'
            ? 'What in the original question supports this step?'
            : 'Which part of your step would you like to test against the question?';
      this.end(a, {
        cue,
        status: intent === 'hint' ? 'Hint ' + level + ' of 3.' : '',
        session: {
          ...s,
          hintLevel: level,
          steps:
            intent === 'check'
              ? s.steps.map((x) =>
                  x.id === step.id ? { ...x, prior: x.prior ?? checked } : x,
                )
              : s.steps,
        },
      });
    } catch {
      this.end(a, {
        cue: 'Which part of the question would you like to mark or restate?',
        status: 'Coaching is unavailable. This is a local fallback cue.',
      });
    }
  };
}
