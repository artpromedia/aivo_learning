/**
 * Release-manifest surfaces for scripts/e2e/staging-release-verify.mjs (DV-4,
 * E2E-03). The surfaces come from the release manifest's `images` (what was
 * built and deployed for the candidate) joined with ci/components.json (kind,
 * health path, port, k8s deployment) — never a hard-coded service list.
 *
 * URL resolution, first match wins:
 *   1. SURFACE_URLS        JSON { "<component>": "<full health URL>" }.
 *   2. webapp              app host (APP_HOSTS JSON overrides
 *                          STAGING_APP_HOSTS; BASE, when given, is web-learner)
 *                          + the component's health path.
 *   3. node/python service SERVICE_URL_TEMPLATE, default the in-cluster
 *                          ClusterIP form smoke-all.sh uses:
 *                          http://{k8sDeployment}.{namespace}.svc.cluster.local:{port}{health}
 *
 * Components with no health endpoint (mobile store builds, ops images) are
 * listed as `notHttp` and verified by manifest digest, not here.
 *
 * Production is refused: ENVIRONMENT=production, the production namespace, or
 * any surface URL whose host is a production ingress host in components.json.
 */
export const STAGING_APP_HOSTS = Object.freeze({
  "web-learner": "https://staging.aivolearning.com",
  "web-platform-admin": "https://admin.staging.aivolearning.com",
  "web-help-center": "https://help.staging.aivolearning.com",
  "web-shop": "https://shop-staging.aivolearning.com",
});

/** Surface names the device certification pins (verify-e2e-certification.mjs). */
const SURFACE_ALIASES = Object.freeze({ "web-learner": "web" });

export class ReleaseSurfaceRefused extends Error {}

function parseJsonMap(raw, what) {
  if (!raw || !raw.trim()) return {};
  let v;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new Error(`${what} is not valid JSON`);
  }
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error(`${what} must be a JSON object`);
  return v;
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * @param {{ manifest: any, components: any, env?: Record<string,string|undefined>, base?: string }} input
 * @returns {{ environment: string, namespace: string, surfaces: {name:string, component:string, kind:string, required:boolean, url:string}[], notHttp: {component:string, kind:string}[] }}
 */
export function resolveReleaseSurfaces({ manifest, components, env = {}, base = "" }) {
  const environment = String(env.ENVIRONMENT || "staging").trim().toLowerCase();
  if (environment === "production") throw new ReleaseSurfaceRefused("ENVIRONMENT=production: candidate verification is staging-only");
  const namespace = components?.environments?.[environment]?.namespace;
  if (!namespace) throw new Error(`components.json has no environments.${environment}.namespace`);
  if (namespace === components?.environments?.production?.namespace) {
    throw new ReleaseSurfaceRefused(`namespace ${namespace} is production's`);
  }
  const images = manifest?.images;
  if (!images || typeof images !== "object" || Array.isArray(images) || Object.keys(images).length === 0) {
    throw new Error("release manifest has no `images`");
  }
  const byName = new Map((components?.components ?? []).map((c) => [c.name, c]));
  const overrides = parseJsonMap(env.SURFACE_URLS, "SURFACE_URLS");
  const appHosts = { ...STAGING_APP_HOSTS, ...(base ? { "web-learner": base } : {}), ...parseJsonMap(env.APP_HOSTS, "APP_HOSTS") };
  const template = env.SERVICE_URL_TEMPLATE || "http://{k8sDeployment}.{namespace}.svc.cluster.local:{port}{health}";
  const productionHosts = new Set(
    [
      ...Object.keys(components?.hostRouting ?? {}),
      ...(components?.components ?? []).map((c) => c.ingressHost).filter(Boolean),
    ].map((h) => String(h).toLowerCase()),
  );

  const surfaces = [];
  const notHttp = [];
  for (const name of Object.keys(images).sort()) {
    const c = byName.get(name);
    if (!c) throw new Error(`release manifest image ${name} is not a component in ci/components.json`);
    if (!c.health) {
      notHttp.push({ component: name, kind: c.kind });
      continue;
    }
    let url = overrides[name];
    if (!url && c.kind === "webapp") {
      const host = appHosts[name];
      if (!host) throw new Error(`no staging host for webapp ${name}: set APP_HOSTS or SURFACE_URLS`);
      url = `${String(host).replace(/\/+$/, "")}${c.health}`;
    }
    if (!url) {
      url = fill(template, { name, k8sDeployment: c.k8sDeployment || name, namespace, port: c.port, health: c.health });
    }
    const host = hostOf(url);
    if (!host) throw new Error(`surface ${name} resolved to an invalid URL: ${url}`);
    if (productionHosts.has(host)) throw new ReleaseSurfaceRefused(`surface ${name} resolves to production host ${host}`);
    surfaces.push({ name: SURFACE_ALIASES[name] ?? name, component: name, kind: c.kind, required: c.required === true, url });
  }
  return { environment, namespace, surfaces, notHttp };
}
