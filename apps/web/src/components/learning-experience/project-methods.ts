/**
 * What the projects pages show from the server's capability matrix (design
 * sweep P2). The matrix (16 subjects × 8 response methods) is a contract for
 * deciding what to offer; it is never printed. A learner sees only the ways
 * the chosen starting point can be shown, and the workspace names a method
 * as unavailable at most once.
 */
import {
  PROJECT_RESPONSE_METHODS,
  type CapabilitySupport,
  type ProjectCapabilityCell,
  type ProjectResponseMethod,
} from "@aivo/aivo-intelligence-contracts";
import { normalizeSubjectId } from "@/lib/subjects/canonical";

type Cell = Pick<ProjectCapabilityCell, "subjectKey" | "responseMethod" | "support">;

export interface MethodOption {
  method: ProjectResponseMethod;
  withAdult: boolean;
}

const subjectId = (raw: string) => normalizeSubjectId(raw) ?? raw;

function supportFor(cells: readonly Cell[], subjects: readonly string[], method: ProjectResponseMethod): CapabilitySupport[] {
  const wanted = new Set(subjects.map(subjectId));
  return cells.filter((cell) => cell.responseMethod === method && wanted.has(subjectId(cell.subjectKey))).map((cell) => cell.support);
}

/**
 * The template's methods that every one of its subjects supports, in contract
 * order, each marked when a grown-up takes part. A method with no cell for the
 * template's subjects is offered: the server only lists methods it accepts.
 */
export function methodOptions(
  template: { responseMethods: readonly ProjectResponseMethod[]; subjectKeys: readonly string[] },
  cells: readonly Cell[],
): MethodOption[] {
  const offered = new Set(template.responseMethods);
  return PROJECT_RESPONSE_METHODS.filter((method) => offered.has(method)).flatMap((method) => {
    const support = supportFor(cells, template.subjectKeys, method);
    if (support.includes("unsupported")) return [];
    return [{ method, withAdult: support.includes("supported_with_adult") }];
  });
}

/** Methods no subject of the project supports: one entry per method, never one per subject. */
export function unavailableMethods(subjects: readonly string[], cells: readonly Cell[]): ProjectResponseMethod[] {
  if (subjects.length === 0) return [];
  return PROJECT_RESPONSE_METHODS.filter((method) => {
    const support = supportFor(cells, subjects, method);
    return support.length > 0 && support.every((value) => value === "unsupported");
  });
}

/** The note a learner needs before choosing a method, if any (keys under projects.methodNote). */
export function methodNoteKey(option: MethodOption): "aac_with_adult" | "scribed_with_adult" | "audio_private" | "photo_private" | null {
  switch (option.method) {
    case "aac":
      return "aac_with_adult";
    case "scribed":
      return "scribed_with_adult";
    case "audio":
      return "audio_private";
    case "photo_of_physical_work":
      return "photo_private";
    default:
      return null;
  }
}
