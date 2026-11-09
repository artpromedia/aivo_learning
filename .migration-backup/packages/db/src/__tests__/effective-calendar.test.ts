/**
 * FX08 §5.1 — the learner's effective calendar in `@aivo/db` (no database).
 *
 * `breakInEffect` is the one "is today a break day" window every TypeScript
 * reader shares (family-svc's holiday lifecycle job, learning-svc's break
 * mode and a class's break day): a break is in effect from its first day up
 * to, not including, the first school day after it, falling back to
 * endDate + 1 when no first school day can be found. Summer wins when two
 * breaks are in effect, then the earliest start.
 *
 * The moved helpers' brain-svc twin vectors (firstSchoolDayAfter,
 * selectTermCalendar, todayInTimezone, …) keep running from family-svc's
 * bx08-holiday-lifecycle suite through its `lib/holiday-calendar.ts` shim.
 */
import { describe, expect, it } from "vitest";
import * as dbRoot from "../index.js";
import {
  breakCovering,
  breakInEffect,
  firstSchoolDayAfter,
  plusDaysIso,
  classroomTimezone,
  todayInTimezone,
  type EffectiveBreak,
  type EffectiveCalendar,
} from "../effective-calendar.js";

function classroomDb(calendars: Array<Record<string, unknown>>, counts: Array<{ calendarId: string; n: number }>) {
  const responses = [[{ schoolId: "school" }], [{ districtId: "district" }], calendars, counts];
  const query = () => {
    const rows = responses.shift();
    const chain = {
      from: () => chain,
      where: () => chain,
      innerJoin: () => chain,
      orderBy: () => chain,
      groupBy: () => chain,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return chain;
  };
  return { select: query, selectDistinct: query };
}

describe("classroom publication uses the governing school-local date", () => {
  const classroom = {
    id: "class-calendar", scopeType: "CLASSROOM", scopeId: "class",
    timezone: "America/Chicago", createdAt: "2026-10-01",
  };
  const school = {
    id: "school-calendar", scopeType: "SCHOOL", scopeId: "school",
    timezone: "Asia/Tokyo", createdAt: "2026-09-01",
  };

  it("keeps an evening publication on the classroom's day after UTC midnight", async () => {
    const zone = await classroomTimezone(classroomDb([classroom, school], [
      { calendarId: classroom.id, n: 1 }, { calendarId: school.id, n: 1 },
    ]), "tenant", "class");
    expect(zone).toBe("America/Chicago");
    expect(todayInTimezone(zone, new Date("2026-10-28T03:23:00Z"))).toBe("2026-10-27");
  });

  it("inherits the school's terms and timezone when the class has only breaks", async () => {
    const zone = await classroomTimezone(classroomDb([classroom, school], [
      { calendarId: school.id, n: 1 },
    ]), "tenant", "class");
    expect(zone).toBe("Asia/Tokyo");
    expect(todayInTimezone(zone, new Date("2026-10-27T18:00:00Z"))).toBe("2026-10-28");
  });

  it("does not revive an older classroom term calendar after a term-less replacement", async () => {
    const old = { ...classroom, id: "old-class-calendar", createdAt: "2026-08-01" };
    const zone = await classroomTimezone(classroomDb([classroom, old, school], [
      { calendarId: old.id, n: 1 }, { calendarId: school.id, n: 1 },
    ]), "tenant", "class");
    expect(zone).toBe("Asia/Tokyo");
  });

  it("uses the most specific timezone without terms, and Chicago without calendars", async () => {
    expect(await classroomTimezone(classroomDb([classroom, school], []), "tenant", "class"))
      .toBe("America/Chicago");
    expect(await classroomTimezone(classroomDb([], []), "tenant", "class")).toBe("America/Chicago");
  });

  it("retains the local day through a daylight-saving transition", () => {
    expect(todayInTimezone("America/Chicago", new Date("2026-11-01T04:30:00Z"))).toBe("2026-10-31");
    expect(todayInTimezone("America/Chicago", new Date("2026-11-01T07:30:00Z"))).toBe("2026-11-01");
  });
});

const DISTRICT_CAL = "cal-district";
const FAMILY_CAL = "cal-family";

function brk(
  id: string,
  startDate: string,
  endDate: string,
  over: Partial<EffectiveBreak> = {},
): EffectiveBreak {
  return {
    id,
    calendarId: DISTRICT_CAL,
    scopeType: "DISTRICT",
    kind: "break",
    name: id,
    startDate,
    endDate,
    ...over,
  };
}

/** A district 2026-27 year: two terms, Thanksgiving, winter and summer. */
const T1 = { termNumber: 1, title: "Fall", startDate: "2026-08-17", endDate: "2026-12-18" };
const T2 = { termNumber: 2, title: "Spring", startDate: "2027-01-04", endDate: "2027-05-28" };
const THANKSGIVING = brk("thanksgiving", "2026-11-23", "2026-11-27"); // Mon – Fri
const WINTER = brk("winter", "2026-12-21", "2027-01-01"); // Mon – Fri; T2 starts Mon Jan 4
const SUMMER = brk("summer", "2027-05-31", "2027-08-11", { kind: "summer" }); // ends Wed; no later term

function calendar(breaks: EffectiveBreak[], terms = [T1, T2]): EffectiveCalendar {
  return {
    calendarId: DISTRICT_CAL,
    scope: { type: "DISTRICT", id: "4807830" },
    timezone: "America/Chicago",
    academicYear: "2026-2027",
    terms,
    breaks: [...breaks].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    breakCalendarIds: [...new Set(breaks.map((b) => b.calendarId))],
    termCountByCalendar: { [DISTRICT_CAL]: terms.length, [FAMILY_CAL]: 0 },
  };
}

const DISTRICT = calendar([THANKSGIVING, WINTER, SUMMER]);

describe("breakInEffect: startDate <= today < first school day after endDate", () => {
  it("is null before a break starts, including the weekend before it", () => {
    expect(breakInEffect(DISTRICT, "2026-12-18")).toBeNull(); // last day of T1 (Fri)
    expect(breakInEffect(DISTRICT, "2026-12-19")).toBeNull(); // Sat
    expect(breakInEffect(DISTRICT, "2026-12-20")).toBeNull(); // Sun
  });

  it("holds on the start day and the last day", () => {
    expect(breakInEffect(DISTRICT, "2026-12-21")?.id).toBe("winter");
    expect(breakInEffect(DISTRICT, "2027-01-01")?.id).toBe("winter");
  });

  it("holds over the weekend gap between the last day and the first school day", () => {
    expect(firstSchoolDayAfter(WINTER.endDate, DISTRICT.breaks, DISTRICT.terms)).toBe("2027-01-04");
    expect(breakInEffect(DISTRICT, "2027-01-02")?.id).toBe("winter"); // Sat
    expect(breakInEffect(DISTRICT, "2027-01-03")?.id).toBe("winter"); // Sun
    // Thanksgiving ends Fri Nov 27: the weekend still counts.
    expect(breakInEffect(DISTRICT, "2026-11-28")?.id).toBe("thanksgiving");
    expect(breakInEffect(DISTRICT, "2026-11-29")?.id).toBe("thanksgiving");
  });

  it("is null on the first school day itself", () => {
    expect(breakInEffect(DISTRICT, "2027-01-04")).toBeNull();
    expect(breakInEffect(DISTRICT, "2026-11-30")).toBeNull();
  });

  it("summer with no later term ends on endDate + 1", () => {
    expect(firstSchoolDayAfter(SUMMER.endDate, DISTRICT.breaks, DISTRICT.terms)).toBe(plusDaysIso(SUMMER.endDate, 1));
    expect(breakInEffect(DISTRICT, "2027-05-31")?.kind).toBe("summer");
    expect(breakInEffect(DISTRICT, "2027-08-11")?.kind).toBe("summer");
    expect(breakInEffect(DISTRICT, "2027-08-12")).toBeNull();
  });

  it("a family period over district terms adds break days and keeps the district's school days", () => {
    // A term-less LEARNER calendar's period, Wed Oct 14 – Fri Oct 16, inside T1.
    const trip = brk("family-trip", "2026-10-14", "2026-10-16", { calendarId: FAMILY_CAL, scopeType: "LEARNER" });
    const eff = calendar([trip, THANKSGIVING, WINTER, SUMMER]);
    expect(breakInEffect(eff, "2026-10-13")).toBeNull();
    expect(breakInEffect(eff, "2026-10-14")?.id).toBe("family-trip");
    expect(breakInEffect(eff, "2026-10-18")?.id).toBe("family-trip"); // Sun after it
    expect(breakInEffect(eff, "2026-10-19")).toBeNull(); // Mon, inside T1
    // The district's own breaks are unchanged by the family period.
    expect(breakInEffect(eff, "2026-12-21")?.id).toBe("winter");
    expect(breakInEffect(eff, "2027-01-04")).toBeNull();
  });

  it("a family period that runs into a district break stays in effect until the first school day after both", () => {
    // Thu Nov 19 – Fri Nov 20, then the weekend, then Thanksgiving week.
    const early = brk("family-early", "2026-11-19", "2026-11-20", { calendarId: FAMILY_CAL, scopeType: "LEARNER" });
    const eff = calendar([early, THANKSGIVING, WINTER, SUMMER]);
    expect(breakInEffect(eff, "2026-11-21")?.id).toBe("family-early"); // Sat
    // Both are in effect during Thanksgiving week: neither is summer, so the earliest start wins.
    expect(breakInEffect(eff, "2026-11-24")?.id).toBe("family-early");
    expect(breakInEffect(eff, "2026-11-29")?.id).toBe("family-early");
    expect(breakInEffect(eff, "2026-11-30")).toBeNull();
  });

  it("summer wins over another break in effect the same day, even one that started earlier", () => {
    const lateMay = brk("family-late-may", "2027-05-26", "2027-06-04", { calendarId: FAMILY_CAL, scopeType: "LEARNER" });
    const eff = calendar([lateMay, THANKSGIVING, WINTER, SUMMER]);
    expect(breakInEffect(eff, "2027-05-27")?.id).toBe("family-late-may");
    expect(breakInEffect(eff, "2027-06-01")?.kind).toBe("summer");
  });

  it("falls back to endDate + 1 when no first school day can be found", () => {
    // Back-to-back one-day breaks on every weekday for 600 days: the
    // first-school-day walk gives up (null), so each break ends at endDate + 1.
    const wall: EffectiveBreak[] = [];
    for (let d = "2026-09-01", i = 0; i < 600; i += 1, d = plusDaysIso(d, 1)) {
      const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (wd !== 0 && wd !== 6) wall.push(brk(`wall-${d}`, d, d));
    }
    const eff = calendar(wall, []);
    expect(firstSchoolDayAfter("2026-09-01", eff.breaks, eff.terms)).toBeNull();
    expect(breakInEffect(eff, "2026-09-01")?.id).toBe("wall-2026-09-01");
    expect(breakInEffect(eff, "2026-09-02")?.id).toBe("wall-2026-09-02");
  });

  it("no breaks, or no calendar breaks at all, gives null", () => {
    expect(breakInEffect(calendar([]), "2026-12-21")).toBeNull();
    expect(breakInEffect(calendar([], []), "2026-12-21")).toBeNull();
  });

  it("every day a break covers is a day a break is in effect (a superset of breakCovering)", () => {
    for (let d = "2026-08-01"; d <= "2027-08-31"; d = plusDaysIso(d, 1)) {
      if (breakCovering(DISTRICT.breaks, d)) expect(breakInEffect(DISTRICT, d), d).not.toBeNull();
    }
  });
});

describe("@aivo/db root exports the effective calendar", () => {
  it("exports every name family-svc's lib/holiday-calendar.ts shim re-exports, plus breakInEffect", () => {
    const root = dbRoot as Record<string, unknown>;
    for (const name of [
      "CALENDAR_SCOPE_PRECEDENCE",
      "DEFAULT_CALENDAR_TZ",
      "breakCovering",
      "breakInEffect",
      "firstSchoolDayAfter",
      "governingCalendarsFor",
      "learnerTimezone",
      "newestPerScope",
      "plusDaysIso",
      "resolveEffectiveCalendar",
      "selectEffectiveCalendar",
      "selectTermCalendar",
      "todayInTimezone",
      "unionBreaks",
      "weekdayCount",
      "widerCalendarForClassroom",
    ]) {
      expect(root[name], name).toBeDefined();
    }
    expect(root.breakInEffect).toBe(breakInEffect);
    expect(root.DEFAULT_CALENDAR_TZ).toBe("America/Chicago");
    expect(root.CALENDAR_SCOPE_PRECEDENCE).toEqual(["LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT"]);
  });

  it("exports the summer-bridge opt-in helpers", () => {
    const root = dbRoot as Record<string, unknown>;
    expect(typeof root.readSummerBridgeOptIn).toBe("function");
    expect(typeof root.writeSummerBridgeOptIn).toBe("function");
  });
});
