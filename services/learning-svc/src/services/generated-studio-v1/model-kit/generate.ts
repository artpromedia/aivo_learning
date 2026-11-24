import {
  assertTrustedPlan,
  compileLesson,
  isPin,
  LessonCompileError,
  pinNames,
  type CompiledLesson,
  type TrustedLessonPlan,
} from './compile.js';
import {
  lessonSchema,
  validateLesson,
  type GeneratedLesson,
  type GeneratedTool,
} from './validate.js';
import { systemPrompt } from './prompt.js';

export interface ModelLessonContext {
  objective: string;
  rubricCriteria: readonly string[];
  instructionalLevel: string;
  language: string;
  supports: readonly string[];
  priorEvidence?: string;
  audienceBand?: string;
  /** Approved, provider-visible excerpts. Source references, school records and consent stay server-side. */
  sourceMaterials?: readonly { label: string; text: string }[];
}
export interface PublicLessonContext extends ModelLessonContext {
  subject: string;
  targetGrade: TrustedLessonPlan['grade'];
  allowedTools: readonly GeneratedTool[];
  stepCount: number;
  maxChoices?: number;
  allowedAssets: {
    imageAsset: readonly string[];
    audioAsset: readonly string[];
    instrumentRef: readonly string[];
  };
}
export type GenerationMessages = {
  system: string;
  user: string;
  responseSchema: typeof lessonSchema;
};
export type GenerationErrorCode =
  | 'context_invalid'
  | 'resume_missing'
  | 'resume_mismatch'
  | 'binding_conflict'
  | 'stored_invalid'
  | 'storage_unavailable'
  | 'provider_unavailable'
  | 'review_unavailable'
  | 'generation_rejected'
  | 'cancelled';
export class LessonGenerationError extends Error {
  constructor(readonly code: GenerationErrorCode) {
    super(code);
    this.name = 'LessonGenerationError';
  }
}
const fail = (code: GenerationErrorCode): never => {
  throw new LessonGenerationError(code);
};
const modelFields = [
  'objective',
  'rubricCriteria',
  'instructionalLevel',
  'language',
  'supports',
  'priorEvidence',
  'audienceBand',
  'sourceMaterials',
];
const derivedFields = [
  'subject',
  'targetGrade',
  'maxChoices',
  'allowedTools',
  'stepCount',
  'allowedAssets',
];
const tools = [
  'mark',
  'order',
  'model',
  'compose',
  'sketch',
  'board',
  'observe',
];
const aliases = ['imageAsset', 'audioAsset', 'instrumentRef'] as const;
const repairCodes = new Set([
  'invalid_json',
  'invalid_payload',
  'step_count',
  'choice_limit',
  'disallowed_tool',
  'unsupported_response',
  'asset_unavailable',
  'review_rejected',
]);
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const only = (v: unknown, fields: readonly string[]) =>
  obj(v) && Object.keys(v).every((k) => fields.includes(k));
const denySensitive =
  /[\w.+-]+@[\w.-]+\.[\p{L}]{2,}|\b\d{3}-\d{2}-\d{4}\b|\b[a-z][a-z0-9+.-]{0,31}:\/\/|\bwww\.|\b(?:mailto:[^\s]+@|data:[\w.+-]+\/|file:\/)|\b[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b|\b(?:telephone|student[ _-]?id|learner[ _-]?id|email address)\s*[:=]/iu;
function safeText(v: unknown, limit: number): v is string {
  return (
    typeof v === 'string' &&
    v.trim() === v &&
    v.length > 0 &&
    v.length <= limit &&
    !/[\u0000-\u001f\u007f]/.test(v) &&
    !denySensitive.test(v)
  );
}
function sourceMaterialsAllowed(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 8) return false;
  let total = 0;
  return value.every((material) => {
    if (
      !obj(material) ||
      !only(material, ['label', 'text']) ||
      !safeText(material.label, 160) ||
      typeof material.text !== 'string'
    )
      return false;
    const body = material.text;
    // Preserve paragraphs byte-for-byte while applying the same disclosure and length checks as other model text.
    if (!safeText(body.replace(/\r?\n/g, ' '), 4000) || body.length > 4000)
      return false;
    total += material.label.length + body.length;
    return total <= 12000;
  });
}
function list(
  v: unknown,
  max: number,
  allowEmpty: boolean,
  check: (i: unknown) => boolean,
): boolean {
  return (
    Array.isArray(v) &&
    v.length <= max &&
    (allowEmpty || v.length > 0) &&
    v.every(check) &&
    new Set(v).size === v.length
  );
}
function safeContext(value: unknown): PublicLessonContext {
  if (
    !obj(value) ||
    !only(value, [...modelFields, ...derivedFields]) ||
    !safeText(value.objective, 900) ||
    (value.sourceMaterials !== undefined &&
      !sourceMaterialsAllowed(value.sourceMaterials)) ||
    !safeText(value.instructionalLevel, 240) ||
    !safeText(value.language, 80) ||
    !safeText(value.subject, 160) ||
    typeof value.targetGrade !== 'string' ||
    !/^(Pre-K|K|[1-9]|1[0-2])$/.test(value.targetGrade) ||
    (value.audienceBand !== undefined && !safeText(value.audienceBand, 160)) ||
    !list(value.rubricCriteria, 12, false, (v) => safeText(v, 450)) ||
    !list(value.supports, 18, true, (v) => safeText(v, 260)) ||
    (value.priorEvidence !== undefined &&
      !safeText(value.priorEvidence, 650)) ||
    (value.maxChoices !== undefined &&
      (!Number.isInteger(value.maxChoices) ||
        Number(value.maxChoices) < 1 ||
        Number(value.maxChoices) > 12)) ||
    !Number.isInteger(value.stepCount) ||
    Number(value.stepCount) < 1 ||
    Number(value.stepCount) > 8 ||
    !list(
      value.allowedTools,
      7,
      false,
      (v) => tools.includes(String(v)) && typeof v === 'string',
    ) ||
    !obj(value.allowedAssets) ||
    !only(value.allowedAssets, aliases)
  )
    return fail('context_invalid');
  const assets = value.allowedAssets;
  for (const key of aliases)
    if (
      !list(
        assets[key],
        64,
        true,
        (v) =>
          typeof v === 'string' &&
          /^[a-z][a-z0-9_-]{0,63}$/.test(v) &&
          !['constructor', 'prototype', '__proto__'].includes(v),
      )
    )
      return fail('context_invalid');
  return JSON.parse(JSON.stringify(value)) as PublicLessonContext;
}
function messages(
  context: PublicLessonContext,
  issues: readonly string[] = [],
): GenerationMessages {
  if (
    !Array.isArray(issues) ||
    issues.length > 8 ||
    issues.some((i) => !repairCodes.has(i))
  )
    return fail('context_invalid');
  const user = JSON.stringify(
    issues.length
      ? { context, repair: { issues: [...new Set(issues)] } }
      : { context },
  );
  return {
    system:
      systemPrompt +
      '\n\nJSON Schema (Draft 7)\n' +
      JSON.stringify(lessonSchema),
    user,
    responseSchema: lessonSchema,
  };
}
/** Pure CLI path: only the already-redacted provider envelope. */
export function buildPublicMessages(envelope: unknown): GenerationMessages {
  if (!obj(envelope) || !only(envelope, ['context']))
    return fail('context_invalid');
  return messages(safeContext(envelope.context));
}
/** Outbound provider data is derived from a filtered context + public affordances, never the request pins. */
function modelFacingContext(
  plan: TrustedLessonPlan,
  input: ModelLessonContext,
): PublicLessonContext {
  assertTrustedPlan(plan);
  if (!only(input, modelFields)) return fail('context_invalid');
  const publicContext = safeContext({
    ...input,
    subject: plan.subject,
    targetGrade: plan.grade,
    ...(plan.maxChoices !== undefined && { maxChoices: plan.maxChoices }),
    allowedTools: plan.allowedTools,
    stepCount: plan.stepOccurrences.length,
    allowedAssets: {
      imageAsset: Object.keys(plan.assets?.images ?? {}),
      audioAsset: Object.keys(plan.assets?.audio ?? {}),
      instrumentRef: Object.keys(plan.assets?.instruments ?? {}),
    },
  });
  // Some hosts use opaque learner scopes that look like ordinary tokens to a generic redactor.
  const learnerKey = plan.request.learnerKey;
  if (
    learnerKey.length >= 8 &&
    publicContext.sourceMaterials?.some(
      ({ label, text }) =>
        label.includes(learnerKey) || text.includes(learnerKey),
    )
  )
    return fail('context_invalid');
  return publicContext;
}
export function buildGenerationMessages(
  plan: TrustedLessonPlan,
  input: ModelLessonContext,
  issues: readonly string[] = [],
): GenerationMessages {
  return messages(modelFacingContext(plan, input), issues);
}

export interface StoredGeneratedLesson {
  format: 1;
  scope: string;
  binding: string;
  generationId: string;
  lesson: GeneratedLesson;
  inputFingerprint: string;
  schemaVersion: GeneratedLesson['schemaVersion'];
  /** SHA-256 hashes of the exact outbound system text and the canonically serialized accepted JSON. */
  promptSha256: string;
  contentSha256: string;
  modelVersion: string;
  providerRequestId: string;
  reviewReceipt: string;
}
export interface GenerationPorts {
  /** Must authenticate/authorize the original request before entering this code. Scope is opaque at the datastore. */
  lookup(scope: string): Promise<StoredGeneratedLesson | null>;
  /** Atomic INSERT-if-absent against the full scope. Return the canonical committed row on conflict. */
  publishOnce(
    scope: string,
    candidate: StoredGeneratedLesson,
  ): Promise<StoredGeneratedLesson>;
  invoke(
    messages: GenerationMessages,
    signal: AbortSignal,
  ): Promise<{ json: string; modelVersion: string; providerRequestId: string }>;
  /** Required server validation of semantic correctness, age/readability fit, evidence equivalence, materials and accessibility. */
  review(
    plan: TrustedLessonPlan,
    lesson: GeneratedLesson,
    signal: AbortSignal,
    publicContext?: Readonly<PublicLessonContext>,
  ): Promise<{ accepted: true; receipt: string } | { accepted: false }>;
  newGenerationId(): string;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (obj(value))
    return (
      '{' +
      Object.keys(value)
        .filter((k) => value[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
const scopeFor = (p: TrustedLessonPlan) =>
  JSON.stringify(['aivo.lesson.v1', ...pinNames.map((k) => p.request[k])]);
function bindingFor(p: TrustedLessonPlan) {
  return canonical({
    grade: p.grade,
    subject: p.subject,
    slug: p.subjectSlug,
    presentation: p.presentation,
    allowedModes: p.allowedModes,
    allowedTools: p.allowedTools,
    maxChoices: p.maxChoices,
    stepOccurrences: p.stepOccurrences,
    assets: p.assets ?? {},
  });
}
async function digest(value: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
/** Parse JSON exactly once, then check original object key tokens, including escaped equivalents. */
export function parseModelJson(raw: unknown): unknown {
  if (
    typeof raw !== 'string' ||
    raw.length > 1048576 ||
    new TextEncoder().encode(raw).length > 1048576
  )
    throw new TypeError('invalid_json');
  const parsed = JSON.parse(raw) as unknown;
  const stack: (Set<string> | null)[] = [];
  for (const m of raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]]/g)) {
    const token = m[0];
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else {
      const keys = stack.at(-1);
      if (keys) {
        let pos = m.index + token.length;
        while (pos < raw.length && /[ \r\t\n]/.test(raw[pos])) pos++;
        if (raw[pos] === ':') {
          const key = JSON.parse(token) as string;
          if (keys.has(key)) throw new TypeError('invalid_json');
          keys.add(key);
        }
      }
    }
    if (stack.length > 32) throw new TypeError('invalid_json');
  }
  return parsed;
}
async function storedResult(
  row: StoredGeneratedLesson,
  scope: string,
  binding: string,
  plan: TrustedLessonPlan,
  inputFingerprint?: string,
): Promise<CompiledLesson> {
  if (
    !row ||
    row.format !== 1 ||
    row.scope !== scope ||
    row.schemaVersion !== 'aivo.lesson.v1' ||
    row.lesson?.schemaVersion !== row.schemaVersion ||
    ![row.inputFingerprint, row.promptSha256, row.contentSha256].every(
      (id) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id),
    ) ||
    ![
      row.generationId,
      row.modelVersion,
      row.providerRequestId,
      row.reviewReceipt,
    ].every(isPin)
  )
    return fail('stored_invalid');
  if ((await digest(canonical(row.lesson))) !== row.contentSha256)
    return fail('stored_invalid');
  if (
    row.binding !== binding ||
    (inputFingerprint !== undefined &&
      row.inputFingerprint !== inputFingerprint)
  )
    return fail('binding_conflict');
  if (
    plan.request.expectedGenerationId &&
    plan.request.expectedGenerationId !== row.generationId
  )
    return fail('resume_mismatch');
  try {
    return compileLesson(row.lesson, plan, row.generationId);
  } catch {
    return fail('stored_invalid');
  }
}
function checkAbort(signal: AbortSignal) {
  if (signal.aborted) fail('cancelled');
}
async function db<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    return fail('storage_unavailable');
  }
}
function frozen<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(frozen);
    Object.freeze(value);
  }
  return value;
}
function snapshot<T>(value: T): T {
  return frozen(JSON.parse(JSON.stringify(value)) as T);
}
interface Flight {
  run: Promise<CompiledLesson>;
  abort: AbortController;
  listeners: number;
}
/** Create once per process. The datastore's unique scope is the cross-worker authority. */
export function createLessonGenerator(ports: GenerationPorts) {
  const pending = new Map<string, Flight>();
  async function produce(
    plan: TrustedLessonPlan,
    context: ModelLessonContext,
    scope: string,
    binding: string,
    inputFingerprint: string,
    signal: AbortSignal,
  ): Promise<CompiledLesson> {
    const existing = await db(() => ports.lookup(scope));
    checkAbort(signal);
    if (existing)
      return storedResult(existing, scope, binding, plan, inputFingerprint);
    if (plan.request.expectedGenerationId) return fail('resume_missing');
    const publicContext = frozen(modelFacingContext(plan, context));
    let issues: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const outbound = messages(publicContext, issues);
      checkAbort(signal);
      let response: Awaited<ReturnType<GenerationPorts['invoke']>>;
      try {
        response = await ports.invoke(outbound, signal);
      } catch {
        checkAbort(signal);
        return fail('provider_unavailable');
      }
      checkAbort(signal);
      if (
        !response ||
        !isPin(response.modelVersion) ||
        !isPin(response.providerRequestId)
      )
        return fail('provider_unavailable');
      let value: unknown;
      try {
        value = parseModelJson(response.json);
      } catch {
        issues = ['invalid_json'];
        continue;
      }
      const result = validateLesson(value);
      if (!result.ok) {
        issues = ['invalid_payload'];
        continue;
      }
      const lesson = snapshot(result.lesson);
      // Confirm feasibility before spending the semantic review call. This ID is never stored or served.
      try {
        compileLesson(lesson, plan, 'candidate-review');
      } catch (e) {
        if (e instanceof LessonCompileError && repairCodes.has(e.code)) {
          issues = [e.code];
          continue;
        }
        throw e;
      }
      let review: Awaited<ReturnType<GenerationPorts['review']>>;
      try {
        review = await ports.review(plan, lesson, signal, publicContext);
      } catch {
        checkAbort(signal);
        return fail('review_unavailable');
      }
      checkAbort(signal);
      if (review?.accepted === false) {
        issues = ['review_rejected'];
        continue;
      }
      if (review?.accepted !== true || !isPin(review.receipt))
        return fail('review_unavailable');
      const id = ports.newGenerationId();
      if (!isPin(id)) return fail('stored_invalid');
      const candidate: StoredGeneratedLesson = {
        format: 1,
        scope,
        binding,
        inputFingerprint,
        generationId: id,
        lesson,
        schemaVersion: lesson.schemaVersion,
        promptSha256: await digest(outbound.system),
        contentSha256: await digest(canonical(lesson)),
        modelVersion: response.modelVersion,
        providerRequestId: response.providerRequestId,
        reviewReceipt: review.receipt,
      };
      checkAbort(signal);
      const canonicalRecord = await db(() =>
        ports.publishOnce(scope, candidate),
      );
      return storedResult(
        canonicalRecord,
        scope,
        binding,
        plan,
        inputFingerprint,
      );
    }
    return fail('generation_rejected');
  }
  return async function generate(
    rawPlan: TrustedLessonPlan,
    rawContext: ModelLessonContext,
    signal?: AbortSignal,
  ): Promise<CompiledLesson> {
    if (signal?.aborted) return fail('cancelled');
    assertTrustedPlan(rawPlan);
    const plan = snapshot(rawPlan);
    const scope = scopeFor(plan),
      binding = await digest(bindingFor(plan));
    // For an exact resume, consult only committed state and never join a new model run.
    if (plan.request.expectedGenerationId) {
      const row = await db(() => ports.lookup(scope));
      if (signal?.aborted) return fail('cancelled');
      if (!row) return fail('resume_missing');
      return storedResult(row, scope, binding, plan);
    }
    const context = snapshot(rawContext);
    buildGenerationMessages(plan, context);
    const inputFingerprint = await digest(canonical(context));
    const key = JSON.stringify([scope, binding, inputFingerprint]);
    let flight = pending.get(key);
    if (!flight) {
      const abort = new AbortController();
      const job: Flight = {
        run: produce(
          plan,
          context,
          scope,
          binding,
          inputFingerprint,
          abort.signal,
        ),
        abort,
        listeners: 0,
      };
      pending.set(key, job);
      flight = job;
      const finish = () => {
        if (pending.get(key) === job) pending.delete(key);
      };
      void job.run.then(finish, finish);
    }
    const job = flight;
    job.listeners++;
    return new Promise<CompiledLesson>((resolve, reject) => {
      let ended = false;
      const end = () => {
        if (ended) return false;
        ended = true;
        signal?.removeEventListener('abort', onAbort);
        job.listeners--;
        return true;
      };
      const onAbort = () => {
        if (!end()) return;
        if (!job.listeners) {
          if (pending.get(key) === job) pending.delete(key);
          job.abort.abort();
        }
        reject(new LessonGenerationError('cancelled'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) {
        onAbort();
        return;
      }
      job.run.then(
        (v) => {
          if (end()) resolve(v);
        },
        (e) => {
          if (end()) reject(e);
        },
      );
    });
  };
}
