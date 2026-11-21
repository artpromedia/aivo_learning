/**
 * R11 — the shared runtime marketing-event schema, exercised through the REAL
 * validator (the same function the collector route calls). Proves:
 *   • own-property membership: constructor/toString/__proto__ are unknown;
 *   • every catalogued event validates with its exact fields (incl. the
 *     trust-document event, which the old denylist wrongly rejected);
 *   • missing / extra / too many fields, invalid enums, out-of-range ints;
 *   • small closed integer ranges are literal tuples: the derived client type
 *     is the literal union (compile-time, checked by tsc over this file) and
 *     the runtime check is membership, not only min..max;
 *   • PII-shaped values under otherwise-allowed fields are invalid enums;
 *   • dynamic learner/IEP routes are not marketing routes;
 *   • PII-like field names are sensitive_field, and reasons never echo them;
 *   • attribution is a catalog lookup, not a regex;
 *   • the denylist is unchanged and every declared field except the single
 *     documented carve-out is clean; every route id is a real static page.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import {
  COMMON_OPTIONAL_FIELDS,
  FORM_STEP_MAX,
  FORM_STEP_NUMBERS,
  MARKETING_EVENTS,
  MARKETING_EVENT_NAMES,
  MARKETING_ROUTE_IDS,
  MAX_FIELDS,
  MAX_VALUE_LEN,
  PARTNER_ROUTE_IDS,
  RECOGNIZED_CAMPAIGN_IDS,
  REJECTION_REASONS,
  SENSITIVE_KEY_RE,
  SIGNUP_PLACEMENTS,
  TOUR_STEP_MAX,
  TOUR_STEP_NUMBERS,
  TRUST_DOCUMENTS,
  validateMarketingEvent,
  type FieldSpec,
  type MarketingEvent,
  type MarketingEventName,
} from "../event-schema";

/* ── compile-time contract of the DERIVED client type (tsc --noEmit covers this file) ── */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type FieldOf<N extends MarketingEventName, F extends string> = Extract<MarketingEvent, { name: N }> extends infer E
  ? F extends keyof E
    ? E[F]
    : never
  : never;
const DERIVED_TYPE_CHECKS: [
  Equal<FieldOf<"form_step_completed", "step">, 1 | 2>,
  Equal<FieldOf<"tour_step_viewed", "step">, 1 | 2 | 3 | 4 | 5 | 6 | 7>,
  Equal<FieldOf<"trial_extension_confirmed", "days">, number>,
  Equal<FieldOf<"plan_selected", "plan">, "free" | "pro" | "premium" | "enterprise">,
  Equal<FieldOf<"trust_document_requested", "document">, (typeof TRUST_DOCUMENTS)[number]>,
] = [true, true, true, true, true];
// @ts-expect-error — step 3 is outside the literal range 1 | 2
const FORM_STEP_OUT_OF_RANGE: MarketingEvent = { name: "form_step_completed", step: 3 };
// @ts-expect-error — step 8 is outside the literal range 1..7
const TOUR_STEP_OUT_OF_RANGE: MarketingEvent = { name: "tour_step_viewed", step: 8 };
// @ts-expect-error — a plain number is no longer assignable to a literal-tuple step
const TOUR_STEP_PLAIN_NUMBER: MarketingEvent = { name: "tour_step_viewed", step: 1 as number };
const FORM_STEP_IN_RANGE: MarketingEvent = { name: "form_step_completed", step: 2 };

const CAMPAIGN = RECOGNIZED_CAMPAIGN_IDS[0];
/** Synthetic sentinel strings — if any of these ever appears in a reason, the boundary leaked. */
const PII_VALUE = "SENTINEL_jane.doe@example.com";
const PII_KEY = "SENTINEL_learnerEmail";

function sampleValue(spec: FieldSpec): string | number {
  return spec.kind === "int" ? spec.min : spec.values[0];
}
/** A minimal valid payload for an event: name + every required field. */
function sampleEvent(name: MarketingEventName): Record<string, unknown> {
  const out: Record<string, unknown> = { name };
  for (const [k, spec] of Object.entries(MARKETING_EVENTS[name].required)) out[k] = sampleValue(spec);
  return out;
}
const reasonOf = (r: ReturnType<typeof validateMarketingEvent>) => (r.ok ? "ok" : r.reason);

describe("validateMarketingEvent — event membership is own-property only", () => {
  it.each(["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "__defineGetter__"])(
    "rejects inherited name %s without throwing",
    (name) => {
      expect(() => validateMarketingEvent({ name })).not.toThrow();
      expect(validateMarketingEvent({ name })).toEqual({ ok: false, reason: "unknown_event" });
    },
  );

  it("rejects an unknown, non-string, missing or prototype-injected name", () => {
    expect(reasonOf(validateMarketingEvent({ name: "exfiltrate_everything" }))).toBe("unknown_event");
    expect(reasonOf(validateMarketingEvent({ name: 42 }))).toBe("unknown_event");
    expect(reasonOf(validateMarketingEvent({ route: "/" }))).toBe("unknown_event");
    // JSON.parse turns "__proto__" into an OWN key — it must still be unknown.
    const proto = JSON.parse('{"__proto__":{"name":"plan_selected"},"name":"plan_selected","plan":"free"}');
    expect(reasonOf(validateMarketingEvent(proto))).toBe("unknown_field");
    // An object whose prototype carries the name is not a plain payload.
    const inherited = Object.create({ name: "plan_selected", plan: "free" }) as unknown;
    expect(reasonOf(validateMarketingEvent(inherited))).toBe("not_an_object");
  });

  it("rejects non-objects and arrays as not_an_object", () => {
    for (const input of [null, undefined, "plan_selected", 7, true, [], [{ name: "plan_selected" }]]) {
      expect(validateMarketingEvent(input)).toEqual({ ok: false, reason: "not_an_object" });
    }
  });
});

describe("validateMarketingEvent — every catalogued event validates exactly", () => {
  it.each(MARKETING_EVENT_NAMES)("%s accepts its required fields and returns only declared keys", (name) => {
    const payload = { ...sampleEvent(name), ts: 1_720_000_000_000, campaign: CAMPAIGN };
    const r = validateMarketingEvent(payload);
    expect(r.ok, `${name}: ${reasonOf(r)}`).toBe(true);
    if (!r.ok) return;
    const declared = new Set([
      "name",
      ...Object.keys(MARKETING_EVENTS[name].required),
      ...Object.keys(MARKETING_EVENTS[name].optional),
      ...Object.keys(COMMON_OPTIONAL_FIELDS),
    ]);
    for (const k of Object.keys(r.event)) expect(declared.has(k), `${name} leaked key`).toBe(true);
    expect(r.event.name).toBe(name);
    expect(r.event.campaign).toBe(CAMPAIGN);
  });

  it("accepts the trust-document event for every public trust resource (the old denylist bug)", () => {
    for (const document of TRUST_DOCUMENTS) {
      const r = validateMarketingEvent({ name: "trust_document_requested", document });
      expect(r).toEqual({ ok: true, event: { name: "trust_document_requested", document } });
    }
  });

  it("the trust-document field is a closed enum: a learner document name is rejected", () => {
    expect(reasonOf(validateMarketingEvent({ name: "trust_document_requested", document: "iep-2024-learner-123.pdf" }))).toBe(
      "invalid_enum",
    );
    // …and `document` on ANY OTHER event is still a sensitive field name.
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: "/", document: "dpa" }))).toBe("sensitive_field");
  });

  it("optional fields may be omitted, present, or null", () => {
    expect(validateMarketingEvent({ name: "recovery_page_viewed" })).toEqual({ ok: true, event: { name: "recovery_page_viewed" } });
    expect(validateMarketingEvent({ name: "recovery_page_viewed", cohort: "c" })).toEqual({
      ok: true,
      event: { name: "recovery_page_viewed", cohort: "c" },
    });
    expect(validateMarketingEvent({ name: "recovery_page_viewed", cohort: null })).toEqual({ ok: true, event: { name: "recovery_page_viewed" } });
    expect(reasonOf(validateMarketingEvent({ name: "recovery_page_viewed", cohort: "z" }))).toBe("invalid_enum");
  });
});

describe("validateMarketingEvent — exact field contract", () => {
  it("missing required field", () => {
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected" }))).toBe("missing_field");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: null }))).toBe("missing_field");
    expect(reasonOf(validateMarketingEvent({ name: "app_download_click", store: "apple", surface: "auth" }))).toBe("missing_field");
  });

  it("extra field, even one another event allows", () => {
    expect(reasonOf(validateMarketingEvent({ name: "product_tour_opened", plan: "pro" }))).toBe("unknown_field");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "pro", route: "/" }))).toBe("unknown_field");
  });

  it("too many fields is rejected before any field is inspected", () => {
    const payload: Record<string, unknown> = { name: "plan_selected", plan: "pro" };
    for (let i = 0; i < MAX_FIELDS; i += 1) payload[`k${i}`] = i;
    expect(reasonOf(validateMarketingEvent(payload))).toBe("too_many_fields");
  });

  it("invalid enums", () => {
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "platinum" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "Pro" }))).toBe("invalid_enum"); // exact, no case folding
    expect(reasonOf(validateMarketingEvent({ name: "audience_selected", path: "teacher" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "family_signup_started", from: "anywhere" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "app_download_click", store: "apple", surface: "auth", locale: "xx" }))).toBe(
      "invalid_enum",
    );
    expect(reasonOf(validateMarketingEvent({ name: "referral_shared", channel: "sms" }))).toBe("invalid_enum");
  });

  it("bounded integers: non-integers, out-of-range and non-numbers are rejected", () => {
    expect(validateMarketingEvent({ name: "tour_step_viewed", step: TOUR_STEP_MAX }).ok).toBe(true);
    expect(reasonOf(validateMarketingEvent({ name: "tour_step_viewed", step: 0 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "tour_step_viewed", step: TOUR_STEP_MAX + 1 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "tour_step_viewed", step: 1.5 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "tour_step_viewed", step: Number.NaN }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "tour_step_viewed", step: "2" }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "form_step_completed", step: 3 }))).toBe("invalid_integer");
    expect(validateMarketingEvent(FORM_STEP_IN_RANGE)).toEqual({ ok: true, event: { name: "form_step_completed", step: 2 } });
    // The compile-time rejects above are also runtime rejects (same schema row).
    expect(reasonOf(validateMarketingEvent(FORM_STEP_OUT_OF_RANGE))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent(TOUR_STEP_OUT_OF_RANGE))).toBe("invalid_integer");
    expect(validateMarketingEvent(TOUR_STEP_PLAIN_NUMBER).ok).toBe(true);
    expect(DERIVED_TYPE_CHECKS.every(Boolean)).toBe(true);
    expect(reasonOf(validateMarketingEvent({ name: "trial_extension_confirmed", days: 10_000 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: 1e300 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: -1 }))).toBe("invalid_integer");
  });

  it("invalid types: objects, functions, booleans, symbols where a string/int is expected", () => {
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: { nested: true } }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: ["/"] }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: () => "/" }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: true }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: Symbol("free") }))).toBe("invalid_type");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: 12n }))).toBe("invalid_type");
  });

  it("oversized strings are rejected before comparison", () => {
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: "x".repeat(MAX_VALUE_LEN + 1) }))).toBe("oversized_value");
  });
});

describe("validateMarketingEvent — PII cannot enter under allowed names", () => {
  it("PII-shaped values under otherwise-allowed fields are invalid enums", () => {
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: PII_VALUE }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "family_signup_started", from: "SENTINEL_Jane Doe, 8yo, autism" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "pricing_viewed", surface: "SENTINEL_555-0100" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "audience_selected", path: "SENTINEL_l-123" }))).toBe("invalid_enum");
  });

  it("dynamic learner / parent / IEP URLs are not marketing routes", () => {
    for (const route of [
      "/parent/learners/l-123/iep",
      "/learner/l-123/lesson/abc",
      "/app/families/f-9/children/c-1/profile",
      "/pricing?utm=leak#frag", // the server is exact: no query stripping, the client does that
      "/PRICING",
      "/pricing/",
      "/blog/some-post", // dynamic [slug] pages are not in the catalog
      "/tutors/emma",
      "https://aivo.example/",
    ]) {
      const r = validateMarketingEvent({ name: "landing_page_viewed", route });
      expect(reasonOf(r), route).toBe("invalid_enum");
    }
    expect(validateMarketingEvent({ name: "landing_page_viewed", route: "/pricing" }).ok).toBe(true);
    // partner_page_viewed is narrower still.
    expect(reasonOf(validateMarketingEvent({ name: "partner_page_viewed", route: "/pricing" }))).toBe("invalid_enum");
    expect(validateMarketingEvent({ name: "partner_page_viewed", route: PARTNER_ROUTE_IDS[0] }).ok).toBe(true);
  });

  it("arbitrary PII-like field names are sensitive_field; other unknown names are unknown_field", () => {
    for (const key of ["learnerId", "childName", "answer", "email", "diagnosis", "iepGoal", "studentSsn", "profileId", PII_KEY]) {
      const r = validateMarketingEvent({ name: "landing_page_viewed", route: "/", [key]: "x" });
      expect(reasonOf(r), key).toBe("sensitive_field");
    }
    expect(reasonOf(validateMarketingEvent({ name: "landing_page_viewed", route: "/", colour: "blue" }))).toBe("unknown_field");
  });

  it("no rejection reason ever contains a client-controlled key or value", () => {
    const probes: unknown[] = [
      { name: PII_VALUE },
      { name: "plan_selected", plan: PII_VALUE },
      { name: "plan_selected", plan: "free", [PII_KEY]: PII_VALUE },
      { name: "plan_selected", plan: "free", [PII_VALUE]: 1 },
      { name: "campaign_source", campaign: PII_VALUE },
      { name: "landing_page_viewed", route: PII_VALUE },
    ];
    for (const p of probes) {
      const r = validateMarketingEvent(p);
      expect(r.ok).toBe(false);
      if (r.ok) continue;
      expect(REJECTION_REASONS).toContain(r.reason);
      expect(r.reason).not.toContain("SENTINEL");
      expect(r.reason).not.toContain(":");
    }
  });
});

describe("attribution is a catalog, not a pattern", () => {
  it("accepts only catalogued campaign / partner ids", () => {
    expect(validateMarketingEvent({ name: "campaign_source", campaign: CAMPAIGN }).ok).toBe(true);
    expect(validateMarketingEvent({ name: "partner_referral_source", partner: "foundations" }).ok).toBe(true);
    // Well-formed by the old regex, but not recognised → rejected.
    expect(reasonOf(validateMarketingEvent({ name: "campaign_source", campaign: "spring-2026" }))).toBe("invalid_attribution");
    expect(reasonOf(validateMarketingEvent({ name: "campaign_source", campaign: "jane.doe-1990" }))).toBe("invalid_attribution");
    expect(reasonOf(validateMarketingEvent({ name: "campaign_source", campaign: "drop table users; --" }))).toBe("invalid_attribution");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "free", partner: "acme-school-district" }))).toBe(
      "invalid_attribution",
    );
  });
});

describe("schema self-checks (the catalogs stay closed and honest)", () => {
  it("every declared field name is clean under the unchanged denylist, except the documented trust-document carve-out", () => {
    for (const name of MARKETING_EVENT_NAMES) {
      const spec = MARKETING_EVENTS[name];
      for (const field of [...Object.keys(spec.required), ...Object.keys(spec.optional)]) {
        if (name === "trust_document_requested" && field === "document") continue;
        expect(SENSITIVE_KEY_RE.test(field), `${name}.${field}`).toBe(false);
      }
    }
    for (const field of Object.keys(COMMON_OPTIONAL_FIELDS)) expect(SENSITIVE_KEY_RE.test(field)).toBe(false);
    // The carve-out is an enum of PUBLIC trust resources only.
    const doc = MARKETING_EVENTS.trust_document_requested.required.document;
    expect(doc).toEqual({ kind: "enum", values: ["dpa", "security", "subprocessors", "accessibility"] });
    // The denylist still names `document` (it was NOT opened).
    expect(SENSITIVE_KEY_RE.test("document")).toBe(true);
    expect(SENSITIVE_KEY_RE.test("learnerDocument")).toBe(true);
  });

  it("no field is free text: every spec is an enum, an attribution catalog or a bounded integer", () => {
    for (const name of MARKETING_EVENT_NAMES) {
      const spec = MARKETING_EVENTS[name];
      for (const [field, s] of [...Object.entries(spec.required), ...Object.entries(spec.optional), ...Object.entries(COMMON_OPTIONAL_FIELDS)]) {
        if (s.kind === "int") {
          expect(Number.isFinite(s.min) && Number.isFinite(s.max) && s.min <= s.max, `${name}.${field}`).toBe(true);
          if (s.values) {
            // A literal tuple is exact: contiguous integers whose ends ARE the bounds.
            expect(s.values.length, `${name}.${field}`).toBeGreaterThan(0);
            expect(Math.min(...s.values)).toBe(s.min);
            expect(Math.max(...s.values)).toBe(s.max);
            expect([...s.values]).toEqual(Array.from({ length: s.max - s.min + 1 }, (_, i) => s.min + i));
          }
        } else {
          expect(s.values.length, `${name}.${field}`).toBeGreaterThan(0);
          for (const v of s.values) expect(v.length).toBeLessThanOrEqual(MAX_VALUE_LEN);
        }
      }
      expect(Object.keys(spec.required).length + Object.keys(spec.optional).length + Object.keys(COMMON_OPTIONAL_FIELDS).length + 1).toBeLessThanOrEqual(
        MAX_FIELDS,
      );
    }
  });

  it("every approved route id is a real STATIC marketing page (no dynamic segment), and partner routes are a subset", () => {
    const appDir = path.join(process.cwd(), "src/app");
    const groups = ["(marketing)", "(approved-marketing)", "(campaign)"];
    for (const route of MARKETING_ROUTE_IDS) {
      expect(route, "no dynamic segment").not.toMatch(/\[|\]/);
      // Never an authenticated app-host surface, never a query/fragment, never an id-shaped segment.
      expect(route).not.toMatch(/^\/(parent|learner|learners|app|admin|teacher|therapist|district|api|iep)(\/|$)/i);
      expect(route).not.toMatch(/[?#]|\/[a-z]-[0-9]/i);
      const rel = route === "/" ? "page.tsx" : `${route.slice(1)}/page.tsx`;
      const exists = groups.some((g) => fs.existsSync(path.join(appDir, g, rel)));
      expect(exists, `${route} must be a static marketing page`).toBe(true);
    }
    for (const r of PARTNER_ROUTE_IDS) expect(MARKETING_ROUTE_IDS).toContain(r);
    // And every page-view call site in the app passes a catalogued route.
    const src = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    expect(src("src/app/(approved-marketing)/page.tsx")).toContain('<MarketingPageView route="/" />');
    expect(src("src/app/(marketing)/families/get-started/page.tsx")).toContain('const PATH = "/families/get-started"');
    expect(src("src/app/(campaign)/start/page.tsx")).toContain('const PATH = "/start"');
  });

  it("the tour-step bound matches the rendered tour and every CTA placement in the tree is catalogued", () => {
    const tour = fs.readFileSync(path.join(process.cwd(), "src/components/marketing/tour/ProductTour.tsx"), "utf8");
    const m = tour.match(/export const TOUR_STEPS = \[([^\]]+)\] as const/);
    expect(m).toBeTruthy();
    expect(m![1].split(",").filter((s) => s.trim()).length).toBe(TOUR_STEP_MAX);
    // The literal tuples are exactly 1..MAX, and the schema rows use them (membership check at runtime).
    expect([...TOUR_STEP_NUMBERS]).toEqual(Array.from({ length: TOUR_STEP_MAX }, (_, i) => i + 1));
    expect([...FORM_STEP_NUMBERS]).toEqual(Array.from({ length: FORM_STEP_MAX }, (_, i) => i + 1));
    expect(MARKETING_EVENTS.tour_step_viewed.required.step).toEqual({ kind: "int", min: 1, max: TOUR_STEP_MAX, values: TOUR_STEP_NUMBERS });
    expect(MARKETING_EVENTS.form_step_completed.required.step).toEqual({ kind: "int", min: 1, max: FORM_STEP_MAX, values: FORM_STEP_NUMBERS });
    // ProductTour derives the tracked step from the same tuple, so its call site is typed 1..7.
    expect(tour).toContain("const step = TOUR_STEP_NUMBERS[active];");

    const dir = path.join(process.cwd(), "src/components/marketing");
    const placements = new Set<string>();
    const walk = (d: string) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) {
          for (const hit of fs.readFileSync(p, "utf8").matchAll(/<(?:AssessmentCta|CampaignCta)\b[^>]*\bfrom="([^"]+)"/g)) placements.add(hit[1]);
        }
      }
    };
    walk(dir);
    expect(placements.size).toBeGreaterThan(0);
    for (const p of placements) expect(SIGNUP_PLACEMENTS, p).toContain(p);
  });
});
