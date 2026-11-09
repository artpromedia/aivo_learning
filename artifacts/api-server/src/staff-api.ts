import { Router } from "express";
import { Readable } from "node:stream";
import { NextRequest } from "./compat/server";
import { requestContext } from "./compat/request-context";
import { staffRoutes } from "./staff-routes";
import { ALLOWED_HOSTS, CF_ACCESS } from "../staff/lib/env";
import { isHostAllowed } from "../staff/lib/host";
import { verifyCfAccess, CF_ACCESS_HEADER } from "../staff/lib/cf-access";
import * as session from "../staff/lib/auth/session";
import * as platformReads from "../staff/lib/platform-api/server";
import * as consoleAuth from "../staff/lib/auth/console";
import { platformSsoConfigured } from "../staff/lib/auth/sso";
import { readMfaChallengeMethod } from "../staff/lib/auth/mfa-method";
import * as intel from "../staff/lib/platform-api/intel";
import * as tutorOps from "../staff/lib/platform-api/tutor-ops";
import * as tutorEvidence from "../staff/lib/platform-api/tutor-release-evidence-server";
import * as contentLifecycle from "../staff/lib/platform-api/content-lifecycle-server";
import * as dependencies from "../staff/lib/platform-api/d05-dependencies-server";
import * as complianceEvidence from "../staff/lib/platform-api/compliance-evidence-server";
import * as curriculumOps from "../staff/lib/platform-api/curriculum-ops";
import * as adaptiveIntel from "../staff/lib/adaptive-intel/readers";
import * as dashboard from "../staff/lib/dashboard/build-dashboard";
import * as generationHealth from "../staff/lib/generation-health/server";
import * as serveMode from "../staff/lib/serve-mode/server";
import * as datasetReleases from "../staff/app/platform/intel/datasets/release-families-read";
import * as evaluationRegistry from "../staff/app/platform/intel/evals/registry-read";

const router = Router();
const base = "/control-plane";
const production = process.env.NODE_ENV === "production";
const readerModules: Record<string, { exports: any; names?: string[] }> = {
  "platform-api/server": { exports: platformReads },
  "platform-api/intel": { exports: intel },
  "platform-api/tutor-ops": { exports: tutorOps },
  "platform-api/tutor-release-evidence-server": { exports: tutorEvidence },
  "platform-api/content-lifecycle-server": { exports: contentLifecycle },
  "platform-api/d05-dependencies-server": { exports: dependencies },
  "platform-api/compliance-evidence-server": { exports: complianceEvidence },
  "platform-api/curriculum-ops": { exports: curriculumOps },
  "adaptive-intel/readers": { exports: adaptiveIntel },
  "generation-health/server": { exports: generationHealth },
  "serve-mode/server": { exports: serveMode },
  "app/platform/intel/datasets/release-families-read": { exports: datasetReleases },
  "app/platform/intel/evals/registry-read": { exports: evaluationRegistry },
};
function safeSession(value: any): any {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(safeSession);
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/token|secret|password|challenge|cookie/i.test(key))
    .map(([key, item]) => [key, safeSession(item)]));
}
router.use(async (req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (production) {
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  }
  const localHosts = ["localhost", "127.0.0.1", "localhost:80", "127.0.0.1:80", "localhost:8080", "127.0.0.1:8080", process.env.REPLIT_DEV_DOMAIN].filter(Boolean) as string[];
  const allowed = production ? ALLOWED_HOSTS : [...ALLOWED_HOSTS, ...localHosts];
  if (!isHostAllowed(req.get("host") ?? "", allowed)) {
    res.status(404).end("Not Found"); return;
  }
  if (CF_ACCESS.enforce) {
    const verdict = await verifyCfAccess(req.get(CF_ACCESS_HEADER) ?? null);
    if (!verdict.ok) { res.status(404).end("Not Found"); return; }
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.get("origin");
    const host = req.get("host");
    let sameOrigin = false;
    try { sameOrigin = Boolean(origin && host && new URL(origin).host === host); } catch {}
    if (!sameOrigin) {
      res.status(403).json({ error: { code: "CROSS_ORIGIN_DENIED", message: "A same-origin request is required." } }); return;
    }
  }
  next();
});

function fetchRequest(req: any) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value) headers.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return new NextRequest(`${req.protocol}://${req.get("host")}/api${req.url}`, {
    headers, method: req.method,
    ...(!["GET", "HEAD"].includes(req.method) && req.body?.length ? { body: req.body } : {}),
  });
}
function forwardCookies(res: any, cookies: string[]) {
  if (cookies.length) res.setHeader("set-cookie", cookies.map(cookie =>
    production ? cookie : cookie.replace(/Path=\/(?=;|$)/i, `Path=${base}/`)));
}
router.post("/_loaders", async (req, res) => {
  const request = fetchRequest(req);
  const outgoingCookies: string[] = [];
  try {
    const input = JSON.parse(req.body?.toString() || "{}");
    if (!Array.isArray(input.args) || input.args.length > 8) {
      res.status(400).json({ error: { code: "INVALID_LOADER", message: "Invalid loader arguments." } }); return;
    }
    const result = await requestContext.run({ request, outgoingCookies }, async () => {
      if (input.module === "auth/sso" && input.name === "platformSsoConfigured") return Boolean(platformSsoConfigured());
      if (input.module === "auth/mfa-method" && input.name === "readMfaChallengeMethod") return readMfaChallengeMethod();
      if (input.module === "auth/session" && ["getCurrentPlatformUser", "readPlatformSession", "requirePlatform"].includes(input.name)) {
        return safeSession(await (session as any)[input.name](...input.args));
      }
      if (input.module === "auth/console" && ["requirePlatformView", "requireConsole"].includes(input.name)) {
        return safeSession(await (consoleAuth as any)[input.name](...input.args));
      }
      await session.requirePlatform();
      if (input.module === "dashboard/build-dashboard" && input.name === "buildDashboard") {
        return dashboard.buildDashboard(await consoleAuth.requirePlatformView(), input.args[1]);
      }
      if (input.module === "platform-api/server" && input.name === "svcJsonMeta" &&
          input.args[0] === "model-serving" &&
          /^\/api\/model-serving\/model-program\/status\/campaigns\/[A-Za-z0-9_-]+$/.test(input.args[1])) {
        return platformReads.svcJsonMeta(input.args[0], input.args[1]);
      }
      const module = Object.hasOwn(readerModules, input.module) ? readerModules[input.module] : null;
      if (!module || !/^(get|read)[A-Z]/.test(input.name) || !Object.hasOwn(module.exports, input.name) || typeof module.exports[input.name] !== "function") {
        throw Object.assign(new Error("Unknown loader."), { status: 404 });
      }
      return module.exports[input.name](...input.args);
    });
    forwardCookies(res, outgoingCookies);
    res.json({ result });
  } catch (error: any) {
    if (error.location) { res.json({ redirect: error.location }); return; }
    if (error.status === 404) { res.status(404).json({ notFound: true }); return; }
    req.log.error({ loader: "staff", err: error }, "Staff loader failed");
    res.status(error.status || 503).json({ error: { code: "STAFF_LOADER_FAILED", message: "The staff source is unavailable." } });
  }
});
for (const route of staffRoutes) {
  router.all(route.pattern, async (req, res) => {
    try {
      const module: any = await route.load();
      const handler = module[req.method];
      if (!handler) { res.status(405).end(); return; }
      const request = fetchRequest(req);
      const outgoingCookies: string[] = [];
      const params = Object.fromEntries(Object.entries(req.params).map(([key, value]) =>
        [key, route.catchalls.includes(key) ? (Array.isArray(value) ? value : String(value).split("/")) : value]));
      const response = await requestContext.run({ request, outgoingCookies },
        () => handler(request, { params: Promise.resolve(params) }));
      res.status(response.status);
      response.headers.forEach((value: string, key: string) => {
        if (key === "set-cookie") return;
        if (key === "location" && value.startsWith("/") && !value.startsWith(base)) value = base + value;
        res.setHeader(key, value);
      });
      forwardCookies(res, [...response.headers.getSetCookie(), ...outgoingCookies]);
      if (response.body) Readable.fromWeb(response.body as any).pipe(res);
      else res.end();
    } catch (error: any) {
      if (error.location) { res.redirect(base + error.location); return; }
      req.log.error({ route: route.pattern, err: error }, "Staff API failed");
      res.status(503).json({ error: { code: "STAFF_SERVICE_UNAVAILABLE", message: "The staff service is unavailable." } });
    }
  });
}
export default router;
