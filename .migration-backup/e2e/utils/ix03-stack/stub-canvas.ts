/**
 * IX03 — a stub Canvas instance (contract §C.4) for journey b's LMS calendar
 * import. It serves exactly the reads integration-svc's Canvas adapter makes
 * for discovery, the coursework pass and (IX03) the course calendar
 * (services/integration-svc/src/instructional/canvas.ts), in Canvas's
 * published REST shapes:
 *
 *   GET /api/v1/courses                          course list (+ syllabus_body)
 *   GET /api/v1/courses/:id?include[]=term       time_zone + enrollment term
 *   GET /api/v1/courses/:id/grading_periods      {grading_periods:[…]}
 *   GET /api/v1/calendar_events?context_codes[]=course_:id…   all-day events
 *   GET /api/v1/courses/:id/modules | /assignments | /students/submissions → []
 *
 * It listens on loopback and is reached through the IX04 network seam
 * (installFakeInternet routes https://<host> to it), so the adapter's
 * same-origin / SSRF / redirect protections run unchanged. Every request is
 * recorded (method + path) for the egress/privacy audit; the bearer token is
 * checked, never recorded.
 */
import { createServer, type Server } from "node:http";

export interface StubCanvasCourse {
  id: string | number;
  name: string;
  courseCode?: string;
}

export interface StubCanvasConfig {
  courses?: StubCanvasCourse[];
  /** One term per period; dates are calendar days (YYYY-MM-DD) in the course zone. */
  gradingPeriods?: Array<{ id: string | number; title: string; startDate: string; endDate: string }>;
  /** The course's enrollment term (null dates = Canvas's "Default Term"). */
  enrollmentTerm?: { id: string | number; name: string; startDate: string | null; endDate: string | null } | null;
  timeZone?: string | null;
  /** Calendar events; all-day by default (Canvas stores one row per day). */
  events?: Array<{ id: string | number; title: string; date: string; allDay?: boolean; workflowState?: string }>;
}

export interface StubCanvasRequest {
  at: string;
  method: string;
  path: string;
}

export interface StubCanvas {
  host: string;
  base: string;
  token: string;
  requests: StubCanvasRequest[];
  configure(cfg: StubCanvasConfig): StubCanvasConfig;
  state(): StubCanvasConfig;
  close(): Promise<void>;
}

export const DEFAULT_STUB_CANVAS_COURSE: StubCanvasCourse = { id: 8801, name: "Grade 5 Math", courseCode: "MATH5" };

/** Canvas stores period/term bounds as instants: noon UTC keeps the day in every US zone. */
const instant = (day: string | null) => (day ? `${day}T12:00:00Z` : null);

interface FakeInternetLike {
  route(host: string, loopbackBase: string): void;
}

export async function startStubCanvas(opts: { host: string; token: string; fakeInternet: FakeInternetLike }): Promise<StubCanvas> {
  const requests: StubCanvasRequest[] = [];
  let cfg: StubCanvasConfig = {
    courses: [DEFAULT_STUB_CANVAS_COURSE],
    gradingPeriods: [],
    enrollmentTerm: null,
    timeZone: "America/Chicago",
    events: [],
  };

  const server: Server = createServer((req, res) => {
    const url = new URL(String(req.url ?? "/"), `https://${opts.host}`);
    requests.push({ at: new Date().toISOString(), method: String(req.method), path: `${url.pathname}${url.search}` });
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${opts.token}`) return send(401, { errors: [{ message: "Invalid access token." }] });
    if (req.method !== "GET") return send(405, { errors: [{ message: "read-only stub" }] });

    const courses = cfg.courses ?? [];
    const courseById = (id: string) => courses.find((c) => String(c.id) === id) ?? null;
    const courseBody = (c: StubCanvasCourse) => ({
      id: c.id,
      name: c.name,
      course_code: c.courseCode ?? null,
      workflow_state: "available",
      syllabus_body: null,
      time_zone: cfg.timeZone ?? null,
      created_at: "2026-08-01T12:00:00Z",
    });

    const p = url.pathname;
    if (p === "/api/v1/courses") return send(200, courses.map(courseBody));
    if (p === "/api/v1/calendar_events") {
      const code = url.searchParams.get("context_codes[]") ?? "";
      const id = code.replace(/^course_/, "");
      if (!courseById(id)) return send(200, []);
      return send(
        200,
        (cfg.events ?? []).map((e) => ({
          id: e.id,
          title: e.title,
          all_day: e.allDay ?? true,
          all_day_date: e.allDay === false ? null : e.date,
          start_at: `${e.date}T${e.allDay === false ? "14:00:00" : "00:00:00"}Z`,
          end_at: `${e.date}T${e.allDay === false ? "15:00:00" : "00:00:00"}Z`,
          workflow_state: e.workflowState ?? "active",
          context_code: code,
        })),
      );
    }
    const m = /^\/api\/v1\/courses\/([^/]+)(?:\/([a-z_]+)(?:\/([a-z_]+))?)?$/.exec(p);
    if (m) {
      const course = courseById(decodeURIComponent(m[1]!));
      if (!course) return send(404, { errors: [{ message: "The specified resource does not exist." }] });
      const sub = m[2] ?? null;
      if (sub === null) {
        const term = cfg.enrollmentTerm ?? null;
        return send(200, {
          ...courseBody(course),
          term: term
            ? { id: term.id, name: term.name, start_at: instant(term.startDate), end_at: instant(term.endDate) }
            : { id: 1, name: "Default Term", start_at: null, end_at: null },
        });
      }
      if (sub === "grading_periods") {
        return send(200, {
          grading_periods: (cfg.gradingPeriods ?? []).map((g) => ({
            id: g.id,
            title: g.title,
            start_date: instant(g.startDate),
            end_date: instant(g.endDate),
          })),
        });
      }
      if (sub === "modules" || sub === "assignments") return send(200, []);
      if (sub === "students" && m[3] === "submissions") return send(200, []);
    }
    return send(404, { errors: [{ message: "The specified resource does not exist." }] });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  opts.fakeInternet.route(opts.host, base);
  return {
    host: opts.host,
    base,
    token: opts.token,
    requests,
    configure(next) {
      cfg = { ...cfg, ...next };
      return cfg;
    },
    state: () => cfg,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
