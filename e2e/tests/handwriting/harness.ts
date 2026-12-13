import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

interface EsbuildLike {
  build(options: Record<string, unknown>): Promise<{ outputFiles?: Array<{ text: string }> }>;
}

const REPO_ROOT = path.resolve(__dirname, "../../..");

function loadEsbuild(): EsbuildLike {
  const pnpmDir = path.join(REPO_ROOT, "node_modules", ".pnpm");
  const candidates = fs
    .readdirSync(pnpmDir)
    .filter((d) => d.startsWith("esbuild@"))
    .sort()
    .reverse();
  for (const dir of candidates) {
    const modPath = path.join(pnpmDir, dir, "node_modules", "esbuild");
    if (fs.existsSync(modPath)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require(modPath) as EsbuildLike;
    }
  }
  throw new Error("Could not locate esbuild in node_modules/.pnpm");
}

let cachedBundle: string | null = null;

async function buildHarnessBundle(): Promise<string> {
  if (cachedBundle) return cachedBundle;
  const esbuild = loadEsbuild();
  const webRequire = createRequire(path.join(REPO_ROOT, "apps/web/package.json"));
  const enMessages = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "apps/web/messages/en.json"), "utf8"),
  ) as { learner?: { lesson?: Record<string, unknown> } };
  const lessonMessagesJson = JSON.stringify(enMessages.learner?.lesson ?? {});

  const virtualModules: Record<string, string> = {
    "next-intl": `
      const MESSAGES = ${lessonMessagesJson};
      function getPath(obj, key) {
        return key.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), obj);
      }
      export function useTranslations() {
        return (key, params) => {
          const raw = getPath(MESSAGES, key);
          if (typeof raw !== "string") return key;
          if (!params) return raw;
          return raw.replace(/\\{(\\w+)\\}/g, (_, name) => String(params[name] ?? ""));
        };
      }
    `,
    "@aivo/overlay-kit": `
      import * as React from "react";
      export function useFocusTrap() { return React.useRef(null); }
    `,
    "@aivo/studio-slices/web/access": `
      import * as React from "react";
      export function CommunicationBoard() {
        return React.createElement("div", { "data-testid": "mock-aac-board" }, "AAC");
      }
    `,
    "@/components/learner/access/LearnerAccessInputProvider": `
      import * as React from "react";
      export function useLearnerAccessTarget() {
        return { ref: React.useRef(null), isHighlighted: false };
      }
    `,
    "@/components/learner/access/WordPredictionBar": `
      export function WordPredictionBar() { return null; }
    `,
    "@/lib/cn": `
      export function cn(...parts) { return parts.filter(Boolean).join(" "); }
    `,
    "@/lib/api": `
      async function postJson(url, body) {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body ?? {}),
        });
        const data = await res.json().catch(() => null);
        return res.ok ? { status: "success", data } : { status: "error", data };
      }
      export function createScratchPadSession(learnerId, body) {
        return postJson("/api/learn/scratch-pad/sessions", { learnerId, ...body });
      }
      export function autosaveScratchPad(sessionId, payload) {
        return postJson("/api/learn/scratch-pad/sessions/" + encodeURIComponent(sessionId) + "/autosave", payload);
      }
      export function submitScratchPad(sessionId) {
        return postJson("/api/learn/scratch-pad/sessions/" + encodeURIComponent(sessionId) + "/submit", {});
      }
      export function confirmScratchPadRecognition(sessionId, recognitionId, opts) {
        return postJson(
          "/api/learn/scratch-pad/sessions/" + encodeURIComponent(sessionId) + "/recognitions/" + encodeURIComponent(recognitionId) + "/confirm",
          opts ?? {},
        );
      }
    `,
    "lucide-react": `
      import * as React from "react";
      export function X(props) { return React.createElement("span", props, "x"); }
    `,
  };

  const entrySource = `
    import * as React from "react";
    import { createRoot } from "react-dom/client";
    import { ScratchpadOverlay } from "${path.join(REPO_ROOT, "apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx")}";

    function App() {
      const params = new URLSearchParams(window.location.search);
      const workMode = params.get("mode") || "show_work";
      const turnInEnabled = params.get("enabled") !== "0";
      const stepId = params.get("stepId") || "step-show-work-1";
      const sessionId = params.get("sessionId") || "ls-handwriting-1";
      const learnerId = params.get("learnerId") || "learner-1";
      const [feedback, setFeedback] = React.useState(null);

      const handleTurnIn = async (payload) => {
        const res = await fetch("/api/learning/lesson-shell/sessions/" + encodeURIComponent(sessionId) + "/answer", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            stepId,
            answer: payload.text,
            inputMode: payload.inputMode,
            workMode: payload.workMode,
            scratchPadSessionId: payload.scratchPadSessionId ?? null,
            scratchPad: payload.scratchPadReceipt ?? null,
          }),
        });
        const data = await res.json().catch(() => null);
        if (data && data.verdict) {
          setFeedback({
            verdict: data.verdict,
            support: data.support || "independent",
            message: data.message || "Great reasoning!",
            scratchPadSessionId: data.scratchPadSessionId || payload.scratchPadSessionId || "sp-session-1",
          });
        }
      };

      return React.createElement(ScratchpadOverlay, {
        sessionId,
        learnerId,
        stepId,
        workMode,
        turnInEnabled,
        feedback,
        reducedMotion: true,
        contextText: "Solve 3/4 + 1/4 and show your work.",
        onTurnIn: handleTurnIn,
        onClose: () => {},
      });
    }

    const root = document.getElementById("root");
    if (root) createRoot(root).render(React.createElement(App));
  `;

  const result = await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: path.join(REPO_ROOT, "apps/web"),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: ["chrome120"],
    jsx: "automatic",
    define: {
      "process.env.NODE_ENV": '"test"',
    },
    plugins: [
      {
        name: "handwriting-harness-resolver",
        setup(build: {
          onResolve: (
            opts: { filter: RegExp },
            cb: (args: { path: string; importer: string }) => Record<string, unknown> | null | undefined,
          ) => void;
          onLoad: (
            opts: { filter: RegExp; namespace?: string },
            cb: (args: { path: string }) => { contents: string; loader: string; resolveDir: string },
          ) => void;
        }) {
          build.onResolve({ filter: /.*/ }, (args) => {
            if (args.path in virtualModules) {
              return { path: args.path, namespace: "virtual-shim" };
            }
            if (args.path === "@aivo/learner-ui") {
              return { path: path.join(REPO_ROOT, "packages/learner-ui/src/CanvasInk.tsx") };
            }
            if (args.path === "@aivo/scratch-pad") {
              return { path: path.join(REPO_ROOT, "packages/scratch-pad/src/index.ts") };
            }
            if (args.path === "./identity" && args.importer.includes("ScratchpadOverlay.tsx")) {
              return { path: path.join(REPO_ROOT, "apps/web/src/components/learner/lesson-shell/identity.ts") };
            }
            if (args.path === "react" || args.path.startsWith("react/") || args.path === "react-dom" || args.path.startsWith("react-dom/")) {
              return { path: webRequire.resolve(args.path) };
            }
            return null;
          });
          build.onLoad({ filter: /.*/, namespace: "virtual-shim" }, (args) => ({
            contents: virtualModules[args.path]!,
            loader: "tsx",
            resolveDir: path.join(REPO_ROOT, "apps/web"),
          }));
        },
      },
    ],
  });

  cachedBundle = result.outputFiles?.[0]?.text ?? "";
  return cachedBundle;
}

const HARNESS_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Handwriting Pad Test Harness</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, sans-serif; background: #f9f8fe; color: #28233f; }
      .fixed { position: fixed; }
      .inset-0 { inset: 0; }
      .grid { display: grid; }
      .place-items-center { place-items: center; }
      .relative { position: relative; }
      .absolute { position: absolute; }
      .flex { display: flex; }
      .flex-wrap { flex-wrap: wrap; }
      .items-center { align-items: center; }
      .justify-between { justify-content: space-between; }
      .gap-2 { gap: 8px; }
      .gap-3 { gap: 12px; }
      .p-3 { padding: 12px; }
      .p-4 { padding: 16px; }
      .mb-2 { margin-bottom: 8px; }
      .mb-3 { margin-bottom: 12px; }
      .mt-2 { margin-top: 8px; }
      .mt-3 { margin-top: 12px; }
      .w-full { width: 100%; }
      .overflow-y-auto { overflow-y: auto; }
      [class*="max-h-[92vh]"] { max-height: 92vh; }
      [class*="w-[min(780px,94vw)]"] { width: min(780px, 94vw); background: #fff; border-radius: 16px; }
      svg[data-testid="turnin-canvas"] { display: block; width: 100%; background: #ffffff; border: 1px solid #d4d0e0; touch-action: none; }
      button { cursor: pointer; padding: 8px 14px; border-radius: 999px; border: 1px solid #d4d0e0; background: #fff; }
      button:disabled { opacity: 0.5; cursor: not-allowed; }
      input { display: block; width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid #999; border-radius: 8px; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script src="/bundle.js"></script>
  </body>
</html>`;

export interface HarnessServer {
  baseURL: string;
  close(): Promise<void>;
}

/**
 * Starts a loopback-only HTTP server serving the real ScratchpadOverlay +
 * CanvasInk bundle for hermetic Playwright CDP pen/touch tests.
 */
export async function startHandwritingHarness(): Promise<HarnessServer> {
  const bundle = await buildHarnessBundle();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/bundle.js") {
      res.writeHead(200, { "content-type": "application/javascript; charset=utf-8" });
      res.end(bundle);
      return;
    }
    if (url.pathname === "/harness" || url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(HARNESS_HTML);
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Harness server failed to bind to loopback port");
  }
  return {
    baseURL: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}
