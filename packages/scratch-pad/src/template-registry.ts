/**
 * Scratch pad template registry — reusable canvas backgrounds/guides.
 *
 * Templates define background, guides, snapping, allowed tools, subject
 * usage, accessibility flags, and export/recognition defaults. Adaptation
 * (line spacing, guide thickness, contrast) is applied on top of these base
 * definitions by resolveAdaptation() — templates hold learner-neutral bases.
 */
import type {
  ScratchPadTemplate,
  ScratchPadTemplateDefinition,
  ScratchPadSubjectId,
} from "./types.js";

const ALL_SUBJECTS: ScratchPadSubjectId[] = [
  "math",
  "ela",
  "science",
  "social_studies",
  "coding",
  "speech",
  "sel",
  "geography",
  "music",
  "pe_health",
  "world_languages",
  "stem",
  "life_skills",
  "creative_arts",
];

const A11Y_SAFE = {
  highContrastSafe: true,
  colorIndependentGuides: true,
  reducedMotionSafe: true,
} as const;

const WRITE_TOOLS = ["pencil", "pen", "eraser", "undo", "redo", "clear"] as const;
const FULL_TOOLS = [
  "pen",
  "pencil",
  "marker",
  "highlighter",
  "eraser",
  "text_label",
  "shape",
  "line",
  "undo",
  "redo",
  "clear",
  "zoom_pan",
] as const;

export const SCRATCH_PAD_TEMPLATES: Record<ScratchPadTemplate, ScratchPadTemplateDefinition> = {
  blank: {
    template: "blank",
    displayName: "Blank",
    i18nKey: "scratchPad.templates.blank",
    background: "plain",
    snapToGrid: false,
    allowedTools: [...FULL_TOOLS],
    subjects: ALL_SUBJECTS,
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  primary_lines: {
    template: "primary_lines",
    displayName: "Primary Lines",
    i18nKey: "scratchPad.templates.primaryLines",
    background: "lines",
    guideSpacing: 72,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS],
    subjects: ["ela", "speech", "world_languages", "sel"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  wide_lines: {
    template: "wide_lines",
    displayName: "Wide Lines",
    i18nKey: "scratchPad.templates.wideLines",
    background: "lines",
    guideSpacing: 48,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS, "highlighter"],
    subjects: ["ela", "sel", "life_skills", "world_languages", "pe_health", "creative_arts"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "portrait",
    accessibility: A11Y_SAFE,
  },
  handwriting_lines: {
    template: "handwriting_lines",
    displayName: "Handwriting Lines",
    i18nKey: "scratchPad.templates.handwritingLines",
    background: "lines",
    guideSpacing: 96,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS],
    subjects: ["ela", "speech", "world_languages"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  number_practice: {
    template: "number_practice",
    displayName: "Number Practice",
    i18nKey: "scratchPad.templates.numberPractice",
    background: "custom_svg",
    guideSpacing: 120,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS],
    subjects: ["math"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  letter_practice: {
    template: "letter_practice",
    displayName: "Letter Practice",
    i18nKey: "scratchPad.templates.letterPractice",
    background: "custom_svg",
    guideSpacing: 120,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS],
    subjects: ["ela", "speech", "world_languages"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  math_grid: {
    template: "math_grid",
    displayName: "Grid Paper",
    i18nKey: "scratchPad.templates.mathGrid",
    background: "grid",
    guideSpacing: 32,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS, "zoom_pan"],
    subjects: ["math", "stem"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  coordinate_plane: {
    template: "coordinate_plane",
    displayName: "Coordinate Plane",
    i18nKey: "scratchPad.templates.coordinatePlane",
    background: "custom_svg",
    guideSpacing: 32,
    snapToGrid: true,
    allowedTools: [...FULL_TOOLS],
    subjects: ["math", "science", "stem"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  number_line: {
    template: "number_line",
    displayName: "Number Line",
    i18nKey: "scratchPad.templates.numberLine",
    background: "custom_svg",
    guideSpacing: 48,
    snapToGrid: true,
    allowedTools: [...WRITE_TOOLS, "shape"],
    subjects: ["math"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  fraction_bar: {
    template: "fraction_bar",
    displayName: "Fraction Bars",
    i18nKey: "scratchPad.templates.fractionBar",
    background: "custom_svg",
    guideSpacing: 48,
    snapToGrid: true,
    allowedTools: [...WRITE_TOOLS, "shape"],
    subjects: ["math"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  geometry_grid: {
    template: "geometry_grid",
    displayName: "Geometry Grid",
    i18nKey: "scratchPad.templates.geometryGrid",
    background: "dots",
    guideSpacing: 32,
    snapToGrid: true,
    allowedTools: [...FULL_TOOLS],
    subjects: ["math", "stem"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  science_diagram_blank: {
    template: "science_diagram_blank",
    displayName: "Science Diagram",
    i18nKey: "scratchPad.templates.scienceDiagramBlank",
    background: "plain",
    snapToGrid: false,
    allowedTools: [...FULL_TOOLS],
    subjects: ["science", "stem"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  labeling_diagram: {
    template: "labeling_diagram",
    displayName: "Labeling Diagram",
    i18nKey: "scratchPad.templates.labelingDiagram",
    background: "custom_svg",
    snapToGrid: false,
    allowedTools: ["text_label", "pen", "eraser", "undo", "redo", "clear", "zoom_pan"],
    subjects: ["science", "geography", "social_studies", "ela", "pe_health", "stem"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  timeline: {
    template: "timeline",
    displayName: "Timeline",
    i18nKey: "scratchPad.templates.timeline",
    background: "custom_svg",
    guideSpacing: 64,
    snapToGrid: true,
    allowedTools: [...FULL_TOOLS],
    subjects: ["social_studies", "ela", "music"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  map: {
    template: "map",
    displayName: "Map",
    i18nKey: "scratchPad.templates.map",
    background: "custom_svg",
    snapToGrid: false,
    allowedTools: [...FULL_TOOLS],
    subjects: ["geography", "social_studies"],
    recognitionDefault: true,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  story_map: {
    template: "story_map",
    displayName: "Story Map",
    i18nKey: "scratchPad.templates.storyMap",
    background: "custom_svg",
    snapToGrid: false,
    allowedTools: [...FULL_TOOLS],
    subjects: ["ela", "sel", "speech", "life_skills"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "portrait",
    accessibility: A11Y_SAFE,
  },
  essay_outline: {
    template: "essay_outline",
    displayName: "Essay Outline",
    i18nKey: "scratchPad.templates.essayOutline",
    background: "custom_svg",
    snapToGrid: false,
    allowedTools: [...FULL_TOOLS],
    subjects: ["ela"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "portrait",
    accessibility: A11Y_SAFE,
  },
  flowchart: {
    template: "flowchart",
    displayName: "Flowchart",
    i18nKey: "scratchPad.templates.flowchart",
    background: "dots",
    guideSpacing: 32,
    snapToGrid: true,
    allowedTools: [...FULL_TOOLS],
    subjects: ["coding", "stem", "math"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  music_staff: {
    template: "music_staff",
    displayName: "Music Staff",
    i18nKey: "scratchPad.templates.musicStaff",
    background: "custom_svg",
    guideSpacing: 24,
    snapToGrid: false,
    allowedTools: [...WRITE_TOOLS, "shape"],
    subjects: ["music", "creative_arts"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
  routine_sequence: {
    template: "routine_sequence",
    displayName: "Routine Sequence",
    i18nKey: "scratchPad.templates.routineSequence",
    background: "custom_svg",
    snapToGrid: true,
    allowedTools: ["pen", "marker", "text_label", "eraser", "undo", "redo", "clear"],
    subjects: ["life_skills", "sel", "pe_health"],
    recognitionDefault: false,
    exportable: true,
    printable: true,
    orientation: "landscape",
    accessibility: A11Y_SAFE,
  },
};

export const ALL_SCRATCH_PAD_TEMPLATES = Object.keys(
  SCRATCH_PAD_TEMPLATES,
) as ScratchPadTemplate[];

export function getTemplateDefinition(template: ScratchPadTemplate): ScratchPadTemplateDefinition {
  const def = SCRATCH_PAD_TEMPLATES[template];
  if (!def) throw new Error(`Unknown scratch pad template: ${template}`);
  return def;
}

export interface TemplateRegistryIssue {
  template: string;
  code: string;
  detail: string;
}

export function validateTemplateRegistry(): TemplateRegistryIssue[] {
  const issues: TemplateRegistryIssue[] = [];
  for (const def of Object.values(SCRATCH_PAD_TEMPLATES)) {
    if (!def.accessibility.highContrastSafe || !def.accessibility.colorIndependentGuides) {
      issues.push({
        template: def.template,
        code: "a11y_unsafe",
        detail: "templates must be high-contrast safe with color-independent guides",
      });
    }
    if (def.allowedTools.length === 0) {
      issues.push({ template: def.template, code: "no_tools", detail: "no tools allowed" });
    }
    if (def.subjects.length === 0) {
      issues.push({ template: def.template, code: "no_subjects", detail: "unused template" });
    }
    if ((def.background === "lines" || def.background === "grid") && !def.guideSpacing) {
      issues.push({
        template: def.template,
        code: "missing_guide_spacing",
        detail: "line/grid backgrounds need a base guide spacing",
      });
    }
  }
  return issues;
}
