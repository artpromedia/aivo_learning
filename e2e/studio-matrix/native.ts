import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { certifiedSpanish, cellKey, getAssignment, matrixCells, readAssignments, type Assignment, type Cell, type Control } from "./cells.ts";

type NativeInputs = {
  learnerName: string;
  // The learner-facing labels in the installed locale; ID-based actions can
  // share the web input, but a switch user must hear the actual label.
  labels: Record<string, string>;
  stepOrder: string[];
  completionText: string;
  spanishNoticeOrPrompt?: string;
  checkedFeedback: Record<string, string>;
};
const maestroRoot = fileURLToPath(new URL("../../apps/mobile/.maestro/", import.meta.url));
const pattern = (s: string) => "^" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";
type Command = string | Record<string, unknown>;

export function nativeFlow(cell: Cell, fixture: Assignment, native: NativeInputs): Command[] {
  if (!native || !native.learnerName || !native.completionText ||
      !native.stepOrder.length || new Set(native.stepOrder).size !== Object.keys(fixture.steps).length ||
      native.stepOrder.length !== Object.keys(fixture.steps).length) throw new Error("Incomplete native learner inputs.");
  const scan = cell.level === "NON_VERBAL" || cell.level === "PRE_SYMBOLIC";
  let checks = 0, symbols = 0, tools = 0;
  const commands: Command[] = [
    { runFlow: { file: "../helpers/learner-sign-in.yaml", env: {
      LEARNER_NAME: "${MAESTRO_LS5_LEARNER_NAME}",
      ...Object.fromEntries([1, 2, 3, 4].map(i => ["PIN_D" + i, "${MAESTRO_LS5_PIN_" + i + "}"])),
    } } },
    { tapOn: { id: pattern("today-start-" + fixture.taskId) } },
    { extendedWaitUntil: { visible: { id: "studio-envelope-host" }, timeout: 30_000 } },
  ];
  if (cell.locale === "es") {
    if (!native.spanishNoticeOrPrompt) throw new Error("Spanish fixture needs the visible Spanish prompt or English-content notice.");
    if (!certifiedSpanish(fixture.subject) && !/lesson is in English|lecci[oó]n (?:está |estará )?en inglés/i.test(native.spanishNoticeOrPrompt)) {
      throw new Error("Uncertified Spanish subject requires the English-content notice.");
    }
    commands.push({ assertVisible: { text: pattern(native.spanishNoticeOrPrompt) } });
  }
  function activate(spec: Control) {
    const selector = "testId" in spec ? { id: pattern(spec.testId) } : { text: pattern(spec.name) };
    commands.push({ assertVisible: selector });
    if (scan) {
      const label = "testId" in spec ? native.labels[spec.testId] : spec.name;
      if (!label) throw new Error("Missing spoken label for a switch target.");
      commands.push({ extendedWaitUntil: { visible: { id: "switch-scan-current", text: pattern(label) }, timeout: 90_000 } });
      commands.push({ tapOn: { id: "switch-scan-select" } });
    } else commands.push({ tapOn: selector });
  }
  for (const id of native.stepOrder) {
    const step = fixture.steps[id];
    if (!step) throw new Error("Unknown native step id.");
    commands.push({ assertVisible: { id: pattern("studio-step-" + id) } });
    if (step.toolId) {
      tools++;
      commands.push({ assertVisible: { id: pattern(step.toolId) } });
    }
    for (const action of step.actions) {
      if ("symbol" in action) {
        symbols++;
        activate({ role: "button", name: action.symbol });
      } else {
        activate(action.control);
        if (action.text !== undefined) {
          if (scan) throw new Error("Switch fixture required typing.");
          commands.push({ inputText: action.text }, "hideKeyboard");
        }
      }
    }
    if (step.check) {
      const feedback = native.checkedFeedback[id];
      if (!feedback) throw new Error("Missing feedback expectation for checked native work.");
      checks++;
      activate(step.check);
      commands.push({ extendedWaitUntil: { visible: { text: pattern(feedback) }, timeout: 15_000 } });
    }
    activate({ testId: "studio-next-step-button" });
  }
  if (!tools || !checks || (cell.level === "NON_VERBAL" && !symbols)) throw new Error("Native fixture misses its subject tool, scored work or AAC exercise.");
  commands.push({ extendedWaitUntil: { visible: { text: pattern(native.completionText) }, timeout: 30_000 } });
  commands.push({ assertNotVisible: { id: "studio-envelope-host" } });
  return commands;
}

function main() {
  const assignments = readAssignments() as Record<string, Assignment & { native: NativeInputs }>;
  const cells = matrixCells(process.env.LS5_MODE ?? "sample", Number(process.env.LS5_ROTATION ?? 0));
  // Keep Maestro relative includes inside its workspace. The generated YAML
  // contains variable references; pass the PIN and identity through the environment.
  const temp = mkdtempSync(path.join(maestroRoot, ".ls5-"));
  try {
    for (const cell of cells) {
      const key = cellKey(cell);
      const item = getAssignment(assignments, key);
      const native = assignments[key].native;
      if (item.pin.length !== 4) throw new Error("The installed mobile PIN gate expects four digits.");
      const commands = nativeFlow(cell, item, native);
      const file = path.join(temp, "cell.yaml");
      writeFileSync(file, JSON.stringify({ appId: "com.aivo.mobile", name: "LS5 " + key }) + "\n---\n" + JSON.stringify(commands), { mode: 0o600 });
      const result = spawnSync("maestro", ["test", file], { stdio: "inherit", env: {
        ...process.env, MAESTRO_LEARNER_ID: item.learnerId, MAESTRO_LS5_LEARNER_NAME: native.learnerName,
        ...Object.fromEntries([...item.pin].map((v, i) => ["MAESTRO_LS5_PIN_" + (i + 1), v])),
      } });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`Maestro failed for ${key}.`);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main();
