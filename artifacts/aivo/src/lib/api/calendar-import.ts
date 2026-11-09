/**
 * Academic-calendar import API (syllabus-sync GAP-8 closure) — typed client
 * for brain-svc's `/api/brain/pacing/calendars/:scope/:id/import` route,
 * ridden through the BFF (`brain` service key) so the browser never holds a
 * service URL and auth stays the admin's real session token.
 *
 * Two-step contract mirrors the server exactly: `previewCalendarImport`
 * parses ICS/CSV WITHOUT writing (the full inventory — terms, breaks,
 * skipped items with reasons, warnings, publish-plane validation problems —
 * comes back for the admin to review), and `publishCalendarImport`
 * (commit=true) publishes through the SAME plane as a hand-entered
 * calendar: hierarchy shielding, plan flagging, audit and counters
 * identical. Nothing is parsed client-side — one parser, server truth.
 */
import type { Result } from "@/lib/contracts/types";
import { viaServiceWrite } from "./wire/transport";

export type CalendarImportScope = "DISTRICT" | "SCHOOL" | "CLASSROOM";

export interface ImportedTerm {
  term_number: number;
  title: string | null;
  start_date: string;
  end_date: string;
}

export interface ImportedBreak {
  name: string | null;
  kind: string;
  start_date: string;
  end_date: string;
}

export interface CalendarImportSkipped {
  item: string;
  reason: string;
}

export interface CalendarImportPreview {
  scope: { type: CalendarImportScope; id: string };
  committed: boolean;
  format: "ics" | "csv";
  terms: ImportedTerm[];
  breaks: ImportedBreak[];
  skipped: CalendarImportSkipped[];
  warnings: string[];
  validationProblems: string[];
}

export interface CalendarImportPublished extends CalendarImportPreview {
  calendarId: string;
  learnersInScope: number;
  pacingPlansFlagged: number;
}

export interface CalendarImportRequest {
  scopeType: CalendarImportScope;
  scopeId: string;
  content: string;
  /** "ics" | "csv"; omitted = server auto-detects. */
  format?: string;
  name?: string;
  academicYear?: string;
}

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Calendar import is not available",
      ref: "AIVO-CALIMPORT-503",
    },
  });

const enc = encodeURIComponent;

function body(req: CalendarImportRequest, commit: boolean): Record<string, unknown> {
  return {
    content: req.content,
    ...(req.format ? { format: req.format } : {}),
    ...(req.name ? { name: req.name } : {}),
    ...(req.academicYear ? { academic_year: req.academicYear } : {}),
    commit,
  };
}

/** Parse + validate only — the store is never touched. */
export const previewCalendarImport = (req: CalendarImportRequest) =>
  viaServiceWrite<CalendarImportPreview, CalendarImportPreview>(
    "brain",
    `/api/brain/pacing/calendars/${enc(req.scopeType)}/${enc(req.scopeId)}/import`,
    { method: "POST", body: body(req, false) },
    (w) => w,
    unavailable,
  );

/** Publish through the shared scope-calendar plane (flags plans, audits). */
export const publishCalendarImport = (req: CalendarImportRequest) =>
  viaServiceWrite<CalendarImportPublished, CalendarImportPublished>(
    "brain",
    `/api/brain/pacing/calendars/${enc(req.scopeType)}/${enc(req.scopeId)}/import`,
    { method: "POST", body: body(req, true) },
    (w) => w,
    unavailable,
  );
