import { describe, expect, it } from "vitest";
import { scrubSentryBreadcrumb, scrubSentryEvent, __scrubInternals } from "../sentry-scrub";

describe("scrubSentryEvent — the COPPA boundary", () => {
  it("hashes the user id and drops every other user field", () => {
    const event = scrubSentryEvent({
      user: {
        id: "u_parent_1",
        email: "parent@example.com",
        username: "Riley Parent",
        ip_address: "10.0.0.1",
      },
    });
    expect(event.user?.id).toMatch(/^anon_/);
    expect(event.user?.id).not.toContain("u_parent_1");
    expect(event.user?.email).toBeUndefined();
    expect(event.user?.username).toBeUndefined();
    expect(event.user?.ip_address).toBeUndefined();
  });

  it("is stable per user so events still correlate", () => {
    const a = scrubSentryEvent({ user: { id: "u_1" } });
    const b = scrubSentryEvent({ user: { id: "u_1" } });
    const c = scrubSentryEvent({ user: { id: "u_2" } });
    expect(a.user?.id).toBe(b.user?.id);
    expect(a.user?.id).not.toBe(c.user?.id);
  });

  it("drops request cookies and bodies, redacts auth headers", () => {
    const event = scrubSentryEvent({
      request: {
        url: "https://app.aivolearning.com/api/bff/x",
        cookies: { aivo_session: "secret" },
        data: { learnerNote: "free text" },
        headers: { cookie: "aivo_session=secret", accept: "application/json" },
      },
    });
    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.data).toBeUndefined();
    expect(event.request?.headers?.cookie).toBe("[scrubbed]");
    expect(event.request?.headers?.accept).toBe("application/json");
    expect(event.request?.url).toContain("/api/bff/x");
  });

  it("redacts learner/medical/PII-shaped keys in contexts, extra, tags, breadcrumbs", () => {
    const event = scrubSentryEvent({
      contexts: {
        lesson: { learnerId: "lrn_demo_sky", beat: 3 },
        flow: { iepText: "confidential", step: "review" },
      },
      extra: { email: "kid@example.com", retries: 2 },
      tags: { learner_id: "lrn_demo_sky", surface: "stage" },
      breadcrumbs: [{ message: "click", data: { displayName: "Sky", x: 1 } }],
    });
    const lesson = event.contexts?.lesson as Record<string, unknown>;
    const flow = event.contexts?.flow as Record<string, unknown>;
    expect(lesson.learnerId).toBe("[scrubbed]");
    expect(lesson.beat).toBe(3);
    expect(flow.iepText).toBe("[scrubbed]");
    expect(flow.step).toBe("review");
    expect(event.extra?.email).toBe("[scrubbed]");
    expect(event.extra?.retries).toBe(2);
    expect(event.tags?.learner_id).toBe("[scrubbed]");
    expect(event.tags?.surface).toBe("stage");
    expect(event.breadcrumbs?.[0]?.data).toEqual({ displayName: "[scrubbed]", x: 1 });
  });

  it("SEC-3: a learner name, chat text, IEP text, emails, cookies and auth headers never leave", () => {
    const learnerName = "Skylar Rivera";
    const chatText = "my teacher said I read too slow and I feel sad";
    const iepText = "Present levels: decoding below grade; accommodation extended time";
    const event = {
      message: "Invite failed for guardian maya.rivera@example.com",
      logentry: { message: "retry for %s", params: ["maya.rivera@example.com"] },
      exception: {
        values: [
          {
            type: "Error",
            value: "could not notify sky.r@school.example.org",
            stacktrace: {
              frames: [{ filename: "tutor.js", function: "reply", lineno: 4, vars: { firstName: "Skylar", turn: chatText } }],
            },
          },
        ],
      },
      request: {
        method: "POST",
        url: "https://app.aivolearning.com/api/bff/tutor/turn?learnerId=lrn_1&email=maya.rivera%40example.com",
        query_string: "learnerId=lrn_1",
        cookies: { aivo_session: "sealed-cookie-value" },
        data: { message: chatText },
        env: { REMOTE_ADDR: "203.0.113.9" },
        headers: {
          authorization: "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1XzEifQ.c2lnbmF0dXJl",
          cookie: "aivo_session=sealed-cookie-value",
          "x-forwarded-for": "203.0.113.9",
          "cf-connecting-ip": "203.0.113.9",
          referer: "https://app.aivolearning.com/learn?name=Skylar",
          accept: "application/json",
        },
      },
      user: { id: "u_parent_1", email: "maya.rivera@example.com", username: learnerName },
      extra: {
        learnerName,
        chatMessage: chatText,
        prompt: `Tutor ${learnerName}: ${chatText}`,
        iep: { presentLevels: iepText },
        note: "reach the parent at maya.rivera@example.com",
        attempt: 2,
      },
      contexts: {
        tutor: { reply: chatText, transcript: chatText, turnIndex: 3 },
        plan: { iepGoalText: iepText, section: "goals-review" },
        profile: { firstName: "Skylar", lastName: "Rivera", studentName: learnerName, grade: 4 },
        relay: { detail: "forwarded by maya.rivera@example.com" },
        device: { name: "Skylar's iPad", family: "iPad" },
        os: { name: "Linux", version: "6.18" },
        runtime: { name: "node", version: "v22.23.4" },
      },
      tags: { surface: "tutor", reporter: "maya.rivera@example.com" },
      breadcrumbs: [
        { category: "console", message: `chat: ${chatText}`, data: { arguments: [learnerName] } },
        { category: "fetch", data: { url: "https://x.example/api?learnerId=lrn_1&token=abc", method: "GET", status_code: 500 } },
        { category: "ui.click", message: "button.send-reply" },
      ],
    };

    const scrubbed = scrubSentryEvent(event);
    const wire = JSON.stringify(scrubbed);
    for (const leak of [
      "Skylar",
      "Rivera",
      chatText,
      "too slow",
      iepText,
      "decoding",
      "@example.com",
      "@school.example.org",
      "maya.rivera",
      "sealed-cookie-value",
      "eyJhbGci",
      "203.0.113.9",
      "learnerId=lrn_1",
      "token=abc",
    ]) {
      expect(wire, `leaked ${leak}`).not.toContain(leak);
    }

    // The error itself stays useful.
    expect(scrubbed.message).toBe("Invite failed for guardian [email]");
    expect(scrubbed.exception.values[0].type).toBe("Error");
    expect(scrubbed.exception.values[0].value).toBe("could not notify [email]");
    expect(scrubbed.exception.values[0].stacktrace.frames[0]).toEqual({ filename: "tutor.js", function: "reply", lineno: 4 });
    expect(scrubbed.request.url).toBe("https://app.aivolearning.com/api/bff/tutor/turn");
    expect(scrubbed.request.method).toBe("POST");
    expect(scrubbed.request).not.toHaveProperty("cookies");
    expect(scrubbed.request).not.toHaveProperty("data");
    expect(scrubbed.request).not.toHaveProperty("query_string");
    expect(scrubbed.request).not.toHaveProperty("env");
    expect(scrubbed.request.headers.authorization).toBe("[scrubbed]");
    expect(scrubbed.request.headers.cookie).toBe("[scrubbed]");
    expect(scrubbed.request.headers["x-forwarded-for"]).toBe("[scrubbed]");
    expect(scrubbed.request.headers.accept).toBe("application/json");
    expect(scrubbed.user).toEqual({ id: expect.stringMatching(/^anon_/) });
    expect(scrubbed.extra.attempt).toBe(2);
    expect(scrubbed.extra.learnerName).toBe("[scrubbed]");
    expect(scrubbed.extra.chatMessage).toBe("[scrubbed]");
    expect(scrubbed.extra.iep).toBe("[scrubbed]");
    expect(scrubbed.extra.note).toBe("[scrubbed]");
    expect(scrubbed.contexts.tutor).toEqual({ reply: "[scrubbed]", transcript: "[scrubbed]", turnIndex: 3 });
    expect(scrubbed.contexts.plan).toEqual({ iepGoalText: "[scrubbed]", section: "goals-review" });
    expect(scrubbed.contexts.profile).toEqual({ firstName: "[scrubbed]", lastName: "[scrubbed]", studentName: "[scrubbed]", grade: 4 });
    expect(scrubbed.contexts.device).toEqual({ name: "[scrubbed]", family: "iPad" });
    expect(scrubbed.contexts.os).toEqual({ name: "Linux", version: "6.18" });
    expect(scrubbed.contexts.runtime).toEqual({ name: "node", version: "v22.23.4" });
    expect(scrubbed.tags).toEqual({ surface: "tutor", reporter: "[email]" });
    // console breadcrumbs (free-form log text) are dropped; the rest are scrubbed
    expect(scrubbed.breadcrumbs.map((b) => b.category)).toEqual(["fetch", "ui.click"]);
    expect(scrubbed.breadcrumbs[0].data).toEqual({ url: "https://x.example/api", method: "GET", status_code: 500 });
    // the input object is not mutated
    expect(event.extra.learnerName).toBe(learnerName);
    expect(event.request.cookies).toEqual({ aivo_session: "sealed-cookie-value" });
  });

  it("beforeBreadcrumb hook drops console text and scrubs the rest", () => {
    expect(scrubSentryBreadcrumb({ category: "console", message: "hello Skylar" })).toBeNull();
    expect(
      scrubSentryBreadcrumb({ category: "navigation", data: { from: "/learn?name=Skylar", to: "/home#mail=a@b.co" } }),
    ).toEqual({ category: "navigation", data: { from: "/learn", to: "/home" } });
    expect(scrubSentryBreadcrumb({ category: "auth", message: "signed in kid@example.com", data: { studentName: "Sky" } })).toEqual({
      category: "auth",
      message: "signed in [email]",
      data: { studentName: "[scrubbed]" },
    });
  });

  it("scrubs transaction spans and survives cycles", () => {
    const cyclic: Record<string, unknown> = { level: 1 };
    cyclic.self = cyclic;
    const shared = { route: "/api/x" };
    const event = scrubSentryEvent({
      spans: [{ op: "db", data: { "db.statement": "select", learnerId: "lrn_1", note: "ok" } }],
      extra: { cyclic, a: shared, b: shared },
    });
    expect(event.spans?.[0]?.data).toEqual({ "db.statement": "select", learnerId: "[scrubbed]", note: "[scrubbed]" });
    expect(event.extra?.a).toEqual({ route: "/api/x" });
    expect(event.extra?.b).toEqual({ route: "/api/x" });
  });

  it("email, bearer and JWT patterns are replaced inside free text", () => {
    const { scrubString } = __scrubInternals;
    expect(scrubString("to a.b+c@x-y.example.co.uk now")).toBe("to [email] now");
    expect(scrubString("Authorization: Bearer abc.def-ghi")).toBe("Authorization: Bearer [scrubbed]");
    expect(scrubString("t=eyJhbGciOi.eyJzdWIiOi.c2lnbmF0")).toBe("t=[jwt]");
    expect(scrubString("@sentry/node@10.76.2 and pkg@1.2.3")).toBe("@sentry/node@10.76.2 and pkg@1.2.3");
  });

  it("never returns null — scrubbed events still deliver", () => {
    expect(scrubSentryEvent({})).toBeTruthy();
  });

  it("key matcher catches the documented sensitive families", () => {
    const { isSensitiveKey } = __scrubInternals;
    for (const key of [
      "learnerId",
      "learner_ids",
      "email",
      "displayName",
      "iep_text",
      "medicalNotes",
      "birthDate",
      "dob",
      "Authorization",
      "session_token",
      "name",
      "firstName",
      "lastName",
      "studentName",
      "email",
      "message",
      "chat_message",
      "text",
      "content",
      "prompt",
      "transcript",
      "iepGoalText",
      "x-real-ip",
    ]) {
      expect(isSensitiveKey(key), key).toBe(true);
    }
    for (const key of ["surface", "step", "retries", "route", "status", "context", "filename", "statusCode", "zip"]) {
      expect(isSensitiveKey(key), key).toBe(false);
    }
  });
});
