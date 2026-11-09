/**
 * CC-09 — binding-invariant parity: the Zod contract and the GENERATED JSON
 * Schema must accept/reject exactly the golden corpus
 * (schemas/golden/binding-invariants.json). The Python twin and PostgreSQL
 * run the same corpus in their own suites:
 *   services/model-serving-svc/tests/test_binding_invariants_parity.py
 *   packages/db/src/__tests__/binding-invariants.db.test.ts
 *
 * The JSON layer is validated here by a deliberately small draft-07
 * validator that REFUSES any keyword it does not implement (fail closed), so
 * a schema that leans on an unimplemented keyword cannot pass by accident.
 * The Python suite validates the same artifact with the independent
 * `jsonschema` library — two implementations, one verdict per case.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AIVO_MODEL_FAMILY,
  DEPLOYMENT_ID_PLACEHOLDER_PATTERN,
  GATEWAY_ROUTE_MAX_LENGTH,
  GATEWAY_ROUTE_PATTERN,
  PLACEHOLDER_ARTIFACT_DIGEST,
  TRAFFIC_STAGES,
} from "./model-plane.js";
import { modelDeploymentBindingSchema } from "./schema.js";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
interface GoldenCase {
  id: string;
  expect: "accept" | "reject";
  layers: string[];
  layerNotes?: Record<string, string>;
  set: Record<string, Json>;
  unset: string[];
  db?: Record<string, Json>;
  dbUnrepresentableColumn?: string;
  violations?: Record<string, string[]>;
}
interface Corpus {
  version: number;
  contractVersion: string;
  layers: string[];
  base: Record<string, Json>;
  dbSeed: { rows: Array<Record<string, Json>> };
  cases: GoldenCase[];
}

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const corpus: Corpus = read("../schemas/golden/binding-invariants.json");
const artifact = read("../schemas/ModelDeploymentBinding.schema.json");

/* ----------------------------- corpus helpers ----------------------------- */

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function setPath(target: Record<string, Json>, dotted: string, value: Json): void {
  const parts = dotted.split(".");
  let cur: Record<string, Json> = target;
  for (const p of parts.slice(0, -1)) {
    if (typeof cur[p] !== "object" || cur[p] === null || Array.isArray(cur[p])) cur[p] = {};
    cur = cur[p] as Record<string, Json>;
  }
  cur[parts[parts.length - 1]] = value;
}
function unsetPath(target: Record<string, Json>, dotted: string): void {
  const parts = dotted.split(".");
  let cur: Record<string, Json> = target;
  for (const p of parts.slice(0, -1)) cur = cur[p] as Record<string, Json>;
  delete cur[parts[parts.length - 1]];
}
export function buildBinding(c: GoldenCase): Record<string, Json> {
  const b = clone(corpus.base);
  for (const [k, v] of Object.entries(c.set)) setPath(b, k, v);
  for (const k of c.unset) unsetPath(b, k);
  return b;
}

/* ---------------------- strict draft-07 subset validator ------------------ */

const SUPPORTED = new Set([
  "$ref", "$id", "$schema", "$comment", "title", "description", "definitions", "default", "examples",
  "contractVersion", // AIVO artifact annotation (scripts/generate-json-schemas.mjs), not a validation keyword
  "type", "enum", "const", "pattern", "minLength", "maxLength", "minimum", "maximum",
  "exclusiveMinimum", "exclusiveMaximum", "minItems", "maxItems", "items", "properties", "required",
  "additionalProperties", "allOf", "anyOf", "oneOf", "not", "if", "then", "else",
]);

function deepEqual(a: Json, b: Json): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
function typeOf(v: Json): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}
function resolveRef(root: Json, ref: string): Json {
  if (!ref.startsWith("#/")) throw new Error(`non-local $ref ${ref}`);
  let cur: Json = root;
  for (const raw of ref.slice(2).split("/")) {
    const p = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (typeof cur !== "object" || cur === null || Array.isArray(cur) || !(p in cur)) throw new Error(`unresolvable $ref ${ref}`);
    cur = (cur as Record<string, Json>)[p];
  }
  return cur;
}

export function validateJsonSchema(root: Json, schema: Json, value: Json): boolean {
  if (schema === true) return true;
  if (schema === false) return false;
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) throw new Error("schema must be an object or boolean");
  const s = schema as Record<string, Json>;
  for (const k of Object.keys(s)) if (!SUPPORTED.has(k)) throw new Error(`unsupported JSON Schema keyword "${k}" — the mini validator fails closed`);
  if (typeof s.$ref === "string") return validateJsonSchema(root, resolveRef(root, s.$ref), value);

  if (s.type !== undefined) {
    const types = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string];
    const t = typeOf(value);
    if (!types.some((x) => x === t || (x === "number" && t === "integer"))) return false;
  }
  if (Array.isArray(s.enum) && !s.enum.some((e) => deepEqual(e, value))) return false;
  if ("const" in s && !deepEqual(s.const, value)) return false;

  if (typeof value === "string") {
    if (typeof s.pattern === "string" && !new RegExp(s.pattern, "u").test(value)) return false;
    const len = [...value].length;
    if (typeof s.minLength === "number" && len < s.minLength) return false;
    if (typeof s.maxLength === "number" && len > s.maxLength) return false;
  }
  if (typeof value === "number") {
    if (typeof s.minimum === "number" && value < s.minimum) return false;
    if (typeof s.maximum === "number" && value > s.maximum) return false;
    if (typeof s.exclusiveMinimum === "number" && value <= s.exclusiveMinimum) return false;
    if (typeof s.exclusiveMaximum === "number" && value >= s.exclusiveMaximum) return false;
  }
  if (Array.isArray(value)) {
    if (typeof s.minItems === "number" && value.length < s.minItems) return false;
    if (typeof s.maxItems === "number" && value.length > s.maxItems) return false;
    if (s.items !== undefined) {
      if (Array.isArray(s.items)) throw new Error("tuple items are not supported");
      for (const item of value) if (!validateJsonSchema(root, s.items, item)) return false;
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, Json>;
    const props = (s.properties ?? {}) as Record<string, Json>;
    for (const [k, sub] of Object.entries(props)) {
      if (k in obj && !validateJsonSchema(root, sub, obj[k])) return false;
    }
    if (Array.isArray(s.required)) for (const r of s.required as string[]) if (!(r in obj)) return false;
    if (s.additionalProperties !== undefined) {
      for (const k of Object.keys(obj)) {
        if (k in props) continue;
        if (s.additionalProperties === false) return false;
        if (s.additionalProperties !== true && !validateJsonSchema(root, s.additionalProperties, obj[k])) return false;
      }
    }
  }
  if (Array.isArray(s.allOf)) for (const sub of s.allOf) if (!validateJsonSchema(root, sub, value)) return false;
  if (Array.isArray(s.anyOf) && !s.anyOf.some((sub) => validateJsonSchema(root, sub, value))) return false;
  if (Array.isArray(s.oneOf) && s.oneOf.filter((sub) => validateJsonSchema(root, sub, value)).length !== 1) return false;
  if (s.not !== undefined && validateJsonSchema(root, s.not, value)) return false;
  if (s.if !== undefined) {
    const branch = validateJsonSchema(root, s.if, value) ? s.then : s.else;
    if (branch !== undefined && !validateJsonSchema(root, branch, value)) return false;
  }
  return true;
}

const jsonAccepts = (schema: Json, binding: Json) => validateJsonSchema(schema, schema, binding);

/* --------------------------------- tests --------------------------------- */

describe("golden corpus is well-formed and every layer exclusion is explicit", () => {
  it("has unique ids, valid expectations and explicit per-layer coverage", () => {
    const ids = corpus.cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(corpus.layers).toEqual(["ts", "json", "python", "db"]);
    for (const c of corpus.cases) {
      expect(["accept", "reject"]).toContain(c.expect);
      expect(c.layers.length).toBeGreaterThan(0);
      for (const layer of corpus.layers) {
        const covered = c.layers.includes(layer);
        const noted = typeof c.layerNotes?.[layer] === "string" && c.layerNotes[layer].length > 10;
        expect(covered || noted, `${c.id}: layer ${layer} must be covered or explicitly noted`).toBe(true);
        expect(covered && noted, `${c.id}: layer ${layer} cannot be both covered and excluded`).toBe(false);
      }
    }
    // Every wire-shape invariant class has at least one reject case on ALL four layers.
    const fullReject = corpus.cases.filter((c) => c.expect === "reject" && c.layers.length === 4).map((c) => c.id);
    for (const needle of ["synthetic", "no-rollback", "unknown-stage", "unknown-model", "gateway-route", "artifact-digest", "data-origin"]) {
      expect(fullReject.some((id) => id.includes(needle)), `reject class ${needle} on all layers`).toBe(true);
    }
    expect(corpus.cases.filter((c) => c.expect === "accept").length).toBeGreaterThanOrEqual(5);
    expect(corpus.cases.filter((c) => c.expect === "reject").length).toBeGreaterThanOrEqual(25);
  });

  it("the base binding and every DB seed row are valid bindings on the Zod layer", () => {
    expect(modelDeploymentBindingSchema.safeParse(corpus.base).success).toBe(true);
    for (const row of corpus.dbSeed.rows) {
      const { db: _db, ...wire } = row;
      expect(modelDeploymentBindingSchema.safeParse(wire).success, row.deploymentId as string).toBe(true);
    }
  });
});

describe("Zod layer accepts/rejects the golden corpus", () => {
  for (const c of corpus.cases.filter((c) => c.layers.includes("ts"))) {
    it(`${c.id} → ${c.expect}`, () => {
      const res = modelDeploymentBindingSchema.safeParse(buildBinding(c));
      expect(res.success).toBe(c.expect === "accept");
    });
  }
});

describe("generated JSON Schema (allOf/if-then) accepts/rejects the golden corpus", () => {
  it("encodes the traffic-stage and scorecard-model constraints and the gateway-route pattern", () => {
    const def = artifact.definitions.ModelDeploymentBinding;
    expect(def.properties.gatewayRoute.pattern).toBe(GATEWAY_ROUTE_PATTERN);
    expect(def.properties.gatewayRoute.maxLength).toBe(GATEWAY_ROUTE_MAX_LENGTH);
    expect(Array.isArray(def.allOf)).toBe(true);
    expect(def.allOf[0].if.properties.stage.enum).toEqual([...TRAFFIC_STAGES]);
    expect(def.allOf[0].then.required).toEqual(["rollbackDeploymentId"]);
    expect(def.allOf[0].then.properties.scorecard.properties.dataOrigin.const).toBe("real");
    // 1 traffic block + one per family id + the two F02 placeholder blocks.
    expect(def.allOf.length).toBe(1 + AIVO_MODEL_FAMILY.length + 2);
    for (const [i, modelId] of AIVO_MODEL_FAMILY.entries()) {
      expect(def.allOf[i + 1].if.properties.modelId.const).toBe(modelId);
      expect(def.allOf[i + 1].then.properties.scorecard.properties.modelId.const).toBe(modelId);
    }
    const placeholderBlocks = def.allOf.slice(1 + AIVO_MODEL_FAMILY.length);
    expect(placeholderBlocks[0].properties.artifactDigest.not.const).toBe(
      PLACEHOLDER_ARTIFACT_DIGEST,
    );
    expect(placeholderBlocks[1].properties.deploymentId.not.pattern).toBe(
      DEPLOYMENT_ID_PLACEHOLDER_PATTERN,
    );
    expect(artifact.contractVersion).toBe(corpus.contractVersion);
  });

  for (const c of corpus.cases.filter((c) => c.layers.includes("json"))) {
    it(`${c.id} → ${c.expect}`, () => {
      expect(jsonAccepts(artifact, buildBinding(c))).toBe(c.expect === "accept");
    });
  }

  it("planted defect: without the allOf block the JSON layer would accept a synthetic production binding", () => {
    const stripped = clone(artifact);
    delete stripped.definitions.ModelDeploymentBinding.allOf;
    const synthetic = buildBinding(corpus.cases.find((c) => c.id === "reject-production-synthetic-scorecard")!);
    expect(jsonAccepts(stripped, synthetic)).toBe(true); // the refinement is load-bearing
    expect(jsonAccepts(artifact, synthetic)).toBe(false);
    const noRollback = buildBinding(corpus.cases.find((c) => c.id === "reject-production-no-rollback-target")!);
    expect(jsonAccepts(stripped, noRollback)).toBe(true);
    expect(jsonAccepts(artifact, noRollback)).toBe(false);
  });

  it("the mini validator fails closed on keywords it does not implement", () => {
    expect(() => validateJsonSchema({ patternProperties: {} }, { patternProperties: {} }, {})).toThrow(/unsupported/);
    expect(() => validateJsonSchema({ format: "uri" }, { format: "uri" }, "x")).toThrow(/unsupported/);
  });
});

describe("gateway route shape (P2-GATEWAYROUTE-WEAK)", () => {
  const re = new RegExp(GATEWAY_ROUTE_PATTERN);
  it.each([
    "model-serving-svc:/v1/aivo-educore/invoke",
    "model-serving-svc:/v1/kt/estimate",
    "model-serving-svc:/v1/aivo-tts/synthesize/stream",
  ])("accepts %s", (route) => {
    expect(re.test(route)).toBe(true);
  });
  it.each([
    "http://10.0.0.5:8000",
    "https://api.openai.com/v1/chat/completions",
    "vllm-educore.aivo.svc.cluster.local:8000",
    "brain-svc:/v1/aivo-educore/invoke",
    "model-serving-svc:/v2/aivo-educore/invoke",
    "model-serving-svc:/v1/../internal/deployments",
    "model-serving-svc:/v1/",
    "model-serving-svc:/v1/aivo-educore/invoke?x=1",
    "model-serving-svc:/v1/Aivo-Educore/invoke",
    "",
  ])("rejects %s", (route) => {
    expect(re.test(route)).toBe(false);
  });
});
