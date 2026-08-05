/**
 * Classroom Sync — provider-neutral contract helpers (ADR 0044).
 *
 * Pins the sanitize/URL-safety helpers every adapter routes provider data
 * through, the content fingerprint that decides when a reviewed alignment
 * re-opens ("changed at source"), and the typed InstructionalError shape.
 */
import { describe, expect, it } from "vitest";
import {
  InstructionalError,
  classworkFingerprint,
  safeUrl,
  sanitizeText,
  type InstructionalClasswork,
} from "../instructional/contract.js";

describe("sanitizeText", () => {
  it("strips HTML tags into plain text", () => {
    expect(sanitizeText("<b>Fractions</b> <i>review</i>")).toBe("Fractions review");
  });

  it("removes script and style content entirely, not just the tags", () => {
    expect(sanitizeText("before<script>alert('x')</script>after")).toBe("before after");
    expect(sanitizeText("a<style>p { color: red }</style>b")).toBe("a b");
  });

  it("decodes common HTML entities", () => {
    expect(sanitizeText("Tom &amp; Jerry &lt;3 &quot;math&quot; &#39;quiz&#39;&nbsp;time")).toBe(
      "Tom & Jerry <3 \"math\" 'quiz' time",
    );
  });

  it("collapses runs of whitespace (including newlines) to single spaces", () => {
    expect(sanitizeText("  one \n\n two\t\tthree  ")).toBe("one two three");
  });

  it("returns undefined for empty, whitespace/tag-only, and non-string input", () => {
    expect(sanitizeText("")).toBeUndefined();
    expect(sanitizeText("   \n ")).toBeUndefined();
    expect(sanitizeText("<p></p>")).toBeUndefined();
    expect(sanitizeText(undefined)).toBeUndefined();
    expect(sanitizeText(null)).toBeUndefined();
    expect(sanitizeText(42)).toBeUndefined();
    expect(sanitizeText({ toString: () => "obj" })).toBeUndefined();
  });

  it("truncates to maxLength after sanitizing", () => {
    expect(sanitizeText("abcdefghij", 4)).toBe("abcd");
  });
});

describe("safeUrl", () => {
  it("accepts https and http URLs", () => {
    expect(safeUrl("https://classroom.google.com/c/abc")).toBe("https://classroom.google.com/c/abc");
    expect(safeUrl("http://legacy.example.com/x")).toBe("http://legacy.example.com/x");
  });

  it("rejects javascript: and other non-http(s) schemes", () => {
    expect(safeUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeUrl("data:text/html,<h1>x</h1>")).toBeUndefined();
    expect(safeUrl("vbscript:msgbox")).toBeUndefined();
    expect(safeUrl("file:///etc/passwd")).toBeUndefined();
  });

  it("rejects malformed and non-string input", () => {
    expect(safeUrl("not a url")).toBeUndefined();
    expect(safeUrl("//missing-scheme.example.com")).toBeUndefined();
    expect(safeUrl("")).toBeUndefined();
    expect(safeUrl(undefined)).toBeUndefined();
    expect(safeUrl(123)).toBeUndefined();
  });

  it("caps the returned URL at 2000 characters", () => {
    const long = `https://example.com/${"a".repeat(3000)}`;
    expect(safeUrl(long)!.length).toBe(2000);
  });
});

function baseItem(overrides: Partial<InstructionalClasswork> = {}): InstructionalClasswork {
  return {
    externalId: "cw-1",
    itemKind: "ASSIGNMENT",
    title: "Fractions practice",
    description: "Do the worksheet",
    sourceState: "PUBLISHED",
    assigneeMode: "ALL_LEARNERS",
    dueAt: "2026-08-10T23:59:00.000Z",
    availableAt: "2026-08-01T00:00:00.000Z",
    maxPoints: 100,
    topicExternalId: "topic-1",
    sourceCreatedAt: "2026-08-01T10:00:00.000Z",
    sourceUpdatedAt: "2026-08-02T10:00:00.000Z",
    alternateUrl: "https://classroom.google.com/c/x/a/1",
    attachments: [
      {
        kind: "DRIVE_FILE",
        externalRef: "file-1",
        title: "Worksheet",
        url: "https://drive.google.com/f/1",
        accessState: "READABLE",
      },
    ],
    ...overrides,
  };
}

describe("classworkFingerprint", () => {
  it("is a sha256 hex digest, stable across identical items", async () => {
    const a = await classworkFingerprint(baseItem());
    const b = await classworkFingerprint(baseItem());
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
  });

  it("changes when the title changes", async () => {
    const a = await classworkFingerprint(baseItem());
    const b = await classworkFingerprint(baseItem({ title: "Decimals practice" }));
    expect(b).not.toBe(a);
  });

  it("changes when the due date changes (including gaining/losing one)", async () => {
    const a = await classworkFingerprint(baseItem());
    const b = await classworkFingerprint(baseItem({ dueAt: "2026-08-15T23:59:00.000Z" }));
    const c = await classworkFingerprint(baseItem({ dueAt: undefined }));
    expect(b).not.toBe(a);
    expect(c).not.toBe(a);
  });

  it("changes when attachments change (added, retitled, or access state flips)", async () => {
    const a = await classworkFingerprint(baseItem());
    const added = await classworkFingerprint(
      baseItem({
        attachments: [
          ...baseItem().attachments,
          { kind: "LINK", externalRef: "https://x.example", accessState: "READABLE" },
        ],
      }),
    );
    const retitled = await classworkFingerprint(
      baseItem({
        attachments: [{ kind: "DRIVE_FILE", externalRef: "file-1", title: "Worksheet v2", url: "https://drive.google.com/f/1", accessState: "READABLE" }],
      }),
    );
    const restricted = await classworkFingerprint(
      baseItem({
        attachments: [{ kind: "DRIVE_FILE", externalRef: "file-1", url: "https://drive.google.com/f/1", accessState: "ACCESS_RESTRICTED" }],
      }),
    );
    expect(added).not.toBe(a);
    expect(retitled).not.toBe(a);
    expect(restricted).not.toBe(a);
  });

  it("changes on description / maxPoints / topic / state / availableAt changes", async () => {
    const a = await classworkFingerprint(baseItem());
    expect(await classworkFingerprint(baseItem({ description: "New instructions" }))).not.toBe(a);
    expect(await classworkFingerprint(baseItem({ maxPoints: 50 }))).not.toBe(a);
    expect(await classworkFingerprint(baseItem({ topicExternalId: "topic-2" }))).not.toBe(a);
    expect(await classworkFingerprint(baseItem({ sourceState: "DRAFT" }))).not.toBe(a);
    expect(await classworkFingerprint(baseItem({ availableAt: "2026-08-03T00:00:00.000Z" }))).not.toBe(a);
  });

  it("IGNORES fetch-time / non-substance fields (timestamps, urls, ids, attachment urls)", async () => {
    const a = await classworkFingerprint(baseItem());
    const b = await classworkFingerprint(
      baseItem({
        externalId: "cw-other",
        sourceCreatedAt: "2020-01-01T00:00:00.000Z",
        sourceUpdatedAt: "2026-08-05T12:34:56.000Z",
        publishedAt: "2026-08-04T00:00:00.000Z",
        scheduledAt: "2026-08-04T00:00:00.000Z",
        alternateUrl: "https://classroom.google.com/other",
        creatorExternalId: "teacher-999",
        assigneeMode: "INDIVIDUAL",
        assigneeExternalIds: ["s1"],
        attachments: [
          {
            kind: "DRIVE_FILE",
            externalRef: "file-1",
            title: "Worksheet",
            // url + thumbnail changes are presentation, not substance:
            url: "https://drive.google.com/f/1?usp=other",
            thumbnailUrl: "https://thumbs.example/1",
            mimeType: "application/pdf",
            providerFileId: "file-1",
            accessState: "READABLE",
          },
        ],
      }),
    );
    expect(b).toBe(a);
  });
});

describe("InstructionalError", () => {
  it("carries a typed code, message, and name", () => {
    const err = new InstructionalError("REAUTH_REQUIRED", "token rejected");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(InstructionalError);
    expect(err.name).toBe("InstructionalError");
    expect(err.code).toBe("REAUTH_REQUIRED");
    expect(err.message).toBe("token rejected");
    expect(err.retryAfterSeconds).toBeUndefined();
  });

  it("carries retryAfterSeconds for rate limits", () => {
    const err = new InstructionalError("RATE_LIMITED", "429", 30);
    expect(err.code).toBe("RATE_LIMITED");
    expect(err.retryAfterSeconds).toBe(30);
  });

  it("supports every declared error code", () => {
    const codes = [
      "REAUTH_REQUIRED",
      "SCOPE_MISSING",
      "RATE_LIMITED",
      "NOT_FOUND",
      "PROVIDER_UNAVAILABLE",
      "NOT_SUPPORTED",
    ] as const;
    for (const code of codes) {
      expect(new InstructionalError(code, code).code).toBe(code);
    }
  });
});
