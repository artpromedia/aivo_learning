"use client";

import * as React from "react";
import { AlertCircle, BookOpen, CheckCircle2, ExternalLink, Loader2, Search } from "lucide-react";

export interface CatalogActivity {
  activityType: string;
  activityId: string;
  title: string;
  subject?: string | null;
  gradeBand?: string | null;
  description?: string | null;
}

interface CatalogResponse {
  activities: CatalogActivity[];
  total: number;
  classroomId?: string | null;
  deploymentId?: string | null;
  contextId?: string | null;
  returnUrl?: string | null;
  assignable?: boolean;
  reason?: string;
}

type GradingMode = "graded" | "completion" | "ungraded";

interface SelectedConfig {
  activity: CatalogActivity;
  title: string;
  gradingMode: GradingMode;
  scoreMaximum: number;
}

interface SignedDeepLinkResponse {
  jwt: string;
  returnUrl: string;
}

const MAX_SELECTIONS = 20;

function isSafeReturnUrl(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "[::1]")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function describeErrorCode(code: string | null, detail?: string | null): { title: string; body: string } {
  switch (code) {
    case "classroom_unresolved":
      return {
        title: "Course classroom not mapped yet",
        body: "This LMS course has not been linked to an AIVO classroom yet. Ask your school or district administrator to complete classroom mapping before linking activities.",
      };
    case "deep_link_context_missing":
      return {
        title: "Missing LMS course context",
        body: "The LMS launch did not include a course context identifier, so AIVO cannot bind an assignment to a course.",
      };
    case "deployment_inactive":
      return {
        title: "LTI deployment inactive or revoked",
        body: "This LMS tool deployment is currently inactive or revoked for your district.",
      };
    case "feature_disabled":
    case "feature_killed":
      return {
        title: "LTI 1.3 is disabled for this district",
        body: "LTI 1.3 deep linking is not currently enabled for your district.",
      };
    case "provider_policy_blocked":
      return {
        title: "Blocked by provider governance policy",
        body: detail || "Platform provider policy currently restricts LTI 1.3 operations for this district.",
      };
    case "invalid_deep_link_session":
    case "missing_deep_link_session":
      return {
        title: "Deep-link session expired",
        body: "Your LMS deep-linking session has expired or is no longer valid. Please relaunch the AIVO content selector from your LMS.",
      };
    case "forbidden":
      return {
        title: "Instructor access required",
        body: "Only instructors on this course can link AIVO activities.",
      };
    default:
      return {
        title: "Unable to complete LMS selection",
        body: detail || (code ? `Refused with error: ${code}` : "An unexpected error occurred while communicating with AIVO integrations."),
      };
  }
}

export function DeepLinkPickerClient({
  deepLinkSession,
  initialReturnUrl,
  contextId,
  deploymentId,
  classroomId,
}: {
  deepLinkSession: string;
  initialReturnUrl: string | null;
  contextId: string | null;
  deploymentId: string | null;
  classroomId: string | null;
}) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [subjectFilter, setSubjectFilter] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");

  const [loading, setLoading] = React.useState(true);
  const [activities, setActivities] = React.useState<CatalogActivity[]>([]);
  const [assignable, setAssignable] = React.useState<boolean>(true);
  const [unassignableReason, setUnassignableReason] = React.useState<string | null>(null);
  const [resolvedReturnUrl, setResolvedReturnUrl] = React.useState<string | null>(initialReturnUrl);
  const [loadError, setLoadError] = React.useState<{ code: string; detail?: string } | null>(null);

  const [selected, setSelected] = React.useState<Record<string, SelectedConfig>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<{ code: string; detail?: string } | null>(null);
  const [signedResponse, setSignedResponse] = React.useState<SignedDeepLinkResponse | null>(null);

  const formRef = React.useRef<HTMLFormElement | null>(null);

  const loadActivities = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({ deep_link_session: deepLinkSession });
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      if (subjectFilter) qs.set("subject", subjectFilter);
      if (typeFilter) qs.set("activityType", typeFilter);

      const res = await fetch(`/api/bff/integrations/api/lti/deeplinking/activities?${qs.toString()}`, {
        method: "GET",
        credentials: "include",
      });
      const body = (await res.json().catch(() => ({}))) as Partial<CatalogResponse> & {
        error?: string;
        detail?: string;
        reason?: string;
      };

      if (!res.ok) {
        setLoadError({
          code: body.error ?? `http_${res.status}`,
          detail: body.detail ?? body.reason,
        });
        setActivities([]);
        return;
      }

      setActivities(Array.isArray(body.activities) ? body.activities : []);
      if (typeof body.returnUrl === "string" && body.returnUrl) {
        setResolvedReturnUrl(body.returnUrl);
      }
      if (body.assignable === false) {
        setAssignable(false);
        setUnassignableReason(body.reason ?? "classroom_unresolved");
      } else {
        setAssignable(true);
        setUnassignableReason(null);
      }
    } catch {
      setLoadError({ code: "network_error", detail: "Could not load the AIVO activity catalog." });
    } finally {
      setLoading(false);
    }
  }, [deepLinkSession, searchQuery, subjectFilter, typeFilter]);

  React.useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  // Auto-submit the standard 1EdTech LtiDeepLinkingResponse POST form once signed.
  React.useEffect(() => {
    if (!signedResponse || !formRef.current) return;
    try {
      formRef.current.submit();
    } catch {
      // Browsers or sandboxed iframes blocking scripted submit can use the visible fallback button.
    }
  }, [signedResponse]);

  const selectionKey = (a: CatalogActivity) => `${a.activityType}:${a.activityId}`;
  const selectedEntries = Object.values(selected);

  const toggleActivity = (activity: CatalogActivity) => {
    const key = selectionKey(activity);
    setSubmitError(null);
    setSelected((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (Object.keys(prev).length >= MAX_SELECTIONS) {
        return prev;
      }
      const defaultMode: GradingMode = activity.activityType === "lesson" ? "completion" : "graded";
      return {
        ...prev,
        [key]: {
          activity,
          title: activity.title,
          gradingMode: defaultMode,
          scoreMaximum: 100,
        },
      };
    });
  };

  const updateSelected = (key: string, patch: Partial<Omit<SelectedConfig, "activity">>) => {
    setSelected((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, ...patch } };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEntries.length === 0 || !assignable || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        deep_link_session: deepLinkSession,
        selections: selectedEntries.map((entry) => ({
          activityType: entry.activity.activityType,
          activityId: entry.activity.activityId,
          title: entry.title.trim() || entry.activity.title,
          gradingMode: entry.gradingMode,
          scoreMaximum: entry.scoreMaximum,
        })),
      };

      const res = await fetch("/api/bff/integrations/api/lti/deeplinking/select", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as {
        jwt?: string;
        return_url?: string;
        error?: string;
        detail?: string;
        reason?: string;
      };

      if (!res.ok || typeof body.jwt !== "string" || !body.jwt) {
        setSubmitError({
          code: body.error ?? `http_${res.status}`,
          detail: body.detail ?? body.reason,
        });
        return;
      }

      const targetUrl = body.return_url ?? resolvedReturnUrl;
      if (!isSafeReturnUrl(targetUrl)) {
        setSubmitError({
          code: "invalid_return_url",
          detail: "The LMS did not provide a valid HTTPS deep-linking return URL.",
        });
        return;
      }

      setSignedResponse({ jwt: body.jwt, returnUrl: targetUrl });
    } catch {
      setSubmitError({
        code: "network_error",
        detail: "Could not sign and submit your selection. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (signedResponse) {
    return (
      <div
        className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm"
        data-testid="lti-deep-link-signed"
      >
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
          <h1 className="text-xl font-extrabold">Returning selected activities to your LMS</h1>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Your AIVO assignment links have been created and signed (`LtiDeepLinkingResponse`). If your browser does
          not redirect automatically, select the button below to complete setup in your LMS.
        </p>

        <form
          ref={formRef}
          method="POST"
          action={signedResponse.returnUrl}
          className="mt-6"
          data-testid="lti-deep-link-return-form"
        >
          <input type="hidden" name="JWT" value={signedResponse.jwt} />
          <button
            type="submit"
            data-testid="lti-deep-link-fallback-submit"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Continue to LMS
            <ExternalLink className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    );
  }

  const blockingInfo = loadError
    ? describeErrorCode(loadError.code, loadError.detail)
    : !assignable
      ? describeErrorCode(unassignableReason)
      : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6" data-testid="lti-deep-link-picker">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
              LTI 1.3 Deep Linking
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Select AIVO Learning Activities
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Choose one or more AIVO activities to embed in your LMS course with automatic gradebook passback.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600">
            <div>Course context: {contextId ?? "Unresolved"}</div>
            <div>Deployment: {deploymentId ?? "Default"}</div>
            <div>Classroom: {classroomId ? "Linked" : "Unmapped"}</div>
          </div>
        </div>
      </header>

      {blockingInfo ? (
        <div
          role="alert"
          data-testid="lti-deep-link-error"
          data-error-code={loadError?.code ?? unassignableReason ?? "blocked"}
          className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-extrabold">{blockingInfo.title}</h2>
            <p className="mt-1 text-sm text-amber-900">{blockingInfo.body}</p>
          </div>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          data-testid="lti-deep-link-submit-error"
          data-error-code={submitError.code}
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-extrabold">
              {describeErrorCode(submitError.code, submitError.detail).title}
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-red-800">
              {describeErrorCode(submitError.code, submitError.detail).body}
            </p>
          </div>
        </div>
      ) : null}

      <section
        aria-label="Filter activities"
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3"
      >
        <div>
          <label htmlFor="lti-dl-search" className="block text-xs font-extrabold text-slate-700">
            Search catalog
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden="true" />
            <input
              id="lti-dl-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Fractions, reading, ecosystems…"
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="lti-dl-subject" className="block text-xs font-extrabold text-slate-700">
            Subject
          </label>
          <select
            id="lti-dl-subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="">All subjects</option>
            <option value="math">Math</option>
            <option value="reading">Reading &amp; ELA</option>
            <option value="writing">Writing</option>
            <option value="science">Science</option>
            <option value="social_studies">Social Studies</option>
          </select>
        </div>

        <div>
          <label htmlFor="lti-dl-type" className="block text-xs font-extrabold text-slate-700">
            Activity type
          </label>
          <select
            id="lti-dl-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="">All types</option>
            <option value="tutor_unit">Tutor Unit</option>
            <option value="lesson">Interactive Lesson</option>
            <option value="project">Project</option>
          </select>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2" aria-live="polite">
          {loading ? (
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm font-semibold text-slate-600">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading assignable AIVO activities…
            </div>
          ) : activities.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              No matching assignable activities found. Try clearing your search or filters.
            </div>
          ) : (
            activities.map((activity) => {
              const key = selectionKey(activity);
              const isChecked = Boolean(selected[key]);
              const checkboxId = `lti-act-${activity.activityType}-${activity.activityId}`;
              return (
                <div
                  key={key}
                  data-testid={`lti-catalog-item-${activity.activityType}-${activity.activityId}`}
                  className={`rounded-2xl border bg-white p-4 transition ${
                    isChecked ? "border-indigo-600 ring-1 ring-indigo-600" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={isChecked}
                      disabled={!assignable || (!isChecked && selectedEntries.length >= MAX_SELECTIONS)}
                      onChange={() => toggleActivity(activity)}
                      className="mt-1 size-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                    />
                    <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer">
                      <span className="flex flex-wrap items-center gap-2">
                        <BookOpen className="size-4 text-indigo-600" aria-hidden="true" />
                        <span className="text-sm font-extrabold text-slate-900">{activity.title}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap gap-2 text-xs font-semibold text-slate-500">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5">{activity.activityType}</span>
                        {activity.subject ? (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                            {activity.subject}
                          </span>
                        ) : null}
                        {activity.gradeBand ? (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5">
                            Grades {activity.gradeBand}
                          </span>
                        ) : null}
                      </span>
                      {activity.description ? (
                        <span className="mt-1.5 block text-xs text-slate-600">{activity.description}</span>
                      ) : null}
                    </label>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <aside
          aria-label="Selected activities summary"
          className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">Selected items</h2>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-700">
              {selectedEntries.length} / {MAX_SELECTIONS}
            </span>
          </div>

          {selectedEntries.length === 0 ? (
            <p className="text-xs text-slate-500">
              Select at least one activity from the catalog to send back to your LMS course.
            </p>
          ) : (
            <div className="space-y-3">
              {selectedEntries.map((entry) => {
                const key = selectionKey(entry.activity);
                return (
                  <div key={key} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-bold text-slate-700">
                      Assignment title
                      <input
                        type="text"
                        maxLength={500}
                        value={entry.title}
                        onChange={(e) => updateSelected(key, { title: e.target.value })}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-xs font-bold text-slate-700">
                        Grading
                        <select
                          value={entry.gradingMode}
                          onChange={(e) =>
                            updateSelected(key, { gradingMode: e.target.value as GradingMode })
                          }
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                        >
                          <option value="graded">Graded</option>
                          <option value="completion">Completion</option>
                          <option value="ungraded">Ungraded</option>
                        </select>
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Max points
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          value={entry.scoreMaximum}
                          onChange={(e) =>
                            updateSelected(key, {
                              scoreMaximum: Math.max(1, Math.min(1000, Number(e.target.value) || 100)),
                            })
                          }
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="submit"
            data-testid="lti-deep-link-submit"
            disabled={!assignable || selectedEntries.length === 0 || submitting || Boolean(loadError)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Signing LMS links…
              </>
            ) : (
              <>Link {selectedEntries.length || ""} activity to LMS</>
            )}
          </button>
        </aside>
      </form>
    </div>
  );
}
