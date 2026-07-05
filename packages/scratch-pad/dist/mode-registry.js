import { ALL_TUTOR_KEYS } from "./types.js";
/** Canonical subject → tutor ownership (mirrors the tutor registry). */
export const SUBJECT_TUTORS = {
    math: ["nova"],
    ela: ["sage"],
    science: ["spark"],
    social_studies: ["chrono"],
    coding: ["pixel"],
    speech: ["echo"],
    sel: ["harmony"],
    geography: ["atlas"],
    music: ["cadence"],
    pe_health: ["vigor"],
    world_languages: ["lingua"],
    stem: ["forge"],
    life_skills: ["compass"],
    creative_arts: ["muse"],
};
const DRAW_TOOLS = ["pen", "pencil", "marker", "eraser", "undo", "redo", "clear"];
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
];
const WRITE_TOOLS = ["pencil", "pen", "eraser", "undo", "redo", "clear"];
const DIAGRAM_TOOLS = [
    "pen",
    "pencil",
    "marker",
    "eraser",
    "text_label",
    "shape",
    "line",
    "undo",
    "redo",
    "clear",
    "zoom_pan",
];
const KEYBOARD_FALLBACKS = [
    "keyboard_text",
    "speech_to_text",
    "aac_response",
    "switch_scanning",
    "partner_assisted",
];
const PLACEMENT_FALLBACKS = [
    "drag_and_drop",
    "tap_to_place",
    "switch_scanning",
    "eye_gaze_selection",
    "partner_assisted",
];
const CONFIRM_FALLBACKS = [
    "multiple_choice_confirm",
    "partner_assisted",
    "photo_upload",
];
export const SCRATCH_PAD_MODES = {
    free_draw: {
        mode: "free_draw",
        displayName: "Free Draw",
        i18nKey: "scratchPad.modes.freeDraw",
        subjects: Object.keys(SUBJECT_TUTORS),
        tutors: [...ALL_TUTOR_KEYS],
        canvasTemplate: "blank",
        allowedTemplates: ["blank"],
        tools: [...FULL_TOOLS],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text", "photo_upload"],
        handwritingPractice: false,
    },
    number_writing: {
        mode: "number_writing",
        displayName: "Number Writing",
        i18nKey: "scratchPad.modes.numberWriting",
        subjects: ["math"],
        tutors: ["nova"],
        maxAgeTier: "3_5",
        canvasTemplate: "number_practice",
        allowedTemplates: ["number_practice", "handwriting_lines", "blank"],
        tools: [...WRITE_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["number"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: true,
    },
    letter_writing: {
        mode: "letter_writing",
        displayName: "Letter Writing",
        i18nKey: "scratchPad.modes.letterWriting",
        subjects: ["ela", "speech", "world_languages"],
        tutors: ["sage", "echo", "lingua"],
        maxAgeTier: "3_5",
        canvasTemplate: "letter_practice",
        allowedTemplates: ["letter_practice", "handwriting_lines", "primary_lines"],
        tools: [...WRITE_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["letter"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: true,
    },
    word_writing: {
        mode: "word_writing",
        displayName: "Word Writing",
        i18nKey: "scratchPad.modes.wordWriting",
        subjects: ["ela", "speech", "world_languages"],
        tutors: ["sage", "echo", "lingua"],
        canvasTemplate: "handwriting_lines",
        allowedTemplates: ["handwriting_lines", "primary_lines", "wide_lines"],
        tools: [...WRITE_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["word"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: true,
    },
    sentence_writing: {
        mode: "sentence_writing",
        displayName: "Sentence Writing",
        i18nKey: "scratchPad.modes.sentenceWriting",
        subjects: ["ela", "world_languages", "speech"],
        tutors: ["sage", "lingua", "echo"],
        canvasTemplate: "primary_lines",
        allowedTemplates: ["primary_lines", "wide_lines", "handwriting_lines"],
        tools: [...WRITE_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["sentence_ocr"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: true,
    },
    paragraph_writing: {
        mode: "paragraph_writing",
        displayName: "Paragraph Writing",
        i18nKey: "scratchPad.modes.paragraphWriting",
        subjects: ["ela", "world_languages"],
        tutors: ["sage", "lingua"],
        minAgeTier: "3_5",
        canvasTemplate: "wide_lines",
        allowedTemplates: ["wide_lines", "primary_lines", "blank"],
        tools: [...WRITE_TOOLS, "highlighter"],
        recognitionEnabled: true,
        recognitionTypes: ["sentence_ocr"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, "photo_upload"],
        handwritingPractice: false,
    },
    essay_planning: {
        mode: "essay_planning",
        displayName: "Essay Planning",
        i18nKey: "scratchPad.modes.essayPlanning",
        subjects: ["ela"],
        tutors: ["sage"],
        minAgeTier: "6_8",
        canvasTemplate: "essay_outline",
        allowedTemplates: ["essay_outline", "story_map", "wide_lines", "blank"],
        tools: [...FULL_TOOLS],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, "drag_and_drop"],
        handwritingPractice: false,
    },
    math_scratch: {
        mode: "math_scratch",
        displayName: "Math Scratch Work",
        i18nKey: "scratchPad.modes.mathScratch",
        subjects: ["math", "stem"],
        tutors: ["nova", "forge"],
        canvasTemplate: "blank",
        allowedTemplates: ["blank", "math_grid", "number_line", "fraction_bar"],
        tools: [...DRAW_TOOLS, "text_label", "zoom_pan"],
        recognitionEnabled: true,
        recognitionTypes: ["math_expression", "number"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: false,
    },
    math_grid: {
        mode: "math_grid",
        displayName: "Grid Math",
        i18nKey: "scratchPad.modes.mathGrid",
        subjects: ["math"],
        tutors: ["nova"],
        canvasTemplate: "math_grid",
        allowedTemplates: ["math_grid", "blank"],
        tools: [...WRITE_TOOLS, "zoom_pan"],
        recognitionEnabled: true,
        recognitionTypes: ["math_expression", "number"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, ...CONFIRM_FALLBACKS],
        handwritingPractice: false,
    },
    geometry: {
        mode: "geometry",
        displayName: "Geometry Drawing",
        i18nKey: "scratchPad.modes.geometry",
        subjects: ["math", "stem"],
        tutors: ["nova", "forge"],
        minAgeTier: "3_5",
        canvasTemplate: "geometry_grid",
        allowedTemplates: ["geometry_grid", "math_grid", "blank"],
        tools: [...DIAGRAM_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["shape", "geometry_object"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text"],
        handwritingPractice: false,
    },
    graphing: {
        mode: "graphing",
        displayName: "Graphing",
        i18nKey: "scratchPad.modes.graphing",
        subjects: ["math", "science", "stem"],
        tutors: ["nova", "spark", "forge"],
        minAgeTier: "3_5",
        canvasTemplate: "coordinate_plane",
        allowedTemplates: ["coordinate_plane", "math_grid", "number_line"],
        tools: [...DIAGRAM_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["graph_point"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text"],
        handwritingPractice: false,
    },
    science_diagram: {
        mode: "science_diagram",
        displayName: "Science Diagram",
        i18nKey: "scratchPad.modes.scienceDiagram",
        subjects: ["science", "stem"],
        tutors: ["spark", "forge"],
        canvasTemplate: "science_diagram_blank",
        allowedTemplates: ["science_diagram_blank", "labeling_diagram", "blank"],
        tools: [...DIAGRAM_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["diagram_label", "free_drawing_classification"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text", "photo_upload"],
        handwritingPractice: false,
    },
    labeling: {
        mode: "labeling",
        displayName: "Labeling",
        i18nKey: "scratchPad.modes.labeling",
        subjects: ["science", "geography", "social_studies", "ela", "pe_health", "stem", "coding"],
        tutors: ["spark", "atlas", "chrono", "sage", "vigor", "forge", "pixel"],
        canvasTemplate: "labeling_diagram",
        allowedTemplates: ["labeling_diagram", "map", "science_diagram_blank"],
        tools: ["text_label", "pen", "eraser", "undo", "redo", "clear", "zoom_pan"],
        recognitionEnabled: true,
        recognitionTypes: ["diagram_label"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text", "aac_response"],
        handwritingPractice: false,
    },
    timeline: {
        mode: "timeline",
        displayName: "Timeline",
        i18nKey: "scratchPad.modes.timeline",
        subjects: ["social_studies", "ela", "music"],
        tutors: ["chrono", "sage", "cadence"],
        canvasTemplate: "timeline",
        allowedTemplates: ["timeline", "blank"],
        tools: [...DIAGRAM_TOOLS],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text"],
        handwritingPractice: false,
    },
    map_annotation: {
        mode: "map_annotation",
        displayName: "Map Annotation",
        i18nKey: "scratchPad.modes.mapAnnotation",
        subjects: ["geography", "social_studies"],
        tutors: ["atlas", "chrono"],
        canvasTemplate: "map",
        allowedTemplates: ["map", "labeling_diagram", "blank"],
        tools: [...DIAGRAM_TOOLS],
        recognitionEnabled: true,
        recognitionTypes: ["diagram_label"],
        defaultRecognitionPolicy: "assistive",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text"],
        handwritingPractice: false,
    },
    music_notation: {
        mode: "music_notation",
        displayName: "Music & Rhythm",
        i18nKey: "scratchPad.modes.musicNotation",
        subjects: ["music", "creative_arts"],
        tutors: ["cadence", "muse"],
        canvasTemplate: "music_staff",
        allowedTemplates: ["music_staff", "blank"],
        tools: [...DRAW_TOOLS, "shape", "zoom_pan"],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "keyboard_text"],
        handwritingPractice: false,
    },
    coding_pseudocode: {
        mode: "coding_pseudocode",
        displayName: "Pseudocode & Flowcharts",
        i18nKey: "scratchPad.modes.codingPseudocode",
        subjects: ["coding", "stem", "life_skills"],
        tutors: ["pixel", "forge", "compass"],
        minAgeTier: "3_5",
        canvasTemplate: "flowchart",
        allowedTemplates: ["flowchart", "blank", "wide_lines"],
        tools: [...FULL_TOOLS],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, "drag_and_drop"],
        handwritingPractice: false,
    },
    life_skills_sequence: {
        mode: "life_skills_sequence",
        displayName: "Routine & Sequence",
        i18nKey: "scratchPad.modes.lifeSkillsSequence",
        subjects: ["life_skills", "sel", "pe_health"],
        tutors: ["compass", "harmony", "vigor"],
        canvasTemplate: "routine_sequence",
        allowedTemplates: ["routine_sequence", "story_map", "blank"],
        tools: ["pen", "marker", "text_label", "eraser", "undo", "redo", "clear"],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...PLACEMENT_FALLBACKS, "aac_response", "keyboard_text"],
        handwritingPractice: false,
    },
    reflection_journal: {
        mode: "reflection_journal",
        displayName: "Reflection Journal",
        i18nKey: "scratchPad.modes.reflectionJournal",
        subjects: ["sel", "life_skills", "ela", "pe_health", "creative_arts", "speech", "music"],
        tutors: ["harmony", "compass", "sage", "vigor", "muse", "echo", "cadence"],
        canvasTemplate: "wide_lines",
        allowedTemplates: ["wide_lines", "blank", "primary_lines"],
        tools: [...FULL_TOOLS],
        recognitionEnabled: false,
        recognitionTypes: [],
        defaultRecognitionPolicy: "none",
        accessibilityAlternatives: [...KEYBOARD_FALLBACKS, "drag_and_drop"],
        handwritingPractice: false,
    },
};
export const ALL_SCRATCH_PAD_MODES = Object.keys(SCRATCH_PAD_MODES);
export function getModeDefinition(mode) {
    const def = SCRATCH_PAD_MODES[mode];
    if (!def)
        throw new Error(`Unknown scratch pad mode: ${mode}`);
    return def;
}
export function modesForTutor(tutorKey) {
    return Object.values(SCRATCH_PAD_MODES).filter((d) => d.tutors.includes(tutorKey));
}
export function modesForSubject(subjectId) {
    return Object.values(SCRATCH_PAD_MODES).filter((d) => d.subjects.includes(subjectId));
}
const AGE_TIER_ORDER = { K_2: 0, "3_5": 1, "6_8": 2, "9_12": 3 };
export function modeAvailableForAgeTier(def, ageTier) {
    const tier = AGE_TIER_ORDER[ageTier];
    if (tier == null)
        return true;
    if (def.minAgeTier && tier < AGE_TIER_ORDER[def.minAgeTier])
        return false;
    if (def.maxAgeTier && tier > AGE_TIER_ORDER[def.maxAgeTier])
        return false;
    return true;
}
/** Structural validation — run by unit tests and the coverage gate. */
export function validateModeRegistry() {
    const issues = [];
    for (const def of Object.values(SCRATCH_PAD_MODES)) {
        if (def.accessibilityAlternatives.length === 0) {
            issues.push({ mode: def.mode, code: "no_alternative", detail: "canvas-only mode" });
        }
        if (!def.allowedTemplates.includes(def.canvasTemplate)) {
            issues.push({
                mode: def.mode,
                code: "default_template_not_allowed",
                detail: def.canvasTemplate,
            });
        }
        if (def.tutors.length === 0) {
            issues.push({ mode: def.mode, code: "no_tutors", detail: "mode reachable by no tutor" });
        }
        if (def.recognitionEnabled && def.recognitionTypes.length === 0) {
            issues.push({ mode: def.mode, code: "recognition_without_types", detail: def.mode });
        }
        for (const subject of def.subjects) {
            if (!SUBJECT_TUTORS[subject]) {
                issues.push({ mode: def.mode, code: "unknown_subject", detail: subject });
            }
        }
    }
    // Every tutor must have at least three scratch pad use cases (coverage DoD).
    for (const tutor of ALL_TUTOR_KEYS) {
        const count = modesForTutor(tutor).length;
        if (count < 3) {
            issues.push({
                mode: "*",
                code: "tutor_undercovered",
                detail: `${tutor} has ${count} modes (<3)`,
            });
        }
    }
    return issues;
}
//# sourceMappingURL=mode-registry.js.map