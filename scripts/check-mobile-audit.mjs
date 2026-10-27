#!/usr/bin/env node
/**
 * check-mobile-audit.mjs
 *
 * Audits every mobile screen under apps/mobile/src/screens/* for the
 * production-readiness defects captured in the W1 sweep:
 *
 *   P1 hardcoded_screen   — screen renders fully from i18n t.raw() / literal
 *                           arrays and does not call api.* nor read from
 *                           context/useData (no fetched data of any kind).
 *                           Static "marketing" copy doesn't count, but a
 *                           screen meant to show user data ("Sessions",
 *                           "Resources", "Privacy", etc.) must hit the API.
 *
 *   P1 dead_click         — onPress is an empty arrow (() => {} / () => null /
 *                           () => undefined / () => void 0). The same shape
 *                           covers async () => {}, (e) => {}, etc.
 *
 *   P1 non_persistent     — screen owns local React state (useState /
 *                           setXxx) that drives user-visible toggles or
 *                           forms but the file never invokes an api.* method.
 *                           These are non-persistent fake forms / toggles.
 *
 *   P1 coming_soon        — Alert.alert("Coming soon") / "Not implemented" /
 *                           "Demo" / "TBD" placeholder copy reaches the user.
 *
 *   P1 missing_destination — setScreen("x") / navigation.navigate("X") where
 *                           the destination screen "x" is not registered in
 *                           apps/mobile/App.tsx (no case "x":, no screen ===
 *                           "x" branch, no Stack/Tab.Screen name="x").
 *
 *   P2 inert_view_button  — A <View> wrapping an Icon that obviously LOOKS
 *                           like a button (style contains "circleBtn" /
 *                           "btn" / "Btn" / "iconBtn") but has no onPress.
 *                           (Common bug: drop a control as a View by mistake.)
 *
 * Output:
 *   - Human:  "[P1] path:line  message" + "    > evidence"
 *   - JSON:   .sweep/findings-check-mobile-audit.json (deterministic;
 *             ran_at always null so diffs stay stable).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the human PASS/FAIL banner
 *
 * Exit: 1 if any P0/P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-mobile-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Files exempt from `hardcoded_screen` because they are intentionally static
// chrome/legal pages that have no user-data dependency. (Privacy.tsx is
// NOT here — it should fetch live policy versions / wire consent toggles to
// api.exportData / api.requestDeletion; it's in suspect.json.)
const ALLOW_HARDCODED_SCREENS = new Set([
  // Visual-only splash screen: just fades the brand and calls onDone.
  "apps/mobile/src/screens/Splash.tsx",
  // PinGate is a 4-digit code entry that delegates verification to the
  // caller's onUnlock; it deliberately holds no data of its own.
  "apps/mobile/src/screens/PinGate.tsx",
  // Complete is the end-of-lesson celebration: its reward numbers (XP, level,
  // badges) ARE live server data — the BX04 award echoed on the lesson-shell
  // complete response, handed over via rememberLessonRewards/lastLessonRewards
  // (FX02: the client never awards XP and never re-fetches what the complete
  // response already returned). The only i18n-sourced list is the static
  // "what you practiced" recap copy; there is no user-data read this screen
  // should be making.
  "apps/mobile/src/screens/Complete.tsx",
]);

// Files exempt from `non_persistent` checks. These hold local state that
// represents transient UI ONLY (e.g., a stepper index, a search filter
// string) and should NOT round-trip to the backend.
const ALLOW_NON_PERSISTENT = new Set([
  // Splash holds a fade timer only.
  "apps/mobile/src/screens/Splash.tsx",
  // PinGate digit input is transient — final value is sent via onUnlock prop.
  "apps/mobile/src/screens/PinGate.tsx",
  // Login is the entry point — it can hold draft email/password without
  // calling api.* directly; useApp().signIn() is the persisted action and
  // we check that separately via auth flow audits.
  "apps/mobile/src/screens/Login.tsx",
]);

// Screen names that App.tsx routes outside the per-role switch (top-level
// gate paths). These are valid setScreen("...") targets even though the
// per-role switch doesn't carry an explicit case.
const APP_GATES = new Set([
  "assessment",   // shell.gate at start of AdultApp body
  "onboarding",   // parent flow gate
  "splash",       // Shell renders Splash when !booted
  "login",        // Shell renders Login when !authRole
]);

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------
const SCREENS_DIR = path.join(ROOT, "apps", "mobile", "src", "screens");
const APP_TSX = path.join(ROOT, "apps", "mobile", "App.tsx");

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts", ".test.tsx", ".test.js", ".test.jsx",
  ".spec.ts", ".spec.tsx", ".spec.js", ".spec.jsx",
  ".stories.tsx", ".stories.ts",
  ".d.ts",
];

// ---------------------------------------------------------------------------
// Utilities.
// ---------------------------------------------------------------------------
function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) return true;
  for (const suffix of EXCLUDE_FILE_SUFFIXES) if (slashed.endsWith(suffix)) return true;
  return false;
}

function listScreens() {
  if (!fs.existsSync(SCREENS_DIR)) return [];
  return fs.readdirSync(SCREENS_DIR)
    .filter((n) => /\.(tsx|jsx)$/.test(n))
    .map((n) => path.join(SCREENS_DIR, n))
    .filter((p) => !isExcluded(p));
}

const fileCache = new Map();
function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length))
    .replace(/(^|[^:/])\/\/[^\n]*/g, (m, p1) => p1 + " ".repeat(m.length - p1.length));
}

// ---------------------------------------------------------------------------
// Catalog the set of valid screen names that App.tsx will render.
// We collect ALL `screen === "x"`, `case "x":`, `Stack.Screen name="x"`,
// and `Tab.Screen name="x"` registrations. Anything setScreen("y") to a
// screen NOT in this set is a missing_destination.
// ---------------------------------------------------------------------------
function gatherRegisteredScreens() {
  const text = readFile(APP_TSX);
  const out = new Set();
  // Always count the gate names (Shell-level transitions).
  for (const g of APP_GATES) out.add(g);
  // `screen === "x"` ternary form (the dominant pattern in AdultApp/LearnerApp)
  for (const m of text.matchAll(/screen\s*===\s*["']([\w-]+)["']/g)) out.add(m[1]);
  // `case "x":` form (a few legacy uses)
  for (const m of text.matchAll(/case\s+["']([\w-]+)["']\s*:/g)) out.add(m[1]);
  // React Navigation `<Stack.Screen name="x"`, `<Tab.Screen name="x"`.
  for (const m of text.matchAll(/\bScreen\b[^>]*\bname\s*=\s*["']([\w-]+)["']/g)) out.add(m[1]);
  // Route-parity targets — every mobileScreen in the parity table is a screen
  // the shell navigates (the deep-link router resolves against this table), so
  // setScreen() to any of them is valid even without a literal App.tsx branch.
  const parityPath = path.join(ROOT, "apps", "mobile", "src", "routeParity.ts");
  if (fs.existsSync(parityPath)) {
    const ptext = readFile(parityPath);
    for (const m of ptext.matchAll(/mobileScreen:\s*["']([\w-]+)["']/g)) out.add(m[1]);
  }
  // nav.ts tab ids are also legitimate destinations — the bottom tabs / nav
  // rail setScreen() to them directly.
  const navPath = path.join(ROOT, "apps", "mobile", "src", "nav.ts");
  if (fs.existsSync(navPath)) {
    const ntext = readFile(navPath);
    for (const m of ntext.matchAll(/\bid:\s*["']([\w-]+)["']/g)) out.add(m[1]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Per-screen detectors.
// ---------------------------------------------------------------------------
const findings = [];
function pushFinding(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: (evidence || "").replace(/\s+/g, " ").trim().slice(0, 220),
  });
}

// Extract the set of named imports for this file. Used to detect cases where
// a screen calls an imported network helper (e.g. listMyInvitations(),
// acceptInvitation()) instead of going through the `api.` global.
function importedNames(text) {
  const names = new Set();
  for (const m of text.matchAll(/import\s+\{([^}]+)\}\s+from\s+["'][^"']+["']/g)) {
    for (const piece of m[1].split(",")) {
      const name = piece.trim().replace(/\s+as\s+[\w$]+$/, "").trim();
      if (/^[a-zA-Z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  return names;
}

// Names that strongly imply "this is a network/persistence call" — used for
// imported-fn detection when the screen doesn't use the api.* global.
const NETWORK_IMPORT_VERBS = [
  "list", "get", "fetch", "load", "search", "query",
  "set", "save", "update", "create", "post", "put", "patch", "delete",
  "remove", "add", "send", "persist", "accept", "decline", "invite",
  "change", "reset", "verify", "sign", "register", "track", "upload",
  "enroll", "cancel", "approve", "reject", "publish", "archive", "mark",
  "request", "submit", "assign", "revoke", "suspend", "restore",
];

function looksLikeNetworkFn(name) {
  if (!name) return false;
  const lower = name.toLowerCase();
  for (const v of NETWORK_IMPORT_VERBS) {
    if (lower.startsWith(v)) return true;
  }
  return false;
}

// A screen "reads from API/context" if it makes any backend-shaped call:
//   api.<method>(...)                   — common pattern (api from @mobile/shared)
//   imported list*/get*/fetch*/save*    — when individual helpers are imported
//   useData / useResult / useQuery /    — data hooks
//     useSWR
//   fetch(...) / axios.<method>(...)    — direct HTTP
//   currentUser?.userId is used         — context-bound identity flowing through
function readsFromData(text, rel) {
  if (/\bapi\.[a-zA-Z_$]\w*\s*\(/.test(text)) return true;
  if (/\buseData\s*\(/.test(text)) return true;
  if (/\buseResult\s*\(/.test(text)) return true;
  if (/\buseQuery\s*\(/.test(text)) return true;
  if (/\buseSWR\s*\(/.test(text)) return true;
  if (/\bfetch\s*\(/.test(text)) return true;
  if (/\baxios\./.test(text)) return true;
  // Imported network helpers (e.g. listMyInvitations()).
  const imports = importedNames(text);
  for (const name of imports) {
    if (!looksLikeNetworkFn(name)) continue;
    const re = new RegExp(`\\b${name}\\s*\\(`);
    if (re.test(text)) return true;
  }
  // Context-fed identity: useApp() + currentUser.userId driving a data hook.
  if (/\buseApp\s*\(\s*\)/.test(text) && /currentUser\??\.userId/.test(text)) return true;
  return false;
}

// Detect mutating call patterns (either via api.<mutator>* OR via an
// imported helper whose name starts with a mutating verb).
const MUTATION_VERBS = [
  "set", "save", "update", "create", "delete", "remove", "add", "post",
  "put", "patch", "send", "persist", "accept", "decline", "invite",
  "change", "reset", "verify", "sign", "register", "log", "track",
  "upload", "enroll", "reorder", "clear", "cancel", "approve", "reject",
  "toggle", "publish", "archive", "mark", "submit", "assign", "revoke",
  "suspend", "restore", "request",
];

function callsMutatingApi(text) {
  // 1. Any api.<verb>* where verb is mutation-shaped.
  const apiMut = new RegExp(
    `\\bapi\\.(?:${MUTATION_VERBS.join("|")})\\w*\\s*\\(`,
    "i",
  );
  if (apiMut.test(text)) return true;
  // 2. `await api.anything(...)` inside the file body — covers verbs we
  //    haven't enumerated (capture, respond, schedule, etc).  Awaiting an
  //    api.* call is a strong signal of write/side-effect (reads usually
  //    flow through useData() without `await`).
  if (/\bawait\s+api\.[a-zA-Z_$]\w*\s*\(/.test(text)) return true;
  // 3. Imported mutator helpers (e.g. acceptInvitation()).
  const imports = importedNames(text);
  for (const name of imports) {
    const lower = name.toLowerCase();
    if (!MUTATION_VERBS.some((v) => lower.startsWith(v))) continue;
    const re = new RegExp(`\\b${name}\\s*\\(`);
    if (re.test(text)) return true;
  }
  return false;
}

// `hardcoded_screen`: screen renders content fully from i18n t.raw() / literal
// arrays / hardcoded fixtures AND does NOT read any live data. Two shapes:
//   A. NO api/useData/fetch call ANYWHERE, plus t.raw()/literal-array render.
//   B. Has SOME api/useData call, but the user-facing CONTENT lists are sourced
//      from t.raw<List[]>(...) or literal array constants while the API call
//      only fetches an unrelated identity (parentId → name lookup). Detected
//      heuristically by: 3+ `.map` renderers, where 2+ are over `t.raw(...)`
//      or literal-named constants.
function detectHardcodedScreen(file, text, rel) {
  if (ALLOW_HARDCODED_SCREENS.has(rel)) return;
  if (!/\bexport\s+function\s+/.test(text)) return;

  const usesTRawData = /\bt\.raw\b/.test(text);
  const literalArrayWithObjects = /\bconst\s+[A-Z][A-Z0-9_]*\s*(?::\s*[^=]+)?=\s*\[\s*\{[\s\S]*?\}/m.test(text);
  if (!usesTRawData && !literalArrayWithObjects) return;
  if (!/\.\bmap\s*\(/.test(text)) return;

  const reads = readsFromData(text, rel);

  // Count list-shaped iterations: `<thing>.map(` where thing is either
  // `t.raw...`, an ALL_CAPS literal const, or `.raw(`-suffixed expression.
  const mapsOverHardcoded = [
    ...text.matchAll(/\bt\.raw\b[^.;]*?\.map\s*\(/g),
    ...text.matchAll(/\b[A-Z][A-Z0-9_]+\s*\.map\s*\(/g),
  ].length;
  // Count maps over names that look API-shaped (response data hooks). We
  // restrict to names that ALSO appear next to a useData/useResult/api.
  // assignment in this file, so we don't double-count names that are also
  // used as t.raw destinations.
  const dataVarRe = /\bconst\s+(\w+)\s*=\s*(?:useData|useResult|useQuery|useSWR|api\.[a-zA-Z_$]\w*\s*\(|fetch\s*\()/g;
  const dataVars = new Set();
  for (const m of text.matchAll(dataVarRe)) dataVars.add(m[1]);
  // Also `const X = (await api.foo(...))` / `const X = await api.foo(...)`
  for (const m of text.matchAll(/\bconst\s+(\w+)\s*=\s*await\s+api\.\w+\s*\(/g)) dataVars.add(m[1]);
  // Hooks like `useData<...>()` are usually returned as `{ data }` — count
  // any `<dataVar>.data` access too.
  let mapsOverData = 0;
  for (const name of dataVars) {
    const reArr = new RegExp(`\\b${name}\\s*\\.map\\s*\\(`);
    const reDataMap = new RegExp(`\\b${name}\\.data\\??\\.?(?:\\.|map\\s*\\()`);
    if (reArr.test(text)) mapsOverData++;
    if (reDataMap.test(text)) mapsOverData++;
  }

  // Variant A: no data path at all.
  if (!reads) {
    let anchorIdx = usesTRawData ? text.search(/\bt\.raw\b/) : text.search(/\bconst\s+[A-Z][A-Z0-9_]*\s*(?::\s*[^=]+)?=\s*\[\s*\{/m);
    if (anchorIdx < 0) anchorIdx = 0;
    pushFinding(
      "P1",
      file,
      lineOf(text, anchorIdx),
      "screen renders list/data content fully from i18n or literal arrays — no api.* / useData / fetch call (hardcoded)",
      text.slice(anchorIdx, anchorIdx + 120),
    );
    return;
  }

  // Variant B: SOME data path, but UI CONTENT lists are sourced from
  // t.raw<List[]>(...) bindings. We detect each variable assigned from a
  // typed list-shaped t.raw call, then check if that variable is `.map`-ed.
  const tRawBindings = [
    ...text.matchAll(/\bconst\s+(\w+)\s*=\s*t\.raw\s*<\s*[A-Z]\w*\s*\[\s*\]\s*>/g),
  ].map((m) => m[1]);
  let tRawListMaps = 0;
  for (const name of tRawBindings) {
    const re = new RegExp(`\\b${name}\\s*\\.map\\s*\\(`);
    if (re.test(text)) tRawListMaps++;
  }
  // Also count any direct chains like `(t.raw<List[]>("x") ?? []).map(`.
  tRawListMaps += [...text.matchAll(/\bt\.raw\s*<\s*[A-Z]\w*\s*\[\s*\]\s*>[\s\S]{0,80}?\.map\s*\(/g)].length;
  // Heuristic threshold: 2+ list bindings is a smell. ParentNotifications
  // legitimately uses ONE t.raw for category labels — that's fine.
  if (tRawListMaps >= 2 && tRawListMaps > mapsOverData) {
    const anchorIdx = text.search(/\bt\.raw\s*</);
    pushFinding(
      "P1",
      file,
      lineOf(text, anchorIdx >= 0 ? anchorIdx : 0),
      `screen renders ${tRawListMaps} list(s) from t.raw<List[]>(...) vs ${mapsOverData} from API data — content is hardcoded in i18n`,
      text.slice(Math.max(0, anchorIdx), anchorIdx + 120),
    );
  }
}

// Dead-arrow `onPress` patterns.
function detectDeadClicks(file, text) {
  const re = /\bonPress\s*=\s*\{\s*((?:async\s+)?(?:\([^)]*\)|[a-zA-Z_$][\w$]*)\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b))\s*\}/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const line = lineOf(text, m.index);
    pushFinding(
      "P1",
      file,
      line,
      "onPress is a no-op arrow (() => {} / () => null / () => undefined) — dead click",
      text.slice(m.index, m.index + 80),
    );
  }
}

// `coming_soon` / "Not implemented" / "Demo" placeholder copy.
function detectComingSoon(file, text) {
  const stripped = stripComments(text);
  const patterns = [
    /Alert\.alert\s*\(\s*["'`][^"'`]*(?:coming\s+soon|not\s+implemented|todo|tbd|placeholder|wip)/i,
    /alert\s*\(\s*["'`][^"'`]*(?:coming\s+soon|not\s+implemented|todo|tbd|placeholder|wip)/i,
    /toast\s*\(\s*["'`][^"'`]*(?:coming\s+soon|not\s+implemented|todo|tbd|placeholder|wip)/i,
    /["'`]\s*coming\s+soon\s*["'`]/i,
    /["'`]\s*not\s+implemented\s*["'`]/i,
  ];
  for (const re of patterns) {
    const m = stripped.match(re);
    if (m) {
      const idx = stripped.indexOf(m[0]);
      pushFinding(
        "P1",
        file,
        lineOf(stripped, idx),
        "screen surfaces 'Coming soon' / 'Not implemented' / placeholder copy to the user",
        m[0],
      );
    }
  }
  // "Demo" copy in a label text (e.g., "Demo mode"); only flag inside a JSX
  // <Text>… text node so we don't catch demo-only code comments.
  const demoCopy = /<Text[^>]*>\s*Demo(?:\s+mode|\s+only)?\s*<\/Text>/i;
  const dm = stripped.match(demoCopy);
  if (dm) {
    const idx = stripped.indexOf(dm[0]);
    pushFinding(
      "P1",
      file,
      lineOf(stripped, idx),
      "screen renders a 'Demo' / 'Demo mode' label to the user",
      dm[0],
    );
  }
}

// `non_persistent`: screen owns local state via useState that drives a
// toggle/picker/form whose VALUE should round-trip to a backend, but the file
// never calls a mutating api.*.  We narrow to two confident shapes:
//   1. A <Switch onValueChange={setXxx}> wired to a useState boolean and
//      no api.* mutation in the file. (Preference toggle.)
//   2. A button labeled Submit/Save/Send/Accept/Continue whose onPress only
//      flips local state (setError / setDone / setSent / setSubmitted /
//      setVisible / setStep …) with no api.* call. (Fake form / fake CTA.)
//   3. A "cycle" / "set<X>" callback wired to multiple Pressables that just
//      flips a local useState index, with no api.* — recognized by the literal
//      handler shape `setXxx((p) => ...)` or `setXxx(prev =>`.
function detectNonPersistent(file, text, rel) {
  if (ALLOW_NON_PERSISTENT.has(rel)) return;
  if (!/\buseState\b/.test(text)) return;
  if (callsMutatingApi(text)) return;
  // If the screen delegates persistence to a parent via onSave/onSubmit/etc
  // props and references that prop (either calls it or passes it as an
  // onPress handler), the caller owns the write — skip.
  const DELEGATION_PROP = /\b(?:onSave|onSubmit|onAccept|onConfirm|onUnlock|onDone|onSend|onNext|onApply|onVerify|onPick|onAdvance|onContinue|onCommit)\b/;
  const delegated =
    DELEGATION_PROP.test(text) &&
    // Either invoked as a function OR forwarded as a JSX prop (onPress={onX}).
    (/\b(?:onSave|onSubmit|onAccept|onConfirm|onUnlock|onDone|onSend|onNext|onApply|onVerify|onPick|onAdvance|onContinue|onCommit)\s*\(/.test(text) ||
      /onPress\s*=\s*\{\s*(?:onSave|onSubmit|onAccept|onConfirm|onUnlock|onDone|onSend|onNext|onApply|onVerify|onPick|onAdvance|onContinue|onCommit)\s*\}/.test(text));
  if (delegated) return;

  // 1. <Switch onValueChange={setXxx}> pattern.
  const switchToggle = /<Switch\b[\s\S]{0,400}?onValueChange\s*=\s*\{\s*set[A-Z]\w*\s*\}/.test(text);
  // 2. Submit/save-shaped Pressable whose onPress only flips local UI state.
  //    Find Pressable openings; check the IMMEDIATE Text child for
  //    save-shaped labels that imply a persisted write (not "Try again",
  //    "Continue", "Save & exit", etc).
  let fakeSaveBtn = false;
  let fakeSaveMatch = null;
  const labelRe = /<Pressable\b[\s\S]{0,260}?<Text[^>]*>\s*(?:Save\s+changes|Submit|Send\s+message|Send\s+invite|Confirm|Subscribe|Reserve\s+spot|Book\s+spot|Sign\s+up|Create\s+account|Register|Pay\b|Checkout|Save\s+amendment|Save\s+settings|Save\s+profile|Save\s+preferences)\b/i;
  fakeSaveMatch = text.match(labelRe);
  if (fakeSaveMatch && !callsMutatingApi(text)) {
    fakeSaveBtn = true;
  }
  // 3. "cycle" / functional setter shape over local state. Matches both
  //    `setX((p) => { ... p ... })` and `setX((p) => ({ ...p, ...}))`.
  const cycleToggle = /\bset[A-Z]\w*\s*\(\s*\(?[\w_,\s]*\)?\s*=>\s*[({][\s\S]{0,200}?\b(?:p|prev|current|state)\b/.test(text);

  if (!switchToggle && !fakeSaveBtn && !cycleToggle) return;

  // Pick the most useful anchor.
  let anchorIdx = -1;
  let why = "non-persistent local toggle/form";
  if (switchToggle) {
    anchorIdx = text.search(/<Switch\b/);
    why = "<Switch onValueChange={setXxx}> wired to local useState with no mutating api.* call — preference is not persisted";
  } else if (fakeSaveBtn && fakeSaveMatch) {
    anchorIdx = text.indexOf(fakeSaveMatch[0]);
    why = "Pressable labeled Save/Submit/Send/Confirm has no mutating api.* call in the file — fake save / non-persistent form";
  } else if (cycleToggle) {
    anchorIdx = text.search(/\bset[A-Z]\w*\s*\(\s*\([\w_,\s]*\)\s*=>\s*\{/);
    why = "setXxx((prev) => ...) cycler updates local state only — no mutating api.* call (non-persistent)";
  }

  pushFinding(
    "P1",
    file,
    lineOf(text, anchorIdx >= 0 ? anchorIdx : 0),
    why,
    text.slice(Math.max(0, anchorIdx), anchorIdx + 120),
  );
}

// `missing_destination`: setScreen("x") / navigation.navigate("X") where
// "x" is not a registered screen in App.tsx (or routeParity or nav.ts).
function detectMissingDestinations(file, text, registered) {
  // setScreen("x")
  for (const m of text.matchAll(/\bsetScreen\s*\(\s*["']([\w-]+)["']/g)) {
    const target = m[1];
    if (registered.has(target)) continue;
    pushFinding(
      "P1",
      file,
      lineOf(text, m.index),
      `setScreen("${target}") routes to a screen that is NOT registered in App.tsx / routeParity / nav.ts — missing destination`,
      m[0],
    );
  }
  // navigation.navigate("X")  /  navigate("X")
  for (const m of text.matchAll(/\bnavigat(?:e|ion)\.navigate\s*\(\s*["']([\w-]+)["']/g)) {
    const target = m[1];
    if (registered.has(target)) continue;
    pushFinding(
      "P1",
      file,
      lineOf(text, m.index),
      `navigation.navigate("${target}") routes to a screen that is NOT registered in App.tsx — missing destination`,
      m[0],
    );
  }
}

// Hardcoded fixture array used as a tab/variant picker — common pattern when
// a screen was prototyped against multiple sample scenarios and the picker
// stayed. We look for:
//   const VARIANTS / SAMPLES / SCENARIOS / FIXTURES / MOCKS / DEMOS = [{...}, {...}, ...]
// with 2+ literal objects, AND a Pressable that uses this constant in a `.map`
// to render tabs OR a setter that flips an index into the constant.
function detectFixturePicker(file, text) {
  const re = /\bconst\s+(VARIANTS|SAMPLES|SCENARIOS|FIXTURES|MOCKS|DEMOS|EXAMPLES|PRESETS|VARIATIONS)\b\s*(?::[^=]+)?=\s*\[\s*\{/;
  const m = text.match(re);
  if (!m) return;
  const name = m[1];
  // Confirm 2+ object literals inside.
  const startIdx = text.indexOf(m[0]);
  // Find the matching `]` and count `{` opens at depth=1.
  let depth = 0;
  let i = startIdx + m[0].length - 1; // points at `{` of first object
  let objCount = 0;
  // Walk the array body.
  let inStr = null;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; continue; }
    if (ch === "[") depth++;
    else if (ch === "]") { depth--; if (depth < 0) break; }
    else if (ch === "{" && depth === 0) objCount++;
  }
  if (objCount < 2) return;
  // Check that the const is mapped to render tabs/cards, or indexed by a
  // setter (setVi / setIndex / setActive).
  const mapped = new RegExp(`\\b${name}\\.map\\s*\\(`).test(text);
  const indexed = new RegExp(`\\b${name}\\s*\\[`).test(text);
  if (!mapped && !indexed) return;
  pushFinding(
    "P1",
    file,
    lineOf(text, startIdx),
    `screen uses a hardcoded ${name} fixture array (${objCount} entries) to drive a picker — should be sourced from API (hardcoded fixture)`,
    text.slice(startIdx, startIdx + 100),
  );
}

// Inert View that looks like a button (P2).
//   <View ... style={s.circleBtn}><Icon name="mic" .../></View>
//   No onPress prop. (Pressable / Touchable wrappers are obviously fine.)
function detectInertViewButton(file, text) {
  // Find <View ... > openings with style names that look button-y.
  const re = /<View\b([^>]*?)>/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const attrs = m[1];
    if (/onPress\s*=/.test(attrs)) continue;
    const looksButton = /\b(?:circleBtn|iconBtn|btnIcon|primaryBtn|ctaBtn|round\w*Btn)\b/.test(attrs)
      || /style\s*=\s*\{[^}]*\b(?:circleBtn|iconBtn|btnIcon|primaryBtn|ctaBtn)\b/.test(attrs);
    if (!looksButton) continue;
    // Must wrap an <Icon ...> or text immediately after.
    const slice = text.slice(m.index, m.index + 200);
    if (!/<Icon\b/.test(slice)) continue;
    pushFinding(
      "P2",
      file,
      lineOf(text, m.index),
      "<View> with btn-shaped style wraps an Icon but has no onPress — inert affordance (should be Pressable)",
      m[0],
    );
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  const screens = listScreens();
  const registered = gatherRegisteredScreens();
  let scanned = 0;
  for (const file of screens) {
    const text = readFile(file);
    if (!text) continue;
    scanned++;
    const rel = relativize(file);
    detectHardcodedScreen(file, text, rel);
    detectDeadClicks(file, text);
    detectComingSoon(file, text);
    detectNonPersistent(file, text, rel);
    detectMissingDestinations(file, text, registered);
    detectFixturePicker(file, text);
    detectInertViewButton(file, text);
  }

  // Dedupe within file/line/severity/message.
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`check-mobile-audit — scanned ${scanned} screens`);
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(`${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
