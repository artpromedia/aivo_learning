import { describe, expect, it } from "vitest";
import { adaptNotifications, type NotificationsWire } from "../comms";

function wire(item: Partial<NotificationsWire["items"][number]>): NotificationsWire {
  return {
    items: [
      {
        id: "n1",
        title: "Ms. Dana replied",
        readAt: null,
        createdAt: "2026-09-23T10:00:00.000Z",
        ...item,
      },
    ],
    unreadCount: 1,
  };
}

describe("adaptNotifications — destination passthrough", () => {
  it("keeps the server destination verbatim, exact resource id included", () => {
    const [n] = adaptNotifications(
      wire({
        learnerId: "lrn_7",
        category: "messages",
        template: "thread_reply",
        destination: {
          v: 1,
          kind: "thread",
          path: "/parent/messages?threadId=th_42",
          learnerId: "lrn_7",
          resourceId: "th_42",
        },
      }),
    );
    expect(n.destination).toEqual({
      v: 1,
      kind: "thread",
      path: "/parent/messages?threadId=th_42",
      learnerId: "lrn_7",
      resourceId: "th_42",
    });
    expect(n.learnerId).toBe("lrn_7");
    expect(n.kind).toBe("message");
  });

  it("derives the icon kind from the stored category, never from the title", () => {
    const [n] = adaptNotifications(
      wire({ title: "New message about the weekly report", category: "reports" }),
    );
    expect(n.kind).toBe("report");
  });

  it("falls back to system for an unknown category rather than guessing", () => {
    const [n] = adaptNotifications(wire({ category: "something_new" }));
    expect(n.kind).toBe("system");
  });

  it("treats a legacy row with no destination as informational", () => {
    const [n] = adaptNotifications(wire({ destination: null }));
    expect(n.destination).toEqual({
      v: 1,
      kind: "none",
      path: null,
      learnerId: null,
      resourceId: null,
      reason: "unresolved",
    });
  });

  it("refuses a future destination version instead of navigating blind", () => {
    const [n] = adaptNotifications(
      wire({
        destination: {
          v: 2,
          kind: "thread",
          path: "/parent/messages?threadId=th_42",
          learnerId: null,
          resourceId: "th_42",
        } as never,
      }),
    );
    expect(n.destination.kind).toBe("none");
    expect(n.destination.path).toBeNull();
  });

  it("drops an absolute or protocol-relative path even if the service sent one", () => {
    for (const path of ["https://evil.example/parent", "//evil.example/parent"]) {
      const [n] = adaptNotifications(
        wire({
          destination: { v: 1, kind: "thread", path, learnerId: null, resourceId: null },
        }),
      );
      expect(n.destination.kind).toBe("none");
      expect(n.destination.path).toBeNull();
      expect(n.destination.reason).toBe("foreign");
    }
  });

  it("carries the service's non-navigable reason through, e.g. learner mismatch", () => {
    const [n] = adaptNotifications(
      wire({
        destination: {
          v: 1,
          kind: "none",
          path: null,
          learnerId: "lrn_7",
          resourceId: null,
          reason: "learner_mismatch",
        },
      }),
    );
    expect(n.destination.reason).toBe("learner_mismatch");
    expect(n.destination.learnerId).toBe("lrn_7");
  });
});

describe("adaptNotifications — localizable params passthrough", () => {
  it("keeps the server params verbatim for templates the client localizes", () => {
    const [n] = adaptNotifications(
      wire({
        template: "grade_rollover",
        params: { learnerName: "Mia", fromGrade: "Grade 3", toGrade: "Grade 4", schoolYear: "2027-28" },
      }),
    );
    expect(n.params).toEqual({ learnerName: "Mia", fromGrade: "Grade 3", toGrade: "Grade 4", schoolYear: "2027-28" });
  });

  it("a row without params (older sender) adapts to null, never undefined", () => {
    const [n] = adaptNotifications(wire({ template: "grade_rollover" }));
    expect(n.params).toBeNull();
  });
});
