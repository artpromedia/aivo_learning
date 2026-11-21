/**
 * Source inventory, not runtime/release or visual evidence. No dependencies; Node 24.
 * Route hints remove route groups and parallel slots, preserve dynamic segments,
 * and accept both app/ and src/app/. Surviving handoff paths must match exactly.
 * Classification precedence: retired, redirect, fixture path segment, platform
 * control plane/internal-only staff-ops, feature gate in page/ancestor layout,
 * public shell, authenticated fallback. Org admin and (staff) are customer roles,
 * NOT internal (see web admin/layout.tsx and (staff)/layout.tsx).
 * Middleware explicitly delegates auth to pages; there is no public-route list.
 * Public shells are (marketing), (campaign), (auth), shop, help-center; explicit
 * public platform exceptions come from admin-isolation.ts. Other public entry
 * points need an explicit classification review rather than presumed access.
 * Feature gates: flag/isEnabled calls, flags passed to UI, visibility guards,
 * or env-backed conditional notFound; these
 * are static candidates, not a claim that the flag is enabled in any environment.
 * Redirect-only pages call redirect/permanentRedirect without JSX rendering.
 * Literal next.config redirects/rewrites are matched (including :param/*); a
 * rewrite is labelled redirect for this ledger, not claimed to be an HTTP 3xx.
 * Config-only entries are listed separately, never invented as page files.
 * Rename heuristic: same app + route, different file, uniquely paired. We do
 * not guess content similarity when the historical blob is unavailable locally.
 * Native: primary role mappings retain handoff semantics; global routes and
 * query destinations are aliases. Contract-only components are native-only;
 * destination comes from useRouteIntent evidence, otherwise unknown (blank).
 * Separate surface counts are file counts, may overlap, and use static markers;
 * lists are included for auditability. Test files/build/vendor are excluded;
 * app pages in fixture/test directories remain enumerated.
 * Summary HEAD is informational and excluded ONLY from --check comparison, so
 * committing generated files does not make them stale. All other bytes checked.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { collectHosts, deploymentOrigins, hostColumns } from './hosts.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = 'docs/design-remediation/';
const apps = ['web', 'shop', 'help-center', 'platform-admin'];
const roles = ['learner', 'parent', 'caregiver', 'teacher', 'therapist'];
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const pending = 'pending integration';

export function parseCsv(input) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(cell.replace(/\r$/, '')); cell = '';
      if (c === '\n') { rows.push(row); row = []; }
    } else cell += c;
  }
  if (quoted) throw new Error('Unterminated CSV quote');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const headers = rows.shift() ?? [];
  return rows.filter((r) => r.some(Boolean)).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

export function csv(columns, rows) {
  const escape = (v) => /[",\n\r]/.test(String(v ?? '')) ? `"${String(v).replaceAll('"', '""')}"` : String(v ?? '');
  return [columns, ...rows.map((r) => columns.map((c) => r[c]))].map((r) => r.map(escape).join(',')).join('\n') + '\n';
}

export function deriveRoute(file) {
  const match = file.replaceAll('\\', '/').match(/^apps\/[^/]+\/(?:src\/)?app\/(?:(.*)\/)?page\.(?:tsx?|jsx?)$/);
  if (!match) throw new Error(`Not an app page: ${file}`);
  return '/' + (match[1] ?? '').split('/').filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@')).join('/');
}

export function classify({ app, source_file = '', route_template = '', body = '', redirect = false, retired = false, publicRoutes = [] }) {
  const result = (classification, classification_basis) => ({ classification, classification_basis });
  if (retired) return result('retired', 'handoff source file no longer exists');
  if (redirect) return result('redirect', 'redirect-only page or matching next.config redirect/rewrite');
  if (/(?:^|\/)(?:dev|demo|fixtures?|__tests?__|__test[^/]*)(?:\/|$)/i.test(source_file)) return result('fixture', 'development/demo/fixture path segment');
  if (app === 'platform-admin') return result('internal', 'isolated platform-admin control plane');
  if (/\/(?:staff-ops|internal)(?:\/|$)/.test(route_template)) return result('internal', 'internal-only operations path');
  const code = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/\b(?:isEnabled|is\w*FlagEnabled|isFeatureEnabled|featureFlag|featureEnabled|requireFeature)\s*\(/i.test(code) || /\bflags\.[A-Za-z]+/.test(code) || /\b\w*(?:Visible|Enabled)\s*\([^)]*\)[\s\S]{0,160}notFound\s*\(/.test(code) || /process\.env\.[A-Z_]*(?:FLAG|ENABLE)[A-Z_]*[\s\S]{0,200}notFound\s*\(/.test(code)) return result('feature-gated', 'static feature gate/flag-controlled UI in page or ancestor layout');
  if (['shop', 'help-center'].includes(app) || /\/\((?:marketing|campaign|auth)\)\//.test(source_file) || publicRoutes.includes(route_template)) return result('public', 'public app/shell or middleware admin-isolation public exception');
  return result('authenticated', 'page-enforced auth; no public shell/exception (middleware delegates protection)');
}

export function diffRows(current, baseline) {
  const used = new Set();
  const rows = current.map((row) => {
    let index = baseline.findIndex((b, i) => !used.has(i) && b.app === row.app && b.source_file === row.source_file);
    let status = index >= 0 ? 'unchanged' : 'added';
    if (index < 0) {
      const candidates = baseline.map((b, i) => ({ b, i })).filter(({ b, i }) => !used.has(i) && b.app === row.app && b.route_template === row.route_template && !current.some((c) => c.app === b.app && c.source_file === b.source_file));
      if (candidates.length === 1) { index = candidates[0].i; status = `renamed_from:${baseline[index].source_file}`; }
    }
    if (index >= 0) used.add(index);
    return { ...row, diff_status: row.classification === 'redirect' ? 'redirect' : status };
  });
  return [...rows, ...baseline.filter((_, i) => !used.has(i)).map((b) => ({ ...b, ...classify({ retired: true }), diff_status: 'retired' }))];
}

function walk(dir) {
  if (!existsSync(path.join(root, dir))) return [];
  return readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap((e) => {
    if (/^(?:node_modules|\.next.*|dist|build|coverage|__mocks__|\.git)$/.test(e.name)) return [];
    const file = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(file) : e.isFile() && !/\.(?:test|spec)\.[^.]+$/.test(file) ? [file] : [];
  });
}

// Read data literals without executing TypeScript or importing application code.
export function literal(source, name) {
  const start = source.indexOf('export const ' + name);
  if (start < 0) throw new Error(`Missing declaration: ${name}`);
  const equal = source.indexOf('=', start);
  const tokens = source.slice(equal + 1).match(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_$][\w$-]*|[{}[\]:,]|\S/g) ?? [];
  let i = 0;
  const skip = () => { while (/^\/[*\/]/.test(tokens[i] ?? '')) i++; };
  function value() {
    skip(); const t = tokens[i++];
    if (t === '{' || t === '[') {
      const end = t === '{' ? '}' : ']'; const out = t === '{' ? {} : [];
      skip();
      while (tokens[i] !== end) {
        if (i >= tokens.length) throw new Error(`Unterminated literal: ${name}`);
        if (t === '{') { const key = value(); skip(); if (tokens[i++] !== ':') throw new Error(`Expected colon: ${name}`); out[key] = value(); }
        else out.push(value());
        skip(); if (tokens[i] === ',') { i++; skip(); } else if (tokens[i] !== end) throw new Error(`Unsupported literal: ${name}`);
      }
      i++; return out;
    }
    if (t?.startsWith('"')) return JSON.parse(t);
    if (t?.startsWith("'")) return t.slice(1, -1);
    if (/^[\w$-]+$/.test(t ?? '')) return t;
    throw new Error(`Unsupported token ${t}: ${name}`);
  }
  return value();
}

function configEntries(app) {
  const file = [`apps/${app}/next.config.mjs`, `apps/${app}/next.config.js`, `apps/${app}/next.config.ts`].find((f) => existsSync(path.join(root, f)));
  if (!file) return [];
  const text = read(file);
  return [...text.matchAll(/\bsource:\s*["']([^"']+)["']\s*,\s*destination:\s*(["'`])([\s\S]*?)\2/g)].map((m) => ({ app, source: m[1], destination: m[3], file }));
}

export function matchesConfig(route, pattern) {
  const escaped = pattern.split('/').map((s) => s.startsWith(':') ? (s.endsWith('*') ? '(?:/.*)?' : '/[^/]+') : s ? '/' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '').join('');
  return new RegExp(`^${escaped || '/'}$`).test(route);
}

function nativeRows(baselineSha) {
  const source_file = 'apps/mobile/src/routeParity.ts'; const text = read(source_file);
  const primary = literal(text, 'WEB_TO_MOBILE_ROUTE_PARITY');
  const global = literal(text, 'GLOBAL_ROUTE_PARITY'); const rows = [];
  function add(role, web_template, entry, mapping_kind) {
    rows.push({ baseline_sha: baselineSha, role, web_template, native_destination: entry.mobileScreen, component: entry.component, source_file, mapping_kind });
    for (const [key, dest] of Object.entries(entry.queryDestinations ?? {})) rows.push({ baseline_sha: baselineSha, role, web_template: `${web_template}?${key}=*`, native_destination: dest.mobileScreen, component: dest.component, source_file, mapping_kind: 'alias' });
  }
  for (const role of roles) {
    if (!primary[role]) throw new Error(`Missing native role ${role}`);
    for (const [route, entry] of Object.entries(primary[role])) add(role, `/${role}${route ? '/' + route : ''}`, entry, 'primary');
  }
  for (const [route, entries] of Object.entries(global)) for (const [role, entry] of Object.entries(entries)) add(role, '/' + route, entry, 'alias');
  const contractsFile = 'apps/mobile/src/navigation/destinationContracts.ts';
  for (const contract of literal(read(contractsFile), 'DESTINATION_CONTRACTS')) {
    if (rows.some((r) => r.component === contract.component)) continue;
    const destination = contract.evidence.map((e) => e.match(/useRouteIntent\(["']([^"']+)["']\)/)?.[1]).find(Boolean) ?? '';
    rows.push({ baseline_sha: baselineSha, role: 'unassigned', web_template: '', native_destination: destination, component: contract.component, source_file: contractsFile, mapping_kind: 'native-only' });
  }
  return rows;
}

const routeColumns = 'baseline_sha,source_sha,app,role,source_file,route_template,classification,classification_basis,diff_status,owning_runtime,canonical_origin,theme_resolution,fixture,environment,viewport,visual_status,navigation_status,workflow_status,evidence,owner_or_next_action'.split(',');
const nativeColumns = 'baseline_sha,source_sha,role,web_template,native_destination,component,source_file,mapping_kind,diff_status,ios_build,ios_visual_status,ios_navigation_status,ios_workflow_status,ios_evidence,android_build,android_visual_status,android_navigation_status,android_workflow_status,android_evidence,eligibility_or_release_exclusion,owner_or_next_action'.split(',');

function formatTables(markdown) {
  return markdown.replace(/(?:^\|.*\|\n)+/gm, (block) => {
    const rows = block.trimEnd().split('\n').map((line) => line.slice(1, -1).split('|').map((cell) => cell.trim()));
    const widths = rows[0].map((_, col) => Math.max(3, ...rows.filter((__, i) => i !== 1).map((row) => row[col].length)));
    const right = rows[1].map((cell) => cell.endsWith(':'));
    return rows.map((row, i) => '| ' + row.map((cell, col) => i === 1 ? '-'.repeat(widths[col] - (right[col] ? 1 : 0)) + (right[col] ? ':' : '') : i > 1 && right[col] ? cell.padStart(widths[col]) : cell.padEnd(widths[col])).join(' | ') + ' |').join('\n') + '\n';
  });
}

export function generate() {
  const baseline = parseCsv(read(output + 'handoff/web_page_templates.csv'));
  const nativeBaseline = parseCsv(read(output + 'handoff/native_route_mappings.csv'));
  const baselineSha = baseline[0].baseline_sha;
  const origins = deploymentOrigins(root);
  const sourceSha = execFileSync('git', ['log', '-1', '--format=%H', '--', ...[...apps, 'mobile'].map((app) => `apps/${app}`)], { cwd: root, encoding: 'utf8' }).trim();
  if (!sourceSha) throw new Error('Cannot determine last application source commit');
  const publicRoutes = [...read('apps/web/src/lib/admin-isolation.ts').matchAll(/^\s*"(\/platform[^"\n]*)",/gm)].map((m) => m[1]);
  const current = [], separate = [], configs = apps.flatMap(configEntries);
  for (const app of apps) {
    const all = walk(`apps/${app}`).filter((f) => /\.(?:tsx?|jsx?|css|scss|mjs)$/.test(f));
    const appFiles = all.filter((f) => new RegExp(`^apps/${app}/(?:src/)?app/`).test(f));
    const categories = { 'UI route handlers': [], 'API route handlers': [], 'Embedded widgets': [], 'Print/export templates': [], 'Error boundaries': [], 'Loading boundaries': [] };
    for (const file of all) {
      const body = read(file);
      if (appFiles.includes(file) && /\/route\.[jt]s$/.test(file)) categories[/ImageResponse|text\/html|application\/xhtml|new\s+Response\s*\(\s*[`'"]\s*</.test(body) ? 'UI route handlers' : 'API route handlers'].push(file);
      if (/(?:^|\/)(?:embed|widgets?)(?:[/.\-]|$)/i.test(file) || /(?:function|const|class)\s+\w*(?:Embed|Widget)\w*/.test(body)) categories['Embedded widgets'].push(file);
      if (/(?:^|\/)[^/]*(?:print|export|pdf|receipt)[^/]*\.(?:tsx?|jsx?|css|scss)$/i.test(file) || /@media\s+print|@react-pdf|\b(?:PDFDocument|jsPDF|pdfmake)\b/.test(body)) categories['Print/export templates'].push(file);
      if (appFiles.includes(file) && /\/(?:global-error|error|not-found)\.[jt]sx?$/.test(file)) categories['Error boundaries'].push(file);
      if (appFiles.includes(file) && /\/loading\.[jt]sx?$/.test(file)) categories['Loading boundaries'].push(file);
      if (!appFiles.includes(file) || !/\/page\.[jt]sx?$/.test(file)) continue;
      const route_template = deriveRoute(file);
      const old = baseline.find((b) => b.source_file === file);
      if (old && old.route_template_hint !== route_template) throw new Error(`Handoff route mismatch: ${file}: ${old.route_template_hint} != ${route_template}`);
      let ancestors = ''; let dir = path.posix.dirname(file);
      while (dir !== `apps/${app}` && dir !== '.') {
        for (const ext of ['tsx', 'ts', 'jsx', 'js']) if (existsSync(path.join(root, dir, `layout.${ext}`))) ancestors += '\n' + read(`${dir}/layout.${ext}`);
        dir = path.posix.dirname(dir);
      }
      const redirect = (/\b(?:redirect|permanentRedirect)\s*\(/.test(body) && !/\breturn\s*\(?\s*<|=>\s*\(?\s*</.test(body)) || configs.some((c) => c.app === app && matchesConfig(route_template, c.source));
      current.push({ baseline_sha: baselineSha, app, source_file: file, route_template, ...classify({ app, source_file: file, route_template, body: body + ancestors, redirect, publicRoutes }) });
    }
    separate.push({ app, categories });
  }
  const routes = diffRows(current, baseline.map((b) => ({ baseline_sha: b.baseline_sha, app: b.app, source_file: b.source_file, route_template: b.route_template_hint }))).map((r) => ({
    ...r, role: r.app === 'platform-admin' ? 'platform_admin' : roles.find((role) => r.route_template === '/' + role || r.route_template.startsWith('/' + role + '/')) ?? (r.route_template.startsWith('/admin') ? 'org_admin' : r.classification === 'public' ? 'public' : 'shared'),
    owning_runtime: `apps/${r.app} Next.js`,
    source_sha: sourceSha,
    canonical_origin: r.app === 'platform-admin' ? origins.production.admin : r.app === 'help-center' ? origins.production.help : r.app === 'shop' ? origins.production.shop : /\/\((?:marketing|campaign)\)\//.test(r.source_file) ? origins.production.marketing : origins.production.app,
    theme_resolution: ['web', 'platform-admin'].includes(r.app) ? 'resolveWorkspaceTheme: AIVO_WORKSPACE_THEME=classic else warm (root layout)' : 'warm (root layout)', fixture: r.classification === 'fixture' ? 'yes' : 'not established', environment: 'production canonical target; source inventory', viewport: pending,
    visual_status: pending, navigation_status: pending, workflow_status: pending, evidence: pending, owner_or_next_action: 'integrator',
  }));
  const native = nativeRows(baselineSha);
  const nativeKey = (r) => `${r.role}|${r.web_template}|${r.native_destination}|${r.component}`;
  for (const row of native) row.diff_status = nativeBaseline.some((b) => nativeKey(b) === nativeKey(row)) ? 'unchanged' : 'added';
  for (const b of nativeBaseline) if (!native.some((r) => nativeKey(r) === nativeKey(b))) native.push({ ...b, mapping_kind: 'primary', diff_status: 'retired' });
  for (const row of native) {
    row.source_sha = sourceSha;
    for (const key of nativeColumns.filter((c) => /^(?:ios|android)_/.test(c))) row[key] = pending;
    row.eligibility_or_release_exclusion = row.mapping_kind === 'native-only' ? 'contract-only; role/destination/release eligibility needs review' : pending;
    row.owner_or_next_action = 'integrator';
  }
  const count = (rows, key) => Object.entries(rows.reduce((acc, r) => { acc[r[key]] = (acc[r[key]] ?? 0) + 1; return acc; }, {})).sort(([a], [b]) => a.localeCompare(b, 'en')).map(([k, n]) => `| ${k} | ${n} |`).join('\n');
  const table = (title, rows, key) => `## ${title}\n\n| ${key} | Count |\n| --- | ---: |\n${count(rows, key)}\n\n`;
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  let summary = `# Route and native screen inventory\n\nSource HEAD (informational): ${head}\n\nBaseline: ${baselineSha}; web ${baseline.length}, native ${nativeBaseline.length}.\nCurrent pages: ${current.length}; ledger rows (including retired): ${routes.length}.\nNative rows (including aliases/native-only/retired): ${native.length}.\n\n`;
  summary += `Row source_sha: ${sourceSha} — last commit touching apps/{web,shop,help-center,platform-admin,mobile}, from git log -1 --format=%H -- those paths. This stable source revision is not the generator/docs commit; uncommitted application edits are inventoried but not identified by a new commit SHA. baseline_sha remains the handoff revision.\n\n`;
  summary += table('Current pages by app', routes.filter((r) => r.diff_status !== 'retired'), 'app');
  summary += table('Web classifications (including retired)', routes, 'classification') + table('Web roles', routes, 'role');
  for (const app of apps) summary += table(`${app} classifications`, routes.filter((r) => r.app === app), 'classification');
  summary += table('Native roles', native, 'role') + table('Native mapping kinds', native, 'mapping_kind');
  summary += table('Web diff (retired = deleted)', routes, 'diff_status') + table('Native diff (retired = deleted)', native, 'diff_status');
  for (const [label, rows] of [['Web', routes], ['Native', native]]) summary += `${label}: added ${rows.filter((r) => r.diff_status === 'added').length}; deleted ${rows.filter((r) => r.diff_status === 'retired').length}; renamed ${rows.filter((r) => r.diff_status.startsWith('renamed_from:')).length}; redirect ${rows.filter((r) => r.diff_status === 'redirect').length}.\n\n`;
  summary += '## Web changes\n\n' + (routes.filter((r) => r.diff_status !== 'unchanged').map((r) => `- ${r.diff_status}: ${r.app} ${r.route_template} — ${r.source_file}`).join('\n') || 'None.') + '\n\n';
  summary += '## Native changes\n\n' + (native.filter((r) => r.diff_status !== 'unchanged').map((r) => `- ${r.diff_status}: ${r.role} \`${r.web_template || '(native-only)'}\` → ${r.native_destination || '(unknown)'} (${r.component})`).join('\n') || 'None.') + '\n\n';
  summary += '## Config redirects/rewrites (separate from page counts)\n\n' + configs.map((c) => `- ${c.app}: \`${c.source}\` → \`${c.destination}\` (${c.file})`).join('\n') + '\n\n';
  summary += '## Separate surfaces (file counts; categories may overlap)\n\n| App | Category | Count |\n| --- | --- | ---: |\n';
  for (const { app, categories } of separate) for (const [name, files] of Object.entries(categories)) summary += `| ${app} | ${name} | ${files.length} |\n`;
  summary += '\n## Separate surface files\n\n';
  for (const { app, categories } of separate) for (const [name, files] of Object.entries(categories)) summary += `### ${app}: ${name}\n\n${files.map((f) => '- ' + f).join('\n') || 'None.'}\n\n`;
  summary += '## Interpretation and reproducibility\n\nRun `npm run design:inventory` and `npm run design:inventory:check` with Node 24. Static heuristics and rename policy are documented in the script header. Surviving baseline routes are checked on every run. No application code/config is executed. Middleware has no public route allowlist: see apps/web/src/middleware.ts (composition), public group layouts, and lib/admin-isolation.ts. Org-admin is authenticated, not internal; (staff) includes parents. Feature gates inspect ancestor layouts as well as pages, not imported components. Config parsing covers literal source/destination entries; computed entries require review. Contract-only native rows do not prove a reachable screen. Historical content similarity is deliberately not inferred. canonical_origin is the production ingress origin; staging runtime overrides and conflicting Helm/env defaults are traced in the host ledger. Theme/fixture eligibility and runtime checks remain integrator work. HEAD is excluded from --check, all counts and other content are compared byte-for-byte.\n';
  const hosts = collectHosts(root, origins, configs);
  summary += '\n' + hosts.summary;
  return { 'route-ledger.csv': csv(routeColumns, routes), 'native-screen-ledger.csv': csv(nativeColumns, native), 'host-ledger.csv': csv(hostColumns, hosts.rows), 'inventory-summary.md': formatTables(summary) };
}

function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--check')) throw new Error('Usage: inventory.mjs [--check]');
  const normalize = (s) => s.replace(/^Source HEAD \(informational\): .*$/m, 'Source HEAD (informational): excluded');
  let stale = false;
  for (const [name, content] of Object.entries(generate())) {
    const file = output + name;
    if (args.includes('--check')) {
      if (!existsSync(path.join(root, file)) || normalize(read(file)) !== normalize(content)) { console.error(`Stale inventory: ${file}`); stale = true; }
    } else writeFileSync(path.join(root, file), content);
  }
  if (stale) process.exitCode = 1;
  else console.log(args.includes('--check') ? 'Inventory is up to date.' : 'Generated route ledger, native screen ledger, host ledger, and inventory summary.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
