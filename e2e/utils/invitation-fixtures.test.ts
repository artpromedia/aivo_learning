import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FAILURE_SNAPSHOT, attachFailureSnapshot } from "./invitation-fixtures.ts";

const TOKEN = "tok_9f8e7d6c5b4a3f2e1d0c9b8a";

function fakes({ status, closed = false, body = "", url = `https://staging.example.test/invite/${TOKEN}` }: {
  status: "passed" | "failed" | "timedOut";
  closed?: boolean;
  body?: string;
  url?: string;
}) {
  const attached: { name: string; body: string; contentType: string }[] = [];
  const page = {
    isClosed: () => closed,
    url: () => url,
    locator(selector: string) {
      assert.equal(selector, "body");
      return { innerText: async () => body };
    },
  };
  const testInfo = {
    status,
    expectedStatus: "passed" as const,
    async attach(name: string, options: { body: string; contentType: string }) {
      attached.push({ name, ...options });
    },
  };
  return { page, testInfo, attached };
}

describe("failure-time page snapshot (run 1282: the only page text was the first paint)", () => {
  it("attaches the settled page text of a failed journey, labelled, with the token redacted", async () => {
    const { page, testInfo, attached } = fakes({
      status: "failed",
      body: `You're invited\nCaregiver\nlink /accept-invite?token=${TOKEN} and ${encodeURIComponent(TOKEN + "/x")}`,
    });
    assert.equal(await attachFailureSnapshot(page as never, testInfo as never, [TOKEN, TOKEN + "/x"]), true);
    assert.equal(attached.length, 1);
    assert.equal(attached[0].name, FAILURE_SNAPSHOT);
    assert.equal(attached[0].contentType, "text/plain");
    assert.match(attached[0].body, /^failure-time snapshot \(failed\) of \/invite\/\[REDACTED\]\n\nYou're invited\nCaregiver/);
    assert.ok(!attached[0].body.includes(TOKEN));
    assert.ok(!attached[0].body.includes(encodeURIComponent(TOKEN + "/x")));
  });

  it("a timed-out journey is a failure too", async () => {
    const { page, testInfo, attached } = fakes({ status: "timedOut", body: "Signing you in…" });
    assert.equal(await attachFailureSnapshot(page as never, testInfo as never, [TOKEN]), true);
    assert.match(attached[0].body, /^failure-time snapshot \(timedOut\)/);
  });

  it("attaches nothing for a passing journey or a page already closed", async () => {
    for (const setup of [{ status: "passed" as const }, { status: "failed" as const, closed: true }]) {
      const { page, testInfo, attached } = fakes(setup);
      assert.equal(await attachFailureSnapshot(page as never, testInfo as never, [TOKEN]), false);
      assert.deepEqual(attached, []);
    }
  });
});
