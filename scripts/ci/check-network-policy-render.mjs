#!/usr/bin/env node
/**
 * check-network-policy-render.mjs  (pnpm ci:network-policy-render)
 *
 * CC-09 / CC-10 — the model plane's NetworkPolicy and workload security
 * posture, proven on the RENDERED deploy set (never on source files alone):
 *
 *   kustomize  infra/k8s/overlays/model-serving/{staging,production}
 *              (the inference plane: replicas, cache synchronizer, policies)
 *   helm       infra/helm/aivo-service + values-<env>.yaml
 *              + values-<env>-model-serving-svc.yaml   (the gateway)
 *   files      infra/k8s/model-serving/conformance/*.yaml (live allow/deny job)
 *
 * Semantic assertions (each a finding code, all P0, gate fails on any):
 *
 *   NETPOL-DEFAULT-DENY-MISSING   plane namespace lacks the empty-selector
 *                                 Ingress+Egress default-deny policy.
 *   NETPOL-NAMESPACE-MISMATCH     a rendered object is not in the overlay's namespace.
 *   NETPOL-SELECTOR-ORPHAN        a policy podSelector matches no rendered pod
 *                                 template (selectors MUST match real pods).
 *   NETPOL-POD-UNCOVERED          a pod template with no explicit egress policy,
 *                                 or an inference pod with no ingress policy.
 *   NETPOL-IPBLOCK                any ipBlock in the plane / gateway policies
 *                                 (hosted providers live behind public CIDRs),
 *                                 except ONE gateway rule to an inventoried
 *                                 external Postgres host (/32, TCP 5432 only).
 *   NETPOL-OPEN-RULE              an allow-all rule (no peers, or an empty
 *                                 namespaceSelector/podSelector peer).
 *   NETPOL-RUNTIME-INGRESS-SHAPE  inference ingress is not exactly {gateway ns +
 *                                 model-serving-svc pods :9090, scraper ns +
 *                                 prometheus :9090}; raw port 8000 anywhere.
 *   NETPOL-RUNTIME-EGRESS-SHAPE   inference egress is not exactly {kube-dns :53,
 *                                 otel-collector :<OTLP port>}.
 *   NETPOL-MONITORING-NAMESPACE-MISMATCH
 *                                 a prometheus scrape peer names a namespace other
 *                                 than the one EVERY PrometheusRule in
 *                                 infra/prometheus/*.yaml is addressed to (where
 *                                 the operator stack lives), or an otel-collector
 *                                 peer names a namespace/port other than the host
 *                                 of OTEL_EXPORTER_OTLP_ENDPOINT in values-<env>.yaml
 *                                 — both are REPO FACTS, not assumptions; a wrong
 *                                 namespace silently drops the scrape / the export
 *                                 (fail closed but invisible).
 *   NETPOL-SYNC-EGRESS-SHAPE      synchronizer egress is not exactly {kube-dns :53,
 *                                 minio :9000} (object store by selector, not CIDR).
 *   NETPOL-SYNC-ENDPOINT-MISMATCH the synchronizer CronJob's --endpoint-url (env
 *                                 $(VAR) resolved through the rendered ConfigMaps)
 *                                 is missing (boto3 would default to the PUBLIC
 *                                 AWS S3 endpoint the policy denies), is not an
 *                                 in-cluster Service in a namespace the policy
 *                                 allows, or uses a port the policy does not open;
 *                                 the conformance job's cache-sync probe must list
 *                                 the same host:port as allowed-if-present.
 *   NETPOL-GATEWAY-MISSING        the Helm release renders no policy selecting
 *                                 the gateway Deployment's pods, or it is not
 *                                 default-deny in both directions.
 *   NETPOL-GATEWAY-SHAPE          gateway ingress is not exactly the CLOSED caller
 *                                 set (GATEWAY_CALLERS: ai-svc, web-platform-admin,
 *                                 aivo-ml/training-campaign-runner) + prometheus on
 *                                 the http port — a missing OR an extra caller;
 *                                 egress lacks DNS / the plane runtimes / uses 8000.
 *   NETPOL-CALLER-MISMATCH        a caller peer does not match the caller's REAL
 *                                 rendered pod labels/namespace (ai-svc: Helm
 *                                 values-<env>-ai-svc.yaml; web-platform-admin:
 *                                 kustomize infra/k8s/web/platform-admin/overlays/
 *                                 <env>; training runner: infra/k8s/
 *                                 training-campaign-job.yaml), or a caller render
 *                                 carries no pod template at all.
 *   NETPOL-CROSS-PATH-MISMATCH    the plane's "from gateway" peer does not match
 *                                 the Helm-rendered gateway pod labels/namespace,
 *                                 or the gateway's "to runtime" peer does not
 *                                 match the kustomize-rendered inference pod
 *                                 labels/namespace (the two deploy paths drift).
 *   NETPOL-HOSTED-PROVIDER-REF    a policy names a hosted-provider host/FQDN
 *                                 (denylist read from model-serving-svc egress.py).
 *   NETPOL-CONFORMANCE-PROBE-DRIFT the Helm test pod's probe differs from the
 *                                 kustomize conformance ConfigMap's probe.py.
 *   SEC-*                         workload security fields on every rendered pod
 *                                 template (see scanWorkloadSecurity).
 *   RENDER-TOOL-MISSING           kustomize/helm unavailable — the gate cannot
 *                                 prove anything and fails closed.
 *
 * YAML: no dependency is available to these scripts, so a strict SUBSET parser
 * (block + flow style, anchors/aliases, literal/folded scalars) lives here and
 * THROWS on anything outside the subset — a mis-parse must never pass. The
 * self-test cross-checks it against PyYAML on the real renders when python3
 * + yaml are present, and reports (never hides) when it cannot.
 *
 * SELF-TEST (mutation-proof, house pattern): planted violations must be
 * detected and a clean control must stay clean, or the gate fails closed.
 *
 * Output: .sweep/findings-network-policy-render.json (house shape).
 * Exit: 1 on any finding, else 0.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT_NAME = "check-network-policy-render";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-network-policy-render.json");
const CHART = path.join(ROOT, "infra", "helm", "aivo-service");
const PLANE_BASE = path.join(ROOT, "infra", "k8s", "model-serving");
const PLANE_OVERLAYS = path.join(ROOT, "infra", "k8s", "overlays", "model-serving");
const CONFORMANCE_JOB = path.join(PLANE_BASE, "conformance", "netpol-conformance-job.yaml");
const EGRESS_PY = path.join(
  ROOT,
  "services",
  "model-serving-svc",
  "src",
  "model_serving_svc",
  "egress.py",
);
const COMPONENTS = path.join(ROOT, "ci", "components.json");
const SERVER_INVENTORY = path.join(ROOT, "docs", "devops", "server-inventory.json");
const DUMMY_DIGEST = "sha256:" + "0".repeat(64);

export const GATEWAY_SERVICE = "model-serving-svc";
export const GATEWAY_PORT = 3000;
/**
 * The CLOSED set of application identities that may call the gateway on
 * GATEWAY_PORT — derived from the code that reads a gateway URL (`reads` in
 * `readsIn`), never from the values files. Every entry MUST be admitted by the
 * gateway policy and every ingress peer MUST be one of these (or the monitoring
 * scraper). `namespace: null` = same namespace as the gateway (a peer without
 * namespaceSelector). `render` says how the caller's REAL pods are obtained for
 * the label/namespace cross-check (NETPOL-CALLER-MISMATCH). Adding a caller =
 * editing this list AND both values-<env>-model-serving-svc.yaml files,
 * reviewed together — the gate fails on either side drifting.
 */
export const GATEWAY_CALLERS = Object.freeze([
  Object.freeze({
    name: "ai-svc",
    namespace: null,
    reads: "AIVO_MODEL_GATEWAY_URL",
    readsIn: "services/ai-svc/src/ai_svc/services/self_hosted_route.py",
    render: Object.freeze({ kind: "helm", service: "ai-svc" }),
  }),
  Object.freeze({
    name: "web-platform-admin",
    namespace: null,
    reads: "MODEL_SERVING_SVC_URL",
    readsIn: "apps/platform-admin/src/lib/platform-api/service-registry.ts",
    render: Object.freeze({ kind: "kustomize", dir: "infra/k8s/web/platform-admin/overlays/<env>" }),
  }),
  Object.freeze({
    name: "training-campaign-runner",
    namespace: "aivo-ml",
    reads: "AIVO_MODEL_PROGRAM_URL",
    readsIn: "ml/src/aivo_ml/campaign.py",
    render: Object.freeze({ kind: "file", file: "infra/k8s/training-campaign-job.yaml" }),
  }),
]);
export const GATEWAY_CALLER_NAMES = GATEWAY_CALLERS.map((c) => c.name);

/** Which caller (if any) an ingress peer admits — name label + namespace shape must both agree. */
export function callerOfPeer(peer) {
  const nameLabel = peer?.podSelector?.matchLabels?.["app.kubernetes.io/name"];
  if (!nameLabel) return null;
  const c = GATEWAY_CALLERS.find((x) => x.name === nameLabel);
  if (!c) return null;
  if (c.namespace === null) return peer.namespaceSelector === undefined ? c : null;
  return nsName(peer) === c.namespace ? c : null;
}

export function describeCallerRender(caller, env) {
  const r = caller.render;
  if (r.kind === "helm") return `infra/helm/aivo-service/values-${env}-${r.service}.yaml`;
  if (r.kind === "kustomize") return r.dir.replace("<env>", env);
  return r.file;
}
export const RUNTIME_NAME_LABEL = "aivo-ali-inference";
export const SYNC_NAME_LABEL = "aivo-model-cache-sync";
export const PROXY_PORT = 9090;
export const RAW_RUNTIME_PORT = 8000;
export const PLANE_NAMESPACES = { staging: "aivo-model-serving-staging", production: "aivo-model-serving" };
export const PROMETHEUS_LABEL = "prometheus";
export const OTEL_COLLECTOR_LABEL = "otel-collector";
const PROMETHEUS_RULES_DIR = path.join(ROOT, "infra", "prometheus");

/**
 * The scraper's namespace from a set of parsed rule files: the ONE namespace
 * every namespaced PrometheusRule is addressed to (the operator loads rules
 * only from namespaces it watches, so that is where the stack lives). Fails
 * closed on zero or conflicting namespaces; a rule without a namespace states
 * no fact and is ignored.
 */
export function prometheusNamespaceOf(entries) {
  const seen = new Map();
  for (const { file, docs } of entries) {
    for (const d of docs) {
      if (d?.kind !== "PrometheusRule") continue;
      const ns = d.metadata?.namespace;
      if (typeof ns !== "string" || !ns) continue;
      seen.set(ns, [...(seen.get(ns) ?? []), file]);
    }
  }
  if (seen.size === 0) throw new Error("no namespaced PrometheusRule found — the scraper namespace cannot be derived");
  if (seen.size > 1) throw new Error(`PrometheusRule namespaces disagree: ${[...seen].map(([ns, files]) => `${ns} (${files.join(", ")})`).join("; ")}`);
  const [[namespace, files]] = [...seen];
  return { namespace, sources: files };
}

/** The scraper namespace as a REPO FACT read from infra/prometheus/*.yaml. */
export function resolvePrometheusNamespace(dir = PROMETHEUS_RULES_DIR) {
  const entries = fs
    .readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .map((f) => ({ file: path.relative(ROOT, path.join(dir, f)), docs: parseYamlDocuments(fs.readFileSync(path.join(dir, f), "utf8")) }));
  return prometheusNamespaceOf(entries);
}

const OTEL_HOST_RE = /^([a-z0-9-]+)\.([a-z0-9-]+)(?:\.svc(?:\.cluster\.local)?)?$/;

/** The OTel collector's service/namespace/port from an OTLP endpoint value (`http://otel-collector.<ns>[.svc[.cluster.local]]:<port>`). */
export function otelEndpointOf(raw, source) {
  if (typeof raw !== "string" || !raw) throw new Error(`${source}: OTEL_EXPORTER_OTLP_ENDPOINT missing — the collector namespace cannot be derived`);
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${source}: OTEL_EXPORTER_OTLP_ENDPOINT ${JSON.stringify(raw)} is not a URL`);
  }
  const m = url.hostname.toLowerCase().match(OTEL_HOST_RE);
  if (!m) throw new Error(`${source}: OTEL_EXPORTER_OTLP_ENDPOINT host ${url.hostname} is not an in-cluster <svc>.<ns>[.svc.cluster.local] name`);
  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  return { service: m[1], namespace: m[2], port, source };
}

/** The collector namespace/port as a REPO FACT read from values-<env>.yaml. */
export function resolveOtelEndpoint(env, chart = CHART) {
  const file = path.join(chart, `values-${env}.yaml`);
  const [values] = parseYamlDocuments(fs.readFileSync(file, "utf8"));
  return otelEndpointOf(values?.env?.OTEL_EXPORTER_OTLP_ENDPOINT, `${path.relative(ROOT, file)} env.OTEL_EXPORTER_OTLP_ENDPOINT`);
}

/** Both telemetry facts for an environment, as the analyzers consume them. */
export function resolveMonitoringFacts(env) {
  const prom = resolvePrometheusNamespace();
  const otel = resolveOtelEndpoint(env);
  return {
    prometheusNamespace: prom.namespace,
    prometheusSources: prom.sources,
    otelNamespace: otel.namespace,
    otelPort: otel.port,
    otelSource: otel.source,
  };
}
/** Fixture facts for unit tests / the self-test (mirror the repo: scraper in aivo-monitoring, collector in monitoring). */
export const DEFAULT_MONITORING_FACTS = Object.freeze({ prometheusNamespace: "aivo-monitoring", otelNamespace: "monitoring", otelPort: 4317 });

/* ------------------------------------------------------------------------ */
/* YAML subset parser                                                        */
/* ------------------------------------------------------------------------ */

class YamlSubsetError extends Error {}

function stripComment(line) {
  // Remove a trailing comment that starts with '#' preceded by whitespace (or
  // at column 0) and is not inside quotes.
  let inS = false;
  let inD = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS && line[i - 1] !== "\\") inD = !inD;
    else if (c === "#" && !inS && !inD && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).replace(/\s+$/, "");
    }
  }
  return line.replace(/\s+$/, "");
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "{}") return {};
  if (s === "[]") return [];
  if (s[0] === '"') {
    if (s[s.length - 1] !== '"' || s.length < 2) throw new YamlSubsetError(`unterminated double-quoted scalar: ${s}`);
    return s
      .slice(1, -1)
      .replace(/\\(["\\/bfnrt]|u[0-9a-fA-F]{4})/g, (_, e) =>
        e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e === "b" ? "\b" : e === "f" ? "\f"
          : e[0] === "u" ? String.fromCharCode(parseInt(e.slice(1), 16)) : e,
      );
  }
  if (s[0] === "'") {
    if (s[s.length - 1] !== "'" || s.length < 2) throw new YamlSubsetError(`unterminated single-quoted scalar: ${s}`);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s[0] === "{" || s[0] === "[") return parseFlow(s);
  if (/^[-+]?(0|[1-9][0-9]*)$/.test(s)) return Number(s);
  if (/^[-+]?(0|[1-9][0-9]*)\.[0-9]+$/.test(s)) return Number(s);
  if (/^[&*]/.test(s)) throw new YamlSubsetError(`bare anchor/alias not supported as scalar: ${s}`);
  return s;
}

/** Flow-style `{ a: b, c: [d, e] }` / `["x", y]` — single line only. */
function parseFlow(text) {
  let i = 0;
  const peek = () => text[i];
  const skipWs = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  const readToken = (stops) => {
    skipWs();
    if (text[i] === '"' || text[i] === "'") {
      const q = text[i];
      let j = i + 1;
      while (j < text.length && (text[j] !== q || (q === "'" && text[j + 1] === "'") || (q === '"' && text[j - 1] === "\\"))) {
        if (q === "'" && text[j] === "'" && text[j + 1] === "'") j += 2;
        else j++;
      }
      if (j >= text.length) throw new YamlSubsetError(`unterminated quoted flow scalar in ${text}`);
      const tok = text.slice(i, j + 1);
      i = j + 1;
      return { quoted: parseScalar(tok) };
    }
    let j = i;
    let depth = 0;
    while (j < text.length) {
      const c = text[j];
      if (c === "{" || c === "[") depth++;
      else if ((c === "}" || c === "]") && depth > 0) depth--;
      else if (depth === 0 && stops.includes(c)) break;
      j++;
    }
    const tok = text.slice(i, j).trim();
    i = j;
    return { raw: tok };
  };
  const tokenKey = (tok) => (tok.quoted !== undefined ? String(tok.quoted) : tok.raw);
  const value = () => {
    skipWs();
    const c = peek();
    if (c === "{") {
      i++;
      const obj = {};
      skipWs();
      if (peek() === "}") {
        i++;
        return obj;
      }
      for (;;) {
        const key = tokenKey(readToken([":"]));
        if (peek() !== ":") throw new YamlSubsetError(`flow mapping key without ':' in ${text}`);
        i++;
        const v = value();
        obj[key] = v;
        skipWs();
        if (peek() === ",") {
          i++;
          continue;
        }
        if (peek() === "}") {
          i++;
          return obj;
        }
        throw new YamlSubsetError(`malformed flow mapping in ${text}`);
      }
    }
    if (c === "[") {
      i++;
      const arr = [];
      skipWs();
      if (peek() === "]") {
        i++;
        return arr;
      }
      for (;;) {
        arr.push(value());
        skipWs();
        if (peek() === ",") {
          i++;
          continue;
        }
        if (peek() === "]") {
          i++;
          return arr;
        }
        throw new YamlSubsetError(`malformed flow sequence in ${text}`);
      }
    }
    const tok = readToken([",", "}", "]"]);
    return tok.quoted !== undefined ? tok.quoted : parseScalar(tok.raw);
  };
  const result = value();
  skipWs();
  if (i !== text.length) throw new YamlSubsetError(`trailing characters after flow value: ${text}`);
  return result;
}

function deepClone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function parseDocument(rawLines) {
  const anchors = new Map();
  // Pre-compute indent + comment-stripped content, but keep raw lines for block scalars.
  const lines = rawLines.map((raw) => {
    const stripped = stripComment(raw);
    return { raw, text: stripped, indent: stripped.length ? stripped.match(/^ */)[0].length : -1 };
  });
  const isBlank = (i) => i >= lines.length || lines[i].text.trim() === "";
  const nextNonBlank = (i) => {
    while (i < lines.length && isBlank(i)) i++;
    return i;
  };

  function takeAnchor(rest) {
    const m = rest.match(/^&([A-Za-z0-9_-]+)\s*(.*)$/);
    return m ? { anchor: m[1], rest: m[2] } : { anchor: null, rest };
  }
  function withAnchor(anchor, value) {
    if (anchor) anchors.set(anchor, deepClone(value));
    return value;
  }
  function alias(rest) {
    const m = rest.match(/^\*([A-Za-z0-9_-]+)$/);
    if (!m) return undefined;
    if (!anchors.has(m[1])) throw new YamlSubsetError(`alias *${m[1]} before its anchor`);
    return deepClone(anchors.get(m[1]));
  }

  function parseBlockScalar(i, parentIndent, header) {
    const m = header.match(/^([|>])([+-]?)\s*$/);
    if (!m) throw new YamlSubsetError(`unsupported block scalar header: ${header}`);
    const literal = m[1] === "|";
    const chomp = m[2];
    const body = [];
    let j = i + 1;
    let contentIndent = -1;
    while (j < lines.length) {
      const rawLine = lines[j].raw;
      if (rawLine.trim() === "") {
        body.push("");
        j++;
        continue;
      }
      const ind = rawLine.match(/^ */)[0].length;
      if (ind <= parentIndent) break;
      if (contentIndent < 0) contentIndent = ind;
      if (ind < contentIndent) throw new YamlSubsetError(`block scalar line dedented below its content indent (line ${j + 1})`);
      body.push(rawLine.slice(contentIndent));
      j++;
    }
    // Trailing blank lines belong to chomping.
    let trailing = 0;
    while (body.length && body[body.length - 1] === "") {
      body.pop();
      trailing++;
    }
    let value;
    if (literal) value = body.join("\n");
    else {
      // Folded: lines joined by spaces; blank lines become newlines.
      value = "";
      for (let k = 0; k < body.length; k++) {
        if (body[k] === "") value += "\n";
        else value += (k > 0 && body[k - 1] !== "" ? " " : "") + body[k];
      }
    }
    if (chomp === "-") value = value.replace(/\n+$/, "");
    else if (chomp === "+") value += "\n".repeat(trailing + 1);
    else value += "\n";
    return [value, j];
  }

  function gatherContinuation(i, indent, first) {
    // A plain or double-quoted scalar may wrap onto following lines that are
    // indented deeper than the owning key / sequence marker (kustomize folds
    // long annotation values this way). Fold with single spaces.
    let text = first;
    let j = i + 1;
    while (j < lines.length && !isBlank(j) && lines[j].indent > indent) {
      text += " " + lines[j].text.trim();
      j++;
    }
    return [text, j];
  }

  function parseValueAfterKey(i, indent, rest) {
    // Returns [value, nextIndex] for the value of `key: <rest>` on line i.
    const { anchor, rest: r } = takeAnchor(rest);
    const al = alias(r);
    if (al !== undefined) return [withAnchor(anchor, al), i + 1];
    if (r === "") {
      const n = nextNonBlank(i + 1);
      if (n < lines.length) {
        const nl = lines[n];
        if (nl.indent > indent) {
          const [v, j] = parseNode(n, nl.indent);
          return [withAnchor(anchor, v), j];
        }
        if (nl.indent === indent && /^-(\s|$)/.test(nl.text.trim())) {
          const [v, j] = parseSequence(n, indent);
          return [withAnchor(anchor, v), j];
        }
      }
      return [withAnchor(anchor, null), i + 1];
    }
    if (/^[|>]/.test(r)) {
      const [v, j] = parseBlockScalar(i, indent, r);
      return [withAnchor(anchor, v), j];
    }
    if (/^[{\[]/.test(r)) return [withAnchor(anchor, parseScalar(r)), i + 1];
    const [joined, j] = gatherContinuation(i, indent, r);
    return [withAnchor(anchor, parseScalar(joined)), j];
  }

  function splitKey(text) {
    // key: rest — key may be quoted; the separator is ': ' or a trailing ':'.
    const t = text.trim();
    if (t[0] === '"' || t[0] === "'") {
      const q = t[0];
      const end = t.indexOf(q, 1);
      if (end < 0) throw new YamlSubsetError(`unterminated quoted key: ${t}`);
      const after = t.slice(end + 1);
      if (!/^:(\s|$)/.test(after)) throw new YamlSubsetError(`quoted key without ':' — ${t}`);
      return [parseScalar(t.slice(0, end + 1)), after.slice(1).trim()];
    }
    const m = t.match(/^([^\s"'#][^:]*?):(?:\s+(.*))?$/);
    if (!m) return null;
    return [m[1], (m[2] ?? "").trim()];
  }

  function parseMapping(i, indent) {
    const obj = {};
    let j = i;
    while (j < lines.length) {
      if (isBlank(j)) {
        j++;
        continue;
      }
      const l = lines[j];
      if (l.indent < indent) break;
      if (l.indent > indent) throw new YamlSubsetError(`unexpected indent at line ${j + 1}: ${l.raw}`);
      if (/^-(\s|$)/.test(l.text.trim())) break; // sequence at same indent ends mapping
      const kv = splitKey(l.text);
      if (!kv) throw new YamlSubsetError(`expected 'key: value' at line ${j + 1}: ${l.raw}`);
      const [key, rest] = kv;
      if (key === "<<") throw new YamlSubsetError("merge keys (<<) are outside the subset");
      const [v, n] = parseValueAfterKey(j, indent, rest);
      if (Object.prototype.hasOwnProperty.call(obj, key)) throw new YamlSubsetError(`duplicate key ${key} at line ${j + 1}`);
      obj[key] = v;
      j = n;
    }
    return [obj, j];
  }

  function parseSequence(i, indent) {
    const arr = [];
    let j = i;
    while (j < lines.length) {
      if (isBlank(j)) {
        j++;
        continue;
      }
      const l = lines[j];
      if (l.indent < indent) break;
      if (l.indent > indent) throw new YamlSubsetError(`unexpected indent in sequence at line ${j + 1}: ${l.raw}`);
      const t = l.text.trim();
      if (!/^-(\s|$)/.test(t)) break;
      const content = t.slice(1).trim();
      if (content === "") {
        const n = nextNonBlank(j + 1);
        if (n < lines.length && lines[n].indent > indent) {
          const [v, k] = parseNode(n, lines[n].indent);
          arr.push(v);
          j = k;
        } else {
          arr.push(null);
          j++;
        }
        continue;
      }
      const inner = indent + 2;
      const kv = splitKey(content);
      if (kv && !/^[&*|>]/.test(content) && !/^["'{\[]/.test(content)) {
        // Inline mapping item: re-home this line at `inner` and parse a mapping.
        const saved = lines[j];
        lines[j] = { raw: " ".repeat(inner) + content, text: " ".repeat(inner) + content, indent: inner };
        const [v, k] = parseMapping(j, inner);
        lines[j] = saved;
        arr.push(v);
        j = k;
        continue;
      }
      const { anchor, rest } = takeAnchor(content);
      const al = alias(rest);
      if (al !== undefined) arr.push(withAnchor(anchor, al));
      else if (/^[|>]/.test(rest)) {
        const [v, k] = parseBlockScalar(j, indent, rest);
        arr.push(withAnchor(anchor, v));
        j = k;
        continue;
      } else if (/^[{\[]/.test(rest)) arr.push(withAnchor(anchor, parseScalar(rest)));
      else {
        const [joined, k] = gatherContinuation(j, indent, rest);
        arr.push(withAnchor(anchor, parseScalar(joined)));
        j = k;
        continue;
      }
      j++;
    }
    return [arr, j];
  }

  function parseNode(i, indent) {
    const t = lines[i].text.trim();
    if (/^-(\s|$)/.test(t)) return parseSequence(i, indent);
    if (splitKey(t)) return parseMapping(i, indent);
    // Bare scalar document.
    return [parseScalar(t), i + 1];
  }

  const start = nextNonBlank(0);
  if (start >= lines.length) return null;
  const [value, end] = parseNode(start, lines[start].indent);
  const rest = nextNonBlank(end);
  if (rest < lines.length) throw new YamlSubsetError(`trailing content at line ${rest + 1}: ${lines[rest].raw}`);
  return value;
}

/** Parse a multi-document YAML stream (subset). Throws YamlSubsetError. */
export function parseYamlDocuments(text) {
  const docs = [];
  let current = [];
  const flush = () => {
    const v = parseDocument(current);
    if (v !== null && v !== undefined) docs.push(v);
    current = [];
  };
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^---(\s.*)?$/.test(raw)) {
      flush();
      continue;
    }
    if (/^\.\.\.\s*$/.test(raw)) continue;
    if (/^%/.test(raw)) throw new YamlSubsetError("YAML directives are outside the subset");
    current.push(raw);
  }
  flush();
  return docs;
}

/* ------------------------------------------------------------------------ */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------ */

const finding = (file, rule, message) => ({ severity: "P0", file, rule, message });

function podTemplates(docs) {
  const out = [];
  for (const d of docs) {
    if (!d || typeof d !== "object") continue;
    const kind = d.kind;
    const name = d.metadata?.name ?? "?";
    const ns = d.metadata?.namespace ?? null;
    let tpl = null;
    if (kind === "Deployment" || kind === "StatefulSet" || kind === "DaemonSet" || kind === "ReplicaSet" || kind === "Job") {
      tpl = d.spec?.template;
    } else if (kind === "CronJob") {
      tpl = d.spec?.jobTemplate?.spec?.template;
    } else if (kind === "Pod") {
      tpl = { metadata: d.metadata, spec: d.spec };
    }
    if (tpl) out.push({ kind, name, namespace: ns, labels: tpl.metadata?.labels ?? {}, spec: tpl.spec ?? {} });
  }
  return out;
}

function selectorMatches(selector, labels) {
  if (!selector || typeof selector !== "object") return false;
  const ml = selector.matchLabels ?? {};
  for (const [k, v] of Object.entries(ml)) if (String(labels[k]) !== String(v)) return false;
  for (const e of selector.matchExpressions ?? []) {
    const val = labels[e.key];
    if (e.operator === "In" && !(e.values ?? []).map(String).includes(String(val))) return false;
    if (e.operator === "NotIn" && (e.values ?? []).map(String).includes(String(val))) return false;
    if (e.operator === "Exists" && val === undefined) return false;
    if (e.operator === "DoesNotExist" && val !== undefined) return false;
  }
  return true;
}

const isEmptySelector = (sel) =>
  sel !== undefined && sel !== null && typeof sel === "object" && Object.keys(sel.matchLabels ?? {}).length === 0 && (sel.matchExpressions ?? []).length === 0;

function nsName(peer) {
  return peer?.namespaceSelector?.matchLabels?.["kubernetes.io/metadata.name"] ?? null;
}

function portsOf(rule) {
  return (rule.ports ?? []).map((p) => `${p.protocol ?? "TCP"}/${p.port}`);
}

function sameSet(a, b) {
  const A = [...new Set(a)].sort();
  const B = [...new Set(b)].sort();
  return A.length === B.length && A.every((x, i) => x === B[i]);
}

export function loadHostedProviderDenylist(egressPyText = fs.readFileSync(EGRESS_PY, "utf8")) {
  const block = egressPyText.match(/HOSTED_PROVIDER_DENYLIST\s*=\s*\(([\s\S]*?)\)/);
  if (!block) throw new Error("HOSTED_PROVIDER_DENYLIST not found in egress.py");
  const hosts = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  if (hosts.length < 5) throw new Error("egress.py denylist unexpectedly short");
  return hosts;
}

function walkStrings(value, fn, trail = []) {
  if (typeof value === "string") fn(value, trail);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, fn, [...trail, i]));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walkStrings(v, fn, [...trail, k]);
}

/* ------------------------------------------------------------------------ */
/* Workload security scan (shared with check-model-serving-manifests.mjs)     */
/* ------------------------------------------------------------------------ */

/**
 * Security-field checks on every rendered pod template + Service/Ingress.
 * options.requireNoServiceAccountToken — model-plane pods must not mount a token.
 */
export function scanWorkloadSecurity(docs, source, options = {}) {
  const findings = [];
  const add = (rule, message) => findings.push(finding(source, rule, message));
  for (const t of podTemplates(docs)) {
    const id = `${t.kind}/${t.name}`;
    const spec = t.spec;
    if (spec.hostNetwork === true || spec.hostPID === true || spec.hostIPC === true) {
      add("SEC-HOST-NAMESPACE", `${id}: hostNetwork/hostPID/hostIPC enabled`);
    }
    const podSc = spec.securityContext ?? {};
    if (options.requireNoServiceAccountToken && spec.automountServiceAccountToken !== false) {
      add("SEC-SA-TOKEN", `${id}: automountServiceAccountToken is not false`);
    }
    const containers = [...(spec.initContainers ?? []), ...(spec.containers ?? [])];
    if (containers.length === 0) add("SEC-RESOURCES", `${id}: no containers`);
    for (const c of containers) {
      const cid = `${id}:${c.name ?? "?"}`;
      const sc = c.securityContext ?? {};
      const runAsNonRoot = sc.runAsNonRoot ?? podSc.runAsNonRoot;
      if (runAsNonRoot !== true) add("SEC-RUN-AS-ROOT", `${cid}: runAsNonRoot is not true (pod or container)`);
      if (sc.readOnlyRootFilesystem !== true) add("SEC-WRITABLE-ROOTFS", `${cid}: readOnlyRootFilesystem is not true`);
      if (sc.allowPrivilegeEscalation !== false) add("SEC-PRIVILEGE-ESCALATION", `${cid}: allowPrivilegeEscalation is not false`);
      if (sc.privileged === true) add("SEC-PRIVILEGE-ESCALATION", `${cid}: privileged container`);
      const drop = (sc.capabilities?.drop ?? []).map(String);
      if (!drop.includes("ALL")) add("SEC-CAPABILITIES", `${cid}: capabilities.drop does not include ALL`);
      if ((sc.capabilities?.add ?? []).length > 0) add("SEC-CAPABILITIES", `${cid}: capabilities.add present`);
      const seccomp = sc.seccompProfile?.type ?? podSc.seccompProfile?.type;
      if (seccomp !== "RuntimeDefault" && seccomp !== "Localhost") add("SEC-SECCOMP", `${cid}: seccompProfile is not RuntimeDefault`);
      const res = c.resources ?? {};
      for (const kind of ["limits", "requests"]) {
        const r = res[kind] ?? {};
        if (r.cpu === undefined || r.memory === undefined) add("SEC-RESOURCES", `${cid}: resources.${kind} lacks cpu/memory`);
      }
      const image = String(c.image ?? "");
      if (!/@sha256:[0-9a-f]{64}$/.test(image)) add("SEC-IMAGE-UNPINNED", `${cid}: image not pinned by digest: ${image || "(none)"}`);
      if (/:latest(@|$)/.test(image)) add("SEC-IMAGE-UNPINNED", `${cid}: 'latest' tag: ${image}`);
      for (const p of c.ports ?? []) {
        if (p.hostPort !== undefined) add("SEC-HOST-PORT", `${cid}: hostPort ${p.hostPort}`);
      }
    }
  }
  for (const d of docs) {
    if (!d || typeof d !== "object") continue;
    if (d.kind === "Service") {
      const type = d.spec?.type ?? "ClusterIP";
      if (type !== "ClusterIP") add("SEC-PUBLIC-SERVICE", `Service/${d.metadata?.name}: type ${type} exposes a public/unauthenticated port`);
      if ((d.spec?.externalIPs ?? []).length > 0) add("SEC-PUBLIC-SERVICE", `Service/${d.metadata?.name}: externalIPs set`);
      for (const p of d.spec?.ports ?? []) {
        if (Number(p.port) === RAW_RUNTIME_PORT || Number(p.targetPort) === RAW_RUNTIME_PORT) {
          add("SEC-PUBLIC-SERVICE", `Service/${d.metadata?.name}: exposes raw runtime port ${RAW_RUNTIME_PORT}`);
        }
      }
    }
    if (d.kind === "Ingress" || d.kind === "HTTPRoute" || d.kind === "Gateway") {
      add("SEC-PUBLIC-SERVICE", `${d.kind}/${d.metadata?.name}: the model plane / gateway must not be published through an ingress`);
    }
  }
  return findings;
}

/* ------------------------------------------------------------------------ */
/* Semantic assertions                                                        */
/* ------------------------------------------------------------------------ */

function policyRules(policy) {
  const types = policy.spec?.policyTypes ?? [];
  return {
    types,
    ingress: policy.spec?.ingress ?? null,
    egress: policy.spec?.egress ?? null,
    selector: policy.spec?.podSelector,
  };
}

function checkPeersClosed(rules, direction, file, name, add, allowIpBlockRule = () => false) {
  for (const [idx, rule] of (rules ?? []).entries()) {
    const peers = rule[direction === "ingress" ? "from" : "to"];
    if (!Array.isArray(peers) || peers.length === 0) {
      add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} has no peers (allow-all)`);
      continue;
    }
    const ipBlockAllowed = allowIpBlockRule(rule);
    for (const peer of peers) {
      if (peer.ipBlock && !ipBlockAllowed) add("NETPOL-IPBLOCK", `${name}: ${direction} rule ${idx} carries ipBlock ${JSON.stringify(peer.ipBlock)}`);
      const hasNs = peer.namespaceSelector !== undefined;
      const hasPod = peer.podSelector !== undefined;
      if (hasNs && isEmptySelector(peer.namespaceSelector) && (!hasPod || isEmptySelector(peer.podSelector))) {
        add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} peer selects every pod in every namespace`);
      }
      if (!hasNs && hasPod && isEmptySelector(peer.podSelector)) {
        add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} peer selects every pod in the namespace`);
      }
      if (hasNs && !isEmptySelector(peer.namespaceSelector) && !hasPod) {
        add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} peer selects a whole namespace (no podSelector)`);
      }
    }
    if (!Array.isArray(rule.ports) || rule.ports.length === 0) {
      add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} has no ports (all ports)`);
    }
    for (const p of rule.ports ?? []) {
      if (Number(p.port) === RAW_RUNTIME_PORT) add("NETPOL-RUNTIME-INGRESS-SHAPE", `${name}: ${direction} rule ${idx} opens raw runtime port ${RAW_RUNTIME_PORT}`);
      if (p.endPort !== undefined) add("NETPOL-OPEN-RULE", `${name}: ${direction} rule ${idx} uses a port range`);
    }
  }
}

function peerIs(peer, ns, podLabels) {
  if (nsName(peer) !== ns) return false;
  const ml = peer.podSelector?.matchLabels ?? {};
  return Object.entries(podLabels).every(([k, v]) => ml[k] === v) && Object.keys(ml).length === Object.keys(podLabels).length;
}

/** Private IPs of the inventoried out-of-cluster Postgres primaries (docs/devops/server-inventory.json). */
export function resolveExternalDatabaseHosts(inventoryFile = SERVER_INVENTORY) {
  const inv = JSON.parse(fs.readFileSync(inventoryFile, "utf8"));
  return (inv.servers ?? [])
    .filter((s) => s.dbRole === "primary" && String(s.kubernetesRole ?? "").startsWith("none"))
    .map((s) => String(s.privateIP ?? ""))
    .filter((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)(\d{1,3}\.){1,2}\d{1,3}$/.test(ip));
}

/** The ONE ipBlock the gateway may carry: a single peer, an inventoried DB host /32, no except, TCP 5432 only. */
export function isExternalDatabaseRule(rule, hosts) {
  const peers = rule?.to ?? [];
  if (peers.length !== 1) return false;
  const block = peers[0].ipBlock;
  if (!block || Object.keys(peers[0]).length !== 1 || Object.keys(block).length !== 1) return false;
  const m = /^(.+)\/32$/.exec(String(block.cidr ?? ""));
  return Boolean(m && hosts.includes(m[1])) && sameSet(portsOf(rule), ["TCP/5432"]);
}

/* ------------------------------------------------------------------------ */
/* Synchronizer object-store endpoint (the WORKLOAD half of the sync policy)  */
/* ------------------------------------------------------------------------ */

function resolveContainerEnv(container, docs, name) {
  const e = (container.env ?? []).find((x) => x?.name === name);
  if (!e) return undefined;
  if (e.value !== undefined && e.value !== null) return String(e.value);
  const ref = e.valueFrom?.configMapKeyRef;
  if (ref) {
    const cm = docs.find((d) => d?.kind === "ConfigMap" && d.metadata?.name === ref.name);
    const v = cm?.data?.[ref.key];
    return v === undefined || v === null ? undefined : String(v);
  }
  return undefined; // secretKeyRef / fieldRef: not a config fact a render can prove
}

function expandEnvRefs(text, container, docs) {
  const unresolved = [];
  const out = String(text).replace(/\$\(([A-Za-z_][A-Za-z0-9_]*)\)/g, (_, name) => {
    const v = resolveContainerEnv(container, docs, name);
    if (v === undefined) {
      unresolved.push(name);
      return "";
    }
    return v;
  });
  return { text: out, unresolved };
}

/**
 * The synchronizer's configured object-store endpoint, resolved from the
 * rendered CronJob (command+args, `$(VAR)` through env values / ConfigMap keys).
 * Returns null when no synchronizer CronJob is present; otherwise
 * { workload, raw, text, unresolved, host, port } with host/port null when the
 * value is absent or not a URL.
 */
export function resolveSyncEndpoint(docs, template = null) {
  const t = template ?? podTemplates(docs).find((x) => x.kind === "CronJob" && x.labels["app.kubernetes.io/name"] === SYNC_NAME_LABEL);
  if (!t) return null;
  const c = (t.spec.containers ?? [])[0];
  if (!c) return null;
  const result = { workload: `${t.kind}/${t.name}:${c.name ?? "?"}`, raw: null, text: null, unresolved: [], host: null, port: null, protocol: null };
  const argv = [...(c.command ?? []), ...(c.args ?? [])].map(String);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--endpoint-url=")) result.raw = argv[i].slice("--endpoint-url=".length);
    else if (argv[i] === "--endpoint-url" && i + 1 < argv.length) result.raw = argv[i + 1];
    if (result.raw !== null) break;
  }
  if (result.raw === null) return result;
  const { text, unresolved } = expandEnvRefs(result.raw, c, docs);
  result.text = text;
  result.unresolved = unresolved;
  if (unresolved.length) return result;
  let url;
  try {
    url = new URL(text);
  } catch {
    return result;
  }
  result.protocol = url.protocol;
  result.host = url.hostname.toLowerCase();
  result.port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : url.protocol === "http:" ? 80 : null;
  return result;
}

const IN_CLUSTER_HOST_RE = /^([a-z0-9-]+)\.([a-z0-9-]+)\.svc(?:\.cluster\.local)?$/;

function checkSyncEndpoint(ep, syncEgressPolicies, add) {
  const rule = "NETPOL-SYNC-ENDPOINT-MISMATCH";
  if (!ep) return;
  const allowed = [];
  for (const p of syncEgressPolicies) {
    for (const r of p.spec.egress ?? []) {
      for (const peer of r.to ?? []) {
        const ns = nsName(peer);
        if (!ns || ns === "kube-system" || !peer.podSelector || isEmptySelector(peer.podSelector)) continue;
        allowed.push({ ns, ports: (r.ports ?? []).filter((x) => (x.protocol ?? "TCP") === "TCP").map((x) => Number(x.port)) });
      }
    }
  }
  if (ep.raw === null) {
    add(rule, `${ep.workload}: no --endpoint-url — boto3 defaults to the PUBLIC AWS S3 endpoint, which the synchronizer policy denies (every sync would fail closed)`);
    return;
  }
  if (ep.unresolved.length) {
    add(rule, `${ep.workload}: --endpoint-url references $(${ep.unresolved.join(", ")}) that no env value / rendered ConfigMap key resolves`);
    return;
  }
  if (ep.host === null) {
    add(rule, `${ep.workload}: --endpoint-url ${JSON.stringify(ep.text)} is not a URL`);
    return;
  }
  if (ep.protocol !== "http:" && ep.protocol !== "https:") add(rule, `${ep.workload}: --endpoint-url scheme ${ep.protocol} is not http/https`);
  const m = ep.host.match(IN_CLUSTER_HOST_RE);
  if (!m) {
    add(rule, `${ep.workload}: --endpoint-url host ${ep.host} is not an in-cluster Service (<svc>.<ns>.svc.cluster.local); an external object store needs a reviewed ipBlock overlay, which this plane refuses`);
    return;
  }
  const ns = m[2];
  const match = allowed.find((a) => a.ns === ns);
  if (!match) add(rule, `${ep.workload}: --endpoint-url targets namespace ${ns} but the synchronizer policy allows object-store egress only to ${allowed.map((a) => a.ns).join(", ") || "(nothing)"}`);
  else if (!match.ports.includes(ep.port)) add(rule, `${ep.workload}: --endpoint-url port ${ep.port} is not opened by the synchronizer policy (${match.ports.join(", ") || "none"})`);
}

/** The live cache-sync probe must list the synchronizer's endpoint host:port as allowed-if-present. */
export function checkSyncConformanceParity(conformanceDocs, endpoint, source) {
  const findings = [];
  if (!endpoint || endpoint.host === null) return findings;
  const want = `${endpoint.host}:${endpoint.port}`;
  const job = conformanceDocs.find((d) => d?.kind === "Job" && podTemplates([d]).some((t) => t.labels["app.kubernetes.io/name"] === SYNC_NAME_LABEL));
  if (!job) {
    findings.push(finding(source, "NETPOL-SYNC-ENDPOINT-MISMATCH", `no conformance Job carries the synchronizer label ${SYNC_NAME_LABEL} (the allowed object-store path is never probed live)`));
    return findings;
  }
  const c = (job.spec?.template?.spec?.containers ?? [])[0] ?? {};
  const env = (c.env ?? []).find((e) => e?.name === "AIVO_NETPOL_EXPECT_ALLOWED_IF_PRESENT");
  const listed = String(env?.value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!listed.includes(want)) {
    findings.push(finding(source, "NETPOL-SYNC-ENDPOINT-MISMATCH", `conformance Job/${job.metadata?.name}: AIVO_NETPOL_EXPECT_ALLOWED_IF_PRESENT ${JSON.stringify(listed)} does not list the synchronizer endpoint ${want}`));
  }
  return findings;
}

/** Plane (kustomize) render assertions. */
export function analyzePlane(docs, { env, planeNamespace, gatewayNamespace, source, denylist, monitoring = DEFAULT_MONITORING_FACTS }) {
  const findings = [];
  const add = (rule, message) => findings.push(finding(source, rule, message));
  const policies = docs.filter((d) => d?.kind === "NetworkPolicy");
  const pods = podTemplates(docs);

  for (const d of docs) {
    if (d?.metadata && d.metadata.namespace !== planeNamespace) {
      add("NETPOL-NAMESPACE-MISMATCH", `${d.kind}/${d.metadata.name} rendered into ${d.metadata.namespace ?? "(none)"}, expected ${planeNamespace}`);
    }
  }
  const defaultDeny = policies.filter((p) => isEmptySelector(p.spec?.podSelector) && ["Ingress", "Egress"].every((t) => (p.spec?.policyTypes ?? []).includes(t)) && !p.spec?.ingress && !p.spec?.egress);
  if (defaultDeny.length === 0) add("NETPOL-DEFAULT-DENY-MISSING", `no empty-selector Ingress+Egress default-deny NetworkPolicy rendered for ${planeNamespace}`);

  for (const p of policies) {
    const name = `NetworkPolicy/${p.metadata?.name}`;
    const { types, ingress, egress, selector } = policyRules(p);
    if (!isEmptySelector(selector)) {
      const matched = pods.filter((t) => selectorMatches(selector, t.labels));
      if (matched.length === 0) add("NETPOL-SELECTOR-ORPHAN", `${name}: podSelector ${JSON.stringify(selector)} matches no rendered pod template`);
    }
    if (types.includes("Ingress") && ingress) checkPeersClosed(ingress, "ingress", source, name, add);
    if (types.includes("Egress") && egress) checkPeersClosed(egress, "egress", source, name, add);
    // Hosted-provider references anywhere in a policy (FQDN policies included).
    walkStrings(p, (s) => {
      const host = s.toLowerCase();
      if (denylist.some((d) => host === d || host.endsWith("." + d) || host.includes(d))) add("NETPOL-HOSTED-PROVIDER-REF", `${name}: references hosted-provider host ${s}`);
    });
  }

  // Every pod template must have an explicit egress policy; inference pods an ingress policy.
  for (const t of pods) {
    const egressPolicies = policies.filter((p) => !isEmptySelector(p.spec?.podSelector) && selectorMatches(p.spec.podSelector, t.labels) && (p.spec.policyTypes ?? []).includes("Egress") && Array.isArray(p.spec.egress));
    if (egressPolicies.length === 0) add("NETPOL-POD-UNCOVERED", `${t.kind}/${t.name}: no explicit egress NetworkPolicy selects its pods (labels ${JSON.stringify(t.labels)})`);
    if (t.labels["app.kubernetes.io/name"] === RUNTIME_NAME_LABEL) {
      const ingressPolicies = policies.filter((p) => !isEmptySelector(p.spec?.podSelector) && selectorMatches(p.spec.podSelector, t.labels) && (p.spec.policyTypes ?? []).includes("Ingress") && Array.isArray(p.spec.ingress));
      if (ingressPolicies.length === 0) add("NETPOL-POD-UNCOVERED", `${t.kind}/${t.name}: inference pods have no ingress NetworkPolicy (the gateway could never reach them)`);
      for (const p of ingressPolicies) {
        const name = `NetworkPolicy/${p.metadata.name}`;
        const rules = p.spec.ingress;
        const gatewayRule = rules.find((r) => (r.from ?? []).some((peer) => peerIs(peer, gatewayNamespace, { "app.kubernetes.io/name": GATEWAY_SERVICE })));
        if (!gatewayRule) add("NETPOL-RUNTIME-INGRESS-SHAPE", `${name}: no ingress rule from ${gatewayNamespace}/app.kubernetes.io/name=${GATEWAY_SERVICE} (env ${env})`);
        else if (!sameSet(portsOf(gatewayRule), [`TCP/${PROXY_PORT}`])) add("NETPOL-RUNTIME-INGRESS-SHAPE", `${name}: gateway ingress ports ${portsOf(gatewayRule)} != TCP/${PROXY_PORT}`);
        for (const r of rules) {
          for (const peer of r.from ?? []) {
            const isGateway = peerIs(peer, gatewayNamespace, { "app.kubernetes.io/name": GATEWAY_SERVICE });
            const isScraper = peer.podSelector?.matchLabels?.["app.kubernetes.io/name"] === PROMETHEUS_LABEL;
            if (isScraper && nsName(peer) !== monitoring.prometheusNamespace) {
              add("NETPOL-MONITORING-NAMESPACE-MISMATCH", `${name}: prometheus scrape peer names namespace ${nsName(peer) ?? "(none)"}, but every PrometheusRule (infra/prometheus/*.yaml) is addressed to ${monitoring.prometheusNamespace} — the scrape of :${PROXY_PORT} would be silently dropped`);
            } else if (!isGateway && !isScraper) add("NETPOL-RUNTIME-INGRESS-SHAPE", `${name}: unexpected ingress peer ${JSON.stringify(peer)}`);
          }
          if (!sameSet(portsOf(r), [`TCP/${PROXY_PORT}`])) add("NETPOL-RUNTIME-INGRESS-SHAPE", `${name}: ingress ports ${portsOf(r)} != TCP/${PROXY_PORT}`);
        }
      }
      for (const p of egressPolicies) {
        const name = `NetworkPolicy/${p.metadata.name}`;
        for (const r of p.spec.egress) {
          for (const peer of r.to ?? []) {
            const dns = peerIs(peer, "kube-system", { "k8s-app": "kube-dns" }) && sameSet(portsOf(r), ["UDP/53", "TCP/53"]);
            const isOtel = peer.podSelector?.matchLabels?.["app.kubernetes.io/name"] === OTEL_COLLECTOR_LABEL;
            const otel = isOtel && peerIs(peer, monitoring.otelNamespace, { "app.kubernetes.io/name": OTEL_COLLECTOR_LABEL }) && sameSet(portsOf(r), [`TCP/${monitoring.otelPort}`]);
            if (isOtel && (nsName(peer) !== monitoring.otelNamespace || !sameSet(portsOf(r), [`TCP/${monitoring.otelPort}`]))) {
              add("NETPOL-MONITORING-NAMESPACE-MISMATCH", `${name}: otel-collector egress peer ${nsName(peer) ?? "(none)"}:${portsOf(r)} does not match OTEL_EXPORTER_OTLP_ENDPOINT (values-${env}.yaml) = otel-collector.${monitoring.otelNamespace}:${monitoring.otelPort} — the export would be silently dropped`);
            }
            if (!dns && !otel) add("NETPOL-RUNTIME-EGRESS-SHAPE", `${name}: inference egress peer/ports outside {kube-dns:53, otel-collector:${monitoring.otelPort}}: ${JSON.stringify(peer)} ${portsOf(r)}`);
          }
        }
      }
    }
    if (t.labels["app.kubernetes.io/name"] === SYNC_NAME_LABEL) {
      for (const p of egressPolicies) {
        const name = `NetworkPolicy/${p.metadata.name}`;
        let sawStore = false;
        for (const r of p.spec.egress) {
          for (const peer of r.to ?? []) {
            const dns = peerIs(peer, "kube-system", { "k8s-app": "kube-dns" }) && sameSet(portsOf(r), ["UDP/53", "TCP/53"]);
            const store = nsName(peer) === "minio" && peer.podSelector && !isEmptySelector(peer.podSelector) && sameSet(portsOf(r), ["TCP/9000"]);
            if (store) sawStore = true;
            if (!dns && !store) add("NETPOL-SYNC-EGRESS-SHAPE", `${name}: synchronizer egress peer/ports outside {kube-dns:53, minio:9000}: ${JSON.stringify(peer)} ${portsOf(r)}`);
          }
        }
        if (!sawStore) add("NETPOL-SYNC-EGRESS-SHAPE", `${name}: synchronizer has no object-store (minio :9000) allowance by pod selector`);
      }
      // The workload half: the CronJob must actually talk to the peer the policy allows.
      if (t.kind === "CronJob") checkSyncEndpoint(resolveSyncEndpoint(docs, t), egressPolicies, add);
    }
  }
  findings.push(...scanWorkloadSecurity(docs, source, { requireNoServiceAccountToken: true }));
  return findings;
}

/** Gateway (Helm) render assertions, cross-checked against the plane render. */
export function analyzeGateway(docs, { env, gatewayNamespace, planeNamespace, planeDocs, callerPods = null, source, denylist, monitoring = DEFAULT_MONITORING_FACTS, externalDatabaseHosts = [] }) {
  const findings = [];
  const add = (rule, message) => findings.push(finding(source, rule, message));
  const deployments = docs.filter((d) => d?.kind === "Deployment");
  const gw = deployments.find((d) => d.metadata?.name === GATEWAY_SERVICE);
  if (!gw) {
    add("NETPOL-GATEWAY-MISSING", `no Deployment/${GATEWAY_SERVICE} in the Helm render for ${env}`);
    return findings;
  }
  const gwLabels = gw.spec?.template?.metadata?.labels ?? {};
  const policies = docs.filter((d) => d?.kind === "NetworkPolicy");
  const selecting = policies.filter((p) => !isEmptySelector(p.spec?.podSelector) && selectorMatches(p.spec.podSelector, gwLabels));
  if (selecting.length === 0) {
    add("NETPOL-GATEWAY-MISSING", `no NetworkPolicy selects the gateway pods (labels ${JSON.stringify(gwLabels)}) in the ${env} render`);
    return findings;
  }
  const runtimePods = podTemplates(planeDocs ?? []).filter((t) => t.labels["app.kubernetes.io/name"] === RUNTIME_NAME_LABEL);
  for (const p of selecting) {
    const name = `NetworkPolicy/${p.metadata?.name}`;
    const { types, ingress, egress } = policyRules(p);
    if (!types.includes("Ingress") || !types.includes("Egress")) add("NETPOL-GATEWAY-MISSING", `${name}: policyTypes ${JSON.stringify(types)} is not default-deny in both directions`);
    checkPeersClosed(ingress, "ingress", source, name, add);
    checkPeersClosed(egress, "egress", source, name, add, (r) => isExternalDatabaseRule(r, externalDatabaseHosts));
    const dbRules = (egress ?? []).filter((r) => isExternalDatabaseRule(r, externalDatabaseHosts));
    if (dbRules.length > 1) add("NETPOL-IPBLOCK", `${name}: ${dbRules.length} external-database ipBlock rules (at most one)`);
    // Ingress: exactly the closed caller set + prometheus, http port only.
    const admitted = new Map(); // caller name -> peers admitting it
    for (const r of ingress ?? []) {
      if (!sameSet(portsOf(r), [`TCP/${GATEWAY_PORT}`])) add("NETPOL-GATEWAY-SHAPE", `${name}: ingress ports ${portsOf(r)} != TCP/${GATEWAY_PORT}`);
      for (const peer of r.from ?? []) {
        const caller = callerOfPeer(peer);
        const isScraper = peer.podSelector?.matchLabels?.["app.kubernetes.io/name"] === PROMETHEUS_LABEL;
        if (caller) admitted.set(caller.name, [...(admitted.get(caller.name) ?? []), peer]);
        if (isScraper && nsName(peer) !== monitoring.prometheusNamespace) {
          add("NETPOL-MONITORING-NAMESPACE-MISMATCH", `${name}: prometheus scrape peer names namespace ${nsName(peer) ?? "(none)"}, but every PrometheusRule (infra/prometheus/*.yaml) is addressed to ${monitoring.prometheusNamespace} — the scrape would be silently dropped`);
        } else if (!caller && !isScraper) add("NETPOL-GATEWAY-SHAPE", `${name}: unexpected ingress peer ${JSON.stringify(peer)} (closed caller set: ${GATEWAY_CALLER_NAMES.join(", ")} + ${monitoring.prometheusNamespace}/prometheus)`);
      }
    }
    for (const c of GATEWAY_CALLERS) {
      if (!admitted.has(c.name)) add("NETPOL-GATEWAY-SHAPE", `${name}: no ingress rule admits caller app.kubernetes.io/name=${c.name}${c.namespace ? ` from namespace ${c.namespace}` : ""} — it reads ${c.reads} (${c.readsIn})`);
    }
    // Every admitted caller peer must select the caller's REAL rendered pods.
    if (callerPods) {
      for (const c of GATEWAY_CALLERS) {
        const pods = callerPods[c.name];
        if (pods === undefined) continue; // render unavailable — reported by the renderer as RENDER-TOOL-MISSING
        const where = describeCallerRender(c, env);
        if (pods.length === 0) {
          add("NETPOL-CALLER-MISMATCH", `${name}: caller ${c.name} render (${where}) carries no pod template — the peer would select nothing`);
          continue;
        }
        const peers = admitted.get(c.name) ?? [];
        const wantNs = c.namespace ?? gatewayNamespace;
        for (const t of pods) {
          const podNs = t.namespace ?? gatewayNamespace;
          if (podNs !== wantNs) add("NETPOL-CALLER-MISMATCH", `${name}: caller ${c.name} pod ${t.kind}/${t.name} (${where}) renders into ${podNs}, but the peer admits ${wantNs}`);
          if (!peers.some((peer) => selectorMatches(peer.podSelector, t.labels))) add("NETPOL-CALLER-MISMATCH", `${name}: no caller peer podSelector matches ${c.name} pod ${t.kind}/${t.name} labels ${JSON.stringify(t.labels)} (${where})`);
        }
      }
    }
    // Egress: DNS + runtimes present; runtime peer must match the plane render.
    let sawDns = false;
    let sawRuntime = false;
    for (const r of egress ?? []) {
      for (const peer of r.to ?? []) {
        if (peerIs(peer, "kube-system", { "k8s-app": "kube-dns" }) && sameSet(portsOf(r), ["UDP/53", "TCP/53"])) sawDns = true;
        if (peer.podSelector?.matchLabels?.["app.kubernetes.io/name"] === OTEL_COLLECTOR_LABEL && (nsName(peer) !== monitoring.otelNamespace || !sameSet(portsOf(r), [`TCP/${monitoring.otelPort}`]))) {
          add("NETPOL-MONITORING-NAMESPACE-MISMATCH", `${name}: otel-collector egress peer ${nsName(peer) ?? "(none)"}:${portsOf(r)} does not match OTEL_EXPORTER_OTLP_ENDPOINT (values-${env}.yaml) = otel-collector.${monitoring.otelNamespace}:${monitoring.otelPort}`);
        }
        if (nsName(peer) === planeNamespace) {
          sawRuntime = true;
          if (!sameSet(portsOf(r), [`TCP/${PROXY_PORT}`])) add("NETPOL-GATEWAY-SHAPE", `${name}: runtime egress ports ${portsOf(r)} != TCP/${PROXY_PORT}`);
          if (runtimePods.length === 0) add("NETPOL-CROSS-PATH-MISMATCH", `${name}: runtime peer targets ${planeNamespace} but the plane render has no ${RUNTIME_NAME_LABEL} pods`);
          for (const t of runtimePods) {
            if (!selectorMatches(peer.podSelector, t.labels)) add("NETPOL-CROSS-PATH-MISMATCH", `${name}: runtime peer podSelector ${JSON.stringify(peer.podSelector)} does not match plane pod ${t.kind}/${t.name} labels ${JSON.stringify(t.labels)}`);
            if (t.namespace !== planeNamespace) add("NETPOL-CROSS-PATH-MISMATCH", `${name}: plane pod ${t.kind}/${t.name} is in ${t.namespace}, gateway egress targets ${planeNamespace}`);
          }
        }
      }
    }
    if (!sawDns) add("NETPOL-GATEWAY-SHAPE", `${name}: no cluster-DNS egress allowance`);
    if (!sawRuntime) add("NETPOL-GATEWAY-SHAPE", `${name}: no egress allowance to the inference replicas in ${planeNamespace}`);
    walkStrings(p, (s) => {
      const host = s.toLowerCase();
      if (denylist.some((d) => host === d || host.endsWith("." + d) || host.includes(d))) add("NETPOL-HOSTED-PROVIDER-REF", `${name}: references hosted-provider host ${s}`);
    });
  }
  // Cross-path: the plane's "from gateway" peer must match THIS gateway's labels + namespace.
  for (const p of (planeDocs ?? []).filter((d) => d?.kind === "NetworkPolicy")) {
    for (const r of p.spec?.ingress ?? []) {
      for (const peer of r.from ?? []) {
        if (peer.podSelector?.matchLabels?.["app.kubernetes.io/name"] === GATEWAY_SERVICE) {
          if (nsName(peer) !== gatewayNamespace) add("NETPOL-CROSS-PATH-MISMATCH", `plane NetworkPolicy/${p.metadata?.name}: gateway peer namespace ${nsName(peer)} != ${gatewayNamespace} (ci/components.json ${env})`);
          if (!selectorMatches(peer.podSelector, gwLabels)) add("NETPOL-CROSS-PATH-MISMATCH", `plane NetworkPolicy/${p.metadata?.name}: gateway peer podSelector ${JSON.stringify(peer.podSelector)} does not match Helm-rendered gateway labels ${JSON.stringify(gwLabels)}`);
        }
      }
    }
  }
  findings.push(...scanWorkloadSecurity(docs, source));
  return findings;
}

/** The Helm test pod's probe must be byte-identical to the plane conformance probe. */
export function checkConformanceProbeParity(gatewayDocs, conformanceDocs, source) {
  const findings = [];
  const cm = conformanceDocs.find((d) => d?.kind === "ConfigMap" && d.metadata?.name === "netpol-conformance-probe");
  const probe = cm?.data?.["probe.py"];
  if (typeof probe !== "string" || probe.length < 100) {
    findings.push(finding(source, "NETPOL-CONFORMANCE-PROBE-DRIFT", "conformance ConfigMap netpol-conformance-probe/probe.py missing"));
    return findings;
  }
  const testPod = gatewayDocs.find((d) => d?.kind === "Pod" && d.metadata?.annotations?.["helm.sh/hook"] === "test");
  if (!testPod) {
    findings.push(finding(source, "NETPOL-CONFORMANCE-PROBE-DRIFT", "no helm test pod rendered for the gateway (networkPolicy.conformanceTest)"));
    return findings;
  }
  const cmd = testPod.spec?.containers?.[0]?.command ?? [];
  const script = cmd[2];
  if (typeof script !== "string" || script !== probe) {
    findings.push(finding(source, "NETPOL-CONFORMANCE-PROBE-DRIFT", `helm test pod probe differs from ${path.relative(ROOT, CONFORMANCE_JOB)} probe.py (${typeof script === "string" ? script.length : "none"} vs ${probe.length} bytes)`));
  }
  for (const key of ["AIVO_NETPOL_EXPECT_DENIED", "AIVO_NETPOL_EXPECT_ALLOWED"]) {
    const env = (testPod.spec?.containers?.[0]?.env ?? []).find((e) => e.name === key);
    if (!env || !String(env.value ?? "").trim()) findings.push(finding(source, "NETPOL-CONFORMANCE-PROBE-DRIFT", `helm test pod lacks ${key}`));
  }
  return findings;
}

/* ------------------------------------------------------------------------ */
/* Rendering                                                                 */
/* ------------------------------------------------------------------------ */

function have(tool) {
  const r = spawnSync(tool, ["version", "--short"], { stdio: "pipe" });
  if (r.status === 0) return true;
  const r2 = spawnSync(tool, ["version"], { stdio: "pipe" });
  return r2.status === 0;
}

export function renderPlane(env) {
  const dir = path.join(PLANE_OVERLAYS, env);
  return execFileSync("kustomize", ["build", dir], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function renderHelmService(service, env, namespace, extraArgs = []) {
  const values = path.join(CHART, `values-${env}.yaml`);
  const svcValues = path.join(CHART, `values-${env}-${service}.yaml`);
  for (const f of [values, svcValues]) if (!fs.existsSync(f)) throw new Error(`missing values file ${path.relative(ROOT, f)}`);
  return execFileSync(
    "helm",
    [
      "template", service, CHART,
      "-f", values, "-f", svcValues,
      "--set", `serviceName=${service}`,
      "--set", `image.repository=ghcr.io/artpromedia/aivo-${service}`,
      "--set", `image.digest=${DUMMY_DIGEST}`,
      "-n", namespace,
      ...extraArgs,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
}

export function renderGateway(env, namespace, extraArgs = []) {
  return renderHelmService(GATEWAY_SERVICE, env, namespace, extraArgs);
}

/** The REAL pods of every gateway caller for `env` (labels + namespace), by caller name. */
export function renderCallerPods(env, gatewayNamespace, tools, report, renders = null) {
  const out = {};
  for (const c of GATEWAY_CALLERS) {
    const r = c.render;
    const src = describeCallerRender(c, env);
    try {
      let text;
      if (r.kind === "helm") {
        if (!tools.helm) continue;
        text = renderHelmService(r.service, env, gatewayNamespace);
      } else if (r.kind === "kustomize") {
        if (!tools.kustomize) continue;
        text = execFileSync("kustomize", ["build", path.join(ROOT, src)], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      } else {
        text = fs.readFileSync(path.join(ROOT, r.file), "utf8");
      }
      if (renders) renders[`caller-${c.name}-${env}`] = text;
      // Workload templates only: a `helm test` Pod is not a caller identity.
      out[c.name] = podTemplates(parseYamlDocuments(text)).filter((t) => t.kind !== "Pod");
    } catch (e) {
      report(finding(src, "RENDER-TOOL-MISSING", `caller ${c.name} render failed: ${String(e.stderr || e.message).slice(0, 300)}`));
    }
  }
  return out;
}

function environments() {
  const c = JSON.parse(fs.readFileSync(COMPONENTS, "utf8"));
  return Object.fromEntries(Object.entries(c.environments).map(([k, v]) => [k, v.namespace]));
}

/* ------------------------------------------------------------------------ */
/* Self-test                                                                 */
/* ------------------------------------------------------------------------ */

const FIXTURE_PLANE = `
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny-all, namespace: plane }
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: aivo-ali-inference-ingress, namespace: plane }
spec:
  podSelector:
    matchLabels: { app.kubernetes.io/name: aivo-ali-inference }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: gw } }
          podSelector: { matchLabels: { app.kubernetes.io/name: model-serving-svc } }
      ports: [{ protocol: TCP, port: 9090 }]
    - from:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: aivo-monitoring } }
          podSelector: { matchLabels: { app.kubernetes.io/name: prometheus } }
      ports: [{ protocol: TCP, port: 9090 }]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: aivo-ali-inference-egress, namespace: plane }
spec:
  podSelector:
    matchLabels: { app.kubernetes.io/name: aivo-ali-inference }
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: monitoring } }
          podSelector: { matchLabels: { app.kubernetes.io/name: otel-collector } }
      ports: [{ protocol: TCP, port: 4317 }]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: aivo-model-cache-sync-egress, namespace: plane }
spec:
  podSelector:
    matchLabels: { app.kubernetes.io/name: aivo-model-cache-sync }
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: minio } }
          podSelector: { matchLabels: { app: minio } }
      ports: [{ protocol: TCP, port: 9000 }]
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: aivo-ali-inference-a, namespace: plane }
spec:
  template:
    metadata:
      labels: &labels
        app.kubernetes.io/name: aivo-ali-inference
        app.kubernetes.io/instance: aivo-ali-inference-a
    spec:
      automountServiceAccountToken: false
      securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: runtime-proxy
          image: ghcr.io/x/y@sha256:${"0".repeat(64)}
          securityContext: &hardened
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { cpu: "1", memory: 128Mi }
          ports: [{ containerPort: 9090 }]
---
apiVersion: batch/v1
kind: CronJob
metadata: { name: aivo-model-cache-sync, namespace: plane }
spec:
  jobTemplate:
    spec:
      template:
        metadata:
          labels: { app.kubernetes.io/name: aivo-model-cache-sync }
        spec:
          automountServiceAccountToken: false
          securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
          containers:
            - name: sync
              image: ghcr.io/x/y@sha256:${"0".repeat(64)}
              command: [python3, /opt/aivo/sync_model_cache.py, sync]
              args:
                - --snapshot=$(AIVO_SNAPSHOT_PATH)
                - --bucket=$(AIVO_MODEL_OBJECT_STORE_BUCKET)
                - --endpoint-url=$(AIVO_MODEL_OBJECT_STORE_ENDPOINT)
              env:
                - { name: AIVO_SNAPSHOT_PATH, value: snapshots/x }
                - name: AIVO_MODEL_OBJECT_STORE_ENDPOINT
                  valueFrom: { configMapKeyRef: { name: aivo-model-object-store, key: endpoint } }
                - name: AIVO_MODEL_OBJECT_STORE_BUCKET
                  valueFrom: { configMapKeyRef: { name: aivo-model-object-store, key: bucket } }
              securityContext:
                allowPrivilegeEscalation: false
                readOnlyRootFilesystem: true
                capabilities: { drop: ["ALL"] }
              resources:
                requests: { cpu: 100m, memory: 64Mi }
                limits: { cpu: "1", memory: 128Mi }
---
apiVersion: v1
kind: Service
metadata: { name: aivo-ali-inference-a, namespace: plane }
spec:
  type: ClusterIP
  ports: [{ port: 9090, targetPort: proxy }]
---
apiVersion: v1
kind: ConfigMap
metadata: { name: aivo-model-object-store, namespace: plane }
data:
  endpoint: http://minio.minio.svc.cluster.local:9000
  bucket: aivo-model-artifacts
`;

const FIXTURE_GATEWAY = `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: model-serving-svc
spec:
  template:
    metadata:
      labels:
        app.kubernetes.io/name: model-serving-svc
        app.kubernetes.io/instance: model-serving-svc
    spec:
      securityContext:
        runAsNonRoot: true
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: model-serving-svc
          image: ghcr.io/x/y@sha256:${"0".repeat(64)}
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop:
                - ALL
          resources:
            requests:
              cpu: 100m
              memory: 64Mi
            limits:
              cpu: "1"
              memory: 128Mi
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: model-serving-svc
spec:
  podSelector:
    matchLabels:
      app.kubernetes.io/name: model-serving-svc
      app.kubernetes.io/instance: model-serving-svc
  policyTypes:
    - Ingress
    - Egress
  ingress:
    - from:
      - podSelector:
          matchLabels:
            app.kubernetes.io/name: ai-svc
      ports:
      - port: 3000
        protocol: TCP
    - from:
      - podSelector:
          matchLabels:
            app.kubernetes.io/name: web-platform-admin
      ports:
      - port: 3000
        protocol: TCP
    - from:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: aivo-ml
        podSelector:
          matchLabels:
            app.kubernetes.io/name: training-campaign-runner
      ports:
      - port: 3000
        protocol: TCP
    - from:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: aivo-monitoring
        podSelector:
          matchLabels:
            app.kubernetes.io/name: prometheus
      ports:
      - port: 3000
        protocol: TCP
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: kube-system
          podSelector:
            matchLabels:
              k8s-app: kube-dns
      ports:
        - protocol: UDP
          port: 53
        - protocol: TCP
          port: 53
    - ports:
      - port: 9090
        protocol: TCP
      to:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: plane
        podSelector:
          matchLabels:
            app.kubernetes.io/name: aivo-ali-inference
    - ports:
      - port: 4317
        protocol: TCP
      to:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: monitoring
        podSelector:
          matchLabels:
            app.kubernetes.io/name: otel-collector
`;

/** The callers' REAL pods as the renders produce them (labels + namespace). */
const callerPodsFixture = () => ({
  "ai-svc": [{ kind: "Deployment", name: "ai-svc", namespace: null, labels: { "app.kubernetes.io/name": "ai-svc", "app.kubernetes.io/instance": "ai-svc" } }],
  "web-platform-admin": [{ kind: "Deployment", name: "web-platform-admin", namespace: "gw", labels: { "app.kubernetes.io/name": "web-platform-admin", "aivo.dev/surface": "platform-admin", "app.kubernetes.io/part-of": "aivo-platform-control-plane" } }],
  "training-campaign-runner": [{ kind: "Job", name: "training-campaign-", namespace: "aivo-ml", labels: { "app.kubernetes.io/name": "training-campaign-runner" } }],
});

const DENYLIST_FIXTURE = ["openai.com", "api.anthropic.com", "anthropic.com", "googleapis.com", "cohere.ai", "mistral.ai"];

function selfTestFixtures() {
  const problems = [];
  const detail = [];
  const ctx = { env: "test", planeNamespace: "plane", gatewayNamespace: "gw", source: "fixture", denylist: DENYLIST_FIXTURE, monitoring: DEFAULT_MONITORING_FACTS };
  const plane = () => parseYamlDocuments(FIXTURE_PLANE);
  const gateway = () => parseYamlDocuments(FIXTURE_GATEWAY);
  const expect = (name, findings, rule) => {
    const rules = new Set(findings.map((f) => f.rule));
    if (rule === null) {
      if (findings.length) problems.push(`${name}: control flagged (${findings.map((f) => `${f.rule}: ${f.message}`).join(" | ")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!rules.has(rule)) problems.push(`${name}: expected ${rule}, got ${[...rules].join(",") || "none"}`);
    else detail.push(`ok  ${name}: ${rule} detected`);
  };
  const planeCtx = { ...ctx };
  const gwCtx = { ...ctx, planeDocs: plane(), callerPods: callerPodsFixture() };

  expect("plane-control", analyzePlane(plane(), planeCtx), null);
  expect("gateway-control", analyzeGateway(gateway(), gwCtx), null);

  // Mutations on the plane.
  const mut = (docs, fn) => {
    fn(docs);
    return docs;
  };
  expect("plane-no-default-deny", analyzePlane(mut(plane(), (d) => d.splice(0, 1)), planeCtx), "NETPOL-DEFAULT-DENY-MISSING");
  expect("plane-namespace-drift", analyzePlane(mut(plane(), (d) => { d[4].metadata.namespace = "elsewhere"; }), planeCtx), "NETPOL-NAMESPACE-MISMATCH");
  expect("plane-selector-orphan", analyzePlane(mut(plane(), (d) => { d[1].spec.podSelector.matchLabels["app.kubernetes.io/name"] = "renamed"; }), planeCtx), "NETPOL-SELECTOR-ORPHAN");
  expect("plane-pod-uncovered", analyzePlane(mut(plane(), (d) => d.splice(3, 1)), planeCtx), "NETPOL-POD-UNCOVERED");
  expect("plane-ipblock", analyzePlane(mut(plane(), (d) => d[2].spec.egress.push({ to: [{ ipBlock: { cidr: "0.0.0.0/0" } }], ports: [{ protocol: "TCP", port: 443 }] })), planeCtx), "NETPOL-IPBLOCK");
  expect("plane-open-rule", analyzePlane(mut(plane(), (d) => d[1].spec.ingress.push({ ports: [{ protocol: "TCP", port: 9090 }] })), planeCtx), "NETPOL-OPEN-RULE");
  expect("plane-whole-namespace-peer", analyzePlane(mut(plane(), (d) => d[1].spec.ingress.push({ from: [{ namespaceSelector: {} }], ports: [{ protocol: "TCP", port: 9090 }] })), planeCtx), "NETPOL-OPEN-RULE");
  expect("plane-raw-port", analyzePlane(mut(plane(), (d) => { d[1].spec.ingress[0].ports[0].port = 8000; }), planeCtx), "NETPOL-RUNTIME-INGRESS-SHAPE");
  expect("plane-wrong-gateway-ns", analyzePlane(mut(plane(), (d) => { d[1].spec.ingress[0].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-services"; }), planeCtx), "NETPOL-RUNTIME-INGRESS-SHAPE");
  // Telemetry namespaces are repo facts: a scrape/OTel peer in another namespace or on another port is a finding.
  expect("plane-prometheus-ns-drift", analyzePlane(mut(plane(), (d) => { d[1].spec.ingress[1].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "monitoring"; }), planeCtx), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("plane-otel-ns-drift", analyzePlane(mut(plane(), (d) => { d[2].spec.egress[1].to[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-monitoring"; }), planeCtx), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("plane-otel-port-drift", analyzePlane(mut(plane(), (d) => { d[2].spec.egress[1].ports[0].port = 4318; }), planeCtx), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("plane-facts-drift-detected", analyzePlane(plane(), { ...planeCtx, monitoring: { prometheusNamespace: "observability", otelNamespace: "monitoring", otelPort: 4317 } }), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("plane-runtime-egress-extra", analyzePlane(mut(plane(), (d) => d[2].spec.egress.push({ to: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "minio" } }, podSelector: { matchLabels: { app: "minio" } } }], ports: [{ protocol: "TCP", port: 9000 }] })), planeCtx), "NETPOL-RUNTIME-EGRESS-SHAPE");
  expect("plane-sync-egress-cidr", analyzePlane(mut(plane(), (d) => { d[3].spec.egress[1].to = [{ ipBlock: { cidr: "0.0.0.0/0", except: ["10.0.0.0/8"] } }]; d[3].spec.egress[1].ports = [{ protocol: "TCP", port: 443 }]; }), planeCtx), "NETPOL-SYNC-EGRESS-SHAPE");
  // The synchronizer WORKLOAD must talk to the peer the policy allows (endpoint resolved through env + ConfigMap).
  const syncContainer = (d) => d[5].spec.jobTemplate.spec.template.spec.containers[0];
  expect("plane-sync-no-endpoint", analyzePlane(mut(plane(), (d) => { syncContainer(d).args = syncContainer(d).args.filter((a) => !a.startsWith("--endpoint-url")); }), planeCtx), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  expect("plane-sync-public-endpoint", analyzePlane(mut(plane(), (d) => { d[7].data.endpoint = "https://s3.us-east-1.amazonaws.com"; }), planeCtx), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  expect("plane-sync-endpoint-port", analyzePlane(mut(plane(), (d) => { d[7].data.endpoint = "http://minio.minio.svc.cluster.local:9443"; }), planeCtx), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  expect("plane-sync-endpoint-namespace", analyzePlane(mut(plane(), (d) => { d[7].data.endpoint = "http://minio.storage.svc.cluster.local:9000"; }), planeCtx), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  expect("plane-sync-endpoint-unresolved", analyzePlane(mut(plane(), (d) => { syncContainer(d).env = syncContainer(d).env.filter((e) => e.name !== "AIVO_MODEL_OBJECT_STORE_ENDPOINT"); }), planeCtx), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  expect("plane-sync-endpoint-inline-value", analyzePlane(mut(plane(), (d) => { syncContainer(d).args = ["--endpoint-url", "http://minio.minio.svc:9000"]; }), planeCtx), null);
  expect("plane-hosted-fqdn", analyzePlane(mut(plane(), (d) => d.push({ apiVersion: "cilium.io/v2", kind: "NetworkPolicy", metadata: { name: "fqdn", namespace: "plane" }, spec: { podSelector: { matchLabels: { "app.kubernetes.io/name": "aivo-ali-inference" } }, policyTypes: ["Egress"], egress: [{ to: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "kube-system" } }, podSelector: { matchLabels: { "k8s-app": "kube-dns" } } }], ports: [{ protocol: "UDP", port: 53 }, { protocol: "TCP", port: 53 }], toFQDNs: [{ matchName: "api.openai.com" }] }] } })), planeCtx), "NETPOL-HOSTED-PROVIDER-REF");
  expect("plane-sec-root", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.securityContext.runAsNonRoot = false; }), planeCtx), "SEC-RUN-AS-ROOT");
  expect("plane-sec-rootfs", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.containers[0].securityContext.readOnlyRootFilesystem = false; }), planeCtx), "SEC-WRITABLE-ROOTFS");
  expect("plane-sec-privesc", analyzePlane(mut(plane(), (d) => { delete d[4].spec.template.spec.containers[0].securityContext.allowPrivilegeEscalation; }), planeCtx), "SEC-PRIVILEGE-ESCALATION");
  expect("plane-sec-hostnet", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.hostNetwork = true; }), planeCtx), "SEC-HOST-NAMESPACE");
  expect("plane-sec-resources", analyzePlane(mut(plane(), (d) => { delete d[4].spec.template.spec.containers[0].resources.limits; }), planeCtx), "SEC-RESOURCES");
  expect("plane-sec-image", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.containers[0].image = "ghcr.io/x/y:latest"; }), planeCtx), "SEC-IMAGE-UNPINNED");
  expect("plane-sec-hostport", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.containers[0].ports[0].hostPort = 9090; }), planeCtx), "SEC-HOST-PORT");
  expect("plane-sec-nodeport", analyzePlane(mut(plane(), (d) => { d[6].spec.type = "NodePort"; }), planeCtx), "SEC-PUBLIC-SERVICE");
  expect("plane-sec-sa-token", analyzePlane(mut(plane(), (d) => { delete d[4].spec.template.spec.automountServiceAccountToken; }), planeCtx), "SEC-SA-TOKEN");
  expect("plane-sec-seccomp", analyzePlane(mut(plane(), (d) => { delete d[4].spec.template.spec.securityContext.seccompProfile; }), planeCtx), "SEC-SECCOMP");
  expect("plane-sec-caps", analyzePlane(mut(plane(), (d) => { d[4].spec.template.spec.containers[0].securityContext.capabilities.drop = ["NET_RAW"]; }), planeCtx), "SEC-CAPABILITIES");

  // Mutations on the gateway.
  expect("gateway-no-policy", analyzeGateway(mut(gateway(), (d) => d.splice(1, 1)), gwCtx), "NETPOL-GATEWAY-MISSING");
  expect("gateway-selector-drift", analyzeGateway(mut(gateway(), (d) => { d[1].spec.podSelector.matchLabels["app.kubernetes.io/instance"] = "other"; }), gwCtx), "NETPOL-GATEWAY-MISSING");
  expect("gateway-ingress-only", analyzeGateway(mut(gateway(), (d) => { d[1].spec.policyTypes = ["Ingress"]; }), gwCtx), "NETPOL-GATEWAY-MISSING");
  expect("gateway-ipblock", analyzeGateway(mut(gateway(), (d) => d[1].spec.egress.push({ to: [{ ipBlock: { cidr: "0.0.0.0/0" } }], ports: [{ protocol: "TCP", port: 443 }] })), gwCtx), "NETPOL-IPBLOCK");
  // External database: exactly the inventoried host /32 on 5432 is admitted; anything wider is not.
  const dbCtx = { ...gwCtx, externalDatabaseHosts: ["10.0.0.1"] };
  const dbRule = (cidr, port = 5432, extra = {}) => (d) => d[1].spec.egress.push({ to: [{ ipBlock: { cidr, ...extra } }], ports: [{ protocol: "TCP", port }] });
  expect("gateway-external-db-control", analyzeGateway(mut(gateway(), dbRule("10.0.0.1/32")), dbCtx), null);
  expect("gateway-external-db-not-inventoried", analyzeGateway(mut(gateway(), dbRule("10.0.0.1/32")), gwCtx), "NETPOL-IPBLOCK");
  expect("gateway-external-db-wider-cidr", analyzeGateway(mut(gateway(), dbRule("10.0.0.0/24")), dbCtx), "NETPOL-IPBLOCK");
  expect("gateway-external-db-other-host", analyzeGateway(mut(gateway(), dbRule("10.0.0.9/32")), dbCtx), "NETPOL-IPBLOCK");
  expect("gateway-external-db-other-port", analyzeGateway(mut(gateway(), dbRule("10.0.0.1/32", 443)), dbCtx), "NETPOL-IPBLOCK");
  expect("gateway-external-db-except", analyzeGateway(mut(gateway(), dbRule("10.0.0.1/32", 5432, { except: [] })), dbCtx), "NETPOL-IPBLOCK");
  expect("gateway-external-db-twice", analyzeGateway(mut(gateway(), (d) => { dbRule("10.0.0.1/32")(d); dbRule("10.0.0.1/32")(d); }), dbCtx), "NETPOL-IPBLOCK");
  expect("gateway-open-ingress", analyzeGateway(mut(gateway(), (d) => d[1].spec.ingress.push({ from: [{ podSelector: {} }], ports: [{ protocol: "TCP", port: 3000 }] })), gwCtx), "NETPOL-OPEN-RULE");
  expect("gateway-unknown-caller", analyzeGateway(mut(gateway(), (d) => { d[1].spec.ingress[0].from[0].podSelector.matchLabels["app.kubernetes.io/name"] = "web-learner"; }), gwCtx), "NETPOL-GATEWAY-SHAPE");
  // Closed caller set: a MISSING caller and an EXTRA caller are both findings.
  expect("gateway-missing-caller", analyzeGateway(mut(gateway(), (d) => d[1].spec.ingress.splice(1, 1)), gwCtx), "NETPOL-GATEWAY-SHAPE");
  expect("gateway-extra-caller", analyzeGateway(mut(gateway(), (d) => d[1].spec.ingress.push({ from: [{ podSelector: { matchLabels: { "app.kubernetes.io/name": "web-learner" } } }], ports: [{ protocol: "TCP", port: 3000 }] })), gwCtx), "NETPOL-GATEWAY-SHAPE");
  expect("gateway-cross-ns-caller-without-namespace", analyzeGateway(mut(gateway(), (d) => { delete d[1].spec.ingress[2].from[0].namespaceSelector; }), gwCtx), "NETPOL-GATEWAY-SHAPE");
  // Caller peers must select the callers' REAL rendered pods.
  expect("gateway-caller-label-drift", analyzeGateway(gateway(), { ...gwCtx, callerPods: { ...callerPodsFixture(), "web-platform-admin": [{ kind: "Deployment", name: "web-platform-admin", namespace: "gw", labels: { "app.kubernetes.io/name": "platform-admin" } }] } }), "NETPOL-CALLER-MISMATCH");
  expect("gateway-caller-namespace-drift", analyzeGateway(gateway(), { ...gwCtx, callerPods: { ...callerPodsFixture(), "training-campaign-runner": [{ kind: "Job", name: "training-campaign-", namespace: "ml", labels: { "app.kubernetes.io/name": "training-campaign-runner" } }] } }), "NETPOL-CALLER-MISMATCH");
  expect("gateway-caller-no-pods", analyzeGateway(gateway(), { ...gwCtx, callerPods: { ...callerPodsFixture(), "ai-svc": [] } }), "NETPOL-CALLER-MISMATCH");
  expect("gateway-caller-peer-too-narrow", analyzeGateway(mut(gateway(), (d) => { d[1].spec.ingress[0].from[0].podSelector.matchLabels["app.kubernetes.io/instance"] = "ai-svc-canary"; }), gwCtx), "NETPOL-CALLER-MISMATCH");
  expect("gateway-caller-render-unavailable-is-not-a-finding", analyzeGateway(gateway(), { ...gwCtx, callerPods: null }), null);
  expect("gateway-prometheus-ns-drift", analyzeGateway(mut(gateway(), (d) => { d[1].spec.ingress[3].from[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "monitoring"; }), gwCtx), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("gateway-otel-ns-drift", analyzeGateway(mut(gateway(), (d) => { d[1].spec.egress[2].to[0].namespaceSelector.matchLabels["kubernetes.io/metadata.name"] = "aivo-monitoring"; }), gwCtx), "NETPOL-MONITORING-NAMESPACE-MISMATCH");
  expect("gateway-no-dns", analyzeGateway(mut(gateway(), (d) => d[1].spec.egress.splice(0, 1)), gwCtx), "NETPOL-GATEWAY-SHAPE");
  expect("gateway-no-runtime", analyzeGateway(mut(gateway(), (d) => d[1].spec.egress.splice(1, 1)), gwCtx), "NETPOL-GATEWAY-SHAPE");
  expect("gateway-runtime-raw-port", analyzeGateway(mut(gateway(), (d) => { d[1].spec.egress[1].ports[0].port = 8000; }), gwCtx), "NETPOL-GATEWAY-SHAPE");
  expect("gateway-runtime-label-drift", analyzeGateway(mut(gateway(), (d) => { d[1].spec.egress[1].to[0].podSelector.matchLabels["app.kubernetes.io/name"] = "vllm"; }), gwCtx), "NETPOL-CROSS-PATH-MISMATCH");
  expect("gateway-plane-ns-drift", analyzeGateway(gateway(), { ...gwCtx, planeNamespace: "plane-other" }), "NETPOL-GATEWAY-SHAPE");
  expect("plane-gateway-ns-drift", analyzeGateway(gateway(), { ...gwCtx, gatewayNamespace: "gw-other" }), "NETPOL-CROSS-PATH-MISMATCH");
  expect("plane-gateway-label-drift", analyzeGateway(mut(gateway(), (d) => { d[0].spec.template.metadata.labels["app.kubernetes.io/name"] = "model-gateway"; d[1].spec.podSelector.matchLabels["app.kubernetes.io/name"] = "model-gateway"; }), gwCtx), "NETPOL-CROSS-PATH-MISMATCH");
  expect("gateway-hosted-ref", analyzeGateway(mut(gateway(), (d) => { d[1].metadata.annotations = { "egress.aivo.dev/allow": "api.openai.com" }; }), gwCtx), "NETPOL-HOSTED-PROVIDER-REF");
  expect("gateway-sec-image", analyzeGateway(mut(gateway(), (d) => { d[0].spec.template.spec.containers[0].image = "ghcr.io/x/y:sha-abc"; }), gwCtx), "SEC-IMAGE-UNPINNED");

  // Probe parity.
  const conf = parseYamlDocuments("apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: netpol-conformance-probe\ndata:\n  probe.py: |\n    " + "x".repeat(120) + "\n");
  const podOk = parseYamlDocuments(`apiVersion: v1\nkind: Pod\nmetadata:\n  name: t\n  annotations:\n    helm.sh/hook: test\nspec:\n  containers:\n    - name: c\n      command:\n        - python3\n        - -c\n        - |\n          ${"x".repeat(120)}\n      env:\n        - name: AIVO_NETPOL_EXPECT_DENIED\n          value: a:1\n        - name: AIVO_NETPOL_EXPECT_ALLOWED\n          value: b:2\n`);
  expect("probe-parity-control", checkConformanceProbeParity(podOk, conf, "fixture"), null);
  const syncJob = (allowed) => parseYamlDocuments(`apiVersion: batch/v1\nkind: Job\nmetadata: { name: netpol-conformance-cache-sync }\nspec:\n  template:\n    metadata: { labels: { app.kubernetes.io/name: aivo-model-cache-sync } }\n    spec:\n      containers:\n        - name: probe\n          env:\n            - { name: AIVO_NETPOL_EXPECT_ALLOWED_IF_PRESENT, value: "${allowed}" }\n`);
  const syncEp = resolveSyncEndpoint(plane());
  if (!syncEp || syncEp.host !== "minio.minio.svc.cluster.local" || syncEp.port !== 9000) problems.push(`resolveSyncEndpoint: got ${JSON.stringify(syncEp)}`);
  else detail.push("ok  resolveSyncEndpoint: $(VAR) resolved through the rendered ConfigMap");
  expect("sync-conformance-parity-control", checkSyncConformanceParity(syncJob("minio.minio.svc.cluster.local:9000"), syncEp, "fixture"), null);
  expect("sync-conformance-parity-drift", checkSyncConformanceParity(syncJob("minio.minio.svc.cluster.local:9001"), syncEp, "fixture"), "NETPOL-SYNC-ENDPOINT-MISMATCH");
  const podDrift = JSON.parse(JSON.stringify(podOk));
  podDrift[0].spec.containers[0].command[2] += "# drift\n";
  expect("probe-parity-drift", checkConformanceProbeParity(podDrift, conf, "fixture"), "NETPOL-CONFORMANCE-PROBE-DRIFT");

  // Telemetry fact resolvers: fail closed on no / conflicting facts; parse the in-cluster forms.
  const rule = (ns) => ({ kind: "PrometheusRule", metadata: ns ? { name: "r", namespace: ns } : { name: "r" } });
  const promOk = prometheusNamespaceOf([{ file: "a.yaml", docs: [rule("aivo-monitoring")] }, { file: "b.yaml", docs: [rule(null)] }, { file: "c.yaml", docs: [rule("aivo-monitoring")] }]);
  if (promOk.namespace !== "aivo-monitoring" || promOk.sources.length !== 2) problems.push(`prometheusNamespaceOf: got ${JSON.stringify(promOk)}`);
  else detail.push("ok  prometheusNamespaceOf: one namespace across files, un-namespaced rules ignored");
  for (const [name, entries] of [["prometheus-ns-conflict", [{ file: "a.yaml", docs: [rule("aivo-monitoring")] }, { file: "b.yaml", docs: [rule("monitoring")] }]], ["prometheus-ns-none", [{ file: "a.yaml", docs: [rule(null)] }]]]) {
    try {
      prometheusNamespaceOf(entries);
      problems.push(`${name}: resolver did not fail closed`);
    } catch (e) {
      detail.push(`ok  ${name}: resolver refused (${e.message.slice(0, 50)})`);
    }
  }
  const otelOk = otelEndpointOf("http://otel-collector.monitoring:4317", "fixture");
  const otelFqdn = otelEndpointOf("http://otel-collector.monitoring.svc.cluster.local:4317", "fixture");
  if (otelOk.namespace !== "monitoring" || otelOk.port !== 4317 || otelFqdn.namespace !== "monitoring" || otelFqdn.service !== "otel-collector") problems.push(`otelEndpointOf: got ${JSON.stringify([otelOk, otelFqdn])}`);
  else detail.push("ok  otelEndpointOf: short and FQDN in-cluster forms");
  for (const [name, raw] of [["otel-missing", undefined], ["otel-not-url", "otel-collector:4317"], ["otel-external-host", "https://otlp.example.com:4317"]]) {
    try {
      otelEndpointOf(raw, "fixture");
      problems.push(`${name}: resolver did not fail closed`);
    } catch (e) {
      detail.push(`ok  ${name}: resolver refused (${e.message.slice(0, 50)})`);
    }
  }

  // Parser: the subset must THROW on what it cannot represent (fail closed).
  const mustThrow = (name, text) => {
    try {
      parseYamlDocuments(text);
      problems.push(`${name}: parser accepted unsupported YAML`);
    } catch (e) {
      if (e instanceof YamlSubsetError) detail.push(`ok  ${name}: parser refused (${e.message.slice(0, 60)})`);
      else problems.push(`${name}: unexpected error ${e.message}`);
    }
  };
  mustThrow("parser-merge-key", "a: &x\n  b: 1\nc:\n  <<: *x\n");
  mustThrow("parser-bad-indent", "a:\n  b: 1\n c: 2\n");
  mustThrow("parser-alias-before-anchor", "a: *nope\n");
  mustThrow("parser-duplicate-key", "a: 1\na: 2\n");
  const parsed = parseYamlDocuments("a: &l\n  x: \"q\\\"z\"\n  y: 'it''s'\nb: *l\nc:\n- 1\n- k: v\n  w: [1, {z: 2}]\nd: |\n  line1\n  line2\ne: >-\n  folded\n  text\nf: 0.5\ng: '007'\n");
  const want = { a: { x: 'q"z', y: "it's" }, b: { x: 'q"z', y: "it's" }, c: [1, { k: "v", w: [1, { z: 2 }] }], d: "line1\nline2\n", e: "folded text", f: 0.5, g: "007" };
  const cont = parseYamlDocuments("m:\n  note: a long plain scalar that\n    wraps onto the next line\n  after: 1\nlist:\n- first item\n  continues\n- second\n");
  const wantCont = { m: { note: "a long plain scalar that wraps onto the next line", after: 1 }, list: ["first item continues", "second"] };
  if (JSON.stringify(cont[0]) !== JSON.stringify(wantCont)) problems.push(`parser-continuation: got ${JSON.stringify(cont[0])}`);
  else detail.push("ok  parser-continuation: folded plain scalars");
  const flowQ = parseYamlDocuments('r: { cpu: "8", memory: 64Gi, "nvidia.com/gpu": 1, env: [{ name: X, value: "1" }] }\n');
  const wantFlowQ = { r: { cpu: "8", memory: "64Gi", "nvidia.com/gpu": 1, env: [{ name: "X", value: "1" }] } };
  if (JSON.stringify(flowQ[0]) !== JSON.stringify(wantFlowQ)) problems.push(`parser-flow-quoted: got ${JSON.stringify(flowQ[0])}`);
  else detail.push("ok  parser-flow-quoted: quoted numerics in flow style stay strings");
  if (JSON.stringify(parsed[0]) !== JSON.stringify(want)) problems.push(`parser-shapes: got ${JSON.stringify(parsed[0])}`);
  else detail.push("ok  parser-shapes: anchors, quotes, flow, block scalars");

  return { ok: problems.length === 0, problems, detail };
}

/** Cross-check the subset parser against PyYAML on real renders (when available). */
function crossCheckParser(renders) {
  const py = spawnSync("python3", ["-c", "import yaml"], { stdio: "pipe" });
  if (py.status !== 0) return { ran: false, reason: "python3+PyYAML unavailable", problems: [] };
  const problems = [];
  for (const [name, text] of Object.entries(renders)) {
    const r = spawnSync("python3", ["-c", "import json,sys,yaml\nprint(json.dumps([d for d in yaml.safe_load_all(sys.stdin.read()) if d is not None], sort_keys=True))"], { input: text, encoding: "utf8" });
    if (r.status !== 0) {
      problems.push(`${name}: PyYAML failed: ${r.stderr.slice(0, 200)}`);
      continue;
    }
    const canon = (v) => JSON.stringify(v, (k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val));
    const ours = canon(parseYamlDocuments(text));
    const theirs = canon(JSON.parse(r.stdout));
    if (ours !== theirs) {
      let k = 0;
      while (k < ours.length && k < theirs.length && ours[k] === theirs[k]) k++;
      problems.push(`${name}: subset parser disagrees with PyYAML at char ${k}: ours=…${ours.slice(Math.max(0, k - 40), k + 60)}… theirs=…${theirs.slice(Math.max(0, k - 40), k + 60)}…`);
    }
  }
  return { ran: true, reason: null, problems };
}

/* ------------------------------------------------------------------------ */
/* Main                                                                      */
/* ------------------------------------------------------------------------ */

function writeFindings(findings) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) => (a.file + a.rule + a.message).localeCompare(b.file + b.rule + b.message)),
    summary: { total: findings.length },
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

export function runGate({ log = console.log } = {}) {
  const findings = [];
  const tools = { kustomize: have("kustomize"), helm: have("helm") };
  const denylist = loadHostedProviderDenylist();
  const envs = environments();
  const renders = {};
  if (!tools.kustomize) findings.push(finding("scripts/ci/check-network-policy-render.mjs", "RENDER-TOOL-MISSING", "kustomize is not on PATH; the plane render cannot be proven"));
  if (!tools.helm) findings.push(finding("scripts/ci/check-network-policy-render.mjs", "RENDER-TOOL-MISSING", "helm is not on PATH; the gateway render cannot be proven"));
  const conformanceDocs = parseYamlDocuments(fs.readFileSync(CONFORMANCE_JOB, "utf8"));
  findings.push(...scanWorkloadSecurity(conformanceDocs, path.relative(ROOT, CONFORMANCE_JOB), { requireNoServiceAccountToken: true }));
  for (const [env, gatewayNamespace] of Object.entries(envs)) {
    const planeNamespace = PLANE_NAMESPACES[env];
    if (!planeNamespace) {
      findings.push(finding("infra/k8s/overlays/model-serving", "NETPOL-NAMESPACE-MISMATCH", `no model-plane overlay namespace known for environment ${env}`));
      continue;
    }
    // Telemetry namespaces are read from the repo (PrometheusRule namespace; OTEL_EXPORTER_OTLP_ENDPOINT), never assumed.
    let monitoring;
    try {
      monitoring = resolveMonitoringFacts(env);
      log(`  telemetry facts (${env}): scraper ns ${monitoring.prometheusNamespace} (${monitoring.prometheusSources.length} PrometheusRule files); otel-collector ${monitoring.otelNamespace}:${monitoring.otelPort} (${monitoring.otelSource})`);
    } catch (e) {
      findings.push(finding("infra/prometheus", "NETPOL-MONITORING-NAMESPACE-MISMATCH", `cannot derive the telemetry namespaces for ${env}: ${e.message}`));
      continue;
    }
    let planeDocs = null;
    if (tools.kustomize) {
      const src = `infra/k8s/overlays/model-serving/${env}`;
      try {
        const text = renderPlane(env);
        renders[`plane-${env}`] = text;
        planeDocs = parseYamlDocuments(text);
        findings.push(...analyzePlane(planeDocs, { env, planeNamespace, gatewayNamespace, source: src, denylist, monitoring }));
        findings.push(...checkSyncConformanceParity(conformanceDocs, resolveSyncEndpoint(planeDocs), path.relative(ROOT, CONFORMANCE_JOB)));
        log(`  rendered ${src}: ${planeDocs.length} objects`);
      } catch (e) {
        findings.push(finding(src, "RENDER-TOOL-MISSING", `kustomize build failed: ${String(e.stderr || e.message).slice(0, 300)}`));
      }
    }
    if (tools.helm) {
      const src = `infra/helm/aivo-service/values-${env}-${GATEWAY_SERVICE}.yaml`;
      // The callers' REAL pods (Helm ai-svc, kustomize platform-admin, the training Job template).
      const callerPods = renderCallerPods(env, gatewayNamespace, tools, (f) => findings.push(f), renders);
      for (const [caller, pods] of Object.entries(callerPods)) log(`  rendered caller ${caller} (${env}): ${pods.length} pod template(s) in ${[...new Set(pods.map((t) => t.namespace ?? gatewayNamespace))].join(",")}`);
      try {
        const text = renderGateway(env, gatewayNamespace);
        renders[`gateway-${env}`] = text;
        const gatewayDocs = parseYamlDocuments(text);
        findings.push(...analyzeGateway(gatewayDocs, { env, gatewayNamespace, planeNamespace, planeDocs: planeDocs ?? [], callerPods, source: src, denylist, monitoring, externalDatabaseHosts: resolveExternalDatabaseHosts() }));
        findings.push(...checkConformanceProbeParity(gatewayDocs, conformanceDocs, src));
        log(`  rendered helm ${GATEWAY_SERVICE} (${env}): ${gatewayDocs.length} objects`);
      } catch (e) {
        findings.push(finding(src, "RENDER-TOOL-MISSING", `helm template failed: ${String(e.stderr || e.message).slice(0, 300)}`));
      }
      // The chart must REFUSE an ipBlock egress rule for the gateway (fail closed in the template itself).
      try {
        renderGateway(env, gatewayNamespace, ["--set", "networkPolicy.egress.rules[0].to[0].ipBlock.cidr=0.0.0.0/0"]);
        findings.push(finding(src, "NETPOL-IPBLOCK", "helm template ACCEPTED an injected ipBlock egress rule; networkPolicy.forbidIpBlockEgress is not enforced"));
      } catch {
        log(`  helm refused injected ipBlock for ${env} (forbidIpBlockEgress enforced)`);
      }
      // externalDatabaseHost must refuse anything but one private IPv4 address.
      for (const bad of ["8.8.8.8", "10.0.0.0/8", "db1.example.com"]) {
        try {
          renderGateway(env, gatewayNamespace, ["--set", `networkPolicy.egress.externalDatabaseHost=${bad}`]);
          findings.push(finding(src, "NETPOL-IPBLOCK", `helm template ACCEPTED networkPolicy.egress.externalDatabaseHost=${bad}`));
        } catch {
          log(`  helm refused externalDatabaseHost=${bad} for ${env}`);
        }
      }
    }
  }
  return { findings, renders, tools };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const jsonOut = args.has("--json");
  const selfTestOnly = args.has("--self-test");
  const self = selfTestFixtures();

  if (selfTestOnly) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    // Parser cross-check against PyYAML on the real renders when the tools exist.
    let cross = { ran: false, reason: "render tools unavailable", problems: [] };
    if (have("kustomize") && have("helm")) {
      const renders = {};
      const envs = environments();
      for (const [env, ns] of Object.entries(envs)) {
        try {
          renders[`plane-${env}`] = renderPlane(env);
          renders[`gateway-${env}`] = renderGateway(env, ns);
          renderCallerPods(env, ns, { kustomize: true, helm: true }, (f) => self.problems.push(`caller render failed: ${f.message}`), renders);
        } catch (e) {
          self.problems.push(`render for cross-check failed (${env}): ${String(e.stderr || e.message).slice(0, 200)}`);
        }
      }
      renders["conformance"] = fs.readFileSync(CONFORMANCE_JOB, "utf8");
      renders["inference-replicas"] = fs.readFileSync(path.join(PLANE_BASE, "inference-replicas.yaml"), "utf8");
      renders["model-cache"] = fs.readFileSync(path.join(PLANE_BASE, "model-cache.yaml"), "utf8");
      renders["networkpolicy"] = fs.readFileSync(path.join(PLANE_BASE, "networkpolicy.yaml"), "utf8");
      cross = crossCheckParser(renders);
      if (cross.ran) {
        for (const p of cross.problems) {
          self.problems.push(`parser cross-check: ${p}`);
          console.error(`[self-test] FAIL parser cross-check: ${p}`);
        }
        if (!cross.problems.length) console.log(`[self-test] ok  parser cross-check vs PyYAML on ${Object.keys(renders).length} real documents`);
      }
    }
    if (!cross.ran) console.log(`[self-test] SKIPPED parser cross-check vs PyYAML: ${cross.reason} (structural self-test still ran)`);
    const ok = self.problems.length === 0;
    console.log(ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length}`);
    process.exit(ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) findings.push(finding("scripts/ci/check-network-policy-render.mjs", "SELF-TEST", `detector broken, gate fails closed: ${p}`));
  }
  const gate = runGate({ log: jsonOut ? () => {} : console.log });
  findings.push(...gate.findings);
  const doc = writeFindings(findings);
  if (jsonOut) process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  else {
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; tools kustomize=${gate.tools.kustomize} helm=${gate.tools.helm}`);
    for (const f of doc.findings) console.log(`[${f.severity}] ${f.file} (${f.rule}) ${f.message}`);
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

// Import-safe for unit tests and for check-model-serving-manifests.mjs; executable as the CI gate.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
