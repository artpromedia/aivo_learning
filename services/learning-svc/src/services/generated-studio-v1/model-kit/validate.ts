/** Server-side model output validation. Pass the decoded JSON from a provider. */
import schemaDocument from './schema/lesson-v1.json' with { type: 'json' };

export type GeneratedTool =
  | 'mark'
  | 'order'
  | 'model'
  | 'compose'
  | 'sketch'
  | 'board'
  | 'observe';
export interface GeneratedStep {
  title: string;
  goal: string;
  materials: string[];
  tool: GeneratedTool;
  prompt: string;
  options: string[];
  hint: string;
  feedback: string;
  transfer: string;
  access: string;
  imageAsset?: string;
  audioAsset?: string;
  instrumentRef?: string;
  table?: { caption: string; rows: string[][] };
}
export interface GeneratedLesson {
  schemaVersion: 'aivo.lesson.v1';
  title: string;
  steps: GeneratedStep[];
}
export type LessonValidation =
  | { ok: true; lesson: GeneratedLesson }
  | { ok: false; errors: string[] };

/** Both adapters and the local validator use the same immutable Draft 7 schema. */
function freezeTree<T>(node: T): T {
  if (node && typeof node === 'object') {
    Object.values(node).forEach(freezeTree);
    Object.freeze(node);
  }
  return node;
}
export const lessonSchema = freezeTree(schemaDocument);

interface Rule {
  $ref?: string;
  type?: 'string' | 'array' | 'object';
  pattern?: string;
  const?: string;
  enum?: string[];
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  items?: Rule;
  properties?: Record<string, Rule>;
  required?: string[];
  additionalProperties?: false;
  anyOf?: Rule[];
  allOf?: Rule[];
  if?: Rule;
  then?: Rule;
  not?: Rule;
}
const root: Rule = lessonSchema as Rule;
const defs: Record<string, Rule> = lessonSchema.definitions as Record<
  string,
  Rule
>;
const patterns = new Map<string, RegExp>();
function matches(pattern: string, value: string) {
  let re = patterns.get(pattern);
  if (!re) {
    re = new RegExp(pattern, 'u');
    patterns.set(pattern, re);
  }
  return re.test(value);
}
const own = (value: object, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function passes(rule: Rule, value: unknown) {
  const errors: string[] = [];
  inspect(rule, value, '$', errors);
  return errors.length === 0;
}
// This evaluator implements exactly the local keywords used in lesson-v1.json.
// The coverage test fails if the schema adds an unevaluated validation keyword.
function inspect(rule: Rule, value: unknown, path: string, errors: string[]) {
  if (errors.length >= 10) return;
  const reject = (message: string) => {
    if (errors.length < 10) errors.push(path + ' ' + message);
  };
  if (rule.$ref) {
    const target = defs[rule.$ref.slice('#/definitions/'.length)];
    if (!target) throw new Error('Invalid internal schema reference');
    inspect(target, value, path, errors);
    return;
  }
  if (rule.const !== undefined && value !== rule.const) {
    reject('has the wrong schema version.');
    return;
  }
  if (rule.enum && !rule.enum.some((v) => v === value)) {
    reject('has an unsupported value.');
    return;
  }
  if (rule.type === 'string' && typeof value !== 'string') {
    reject('must be a string.');
    return;
  }
  if (rule.type === 'array' && !Array.isArray(value)) {
    reject('must be a list.');
    return;
  }
  if (rule.type === 'object' && !isObject(value)) {
    reject('must be an object.');
    return;
  }
  if (typeof value === 'string') {
    if (rule.maxLength !== undefined && value.length > rule.maxLength * 2) {
      reject('is too long.');
      return;
    }
    if (rule.maxLength !== undefined || rule.minLength !== undefined) {
      const count = Array.from(value).length; // Draft 7 counts Unicode code points.
      if (rule.minLength !== undefined && count < rule.minLength) {
        reject('is too short.');
        return;
      }
      if (rule.maxLength !== undefined && count > rule.maxLength) {
        reject('is too long.');
        return;
      }
    }
    if (rule.pattern !== undefined && !matches(rule.pattern, value)) {
      reject('contains unsupported or blank text.');
      return;
    }
  }
  if (Array.isArray(value)) {
    if (rule.minItems !== undefined && value.length < rule.minItems) {
      reject('needs more entries.');
      return;
    }
    if (rule.maxItems !== undefined && value.length > rule.maxItems) {
      reject('has too many entries.');
      return;
    }
    // The only uniqueItems field in version 1 is an array of strings.
    if (rule.uniqueItems && new Set(value).size !== value.length) {
      reject('must contain distinct entries.');
      return;
    }
    if (rule.items)
      for (let i = 0; i < value.length; i++)
        inspect(rule.items, value[i], path + '[' + i + ']', errors);
  }
  if (isObject(value)) {
    if (
      rule.type === 'object' &&
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    ) {
      reject('must be decoded JSON.');
      return;
    }
    if (rule.required)
      for (const name of rule.required)
        if (!own(value, name)) reject('is missing ' + name + '.');
    if (
      rule.additionalProperties === false &&
      Object.keys(value).some((name) => !own(rule.properties || {}, name))
    )
      reject('contains an unexpected field.');
    if (rule.properties)
      for (const [name, schema] of Object.entries(rule.properties)) {
        if (own(value, name))
          inspect(schema, value[name], path + '.' + name, errors);
      }
  }
  if (rule.not && passes(rule.not, value))
    reject('contains a disallowed value.');
  if (rule.anyOf && !rule.anyOf.some((choice) => passes(choice, value)))
    reject('has an inconsistent shape.');
  if (rule.allOf)
    for (const condition of rule.allOf) inspect(condition, value, path, errors);
  if (rule.if && rule.then && passes(rule.if, value))
    inspect(rule.then, value, path, errors);
}
function copyData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(copyData);
  if (isObject(value))
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, copyData(child)]),
    );
  return value;
}
export function validateLesson(value: unknown): LessonValidation {
  const errors: string[] = [];
  inspect(root, value, '$', errors);
  if (errors.length) return { ok: false, errors };
  // Detach the validated result from mutable provider-owned response objects.
  return {
    ok: true,
    lesson: copyData(value) as GeneratedLesson,
  };
}
