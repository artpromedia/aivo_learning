/**
 * Static host discovery, never DNS/network verification. Scans tracked text in
 * apps, services, infra, deploy workflows, scripts/env, packages and env
 * examples/schemas. Excludes tests, generated/build/vendor files and real .env
 * files. Includes comments/defaults so stale origins are visible, not endorsed.
 * Literal first-party URLs/bare domains, local/internal URLs and context-relevant
 * external URLs are grouped by origin + environment + kind. Routes are unions;
 * they are NOT necessarily paired with each other. Queries/fragments and URL
 * credentials are never exported. Source lines contain only path:line evidence.
 * Relative/computed handoffs need explicit manual traces below, fail-closed on
 * missing evidence anchors. Unresolved env origins are reported separately, not
 * invented as host rows. No runtime config or template source is executed.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const hostColumns = 'host_or_origin,environment,kind,owning_runtime,entry_route,return_route,audience,source_files,source,aivo_controllable,visual_status,navigation_status,evidence,owner_or_next_action'.split(',');
const pending = 'pending integration';
const firstParty = /(?:^|\.)(?:aivolearning\.com|aivolms\.com|aivo\.(?:dev|ai|app|com|io|org))$/i;
const internal = /(?:\.svc(?:\.cluster\.local)?$|(?:^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1\]$|^[\w-]+-svc$)/;
const externalContext = /stripe|checkout|billing.portal|apple|google|oauth|oidc|saml|sso|clerk|callback|redirect_uri|support|widget|embed|iframe|cdn|asset|font|status|store|postmark|sendgrid|mailgun|cloudfront|cloudflare|revenuecat|expo/i;

export function originEnvironment(host, file = '') {
  if (/^(?:localhost|127\.[\d.]+|0\.0\.0\.0|\[::1\])$/.test(host)) return 'local';
  if (internal.test(host) && /aivo-staging|(?:^|\/)staging(?:\/|[.-])|values-staging/.test(host + '/' + file)) return 'staging';
  if (internal.test(host) && /aivo-prod|(?:^|\/)production(?:\/|[.-])|values-production/.test(host + '/' + file)) return 'production';
  if (internal.test(host) || host === 'localhost') return 'local';
  if (!firstParty.test(host)) return 'external';
  if (/(?:^|[.-])(?:staging|stage)(?:[.-]|$)/.test(host)) return 'staging';
  // A production literal inside a staging file is still a production origin.
  return 'production';
}

export function hostKind(host, context = '', file = '') {
  if (/apple-app-site-association|assetlinks|associatedDomains|intentFilters|applinks:|aivo:\/\//i.test(context + file)) return 'app-link';
  if (/success_url|cancel_url|return_url|successUrl|cancelUrl|returnUrl|checkout.return/i.test(context + file)) return 'checkout-return';
  if (/redirect_uri|callback|oauth|oidc|saml|sso|magic.?link/i.test(context + file)) return 'auth-callback';
  if (/widget|iframe|embed/i.test(context + file)) return 'support-widget';
  if (/comms-svc|notification|\/templates\//i.test(file) && /invite|href|cta|appUrl|APP_URL|BASE_URL|WEB_URL|reviewUrl/i.test(context)) return 'email-link';
  if (/^(?:status\.)/.test(host) || /status.page|STATUS_URL/i.test(context)) return 'status';
  if (/cdn|assets?|media|fonts|cloudfront|\.r2\./i.test(host)) return 'cdn';
  if (!firstParty.test(host) && !internal.test(host) && host !== 'localhost') return 'external-provider';
  if (/^(?:help|docs)[.-]/.test(host)) return 'help';
  if (/^(?:admin|staging-admin|admin-staging)[.-]/.test(host)) return 'admin';
  if (/^(?:shop|shop-staging)[.-]/.test(host)) return 'shop';
  if (/^(?:api|ws)[.-]/.test(host) || internal.test(host) || /_SVC_URL|API_URL|API_BASE/.test(context)) return 'api';
  if (/^(?:www\.|staging-(?:marketing|www)\.)/.test(host) || /^(?:aivolearning\.com|aivolms\.com)$/.test(host)) return 'marketing';
  return 'app';
}

export function extractOrigins(line) {
  const found = [];
  for (const m of line.matchAll(/\b(?:https?|wss?|aivo):\/\/[^\s"'`<>]+/g)) {
    const raw = m[0].replace(/[),;]+$/, '');
    if (raw.startsWith('aivo://')) { found.push({ origin: 'aivo://', host: 'app.aivolearning.com', route: raw.slice(7).split(/[?#]/)[0] }); continue; }
    try {
      const u = new URL(raw);
      if (u.username || u.password || /[$}{*]/.test(u.host) || u.host.endsWith('.')) continue;
      found.push({ origin: u.origin.replace(/^null$/, `${u.protocol}//${u.host}`), host: u.hostname, route: u.pathname });
    } catch { /* Computed authority is not a literal origin. */ }
  }
  for (const m of line.matchAll(/\b(?:[a-z0-9_-]+\.)*(?:aivolearning\.com|aivolms\.com|aivo\.(?:dev|ai|app|com|io|org))\b/gi)) {
    if (line[m.index - 1] === '@' || found.some((f) => f.host === m[0])) continue;
    found.push({ origin: m[0].toLowerCase(), host: m[0].toLowerCase(), route: '' });
  }
  return found;
}

export function deploymentOrigins(root) {
  const read = (f) => readFileSync(path.join(root, f), 'utf8');
  const staging = read('infra/k8s/web/overlays/staging/kustomization.yaml');
  const runtime = (name) => {
    const host = staging.match(new RegExp(`name: ${name}\\s+value: ([a-z0-9.-]+)`))?.[1];
    if (!host) throw new Error(`Missing staging runtime host ${name}`);
    return 'https://' + host;
  };
  const ingress = (file, prefix) => {
    const hosts = [...read(file).matchAll(/^\s*-?\s*host:\s*([a-z0-9.-]+)/gm)].map((m) => m[1]);
    const host = hosts.find((h) => prefix ? h.startsWith(prefix) : true);
    if (!host) throw new Error(`Missing ingress origin: ${file}`);
    return 'https://' + host;
  };
  return {
    staging: { app: runtime('AIVO_APP_HOST'), marketing: runtime('AIVO_PUBLIC_HOST'), www: runtime('AIVO_PUBLIC_WWW_HOST'), shop: ingress('infra/k8s/web/overlays/staging/shop-ingress.yaml'), help: ingress('infra/k8s/web/overlays/staging/ingress.yaml', 'help.') },
    production: {
      app: ingress('infra/k8s/overlays/hetzner/web-ingress.yaml', 'app.'),
      marketing: ingress('infra/k8s/overlays/hetzner/web-ingress.yaml'),
      shop: ingress('infra/k8s/web/overlays/production/shop-ingress.yaml'),
      help: ingress('infra/k8s/overlays/hetzner/help-center-ingress.yaml'),
      admin: ingress('infra/k8s/overlays/hetzner/platform-admin-ingress.yaml'),
    },
  };
}

function runtimeFor(host, file) {
  if (!firstParty.test(host) && !internal.test(host) && host !== 'localhost') return `external vendor: ${host}`;
  if (/^(?:help|docs)[.-]/.test(host)) return 'apps/help-center (docs alias requires review)';
  if (/^(?:admin|staging-admin|admin-staging)[.-]/.test(host)) return 'apps/platform-admin';
  if (/^shop[.-]/.test(host)) return 'apps/shop';
  if (/^status\./.test(host)) return 'services/status-page-svc';
  if (/^(?:api|ws)\./.test(host)) return 'infra ingress / services';
  if (/media|assets|cdn/.test(host)) return 'infra assets; backing runtime needs review';
  if (internal.test(host) || host === 'localhost') return file.match(/^(?:apps|services)\/[^/]+/)?.[0] ?? 'infra/internal service (source reference; deployment needs review)';
  return 'apps/web (noncanonical/legacy hosts require review)';
}

export function collectHosts(root, origins = deploymentOrigins(root), configs = []) {
  const read = (f) => readFileSync(path.join(root, f), 'utf8');
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).split('\0').filter((f) =>
    /^(?:apps\/|services\/|infra\/|\.github\/workflows\/|scripts\/env\/|packages\/|docs\/devops\/environment-credential-matrix(?:\.schema)?\.json$|\.env[^/]*(?:example|sample|schema))/.test(f)
    && !/(?:^|\/)(?:node_modules|dist|build|coverage|__tests__|__mocks__|tests?|fixtures?|snapshots?|migrations)(?:\/|$)|\.(?:test|spec|snap)\.|(?:lock|package-lock|pnpm-lock)\./.test(f)
    && (!/(?:^|\/)\.env/.test(f) || /example|sample|schema/.test(f))
    && /\.(?:[cm]?[jt]sx?|json|ya?ml|tf|py|sh|html|md|example|sample|schema|conf|toml|txt)$/.test(f));
  const map = new Map(), unresolved = new Map(), infrastructure = new Set();
  function add({ host_or_origin, host, kind, file, line, route = '', return_route = '', source = 'static extraction', refs = [], environment, audience }) {
    environment ??= originEnvironment(host, file);
    kind ??= hostKind(host, '', file);
    const key = [host_or_origin, environment, kind].join('|');
    const own = firstParty.test(host) || internal.test(host) || host === 'localhost' || host_or_origin === 'aivo://';
    const controllable = own ? 'yes' : /stripe\.com$|clerk\.(?:com|accounts\.dev)$/.test(host) ? 'branding-hooks-only' : 'no';
    const row = map.get(key) ?? { host_or_origin, environment, kind, owning_runtime: host_or_origin === 'aivo://' ? 'apps/mobile' : runtimeFor(host, file), routes: new Set(), returns: new Set(), refs: new Set(), sources: new Set(), audience: audience ?? (kind === 'api' ? 'service consumers; not necessarily browser-facing' : own ? 'first-party users/operators (source candidate)' : 'users handed to external provider'), aivo_controllable: controllable, visual_status: pending, navigation_status: pending, evidence: pending, owner_or_next_action: 'integrator' };
    if (route && route !== '/') row.routes.add(route);
    if (return_route) row.returns.add(return_route);
    row.refs.add(`${file}:${line}`); refs.forEach((r) => row.refs.add(r)); row.sources.add(source); map.set(key, row);
  }
  for (const file of files) {
    const lines = read(file).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], context = lines.slice(Math.max(0, i - 1), i + 2).join('\n');
      for (const item of extractOrigins(line)) {
        const own = firstParty.test(item.host) || internal.test(item.host) || item.host === 'localhost';
        if (!own && !externalContext.test(context + file)) continue;
        if (/schema\.org|w3\.org|purl\.imsglobal\.org|json-schema\.org/.test(item.host)) continue;
        const kindContext = /^\s*value:/.test(line) && /\bname:/.test(lines[i - 1] ?? '') ? lines[i - 1] + '\n' + line : line;
        const kind = item.origin === 'aivo://' ? 'app-link' : hostKind(item.host, kindContext, file);
        // Bare domains stay bare: do not invent a protocol from a hostname.
        add({ host_or_origin: item.origin, host: item.host, file, line: i + 1, kind, route: item.route });
        if (file.startsWith('infra/') && /ingress|\.tf$|runtime-proxy/.test(file)) infrastructure.add(item.host);
      }
      for (const m of line.matchAll(/\b(?:[A-Z][A-Z0-9_]*(?:_URL|_HOST|_ORIGIN|_ORIGINS|_REDIRECT_URIS|_ISSUER)|OIDC_PROVIDER_CLIENTS|CLERK_AUTHORIZED_PARTIES)\b/g)) {
        const refs = unresolved.get(m[0]) ?? new Set(); refs.add(`${file}:${i + 1}`); unresolved.set(m[0], refs);
      }
    }
  }
  // Resolve computed/relative cross-file handoffs explicitly. Anchors are checked
  // against the working tree; source=manual trace distinguishes these from URLs.
  function trace(origin, kind, route, return_route, evidence, audience) {
    const refs = evidence.map(([file, anchor]) => {
      const index = read(file).split('\n').findIndex((line) => line.includes(anchor));
      if (index < 0) throw new Error(`Host trace anchor missing: ${file}: ${anchor}`);
      return `${file}:${index + 1}`;
    });
    const [file, line] = refs[0].split(':');
    add({ host_or_origin: origin, host: origin === 'aivo://' ? 'app.aivolearning.com' : new URL(origin).hostname, kind, route, return_route, file, line, refs: refs.slice(1), source: 'manual trace', audience });
  }
  const p = origins.production, s = origins.staging;
  for (const config of configs) {
    const origin = config.app === 'shop' ? p.shop : config.app === 'help-center' ? p.help : config.app === 'platform-admin' ? p.admin : /^\/(?:admin|api)\//.test(config.source) ? p.app : p.marketing;
    trace(origin, /help/i.test(config.destination) ? 'help' : 'app', config.source, config.destination, [[config.file, `source: "${config.source}"`]], 'Next.js literal redirect/rewrite; destination may use env substitution');
  }
  const shopFile = 'apps/shop/src/app/api/checkout/route.ts';
  const checkout = 'apps/web/src/app/api/billing/checkout/session/route.ts';
  const portal = 'apps/web/src/app/api/billing/portal/session/route.ts';
  for (const [o, envFile] of [[p, 'infra/k8s/web/overlays/production/shop-ingress.yaml'], [s, 'infra/k8s/web/overlays/staging/kustomization.yaml']]) {
    trace(o.shop, 'checkout-return', '/api/checkout/', '/order-status/; /cart/', [[shopFile, 'success_url:'], [shopFile, 'cancel_url:'], ['apps/shop/src/lib/commerce.ts', 'resolvePlatformCommerceConfig'], ['apps/shop/src/lib/platform-contract.mjs', 'env.SHOP_APP_URL'], [envFile, o === p ? 'host:' : 'name: SHOP_APP_URL']], 'merchandise buyers; SHOP_APP_URL configured origin');
    trace(o.app, 'checkout-return', '/api/billing/checkout/session', '/parent/billing/success; /parent/billing/upgrade; /parent/focus', [[checkout, '`${baseUrl}/parent/billing/success'], [checkout, 'const cancelUrl ='], [checkout, 'const successUrl = `${appBaseUrl(req)}/parent/focus'], ['apps/web/src/server/services/billing/checkoutReturn.ts', 'JOURNEY_RETURN_PREFIXES']], 'authenticated adults; request-origin return URLs, same-origin parent/onboarding overrides');
    trace(o.app, 'checkout-return', '/api/billing/portal/session', '/parent/settings; /parent/*; /onboarding/*', [[portal, '`${baseUrl}/parent/settings'], [portal, 'journeyReturnUrl(']], 'authenticated adults; default and validated caller return prefixes');
  }
  trace(p.marketing, 'marketing', '/sitemap.xml; /robots.txt', '', [['apps/web/src/app/sitemap.ts', 'SITE_URL'], ['apps/web/src/app/robots.ts', 'SITE_URL'], ['apps/web/src/lib/seo.ts', 'export const SITE_URL']], 'public crawlers; NEXT_PUBLIC_WEB_SITE_URL overrides default');
  trace(p.help, 'help', '/sitemap.xml; /robots.txt', '', [['apps/help-center/src/app/sitemap.ts', 'SITE_URL'], ['apps/help-center/src/app/robots.ts', 'SITE_URL'], ['apps/help-center/src/lib/site.ts', 'export const SITE_URL']], 'public crawlers; NEXT_PUBLIC_SITE_URL overrides default');
  trace(p.admin, 'admin', '/robots.txt', '', [['apps/platform-admin/src/app/robots.ts', 'export default']], 'robots disallow control plane; no sitemap found');
  trace(p.app, 'app-link', '/.well-known/apple-app-site-association; /.well-known/assetlinks.json', 'native role/invite/quiz/assessment destinations', [['apps/web/src/app/.well-known/apple-app-site-association/route.ts', 'export async function GET'], ['apps/web/src/app/.well-known/assetlinks.json/route.ts', 'export async function GET'], ['apps/mobile/app.json', 'associatedDomains']], 'iOS/Android; association requires deployed team ID and signing fingerprints');
  const mobile = JSON.parse(read('apps/mobile/app.json')).expo;
  for (const filter of mobile.android?.intentFilters ?? []) for (const data of filter.data ?? []) {
    if (!data.host || !data.scheme) continue;
    trace(`${data.scheme}://${data.host}`, 'app-link', data.pathPrefix ?? '', 'apps/mobile route intent', [['apps/mobile/app.json', `"host": "${data.host}"`]], 'Android app links (app.config.js preserves base config)');
  }
  if (mobile.scheme) trace(`${mobile.scheme}://`, 'app-link', '', 'apps/mobile route intent', [['apps/mobile/app.json', '"scheme":'], ['apps/mobile/app.config.js', 'return { ...config']], 'native custom scheme; not an HTTPS origin');
  trace(p.app, 'email-link', '/accept-invite', '', [['services/identity-svc/src/routes/district-invitations.ts', 'const inviteUrl ='], ['services/comms-svc/src/lib/templates.ts', 'cta:']], 'invited users; WEB_BASE_URL/WEB_APP_URL overrides require environment review');
  trace(p.app, 'email-link', '/reset-password', '', [['services/identity-svc/src/routes/auth.ts', 'const webOrigin = canonicalWebOrigin()'], ['services/identity-svc/src/routes/auth.ts', 'const resetUrl ='], ['services/identity-svc/src/lib/auth-abuse.ts', 'env.WEB_APP_URL || env.APP_URL'], ['infra/helm/aivo-service/values-production-identity-svc.yaml', 'WEB_APP_URL:']], 'password reset; canonicalWebOrigin runtime policy, not a public marketing URL');
  trace('https://checkout.stripe.com', 'external-provider', '/c/pay (session-supplied)', '/order-status/; /cart/', [['apps/shop/src/components/cart.tsx', "url.hostname!=='checkout.stripe.com'"], [shopFile, 'success_url:'], [shopFile, 'cancel_url:']], 'Stripe-hosted merchandise checkout; HTTPS/hostname checked before navigation');
  trace('https://apps.apple.com', 'external-provider', '/account/subscriptions', 'native Billing screen via OS/store; no guaranteed browser callback', [['apps/mobile/src/screens/Billing.tsx', 'const restored = await restorePurchases()'], ['apps/mobile/src/lib/iap.ios.ts', 'export async function restorePurchases'], ['apps/web/src/app/api/parent/learners/[learnerId]/focus/entitlement/route.ts', 'https://apps.apple.com/account/subscriptions']], 'iOS StoreKit restore/manage; native store UI, server verification required');
  trace('https://play.google.com', 'external-provider', '/store/account/subscriptions', 'native Billing screen via OS/store; no guaranteed browser callback', [['apps/mobile/src/screens/Billing.tsx', 'api.restoreGooglePurchases('], ['apps/mobile/src/lib/googlePlayBilling.android.ts', 'https://play.google.com/store/account/subscriptions']], 'Android Google Play restore/manage; native adapter and server verification required');
  trace(p.help, 'support-widget', '/articles/[slug]', '', [['apps/help-center/src/components/content/ArticleBody.tsx', '<iframe src={block.src}']], 'article readers; iframe provider is content-driven, not a fixed host allowlist');
  const rows = [...map.values()].map(({ routes, returns, refs, sources, ...r }) => ({ ...r, entry_route: [...routes].sort().join('; ') || '/', return_route: [...returns].sort().join('; '), source_files: [...refs].sort().join('; '), source: [...sources].sort().join('; ') })).sort((a, b) => `${a.host_or_origin}|${a.kind}`.localeCompare(`${b.host_or_origin}|${b.kind}`, 'en'));
  const unmatched = [...new Set(rows.filter((r) => { const h = r.host_or_origin.replace(/^\w+:\/\//, '').split(':')[0]; return firstParty.test(h) && !infrastructure.has(h); }).map((r) => r.host_or_origin))].sort();
  const nested = [...new Set(rows.filter((r) => /(?:^|\/\/)[^.\/]+\.staging\.aivolearning\.com$/.test(r.host_or_origin)).map((r) => r.host_or_origin))].sort();
  const counts = (key) => Object.entries(rows.reduce((out, row) => { out[row[key]] = (out[row[key]] ?? 0) + 1; return out; }, {})).sort(([a], [b]) => a.localeCompare(b, 'en'));
  let summary = `## Host ledger\n\n${rows.length} origin/environment/kind rows from ${files.length} tracked source files, including explicit manual traces. Multiple kinds/protocols for one hostname are separate rows; counts are not unique DNS hosts. All rows have file:line evidence. canonical_origin in the route ledger is **production**; staging targets live here.\n\n| Kind | Count |\n| --- | ---: |\n${counts('kind').map(([k, n]) => `| ${k} | ${n} |`).join('\n')}\n\n| Environment | Count |\n| --- | ---: |\n${counts('environment').map(([k, n]) => `| ${k} | ${n} |`).join('\n')}\n\n`;
  summary += `### Configured canonical targets\n\n- Production: app \`${p.app}\`, marketing \`${p.marketing}\`, shop \`${p.shop}\`, help \`${p.help}\`, admin \`${p.admin}\`.\n- Staging runtime overlay: app \`${s.app}\`, marketing \`${s.marketing}\`, www \`${s.www}\`, shop \`${s.shop}\`; help ingress \`${s.help}\`. Admin staging allowlist is separate; no canonical staging-admin ingress established by this trace.\n\n`;
  summary += '### Inconsistent / unclassified origins and unresolved handoffs\n\n- Staging runtime AIVO_APP_HOST selects staging.aivolearning.com; deploy-staging.yml uses that same gate URL. Helm values and .env.staging.example still reference app.staging.aivolearning.com, which is an ingress alias, NOT the runtime canonical target (see host-ledger source lines).\n- The staging ingress explicitly warns the origin certificate needs additional SANs (infra/k8s/web/overlays/staging/ingress.yaml:56). Nested `*.staging.aivolearning.com` names are not covered by a one-label `*.aivolearning.com` wildcard; the actual deployed secret/certificate and Cloudflare edge cert were NOT inspected. Full/non-strict mode is documented, not verified live.\n- Production origins are inferred from committed ingress and middleware defaults, not active DNS or environment secrets. Staging SEO/email defaults can still emit production links unless overridden.\n- Local includes loopback and environment-unspecified cluster/internal service references; explicit aivo-staging/aivo-prod namespaces follow that environment. It does NOT assert those services run locally. External-provider rows include configured SDK/API/CDN vendors and illustrative defaults, not proof of an enabled integration.\n- Entry/return route unions are source candidates, not a fully paired journey graph. Content-driven iframe URLs, tenant SSO redirect allowlists, request-origin checkout returns, QR payloads and secret-supplied store URLs cannot be enumerated from literals alone. QR traces: identity-svc routes/auth.ts QRCode.toDataURL encodes an otpauth enrollment secret (not a first-party HTTP origin); web server/services/focus/enrollment.ts takes apiBase from the caller for provisioning, and Focus recovery QR payloads are signed tokens. No token/secret payloads are exported.\n\n';
  summary += 'First-party literal origins without a matching ingress/Terraform/runtime-proxy hostname reference (review, not proof of missing infrastructure):\n\n' + (unmatched.map((h) => `- \`${h}\``).join('\n') || 'None.') + '\n\n';
  summary += 'Nested staging origins requiring certificate/routing review:\n\n' + (nested.map((h) => `- \`${h}\``).join('\n') || 'None.') + '\n\n';
  summary += 'Environment URL/HOST references (runtime values unresolved by static extraction; examples/defaults do not establish deployed values):\n\n' + [...unresolved].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([key, refs]) => `- \`${key}\`: ${[...refs].sort().map((r) => `\`${r}\``).join('; ')}`).join('\n') + '\n\n';
  summary += 'Discovery scope: tracked apps/services/infra/deploy configuration/env examples, excluding tests, migration fixtures and generated/vendor assets. HTTP/WS literals and first-party bare domains are scanned; computed authorities and relative handoffs require a manual trace. Query strings are omitted to avoid recording transient credentials. No claim of exhaustive runtime destinations or active deployment verification.\n\n';
  summary += 'Next config review: no basePath or assetPrefix declarations in the four current app configs; literal redirects/rewrites are traced above and in host-ledger.csv. Shop has no sitemap.ts/robots.ts discovered; platform-admin robots disallows all and has no sitemap.ts. Mobile app.config.js preserves the app.json link configuration while toggling capture permissions. OIDC relying-party redirects come from OIDC_PROVIDER_CLIENTS (services/identity-svc/src/routes/oidc-provider.ts:94); per-tenant SAML ACS is /api/sso/saml/:slug/acs (services/identity-svc/src/routes/sso.ts:200), so the tenant/issuer database and deployed public URL are required to enumerate final origins.\n';
  return { rows, summary: summary.trimEnd() + '\n' };
}
