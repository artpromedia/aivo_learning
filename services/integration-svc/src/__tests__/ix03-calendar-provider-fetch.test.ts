/**
 * IX03 item 2 — what each LMS really exposes about a course's calendar, and
 * what the adapters read (contract §A.1/§A.2). No database, no network: every
 * provider body below is a recorded fixture shaped after the provider's own
 * REST reference example (Canvas GradingPeriod / Course+term / CalendarEvent;
 * Schoology section / gradingperiod / event), trimmed to the fields the
 * adapters may read plus a few they must ignore.
 *
 *   Canvas      terms: grading periods, else the enrollment term (both dates
 *               set); breaks: all-day, non-deleted course calendar events,
 *               consecutive same-title days merged (never across a gap).
 *   Schoology   terms: the section's grading periods; breaks: all-day
 *               section events (has_end spans).
 *   Google      no calendar method at all → CALENDAR_READ NOT_SUPPORTED.
 *
 * Plus the capability catalog (10 entries), the per-tenant calendar flag in
 * the resolver, the brain body allowlist, and fingerprint stability.
 */
import { describe, expect, it } from "vitest";
import { canvasInstructional } from "../instructional/canvas.js";
import { schoologyInstructional } from "../instructional/schoology.js";
import { googleClassroomInstructional } from "../instructional/google-classroom.js";
import { catalogCapabilities, resolveCapabilities } from "../instructional/capabilities.js";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  INSTRUCTIONAL_CAPABILITIES,
  InstructionalError,
  MAX_CALENDAR_EVENTS,
  MAX_CALENDAR_TERMS,
  finalizeCalendar,
  type ConnectorContext,
  type InstructionalCalendar,
  type InstructionalCalendarEvent,
  type InstructionalCalendarTerm,
} from "../instructional/contract.js";
import { buildBrainLmsImportBody, calendarFingerprint } from "../instructional/calendar-sync.js";

const CANVAS = "https://district.instructure.com";
const SGY = "https://api.schoology.com/v1";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

type Handler = (url: URL) => Response | undefined;

function ctxFor(base: Record<string, unknown>, handler: Handler): ConnectorContext & { calls: string[] } {
  const calls: string[] = [];
  return {
    tenantId: "t1",
    connectionId: "c1",
    credentials: { accessToken: "secret-token" },
    config: base,
    calls,
    fetchImpl: (async (input: string) => {
      calls.push(String(input));
      const url = new URL(String(input));
      return handler(url) ?? jsonResponse(404, { errors: [{ message: "not found" }] });
    }) as unknown as typeof fetch,
  } as any;
}

// ── Recorded Canvas fixtures ────────────────────────────────────────────────

/** GET /api/v1/courses/:id?include[]=term (Course object + its EnrollmentTerm). */
const CANVAS_COURSE = {
  id: 4401,
  name: "Grade 5 Math",
  course_code: "MATH5",
  workflow_state: "available",
  time_zone: "America/Chicago",
  enrollment_term_id: 77,
  term: { id: 77, name: "2026–27 School Year", start_at: "2026-08-17T05:00:00Z", end_at: "2027-05-29T04:59:59Z" },
  syllabus_body: "<p>ignored here</p>",
};

/** GET /api/v1/courses/:id/grading_periods (GradingPeriod objects; Canvas stores bounds as instants). */
const CANVAS_GRADING_PERIODS = {
  grading_periods: [
    // Deliberately out of order: the adapter sorts by start.
    { id: 902, title: "Semester 2", start_date: "2027-01-04T06:00:00Z", end_date: "2027-05-29T04:59:59Z", close_date: "2027-06-04T04:59:59Z", weight: 50, is_closed: false },
    // 23:59:59 on Dec 18 in Chicago is 05:59:59Z on Dec 19 — the term must end on the 18th.
    { id: 901, title: "Semester 1", start_date: "2026-08-17T05:00:00Z", end_date: "2026-12-19T05:59:59Z", close_date: "2026-12-23T05:59:59Z", weight: 50, is_closed: false },
  ],
  meta: { primaryCollection: "grading_periods" },
};

/** GET /api/v1/calendar_events?context_codes[]=course_:id&type=event&all_events=1 (CalendarEvent objects). */
const CANVAS_EVENTS_PAGE_1 = [
  // Winter Break as single-day all-day rows, Mon–Fri, then the next Mon–Fri:
  // the weekend between is a gap and must NOT be bridged.
  ...["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"].map((d, i) => ({
    id: 5000 + i,
    title: "Winter Break",
    all_day: true,
    all_day_date: d,
    start_at: `${d}T06:00:00Z`,
    end_at: `${d}T06:00:00Z`,
    workflow_state: "active",
    context_code: "course_4401",
    description: "<p>No school</p>",
  })),
];
const CANVAS_EVENTS_PAGE_2 = [
  ...["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"].map((d, i) => ({
    id: 5100 + i,
    // Same title, different case/spacing — still the same closure name.
    title: "winter   BREAK",
    all_day: true,
    all_day_date: d,
    workflow_state: "active",
  })),
  // A timed class session — not a closure, dropped without inventory.
  { id: 5200, title: "Review session", all_day: false, all_day_date: null, start_at: "2026-11-10T15:00:00Z", end_at: "2026-11-10T16:00:00Z", workflow_state: "active" },
  // A deleted all-day event — dropped.
  { id: 5201, title: "Snow Day", all_day: true, all_day_date: "2026-11-12", workflow_state: "deleted" },
  // An untitled all-day row — dropped.
  { id: 5202, title: "", all_day: true, all_day_date: "2026-11-13", workflow_state: "active" },
  // A one-day holiday (classification is brain-svc's job, not the adapter's).
  { id: 5203, title: "Thanksgiving Day", all_day: true, all_day_date: "2026-11-26", workflow_state: "active" },
];

function canvasHandler(
  opts: { periods?: unknown; periodsStatus?: number; course?: unknown; eventsStatus?: number; offOriginLink?: boolean } = {},
): Handler {
  return (url) => {
    const path = url.pathname;
    if (path === "/api/v1/courses/4401" && url.searchParams.get("include[]") === "term") {
      return jsonResponse(200, opts.course ?? CANVAS_COURSE);
    }
    if (path === "/api/v1/courses/4401/grading_periods") {
      return opts.periodsStatus ? jsonResponse(opts.periodsStatus, {}) : jsonResponse(200, opts.periods ?? CANVAS_GRADING_PERIODS);
    }
    if (path === "/api/v1/calendar_events") {
      if (opts.eventsStatus) return jsonResponse(opts.eventsStatus, {});
      expect(url.searchParams.get("context_codes[]")).toBe("course_4401");
      expect(url.searchParams.get("type")).toBe("event");
      if (url.searchParams.get("page") === "2") return jsonResponse(200, CANVAS_EVENTS_PAGE_2);
      const next = opts.offOriginLink
        ? "https://evil.example.com/api/v1/calendar_events?page=2"
        : `${CANVAS}/api/v1/calendar_events?context_codes[]=course_4401&type=event&all_events=1&per_page=100&page=2`;
      return jsonResponse(200, CANVAS_EVENTS_PAGE_1, { link: `<${next}>; rel="next"` });
    }
    return undefined;
  };
}

describe("Canvas — course calendar (grading periods / enrollment term / all-day events)", () => {
  it("grading periods → terms in the course's zone, sorted, with provider refs", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(ctxFor({ canvasUrl: CANVAS }, canvasHandler()), "4401");
    expect(cal.externalCourseId).toBe("4401");
    expect(cal.timezone).toBe("America/Chicago");
    expect(cal.termsFrom).toBe("grading_periods");
    expect(cal.terms).toEqual([
      { title: "Semester 1", startDate: "2026-08-17", endDate: "2026-12-18", externalRef: "901" },
      { title: "Semester 2", startDate: "2027-01-04", endDate: "2027-05-28", externalRef: "902" },
    ]);
    expect(cal.warnings).toEqual([]);
  });

  it("a course without a valid IANA time_zone reads instants in brain-svc's default zone (never UTC) and states no zone", async () => {
    expect(DEFAULT_CALENDAR_TIMEZONE).toBe("America/Chicago"); // brain-svc DEFAULT_CALENDAR_TZ
    for (const time_zone of [undefined, "Central Time (US & Canada)"]) {
      const cal = await canvasInstructional.fetchCourseCalendar!(
        ctxFor({ canvasUrl: CANVAS }, canvasHandler({ course: { ...CANVAS_COURSE, time_zone } })),
        "4401",
      );
      // brain-svc stores the calendar in its default zone (timezoneSource "default").
      expect(cal.timezone).toBeNull();
      // 2026-12-19T05:59:59Z is 23:59:59 on Dec 18 there; UTC would end the term on the 19th.
      expect(cal.terms).toEqual([
        { title: "Semester 1", startDate: "2026-08-17", endDate: "2026-12-18", externalRef: "901" },
        { title: "Semester 2", startDate: "2027-01-04", endDate: "2027-05-28", externalRef: "902" },
      ]);
    }
  });

  it("all-day events are kept and consecutive same-title days merge — a weekend gap is never bridged", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(ctxFor({ canvasUrl: CANVAS }, canvasHandler()), "4401");
    expect(cal.events).toEqual([
      { title: "Thanksgiving Day", startDate: "2026-11-26", endDate: "2026-11-26", externalRef: "5203" },
      { title: "Winter Break", startDate: "2026-12-21", endDate: "2026-12-25", externalRef: "5000,5001,5002,5003,5004" },
      { title: "winter BREAK", startDate: "2026-12-28", endDate: "2027-01-01", externalRef: "5100,5101,5102,5103,5104" },
    ]);
    // Timed, deleted and untitled rows left no trace.
    const refs = cal.events.map((e) => e.externalRef).join(",");
    expect(refs).not.toMatch(/520[012]/);
  });

  it("no grading periods → the enrollment term (both dates set) is the one term", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(
      ctxFor({ canvasUrl: CANVAS }, canvasHandler({ periods: { grading_periods: [] } })),
      "4401",
    );
    expect(cal.termsFrom).toBe("enrollment_term");
    expect(cal.terms).toEqual([
      { title: "2026–27 School Year", startDate: "2026-08-17", endDate: "2027-05-28", externalRef: "77" },
    ]);
  });

  it("Canvas's null-dated 'Default Term' is not a term: no terms at all (the no_term_dates path)", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(
      ctxFor(
        { canvasUrl: CANVAS },
        canvasHandler({
          periods: { grading_periods: [] },
          course: { ...CANVAS_COURSE, term: { id: 1, name: "Default Term", start_at: null, end_at: null } },
        }),
      ),
      "4401",
    );
    expect(cal.termsFrom).toBe("none");
    expect(cal.terms).toEqual([]);
    // Events are still reported; brain-svc is never asked without terms.
    expect(cal.events.length).toBeGreaterThan(0);
  });

  it("a 403 on grading periods falls through to the enrollment term", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(
      ctxFor({ canvasUrl: CANVAS }, canvasHandler({ periodsStatus: 403 })),
      "4401",
    );
    expect(cal.termsFrom).toBe("enrollment_term");
    expect(cal.terms).toHaveLength(1);
    expect(cal.warnings).toContain("grading_periods_forbidden");
  });

  it("a 403 on calendar events keeps the terms and says so (events [] + calendar_events_forbidden)", async () => {
    const cal = await canvasInstructional.fetchCourseCalendar!(
      ctxFor({ canvasUrl: CANVAS }, canvasHandler({ eventsStatus: 403 })),
      "4401",
    );
    expect(cal.terms).toHaveLength(2);
    expect(cal.events).toEqual([]);
    expect(cal.warnings).toEqual(["calendar_events_forbidden"]);
  });

  it("an off-origin Link on the events listing is refused before the bearer travels (R05 guard unchanged)", async () => {
    const ctx = ctxFor({ canvasUrl: CANVAS }, canvasHandler({ offOriginLink: true }));
    const err = await canvasInstructional.fetchCourseCalendar!(ctx, "4401").catch((e) => e);
    expect(err).toBeInstanceOf(InstructionalError);
    expect((err as InstructionalError).code).toBe("PROVIDER_UNAVAILABLE");
    expect(String(err.message)).toMatch(/off-origin/);
    expect(ctx.calls.some((c) => c.startsWith("https://evil.example.com"))).toBe(false);
  });

  it("a 401 on the course read is REAUTH_REQUIRED (never a silent empty calendar)", async () => {
    const ctx = ctxFor({ canvasUrl: CANVAS }, () => jsonResponse(401, {}));
    await expect(canvasInstructional.fetchCourseCalendar!(ctx, "4401")).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  });
});

// ── Recorded Schoology fixtures ─────────────────────────────────────────────

/** GET /v1/sections/{id} (section object; grading_periods lists ids). */
const SGY_SECTION = {
  id: "3301",
  course_title: "Grade 5 Math",
  section_title: "Period 2",
  course_id: "1201",
  grading_periods: [8802, 8801],
  active: 1,
};
/** GET /v1/gradingperiods/{id} */
const SGY_PERIODS: Record<string, unknown> = {
  "8801": { id: 8801, title: "Fall Semester", start: "2026-08-17", end: "2026-12-18", weight: 0, parent_id: 0 },
  "8802": { id: 8802, title: "Spring Semester", start: "2027-01-04", end: "2027-05-28", weight: 0, parent_id: 0 },
};
/** GET /v1/sections/{id}/events (event objects; string flags). */
const SGY_EVENTS = {
  event: [
    { id: 7001, title: "Winter Break", description: "", start: "2026-12-21 00:00:00", has_end: "1", end: "2027-01-01 00:00:00", all_day: "1", type: "event", realm: "section", section_id: "3301" },
    { id: 7002, title: "Unit 4 Test", start: "2026-11-05 09:30:00", has_end: "0", end: "", all_day: "0", type: "event" },
    { id: 7003, title: "Teacher Workday", start: "2026-10-09 00:00:00", has_end: "0", end: "", all_day: "1", type: "event" },
  ],
  total: "3",
};

function schoologyHandler(opts: { eventsStatus?: number; periodStatus?: Record<string, number> } = {}): Handler {
  return (url) => {
    const path = url.pathname.replace(/^\/v1/, "");
    if (path === "/sections/3301") return jsonResponse(200, SGY_SECTION);
    const period = /^\/gradingperiods\/(\d+)$/.exec(path);
    if (period) {
      const status = opts.periodStatus?.[period[1]];
      if (status) return jsonResponse(status, {});
      return SGY_PERIODS[period[1]] ? jsonResponse(200, SGY_PERIODS[period[1]]) : undefined;
    }
    if (path === "/sections/3301/events") {
      if (opts.eventsStatus) return jsonResponse(opts.eventsStatus, {});
      expect(url.searchParams.get("limit")).toBe("200");
      return jsonResponse(200, SGY_EVENTS);
    }
    return undefined;
  };
}

describe("Schoology — section calendar (grading periods / all-day section events)", () => {
  it("grading periods → terms (plain days, sorted); all-day events → spans; timed events dropped; no zone", async () => {
    const cal = await schoologyInstructional.fetchCourseCalendar!(
      ctxFor({ schoologyApiBase: SGY }, schoologyHandler()),
      "3301",
    );
    expect(cal.timezone).toBeNull();
    expect(cal.termsFrom).toBe("grading_periods");
    expect(cal.terms).toEqual([
      { title: "Fall Semester", startDate: "2026-08-17", endDate: "2026-12-18", externalRef: "8801" },
      { title: "Spring Semester", startDate: "2027-01-04", endDate: "2027-05-28", externalRef: "8802" },
    ]);
    expect(cal.events).toEqual([
      { title: "Teacher Workday", startDate: "2026-10-09", endDate: "2026-10-09", externalRef: "7003" },
      { title: "Winter Break", startDate: "2026-12-21", endDate: "2027-01-01", externalRef: "7001" },
    ]);
    expect(cal.warnings).toEqual([]);
  });

  it("a 403 on section events keeps the terms (events [] + calendar_events_forbidden)", async () => {
    const cal = await schoologyInstructional.fetchCourseCalendar!(
      ctxFor({ schoologyApiBase: SGY }, schoologyHandler({ eventsStatus: 403 })),
      "3301",
    );
    expect(cal.terms).toHaveLength(2);
    expect(cal.events).toEqual([]);
    expect(cal.warnings).toEqual(["calendar_events_forbidden"]);
  });

  it("an unreadable grading period is skipped and warned; none readable → no terms", async () => {
    const one = await schoologyInstructional.fetchCourseCalendar!(
      ctxFor({ schoologyApiBase: SGY }, schoologyHandler({ periodStatus: { "8802": 403 } })),
      "3301",
    );
    expect(one.terms.map((t) => t.externalRef)).toEqual(["8801"]);
    expect(one.warnings).toContain("grading_period_unreadable");

    const none = await schoologyInstructional.fetchCourseCalendar!(
      ctxFor({ schoologyApiBase: SGY }, schoologyHandler({ periodStatus: { "8801": 404, "8802": 403 } })),
      "3301",
    );
    expect(none.termsFrom).toBe("none");
    expect(none.terms).toEqual([]);
  });
});

// ── Google Classroom + capability truth ────────────────────────────────────

const RESOLVE_BASE = {
  ctx: {
    tenantId: "t1",
    connectionId: "c1",
    credentials: { apiToken: "x" },
    config: { syncMode: "classwork", canvasUrl: CANVAS },
  } as ConnectorContext,
  connectionStatus: "active",
  probe: null,
};

describe("capability truth for CALENDAR_READ", () => {
  it("Google Classroom has no calendar method and CALENDAR_READ resolves NOT_SUPPORTED even with every flag on", () => {
    expect(googleClassroomInstructional.fetchCourseCalendar).toBeUndefined();
    expect(googleClassroomInstructional.implementedCapabilities()).not.toContain("CALENDAR_READ");
    const states = resolveCapabilities({
      ...RESOLVE_BASE,
      connector: googleClassroomInstructional,
      flags: { classroomSync: true, classroomSyncSubmissions: true, classroomSyncCalendars: true },
    });
    expect(states.find((s) => s.capability === "CALENDAR_READ")).toEqual({ capability: "CALENDAR_READ", status: "NOT_SUPPORTED" });
  });

  it("the catalog lists 10 capabilities; Canvas and Schoology advertise CALENDAR_READ, Google does not", () => {
    expect(INSTRUCTIONAL_CAPABILITIES).toHaveLength(10);
    expect(INSTRUCTIONAL_CAPABILITIES[9]).toBe("CALENDAR_READ");
    for (const connector of [canvasInstructional, schoologyInstructional]) {
      const catalog = catalogCapabilities(connector);
      expect(catalog).toHaveLength(10);
      expect(catalog.find((c) => c.capability === "CALENDAR_READ")?.status).toBe("NOT_GRANTED");
    }
    expect(catalogCapabilities(googleClassroomInstructional).find((c) => c.capability === "CALENDAR_READ")?.status).toBe(
      "NOT_SUPPORTED",
    );
  });

  it("tenant flags drive the resolver: calendars off → DISABLED_BY_POLICY calendar_import_flag_off; on → ACTIVE; roster mode never", () => {
    const off = resolveCapabilities({
      ...RESOLVE_BASE,
      connector: canvasInstructional,
      flags: { classroomSync: true, classroomSyncSubmissions: false, classroomSyncCalendars: false },
    });
    expect(off.find((s) => s.capability === "CALENDAR_READ")).toEqual({
      capability: "CALENDAR_READ",
      status: "DISABLED_BY_POLICY",
      reason: "calendar_import_flag_off",
    });
    // The rest of the classwork tier is unaffected by the calendar flag.
    expect(off.find((s) => s.capability === "CLASSWORK_READ")?.status).toBe("ACTIVE");

    const on = resolveCapabilities({
      ...RESOLVE_BASE,
      connector: canvasInstructional,
      flags: { classroomSync: true, classroomSyncSubmissions: false, classroomSyncCalendars: true },
    });
    expect(on.find((s) => s.capability === "CALENDAR_READ")?.status).toBe("ACTIVE");

    const roster = resolveCapabilities({
      ...RESOLVE_BASE,
      ctx: { ...RESOLVE_BASE.ctx, config: { syncMode: "roster" } },
      connector: schoologyInstructional,
      flags: { classroomSync: true, classroomSyncSubmissions: true, classroomSyncCalendars: true },
    });
    expect(roster.find((s) => s.capability === "CALENDAR_READ")).toMatchObject({ status: "DISABLED_BY_POLICY", reason: "mode_roster" });
  });

  it("without tenant flags the resolver still reads the env (absent flags = the pre-IX03 behaviour)", () => {
    const saved = { ...process.env };
    try {
      process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
      delete process.env.AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS;
      const states = resolveCapabilities({ ...RESOLVE_BASE, connector: canvasInstructional });
      expect(states.find((s) => s.capability === "CALENDAR_READ")?.reason).toBe("calendar_import_flag_off");
      process.env.AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS = "true";
      expect(
        resolveCapabilities({ ...RESOLVE_BASE, connector: canvasInstructional }).find((s) => s.capability === "CALENDAR_READ")
          ?.status,
      ).toBe("ACTIVE");
    } finally {
      process.env = saved;
    }
  });
});

// ── Fingerprint + brain body ───────────────────────────────────────────────

const SAMPLE: InstructionalCalendar = {
  externalCourseId: "4401",
  timezone: "America/Chicago",
  termsFrom: "grading_periods",
  terms: [
    { title: "Semester 1", startDate: "2026-08-17", endDate: "2026-12-18", externalRef: "901" },
    { title: "Semester 2", startDate: "2027-01-04", endDate: "2027-05-28", externalRef: "902" },
  ],
  events: [
    { title: "Thanksgiving Day", startDate: "2026-11-26", endDate: "2026-11-26", externalRef: "5203" },
    { title: "Winter Break", startDate: "2026-12-21", endDate: "2026-12-25", externalRef: "5000" },
  ],
  warnings: [],
};

describe("finalizeCalendar caps keep the window nearest today, never the oldest history", () => {
  const TODAY = "2026-10-26";
  const plusDays = (date: string, n: number) => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  };
  const term = (startDate: string, endDate: string): InstructionalCalendarTerm => ({
    title: `T ${startDate}`,
    startDate,
    endDate,
    externalRef: startDate,
  });
  /** Distinct titles, so consecutive days never merge. */
  const daily = (from: string, count: number, prefix: string): InstructionalCalendarEvent[] =>
    Array.from({ length: count }, (_, i) => {
      const day = plusDays(from, i);
      return { title: `${prefix} ${day}`, startDate: day, endDate: day, externalRef: `${prefix}${i}` };
    });
  const finalize = (terms: InstructionalCalendarTerm[], events: InstructionalCalendarEvent[]) =>
    finalizeCalendar({ externalCourseId: "4401", timezone: null, termsFrom: "grading_periods", terms, events, warnings: [], today: TODAY });

  it("more than 12 terms → 12 consecutive terms from the current one, slid back when fewer remain", () => {
    const terms: InstructionalCalendarTerm[] = [];
    for (let y = 2020; y <= 2026; y += 1) {
      terms.push(term(`${y}-08-17`, `${y}-12-18`), term(`${y + 1}-01-04`, `${y + 1}-05-28`));
    }
    terms.push(term("2027-08-16", "2027-12-17")); // 15 terms, the current one (2026-08-17) is 13th
    const cal = finalize([...terms].reverse(), []);
    expect(cal.terms).toHaveLength(MAX_CALENDAR_TERMS);
    expect(cal.warnings).toContain("terms_truncated");
    expect(cal.terms.map((t) => t.startDate)).toContain("2026-08-17");
    expect(cal.terms[0].startDate).toBe("2022-01-04");
    expect(cal.terms.at(-1)?.startDate).toBe("2027-08-16");
  });

  it("more than 500 events → history outside the kept terms' span is dropped first, so this year's closures survive", () => {
    const history = daily("2019-01-01", 600, "Old event"); // all before the terms
    const closures: InstructionalCalendarEvent[] = [
      { title: "Labor Day", startDate: "2026-09-07", endDate: "2026-09-07", externalRef: "ld" },
      { title: "Winter Break", startDate: "2026-12-21", endDate: "2026-12-23", externalRef: "wb" },
    ];
    const cal = finalize([term("2026-08-17", "2026-12-18"), term("2027-01-04", "2027-05-28")], [...history, ...closures]);
    expect(cal.warnings).toContain("events_truncated");
    expect(cal.events).toEqual(closures);
  });

  it("still more than 500 inside the span → the window starts at the current term's start (its earlier closures stay)", () => {
    const terms = [term("2025-08-18", "2026-05-29"), term("2026-08-17", "2027-05-28")];
    const cal = finalize(terms, daily("2025-08-18", 700, "Event"));
    expect(cal.events).toHaveLength(MAX_CALENDAR_EVENTS);
    expect(cal.events.map((e) => e.startDate)).toContain("2026-08-17"); // the current term's first day
    expect(cal.events.at(-1)?.startDate).toBe("2027-05-28"); // nothing past the kept span
    expect(cal.events[0].startDate > "2025-08-18").toBe(true); // the oldest history went first
  });

  it("under the caps nothing is dropped — even events outside every term", () => {
    const outside: InstructionalCalendarEvent = { title: "Summer Break", startDate: "2027-06-01", endDate: "2027-08-13", externalRef: "sb" };
    const cal = finalize([term("2026-08-17", "2027-05-28")], [outside]);
    expect(cal.events).toEqual([outside]);
    expect(cal.warnings).toEqual([]);
  });
});

describe("calendarFingerprint + buildBrainLmsImportBody", () => {
  it("the fingerprint is order-independent and ignores provider ids, but moves with any date, title or zone", () => {
    const fp = calendarFingerprint(SAMPLE);
    expect(fp).toMatch(/^[0-9a-f]{64}$/);
    const shuffled = { ...SAMPLE, terms: [...SAMPLE.terms].reverse(), events: [...SAMPLE.events].reverse() };
    expect(calendarFingerprint(shuffled)).toBe(fp);
    const reIded = { ...SAMPLE, events: SAMPLE.events.map((e) => ({ ...e, externalRef: `x${e.externalRef}` })), warnings: ["w"] };
    expect(calendarFingerprint(reIded)).toBe(fp);
    expect(calendarFingerprint({ ...SAMPLE, timezone: "America/Denver" })).not.toBe(fp);
    expect(
      calendarFingerprint({ ...SAMPLE, events: [{ ...SAMPLE.events[0], endDate: "2026-11-27" }, SAMPLE.events[1]] }),
    ).not.toBe(fp);
    expect(calendarFingerprint({ ...SAMPLE, terms: [{ ...SAMPLE.terms[0], title: "Fall" }, SAMPLE.terms[1]] })).not.toBe(fp);
  });

  it("the brain body carries exactly brain-svc's keys — no warnings, termsFrom, credentials or provider extras", () => {
    const body = buildBrainLmsImportBody({
      tenantId: "11111111-1111-4111-8111-111111111111",
      classroomId: "22222222-2222-4222-8222-222222222222",
      provider: "canvas_lms",
      connectionId: "33333333-3333-4333-8333-333333333333",
      externalCourseId: "4401",
      externalCourseRowId: "44444444-4444-4444-8444-444444444444",
      name: "Grade 5 Math (Canvas)",
      calendar: { ...SAMPLE, warnings: ["calendar_events_forbidden"] },
    });
    expect(Object.keys(body).sort()).toEqual(["classroomId", "events", "name", "source", "tenantId", "terms", "timezone"]);
    expect(Object.keys(body.source).sort()).toEqual(["connectionId", "externalCourseId", "externalCourseRowId", "provider"]);
    for (const term of body.terms) expect(Object.keys(term).sort()).toEqual(["endDate", "externalRef", "startDate", "title"]);
    for (const event of body.events) expect(Object.keys(event).sort()).toEqual(["endDate", "externalRef", "startDate", "title"]);
    expect(JSON.stringify(body)).not.toMatch(/secret|token|warnings|termsFrom/i);
  });

  it("the body is bounded to brain-svc's limits (12 terms, 500 events, 255/500-char strings)", () => {
    const many: InstructionalCalendar = {
      ...SAMPLE,
      terms: Array.from({ length: 15 }, (_, i) => ({
        title: "T".repeat(300),
        startDate: "2026-08-17",
        endDate: "2026-08-18",
        externalRef: `r${i}`,
      })),
      events: Array.from({ length: 520 }, (_, i) => ({
        title: "E".repeat(600),
        startDate: "2026-09-01",
        endDate: "2026-09-01",
        externalRef: "9".repeat(300) + i,
      })),
    };
    const body = buildBrainLmsImportBody({
      tenantId: "t",
      classroomId: "c",
      provider: "schoology",
      connectionId: "k",
      externalCourseId: "x".repeat(400),
      externalCourseRowId: "r",
      name: "n".repeat(400),
      calendar: many,
    });
    expect(body.terms).toHaveLength(12);
    expect(body.events).toHaveLength(500);
    expect(body.terms[0].title).toHaveLength(255);
    expect(body.events[0].title).toHaveLength(500);
    expect(body.events[0].externalRef).toHaveLength(255);
    expect(body.source.externalCourseId).toHaveLength(255);
    expect(body.name).toHaveLength(255);
  });
});
