/** V1 learner-safe content. Assessment evidence, item keys and rubrics stay in the assessment service. */
export type DiscoverySupport = 'readDirections' | 'readPassage' | 'largeText' | 'quietLayout' | 'breaks' | 'untimed' | 'aac';
export interface DiscoveryOption { id: string; label: string }
export type DiscoveryInteraction =
  | { kind: 'choice'; options: DiscoveryOption[]; minSelections: number; maxSelections: number }
  | { kind: 'highlight'; segments: DiscoveryOption[]; minSelections: number; maxSelections: number }
  | { kind: 'number'; min: number; max: number; unit?: string }
  | { kind: 'numberLine'; min: number; max: number; step: number; unit?: string }
  | { kind: 'order'; items: DiscoveryOption[] }
  | { kind: 'group'; items: DiscoveryOption[]; groups: DiscoveryOption[] }
  | { kind: 'text'; maxLength: number }
  | { kind: 'draw'; alternativePrompt: string }
  | { kind: 'speech'; alternativePrompt: string };

export interface DiscoveryActivity {
  schemaVersion: 'aivo.discovery.activity/1';
  id: string;
  domain: string;
  strand: string;
  skillId: string;
  prompt: string;
  passage?: string;
  supports: DiscoverySupport[];
  interaction: DiscoveryInteraction;
}

/** Coordinates use [0,1] relative to the drawing surface, independent of the device. */
export interface DiscoveryPoint { x: number; y: number }
export type DiscoveryAnswer =
  | { kind: 'choice' | 'highlight'; selected: string[] }
  | { kind: 'number' | 'numberLine'; value: number }
  | { kind: 'order'; ordered: string[] }
  | { kind: 'group'; assignments: { itemId: string; groupId: string }[] }
  | { kind: 'text'; text: string }
  | { kind: 'draw'; strokes: DiscoveryPoint[][]; description?: string }
  | { kind: 'speech'; transcript: string; inputMode: 'typed' | 'aac' | 'confirmed_transcript' }
  | { kind: 'unavailable'; reason: 'access_barrier' | 'skip' };

export interface DiscoveryGradeMeasurement {
  subjectKey: 'reading' | 'writing' | 'math';
  unit: 'grade_equivalent';
  gradeLow: number;
  gradeHigh: number;
  intervalLow: number;
  intervalHigh: number;
  scaleKey: string;
  scaleVersion: string;
  scaleDigest: string;
  releaseId: string;
}

export interface DiscoveryResultsRow {
  /** Present only on a released, reviewed scale measurement. */
  measurement?: DiscoveryGradeMeasurement;
  key: string;
  domain: string;
  strand: string;
  status: 'measured_point' | 'measured_range' | 'instructional_start' | 'provisional' | 'observed' | 'insufficient' | 'pending' | 'not_assessed';
  result: string;
  evidence: string;
  confidence: string;
  nextStep: string;
  sourceRefs: string[];
}
export interface DiscoveryResultsReport {
  schemaVersion: 'aivo.discovery.results/1';
  id: string;
  learnerId: string;
  sessionId: string;
  profileVersion: number;
  learnerName: string;
  enrolledGrade: string;
  completedAt: string;
  rows: DiscoveryResultsRow[];
  supports: string[];
}
export type DiscoveryEvidenceReport = Omit<DiscoveryResultsReport, 'profileVersion'> & {profileVersion: null};
export interface DiscoveryApproval {
  reportId: string;
  sessionId: string;
  profileVersion: number;
}

export type DiscoveryPlayerState =
  | { status: 'not_started'; introduction?: {band:'young'|'middle'|'older';theme?:string} }
  | { status: 'alternate'; pathway: 'observational' | 'adult' | 'team_observations' }
  | { status: 'paused' | 'legacy'; sessionId: string }
  | { status: 'activity'; sessionId: string; activity: DiscoveryActivity; draft?: DiscoveryAnswer; completed: number; total?: number }
  | { status: 'loading_activity' | 'preparing' | 'awaiting_review' | 'ready' | 'needs_evidence'; sessionId: string }
  | { status: 'unavailable'; reason: 'permission' | 'consent' | 'model' | 'unsupported' | 'offline' | 'invalid' | 'conflict' | 'configuration'; message: string; retryable: boolean };

export interface DiscoveryReviewContext {
  fields: {field:string; value:string; source:string}[];
  conflicts: {field:string; values:{value:string;source:string}[]}[];
  canCorrect:boolean;
  editable:{supports:DiscoverySupport[];theme?:string};
}
export type DiscoveryReviewState =
  | { status: 'not_started' }
  | { status: 'awaiting_review' | 'ready'; report: DiscoveryResultsReport; context?: DiscoveryReviewContext }
  | { status: 'archived'; report: DiscoveryResultsReport | DiscoveryEvidenceReport; context?: DiscoveryReviewContext }
  | Extract<DiscoveryPlayerState,{status:'unavailable'}>
  | { status: 'preparing'; sessionId: string }
  | { status: 'needs_evidence'; sessionId: string; report?: DiscoveryEvidenceReport; context?: DiscoveryReviewContext };

/** The client carries preparation references, never the adult's permission or an assessment key. */
export interface DiscoveryStartOptions {
  theme?: string;
  supports?: DiscoverySupport[];
  preparationSource?: 'family' | 'district';
  preparationCycle?: string;
  schoolProctor?: boolean;
  repeatSessionId?: string;
}
export interface DiscoverySubmission {
  sessionId: string;
  activityId: string;
  /** Use one stable opaque ID per submission and reuse it when retrying after a lost acknowledgement. */
  attemptId: string;
  answer: DiscoveryAnswer;
}
export type DiscoveryRequest = (path: string, options: {method: 'GET' | 'POST'; body?: unknown}) => Promise<unknown>;

export class DiscoveryContractError extends Error {
  constructor(readonly field: string) {
    super('Invalid discovery field: ' + field);
    this.name = 'DiscoveryContractError';
  }
}

function fail(field: string): never {
  throw new DiscoveryContractError(field);
}
function record(input: unknown, field: string): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(field);
  const proto: unknown = Object.getPrototypeOf(input);
  if (proto !== null && proto !== Object.prototype) fail(field);
  return input as Record<string, unknown>;
}
function only(o: Record<string, unknown>, keys: readonly string[], field: string): void {
  if (Object.keys(o).some(k => !keys.includes(k))) fail(field);
}
function word(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim().length || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) fail(field);
  return value;
}
function display(value: unknown, field: string, max = 240): string {
  const text = word(value, field, max);
  // Data contract admits plain text. Equality comparisons in math (e.g. x < 4) remain valid.
  if (/<\/?[a-z][\w:-]*(?:\s[^<>]*)?\s*\/?>/iu.test(text)) fail(field);
  return text;
}
function id(value: unknown, field: string): string {
  const s = word(value, field, 256);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:/@-]*$/.test(s) || ['constructor','prototype','__proto__'].includes(s)) fail(field);
  return s;
}
function number(value: unknown, field: string, min = -1e12, max = 1e12): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(field);
  return value;
}
function integer(value: unknown, field: string, min: number, max: number): number {
  const n = number(value, field, min, max);
  return Number.isInteger(n) ? n : fail(field);
}
function list(value: unknown, field: string, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) fail(field);
  return value;
}
function distinct(strings: string[], field: string): void {
  if (new Set(strings).size !== strings.length) fail(field);
}
function oneOf<T extends string>(value: unknown, values: readonly T[], field: string): T {
  return typeof value === 'string' && values.includes(value as T) ? value as T : fail(field);
}
const supportTypes: readonly DiscoverySupport[] = ['readDirections','readPassage','largeText','quietLayout','breaks','untimed','aac'];
function parseSupports(value: unknown): DiscoverySupport[] {
  const out = list(value,'supports',0,supportTypes.length).map(v => oneOf(v,supportTypes,'support'));
  distinct(out, 'supports');
  return out;
}
function options(value: unknown, field: string, min: number, max: number): DiscoveryOption[] {
  const result = list(value, field, min, max).map(item => {
    const o = record(item,field);
    only(o,['id','label'],field);
    return {id:id(o.id,field + '.id'),label:display(o.label,field + '.label',800)};
  });
  distinct(result.map(item => item.id),field);
  return result;
}
function parseInteraction(input: unknown): DiscoveryInteraction {
  const o = record(input,'interaction');
  switch (o.kind) {
    case 'choice':
    case 'highlight': {
      const field = o.kind === 'choice' ? 'options' : 'segments';
      only(o,['kind',field,'minSelections','maxSelections'],'interaction');
      const items = options(o[field],field,o.kind === 'choice' ? 2 : 1,32);
      const minSelections = integer(o.minSelections,'minSelections',1,items.length);
      const maxSelections = integer(o.maxSelections,'maxSelections',minSelections,items.length);
      return o.kind === 'choice' ? {kind:'choice',options:items,minSelections,maxSelections} :
        {kind:'highlight',segments:items,minSelections,maxSelections};
    }
    case 'number':
    case 'numberLine': {
      only(o,o.kind === 'number' ? ['kind','min','max','unit'] : ['kind','min','max','step','unit'],'interaction');
      const min = number(o.min,'min'), max = number(o.max,'max');
      if (max <= min) fail('max');
      const unit = o.unit === undefined ? {} : {unit:display(o.unit,'unit',40)};
      if (o.kind === 'number') return {kind:'number',min,max,...unit};
      const step = number(o.step,'step');
      const stops = (max-min)/step;
      if (step <= 0 || stops < 1 || stops > 1000 || !onGrid(stops)) fail('step');
      return {kind:'numberLine',min,max,step,...unit};
    }
    case 'order':
      only(o,['kind','items'],'interaction');
      return {kind:'order',items:options(o.items,'items',2,32)};
    case 'group':
      only(o,['kind','items','groups'],'interaction');
      return {kind:'group',items:options(o.items,'items',1,32),groups:options(o.groups,'groups',2,12)};
    case 'text':
      only(o,['kind','maxLength'],'interaction');
      return {kind:'text',maxLength:integer(o.maxLength,'maxLength',1,4000)};
    case 'draw':
    case 'speech':
      only(o,['kind','alternativePrompt'],'interaction');
      return {kind:o.kind,alternativePrompt:display(o.alternativePrompt,'alternativePrompt',800)};
    default: return fail('interaction.kind');
  }
}
function onGrid(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-7;
}

/** Check public model output before persistence as well as before rendering. Unknown keys are errors. */
export function parseDiscoveryActivity(input: unknown): DiscoveryActivity {
  const o = record(input,'activity');
  only(o,['schemaVersion','id','domain','strand','skillId','prompt','passage','supports','interaction'],'activity');
  if (o.schemaVersion !== 'aivo.discovery.activity/1') fail('activity.schemaVersion');
  return {schemaVersion:'aivo.discovery.activity/1', id:id(o.id,'activity.id'), domain:display(o.domain,'domain',120),
    strand:display(o.strand,'strand',180),skillId:id(o.skillId,'skillId'),prompt:display(o.prompt,'prompt',2000),
    ...(o.passage === undefined ? {} : {passage:display(o.passage,'passage',12000)}),
    supports:parseSupports(o.supports), interaction:parseInteraction(o.interaction)};
}
function chosen(value: unknown, field: string, items: DiscoveryOption[], min: number, max: number): string[] {
  const ids = list(value,field,min,max).map(v => id(v,field));
  distinct(ids,field);
  const allowed = new Set(items.map(v => v.id));
  if (ids.some(k => !allowed.has(k))) fail(field);
  return ids;
}
export function parseDiscoveryAnswer(input: unknown, activity: DiscoveryActivity): DiscoveryAnswer {
  return parseResponse(input,activity,false);
}
/** Validate work-in-progress for the current serving. A draft never advances an item or produces a score. */
export function parseDiscoveryDraft(input: unknown, activity: DiscoveryActivity): DiscoveryAnswer {
  return parseResponse(input,activity,true);
}
function parseResponse(input: unknown, activity: DiscoveryActivity, draft: boolean): DiscoveryAnswer {
  const o = record(input,'answer'), interaction = activity.interaction;
  if (o.kind === 'unavailable') {
    if (draft) fail('draft.kind');
    only(o,['kind','reason'],'answer');
    return {kind:'unavailable',reason:oneOf(o.reason,['skip','access_barrier'] as const,'reason')};
  }
  if (o.kind !== interaction.kind) fail('answer.kind');
  switch (interaction.kind) {
    case 'choice':
    case 'highlight':
      only(o,['kind','selected'],'answer');
      return {kind:interaction.kind,selected:chosen(o.selected,'selected',interaction.kind === 'choice' ? interaction.options : interaction.segments,draft ? 1 : interaction.minSelections,interaction.maxSelections)};
    case 'number':
    case 'numberLine': {
      only(o,['kind','value'],'answer');
      const value = number(o.value,'value',interaction.min,interaction.max);
      if (interaction.kind === 'numberLine' && !onGrid((value-interaction.min)/interaction.step)) fail('value');
      return {kind:interaction.kind,value};
    }
    case 'order':
      only(o,['kind','ordered'],'answer');
      return {kind:'order',ordered:chosen(o.ordered,'ordered',interaction.items,draft ? 1 : interaction.items.length,interaction.items.length)};
    case 'group': {
      only(o,['kind','assignments'],'answer');
      const groups = new Set(interaction.groups.map(v => v.id));
      const assignments = list(o.assignments,'assignments',draft ? 1 : interaction.items.length,interaction.items.length).map(raw => {
        const a = record(raw,'assignment');
        only(a,['itemId','groupId'],'assignment');
        return {itemId:id(a.itemId,'itemId'),groupId:id(a.groupId,'groupId')};
      });
      chosen(assignments.map(a => a.itemId),'assignments',interaction.items,draft ? 1 : interaction.items.length,interaction.items.length);
      if (assignments.some(a => !groups.has(a.groupId))) fail('assignments.groupId');
      return {kind:'group',assignments};
    }
    case 'text':
      only(o,['kind','text'],'answer');
      return {kind:'text',text:word(o.text,'text',interaction.maxLength)};
    case 'draw': {
      only(o,['kind','strokes','description'],'answer');
      let points = 0;
      const strokes = list(o.strokes,'strokes',0,128).map(raw => list(raw,'stroke',1,512).map(item => {
        if (++points > 4096) fail('strokes');
        const p = record(item,'point');
        only(p,['x','y'],'point');
        return {x:number(p.x,'point.x',0,1),y:number(p.y,'point.y',0,1)};
      }));
      const description = o.description === undefined ? undefined : word(o.description,'description',4000);
      if (!strokes.length && !description) fail('strokes');
      return {kind:'draw',strokes,...(description === undefined ? {} : {description})};
    }
    case 'speech':
      only(o,['kind','transcript','inputMode'],'answer');
      return {kind:'speech',transcript:word(o.transcript,'transcript',4000),
        inputMode:oneOf(o.inputMode,['typed','aac','confirmed_transcript'] as const,'inputMode')};
  }
}
const resultStatuses = ['measured_point','measured_range','instructional_start','provisional','observed','insufficient','pending','not_assessed'] as const;
const unavailableReasons = ['permission','consent','model','unsupported','offline','invalid','conflict','configuration'] as const;
export type DiscoveryUnavailable = Extract<DiscoveryPlayerState,{status:'unavailable'}>;

function gradeMeasurement(raw: unknown): DiscoveryGradeMeasurement {
  const o = record(raw,'measurement');
  only(o,['subjectKey','unit','gradeLow','gradeHigh','intervalLow','intervalHigh','scaleKey','scaleVersion','scaleDigest','releaseId'],'measurement');
  const gradeLow = integer(o.gradeLow,'gradeLow',0,12);
  const gradeHigh = integer(o.gradeHigh,'gradeHigh',gradeLow,12);
  const scaleDigest = id(o.scaleDigest,'scaleDigest');
  if (!/^sha256:[0-9a-f]{64}$/.test(scaleDigest)) fail('scaleDigest');
  return {subjectKey:oneOf(o.subjectKey,['reading','writing','math'] as const,'subjectKey'),
    unit:oneOf(o.unit,['grade_equivalent'] as const,'unit'),gradeLow,gradeHigh,
    intervalLow:number(o.intervalLow,'intervalLow',0,gradeLow),intervalHigh:number(o.intervalHigh,'intervalHigh',gradeHigh,12),
    scaleKey:id(o.scaleKey,'scaleKey'),scaleVersion:id(o.scaleVersion,'scaleVersion'),scaleDigest,releaseId:id(o.releaseId,'releaseId')};
}

function resultRow(value: unknown): DiscoveryResultsRow {
  const o = record(value,'resultRow');
  only(o,['key','domain','strand','status','result','evidence','confidence','nextStep','sourceRefs','measurement'],'resultRow');
  const sourceRefs = list(o.sourceRefs,'sourceRefs',0,256).map(r => id(r,'sourceRef'));
  const status = oneOf(o.status,resultStatuses,'row.status');
  if ((status === 'measured_point' || status === 'measured_range') && !sourceRefs.length) fail('sourceRefs');
  const measurement = o.measurement === undefined ? undefined : gradeMeasurement(o.measurement);
  if (status === 'measured_point' || status === 'measured_range') {
    if (!measurement || (status === 'measured_point') !== (measurement.gradeLow === measurement.gradeHigh)) fail('measurement');
  } else if (measurement) fail('measurement');
  distinct(sourceRefs,'sourceRefs');
  return {...(measurement ? {measurement} : {}),key:id(o.key,'row.key'),domain:display(o.domain,'domain',120),strand:display(o.strand,'strand',180),status,
    result:display(o.result,'row.result',1600),evidence:display(o.evidence,'row.evidence',2000),
    confidence:display(o.confidence,'row.confidence',480),nextStep:display(o.nextStep,'row.nextStep',1200),sourceRefs};
}
function parseReportBody(input: unknown): DiscoveryResultsReport | DiscoveryEvidenceReport {
  const o = record(input,'report');
  only(o,['schemaVersion','id','learnerId','sessionId','profileVersion','learnerName','enrolledGrade','completedAt','rows','supports'],'report');
  if (o.schemaVersion !== 'aivo.discovery.results/1') fail('report.schemaVersion');
  const completedAt = word(o.completedAt,'completedAt',48);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(completedAt) || !Number.isFinite(Date.parse(completedAt))) fail('completedAt');
  const rows = list(o.rows,'rows',1,256).map(resultRow);
  distinct(rows.map(r => r.key),'row.key');
  return {schemaVersion:'aivo.discovery.results/1',id:id(o.id,'report.id'),learnerId:id(o.learnerId,'learnerId'),
    sessionId:id(o.sessionId,'sessionId'),profileVersion:o.profileVersion === null ? null : integer(o.profileVersion,'profileVersion',1,Number.MAX_SAFE_INTEGER),
    learnerName:display(o.learnerName,'learnerName',240),enrolledGrade:display(o.enrolledGrade,'enrolledGrade',120),
    completedAt,rows,supports:list(o.supports,'supports',0,128).map(s => display(s,'report.support',400))};
}
export function parseDiscoveryResultsReport(input: unknown): DiscoveryResultsReport {
  const report = parseReportBody(input);
  if (report.profileVersion === null) fail('profileVersion');
  return report;
}
export function parseDiscoveryEvidenceReport(input: unknown): DiscoveryEvidenceReport {
  const report = parseReportBody(input);
  if (report.profileVersion !== null) fail('profileVersion');
  return report;
}
function parseUnavailable(o: Record<string,unknown>): DiscoveryUnavailable {
  only(o,['status','reason','message','retryable'],'unavailable');
  if (typeof o.retryable !== 'boolean') fail('retryable');
  return {status:'unavailable',reason:oneOf(o.reason,unavailableReasons,'reason'),message:display(o.message,'message',1600),retryable:o.retryable};
}
export function parseDiscoveryPlayerState(input: unknown): DiscoveryPlayerState {
  const o = record(input,'playerState');
  switch (o.status) {
    case 'not_started': {
      only(o,['status','introduction'],'playerState');
      if (o.introduction === undefined) return {status:'not_started'};
      const intro = record(o.introduction,'introduction');
      only(intro,['band','theme'],'introduction');
      return {status:'not_started',introduction:{band:oneOf(intro.band,['young','middle','older'] as const,'introduction.band'),
        ...(intro.theme === undefined ? {} : {theme:display(intro.theme,'introduction.theme',96)})}};
    }
    case 'alternate':
      only(o,['status','pathway'],'playerState');
      return {status:'alternate',pathway:oneOf(o.pathway,['observational','adult','team_observations'] as const,'pathway')};
    case 'activity': {
      only(o,['status','sessionId','activity','draft','completed','total'],'playerState');
      const completed = integer(o.completed,'completed',0,100000);
      const total = o.total === undefined ? undefined : integer(o.total,'total',completed+1,100001);
      const activity = parseDiscoveryActivity(o.activity);
      return {status:'activity',sessionId:id(o.sessionId,'sessionId'),activity,completed,
        ...(o.draft === undefined ? {} : {draft:parseDiscoveryDraft(o.draft,activity)}),
        ...(total === undefined ? {} : {total})};
    }
    case 'loading_activity': case 'preparing': case 'awaiting_review': case 'ready': case 'needs_evidence': case 'paused': case 'legacy':
      only(o,['status','sessionId'],'playerState');
      return {status:o.status,sessionId:id(o.sessionId,'sessionId')};
    case 'unavailable': return parseUnavailable(o);
    default: return fail('playerState.status');
  }
}
function parseReviewContext(input:unknown): DiscoveryReviewContext {
  const o=record(input,'context');
  only(o,['fields','conflicts','canCorrect','editable'],'context');
  const textPair=(input:unknown) => {
    const pair=record(input,'fieldValue');
    return {value:display(pair.value,'value',200),source:display(pair.source,'source',120)};
  };
  if(typeof o.canCorrect!=='boolean') fail('canCorrect');
  const editable=record(o.editable,'editable');
  only(editable,['supports','theme'],'editable');
  return {fields:list(o.fields,'fields',0,512).map(raw=>{
    const field=record(raw,'field'); only(field,['field','value','source'],'field');
    return {field:display(field.field,'field',100),...textPair(field)};
  }),conflicts:list(o.conflicts,'conflicts',0,32).map(raw=>{
    const conflict=record(raw,'conflict'); only(conflict,['field','values'],'conflict');
    return {field:display(conflict.field,'field',100),values:list(conflict.values,'conflictValues',2,128).map(raw=>{
      const pair=record(raw,'pair');only(pair,['value','source'],'pair');return textPair(pair);
    })};
  }),canCorrect:o.canCorrect,editable:{supports:parseSupports(editable.supports),
    ...(editable.theme===undefined ? {} : {theme:display(editable.theme,'theme',96)})}};
}
export function parseDiscoveryReviewState(input: unknown): DiscoveryReviewState {
  const o = record(input,'reviewState');
  switch (o.status) {
    case 'not_started':
      only(o,['status'],'reviewState');
      return {status:'not_started'};
    case 'needs_evidence': {
      only(o,['status','sessionId','report','context'],'reviewState');
      const sessionId = id(o.sessionId,'sessionId');
      if (o.report === undefined) return {status:'needs_evidence',sessionId};
      const report = parseDiscoveryEvidenceReport(o.report);
      if (report.sessionId !== sessionId) fail('report.sessionId');
      return {status:'needs_evidence',sessionId,report,...(o.context===undefined?{}:{context:parseReviewContext(o.context)})};
    }
    case 'preparing':
      only(o,['status','sessionId'],'reviewState');
      return {status:o.status,sessionId:id(o.sessionId,'sessionId')};
    case 'archived': {
      only(o,['status','report','context'],'reviewState');
      const context = o.context === undefined ? undefined : parseReviewContext(o.context);
      if (context?.canCorrect) fail('archived.canCorrect');
      return {status:'archived',report:parseReportBody(o.report),...(context ? {context} : {})};
    }
    case 'awaiting_review': case 'ready':
      only(o,['status','report','context'],'reviewState');
      return {status:o.status,report:parseDiscoveryResultsReport(o.report),...(o.context===undefined?{}:{context:parseReviewContext(o.context)})};
    case 'unavailable': return parseUnavailable(o);
    default: return fail('reviewState.status');
  }
}
export function parseDiscoveryApproval(input: unknown): DiscoveryApproval {
  const o = record(input,'approval');
  only(o,['sessionId','reportId','profileVersion'],'approval');
  return {sessionId:id(o.sessionId,'sessionId'),reportId:id(o.reportId,'reportId'),
    profileVersion:integer(o.profileVersion,'profileVersion',1,Number.MAX_SAFE_INTEGER)};
}
export function parseDiscoveryStartOptions(input: unknown): DiscoveryStartOptions {
  const o = record(input,'startOptions');
  only(o,['theme','supports','preparationSource','preparationCycle','schoolProctor','repeatSessionId'],'startOptions');
  if (o.schoolProctor !== undefined && typeof o.schoolProctor !== 'boolean') fail('schoolProctor');
  return {
    ...(o.theme === undefined ? {} : {theme:display(o.theme,'theme',96)}),
    ...(o.supports === undefined ? {} : {supports:parseSupports(o.supports)}),
    ...(o.preparationSource === undefined ? {} : {preparationSource:oneOf(o.preparationSource,['family','district'] as const,'preparationSource')}),
    ...(o.preparationCycle === undefined ? {} : {preparationCycle:id(o.preparationCycle,'preparationCycle')}),
    ...(o.repeatSessionId === undefined ? {} : {repeatSessionId:id(o.repeatSessionId,'repeatSessionId')}),
    ...(o.schoolProctor === undefined ? {} : {schoolProctor:o.schoolProctor}),
  };
}

/** The injected adapter reuses the host's sign-in session, base URL, and error handling.
 * Return the JSON body from the route; transport/envelope-specific unwrapping belongs in that adapter.
 * A network or contract failure cannot produce a ready lesson or a fake assessment.
 */
export function createDiscoveryClient(request: DiscoveryRequest, learnerId: string) {
  const base = '/api/discovery/'+encodeURIComponent(id(learnerId,'learnerId'))+'/';
  async function call<T>(route: string, parse: (value: unknown) => T, body?: unknown): Promise<T | DiscoveryUnavailable> {
    let value: unknown;
    try {
      value = await request(base+route,body === undefined ? {method:'GET'} : {method:'POST',body});
    } catch {
      return {status:'unavailable',reason:'offline',message:'Discovery could not connect. Check your connection and try again.',retryable:true};
    }
    try {
      return parse(value);
    } catch {
      return {status:'unavailable',reason:'invalid',message:'The discovery information cannot be displayed. Reopen the assessment to refresh it.',retryable:true};
    }
  }
  function readReview(value: unknown, sessionId?: string, approval?: DiscoveryApproval): DiscoveryReviewState {
    const review = parseDiscoveryReviewState(value);
    if ('report' in review && review.report) {
      if (review.report.learnerId !== learnerId) fail('report.learnerId');
      if (sessionId && review.report.sessionId !== sessionId) fail('report.sessionId');
      if (approval && (review.report.id !== approval.reportId || review.report.profileVersion !== approval.profileVersion)) {
        fail('report.approval');
      }
    } else if (sessionId && 'sessionId' in review && review.sessionId !== sessionId) {
      fail('sessionId');
    }
    return review;
  }
  return {
    state: (): Promise<DiscoveryPlayerState> => call('state',parseDiscoveryPlayerState),
    start: (options: DiscoveryStartOptions = {}): Promise<DiscoveryPlayerState> =>
      call('start',parseDiscoveryPlayerState,parseDiscoveryStartOptions(options)),
    answer: (submission: DiscoverySubmission): Promise<DiscoveryPlayerState> => call('answer',parseDiscoveryPlayerState,submission),
    pause: (sessionId: string, draft?: {activityId:string;answer:DiscoveryAnswer}): Promise<DiscoveryPlayerState> =>
      call('pause',parseDiscoveryPlayerState,{sessionId:id(sessionId,'sessionId'),
        ...(draft === undefined ? {} : {draft:{activityId:id(draft.activityId,'activityId'),answer:draft.answer}})}),
    report: (sessionId?: string, reportId?: string): Promise<DiscoveryReviewState> => {
      const query: string[] = [];
      if (sessionId !== undefined) query.push('sessionId='+encodeURIComponent(id(sessionId,'sessionId')));
      if (reportId !== undefined) query.push('reportId='+encodeURIComponent(id(reportId,'reportId')));
      return call('report'+(query.length ? '?'+query.join('&') : ''),value => {
        const review=readReview(value,sessionId);
        if (reportId !== undefined && review.status !== 'unavailable' &&
            (!('report' in review) || review.report?.id !== reportId)) fail('report.id');
        return review;
      });
    },
    correct: (approval: DiscoveryApproval, changes:{supports?:DiscoverySupport[];theme?:string}):Promise<DiscoveryReviewState> =>
      call('revision',value => {
        const next=readReview(value,approval.sessionId);
        if(next.status==='awaiting_review' && next.report.profileVersion<=approval.profileVersion) fail('correction.profileVersion');
        if(next.status==='ready') fail('correction.status');
        return next;
      },{...parseDiscoveryApproval(approval),operation:'correction',changes:parseDiscoveryStartOptions(changes)}),
    approve: (approval: DiscoveryApproval): Promise<DiscoveryReviewState> =>
      call('approve',value => readReview(value,approval.sessionId,approval),parseDiscoveryApproval(approval)),
  };
}
export type DiscoveryClient = ReturnType<typeof createDiscoveryClient>;
