import { defineConfig, devices } from "@playwright/test";

const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;

/**
 * Hermetic browser spec for handwritten math capture, palm rejection, and
 * show_work turn-in (HW-AG1-5). Runs against a loopback harness bundling the
 * real ScratchpadOverlay + CanvasInk + @aivo/scratch-pad controller with
 * mocked learning-svc routes — no staging writes, no external server required.
 */
export default defineConfig({
  testDir: ".",
  testMatch: /pad-draw-turnin\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  projects: [
    {
      name: "handwriting-ipad-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
        ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
      },
    },
  ],
});
