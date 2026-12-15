// Pins the official-logo gate (owner decision D11, gate 1): the official
// files unchanged, embedded whole in the learner design evidence, rendered by
// the web logo component, and carried by each registered learner header.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ADULT_HEADERS,
  BUNDLED_COPIES,
  EVIDENCE,
  FOCUS_SAMPLE_ROOT,
  LEARNER_HEADERS,
  OFFICIAL_LOGOS,
  ONE_PRODUCT_SAMPLE_ROOT,
  OPEN_COPIES,
  checkAdultHeaders,
  checkAssets,
  checkBrandSample,
  checkEvidence,
  checkHeaders,
  checkImageHeader,
  checkNativeHeader,
  checkOpenCopies,
  checkWebHeader,
  checkWebLogoComponent,
  learnerHeader,
  oneProductSamples,
  sha256,
  typedBrandInSource,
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
  // One bundled copy (mobile) before D15; the public site's two copies and the
  // platform console's white logo are pinned with it since.
  assert.match(out, /^OK: 6 official logo files and 4 bundled copies match their pins/);
});

// ---- D15: copies, adult and public headers, the one-product samples ----

test("copies: the public site's and the platform console's copies are the official bytes", () => {
  for (const copy of [
    "apps/web/public/gate3/logo.png",
    "apps/web/public/family-editorial/logo.png",
    "apps/platform-admin/public/assets/aivo-logo-white-sm.png",
  ]) {
    assert.ok(copy in BUNDLED_COPIES, copy);
    assert.equal(sha256(repoFile(copy)), OFFICIAL_LOGOS[BUNDLED_COPIES[copy]], copy);
  }
});

test("open copies: a diverged copy is reported, and fails once it is the official bytes, or is gone", () => {
  const logos = { "a.png": sha256(LOGO) };
  const entry = { "c.png": { original: "a.png", open: "MT-16 (codex): replace" } };
  const read = (files) => (file) => files[file] ?? null;

  const diverged = checkOpenCopies(read({ "a.png": LOGO, "c.png": Buffer.from("recompressed") }), logos, entry);
  assert.deepEqual(diverged.failures, []);
  assert.match(diverged.open[0], /c\.png: not the bytes of a\.png \[MT-16 \(codex\)/);

  const fixed = checkOpenCopies(read({ "a.png": LOGO, "c.png": LOGO }), logos, entry);
  assert.match(fixed.failures[0], /c\.png is now a\.png, byte for byte, and OPEN_COPIES still marks it open/);

  const gone = checkOpenCopies(read({ "a.png": LOGO }), logos, entry);
  assert.match(gone.failures[0], /c\.png is registered in OPEN_COPIES and does not exist/);

  const unknown = checkOpenCopies(read({ "c.png": LOGO }), logos, { "c.png": { original: "z.png", open: "MT-16 (codex): x" } });
  assert.match(unknown.failures[0], /z\.png, which is not an official file/);

  // A copy cannot be both pinned and open, and every open copy names a finding and a lane.
  for (const [copy, { original, open }] of Object.entries(OPEN_COPIES)) {
    assert.ok(!(copy in BUNDLED_COPIES), copy);
    assert.ok(original in OFFICIAL_LOGOS, copy);
    assert.match(open, /^(AU|FA|ED|IA|MT)-\d+ \((codex|devin|antigravity|lead)\): /, copy);
  }
});

test("a drifted pinned copy of the public logo fails", () => {
  const files = Object.fromEntries(
    [...Object.keys(OFFICIAL_LOGOS), ...Object.keys(BUNDLED_COPIES)].map((file) => [file, repoFile(file)]),
  );
  assert.deepEqual(checkAssets((file) => files[file] ?? null), []);
  files["apps/web/public/gate3/logo.png"] = Buffer.from("re-exported at another size");
  const found = checkAssets((file) => files[file] ?? null);
  assert.equal(found.length, 1);
  assert.match(found[0], /apps\/web\/public\/gate3\/logo\.png differs from apps\/web\/public\/assets\/aivo-logo-purple-sm\.png/);
});

test("typed brand in a component: an element whose whole text is the brand", () => {
  assert.match(typedBrandInSource("<h2>AIVO Learning</h2>"), /types the brand/);
  assert.match(typedBrandInSource("<span className=\"mark\">\n  Aivo\n</span>"), /types the brand/);
  assert.match(typedBrandInSource("<H2>aivo learning</H2>"), /types the brand/);
  assert.equal(typedBrandInSource("<p>Aivo Learning keeps the plan in one place.</p>"), null);
  assert.equal(typedBrandInSource('<aside aria-label="Aivo Learning"><AivoLogo /></aside>'), null);
  assert.equal(typedBrandInSource("// <h2>AIVO Learning</h2>\nexport const x = 1;"), null);
});

test("image header: an official file with alt text passes; an icon, a diverged copy or no alt text fails", () => {
  const official = ["pub/assets/aivo-logo-white-sm.png"];
  const frame = (img) => `export function Brand() { return <div>${img}</div>; }`;
  const good = '<Image src="/assets/aivo-logo-white-sm.png" alt="Aivo Learning" width={640} height={258} />';
  assert.deepEqual(checkImageHeader(frame(good), "pub", official), []);
  assert.deepEqual(checkImageHeader(frame(good.replace('alt="Aivo Learning"', 'alt={t("logoAlt")}')), "pub", official), []);
  assert.match(checkImageHeader(frame('<Image src="/brand/aivo-icon.png" alt="Aivo" />'), "pub", official)[0], /does not show an official logo file from pub/);
  // The same path in an app whose copy is not pinned is not an official file.
  assert.match(checkImageHeader(frame(good), "other-app/public", official)[0], /does not show an official logo file/);
  assert.match(checkImageHeader(frame(good.replace(' alt="Aivo Learning"', "")), "pub", official)[0], /alt text ""/);
  assert.match(checkImageHeader(frame(good.replace("Aivo Learning", "Logo")), "pub", official)[0], /it names Aivo/);
});

test("adult headers: each kind is judged, a typed brand fails every kind, and open items only shrink", () => {
  const component = `import { AivoLogo } from "@/components/brand/AivoLogo";\nexport const Bar = () => <header><AivoLogo /></header>;`;
  const shell = `import { Bar } from "./Bar";\nexport const Shell = ({ children }) => <div><Bar />{children}</div>;`;
  const files = {
    "Bar.tsx": component,
    "Shell.tsx": shell,
    "Bare.tsx": `export const Shell = ({ children }) => <div>{children}</div>;`,
    "Public.tsx": `export const P = () => <Image src="/gate3/logo.png" alt="Aivo Learning" />;`,
    "Typed.tsx": `${component}\nexport const T = () => <h2>AIVO Learning</h2>;`,
    "Screen.tsx": `export const S = () => <Card><h2>AIVO Learning</h2></Card>;`,
    "Clean.tsx": `export const S = () => <Card><h2>{t("title")}</h2></Card>;`,
    "Native.tsx": `const LOGO = require("@assets/aivo-logo-purple.png");\nexport const N = () => <Image source={LOGO} accessibilityLabel={t("brand")} />;`,
  };
  const read = (file) => files[file] ?? null;
  const official = ["pub/gate3/logo.png"];
  const bar = { frame: "family", file: "Bar.tsx", kind: "component" };
  const judge = (headers) => checkAdultHeaders(read, headers, official);

  const passing = judge([
    bar,
    { frame: "family", file: "Shell.tsx", kind: "mounts", mounts: { component: "Bar", file: "Bar.tsx" } },
    { frame: "public", file: "Public.tsx", kind: "image", publicDir: "pub" },
    { frame: "invite", file: "Clean.tsx", kind: "screen" },
    { frame: "mobile", file: "Native.tsx", kind: "native" },
  ]);
  assert.deepEqual(passing, { failures: [], open: [] });

  // A shell that stops mounting the bar, or mounts one that is not registered, fails.
  assert.match(
    judge([bar, { frame: "family", file: "Bare.tsx", kind: "mounts", mounts: { component: "Bar", file: "Bar.tsx" } }]).failures[0],
    /Bare\.tsx does not render <Bar>, which carries the logo/,
  );
  assert.match(
    judge([{ frame: "family", file: "Shell.tsx", kind: "mounts", mounts: { component: "Bar", file: "Bar.tsx" } }]).failures[0],
    /mounts Bar\.tsx, which is not a registered header that carries the logo/,
  );

  // A typed brand fails a frame that also shows the logo, and a screen inside a frame.
  assert.match(judge([{ frame: "x", file: "Typed.tsx", kind: "component" }]).failures[0], /Typed\.tsx types the brand/);
  assert.match(judge([{ frame: "x", file: "Screen.tsx", kind: "screen" }]).failures[0], /Screen\.tsx types the brand/);

  // Open: reported while it fails, a failure once it passes, a failure when the file is gone.
  const open = judge([{ frame: "x", file: "Screen.tsx", kind: "screen", open: "MT-12 (codex): typed heading" }]);
  assert.deepEqual(open.failures, []);
  assert.match(open.open[0], /Screen\.tsx: types the brand .* \[MT-12 \(codex\): typed heading\]/);
  assert.match(
    judge([{ frame: "x", file: "Clean.tsx", kind: "screen", open: "MT-12 (codex): typed heading" }]).failures[0],
    /Clean\.tsx now passes, and ADULT_HEADERS still marks it open/,
  );
  assert.match(judge([{ frame: "x", file: "Gone.tsx", kind: "component", open: "FA-2 (codex): x" }]).failures[0], /does not exist/);
  assert.match(judge([{ frame: "x", file: "Clean.tsx", kind: "banner" }]).failures[0], /unknown kind "banner"/);
});

test("the adult registry names real files, known kinds, and a finding and lane for every open item", () => {
  const kinds = ["component", "image", "native", "mounts", "screen"];
  const files = new Set();
  for (const header of ADULT_HEADERS) {
    assert.ok(fs.existsSync(path.join(repoRoot, header.file)), header.file);
    assert.ok(!files.has(header.file), `${header.file} is registered twice`);
    files.add(header.file);
    assert.ok(kinds.includes(header.kind), header.file);
    assert.ok(typeof header.frame === "string" && header.frame.length > 0, header.file);
    if (header.kind === "image") assert.ok(fs.existsSync(path.join(repoRoot, header.publicDir)), header.file);
    if (header.kind === "mounts") assert.ok(ADULT_HEADERS.some((h) => h.file === header.mounts.file && !h.open), header.file);
    if (header.open) assert.match(header.open, /^(AU|FA|ED|IA|MT)-\d+ \((codex|devin|antigravity|lead)\): /, header.file);
  }
  // The frames of one-product/BRIEF.md section 3.1 that exist today are all registered.
  for (const frame of ["access", "family workspace", "educator workspace", "public site", "platform admin sign-in"]) {
    assert.ok(ADULT_HEADERS.some((h) => h.frame === frame), frame);
  }
});

const brandImg = (bytes = LOGO, alt = "Aivo Learning") => `<img data-aivo-logo alt="${alt}" src="${dataUri(bytes)}">`;
const page = (body, head = "") => `<!doctype html><html><head>${head}<style>.x{color:#28233f}</style></head><body>${body}</body></html>`;

test("one-product sample: the marked official file passes, once or on several screens", () => {
  const one = page(`<header class="bar"><a href="#">${brandImg()}</a><nav><a>Home</a><a>Plan</a></nav></header><main><h1>Home</h1></main>`);
  assert.deepEqual(checkBrandSample(one, DIGESTS), []);
  const several = page(`<section>${brandImg()}</section><section dir="rtl">${brandImg()}</section>`);
  assert.deepEqual(checkBrandSample(several, DIGESTS), []);
  // Prose that mentions Aivo is not a typed brand.
  assert.deepEqual(checkBrandSample(page(`${brandImg()}<p>Aivo Learning keeps the plan in one place.</p>`), DIGESTS), []);
});

test("one-product sample: a typed brand, a redraw, changed bytes, a linked file or no alt text fails", () => {
  assert.ok(checkBrandSample(page(`${brandImg()}<span class="aivo-mark">Aivo</span>`), DIGESTS).some((p) => /typed brand/.test(p)));
  assert.ok(checkBrandSample(page(`<h2>AIVO Learning</h2>`), DIGESTS).some((p) => /typed brand/.test(p)));

  const altered = Buffer.from(LOGO);
  altered[0] ^= 1;
  assert.ok(checkBrandSample(page(brandImg(altered)), DIGESTS).some((p) => /not an official file's own bytes/.test(p)));
  assert.ok(checkBrandSample(page('<img data-aivo-logo alt="Aivo Learning" src="../logo.png">'), DIGESTS).some((p) => /not embedded as a PNG data URI/.test(p)));
  assert.ok(checkBrandSample(page(brandImg(LOGO, "")), DIGESTS).some((p) => /alt text is ""/.test(p)));

  assert.ok(checkBrandSample(page('<svg data-aivo-logo viewBox="0 0 10 10"><path d="M0 0"/></svg>'), DIGESTS).some((p) => /never drawn/.test(p)));
  assert.ok(checkBrandSample(page(`${brandImg()}<svg aria-label="Aivo Learning"><path d="M0 0"/></svg>`), DIGESTS).some((p) => /never redrawn/.test(p)));
  // A logo image that is not marked escapes the byte check, so it fails.
  assert.ok(checkBrandSample(page(`${brandImg()}<img alt="Aivo Learning logo" src="mark.png">`), DIGESTS).some((p) => /not marked data-aivo-logo/.test(p)));
});

test("one-product sample: a page shows the logo or says it shows no brand, never neither and never both", () => {
  const partsSheet = page("<main><h1>Parts</h1><button>Save</button></main>");
  assert.ok(checkBrandSample(partsSheet, DIGESTS).some((p) => /no official logo on the page/.test(p)));
  const declared = page("<main><h1>Parts</h1></main>", '<meta name="aivo-brand" content="none">');
  assert.deepEqual(checkBrandSample(declared, DIGESTS), []);
  const both = page(brandImg(), '<meta name="aivo-brand" content="none">');
  assert.ok(checkBrandSample(both, DIGESTS).some((p) => /declares .* and shows a logo/.test(p)));
  // The declaration does not excuse a typed brand.
  const typed = page("<b>aivo</b>", '<meta name="aivo-brand" content="none">');
  assert.ok(checkBrandSample(typed, DIGESTS).some((p) => /typed brand/.test(p)));
  // A learner header counts as the page's logo; its own image is judged by the learner rule.
  assert.deepEqual(checkBrandSample(page(goodHeader), DIGESTS), []);
});

test("one-product samples: an absent folder checks nothing, and every page is found once it exists", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "logo-gate-"));
  try {
    assert.deepEqual(oneProductSamples(root), []);
    const dir = path.join(root, ONE_PRODUCT_SAMPLE_ROOT, "family");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(root, ONE_PRODUCT_SAMPLE_ROOT, "index.html"), page("<h1>Index</h1>"));
    fs.writeFileSync(path.join(dir, "home.html"), page(brandImg()));
    fs.writeFileSync(path.join(dir, "notes.md"), "not a page");
    assert.deepEqual(oneProductSamples(root), [
      `${ONE_PRODUCT_SAMPLE_ROOT}/family/home.html`,
      `${ONE_PRODUCT_SAMPLE_ROOT}/index.html`,
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the gate fails on a typed one-product sample, end to end", () => {
  // Run the real gate against a copy of the files it reads, with one typed sample planted.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "logo-gate-e2e-"));
  try {
    const copy = (rel) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.copyFileSync(path.join(repoRoot, rel), path.join(root, rel));
    };
    copy("scripts/ci/check-official-logo.mjs");
    for (const file of [...Object.keys(OFFICIAL_LOGOS), ...Object.keys(BUNDLED_COPIES), ...Object.keys(OPEN_COPIES), ...EVIDENCE]) copy(file);
    copy("apps/web/src/components/brand/AivoLogo.tsx");
    for (const name of fs.readdirSync(path.join(repoRoot, "apps/web/messages"))) {
      if (name.endsWith(".json")) copy(`apps/web/messages/${name}`);
    }
    for (const header of [...LEARNER_HEADERS, ...ADULT_HEADERS]) copy(header.file);
    const run = () => {
      try {
        return { status: 0, out: execFileSync("node", ["scripts/ci/check-official-logo.mjs"], { cwd: root, encoding: "utf8", stdio: "pipe" }) };
      } catch (error) {
        return { status: error.status, out: `${error.stdout}${error.stderr}` };
      }
    };
    assert.equal(run().status, 0, run().out);

    const sampleDir = path.join(root, ONE_PRODUCT_SAMPLE_ROOT);
    fs.mkdirSync(sampleDir, { recursive: true });
    const official = fs.readFileSync(path.join(repoRoot, "apps/web/public/assets/aivo-logo-purple-sm.png"));
    fs.writeFileSync(path.join(sampleDir, "access.html"), page(`<header>${brandImg(official)}</header><main><h1>Sign in</h1></main>`));
    const good = run();
    assert.equal(good.status, 0, good.out);
    assert.match(good.out, /1 one-product sample page\(s\) checked/);

    fs.writeFileSync(path.join(sampleDir, "marketing.html"), page('<header><span class="aivo-mark">Aivo</span></header>'));
    const bad = run();
    assert.equal(bad.status, 1);
    assert.match(bad.out, /2026-12-one-product\/marketing\.html: no official logo on the page/);
    assert.match(bad.out, /2026-12-one-product\/marketing\.html: a typed brand stands in for the logo/);

    // The Focus samples (D17) are held to the same rule.
    fs.rmSync(path.join(sampleDir, "marketing.html"));
    const focusDir = path.join(root, FOCUS_SAMPLE_ROOT);
    fs.mkdirSync(focusDir, { recursive: true });
    fs.writeFileSync(path.join(focusDir, "index.html"), page(`<header>${brandImg(official)}</header><main><h1>Focus</h1></main>`));
    const focusGood = run();
    assert.equal(focusGood.status, 0, focusGood.out);
    assert.match(focusGood.out, /1 Focus sample page\(s\) checked/);
    fs.writeFileSync(path.join(focusDir, "screen.html"), page('<header><span class="brand">Aivo</span></header>'));
    const focusBad = run();
    assert.equal(focusBad.status, 1);
    assert.match(focusBad.out, /2026-12-focus\/screen\.html: no official logo on the page/);
    assert.match(focusBad.out, /2026-12-focus\/screen\.html: a typed brand stands in for the logo/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
