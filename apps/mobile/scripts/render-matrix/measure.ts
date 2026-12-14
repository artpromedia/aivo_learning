import { StyleSheet } from "react-native";

export interface RenderMatrixFailure {
  rule: string;
  detail?: string;
  message: string;
}

export interface MobileControlMeasurement {
  index: number;
  label: string;
  testID: string | null;
  width: number;
  height: number;
  hasDwellHandler: boolean;
  dwellWidth: number | null;
  dwellHeight: number | null;
}

export interface MobileTreeNode {
  type: unknown;
  props?: Record<string, unknown>;
  children?: unknown[];
}

export interface MeasureCellInput {
  tree: MobileTreeNode | MobileTreeNode[] | null;
  surface: "studio" | "work";
  template: string;
  carrier: string;
  accessClass: string;
  presentationId: string;
  inputMethod: string;
  registerId: string;
  viewportId: string;
  viewportWidth: number;
  noHorizontalScroll: boolean;
  floorPx: number;
  /** Number of activity targets registered in SwitchScanProvider (when switch scanning is on). */
  scanTargetsCount?: number;
  /** Pre-collected dwell probe results per control index when eye_gaze is active. */
  dwellAreas?: Array<{ index: number; width: number | null; height: number | null }>;
}

export interface MobileRenderMatrixCellResult {
  surface: "studio" | "work";
  template: string;
  carrier: string;
  accessClass: string;
  presentation: string;
  register: string;
  viewport: string;
  floorPx: number;
  controls: number;
  smallestSidePx: number | null;
  dwellReachable?: number;
  smallestDwellSidePx?: number | null;
  failures: RenderMatrixFailure[];
}

const INTERACTIVE_ROLES = new Set([
  "button",
  "radio",
  "checkbox",
  "switch",
  "tab",
  "link",
  "adjustable",
  "combobox",
]);

const CHROME_TEST_IDS = new Set([
  "switch-scan-bar",
  "switch-scan-bar-inline",
  "switch-scan-next",
  "switch-scan-select",
  "switch-scan-current",
]);

function isNode(value: unknown): value is MobileTreeNode {
  return Boolean(value && typeof value === "object" && "type" in (value as Record<string, unknown>));
}

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ").trim();
  if (isNode(node) && Array.isArray(node.children)) {
    return node.children.map(collectText).join(" ").trim();
  }
  return "";
}

function flattenStyle(rawStyle: unknown): Record<string, unknown> {
  if (!rawStyle) return {};
  if (typeof rawStyle === "function") {
    try {
      return flattenStyle(rawStyle({ pressed: false }));
    } catch {
      return {};
    }
  }
  const flat = StyleSheet.flatten(rawStyle as never);
  return flat && typeof flat === "object" ? (flat as Record<string, unknown>) : {};
}

function isDisabled(props: Record<string, unknown>): boolean {
  if (props.disabled === true) return true;
  const state = props.accessibilityState as Record<string, unknown> | undefined;
  if (state?.disabled === true) return true;
  if (props.editable === false) return true;
  return false;
}

function isInteractiveControl(node: MobileTreeNode): boolean {
  const props = node.props ?? {};
  const role = typeof props.accessibilityRole === "string" ? props.accessibilityRole : "";
  const typeName = typeof node.type === "string" ? node.type : "";
  if (typeName === "TextInput") return true;
  if (INTERACTIVE_ROLES.has(role)) return true;
  if (typeof props.onPress === "function" || typeof props.onResponderRelease === "function") return true;
  return false;
}

function numericDimension(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function inferControlBox(
  node: MobileTreeNode,
  parentRowLayout: boolean,
  viewportWidth: number,
): { width: number; height: number } {
  const style = flattenStyle(node.props?.style);
  const explicitHeight = numericDimension(style.minHeight) ?? numericDimension(style.height);
  const explicitWidth = numericDimension(style.minWidth) ?? numericDimension(style.width);
  const alignSelf = style.alignSelf;
  const stretchesHorizontally =
    style.width === "100%" ||
    (typeof style.flex === "number" && style.flex > 0) ||
    (typeof style.flexGrow === "number" && style.flexGrow > 0) ||
    (!parentRowLayout && alignSelf !== "flex-start" && alignSelf !== "flex-end" && alignSelf !== "center");

  // Full-width column controls fill the container width minus standard 16pt horizontal padding.
  const effectiveWidth =
    explicitWidth ??
    (stretchesHorizontally ? Math.max(0, viewportWidth - 32) : 0);

  const effectiveHeight = explicitHeight ?? 0;

  return { width: effectiveWidth, height: effectiveHeight };
}

function nodeLabel(node: MobileTreeNode): string {
  const props = node.props ?? {};
  const raw =
    (typeof props.accessibilityLabel === "string" && props.accessibilityLabel) ||
    (typeof props.placeholder === "string" && props.placeholder) ||
    collectText(node) ||
    (typeof props.testID === "string" && props.testID) ||
    String(node.type ?? "control");
  return raw.trim().replace(/\s+/g, " ").slice(0, 60);
}

/**
 * Inspect a rendered React Native activity tree for one D13 render-matrix cell.
 * Mirrors the web runner rules honestly without faking layout or skipping cells.
 */
export function measureMobileRenderMatrixCell(
  input: MeasureCellInput,
): MobileRenderMatrixCellResult {
  const {
    tree,
    surface,
    template,
    carrier,
    accessClass,
    presentationId,
    inputMethod,
    registerId,
    viewportId,
    viewportWidth,
    noHorizontalScroll,
    floorPx,
    scanTargetsCount,
    dwellAreas,
  } = input;

  const expectedMarker =
    surface === "studio"
      ? "generated-studio-workspace-native"
      : "generated-activity-workspace-native";

  let mounted = false;
  let fallback = false;
  let unsupported = false;
  let changed = false;
  let maxOverflow = 0;
  let visibleText = "";
  const controls: MobileControlMeasurement[] = [];

  function walk(
    node: unknown,
    inControl: boolean,
    parentRow: boolean,
    inHorizontalScroll: boolean,
    parentDwellBox: { width: number; height: number } | null,
  ): void {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, inControl, parentRow, inHorizontalScroll, parentDwellBox);
      return;
    }
    if (!isNode(node)) {
      if (typeof node === "string" || typeof node === "number") {
        visibleText += ` ${String(node)}`;
      }
      return;
    }
    const props = node.props ?? {};
    const testID = typeof props.testID === "string" ? props.testID : null;
    if (testID && CHROME_TEST_IDS.has(testID)) return;

    if (testID === expectedMarker) mounted = true;
    if (testID === "lesson-activity-fallback") fallback = true;
    if (testID === "generated-studio-unsupported") unsupported = true;
    if (testID === "generated-studio-changed") changed = true;

    const style = flattenStyle(props.style);
    if (style.display === "none") return;

    const nextHorizontalScroll =
      inHorizontalScroll || (node.type === "RCTScrollView" && props.horizontal === true);

    if (!nextHorizontalScroll) {
      const w = numericDimension(style.width) ?? numericDimension(style.minWidth);
      if (w !== null && w > viewportWidth + 1) {
        maxOverflow = Math.max(maxOverflow, Math.round((w - viewportWidth) * 10) / 10);
      }
    }

    const nextRow = style.flexDirection === "row" || style.flexDirection === "row-reverse";
    const hasOwnDwell = typeof props.onPointerEnter === "function";
    const ownBox = inferControlBox(node, parentRow, viewportWidth);
    const nextDwellBox = hasOwnDwell ? ownBox : parentDwellBox;

    if (!inControl && isInteractiveControl(node)) {
      if (!isDisabled(props)) {
        const dwellBox = hasOwnDwell ? ownBox : parentDwellBox;
        controls.push({
          index: controls.length,
          label: nodeLabel(node),
          testID,
          width: ownBox.width,
          height: ownBox.height,
          hasDwellHandler: Boolean(dwellBox),
          dwellWidth: dwellBox?.width ?? null,
          dwellHeight: dwellBox?.height ?? null,
        });
      }
      // Still scan descendants for text/markers, but don't double-count nested controls.
      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          walk(child, true, nextRow, nextHorizontalScroll, nextDwellBox);
        }
      }
      return;
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child, inControl, nextRow, nextHorizontalScroll, nextDwellBox);
      }
    }
  }

  walk(tree, false, false, false, null);

  const failures: RenderMatrixFailure[] = [];
  const blank = visibleText.trim().length === 0 && controls.length === 0;
  const effectiveMounted = mounted || unsupported || changed;

  if (blank) {
    failures.push({ rule: "renders", message: "the activity zone is blank" });
  } else if (fallback) {
    failures.push({ rule: "renders", message: "the fallback surface is shown" });
  } else if (unsupported) {
    failures.push({ rule: "renders", message: "the Studio says it cannot show this task" });
  } else if (changed) {
    failures.push({
      rule: "renders",
      message: "the Studio says the step changed, before any work was saved",
    });
  } else if (!effectiveMounted) {
    failures.push({ rule: "renders", message: `the ${surface} renderer did not mount` });
  }

  const small = controls.filter((c) => c.width < floorPx || c.height < floorPx);
  if (small.length > 0) {
    const smallest = [...small].sort(
      (a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height),
    )[0]!;
    failures.push({
      rule: "target-size",
      message: `${small.length} of ${controls.length} controls are under ${floorPx} px; the smallest is ${smallest.width} by ${smallest.height} ("${smallest.label}")`,
    });
  }

  if (noHorizontalScroll && maxOverflow > 1) {
    failures.push({
      rule: "no-horizontal-scroll",
      message: `content is ${maxOverflow} px wider than the ${viewportWidth} px viewport`,
    });
  }

  let dwellReachable: number | null = null;
  let smallestDwellSidePx: number | null = null;
  if (controls.length === 0) {
    failures.push({
      rule: "reachable-control",
      message: "no enabled control is visible in the activity",
    });
  } else if (inputMethod === "switch_1" || inputMethod === "switch_2") {
    if ((scanTargetsCount ?? 0) <= 0) {
      failures.push({
        rule: "reachable-control",
        detail: "switch",
        message: "the scanner registered no control of the activity",
      });
    }
  } else if (inputMethod === "eye_gaze") {
    const resolvedDwells =
      dwellAreas ??
      controls.map((c) => ({
        index: c.index,
        width: c.hasDwellHandler ? c.dwellWidth : null,
        height: c.hasDwellHandler ? c.dwellHeight : null,
      }));
    const reached = resolvedDwells.filter((a) => a.width !== null && a.height !== null);
    dwellReachable = reached.length;
    if (reached.length === 0) {
      failures.push({
        rule: "reachable-control",
        detail: "eye-gaze",
        message: `resting on any of the ${controls.length} controls started no dwell`,
      });
    } else {
      smallestDwellSidePx = Math.min(
        ...reached.map((a) => Math.min(a.width!, a.height!)),
      );
      const narrow = reached.filter((area) => {
        const control = controls[area.index];
        if (!control) return false;
        const underFloor = area.width! < floorPx || area.height! < floorPx;
        const smallerThanControl =
          area.width! < control.width - 1 || area.height! < control.height - 1;
        return underFloor && smallerThanControl;
      });
      if (narrow.length > 0) {
        const worst = [...narrow].sort(
          (a, b) => Math.min(a.width!, a.height!) - Math.min(b.width!, b.height!),
        )[0]!;
        const control = controls[worst.index]!;
        failures.push({
          rule: "target-size",
          detail: "dwell-area",
          message: `the dwell area of ${narrow.length} of ${controls.length} controls is smaller than the control and under ${floorPx} px; the smallest is ${worst.width} by ${worst.height} inside a ${control.width} by ${control.height} control ("${control.label}")`,
        });
      }
    }
  }

  const smallestSidePx = controls.length
    ? Math.min(...controls.map((c) => Math.min(c.width, c.height)))
    : null;

  return {
    surface,
    template,
    carrier,
    accessClass,
    presentation: presentationId,
    register: registerId,
    viewport: viewportId,
    floorPx,
    controls: controls.length,
    smallestSidePx,
    ...(dwellReachable === null ? {} : { dwellReachable, smallestDwellSidePx }),
    failures,
  };
}
