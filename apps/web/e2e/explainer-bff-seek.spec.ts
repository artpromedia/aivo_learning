/**
 * AG1 / EX7 Playwright proof:
 * Loads a real 3-minute (180 s) faststart MP4 fixture through the real Next.js
 * BFF route (`/api/bff/learning/api/learning/lesson-shell/:id/explainer/media/:id`),
 * verifies HTTP 206 Partial Content with `content-range`, `accept-ranges`, and
 * `content-length`, seeks to 2:30 (150 s), and confirms playback advances cleanly.
 */
import { expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const RENDITION_ID = "11111111-1111-4111-8111-111111111111";
const MEDIA_PATH = `/api/learning/lesson-shell/${SESSION_ID}/explainer/media/${RENDITION_ID}`;
const BFF_MEDIA_PATH = `/api/bff/learning${MEDIA_PATH}`;
const FIXTURE_MP4 = path.resolve(__dirname, "fixtures/explainer-3min.mp4");
// Cap open-ended Range slices to 16 KiB so the browser MUST issue an additional
// 206 byte-range request through the BFF when seeking to 2:30 on our 45 KiB fixture.
const OPEN_RANGE_CHUNK_BYTES = 16 * 1024;

function parseRange(header: string | undefined, size: number): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return "unsatisfiable";
  const [, rawStart, rawEnd] = m;
  if (!rawStart && !rawEnd) return "unsatisfiable";
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(rawStart);
  if (!Number.isFinite(start) || start >= size) return "unsatisfiable";
  const requestedEnd = rawEnd ? Math.min(size - 1, Number(rawEnd)) : Math.min(size - 1, start + OPEN_RANGE_CHUNK_BYTES - 1);
  if (!Number.isFinite(requestedEnd) || requestedEnd < start) return "unsatisfiable";
  return { start, end: requestedEnd };
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Could not allocate ephemeral port")));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttpReady(url: string, timeoutMs = 45_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status > 0) return;
    } catch {
      // Server still starting.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test("loads a three-minute fixture MP4 through the BFF, seeks to 2:30, and plays", async ({ page }) => {
  const mp4 = readFileSync(FIXTURE_MP4);
  const etag = `"${createHash("sha256").update(mp4).digest("hex")}"`;
  const upstreamRanges: string[] = [];

  const upstream = http.createServer((req, res) => {
    if (req.url !== MEDIA_PATH) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not_found" }));
      return;
    }
    const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : undefined;
    if (rangeHeader) upstreamRanges.push(rangeHeader);
    const parsed = parseRange(rangeHeader, mp4.length);
    if (parsed === "unsatisfiable") {
      res.writeHead(416, {
        "accept-ranges": "bytes",
        "content-range": `bytes */${mp4.length}`,
      });
      res.end();
      return;
    }
    if (parsed) {
      const slice = mp4.subarray(parsed.start, parsed.end + 1);
      res.writeHead(206, {
        "content-type": "video/mp4",
        "accept-ranges": "bytes",
        "content-range": `bytes ${parsed.start}-${parsed.end}/${mp4.length}`,
        "content-length": String(slice.length),
        "cache-control": "private, max-age=300",
        etag,
      });
      res.end(slice);
      return;
    }
    res.writeHead(200, {
      "content-type": "video/mp4",
      "accept-ranges": "bytes",
      "content-length": String(mp4.length),
      "cache-control": "private, max-age=300",
      etag,
    });
    res.end(mp4);
  });

  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamAddr = upstream.address();
  if (!upstreamAddr || typeof upstreamAddr === "string") {
    throw new Error("Failed to start mock learning-svc upstream");
  }
  const upstreamUrl = `http://127.0.0.1:${upstreamAddr.port}`;

  let webProc: ChildProcess | null = null;
  let webStderr = "";

  try {
    // Always start a dedicated Next.js origin wired to the local 3-minute fixture
    // upstream; never let an ambient E2E_BASE_URL bypass the fixture.
    const webPort = await getFreePort();
    const webOrigin = `http://127.0.0.1:${webPort}`;
    const webDir = path.resolve(__dirname, "..");
    const nextBin = path.resolve(webDir, "node_modules/.bin/next");
    webProc = spawn(nextBin, ["dev", "--hostname", "127.0.0.1", "--port", String(webPort)], {
      cwd: webDir,
      detached: true,
      env: {
        ...process.env,
        LEARNING_SVC_URL: upstreamUrl,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    webProc.stderr?.on("data", (chunk) => {
      webStderr += String(chunk);
    });
    await waitForHttpReady(`${webOrigin}${BFF_MEDIA_PATH}`, 110_000);

    const bffMediaResponses: Array<{
      status: number;
      acceptRanges: string | null;
      contentRange: string | null;
      contentLength: string | null;
      contentType: string | null;
    }> = [];

    page.on("response", (res) => {
      if (new URL(res.url()).pathname === BFF_MEDIA_PATH) {
        bffMediaResponses.push({
          status: res.status(),
          acceptRanges: res.headers()["accept-ranges"] ?? null,
          contentRange: res.headers()["content-range"] ?? null,
          contentLength: res.headers()["content-length"] ?? null,
          contentType: res.headers()["content-type"] ?? null,
        });
      }
    });

    await page.route(`${webOrigin}/__ag1-explainer-seek-harness`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html>
<html>
  <body>
    <video id="explainer" controls playsinline muted preload="metadata" src="${BFF_MEDIA_PATH}"></video>
  </body>
</html>`,
      });
    });

    await page.goto(`${webOrigin}/__ag1-explainer-seek-harness`);

    const duration = await page.evaluate(async () => {
      const video = document.getElementById("explainer") as HTMLVideoElement;
      if (video.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          video.addEventListener("loadedmetadata", () => resolve(), { once: true });
          video.addEventListener("error", () => reject(new Error(`video load error: ${video.error?.code}`)), { once: true });
        });
      }
      return video.duration;
    });
    expect(duration).toBeGreaterThanOrEqual(179);

    // Capture baseline request counts BEFORE seeking to 2:30 so we prove the
    // seek itself triggers a new byte-range 206 request through the BFF.
    const rangesBeforeSeek = upstreamRanges.length;
    const responsesBeforeSeek = bffMediaResponses.length;

    const seekResult = await page.evaluate(async () => {
      const video = document.getElementById("explainer") as HTMLVideoElement;
      const seeked = new Promise<void>((resolve, reject) => {
        video.addEventListener("seeked", () => resolve(), { once: true });
        video.addEventListener("error", () => reject(new Error(`video seek error: ${video.error?.code}`)), { once: true });
      });
      video.currentTime = 150; // 2:30
      await seeked;
      await video.play();
      await new Promise((r) => setTimeout(r, 700));
      return {
        currentTime: video.currentTime,
        paused: video.paused,
        ended: video.ended,
        errorCode: video.error?.code ?? null,
        readyState: video.readyState,
      };
    });

    expect(seekResult.errorCode).toBeNull();
    expect(seekResult.paused).toBe(false);
    expect(seekResult.ended).toBe(false);
    expect(seekResult.currentTime).toBeGreaterThan(150.2);

    // Prove a new byte-range request arrived AFTER the seek to 2:30.
    const postSeekUpstreamRanges = upstreamRanges.slice(rangesBeforeSeek);
    expect(postSeekUpstreamRanges.length).toBeGreaterThanOrEqual(1);
    const postSeekPartials = bffMediaResponses.slice(responsesBeforeSeek).filter((r) => r.status === 206);
    expect(postSeekPartials.length).toBeGreaterThanOrEqual(1);
    expect(postSeekPartials.some((r) => r.contentRange && !r.contentRange.startsWith("bytes 0-"))).toBe(true);

    const partials = bffMediaResponses.filter((r) => r.status === 206);
    expect(partials.length).toBeGreaterThanOrEqual(2);
    for (const r of partials) {
      expect(r.acceptRanges).toBe("bytes");
      expect(r.contentRange).toMatch(/^bytes \d+-\d+\/\d+$/);
      expect(Number(r.contentLength)).toBeGreaterThan(0);
      expect(r.contentType).toBe("video/mp4");
    }
  } catch (err) {
    if (webStderr) {
      console.error("Next.js stderr:\n", webStderr.slice(-2000));
    }
    throw err;
  } finally {
    if (webProc?.pid) {
      try {
        process.kill(-webProc.pid, "SIGTERM");
      } catch {
        webProc.kill("SIGTERM");
      }
    }
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
});
