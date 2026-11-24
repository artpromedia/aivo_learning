// Run from a checkout with dependencies installed: node scripts/qa/prelearner-mounted/run.cjs
// ReactDOM drives the actual web/React Native components. Test doubles cover only host services.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const repo = path.resolve(__dirname, "../../..");
const fromRepo = createRequire(path.join(repo, "package.json"));
const resolvers = [
  fromRepo,
  ...["apps/web", "apps/mobile", "packages/prelearner"].map((p) =>
    createRequire(path.join(repo, p, "package.json")),
  ),
];
const dep = (name) => {
  for (const dir of resolvers) {
    try {
      return dir.resolve(name);
    } catch {}
  }
  return require.resolve(name);
};
const { JSDOM } = require(dep("jsdom")),
  esbuild = require(dep("esbuild"));
const { randomUUID } = require("node:crypto");
const React = require(dep("react"));
const dom = new JSDOM('<main id="root"></main>', {
  url: "https://school.example.test",
  pretendToBeVisual: true,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: dom.window.navigator,
});
Object.defineProperty(globalThis, "crypto", {
  configurable: true,
  value: require("node:crypto").webcrypto,
});
const { createRoot } = require(dep("react-dom/client"));
const native = path.join(
    repo,
    "apps/mobile/src/preparation/NativePreparation.tsx",
  ),
  web = path.join(
    repo,
    "apps/web/src/components/prelearner/PreparationWorkspace.tsx",
  );
const fixtures = path.join(
  repo,
  "packages/prelearner/test/fixtures/journey-service.mjs",
);
const nativeHost = path.join(__dirname, "native-host.cjs");
const mods = {
  "react-native-svg":
    'import React from "react";export default function Svg({children}){return React.createElement("svg",null,children)};export const Circle=()=>React.createElement("circle");',
  "react-native": "module.exports=require(" + JSON.stringify(nativeHost) + ")",
  "@mobile/components/ApprovedType":
    "module.exports=require(" + JSON.stringify(nativeHost) + ")",
  "expo-speech":
    "export async function stop(){}; export function speak(text){globalThis.__preparation.spoken=text;}",
  "expo-crypto": "export const randomUUID=()=>globalThis.crypto.randomUUID()",
  "@mobile/AppContext":
    "export const useApp=()=>globalThis.__preparation.context;",
  "@/lib/api/wire/base":
    'export const apiUrl=x=>x, authHeaders=()=>({Authorization:"Bearer fictional-actor"});',
  "@mobile/auth": 'export const ensureFreshToken=async()=>"fresh";',
  "@mobile/components/onboarding/SchoolStep":
    'import React from "react";export const SchoolStep=()=>React.createElement("div",null,"School directory");',
  "@mobile/components/assessment/EducationContextStep":
    'export const parseSubjectMap=x=>{try{return JSON.parse(x||"[]")}catch{return []}},parseSchoolBinding=x=>{try{return JSON.parse(x||"null")}catch{return null}};',
  "@mobile/theme": "export const FONT={};",
  "@mobile/screens/Baseline":
    'import React from "react";export function Baseline(props){globalThis.__preparation.scored=props;return React.createElement("div",null,"Existing scored discovery");}',
  "@/components/brand/AivoLogo":
    'import React from "react";export function AivoLogo(){return React.createElement("img",{alt:"Aivo Learning"});}',
  "@/lib/auth/actions": "export const signOutAction=async()=>{};",
  "@/lib/prelearner/draftStorage":
    "export const browserDraftStorage=globalThis.__preparation.device;",
  "@mobile/lib/prelearner/draftStorage":
    "export const nativeDraftStorage=globalThis.__preparation.device;",
  "@/components/parent/curriculum/SchoolAffiliationForm":
    'import React from "react";export const SchoolAffiliationForm=()=>React.createElement("div",null,"School directory");',
  "@/components/assessment/EducationContextSection":
    'export const parseSubjectMap=(raw)=>{try{return JSON.parse(raw||"[]")}catch{return []}};',
  "lucide-react":
    'import React from "react";const icon=()=>React.createElement("span",{"aria-hidden":"true"}); export const BookOpen=icon,ClipboardList=icon,FileText=icon,Leaf=icon,Lock=icon;',
};
const pkg = path.join(repo, "packages/prelearner/src");
function resolver() {
  return {
    name: "preparation-test-host",
    setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => {
        if (Object.hasOwn(mods, args.path))
          return { namespace: "mock", path: args.path };
        if (args.path === nativeHost) return { path: nativeHost };
        if (/^react($|\/)/.test(args.path))
          return { external: true, path: dep(args.path) };
        if (args.path.startsWith("@aivo/prelearner"))
          return {
            path: path.join(
              pkg,
              args.path === "@aivo/prelearner"
                ? "index.ts"
                : args.path.split("/").at(-1) + ".ts",
            ),
          };
        // Fixture tests normally use compiled artifacts. Bundle the same source as the renderers here.
        if (args.importer === fixtures && args.path.includes("/dist/"))
          return {
            path: path.join(pkg, path.basename(args.path, ".js") + ".ts"),
          };
      });
      b.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
        contents: mods[args.path],
        loader: "js",
      }));
    },
  };
}
const scratch = fs.mkdtempSync(
  path.join(os.tmpdir(), "aivo-preparation-mount-"),
);
let renderer;
let actor = "";
const container = document.querySelector("#root");
let hub;
const host = (globalThis.__preparation = { device: null, context: null });
const store = new Map();
let deviceWritesUnavailable = false;
host.device = {
  async read(s) {
    return structuredClone(
      store.get(
        JSON.stringify([
          s.tenantId,
          s.learnerId,
          s.source,
          s.cycleId,
          s.requestId,
          s.respondentId,
          s.role,
          s.revision,
        ]),
      ) ?? null,
    );
  },
  async write(s, d) {
    if (deviceWritesUnavailable) throw new Error("The test device cannot save a draft.");
    store.set(
      JSON.stringify([
        s.tenantId,
        s.learnerId,
        s.source,
        s.cycleId,
        s.requestId,
        s.respondentId,
        s.role,
        s.revision,
      ]),
      structuredClone(d),
    );
  },
  async remove(s) {
    store.delete(
      JSON.stringify([
        s.tenantId,
        s.learnerId,
        s.source,
        s.cycleId,
        s.requestId,
        s.respondentId,
        s.role,
        s.revision,
      ]),
    );
  },
  async clearOwner() {
    store.clear();
  },
};
const json = (obj, status = 200) =>
  new Response(obj == null ? null : JSON.stringify(obj), {
    status,
    headers: { "Content-type": "application/json" },
  });
globalThis.fetch = async (path, init) => {
  const url = new URL(path, dom.window.location.href);
  try {
    if (url.pathname === "/api/prelearner/command") {
      const { op, args } = JSON.parse(init.body);
      const result = await hub.api(actor)[op](...args);
      return json(result, result == null ? 204 : 200);
    }
    assert.match(url.pathname, /^\/api\/prelearner\/requests\/[^/]+\/draft$/);
    const body = init.body ? JSON.parse(init.body) : null,
      s = body?.scope ?? Object.fromEntries(url.searchParams);
    s.revision = Number(s.revision);
    return json(
      body
        ? await hub.transport(actor).write(s, body)
        : await hub.transport(actor).read(s),
    );
  } catch (e) {
    if (["forbidden", "conflict"].includes(e.code))
      return json({ message: e.message }, e.code === "forbidden" ? 403 : 409);
    console.error("Fixture request failed", url.pathname, e.message);
    throw e;
  }
};
const text = () => container.textContent.replace(/\s+/g, " ").trim();
const norm = (s) => s.replace(/\s+/g, " ").trim();
const chosen = (el) =>
  norm(el.getAttribute("aria-label") || el.textContent || "");
const items = () => [
  ...container.querySelectorAll("button:not([disabled]),label,summary,a[href]"),
];
const find = (label) =>
  items().find((el) =>
    typeof label === "string" ? chosen(el) === label : label.test(chosen(el)),
  );
let clicks = 0,
  screens = new Set(),
  roles = 0;
const debug = () =>
  text().slice(0, 400) +
  " | controls: " +
  items().map(chosen).slice(-18).join(" / ");
async function click(which) {
  const el = typeof which === "object" && which?.nodeType ? which : find(which);
  assert.ok(el, "Cannot find " + which + " on " + debug());
  await React.act(async () => {
    el.click();
  });
  clicks++;
}
function has(id) {
  const s = text();
  return (
    s.includes(id + " ·") ||
    !!container.querySelector('[data-testid="preparation-' + id + '"]') ||
    !!container.querySelector('[data-screen-id="' + id + '"]') ||
    !!container.querySelector('[data-screen="' + id + '"]') ||
    s.includes(id + "Edited") ||
    s.includes(id + "New")
  );
}
function at(id) {
  assert.ok(has(id), "Expected " + id + " in " + debug());
  screens.add(id);
}
async function unmount() {
  if (renderer) {
    await React.act(async () => renderer.unmount());
    renderer = null;
  }
}
async function mount(bundle, platform, child, source, who, role, token) {
  await unmount();
  actor = who;
  const authRole = {
    primary: "parent",
    second: "parent",
    caregiver: "caregiver",
    therapist: "therapist",
    support: "support",
    teacher: "teacher",
    learner: "learner",
  }[role];
  const user = {
    tenantId: "district-fixture",
    userId: who,
    firstName: who,
    role: authRole,
    homeHref: "/home",
  };
  host.context = {
    role: authRole,
    currentUser: user,
    intent: { params: { learnerId: child }, query: { source } },
    detail: { id: child },
    setScreen() {},
    registerNavGuard: () => () => {},
  };
  const entry = token
    ? { kind: "link", token }
    : {
        kind: role === "learner" ? "learner" : "coordinator",
        learnerId: child,
        source,
      };
  renderer = createRoot(container);
  await React.act(async () => {
    renderer.render(
      platform === "web"
        ? React.createElement(bundle.PreparationWorkspace, {
            entry,
            principal: user,
          })
        : React.createElement(bundle.NativePreparation, { token }),
    );
  });
}
async function consentAndFill(platform, source) {
  at("R2");
  await click(/^I understand this use/);
  await click("Begin assessment");
  at("R3");
  let checkedNavigation = false;
  for (let i = 0; i < 45; i++) {
    const skip = find("Skip optional question");
    const realAnswer =
      source === "family" ? "Making & building things" : "Noticing patterns";
    if (find(realAnswer)) {
      if (platform === "web" && !checkedNavigation) {
        deviceWritesUnavailable = true;
        try {
          await click(realAnswer);
          await click("My assessment");
          at("R3");
          assert.ok(text().includes("Keep the form open and retry."));
        } finally {
          deviceWritesUnavailable = false;
        }
        // The same destination is reachable once the edit is durable, also
        // for a respondent who entered through the private request link.
        await click("My assessment");
        at("R2");
        await click("Resume at this question");
        at("R3");
        checkedNavigation = true;
      } else {
        await click(realAnswer);
      }
    } else if (!skip) {
      const expand = find("Can’t answer from your experience?");
      if (
        expand &&
        (platform === "web"
          ? !expand.parentElement.open
          : !find("I'm not sure"))
      )
        await click(expand);
      await click("I'm not sure");
    }
    if (find("Next")) {
      await click("Next");
      continue;
    }
    const review = items()
      .filter((el) => chosen(el) === "Review answers")
      .at(-1);
    assert.ok(review, "Review unavailable: " + debug());
    await click(review);
    break;
  }
  if (platform === "web") assert.ok(checkedNavigation, "The unsaved navigation check must run in every respondent journey.");
  at("R4");
  await click("These answers reflect my own observations.");
  await click("Submit my observations");
  at("R5");
  roles++;
}
async function scenario(bundle, platform, source) {
  const b = hub.boards.find(
    (row) => row.learnerId === "Ari" && row.source === source,
  );
  const owner = b.requests[0];
  const other = b.eligible.slice(0, 2);
  await mount(
    bundle,
    platform,
    b.learnerId,
    source,
    owner.respondentId,
    owner.role,
  );
  at("CO1");
  await click("Choose respondents");
  at("CO2");
  for (const p of other) await click(new RegExp(p.name + "(?:[A-Z ·]|$)"));
  await click("Send requests");
  at("CO1");
  await click("Details");
  at("CO3");
  await click("Back to board");
  await click("Start");
  await consentAndFill(platform, source);
  for (const r of b.requests.slice(1)) {
    await mount(bundle, platform, "Ari", source, "Ari", "learner");
    at("LW1");
    assert.ok(!find("Start my discovery"));
    assert.ok(!text().includes(r.person.email));
    await mount(
      bundle,
      platform,
      "Ari",
      source,
      r.respondentId,
      r.role,
      r.requestId + "/" + r.linkVersion,
    );
    at("R0");
    await click("Open private request");
    at("R1");
    await click("Continue with my account");
    await consentAndFill(platform, source);
  }
  await mount(bundle, platform, "Ari", source, owner.respondentId, owner.role);
  at("CO1");
  await click("See discovery plan");
  at("CO4");
  await click("View answers");
  assert.ok(text().includes("submitted input"));
  await mount(bundle, platform, "auth-Ari", source, "auth-Ari", "learner");
  at("LW1");
  await click("Start my discovery");
  at("LW2");
  const real = await hub.api("Ari").start(b, "already-started");
  assert.equal(
    real.title,
    source === "family"
      ? "Build a pattern with blocks"
      : "Spot the repeating pattern",
  );
  assert.ok(text().includes(real.title));
  await click(real.options[0].label);
  assert.ok(text().includes("pattern") || text().includes("try"));
  if (platform === "native") {
    await click("Continue to discovery");
    assert.equal(host.scored.learnerId, b.learnerId);
    assert.deepEqual(host.scored.preparation, { source, cycleId: b.cycleId });
  } else {
    const url = new URL(find("Continue discovery").href);
    assert.equal(url.pathname, "/learner/baseline");
    assert.equal(url.searchParams.get("preparationSource"), source);
    assert.equal(url.searchParams.get("preparationCycle"), b.cycleId);
  }
  const expired = b.requests[1];
  expired.status = "expired";
  await mount(
    bundle,
    platform,
    "Ari",
    source,
    other[0].id,
    other[0].role,
    expired.requestId + "/" + expired.linkVersion,
  );
  at("R0");
  await click("Open private request");
  at("EX1");
  await unmount();
}
(async () => {
  const out = path.join(scratch, "renderers.cjs");
  await esbuild.build({
    stdin: {
      contents: `export {PreparationWorkspace} from ${JSON.stringify(web)};export {NativePreparation} from ${JSON.stringify(native)};export {TestService} from ${JSON.stringify(fixtures)}`,
      resolveDir: repo,
      loader: "tsx",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    plugins: [resolver()],
    jsx: "automatic",
    loader: { ".png": "dataurl", ".css": "empty" },
    logLevel: "error",
    outfile: out,
  });
  const bundle = require(out);
  for (const platform of ["web", "native"]) {
    store.clear();
    hub = new bundle.TestService();
    screens = new Set();
    const count = roles,
      start = clicks;
    for (const source of ["family", "district"])
      await scenario(bundle, platform, source);
    assert.equal(screens.size, 13);
    assert.equal(roles - count, 6);
    console.log(
      platform +
        ": all 13 approved screens mounted, 6 adult forms submitted, two learner starts; " +
        (clicks - start) +
        " UI selections.",
    );
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await unmount();
    dom.window.close();
    fs.rmSync(scratch, { recursive: true, force: true });
  });
