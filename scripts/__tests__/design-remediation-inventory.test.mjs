import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, csv, deriveRoute, diffRows, literal, matchesConfig, parseCsv } from '../design-remediation/inventory.mjs';

test('route hints support groups, slots, dynamic segments and either app root', () => {
  assert.equal(deriveRoute('apps/web/src/app/(marketing)/page.tsx'), '/');
  assert.equal(deriveRoute('apps/shop/app/page.js'), '/');
  assert.equal(deriveRoute('apps/web/src/app/(app)/@modal/learn/[id]/page.jsx'), '/learn/[id]');
  assert.equal(deriveRoute('apps/help-center/app/docs/[[...slug]]/page.ts'), '/docs/[[...slug]]');
  assert.throws(() => deriveRoute('apps/web/src/pages/index.tsx'), /Not an app page/);
});

test('classification precedence and explicit bases', () => {
  const cases = [
    [{ retired: true, redirect: true }, 'retired'],
    [{ redirect: true, app: 'platform-admin' }, 'redirect'],
    [{ source_file: 'apps/web/src/app/__test__/page.tsx' }, 'fixture'],
    [{ source_file: 'apps/web/src/app/demo/page.tsx' }, 'fixture'],
    [{ app: 'platform-admin' }, 'internal'],
    [{ route_template: '/staff-ops/jobs' }, 'internal'],
    [{ body: 'if (!isEnabled("new")) notFound();' }, 'feature-gated'],
    [{ body: 'if (!process.env.ENABLE_FEATURE) { notFound(); }' }, 'feature-gated'],
    [{ body: 'if (!designSystemVisible()) notFound();' }, 'feature-gated'],
    [{ body: 'const enabled = await isWebTenantFlagEnabled(id, "voice");' }, 'feature-gated'],
    [{ body: 'return <Portfolio enabled={flags.learnerProjectsPortfolio} />;' }, 'feature-gated'],
    [{ app: 'shop' }, 'public'],
    [{ app: 'help-center' }, 'public'],
    [{ source_file: 'apps/web/src/app/(auth)/login/page.tsx' }, 'public'],
    [{ route_template: '/platform', publicRoutes: ['/platform'] }, 'public'],
    [{ route_template: '/admin/district' }, 'authenticated'],
    [{ source_file: 'apps/web/src/app/(staff)/progress/page.tsx' }, 'authenticated'],
    [{}, 'authenticated'],
  ];
  for (const [input, expected] of cases) {
    const result = classify(input);
    assert.equal(result.classification, expected, JSON.stringify(input));
    assert.ok(result.classification_basis.length > 10);
  }
  assert.equal(classify({ source_file: 'apps/web/src/app/admin/devices/page.tsx' }).classification, 'authenticated');
  assert.equal(classify({ body: '// if (!isEnabled("x")) notFound();' }).classification, 'authenticated');
});

test('diff handles additions, deletions, unchanged, redirects and unique same-route renames', () => {
  const row = (file, route = '/a', app = 'web') => ({ app, source_file: file, route_template: route });
  assert.deepEqual(diffRows([], []), []);
  const result = diffRows([row('same'), row('new', '/new'), row('moved', '/move'), { ...row('redirect', '/redirect'), classification: 'redirect' }], [row('same'), row('old', '/move'), row('gone', '/gone'), row('redirect', '/redirect')]);
  assert.deepEqual(result.map((r) => r.diff_status), ['unchanged', 'added', 'renamed_from:old', 'redirect', 'retired']);
  assert.equal(result.at(-1).classification, 'retired');
  assert.equal(diffRows([row('new')], [row('one'), row('two')])[0].diff_status, 'added');
  assert.equal(diffRows([row('new')], [row('old', '/a', 'shop')])[0].diff_status, 'added');
});

test('CSV preserves quoted commas, quotes, newlines and empty fields', () => {
  const rows = [{ a: 'hello,"quoted"\nline', b: '' }];
  assert.deepEqual(parseCsv(csv(['a', 'b'], rows)), rows);
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n'), [{ a: '1', b: '2' }]);
  assert.deepEqual(parseCsv(''), []);
  assert.throws(() => parseCsv('a\n"bad'), /Unterminated/);
});

test('literal parser reads nested declarations without executing source', () => {
  assert.deepEqual(literal('export const DATA: Record<string, unknown> = { /* x */ learner: { "": { mobileScreen: "home", component: "Home", queryKeys: ["q"], }, }, }; throw Error("no");', 'DATA'), { learner: { '': { mobileScreen: 'home', component: 'Home', queryKeys: ['q'] } } });
  assert.deepEqual(literal('export const DATA = [];', 'DATA'), []);
  assert.throws(() => literal('', 'DATA'), /Missing declaration/);
  assert.throws(() => literal('export const DATA = { x: fn() };', 'DATA'), /Unsupported literal/);
});

test('config matching supports exact paths, dynamic and optional catchalls', () => {
  assert.equal(matchesConfig('/help', '/help/:path*'), true);
  assert.equal(matchesConfig('/help/a/b', '/help/:path*'), true);
  assert.equal(matchesConfig('/thing/[id]', '/thing/:id'), true);
  assert.equal(matchesConfig('/thing/a/b', '/thing/:id'), false);
  assert.equal(matchesConfig('/features/deep', '/features'), false);
});
