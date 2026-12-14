import { StyleSheet } from "react-native";

export type DimensionReading = number | "not measured";

export interface RenderMatrixFailure {
  rule: string;
  detail?: string;
  message: string;
}

export interface MobileControlMeasurement {
  index: number;
  label: string;
  testID: string | null;
  width: DimensionReading;
  height: DimensionReading;
  hasDwellHandler: boolean;
  dwellWidth: DimensionReading | null;
  dwellHeight: DimensionReading | null;
}

export interface DeclaredHeightUnderFloorEntry {
  label: string;
  testID: string | null;
  height: number;
  floorPx: number;
}

export interface DeclaredWidthUnderFloorEntry {
  label: string;
  testID: string | null;
  width: number;
  floorPx: number;
}

export interface UnmeasuredControlEntry {
  label: string;
  testID: string | null;
  width: DimensionReading;
  height: DimensionReading;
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
  dwellAreas?: Array<{ index: number; width: DimensionReading | null; height: DimensionReading | null }>;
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
  declaredHeightUnderFloor: DeclaredHeightUnderFloorEntry[];
  declaredWidthUnderFloor: DeclaredWidthUnderFloorEntry[];
  unmeasuredControls: UnmeasuredControlEntry[];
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

/**
 * Read explicitly declared numeric dimensions from RN style props.
 * Because RN test renderer does not run Yoga layout, any width or height not
 * explicitly declared in style props is reported honestly as "not measured"
 * rather than fabricated as 0 or guessed from viewport width (D13-R3-1).
 */
function readDeclaredBox(
  node: MobileTreeNode,
): { width: DimensionReading; height: DimensionReading } {
  const style = flattenStyle(node.props?.style);
  const declaredHeight = numericDimension(style.minHeight) ?? numericDimension(style.height);
  const declaredWidth = numericDimension(style.minWidth) ?? numericDimension(style.width);
  return {
    width: declaredWidth ?? "not measured",
    height: declaredHeight ?? "not measured",
  };
}

function isMeasured(value: DimensionReading | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function formatDimension(value: DimensionReading): string {
  return typeof value === "number" ? `${value} px` : value;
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
 * Dimensions not declared in style props are recorded as "not measured" (never 0
 * and never a target-size failure), while controls declaring a height or width
 * strictly under the floor are flagged and listed separately (D13-R3-1).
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
    inHorizontalScroll: boolean,
    parentDwellBox: { width: DimensionReading; height: DimensionReading } | null,
  ): void {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, inControl, inHorizontalScroll, parentDwellBox);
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

    const hasOwnDwell = typeof props.onPointerEnter === "function";
    const ownBox = readDeclaredBox(node);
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
      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          walk(child, true, nextHorizontalScroll, nextDwellBox);
        }
      }
      return;
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child, inControl, nextHorizontalScroll, nextDwellBox);
      }
    }
  }

  walk(tree, false, false, null);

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

  const declaredHeightUnderFloor: DeclaredHeightUnderFloorEntry[] = [];
  const declaredWidthUnderFloor: DeclaredWidthUnderFloorEntry[] = [];
  const unmeasuredControls: UnmeasuredControlEntry[] = [];

  for (const control of controls) {
    if (isMeasured(control.height) && control.height < floorPx) {
      declaredHeightUnderFloor.push({
        label: control.label,
        testID: control.testID,
        height: control.height,
        floorPx,
      });
    }
    if (isMeasured(control.width) && control.width < floorPx) {
      declaredWidthUnderFloor.push({
        label: control.label,
        testID: control.testID,
        width: control.width,
        floorPx,
      });
    }
    if (control.width === "not measured" || control.height === "not measured") {
      unmeasuredControls.push({
        label: control.label,
        testID: control.testID,
        width: control.width,
        height: control.height,
      });
    }
  }

  const underFloorControls = controls.filter(
    (c) =>
      (isMeasured(c.width) && c.width < floorPx) ||
      (isMeasured(c.height) && c.height < floorPx),
  );
  if (underFloorControls.length > 0) {
    const minDeclaredSide = (c: MobileControlMeasurement): number => {
      const sides = [c.width, c.height].filter(isMeasured);
      return sides.length > 0 ? Math.min(...sides) : Number.POSITIVE_INFINITY;
    };
    const smallest = [...underFloorControls].sort(
      (a, b) => minDeclaredSide(a) - minDeclaredSide(b),
    )[0]!;
    failures.push({
      rule: "target-size",
      message: `${underFloorControls.length} of ${controls.length} controls declare a size under ${floorPx} px; the smallest declared is height ${formatDimension(smallest.height)}, width ${formatDimension(smallest.width)} ("${smallest.label}")`,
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
    const reached = resolvedDwells.filter(
      (a) => a.width !== null || a.height !== null,
    );
    dwellReachable = reached.length;
    if (reached.length === 0) {
      failures.push({
        rule: "reachable-control",
        detail: "eye-gaze",
        message: `resting on any of the ${controls.length} controls started no dwell`,
      });
    } else {
      const measuredDwellSides = reached.flatMap((a) =>
        [a.width, a.height].filter(isMeasured),
      );
      smallestDwellSidePx =
        measuredDwellSides.length > 0 ? Math.min(...measuredDwellSides) : null;

      const narrow = reached.filter((area) => {
        const control = controls[area.index];
        if (!control) return false;
        const narrowW =
          isMeasured(area.width) &&
          area.width < floorPx &&
          isMeasured(control.width) &&
          area.width < control.width - 1;
        const narrowH =
          isMeasured(area.height) &&
          area.height < floorPx &&
          isMeasured(control.height) &&
          area.height < control.height - 1;
        return narrowW || narrowH;
      });
      if (narrow.length > 0) {
        const minAreaSide = (a: { width: DimensionReading | null; height: DimensionReading | null }) => {
          const sides = [a.width, a.height].filter(isMeasured);
          return sides.length > 0 ? Math.min(...sides) : Number.POSITIVE_INFINITY;
        };
        const worst = [...narrow].sort((a, b) => minAreaSide(a) - minAreaSide(b))[0]!;
        const control = controls[worst.index]!;
        failures.push({
          rule: "target-size",
          detail: "dwell-area",
          message: `the dwell area of ${narrow.length} of ${controls.length} controls is smaller than the control and under ${floorPx} px; the smallest is height ${formatDimension(worst.height ?? "not measured")}, width ${formatDimension(worst.width ?? "not measured")} inside a height ${formatDimension(control.height)}, width ${formatDimension(control.width)} control ("${control.label}")`,
        });
      }
    }
  }

  const allMeasuredSides = controls.flatMap((c) =>
    [c.width, c.height].filter(isMeasured),
  );
  const smallestSidePx =
    allMeasuredSides.length > 0 ? Math.min(...allMeasuredSides) : null;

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
    declaredHeightUnderFloor,
    declaredWidthUnderFloor,
    unmeasuredControls,
    ...(dwellReachable === null ? {} : { dwellReachable, smallestDwellSidePx }),
    failures,
  };
}
