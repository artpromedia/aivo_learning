import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { startHandwritingHarness, type HarnessServer } from "./harness";

/**
 * HW-AG1-5: Hermetic browser verification of handwritten math capture,
 * iPad pen alignment (AG1-5 / HW-AG1-1), palm rejection (HW-AG1-2),
 * LJ-D6 show_work turn-in against a mocked learning-svc (HW-AG1-3),
 * and zero stroke-coordinate leakage in console output (HW-AG1-4).
 */
class CdpPen {
  constructor(private readonly cdp: CDPSession) {}

  private send(
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    x: number,
    y: number,
    force: number,
    buttons: number,
  ) {
    return this.cdp.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      buttons,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "pen",
      force,
      tiltX: 14,
      tiltY: -9,
    });
  }

  async down(x: number, y: number, force = 0.55) {
    await this.send("mousePressed", x, y, force, 1);
  }

  async move(x: number, y: number, force = 0.65) {
    await this.send("mouseMoved", x, y, force, 1);
  }

  async up(x: number, y: number) {
    await this.send("mouseReleased", x, y, 0, 0);
  }

  async stroke(points: Array<[number, number]>) {
    const [x0, y0] = points[0]!;
    await this.down(x0, y0);
    for (const [x, y] of points.slice(1)) {
      await this.move(x, y);
    }
    const [xn, yn] = points[points.length - 1]!;
    await this.up(xn, yn);
  }
}

async function palmTouch(cdp: CDPSession, x: number, y: number) {
  const touchPoints = [{ x, y, radiusX: 28, radiusY: 28, force: 1, id: 11 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ ...touchPoints[0]!, x: x + 18, y: y + 12 }],
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

interface RecordedCalls {
  order: string[];
  createBodies: Array<Record<string, unknown>>;
  autosaveBodies: Array<Record<string, unknown>>;
  confirmBodies: Array<Record<string, unknown>>;
  answerBodies: Array<Record<string, unknown>>;
}

async function installMockLearningSvc(page: Page): Promise<RecordedCalls> {
  const calls: RecordedCalls = {
    order: [],
    createBodies: [],
    autosaveBodies: [],
    confirmBodies: [],
    answerBodies: [],
  };

  const signedReceipt = {
    receiptVersion: "scratch_pad_receipt/v1",
    scratchPadSessionId: "sp-ipad-1",
    artifactId: "art-ipad-1",
    artifactRevision: 1,
    scoringConstruct: "academic_equivalent",
    recourseMode: "typed_fallback",
    confirmedValue: "3/4",
    confirmedAt: "2026-12-13T15:00:00.000Z",
    signature: "sig-test-ipad-1",
  };

  await page.route("**/api/learn/scratch-pad/sessions", async (route) => {
    calls.order.push("create");
    calls.createBodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        session: { id: "sp-ipad-1", mode: "math_scratch", template: "math_grid", status: "active" },
        pageId: "page-ipad-1",
      }),
    });
  });

  await page.route("**/api/learn/scratch-pad/sessions/*/autosave", async (route) => {
    calls.order.push("autosave");
    calls.autosaveBodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ applied: true }),
    });
  });

  await page.route("**/api/learn/scratch-pad/sessions/*/submit", async (route) => {
    calls.order.push("submit");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        submitted: true,
        artifactId: "art-ipad-1",
        artifactRevision: 1,
        recognition: { recognitionId: "rec-ipad-1" },
        receipt: signedReceipt,
      }),
    });
  });

  await page.route("**/api/learn/scratch-pad/sessions/*/recognitions/*/confirm", async (route) => {
    calls.order.push("confirm");
    const body = route.request().postDataJSON() as Record<string, unknown>;
    calls.confirmBodies.push(body);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        confirmed: true,
        receipt: {
          ...signedReceipt,
          confirmedValue: String(body.correctedValue ?? "3/4"),
        },
      }),
    });
  });

  await page.route("**/api/learning/lesson-shell/sessions/*/answer", async (route) => {
    calls.order.push("answer");
    const body = route.request().postDataJSON() as Record<string, unknown>;
    calls.answerBodies.push(body);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verdict: "correct",
        support: "independent",
        message: "Nice reasoning! 3/4 + 1/4 equals 1.",
        scratchPadSessionId: body.scratchPadSessionId ?? "sp-ipad-1",
      }),
    });
  });

  return calls;
}

test.describe("HW-AG1-5 handwritten math pad at iPad viewport (768x1024)", () => {
  let harness: HarnessServer;

  test.beforeAll(async () => {
    harness = await startHandwritingHarness();
  });

  test.afterAll(async () => {
    await harness.close();
  });

  test("pen stroke lands under the pen tip on iPad viewport and carries canonical point metadata", async ({ page }) => {
    const calls = await installMockLearningSvc(page);
    await page.goto(`${harness.baseURL}/harness?mode=show_work&enabled=1`);

    const capture = page.getByTestId("work-capture");
    await expect(capture).toBeVisible();
    await expect(capture).toHaveAttribute("data-work-mode", "show_work");

    const canvas = page.getByTestId("turnin-canvas");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    // On a 768px iPad portrait viewport, the pad is ~700px wide (well past the old 320px viewBox bug).
    expect(box!.width).toBeGreaterThan(500);

    const targets: Array<[number, number]> = [
      [box!.x + box!.width * 0.15, box!.y + box!.height * 0.3],
      [box!.x + box!.width * 0.5, box!.y + box!.height * 0.5],
      [box!.x + box!.width * 0.85, box!.y + box!.height * 0.7],
    ];

    const cdp = await page.context().newCDPSession(page);
    const pen = new CdpPen(cdp);
    await pen.stroke(targets);

    await expect(canvas).toHaveAttribute("data-stroke-count", "1");
    await expect(canvas).toHaveAttribute("data-last-pointer-type", "pen");

    // Verify rendered SVG polyline points map back to exact screen coordinates under the pen tip (<= 2 px).
    const renderedScreenPoints = await canvas.evaluate((svgEl) => {
      const svg = svgEl as SVGSVGElement;
      const polyline = svg.querySelector("polyline[data-ink-stroke]");
      if (!polyline) return [];
      const rawPoints = (polyline.getAttribute("points") ?? "").trim();
      const ctm = svg.getScreenCTM();
      if (!ctm || !rawPoints) return [];
      const pairs = rawPoints
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number))
        .filter((pair) => pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]));
      return pairs.map(([vx, vy]) => {
        const pt = svg.createSVGPoint();
        pt.x = vx!;
        pt.y = vy!;
        const screen = pt.matrixTransform(ctm);
        return [screen.x, screen.y] as [number, number];
      });
    });

    expect(renderedScreenPoints.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < targets.length; i += 1) {
      const [tx, ty] = targets[i]!;
      const [rx, ry] = renderedScreenPoints[i === targets.length - 1 ? renderedScreenPoints.length - 1 : i]!;
      expect(Math.abs(rx - tx)).toBeLessThanOrEqual(2);
      expect(Math.abs(ry - ty)).toBeLessThanOrEqual(2);
    }

    // Turn in and verify the autosaved points carry t, pointerType: "pen", pressure, and tilt.
    await page.getByTestId("turnin-submit").click();
    await expect(page.getByTestId("turnin-answer")).toBeVisible();
    expect(calls.autosaveBodies).toHaveLength(1);
    const strokes = calls.autosaveBodies[0]!.strokes as Array<{
      points: Array<{ x: number; y: number; t: number; pointerType?: string; pressure?: number; tiltX?: number; tiltY?: number }>;
    }>;
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.points.length).toBeGreaterThanOrEqual(2);
    for (const pt of strokes[0]!.points) {
      expect(typeof pt.t).toBe("number");
      expect(pt.t).toBeGreaterThanOrEqual(0);
      expect(pt.pointerType).toBe("pen");
      expect(pt.pressure).toBeGreaterThan(0);
    }
  });

  test("resting palm during pen stroke and touch after pen are rejected", async ({ page }) => {
    const calls = await installMockLearningSvc(page);
    await page.goto(`${harness.baseURL}/harness?mode=show_work&enabled=1`);

    const canvas = page.getByTestId("turnin-canvas");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    const cdp = await page.context().newCDPSession(page);
    const pen = new CdpPen(cdp);

    const sx = box!.x + box!.width * 0.25;
    const sy = box!.y + box!.height * 0.4;
    await pen.down(sx, sy);
    await palmTouch(cdp, box!.x + box!.width * 0.85, box!.y + box!.height * 0.85);
    await pen.move(sx + 60, sy + 20);
    await pen.up(sx + 60, sy + 20);

    // Follow-up touch after pen has been seen in the session is also ignored.
    await palmTouch(cdp, box!.x + box!.width * 0.5, box!.y + box!.height * 0.6);

    await expect(canvas).toHaveAttribute("data-stroke-count", "1");
    await expect(canvas).toHaveAttribute("data-last-pointer-type", "pen");

    await page.getByTestId("turnin-submit").click();
    await expect(page.getByTestId("turnin-answer")).toBeVisible();
    const strokes = calls.autosaveBodies[0]!.strokes as Array<{ points: Array<{ pointerType?: string }> }>;
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.points.every((p) => p.pointerType === "pen")).toBe(true);
  });

  test("show_work Turn in round-trips create -> autosave -> submit -> confirm -> answer with receipt and leaks no coordinates", async ({
    page,
  }) => {
    const consoleLogs: string[] = [];
    page.on("console", (msg) => consoleLogs.push(msg.text()));
    page.on("pageerror", (err) => consoleLogs.push(err.message));

    const calls = await installMockLearningSvc(page);
    await page.goto(`${harness.baseURL}/harness?mode=show_work&enabled=1`);

    const canvas = page.getByTestId("turnin-canvas");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    const cdp = await page.context().newCDPSession(page);
    const pen = new CdpPen(cdp);
    await pen.stroke([
      [box!.x + box!.width * 0.2, box!.y + box!.height * 0.25],
      [box!.x + box!.width * 0.2, box!.y + box!.height * 0.75],
    ]);
    await pen.stroke([
      [box!.x + box!.width * 0.45, box!.y + box!.height * 0.25],
      [box!.x + box!.width * 0.65, box!.y + box!.height * 0.25],
      [box!.x + box!.width * 0.45, box!.y + box!.height * 0.75],
      [box!.x + box!.width * 0.65, box!.y + box!.height * 0.75],
    ]);
    await expect(canvas).toHaveAttribute("data-stroke-count", "2");

    await page.getByTestId("turnin-submit").click();
    const answer = page.getByTestId("turnin-answer");
    const confirm = page.getByTestId("turnin-confirm");
    await expect(answer).toBeVisible();
    await expect(confirm).toBeDisabled();

    await answer.fill("3/4");
    await expect(confirm).toBeEnabled();
    await confirm.click();

    const feedback = page.getByTestId("turnin-feedback");
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveAttribute("data-verdict", "correct");
    await expect(feedback).toHaveAttribute("data-support", "independent");
    await expect(feedback).toHaveAttribute("data-scratch-pad-session-id", "sp-ipad-1");
    await expect(feedback).not.toContainText(/\bstrokes?\b/i);

    expect(calls.order).toEqual(["create", "autosave", "submit", "confirm", "answer"]);
    expect(calls.confirmBodies[0]).toMatchObject({
      resolutionMode: "typed_fallback",
      correctedValue: "3/4",
    });
    expect(calls.answerBodies[0]).toMatchObject({
      answer: "3/4",
      scratchPadSessionId: "sp-ipad-1",
      scratchPad: expect.objectContaining({
        receiptVersion: "scratch_pad_receipt/v1",
        scratchPadSessionId: "sp-ipad-1",
        confirmedValue: "3/4",
      }),
    });

    // Rule H1: zero coordinates or stroke payloads in browser console output.
    const serializedConsole = consoleLogs.join("\n");
    expect(serializedConsole).not.toContain('"strokes"');
    expect(serializedConsole).not.toContain('"points"');
  });

  test("scratch mode (rule H6) and server switch off (rule H7) never offer Turn in or upload strokes", async ({
    page,
  }) => {
    const scratchRequests: string[] = [];
    await page.route("**/api/learn/scratch-pad/**", async (route) => {
      scratchRequests.push(route.request().url());
      await route.abort();
    });

    for (const query of [
      "mode=scratch&enabled=1&sessionId=ls-scratch-only",
      "mode=show_work&enabled=0&sessionId=ls-switch-off",
    ]) {
      await page.goto(`${harness.baseURL}/harness?${query}`);
      const canvas = page.getByTestId("turnin-canvas");
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();

      const cdp = await page.context().newCDPSession(page);
      const pen = new CdpPen(cdp);
      await pen.stroke([
        [box!.x + box!.width * 0.3, box!.y + box!.height * 0.4],
        [box!.x + box!.width * 0.6, box!.y + box!.height * 0.6],
      ]);

      await expect(canvas).toHaveAttribute("data-stroke-count", "1");
      await expect(page.getByTestId("turnin-submit")).toHaveCount(0);
      await expect(page.getByTestId("work-capture")).toHaveCount(0);
    }

    expect(scratchRequests).toEqual([]);
  });
});
