"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CalendarPlus, ChevronLeft, ChevronRight, Check } from "lucide-react";
import type { CalendarEvent, Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { weekdayShort, dayOfMonth, formatTimeRange, monthDayShort } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

const KIND_COLOR: Record<Session["kind"], string> = {
  ai_lesson: "#7C3AED",
  therapy: "#C2410C",
  meeting: "#0EA5E9",
  assessment: "#D97706",
};
const FILTER_KINDS: Session["kind"][] = ["ai_lesson", "therapy", "meeting", "assessment"];
const VIEW_MODES = ["month", "week", "agenda"] as const;
type ViewMode = (typeof VIEW_MODES)[number];

function ymd(iso: string) {
  const d = new Date(iso);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}

function startOfWeekUtc(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - d.getUTCDay()));
}

export function CalendarView() {
  const t = useTranslations("parent.calendar");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const { toast } = useToast();
  const id = activeLearner?.id ?? "";
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Stay in "loading" until the parent's active learner resolves — otherwise the URL builder
  // emits /api/family/learners//calendar which family-svc 404s (missing :learnerId param).
  const events = useResult(
    () => api.listCalendarEvents(id, "current"),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const sessions = useResult(
    () => api.listSessions(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );

  // Locally-created events (appended to the fetched list after a successful create).
  const [addedEvents, setAddedEvents] = React.useState<CalendarEvent[]>([]);
  React.useEffect(() => { setAddedEvents([]); }, [id]);
  const allEvents = React.useMemo(
    () => [...(events.data ?? []), ...addedEvents],
    [events.data, addedEvents],
  );

  // Real event-type filters — unchecked kinds are hidden from every rendered
  // event list (month/week/agenda views + the upcoming rail).
  const [hiddenKinds, setHiddenKinds] = React.useState<Set<Session["kind"]>>(new Set());
  const toggleKind = (k: Session["kind"]) =>
    setHiddenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const visibleEvents = React.useMemo(
    () => allEvents.filter((e) => !hiddenKinds.has(e.kind)),
    [allEvents, hiddenKinds],
  );

  const [viewMode, setViewMode] = React.useState<ViewMode>("month");
  const [weekStart, setWeekStart] = React.useState<Date>(() => startOfWeekUtc(new Date()));

  const [addOpen, setAddOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const [newDate, setNewDate] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const createEvent = async () => {
    const title = newTitle.trim();
    if (!title || !newDate) {
      toast(tc("validation.required"), { tone: "error" });
      return;
    }
    setCreating(true);
    const r = await api.createCalendarEvent({ title, date: newDate, kind: "meeting" });
    setCreating(false);
    if (r.status === "success") {
      const startsAt = new Date(`${newDate}T09:00:00Z`).toISOString();
      const endsAt = new Date(`${newDate}T10:00:00Z`).toISOString();
      const evtId = r.data?.id ?? `evt-${Date.now()}`;
      setAddedEvents((list) => [
        ...list,
        { id: evtId, learnerId: id, title, kind: "meeting", startsAt, endsAt, color: KIND_COLOR.meeting },
      ]);
      setAddOpen(false);
      setNewTitle("");
      setNewDate("");
      toast(t("added"), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  // Display the month of the earliest event so the schedule is visible.
  const [cursor, setCursor] = React.useState<{ y: number; m: number } | null>(null);
  React.useEffect(() => {
    if (cursor === null && events.status === "success") {
      const first = [...(events.data ?? [])].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))[0];
      const base = first ? ymd(first.startsAt) : { y: new Date().getUTCFullYear(), m: new Date().getUTCMonth() };
      setCursor({ y: base.y, m: base.m });
    }
  }, [events.status, events.data, cursor]);

  const view = cursor ?? { y: new Date().getUTCFullYear(), m: new Date().getUTCMonth() };
  const weekdays = t.raw("weekdays") as string[];
  const monthLabel = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(view.y, view.m, 1)),
  );

  const firstWeekday = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const eventsByDay = (day: number) =>
    visibleEvents.filter((e) => {
      const d = ymd(e.startsAt);
      return d.y === view.y && d.m === view.m && d.d === day;
    });

  // Week view: seven UTC days from the current week anchor.
  const weekDays = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * 86_400_000));
  const weekLabel = `${monthDayShort(weekDays[0].toISOString())} – ${monthDayShort(weekDays[6].toISOString())}`;

  // Agenda view: the cursor month's events as a flat chronological list.
  const agendaEvents = React.useMemo(
    () =>
      visibleEvents
        .filter((e) => {
          const d = ymd(e.startsAt);
          return d.y === view.y && d.m === view.m;
        })
        .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)),
    [visibleEvents, view.y, view.m],
  );

  const today = ymd(new Date().toISOString());
  const move = (delta: number) => {
    if (viewMode === "week") {
      setWeekStart((w) => new Date(w.getTime() + delta * 7 * 86_400_000));
      return;
    }
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setCursor({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };
  const goToday = () => {
    setCursor({ y: today.y, m: today.m });
    setWeekStart(startOfWeekUtc(new Date()));
  };

  const upcoming = [...(sessions.data ?? [])]
    .filter((s) => !hiddenKinds.has(s.kind))
    .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const focus = upcoming[0];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-[18px] py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <CalendarPlus className="size-4" aria-hidden /> {t("addToCalendar")}
        </button>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t("addToCalendar")}
        size="md"
        footer={
          <>
            <button type="button" onClick={createEvent} disabled={creating} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("actions.add")}</button>
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{tc("actions.cancel")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="event-title">Title</Label>
            <Input id="event-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={t("addToCalendar")} />
          </div>
          <div>
            <Label htmlFor="event-date">Date</Label>
            <Input id="event-date" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          </div>
        </div>
      </Modal>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* month grid */}
        <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
          {events.status === "loading" && <Loading label={tc("states.loading")} />}
          {events.status === "error" && (
            <ErrorState title={t("errorTitle")} onRetry={events.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {events.status === "success" && (
            <>
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => move(-1)} aria-label={viewMode === "week" ? "Previous week" : "Previous month"} className="grid size-8 place-items-center rounded-[9px] border border-default bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                  <span className="font-heading text-[18px] font-bold text-ink">{viewMode === "week" ? weekLabel : monthLabel}</span>
                  <button type="button" onClick={() => move(1)} aria-label={viewMode === "week" ? "Next week" : "Next month"} className="grid size-8 place-items-center rounded-[9px] border border-default bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                  <button type="button" onClick={goToday} className="ml-1.5 rounded-[9px] border border-default bg-card px-3 py-1.5 text-[12.5px] font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    {t("today")}
                  </button>
                </div>
                <div className="hidden rounded-[10px] bg-primary/10 p-[3px] sm:flex">
                  {VIEW_MODES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setViewMode(v)}
                      aria-pressed={viewMode === v}
                      className={cn(
                        "rounded-lg px-3.5 py-1.5 text-[12.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        viewMode === v ? "bg-primary font-extrabold text-white" : "font-bold text-primary hover:bg-primary/20",
                      )}
                    >
                      {t(`views.${v}`)}
                    </button>
                  ))}
                </div>
              </div>

              {viewMode === "month" && (
                <>
                  <div className="mb-1.5 grid grid-cols-7 gap-1.5">
                    {weekdays.map((w) => (
                      <div key={w} className="py-1 text-center text-[11px] font-extrabold text-muted-faint">{w}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {cells.map((day, i) => {
                      const isToday = day != null && view.y === today.y && view.m === today.m && day === today.d;
                      return (
                        <div
                          key={i}
                          className={cn(
                            "min-h-[78px] rounded-[10px] border p-1.5",
                            day == null ? "border-transparent" : "border-subtle bg-surface/40",
                            isToday && "border-primary bg-primary/5",
                          )}
                        >
                          {day != null && (
                            <>
                              <div className={cn("mb-1 text-[11px] font-bold", isToday ? "text-primary" : "text-muted-strong")}>{day}</div>
                              <div className="flex flex-col gap-1">
                                {eventsByDay(day).map((e) => (
                                  <EventChip key={e.id} event={e} />
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {viewMode === "week" && (
                <>
                  <div className="mb-1.5 grid grid-cols-7 gap-1.5">
                    {weekDays.map((d) => (
                      <div key={d.toISOString()} className="py-1 text-center text-[11px] font-extrabold text-muted-faint">
                        {weekdays[d.getUTCDay()]} {d.getUTCDate()}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {weekDays.map((d) => {
                      const isToday = d.getUTCFullYear() === today.y && d.getUTCMonth() === today.m && d.getUTCDate() === today.d;
                      const dayEvents = visibleEvents.filter((e) => {
                        const x = ymd(e.startsAt);
                        return x.y === d.getUTCFullYear() && x.m === d.getUTCMonth() && x.d === d.getUTCDate();
                      });
                      return (
                        <div
                          key={d.toISOString()}
                          className={cn(
                            "min-h-[220px] rounded-[10px] border border-subtle bg-surface/40 p-1.5",
                            isToday && "border-primary bg-primary/5",
                          )}
                        >
                          <div className="flex flex-col gap-1">
                            {dayEvents.map((e) => (
                              <EventChip key={e.id} event={e} />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {viewMode === "agenda" && (
                agendaEvents.length === 0 ? (
                  <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {agendaEvents.map((e) => (
                      <div key={e.id} className="flex gap-2.5 rounded-[10px] border border-subtle bg-surface/40 px-3 py-2.5">
                        <div className="shrink-0 text-center">
                          <div className="text-[10px] font-extrabold text-muted-faint">{weekdayShort(e.startsAt)}</div>
                          <div className="text-[15px] font-extrabold text-ink">{dayOfMonth(e.startsAt)}</div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-muted">{formatTimeRange(e.startsAt, e.endsAt)}</div>
                          <div className="text-[13px] font-bold text-ink">{e.title}</div>
                          <span
                            className="mt-0.5 inline-block rounded-pill px-2 py-0.5 text-[10px] font-extrabold"
                            style={{ background: `color-mix(in srgb, ${e.color} 12%, white)`, color: e.color }}
                          >
                            {t(`tag.${e.kind}`)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </>
          )}
        </div>

        {/* right rail */}
        <div className="flex flex-col gap-4">
          <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
            <div className="mb-3 font-heading text-[15px] font-bold text-ink">{t("upcoming")}</div>
            {sessions.status === "loading" && <div className="py-2"><Loading label={tc("states.loading")} card={false} /></div>}
            {sessions.status === "error" && (
              <button type="button" onClick={sessions.reload} className="text-[13px] font-extrabold text-primary hover:underline">{tc("actions.tryAgain")}</button>
            )}
            {sessions.status === "success" && upcoming.length === 0 && (
              <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
            )}
            {sessions.status === "success" && upcoming.length > 0 && (
              <div className="flex flex-col gap-3">
                {upcoming.slice(0, 3).map((s) => (
                  <div key={s.id} className="flex gap-2.5">
                    <div className="shrink-0 text-center">
                      <div className="text-[10px] font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                      <div className="text-[15px] font-extrabold text-ink">{dayOfMonth(s.startsAt)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted">{formatTimeRange(s.startsAt, s.endsAt)}</div>
                      <div className="text-[13px] font-bold text-ink">{s.title}</div>
                      <span
                        className="mt-0.5 inline-block rounded-pill px-2 py-0.5 text-[10px] font-extrabold"
                        style={{ background: `color-mix(in srgb, ${KIND_COLOR[s.kind]} 12%, white)`, color: KIND_COLOR[s.kind] }}
                      >
                        {t(`tag.${s.kind}`)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
            <div className="mb-3 font-heading text-[15px] font-bold text-ink">{t("filtersTitle")}</div>
            <div className="flex flex-col gap-2.5">
              {FILTER_KINDS.map((k) => {
                const checked = !hiddenKinds.has(k);
                return (
                  <label key={k} className="flex cursor-pointer items-center gap-2.5 text-[13px] font-bold text-muted-strong">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleKind(k)}
                      className="peer sr-only"
                    />
                    <span
                      className="grid size-[18px] place-items-center rounded-[5px] peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-1"
                      style={checked ? { background: KIND_COLOR[k] } : { background: "transparent", border: `2px solid ${KIND_COLOR[k]}` }}
                    >
                      {checked && <Check className="size-3 text-white" strokeWidth={3.2} aria-hidden />}
                    </span>
                    {t(`filters.${k}`)}
                  </label>
                );
              })}
            </div>
          </div>

          {focus && (
            <div className="parent-hero rounded-[18px] border border-[var(--parent-hero-border)] p-[18px]">
              <div className="font-heading text-sm font-bold text-primary-dark">
                {t("dailyFocusLabel", { date: monthDayShort(focus.startsAt) })}
              </div>
              <div className="mt-2 text-[13.5px] font-extrabold text-ink">{focus.title}</div>
              <div className="text-xs text-muted">{focus.focus ?? t("tag." + focus.kind)}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EventChip({ event }: { event: CalendarEvent }) {
  const color = event.color;
  return (
    <div
      className="truncate rounded-[6px] px-1.5 py-1 text-[10px] font-bold leading-tight"
      style={{ background: `color-mix(in srgb, ${color} 14%, white)`, color }}
      title={event.title}
    >
      <div className="opacity-80">{formatTimeRange(event.startsAt, event.endsAt).split(" – ")[0]}</div>
      <div className="truncate text-ink-2">{event.title}</div>
    </div>
  );
}
