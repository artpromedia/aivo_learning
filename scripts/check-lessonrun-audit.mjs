#!/usr/bin/env node
/**
 * check-lessonrun-audit.mjs
 *
 * Audits the lesson-run lifecycle end-to-end:
 *
 *     assign  →  start  →  progress  →  complete  →  persist  →  read
 *
 * across the learner lesson player (web + mobile), the AI tutor surface, the
 * homework helper, and the mastery/baseline write paths.
 *
 * This is the "did a real session actually happen?" audit. It detects
 * common defects where the UI looks like a lesson ran (progress bar fills,
 * a "complete" screen appears, stars/scores show up) but no real session id
 * was issued, no telemetry was POSTed, and no row was written.
 *
 * Detection rules
 * ---------------
 *  R1  P0  Math.random / Random / random.random / Math.floor(Math.random())
 *          used in a SCORING / RECOMMENDATION / MASTERY / PROGRESS context
 *          in a production code path (not an opaque id-generator).
 *          Recognized by file/symbol context: when the same file/function
 *          name says `score`, `mastery`, `evaluate`, `recommend`, `progress`,
 *          `fluency`, `accuracy`, `confidence`, `xp`, `grade`. ID-style
 *          shapes (`Math.random().toString(36)…`) are NOT flagged.
 *
 *  R2  P1  "Fake progress" — a lesson-player file calls setInterval /
 *          setTimeout to advance a state value that drives a progress bar
 *          or step counter, with NO outbound POST/PATCH inside the same
 *          handler. Recognized by file path (learner / lesson / homework /
 *          tutor / stage) AND a state setter named like setProgress,
 *          setStep, setQi, setBeat*, setLessonStep, setRail, setPercent,
 *          setComplete, setDone.
 *
 *  R3  P1  Lesson player file declares no call to startLessonSession /
 *          /api/learning/sessions / /api/learning-svc/sessions / startSession
 *          AND no call to a useBeatRunner-style hook that wraps it. (A
 *          player surface that never opens a session is "fake start".)
 *          Intake surfaces (HANDOFF_LEAF_FILES) legitimately open nothing —
 *          the player they navigate to owns the session — so they pass only
 *          by proving the typed handoff instead; losing it fails the gate.
 *
 *  R4  P1  Lesson player file declares no call to a telemetry / progress
 *          POST endpoint:
 *              /api/learning/surface-telemetry
 *              /api/learning/sessions/.../events
 *              /api/learning-svc/.../events
 *              advanceBeat / progressBeat / recordEvent
 *          AND the player keeps a beat/step state. (A player surface that
 *          mutates progress only in memory is "fake progress".)
 *
 *  R5  P1  Lesson player file's "complete / done / finished" screen path
 *          has NO call to completeLessonStageSession /
 *          /api/learning/sessions/.../complete /
 *          /api/learning-svc/sessions/.../complete AND no completeBeat /
 *          finishLesson / closeSession call. (No write means the
 *          completion is screen-only.)
 *
 *  R6  P1  Homework helper (apps/web/src/app/learner/homework or
 *          apps/mobile/src/screens/Homework) advances quiz state with
 *          NO POST to a homework-svc / tutor-svc /homework endpoint.
 *          Recognized when the file mutates `qi` / `step` / `picked`
 *          state but the file has no fetch(... "/api/homework"…) or
 *          api.* call into homework / submitHomework / startHomework /
 *          listHomework / saveHomework.
 *
 *  R7  P1  AI tutor / chat / agent surface in apps/web/src or
 *          apps/mobile/src/screens calls a "reply" / "utterance" /
 *          "respond" function whose body is a string literal / pick-from-
 *          array stub (no POST to /api/brain/.../turn, /api/tutor/agent/...,
 *          /api/tutor/chat, /api/ai-svc/..., or tutorTurn / agentTurn /
 *          streamTutor wrapper).
 *
 *  R8  P1  learning-svc / tutor-svc / homework-svc / mastery-svc route file
 *          for a mutating endpoint (POST/PUT/PATCH) returns immediately
 *          with a literal `{ ok: true }` / `{ accepted: true }` /
 *          `{ status: "completed" }` and never invokes a db / drizzle /
 *          repo write in scope.
 *
 *  R9  P2  Lesson / homework / tutor surface includes the words
 *          "Lesson complete" / "All done" / "Great work" / "session
 *          complete" inside a block whose only state change is
 *          `setStep("done")` / `setStatus("complete")` AND the file has
 *          no api.* / fetch / completeLessonStageSession call in the
 *          parent function. (Confirmation copy without a write.)
 *
 *  R10 P2  Hardcoded learner identifier ("liam" / "Liam" / "demo-learner-1"
 *          / "demo-id") referenced directly in a player / dashboard surface
 *          instead of being threaded from useParams / useSession / props.
 *
 * Scope (production code only)
 * ----------------------------
 *   apps/web/src     apps/mobile/src     services/<svc>/src
 *   packages/*&#47;src
 *
 * Exclusions: see EXCLUDE_SUBPATHS / EXCLUDE_FILE_SUFFIXES.
 *
 * Output
 * ------
 *   - Human:  "[Pn] path:line  message" + optional "    > evidence" line.
 *   - JSON:   .sweep/findings-check-lessonrun-audit.json (ran_at always
 *             null so diffs stay deterministic).
 *
 * Flags
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the human PASS/FAIL banner
 *
 * Exit: 1 if any P0 or P1 finding; 0 otherwise.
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

const SCRIPT_NAME = "check-lessonrun-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Files whose Math.random use is verified to be opaque-id generation only
// (NOT scoring / recommendation / mastery / progress). Each is a non-lesson
// id factory whose downstream consumer is a UUID-shaped string, not a score.
const ALLOW_RANDOM_FILES = new Set([
  // BFF observability — correlation-id minting only.
  "apps/web/src/server/core/observability.ts",
  // Mock device-mgmt sandbox command id.
  "apps/web/src/server/services/devices/mdm.ts",
  // Billing sandbox id minting (test gateway).
  "apps/web/src/server/services/billing/gateways.ts",
  // Mobile a11y scan id (component-local label, never sent to server).
  "apps/mobile/src/components/SwitchScan.tsx",
  // Classroom id minting in admin-svc CREATE route.
  "services/admin-svc/src/routes/classrooms.ts",
  // Import-job id minting in admin-svc CREATE route.
  "services/admin-svc/src/routes/learner-import.ts",
  // Alerts proxy id passthrough.
  "services/alerts-proxy-svc/src/index.ts",
  // Email-outbox retry jitter (deliberate decorrelated-jitter strategy).
  "services/comms-svc/src/lib/email-outbox.ts",
  // Challenge invite-code minting (random char from CHARS pool).
  "services/engagement-svc/src/routes/challenges.ts",
  // Integration-svc retry jitter (decorrelated-jitter param).
  "services/integration-svc/src/queue/retry.ts",
  // Recommendation-svc proposal id minting (the SCORING uses body.confidence,
  // not random; only the row id is random).
  "services/recommendation-svc/src/routes/propose.ts",
]);

// Files whose setInterval/setTimeout drives time/animation, not progress.
// Each is verified non-lesson, no server roundtrip required.
const ALLOW_TIMER_FILES = new Set([
  // Calm-space breathing animation timer (no progress / score state).
  "apps/web/src/app/learner/calm/page.tsx",
]);

// Player surfaces we EXPECT to drive lifecycle via hooks rather than direct
// fetches; the hook itself is audited. (Adding a player here means we trust
// its hook delegation.)
const PLAYER_HOOK_DELEGATES = new Set([
  // LessonShellClient delegates the session lifecycle to useLessonSession
  // (prepare/answer/event/complete through the lesson-shell runtime).
  "apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx",
  // TutorStageClient delegates the session lifecycle to useBeatRunner.
  "apps/web/src/components/learner/TutorStageClient.tsx",
  // Mobile TutorStage delegates to useBeatRunner.
  "apps/mobile/src/screens/TutorStage.tsx",
  // Web tutor stage page wrapper — server component, hands off to client.
  "apps/web/src/app/learner/stage/[tutorId]/page.tsx",
]);

// ---------------------------------------------------------------------------
// Scope: production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_EXTS = new Set([".ts", ".tsx", ".jsx", ".js", ".mjs", ".py"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  // Python virtualenvs (gitignored; vendored site-packages are not project code).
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
  "/scripts/check-",
  "/scripts/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".test.js",
  ".test.jsx",
  ".test.py",
  ".spec.ts",
  ".spec.tsx",
  ".spec.js",
  ".spec.jsx",
  ".spec.py",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Within services/<svc>/src and packages/*/src, also exclude any path that
// contains /tests/ or /scripts/.
function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) {
    if (slashed.includes(sub)) return true;
  }
  for (const suffix of EXCLUDE_FILE_SUFFIXES) {
    if (slashed.endsWith(suffix)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// File walker — single shared, memoized.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      let skipDir = false;
      for (const sub of EXCLUDE_SUBPATHS) {
        if (slashed.includes(sub)) {
          skipDir = true;
          break;
        }
      }
      if (skipDir) continue;
      walk(full, out);
    } else if (entry.isFile()) {
      if (!SCAN_EXTS.has(path.extname(entry.name))) continue;
      if (isExcluded(full)) continue;
      out.push(full);
    }
  }
}

function gatherSourceFiles() {
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    walk(full, out);
  }
  return out;
}

function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  fileCache.set(file, text);
  return text;
}

// ---------------------------------------------------------------------------
// Findings collector.
// ---------------------------------------------------------------------------
const findings = [];
function pushFinding(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: (evidence ?? "").toString().slice(0, 240),
  });
}

function lineOfIndex(text, idx) {
  // Count newlines up to idx (inclusive) — 1-based line numbers.
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function snippetAt(text, idx, span = 160) {
  const start = Math.max(0, idx - 20);
  const end = Math.min(text.length, idx + span);
  return text
    .slice(start, end)
    .replace(/\s+/g, " ")
    .trim();
}

// Strip block + line comments and string literals (keeps newlines so line
// numbers don't shift). Used for context-aware predicates.
function stripCommentsAndStrings(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const nxt = text[i + 1];
    // // line comment
    if (ch === "/" && nxt === "/") {
      while (i < text.length && text[i] !== "\n") {
        out += text[i] === "\n" ? "\n" : " ";
        i++;
      }
      continue;
    }
    // /* block comment */
    if (ch === "/" && nxt === "*") {
      out += "  ";
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        out += text[i] === "\n" ? "\n" : " ";
        i++;
      }
      i += 2;
      continue;
    }
    // # line comment (python)
    if (ch === "#") {
      while (i < text.length && text[i] !== "\n") {
        out += text[i] === "\n" ? "\n" : " ";
        i++;
      }
      continue;
    }
    // string literals — keep length so offsets remain stable enough.
    if (ch === '"' || ch === "'" || ch === "`") {
      const q = ch;
      out += " ";
      i++;
      while (i < text.length && text[i] !== q) {
        if (text[i] === "\\" && i + 1 < text.length) {
          out += "  ";
          i += 2;
          continue;
        }
        out += text[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < text.length) {
        out += " ";
        i++;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Surface classifiers
// ---------------------------------------------------------------------------

function isLessonPlayerSurface(rel) {
  // Web player routes + their client components.
  if (/^apps\/web\/src\/app\/learner\/(stage|stages|tutor|tutors|lesson|lessons|homework)\b/.test(rel)) return true;
  if (/^apps\/web\/src\/components\/learner\//.test(rel)) return true;
  // Mobile player screens.
  if (/^apps\/mobile\/src\/screens\/(Lesson|Tutor|TutorStage|Homework|Stages|Tutors)/.test(rel)) return true;
  // Surface renderer shared.
  if (/^apps\/web\/src\/components\/learner\/.*(Stage|Beat|Surface|Lesson).*\.tsx?$/i.test(rel)) return true;
  // Beat runner adapter & hook.
  if (/^apps\/web\/src\/lib\/tutor-stage\//.test(rel)) return true;
  return false;
}

function isAiTutorSurface(rel) {
  if (/^apps\/web\/src\/app\/learner\/(tutor|tutors|stage|chat)\b/.test(rel)) return true;
  if (/^apps\/mobile\/src\/screens\/(Tutor|Chat)/.test(rel)) return true;
  if (/^apps\/web\/src\/components\/learner\/.*(Tutor|Chat|Stage).*\.tsx?$/i.test(rel)) return true;
  return false;
}

function isHomeworkSurface(rel) {
  return /\/(homework|Homework)/.test(rel)
    && (rel.startsWith("apps/web/src/app/learner/")
      || rel.startsWith("apps/mobile/src/screens/")
      || rel.startsWith("apps/web/src/components/learner/"));
}

function isLearningServiceRoute(rel) {
  return /^services\/(learning-svc|tutor-svc|homework-svc|mastery-svc|adaptive-baseline|brain-svc|engagement-svc|ai-svc|recommendation-svc|speech-eval-svc)\/src\/routes\//.test(rel);
}

// A lesson lifecycle hook delegate file — we trust delegation rather than
// direct fetch calls.
function isLessonHookDelegate(rel) {
  return PLAYER_HOOK_DELEGATES.has(rel);
}

// ---------------------------------------------------------------------------
// R1 — Random scoring / recommendation / mastery
// ---------------------------------------------------------------------------
const RANDOM_PATTERNS = [
  // JS / TS Math.random in any form.
  /Math\.random\s*\(/g,
  // Python random.random / random.choice / random.randint
  /\brandom\.(?:random|choice|randint|uniform|sample|shuffle)\s*\(/g,
  // Generic Random( shape (avoid common 'Random' identifier as it'd false-positive
  // on shadcn radio etc. — require lowercase r.)
  /\b(?:secureRandom|randomFloat|randomInt|randomScore)\s*\(/g,
];

// Context keywords that put a random call into "scoring / mastery / recommend"
// territory. We allow camelCase sub-token matches (no \b) because the smell
// often lives inside identifiers (`mockWordScore`, `suggestRegulationBreak`,
// `proposeRecommendation`, `candidates[Math.floor(Math.random() ...)]`).
const SCORING_CONTEXT_RE =
  /(?:[Ss]core|[Ss]coring|[Ff]luency|[Aa]ccuracy|[Cc]onfidence|[Pp]ronunciation|[Mm]astery|[Gg]rade|[Gg]rading|\bxp\b|[Rr]eward|[Rr]ecommend(?:ation)?|[Pp]ropose|[Aa]daptive|[Ee]valuate|[Ee]valuation|[Pp]rogress|[Cc]omplete|[Rr]ating|[Rr]anking|[Cc]hance|[Pp]robability|[Cc]ertainty|[Ss]uggest|candidates\s*\[|pool\s*\[)/;

// Shapes that look like ID-generators (toString(36).slice(...) / hex char map).
const ID_SHAPE_RE = /Math\.random\s*\(\s*\)\s*\.\s*toString\s*\(\s*(?:16|36)\b/;

function auditR1Random(file, rel, text) {
  if (ALLOW_RANDOM_FILES.has(rel)) return;
  const stripped = stripCommentsAndStrings(text);
  for (const re of RANDOM_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      const idx = m.index;
      // ID-shape gate: when the raw text near the match is a toString(36/16)
      // chain, treat as ID minting and skip.
      const rawSlice = text.slice(Math.max(0, idx - 4), idx + 80);
      if (ID_SHAPE_RE.test(rawSlice)) continue;
      // Context window: look at +/- 240 chars around the call in the stripped
      // text. If any scoring keyword appears, this is a scoring use.
      const ctxStart = Math.max(0, idx - 240);
      const ctxEnd = Math.min(stripped.length, idx + 240);
      const ctx = stripped.slice(ctxStart, ctxEnd);
      // Also pull the enclosing function declaration name when possible.
      const enclosing = findEnclosingFunctionName(stripped, idx);
      const enclosingHit = enclosing && SCORING_CONTEXT_RE.test(enclosing);
      const contextHit = SCORING_CONTEXT_RE.test(ctx);
      if (!contextHit && !enclosingHit) continue;
      // Also require this be in a learning-domain file (any service that
      // touches lessons / mastery / homework / scoring; or any learner UI).
      const looksLearningDomain =
        isLearningServiceRoute(rel)
        || isLessonPlayerSurface(rel)
        || /services\/(learning-svc|tutor-svc|homework-svc|mastery-svc|ai-svc|recommendation-svc|speech-eval-svc|brain-svc|adaptive-baseline|family-svc|engagement-svc)\//.test(rel)
        || /apps\/web\/src\/(components|app)\/(learner|teacher|therapist|parent)\//.test(rel);
      if (!looksLearningDomain) continue;
      const line = lineOfIndex(text, idx);
      const ev = snippetAt(text, idx, 160);
      const where = enclosingHit ? `inside ${enclosing}()` : "in a scoring/mastery context";
      pushFinding(
        "P0",
        file,
        line,
        `Math.random / random.* used ${where} in production lesson-domain code — scores must come from real signals, not RNG`,
        ev,
      );
    }
  }
}

function findEnclosingFunctionName(stripped, idx) {
  // Walk backwards looking for the nearest function-like declaration.
  const head = stripped.slice(0, idx);
  // Match function (name)( …, async function name(, const name = (, def name(
  const patterns = [
    /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:function|\()/g,
    /\bdef\s+([A-Za-z_][\w]*)\s*\(/g,
    /\b([A-Za-z_$][\w$]*)\s*:\s*(?:async\s+)?\([^)]*\)\s*=>/g, // object method
  ];
  let best = null;
  let bestIdx = -1;
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(head)) !== null) {
      if (m.index > bestIdx) {
        bestIdx = m.index;
        best = m[1];
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// R2 — Fake progress (setInterval / setTimeout that advances state)
// ---------------------------------------------------------------------------
const PROGRESS_SETTERS = [
  /\bset(?:Progress|Step|Qi|Beat|BeatIndex|LessonStep|Rail|Percent|Complete|Done|Status)\b/,
  /\bsetXp\b/,
  /\bsetScore\b/,
];

function auditR2FakeProgress(file, rel, text) {
  if (ALLOW_TIMER_FILES.has(rel)) return;
  if (!isLessonPlayerSurface(rel) && !isHomeworkSurface(rel) && !isAiTutorSurface(rel)) return;
  if (isLessonHookDelegate(rel)) return;
  const stripped = stripCommentsAndStrings(text);
  // Find setTimeout / setInterval / window.setTimeout / window.setInterval calls.
  const timerRe = /\b(?:window\.)?(setTimeout|setInterval)\s*\(/g;
  let m;
  while ((m = timerRe.exec(stripped)) !== null) {
    const idx = m.index;
    // Pull the body of this call — find matching paren.
    const body = extractParenBody(stripped, idx + m[0].length - 1);
    if (!body) continue;
    // Is any progress setter referenced in the body?
    const hasSetter = PROGRESS_SETTERS.some((re) => re.test(body));
    if (!hasSetter) continue;
    // Is there ANY outbound POST/PATCH call in the SAME file?
    if (fileHasOutboundWrite(stripped)) continue;
    const line = lineOfIndex(text, idx);
    pushFinding(
      "P1",
      file,
      line,
      `${m[1]} advances lesson/progress state with no outbound POST/PATCH in the file — fake progress (UI ticks without a server roundtrip)`,
      snippetAt(text, idx, 160),
    );
  }
}

function extractParenBody(text, openParenIdx) {
  // text[openParenIdx] should be '('
  if (text[openParenIdx] !== "(") return null;
  let depth = 0;
  let i = openParenIdx;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return text.slice(openParenIdx + 1, i);
    }
    i++;
  }
  return null;
}

// True if the file calls any outbound HTTP write at all (proxy for "has a
// server roundtrip path"). We don't try to localize it to the matching
// handler; the heuristic is "if you can find ANY POST, you're in a real path".
const OUTBOUND_WRITE_RES = [
  /\bfetch\s*\([^)]*method\s*:\s*["'](POST|PUT|PATCH)["']/i,
  /\bapi\.[A-Za-z_$][\w$]*\s*\(/, // any api.* call
  /\bviaServiceWrite\s*\(/,
  /\bstartLessonSession\s*\(/,
  /\bcompleteLessonStageSession\s*\(/,
  /\badvanceBeat\s*\(/,
  /\btutorTurn\s*\(/,
  /\bagentTurn\s*\(/,
  /\bstreamTutor\s*\(/,
  /\buseBeatRunner\s*\(/,
  /\buseLessonSession\s*\(/,
  /\bprepareLessonShell\s*\(/,
  /\banswerLessonShellStep\s*\(/,
  /\bcompleteLessonShellSession\s*\(/,
  /\buseMutation\s*\(/,
  /\bcall\s*<[^>]+>\s*\([^)]*method\s*:\s*["'](POST|PUT|PATCH)["']/i,
];

function fileHasOutboundWrite(text) {
  for (const re of OUTBOUND_WRITE_RES) {
    if (re.test(text)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// R3 — Lesson player has no start path
// ---------------------------------------------------------------------------

// Patterns that PROVE a player issues a real session-start.
const START_PATTERNS = [
  /\bstartLessonSession\s*\(/,
  /\bprepareLessonShell\s*\(/,
  /\buseLessonSession\s*\(/,
  /\/api\/(?:learning\/)?lesson-shell\/prepare\b/,
  /\bstartSession\s*\(/,
  /\buseBeatRunner\s*\(/,
  /\/api\/learning(?:-svc)?\/sessions\b/,
  /\/api\/tutor\/agent\/session\b/,
  /\/api\/homework-sessions\b/,
  /\/api\/learning\/path-init\b/,
];

// Intake/handoff surfaces: they legitimately open NOTHING themselves — they
// hand the learner to a player screen that owns the session (ADR 0004: the
// canonical shell prepares its own durable session from the route intent).
// These are still audited: the handoff itself must be provable, so deleting it
// fails the gate exactly as a missing session-start would.
const HANDOFF_LEAF_FILES = new Set([
  "apps/mobile/src/screens/Homework.tsx",
  "apps/mobile/src/screens/HomeworkSession.tsx",
]);

// Patterns that PROVE a surface hands off to a real player screen.
const HANDOFF_PATTERNS = [
  /\bnavIntent\s*\(/,
  /\bnavigate\(\s*["']stage["']/,
];

function isPlayerLeafFile(rel) {
  // Player surfaces we actually want to require a start path on.
  // Limit to non-delegate web/mobile player components and player pages.
  if (isLessonHookDelegate(rel)) return false;
  if (rel.startsWith("apps/web/src/app/learner/stage/")) return true;
  if (rel.startsWith("apps/web/src/app/learner/lesson")) return true;
  if (rel.startsWith("apps/web/src/app/learner/tutor")) return true;
  if (rel === "apps/web/src/app/learner/homework/page.tsx") return true;
  if (rel === "apps/mobile/src/screens/Homework.tsx") return true;
  if (rel === "apps/mobile/src/screens/TutorStage.tsx") return true;
  return false;
}

function auditR3NoStart(file, rel, text) {
  if (!isPlayerLeafFile(rel)) return;
  // Pure redirect route handlers (W6 §9 target-route aliases, e.g.
  // /learner/tutors → /learner/stages) cannot open a session by definition:
  // their only behavior is an HTTP redirect to the canonical surface, which
  // is itself audited. Scoped tightly: a route.ts that redirects and renders
  // nothing. Deleting the redirect still fails the alias e2e suite.
  if (rel.endsWith("/route.ts") && /NextResponse\.redirect|\bredirect\s*\(/.test(text)) return;
  for (const re of START_PATTERNS) {
    if (re.test(text)) return;
  }
  // An intake surface passes only by PROVING the handoff to the player that
  // owns the session — every handoff pattern must be present.
  if (HANDOFF_LEAF_FILES.has(rel) && HANDOFF_PATTERNS.every((re) => re.test(text))) return;
  // Also let server-component wrappers off the hook — they don't issue calls,
  // they just gate and render a client component.
  if (/\bgetCurrentUser\s*\(/.test(text) && /<[A-Z][A-Za-z0-9]+Client\b/.test(text)) return;
  pushFinding(
    "P1",
    file,
    1,
    "lesson-player surface declares NO startLessonSession / useBeatRunner / POST /api/learning(-svc)/sessions — and no proven handoff to a player that opens one — never opens a real session",
    "(file has no session-start call site)",
  );
}

// ---------------------------------------------------------------------------
// R4 — No progress telemetry (player keeps step state)
// ---------------------------------------------------------------------------
const TELEMETRY_PATTERNS = [
  /\/api\/learning\/surface-telemetry\b/,
  /\/api\/(?:learning\/)?lesson-shell\/[^"'`]+\/(?:answer|event)\b/,
  /\banswerLessonShellStep\s*\(/,
  /\bsendLessonShellEvent\s*\(/,
  /\buseLessonSession\s*\(/,
  /\/api\/learning(?:-svc)?\/sessions\/[^"'`]+\/events\b/,
  /\/api\/learning(?:-svc)?\/events\b/,
  /\badvanceBeat\s*\(/,
  /\bprogressBeat\s*\(/,
  /\brecordEvent\s*\(/,
  /\brecordTelemetry\s*\(/,
  /\btrackBeat\s*\(/,
  /\buseBeatRunner\s*\(/,
];

function auditR4NoTelemetry(file, rel, text) {
  if (!isPlayerLeafFile(rel)) return;
  // Skip if the file delegates to a hook we trust.
  if (isLessonHookDelegate(rel)) return;
  // Player must keep some "step / beat / progress" state to qualify.
  const hasStepState = /\b(useState|useReducer)\s*<?[^>]*>?\s*\([^)]*(step|beat|qi|progress|status|stage)/i.test(text)
    || /\bsetStep\b/.test(text)
    || /\bsetQi\b/.test(text)
    || /\bsetBeatIndex\b/.test(text)
    || /\bsetProgress\b/.test(text)
    || /\bsetRail\b/.test(text);
  if (!hasStepState) return;
  for (const re of TELEMETRY_PATTERNS) {
    if (re.test(text)) return;
  }
  pushFinding(
    "P1",
    file,
    1,
    "lesson-player surface keeps step/beat/progress state but declares NO POST to /api/learning/surface-telemetry, advanceBeat, or useBeatRunner — progress is screen-only",
    "(file has no progress-telemetry call site)",
  );
}

// ---------------------------------------------------------------------------
// R5 — No complete path
// ---------------------------------------------------------------------------
const COMPLETE_PATTERNS = [
  /\bcompleteLessonStageSession\s*\(/,
  /\bcompleteLessonShellSession\s*\(/,
  /\/api\/(?:learning\/)?lesson-shell\/[^"'`]+\/complete\b/,
  /\buseLessonSession\s*\(/,
  /\bcompleteSession\s*\(/,
  /\bfinishLesson\s*\(/,
  /\bcloseSession\s*\(/,
  /\/api\/learning(?:-svc)?\/sessions\/[^"'`]+\/complete\b/,
  /\/api\/homework-sessions\/[^"'`]+\/complete\b/,
  /\/api\/tutor\/agent\/session\/[^"'`]+\/close\b/,
  /\buseBeatRunner\s*\(/,
];

const COMPLETION_COPY_RE =
  /\b(?:lesson\s+complete|all\s+done|great\s+work|session\s+complete|nice\s+job|woohoo|you\s+did\s+it|setStep\(\s*["']done["']\s*\)|setStatus\(\s*["']complete["']\s*\))\b/i;

function auditR5NoComplete(file, rel, text) {
  if (!isPlayerLeafFile(rel)) return;
  if (isLessonHookDelegate(rel)) return;
  // Only relevant if the file CLAIMS completion (a "done" screen or setter).
  if (!COMPLETION_COPY_RE.test(text)) return;
  for (const re of COMPLETE_PATTERNS) {
    if (re.test(text)) return;
  }
  pushFinding(
    "P1",
    file,
    1,
    'lesson-player shows a "complete/done" state but declares NO completeLessonStageSession / POST /api/learning(-svc)/sessions/.../complete — completion is screen-only',
    "(file has completion copy but no completion write)",
  );
}

// ---------------------------------------------------------------------------
// R6 — Homework helper advances quiz state with no homework API call
// ---------------------------------------------------------------------------
const HOMEWORK_API_PATTERNS = [
  /\/api\/homework\b/,
  /\/api\/homework-sessions\b/,
  /\/api\/tutors\/homework\b/,
  /\blistHomework\s*\(/,
  /\bstartHomework\s*\(/,
  /\bsubmitHomework\s*\(/,
  /\buploadHomework\s*\(/,
  /\bcompleteHomework\s*\(/,
  /\bsaveHomework\s*\(/,
];

function auditR6FakeHomework(file, rel, text) {
  if (!isHomeworkSurface(rel)) return;
  // Need at least one quiz-state setter to qualify (this distinguishes the
  // homework PLAYER from a homework LIST).
  const isInteractive = /\bset(Qi|Step|Picked|Hint|Answer|Q\d+)\b/.test(text)
    || /\bsetStep\s*\(\s*["'](work|done|confirm|capture|scanning)/.test(text);
  if (!isInteractive) return;
  for (const re of HOMEWORK_API_PATTERNS) {
    if (re.test(text)) return;
  }
  // setTimeout-based quiz state without any homework-api call is the canonical
  // fake-progress shape for homework.
  pushFinding(
    "P1",
    file,
    1,
    "homework helper advances quiz state (setQi/setStep/setPicked) but declares NO POST to /api/homework, listHomework / submitHomework / startHomework — answers are discarded",
    "(file has no homework-svc / tutor-svc /homework call)",
  );
}

// ---------------------------------------------------------------------------
// R7 — AI tutor "reply" without a turn API call
// ---------------------------------------------------------------------------
const TUTOR_TURN_PATTERNS = [
  /\/api\/brain\/[^"'`]+\/turn\b/,
  /\/api\/tutor\/agent\/session\/[^"'`]+\/turn\b/,
  /\/api\/tutor\/chat\b/,
  /\/api\/ai-svc\b/,
  /\btutorTurn\s*\(/,
  /\bagentTurn\s*\(/,
  /\bstreamTutor\s*\(/,
  /\buseBeatRunner\s*\(/,
  /\brequestHelp\s*\(/, // delegated to runner.requestHelp
];

const TUTOR_REPLY_STATE_RE = /\bset(?:TutorReply|AiReply|Reply|Utterance|Message|Response|Assistant(?:Reply)?)\s*\(/;
const PICK_FROM_LITERAL_ARR_RE =
  /set(?:Reply|Utterance|Message|Response|TutorReply|AiReply)\s*\(\s*(?:\[[^\]]+\]\s*\[\s*Math\.floor|\[[^\]]+\]\s*\.\s*at)/;

function auditR7FakeTutor(file, rel, text) {
  if (!isAiTutorSurface(rel)) return;
  if (isLessonHookDelegate(rel)) return;
  // Only relevant if the file ASSIGNS a tutor reply somewhere.
  if (!TUTOR_REPLY_STATE_RE.test(text)) return;
  for (const re of TUTOR_TURN_PATTERNS) {
    if (re.test(text)) return;
  }
  // Look for a stubbed pick-from-array reply.
  const stubMatch = text.match(PICK_FROM_LITERAL_ARR_RE);
  if (stubMatch) {
    const idx = text.indexOf(stubMatch[0]);
    pushFinding(
      "P1",
      file,
      lineOfIndex(text, idx),
      "AI tutor reply is selected from an in-component literal array (pick-from-list stub) with no POST to /api/brain/.../turn or /api/tutor/agent/session/.../turn",
      snippetAt(text, idx, 200),
    );
    return;
  }
  pushFinding(
    "P1",
    file,
    1,
    "AI tutor surface sets a tutor reply but declares NO POST to /api/brain/.../turn, /api/tutor/agent/.../turn, tutorTurn, agentTurn, or useBeatRunner — replies are not from ai-svc",
    "(file has no tutor-turn call site)",
  );
}

// ---------------------------------------------------------------------------
// R8 — Lifecycle service route returns literal success without db write
// ---------------------------------------------------------------------------

const ROUTE_OK_LITERAL_RES = [
  /return\s+(?:reply\s*\.\s*send\s*\(\s*)?\{\s*ok\s*:\s*true\s*\}/,
  /return\s+(?:reply\s*\.\s*send\s*\(\s*)?\{\s*success\s*:\s*true\s*\}/,
  /return\s+(?:reply\s*\.\s*send\s*\(\s*)?\{\s*accepted\s*:\s*true\s*\}/,
  /return\s+(?:reply\s*\.\s*send\s*\(\s*)?\{\s*status\s*:\s*["'](?:ok|success|completed|complete|done|saved)["']\s*\}/,
];

const ROUTE_MUTATION_VERB_RE =
  /\bapp\s*\.\s*(post|put|patch|delete)\s*<?[^>]*>?\s*\(\s*['"]([^'"]+)['"]/g;

// Lifecycle endpoints we care about — must be a real write target.
const LIFECYCLE_PATH_RE =
  /\/(sessions|session|lesson|lessons|homework|homework-sessions|mastery|baseline|complete|events|turn|telemetry|progress|advance|finish)\b/;

const ROUTE_DB_WRITE_RES = [
  /\b(?:await\s+)?db\s*\./,
  /\bdrizzle\s*\(/,
  /\.insert\s*\(/,
  /\.update\s*\(/,
  /\.delete\s*\(/,
  /\bpersist[A-Z][A-Za-z0-9]*\s*\(/,
  /\b(?:repo|store|writer|svc)\.[A-Za-z_$][\w$]*\s*\(/,
  /\bsave[A-Z][A-Za-z0-9]*\s*\(/,
  /\bupsert[A-Z][A-Za-z0-9]*\s*\(/,
  /\binsert[A-Z][A-Za-z0-9]*\s*\(/,
  /\bemit[A-Z][A-Za-z0-9]*\s*\(/, // outbox / audit-emit
  /\bcreate[A-Z][A-Za-z0-9]*\s*\(/,
];

function auditR8RouteFakeSuccess(file, rel, text) {
  if (!isLearningServiceRoute(rel)) return;
  // For each mutation registration, scan its handler body for fake-success.
  const stripped = stripCommentsAndStrings(text);
  ROUTE_MUTATION_VERB_RE.lastIndex = 0;
  let m;
  while ((m = ROUTE_MUTATION_VERB_RE.exec(stripped)) !== null) {
    const route = m[2];
    if (!LIFECYCLE_PATH_RE.test(route)) continue;
    // Find the handler body — look for the next `async (request,` arrow + brace.
    const handlerStart = findHandlerBodyStart(stripped, m.index);
    if (handlerStart < 0) continue;
    const handlerEnd = findMatchingBrace(stripped, handlerStart);
    if (handlerEnd < 0) continue;
    const body = stripped.slice(handlerStart + 1, handlerEnd);
    // Does the handler return a literal-success object?
    const hitLiteral = ROUTE_OK_LITERAL_RES.find((re) => re.test(body));
    if (!hitLiteral) continue;
    // And no db write in scope?
    const hasWrite = ROUTE_DB_WRITE_RES.some((re) => re.test(body));
    if (hasWrite) continue;
    const idx = handlerStart;
    pushFinding(
      "P1",
      file,
      lineOfIndex(text, idx),
      `${m[1].toUpperCase()} ${route} returns a literal success object with NO db.* / persist*() / repo.* call in scope — fake-success route`,
      snippetAt(text, idx, 200),
    );
  }
}

function findHandlerBodyStart(text, regIdx) {
  // After app.post('/x', schema, async (request, reply) => { … })
  // we want the `{` that opens the arrow body. Scan forward.
  let i = regIdx;
  let foundArrow = -1;
  while (i < text.length - 2) {
    if (text[i] === "=" && text[i + 1] === ">") {
      foundArrow = i + 2;
      break;
    }
    // Bail if we hit another `app.` registration first.
    if (text.slice(i, i + 5) === "app.p" || text.slice(i, i + 5) === "app.g" || text.slice(i, i + 5) === "app.d") {
      if (i !== regIdx) return -1;
    }
    i++;
  }
  if (foundArrow < 0) return -1;
  // Skip whitespace then expect `{`.
  while (foundArrow < text.length && /\s/.test(text[foundArrow])) foundArrow++;
  if (text[foundArrow] !== "{") return -1;
  return foundArrow;
}

function findMatchingBrace(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// ---------------------------------------------------------------------------
// R9 — Completion copy without write (lighter P2 — catches small components)
// ---------------------------------------------------------------------------

function auditR9CompletionCopyOnly(file, rel, text) {
  if (!isLessonPlayerSurface(rel) && !isHomeworkSurface(rel) && !isAiTutorSurface(rel)) return;
  if (isLessonHookDelegate(rel)) return;
  // Only fires when the file has BOTH the copy AND a "done" setter, but NO
  // outbound POST/PATCH in the file.
  const completionLitRe = /["'`][^"'`]*?(?:lesson\s+complete|all\s+done|session\s+complete|great\s+work|nice\s+job|woohoo|you\s+did\s+it)[^"'`]*?["'`]/i;
  if (!completionLitRe.test(text)) return;
  const doneSetter = /\bset(?:Step|Status|State|Phase)\s*\(\s*["'](?:done|complete|completed|finished)["']/.test(text)
    || /\bsetDone\s*\(\s*true\s*\)/.test(text);
  if (!doneSetter) return;
  if (fileHasOutboundWrite(text)) return;
  const m = text.match(completionLitRe);
  const idx = m ? text.indexOf(m[0]) : 0;
  pushFinding(
    "P2",
    file,
    Math.max(1, lineOfIndex(text, idx)),
    'completion copy ("lesson complete" / "all done") paired with setStep("done") but NO outbound api.* / fetch POST in the file — confirmation without persistence',
    m ? snippetAt(text, idx, 160) : "(completion copy present)",
  );
}

// ---------------------------------------------------------------------------
// R10 — Hardcoded learner identifier
// ---------------------------------------------------------------------------
const HARDCODED_LEARNER_REFS = [
  /\bconst\s+LEARNER\s*=\s*["']liam["']/i,
  /\bconst\s+LEARNER_ID\s*=\s*["']liam["']/i,
  /\bconst\s+LEARNER\s*=\s*["']demo[-_]?learner[-_]?\d*["']/i,
  /\blearnerId\s*[:=]\s*["']demo[-_]?learner[-_]?\d*["']/i,
  /\blearnerId\s*[:=]\s*["']liam["']/i,
];

function auditR10HardcodedLearner(file, rel, text) {
  // Dashboard / player surfaces are the relevant scope.
  if (!isLessonPlayerSurface(rel)
      && !rel.startsWith("apps/web/src/components/caregiver/")
      && !rel.startsWith("apps/web/src/components/parent/")
      && !rel.startsWith("apps/web/src/components/teacher/")
      && !rel.startsWith("apps/web/src/components/therapist/")
      && !rel.startsWith("apps/web/src/app/learner/")
      && !rel.startsWith("apps/web/src/app/parent/")
      && !rel.startsWith("apps/web/src/app/caregiver/")
      && !rel.startsWith("apps/web/src/app/teacher/")
      && !rel.startsWith("apps/web/src/app/therapist/")) {
    return;
  }
  for (const re of HARDCODED_LEARNER_REFS) {
    const m = text.match(re);
    if (!m) continue;
    const idx = text.indexOf(m[0]);
    pushFinding(
      "P2",
      file,
      lineOfIndex(text, idx),
      "hardcoded learner identifier (LEARNER / learnerId) — should come from useParams / useSession / props, never a literal",
      snippetAt(text, idx, 120),
    );
  }
}

// ---------------------------------------------------------------------------
// Per-file scan dispatcher.
// ---------------------------------------------------------------------------
function scanFile(file, text) {
  const rel = relativize(file);
  // Always run R1 (Math.random scoring) on production lesson-domain files.
  auditR1Random(file, rel, text);
  // Player-surface rules.
  auditR2FakeProgress(file, rel, text);
  auditR3NoStart(file, rel, text);
  auditR4NoTelemetry(file, rel, text);
  auditR5NoComplete(file, rel, text);
  auditR9CompletionCopyOnly(file, rel, text);
  auditR10HardcodedLearner(file, rel, text);
  // Domain-specific rules.
  auditR6FakeHomework(file, rel, text);
  auditR7FakeTutor(file, rel, text);
  // Service-route rules.
  auditR8RouteFakeSuccess(file, rel, text);
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  const files = gatherSourceFiles();
  let scanned = 0;
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    scanned++;
    scanFile(file, text);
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

  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(`check-lessonrun-audit — scanned ${scanned} files`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }
  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
