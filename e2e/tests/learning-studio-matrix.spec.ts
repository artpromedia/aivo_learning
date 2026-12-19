import { test } from "@playwright/test";
import { checkChoiceBot } from "../studio-matrix/bots";
import { cellKey, getAssignment, matrixCells, readAssignments } from "../studio-matrix/cells";
import { openFromToday, walkStudio } from "../studio-matrix/walk";

const cells = matrixCells(process.env.LS5_MODE ?? "sample", Number(process.env.LS5_ROTATION ?? 0));
const staging = "https://staging.aivolearning.com";

test.beforeEach(({ baseURL }) => {
  const url = new URL(baseURL ?? "about:blank");
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!local && url.origin !== staging) {
    throw new Error("Set E2E_BASE_URL to the synthetic AIVO staging deployment or loopback.");
  }
});

for (const cell of cells) {
  test(`LS5 ${cellKey(cell)}`, async ({ page, baseURL }) => {
    const fixture = getAssignment(readAssignments(), cellKey(cell));
    // Staging PIN sign-ins must launch from Today tasks, not a legacy plan card.
    const served = await openFromToday(page, fixture, new URL(baseURL!).origin === staging);
    await walkStudio(page, cell, fixture, served);
  });
}

for (const bot of ["first", "rapid"] as const) {
  test(`LS5 choice-position and rapid-guess controls: ${bot}`, async ({ browser, baseURL }) => {
    test.setTimeout(25 * 60_000);

    await checkChoiceBot(browser, baseURL!, readAssignments(), bot);
  });
}
