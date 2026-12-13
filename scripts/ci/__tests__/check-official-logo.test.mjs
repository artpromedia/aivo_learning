// Pins the official-logo gate (owner decision D11, gate 1): the official
// files unchanged, embedded whole in the learner design evidence, rendered by
// the web logo component, and carried by each registered learner header.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUNDLED_COPIES,
  EVIDENCE,
  LEARNER_HEADERS,
  OFFICIAL_LOGOS,
  checkAssets,
  checkEvidence,
  checkHeaders,
  checkNativeHeader,
  checkWebHeader,
  checkWebLogoComponent,
  learnerHeader,
  sha256,
} from "../check-official-logo.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const repoFile = (file) => fs.readFileSync(path.join(repoRoot, file));

// A stand-in "official file" for the pure tests: any bytes, pinned by digest.
const LOGO = Buffer.from("not a real image, only bytes with a digest");
const DIGESTS = [sha256(LOGO)];
const dataUri = (bytes) => `data:image/png;base64,${bytes.toString("base64")}`;
const sample = ({ header, body = "" }) =>
  `<!doctype html><html><head><style>.brand{color:#7c3aed}</style></head><body>${header}${body}` +
  `<script>const label = "<b>aivo</b>";</script></body></html>`;
const goodHeader = `<header id="learner-header" aria-label="Learner lesson"><img id="logo" alt="Aivo Learning" src="${dataUri(LOGO)}"></header>`;

test("assets: the pinned files pass and the bundled copy equals its original", () => {
  assert.deepEqual(checkAssets((file) => repoFile(file)), []);
  assert.equal(
    sha256(repoFile("apps/mobile/assets/aivo-logo-purple.png")),
    OFFICIAL_LOGOS[BUNDLED_COPIES["apps/mobile/assets/aivo-logo-purple.png"]],
  );
});

test("assets: a changed, missing or diverged file fails", () => {
  const logos = { "a.png": sha256(LOGO) };
  const copies = { "b.png": "a.png" };
  const files = { "a.png": LOGO, "b.png": LOGO };
  const read = (over) => (file) => ({ ...files, ...over })[file] ?? null;
  assert.deepEqual(checkAssets(read({}), logos, copies), []);
  assert.match(checkAssets(read({ "a.png": Buffer.from("redrawn") }), logos, copies)[0], /not the pinned official logo/);
  assert.match(checkAssets(read({ "a.png": undefined }), logos, copies)[0], /a\.png is missing/);
  assert.match(checkAssets(read({ "b.png": Buffer.from("recompressed") }), logos, copies)[0], /b\.png differs from a\.png/);
  assert.match(checkAssets(read({ "b.png": undefined }), logos, copies)[0], /b\.png is missing/);
});

test("evidence: the official bytes with alt text in a learner header pass", () => {
  assert.deepEqual(checkEvidence(sample({ header: goodHeader }), DIGESTS), []);
});

test("evidence: a typed brand fails, in the header or anywhere else", () => {
  // The D11-R1 finding itself: typed text in a reviewer toolbar, no learner header.
  const typedToolbar = sample({ header: "", body: '<div class="brand" aria-label="Aivo">aivo</div>' });
  const found = checkEvidence(typedToolbar, DIGESTS);
  assert.ok(found.some((p) => /no learner header/.test(p)));
  assert.ok(found.some((p) => /typed brand stands in for the logo/.test(p)));

  const typedHeader = sample({ header: '<header id="learner-header"><span>Aivo Learning</span></header>' });
  const inHeader = checkEvidence(typedHeader, DIGESTS);
  assert.ok(inHeader.some((p) => /holds 0 images/.test(p)));
  assert.ok(inHeader.some((p) => /holds text/.test(p)));
  assert.ok(inHeader.some((p) => /typed brand/.test(p)));

  const beside = sample({ header: goodHeader, body: "<p>Welcome</p><strong> AIVO </strong>" });
  assert.ok(checkEvidence(beside, DIGESTS).some((p) => /typed brand/.test(p)));
});

test("evidence: text that only mentions Aivo is not a typed brand", () => {
  const prose = sample({ header: goodHeader, body: "<p>Aivo keeps the problem visible.</p><h2>About Aivo Learning lessons</h2>" });
  assert.deepEqual(checkEvidence(prose, DIGESTS), []);
});

test("evidence: changed bytes, a linked file, missing alt text or a second image fail", () => {
  const altered = Buffer.from(LOGO);
  altered[altered.length - 1] ^= 1;
  const header = (img) => sample({ header: `<header id="learner-header">${img}</header>` });
  assert.match(checkEvidence(header(`<img alt="Aivo Learning" src="${dataUri(altered)}">`), DIGESTS)[0], /not an official file's own bytes/);
  assert.match(checkEvidence(header('<img alt="Aivo Learning" src="logo.png">'), DIGESTS)[0], /not embedded as a PNG data URI/);
  assert.match(checkEvidence(header(`<img alt="" src="${dataUri(LOGO)}">`), DIGESTS)[0], /alt text is ""/);
  assert.match(checkEvidence(header(`<img src="${dataUri(LOGO)}">`), DIGESTS)[0], /alt text is ""/);
  assert.match(checkEvidence(header(`<img alt="Logo" src="${dataUri(LOGO)}">`), DIGESTS)[0], /it names Aivo/);
  const two = `<img alt="Aivo Learning" src="${dataUri(LOGO)}"><img alt="Aivo Learning" src="${dataUri(LOGO)}">`;
  assert.match(checkEvidence(header(two), DIGESTS)[0], /holds 2 images/);
});

test("evidence: a header inside a comment, script or template does not count", () => {
  const hidden = sample({ header: `<!-- ${goodHeader} --><template>${goodHeader}</template>` });
  assert.equal(learnerHeader(hidden), null);
  assert.ok(checkEvidence(hidden, DIGESTS).some((p) => /no learner header/.test(p)));
});

test("evidence: the adaptive sample on this branch passes, and its old typed form fails", () => {
  for (const file of EVIDENCE) assert.deepEqual(checkEvidence(repoFile(file).toString("utf8")), [], file);
  const html = repoFile(EVIDENCE[0]).toString("utf8");
  const img = /<header id="learner-header"[^>]*>(<img\b[^>]*>)/.exec(html)[1];
  const typed = html.replace(img, '<div class="brand" aria-label="Aivo">aivo</div>');
  assert.ok(checkEvidence(typed).some((p) => /typed brand/.test(p)));
});

test("web component: an official path and translated alt text in every locale", () => {
  const component = `export function AivoLogo({ variant = "purple" }) {
    const t = useTranslations("brand");
    return <img src={\`/assets/aivo-logo-\${variant}-sm.png\`} alt={t("logoAlt")} />;
  }`;
  const messages = { en: { brand: { logoAlt: "Aivo Learning" } }, ar: { brand: { logoAlt: "Aivo Learning" } } };
  assert.deepEqual(checkWebLogoComponent(component, messages), []);
  assert.match(checkWebLogoComponent(component.replace("aivo-logo-", "wordmark-"), messages)[0], /no longer renders/);
  assert.match(checkWebLogoComponent(component.replace('alt={t("logoAlt")}', 'alt=""'), messages)[0], /alt text/);
  assert.match(checkWebLogoComponent(component, { ...messages, fr: { brand: {} } })[0], /fr\.json brand\.logoAlt/);
  assert.match(checkWebLogoComponent(component, { ...messages, de: { brand: { logoAlt: "Logo" } } })[0], /de\.json/);
});

test("web header: it renders the brand component, not a name in a comment", () => {
  const good = `import { AivoLogo } from "@/components/brand/AivoLogo";
    export function Shell() { return <header><AivoLogo className="h-8" /></header>; }`;
  assert.deepEqual(checkWebHeader(good), []);
  assert.deepEqual(checkWebHeader("// TODO <AivoLogo />\nexport function H() { return <header>aivo</header>; }"), [
    "does not render <AivoLogo>",
  ]);
  const lookalike = `function AivoLogo() { return <span>aivo</span>; }
    export function Shell() { return <header><AivoLogo /></header>; }`;
  assert.match(checkWebHeader(lookalike)[0], /not the brand component/);
});

test("native header: the bundled file, labelled or explicitly decorative", () => {
  const header = (image) => `const LOGO = require("@assets/aivo-logo-purple.png");
    export function LearnerHeader() { return <View>${image}</View>; }`;
  assert.deepEqual(checkNativeHeader(header('<Image source={LOGO} accessibilityLabel={t("brand")} style={s.logo} />')), []);
  assert.deepEqual(checkNativeHeader(header("<Image source={LOGO} accessible={false} style={s.logo} />")), []);
  assert.deepEqual(
    checkNativeHeader(header('<Image source={LOGO} accessibilityElementsHidden importantForAccessibility="no" />')),
    [],
  );
  assert.match(checkNativeHeader(header("<Image source={LOGO} style={s.logo} />"))[0], /no accessibility label/);
  assert.match(checkNativeHeader(header("<Text>aivo</Text>"))[0], /does not show the bundled official logo/);
  const inline = `export function H() { return <Image source={require("../../../assets/aivo-logo-purple.png")} accessibilityLabel={t("brand")} />; }`;
  assert.deepEqual(checkNativeHeader(inline), []);
  const other = `const LOGO = require("@assets/mascot.png");
    export function H() { return <Image source={LOGO} accessibilityLabel="Aivo" />; }`;
  assert.match(checkNativeHeader(other)[0], /does not show the bundled official logo/);
});

test("headers: an open item is reported, and fails once the header passes", () => {
  const web = `import { AivoLogo } from "@/components/brand/AivoLogo";\nexport const H = () => <AivoLogo />;`;
  const files = { "done.tsx": web, "todo.tsx": "export const H = () => <header />;" };
  const read = (file) => files[file] ?? null;

  const tracked = checkHeaders(read, [
    { file: "done.tsx", platform: "web" },
    { file: "todo.tsx", platform: "web", open: "D11-R2" },
  ]);
  assert.deepEqual(tracked.failures, []);
  assert.equal(tracked.open.length, 1);
  assert.match(tracked.open[0], /todo\.tsx: does not render <AivoLogo> \[D11-R2\]/);

  const stale = checkHeaders(read, [{ file: "done.tsx", platform: "web", open: "D11-R2" }]);
  assert.match(stale.failures[0], /now carries the logo, and LEARNER_HEADERS still marks it open/);

  const regressed = checkHeaders(read, [{ file: "todo.tsx", platform: "web" }]);
  assert.deepEqual(regressed.failures, ["todo.tsx does not render <AivoLogo>"]);

  const gone = checkHeaders(read, [{ file: "missing.tsx", platform: "web", open: "D11-R2" }]);
  assert.match(gone.failures[0], /does not exist/);
});

test("the registry names real files, and every open item names its remediation item", () => {
  for (const header of LEARNER_HEADERS) {
    assert.ok(fs.existsSync(path.join(repoRoot, header.file)), header.file);
    assert.ok(["web", "native"].includes(header.platform), header.file);
    if (header.open) assert.match(header.open, /^D11-R\d+ \(/, header.file);
  }
});

test("the repository passes", () => {
  const out = execFileSync("node", ["scripts/ci/check-official-logo.mjs"], { cwd: repoRoot, encoding: "utf8" });
  assert.match(out, /^OK: 6 official logo files and 1 bundled copy match their pins/);
});
