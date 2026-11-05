import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — science universe expansion graph (K-8).
 *
 * New DRAFT skills for every science universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-science.json), authored
 * against data/k12-universe/science.json per
 * docs/curriculum/k12-2/CONVENTIONS.md. One file spans the whole K-8
 * wave so cross-grade prerequisites stay within one graph
 * (validateGraph rejects cross-graph references). Grades are authored
 * in ascending order.
 *
 * Registered as an EMPTY skeleton by the integrating session so the
 * per-subject authoring slices never have to edit src/index.ts;
 * the subject slice fills in the skills.
 *
 * Middle-school NGSS performance expectations sit at grade 6 in the
 * universe (band-start placement, flag band_scope_sequence_pending);
 * their skills here carry gradeBand "6" to match, and the flag is
 * carried into docs/curriculum/k12-2/sme-review-science.md.
 *
 * Cross-graph note: some skills' true prerequisites live in the
 * attested ngss-k2-physical-science / ngss-science-3-8 graphs, which
 * this graph cannot reference (validateGraph rejects cross-graph
 * prerequisites). Those skills are graph-local entry points or lean on
 * this graph's own practice skills, and each case is flagged in the
 * SME sheet.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1ScienceK8: SkillGraph = {
  id: "k12w1-science-k-8",
  title: "Science — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/science.json",
  framework: "NGSS",
  subject: "science",
  gradeBand: "K",
  status: "draft",
  skills: [
    // ---- Kindergarten ----
    // Science practices (Aivo-native scope; no framework code is invented).
    {
      id: "aivo.science.k.ask-with-question-card",
      title: "Ask a question about what you notice",
      description:
        "I can use a question card, a sign, or my words to ask about something interesting I see.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.k.ask-with-question-card"],
      evidenceStatements: [
        "During exploration of an object or event, asks a question by pointing to a question picture card, signing, or saying it",
        "Chooses between two question cards, such as 'what is it?' and 'what does it do?', to ask about a new object",
      ],
      // Deliberate K entry point: opens the science-practices strand.
      entryPoint: true,
    },
    {
      id: "aivo.science.k.record-two-features",
      title: "Look closely and record two things",
      description: "I can look at one object closely and record two things I notice about it.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.k.record-two-features"],
      evidenceStatements: [
        "After looking at an object with a hand lens, draws or places picture labels for two features the object really has",
        "Points to each recorded feature on the real object when asked to show where it is",
      ],
      // Deliberate K entry point: observing-and-recording starts here.
      entryPoint: true,
    },
    {
      id: "aivo.science.k.point-to-evidence",
      title: "Show how you know",
      description: "I can answer 'how do you know?' by showing the thing I observed.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.record-two-features"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.k.point-to-evidence"],
      evidenceStatements: [
        "When asked 'how do you know?', points to the object, picture, or drawing that shows what was observed",
        "Picks, from two or three choices, the drawing or photo that matches what the group observed",
      ],
    },
    {
      id: "aivo.science.k.measure-with-cubes",
      title: "Measure length with snap cubes",
      description: "I can line up snap cubes along an object and show how many cubes long it is.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.k.measure-with-cubes"],
      evidenceStatements: [
        "Lines up snap cubes end to end along an object with no big gaps and shows the count with cubes or a number card",
        "Uses the cube counts to show which of two objects is longer",
      ],
      // Deliberate K entry point: measuring starts here.
      entryPoint: true,
    },

    // Physical science — scope_conflict variant (adversarial review).
    // The attested ngss.K-PS2-2 (ngss-k2-physical-science) only teaches
    // changing an object's direction with a push or pull; the K-PS2-2
    // universe entry also expects analyzing test data on speed OR
    // direction against a design's intent. This draft skill carries
    // that remainder; both skills list u.science.ngss.k-ps2-2.
    {
      id: "ngss.K-PS2-2.analyze",
      title: "Did our push-or-pull plan work?",
      description:
        "I can look at what the object did in our test and decide whether our push-or-pull idea made it speed up, slow down, or turn the way we wanted.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-PS2-2" }],
      // True disciplinary prerequisite is the attested ngss.K-PS2-2
      // (cross-graph, not referenceable); the in-graph evidence practice
      // grounds the data-checking half.
      prerequisites: ["aivo.science.k.point-to-evidence"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.k-ps2-2"],
      evidenceStatements: [
        "After a test, points to, sorts, or says whether the object sped up, slowed down, or changed direction",
        "Decides with a yes/no card, sign, or words whether the push-or-pull setup did what the plan said, and shows what to change if it did not",
      ],
    },

    // Life science
    {
      id: "ngss.K-LS1-1",
      title: "What living things need",
      description:
        "I can tell or show what plants and animals, including people, need to live and grow.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-LS1-1" }],
      prerequisites: [],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.k-ls1-1"],
      evidenceStatements: [
        "Matches picture cards of plants and animals to the things they need, such as food, water, and light",
        "After watching a class plant or pet over time, points to or tells one thing it needed again and again",
        "Sorts need cards into what plants need and what animals need, showing what both groups share",
      ],
      // Deliberate K entry point: opens the life-science strand.
      entryPoint: true,
    },

    // Earth & space science
    {
      id: "ngss.K-ESS2-1",
      title: "Watch and chart the weather",
      description:
        "I can help keep a weather chart and show the kinds of weather that come back again and again.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-ESS2-1" }],
      prerequisites: [],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.k-ess2-1"],
      evidenceStatements: [
        "Adds the day's weather to a class chart by placing a sun, cloud, rain, or snow symbol",
        "Looking back over the chart, points to or names the kind of weather that happened most",
      ],
      // Deliberate K entry point: opens the earth-and-space strand.
      entryPoint: true,
    },
    {
      id: "ngss.K-ESS2-2",
      title: "Living things change their surroundings",
      description:
        "I can show how a plant or animal changes the place it lives to get what it needs.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-ESS2-2" }],
      prerequisites: ["ngss.K-LS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.k-ess2-2"],
      evidenceStatements: [
        "Matches a plant or animal to the change it makes, such as a squirrel digging holes to bury nuts or roots cracking a sidewalk",
        "Uses one observed or pictured example to argue, with words, signs, or cards, that the living thing changed its surroundings to meet a need",
      ],
    },
    {
      id: "ngss.K-ESS3-1",
      title: "Where plants and animals live",
      description: "I can use a model to match plants and animals to places that have what they need.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-ESS3-1" }],
      prerequisites: ["ngss.K-LS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.k-ess3-1"],
      evidenceStatements: [
        "Places animal and plant cards onto a habitat mat or diorama where their needs are met, such as a frog by the pond",
        "Shows why a living thing fits its place by pointing to the need the place meets",
      ],
    },
    {
      id: "ngss.K-ESS3-2",
      title: "Ask about weather warnings",
      description: "I can ask questions about how weather reports help people get ready for big storms.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-ESS3-2" }],
      prerequisites: ["ngss.K-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.k-ess3-2"],
      evidenceStatements: [
        "Asks a question about a pictured forecast or storm warning by pointing to a question card, signing, or saying it",
        "Matches a forecast picture, such as a storm warning, to a way people get ready, such as going inside or closing windows",
      ],
    },
    {
      id: "ngss.K-ESS3-3",
      title: "Care for land, water, air, and living things",
      description: "I can share a way people can harm nature less.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-ESS3-3" }],
      prerequisites: ["ngss.K-ESS2-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.k-ess3-3"],
      evidenceStatements: [
        "Picks or shows one way to lessen harm, such as recycling paper or turning off the tap, and shares it with words, signs, or pictures",
        "Sorts picture cards into actions that help nature and actions that harm it",
      ],
    },

    // Engineering in science (K-2 band PE, band-start placement at K).
    {
      id: "ngss.K-2-ETS1-1",
      title: "Find a problem to solve",
      description: "I can notice a problem and tell or show what a new tool could fix.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-2-ETS1-1" }],
      prerequisites: [],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.k-2-ets1-1", "u.science.ngss.k-2-ets1-1"],
      evidenceStatements: [
        "After observing a situation, points to, draws, or tells the problem that needs solving",
        "Asks a question through words, signs, pictures or AAC and gathers a relevant fact about the observed situation before settling on the problem",
      ],
      // Deliberate K entry point: opens the engineering-in-science strand.
      entryPoint: true,
    },
    {
      id: "ngss.K-2-ETS1-2",
      title: "Draw or build a solution shape",
      description:
        "I can draw or build a simple model that shows how my solution's shape helps it work.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-2-ETS1-2" }],
      prerequisites: ["ngss.K-2-ETS1-1"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.k-2-ets1-2", "u.science.ngss.k-2-ets1-2"],
      evidenceStatements: [
        "Sketches or builds a model of an object that could solve the given problem",
        "Points to the part of the model whose shape does the job, such as a wide base that stops tipping",
      ],
    },
    {
      id: "ngss.K-2-ETS1-3",
      title: "Compare two solutions' test results",
      description: "I can compare how two things built for the same job did in a test.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [{ framework: "NGSS", code: "K-2-ETS1-3" }],
      prerequisites: ["ngss.K-2-ETS1-2"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.k-2-ets1-3", "u.science.ngss.k-2-ets1-3"],
      evidenceStatements: [
        "After testing two built objects on the same task, uses a simple chart to show which did better on each part of the test",
        "Points to or tells one strength and one weakness of each tested object",
      ],
    },

    // ---- Grade 1 ----
    // Science practices
    {
      id: "aivo.science.1.chart-change-over-time",
      title: "Chart what changed and what stayed",
      description:
        "I can look at the same thing at two times and chart what changed and what stayed the same.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.record-two-features"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.1.chart-change-over-time"],
      evidenceStatements: [
        "Observes the same object or spot at two different times and marks what changed and what stayed the same on a two-column chart with drawings or picture labels",
        "Points to one recorded change and one stayed-the-same item when asked",
      ],
    },
    {
      id: "aivo.science.1.measure-nonstandard-units",
      title: "Measure with paper clips and check again",
      description:
        "I can measure an object with units like paper clips, record the count, and measure again to check.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.measure-with-cubes"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.1.measure-nonstandard-units"],
      evidenceStatements: [
        "Measures an object with same-size nonstandard units laid end to end and records the count",
        "Repeats the measurement and shows whether the two counts match, fixing gaps or overlaps if they do not",
      ],
    },
    {
      id: "aivo.science.1.model-a-real-thing",
      title: "Build a model of a real thing",
      description: "I can build or draw a simple model and show what each part stands for.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.record-two-features"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.1.model-a-real-thing"],
      evidenceStatements: [
        "Builds or draws a simple model of a real thing, such as a classroom map",
        "Points first to a part of the model and then to the real thing that part stands for",
      ],
    },
    {
      id: "aivo.science.1.sort-testable-questions",
      title: "Which questions can we test?",
      description:
        "I can sort questions into ones we can answer by trying or observing and ones we must look up.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.ask-with-question-card"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.1.sort-testable-questions"],
      evidenceStatements: [
        "Sorts question cards into a 'we can observe or try it' group and a 'we need a book or an adult' group",
        "Picks one testable question and shows or tells what the class could do to answer it",
      ],
    },

    // Life science
    {
      id: "ngss.1-LS1-1",
      title: "Copy nature to solve a problem",
      description:
        "I can design something that works like a plant or animal part to solve a people problem.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NGSS", code: "1-LS1-1" }],
      prerequisites: ["ngss.K-LS1-1", "ngss.K-2-ETS1-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.1-ls1-1"],
      evidenceStatements: [
        "Matches a plant or animal outer part, such as a turtle shell or a thorn, to the job it does for the living thing",
        "Designs or builds a solution that copies that part, such as a helmet shaped like a shell, and shows which part it copies",
      ],
    },
    {
      id: "ngss.1-LS1-2",
      title: "How parents help their young",
      description:
        "I can find patterns in how animal parents and their babies help the babies survive.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NGSS", code: "1-LS1-2" }],
      prerequisites: ["ngss.K-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.1-ls1-2"],
      evidenceStatements: [
        "After hearing or viewing sources about animal families, matches parent behaviors, such as feeding or calling back, to how each helps the young",
        "Shows or tells one behavior pattern seen across different animal families, such as babies signaling and parents responding",
      ],
    },
    {
      id: "ngss.1-LS3-1",
      title: "Young look like their parents, mostly",
      description:
        "I can show that young plants and animals look much like their parents but not exactly the same.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NGSS", code: "1-LS3-1" }],
      prerequisites: ["ngss.K-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.1-ls3-1"],
      evidenceStatements: [
        "Matches pictures of young plants or animals to their parents and points to one way each pair is alike",
        "Points to or names one way a young plant or animal differs from its parent, such as size or spot pattern",
      ],
    },

    // Earth & space science
    {
      id: "ngss.1-ESS1-1",
      title: "Patterns of the sun, moon, and stars",
      description: "I can describe sky patterns that repeat, like the sun rising and setting.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NGSS", code: "1-ESS1-1" }],
      prerequisites: ["ngss.K-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.1-ess1-1"],
      evidenceStatements: [
        "Uses recorded sky observations to show a repeating pattern, such as the sun up in the day and stars out at night",
        "Orders picture cards of the sun's place in the sky through a day into the pattern that repeats",
      ],
    },
    {
      id: "ngss.1-ESS1-2",
      title: "Daylight through the seasons",
      description:
        "I can use records of sunrise and sunset to show which times of year have long days and which have short ones.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [{ framework: "NGSS", code: "1-ESS1-2" }],
      prerequisites: ["ngss.1-ESS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.1-ess1-2"],
      evidenceStatements: [
        "Places or marks daylight-length records for different months on a chart and points to when days are longest and shortest",
        "Matches a season to the amount of daylight it usually brings",
      ],
    },

    // ---- Grade 2 ----
    // Science practices
    {
      id: "aivo.science.2.claim-with-one-support",
      title: "Make a claim and back it up",
      description:
        "I can say what happened in a test and point to the observation that backs me up.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.science.k.point-to-evidence"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.2.claim-with-one-support"],
      evidenceStatements: [
        "States, signs, or selects a claim about what happened in a test and points to the recorded observation or count that supports it",
        "Picks which of two recorded observations actually supports a given claim",
      ],
    },
    {
      id: "aivo.science.2.compare-model-to-real",
      title: "How good is my model?",
      description: "I can compare a model to the real thing and mark one match and one difference.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.science.1.model-a-real-thing"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.2.compare-model-to-real"],
      evidenceStatements: [
        "Marks or tells one way a model is like the real thing it represents and one way it is not",
        "Suggests or selects one change that would make the model more like the real thing",
      ],
    },
    {
      id: "aivo.science.2.keep-science-notebook",
      title: "Keep a science notebook",
      description: "I can record what I observe so a partner can understand it later.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.science.1.chart-change-over-time"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.2.keep-science-notebook"],
      evidenceStatements: [
        "Makes a notebook entry with pictures plus words or picture labels that records an investigation's observations",
        "A partner looks at the entry and correctly shows or tells what was observed",
      ],
    },
    {
      id: "aivo.science.2.measure-in-centimeters",
      title: "Measure in centimeters",
      description: "I can measure lengths in centimeters with a ruler and record them in a table.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.science.1.measure-nonstandard-units"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.2.measure-in-centimeters"],
      evidenceStatements: [
        "Measures objects in centimeters starting from the ruler's zero mark and records each value in a table",
        "Uses the table to show which measured object is longest and which is shortest",
      ],
    },

    // Life science
    {
      id: "ngss.2-LS2-1",
      title: "Do plants need light and water?",
      description:
        "I can grow matched plants, keep light or water away from one of them, and use what happens to show what every plant must have.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-LS2-1" }],
      prerequisites: ["ngss.K-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.2-ls2-1"],
      evidenceStatements: [
        "Helps set up matched plants where only light or only water differs, and predicts what will happen",
        "Records how the plants change over days and uses the results to show or tell what plants need",
      ],
    },
    {
      id: "ngss.2-LS2-2",
      title: "Act like an animal that helps plants",
      description:
        "I can build a model that spreads seeds or moves pollen the way an animal does.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-LS2-2" }],
      prerequisites: ["ngss.K-LS1-1", "aivo.science.1.model-a-real-thing"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.2-ls2-2"],
      evidenceStatements: [
        "Builds a device or model that picks up and drops seeds, or moves pretend pollen between paper flowers, the way an animal would",
        "Points to the animal behavior the model copies, such as fur carrying burrs",
      ],
    },
    {
      id: "ngss.2-LS4-1",
      title: "Who lives in each habitat?",
      description:
        "I can observe different habitats and compare how many kinds of living things each one has.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-LS4-1" }],
      prerequisites: ["ngss.K-ESS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.2-ls4-1"],
      evidenceStatements: [
        "Records the kinds of plants and animals observed in two different habitats, such as a lawn and a garden bed",
        "Compares the records to show which habitat had more kinds of living things",
      ],
    },

    // Earth & space science
    {
      id: "ngss.2-ESS1-1",
      title: "Fast and slow Earth changes",
      description:
        "I can use information from different sources to show that some Earth changes happen quickly and some take a very long time.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-ESS1-1" }],
      prerequisites: ["ngss.K-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.2-ess1-1"],
      evidenceStatements: [
        "Sorts pictured Earth events, such as a volcano erupting, an earthquake, and a canyon forming, into fast and slow groups",
        "Uses information from one source to support where an event was sorted",
      ],
    },
    {
      id: "ngss.2-ESS2-1",
      title: "Slow down wind and water",
      description:
        "I can compare different designs that stop wind or water from carrying land away.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-ESS2-1" }],
      prerequisites: ["ngss.2-ESS1-1", "ngss.K-2-ETS1-3"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.2-ess2-1"],
      evidenceStatements: [
        "Tests or reviews two designs, such as a barrier and planted grass, against poured water or fanned air on a sand tray",
        "Shows or tells which design held the land better and gives one reason from the test",
      ],
    },
    {
      id: "ngss.2-ESS2-2",
      title: "Map land and water",
      description:
        "I can make a map or model of an area that shows its hills, flat places, and water.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-ESS2-2" }],
      prerequisites: ["aivo.science.1.model-a-real-thing"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.2-ess2-2"],
      evidenceStatements: [
        "Builds or draws a map of a real or given area with its landforms and bodies of water shown",
        "Points on the map to a named landform or kind of water body, such as a hill, lake, or river",
      ],
    },
    {
      id: "ngss.2-ESS2-3",
      title: "Where Earth's water is",
      description: "I can find out where water is found on Earth and show it as liquid or solid.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [{ framework: "NGSS", code: "2-ESS2-3" }],
      prerequisites: ["ngss.2-ESS2-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.2-ess2-3"],
      evidenceStatements: [
        "Marks on a map or globe places where water is found, including oceans, lakes, rivers, and ice",
        "Sorts pictures of Earth's water, such as glaciers and lakes, into solid and liquid groups",
      ],
    },

    // ---- Grade 3 ----
    // Science practices
    {
      id: "aivo.science.3.claim-because-evidence",
      title: "Say it with 'because'",
      description:
        "I can make a claim about an investigation and add 'because' with the data that supports it.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.science.2.claim-with-one-support"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.3.claim-because-evidence"],
      evidenceStatements: [
        "Writes or states a claim about an investigation using 'because', citing one piece of recorded data as the evidence",
        "Picks, from a data table, the row or value that best supports a given claim",
      ],
    },
    {
      id: "aivo.science.3.frame-testable-question",
      title: "Turn a wondering into a test",
      description:
        "I can turn my wondering into a question that names what to change and what to watch.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.science.1.sort-testable-questions"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.3.frame-testable-question"],
      evidenceStatements: [
        "Restates a wondering as a testable question that names the one thing to change and the one thing to observe",
        "Sorts proposed questions by whether they name something changeable and something observable",
      ],
    },
    {
      id: "aivo.science.3.graph-collected-data",
      title: "Table it, then graph it",
      description:
        "I can record repeated measurements in a table and turn them into a bar graph.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.science.2.measure-in-centimeters"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.3.graph-collected-data"],
      evidenceStatements: [
        "Collects repeated measurements into a labeled data table",
        "Builds a bar graph from the table with labeled axes and bars that match the recorded values",
      ],
    },
    {
      id: "aivo.science.3.predict-with-model",
      title: "Predict with a model, then check",
      description:
        "I can use a model to predict what will happen, then test it and mark whether I was right.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.science.2.compare-model-to-real"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.3.predict-with-model"],
      evidenceStatements: [
        "Uses a diagram or physical model to make a prediction about what happens next",
        "Runs the test or observation and marks whether the prediction held, with one sentence or selection about why",
      ],
    },

    // Physical science
    {
      id: "ngss.3-PS2-2",
      title: "Motion you can count on",
      description:
        "I can observe a repeating motion, find its pattern, and use it to say what happens next.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-PS2-2" }],
      // True disciplinary prerequisite (ngss.3-PS2-1, balanced and
      // unbalanced forces) lives in the attested ngss-science-3-8 graph;
      // in-graph the skill leans on the predict-with-model practice it
      // exercises. Flagged in the SME sheet.
      prerequisites: ["aivo.science.3.predict-with-model"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.3-ps2-2"],
      evidenceStatements: [
        "Observes or measures a repeating motion, such as a swing or a bouncing ball, and records its pattern",
        "Uses the recorded pattern to predict the object's next motion and checks the prediction",
      ],
    },
    {
      id: "ngss.3-PS2-3",
      title: "Ask how magnets and static act at a distance",
      description:
        "I can ask cause-and-effect questions about magnets or static electricity working without touching.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-PS2-3" }],
      prerequisites: ["aivo.science.3.frame-testable-question"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.3-ps2-3"],
      evidenceStatements: [
        "After exploring magnets or statically charged objects, writes or states a cause-and-effect question about two objects interacting without touching",
        "Sorts the group's questions by whether an investigation with the available materials could answer them",
      ],
    },
    {
      id: "ngss.3-PS2-4",
      title: "A problem magnets could solve",
      description: "I can define a simple problem that magnets could help solve.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-PS2-4" }],
      prerequisites: ["ngss.3-PS2-3", "ngss.3-5-ETS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.3-ps2-4"],
      evidenceStatements: [
        "States a problem, such as keeping a cabinet door shut, and explains how a magnet's properties could solve it",
        "Lists at least one success criterion the magnetic solution would need to meet",
      ],
    },

    // Life science
    {
      id: "ngss.3-LS2-1",
      title: "Why animals form groups",
      description: "I can argue with evidence that living in groups helps some animals survive.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS2-1" }],
      prerequisites: ["ngss.1-LS1-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls2-1"],
      evidenceStatements: [
        "States a claim that group living helps a named animal, supported by evidence such as shared defense, hunting together, or raising young",
        "Matches examples of group behavior, such as a bee hive or a wolf pack, to the survival help each provides",
      ],
    },
    {
      id: "ngss.3-LS3-1",
      title: "Traits run in families",
      description:
        "I can use data to show that offspring inherit traits from parents and that individuals still vary.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS3-1" }],
      prerequisites: ["ngss.1-LS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls3-1"],
      evidenceStatements: [
        "Uses trait data, such as flower color or coat pattern, to show offspring resembling their parents",
        "Points out variation in one trait among siblings or members of the same group in the data",
      ],
    },
    {
      id: "ngss.3-LS3-2",
      title: "The environment shapes traits",
      description:
        "I can use evidence to show that surroundings can change the traits an organism ends up with.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS3-2" }],
      prerequisites: ["ngss.3-LS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls3-2"],
      evidenceStatements: [
        "Matches cases, such as a well-watered versus dry plant or a well-fed versus underfed animal, to the environmental cause of the trait difference",
        "Uses one case's evidence to explain that the trait change came from the environment rather than from inheritance",
      ],
    },
    {
      id: "ngss.3-LS4-1",
      title: "What fossils tell us",
      description:
        "I can study fossils and the rocks around them for clues about long-ago living things and their homes.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS4-1" }],
      prerequisites: ["ngss.2-LS4-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls4-1"],
      evidenceStatements: [
        "Examines fossil pictures or casts and records what kind of organism each one was",
        "Uses fossil evidence, such as a fish fossil found in a desert, to infer what the environment was like long ago",
      ],
    },
    {
      id: "ngss.3-LS4-2",
      title: "Small differences, big advantages",
      description:
        "I can explain how a trait difference can help one individual survive or reproduce better than another.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS4-2" }],
      prerequisites: ["ngss.3-LS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls4-2"],
      evidenceStatements: [
        "Given two individuals of one species with different versions of a trait, such as thicker thorns, explains which is more likely to survive a named pressure and why",
        "Cites evidence from a card set or data table when making the comparison",
      ],
    },
    {
      id: "ngss.3-LS4-3",
      title: "Who survives where?",
      description:
        "I can argue from evidence that a habitat suits some organisms well, some poorly, and some not at all.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS4-3" }],
      prerequisites: ["ngss.2-LS4-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls4-3"],
      evidenceStatements: [
        "Sorts organisms into thrive, struggle, and cannot-survive groups for a described habitat and defends each placement with a need-based reason",
        "Uses evidence about one organism's needs to argue why it cannot survive in a named habitat",
      ],
    },
    {
      id: "ngss.3-LS4-4",
      title: "When a habitat changes",
      description: "I can weigh a plan for helping living things when their environment changes.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-LS4-4" }],
      prerequisites: ["ngss.3-LS4-3", "ngss.3-5-ETS1-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.3-ls4-4"],
      evidenceStatements: [
        "Describes a given environmental change, such as a drained pond or a cleared field, and which organisms it affects",
        "Judges a proposed solution, such as a wildlife corridor, by how well it helps the affected organisms, citing evidence",
      ],
    },

    // Earth & space science
    {
      id: "ngss.3-ESS2-1",
      title: "Season-by-season weather data",
      description:
        "I can organize weather records into tables and graphs that show what a season is usually like.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-ESS2-1" }],
      prerequisites: ["ngss.K-ESS2-1", "aivo.science.3.graph-collected-data"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.3-ess2-1"],
      evidenceStatements: [
        "Enters weather measurements, such as temperature or rainfall, into a table organized by season",
        "Makes a graph from the table and uses it to state, write, or select the conditions typical for a named season",
      ],
    },
    {
      id: "ngss.3-ESS2-2",
      title: "Climates around the world",
      description:
        "I can use maps and texts to describe how climate differs from one world region to another.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-ESS2-2" }],
      prerequisites: ["ngss.3-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.3-ess2-2"],
      evidenceStatements: [
        "Gathers climate facts for two or more world regions from maps, tables, or texts",
        "Describes how the regions' typical temperature and precipitation differ, citing the source used",
      ],
    },
    {
      id: "ngss.3-ESS3-1",
      title: "Does this hazard plan hold up?",
      description:
        "I can make a claim about how well a design reduces damage from a weather hazard and support it.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-ESS3-1" }],
      prerequisites: ["ngss.3-ESS2-1", "aivo.science.3.claim-because-evidence"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.3-ess3-1"],
      evidenceStatements: [
        "Makes a claim about the merit of a design, such as a lightning rod or a levee, that reduces a weather-related hazard's impact",
        "Supports the claim with at least one piece of evidence about how the design works",
      ],
    },

    // Engineering in science (3-5 band PE, band-start placement at 3).
    {
      id: "ngss.3-5-ETS1-1",
      title: "Define a problem with criteria and limits",
      description:
        "I can describe a design problem and list what counts as success and what limits I must work within.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-5-ETS1-1" }],
      prerequisites: ["ngss.K-2-ETS1-1"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.3-5-ets1-1", "u.science.ngss.3-5-ets1-1"],
      evidenceStatements: [
        "States a design problem from a given need or want and lists at least two success criteria",
        "Names the limits on the design, such as allowed materials, time, or cost",
      ],
    },
    {
      id: "ngss.3-5-ETS1-2",
      title: "Compare possible solutions fairly",
      description:
        "I can come up with several solutions and judge each one against the same criteria and limits.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-5-ETS1-2" }],
      prerequisites: ["ngss.3-5-ETS1-1"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.3-5-ets1-2", "u.science.ngss.3-5-ets1-2"],
      evidenceStatements: [
        "Generates at least two different solutions to the same problem",
        "Scores or ranks each solution against the shared criteria and constraints and shows the comparison",
      ],
    },
    {
      id: "ngss.3-5-ETS1-3",
      title: "Test a model to find weak points",
      description:
        "I can run fair tests on a model and use the failures to find what to improve.",
      subject: "science",
      gradeBand: "3",
      frameworkRefs: [{ framework: "NGSS", code: "3-5-ETS1-3" }],
      prerequisites: ["ngss.3-5-ETS1-2", "aivo.science.3.frame-testable-question"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.3-5-ets1-3", "u.science.ngss.3-5-ets1-3"],
      evidenceStatements: [
        "Plans a fair test of a prototype, changing one variable at a time",
        "Records where the model performed poorly or failed and names one improvement the results point to",
      ],
    },

    // ---- Grade 4 ----
    // Science practices
    {
      id: "aivo.science.4.choose-tools-and-units",
      title: "Pick the right tool and unit",
      description:
        "I can choose the right tool and unit to measure something and record the value with its unit.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.science.2.measure-in-centimeters"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.4.choose-tools-and-units"],
      evidenceStatements: [
        "Chooses the right tool and unit to measure mass, volume, length, or temperature for a given task",
        "Records each measurement with its unit and explains or shows why the chosen tool fit the job",
      ],
    },
    {
      id: "aivo.science.4.plan-a-fair-test",
      title: "Keep it fair: one change at a time",
      description:
        "I can plan a test that changes just one thing and keeps everything else the same.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.science.3.frame-testable-question"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.4.plan-a-fair-test"],
      evidenceStatements: [
        "Plans an investigation naming the one variable to change and listing the conditions kept the same",
        "Spots the unfairness in a flawed plan, such as two things changing at once, and fixes it",
      ],
    },
    {
      id: "aivo.science.4.revise-a-model",
      title: "Make the model better",
      description:
        "I can change my model after new observations and explain what I changed and why.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.science.3.predict-with-model"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.4.revise-a-model"],
      evidenceStatements: [
        "Revises a drawn model after making new observations",
        "Labels or tells what changed in the model and the observation that caused the change",
      ],
    },
    {
      id: "aivo.science.4.weigh-a-classmates-claim",
      title: "Does the data back that claim?",
      description:
        "I can check whether the numbers in a data table really support someone else's claim.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.science.3.claim-because-evidence"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.4.weigh-a-classmates-claim"],
      evidenceStatements: [
        "Explains how specific values in a data table support or fail to support a classmate's claim",
        "Suggests what extra data would settle the claim when the table is not enough",
      ],
    },

    // Physical science
    {
      id: "ngss.4-PS3-2",
      title: "Energy on the move",
      description:
        "I can show with my own observations that energy travels: a sound, a light beam, something warm, or an electric current can each make something happen far from where it started.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS3-2" }],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps3-2"],
      evidenceStatements: [
        "Records observations from stations where sound, light, heat, or an electric circuit makes something happen at a distance",
        "Uses two of the recorded observations as evidence that energy moved from one place to another",
      ],
      // Graph-local entry point: the true prerequisites (ngss.4-PS3-1,
      // speed and energy, and the 1-PS4 light/sound skills) live in the
      // attested ngss-science-3-8 and ngss-k2-physical-science graphs,
      // which cannot be referenced cross-graph.
      entryPoint: true,
    },
    {
      id: "ngss.4-PS3-3",
      title: "What happens when things collide?",
      description:
        "I can ask questions and predict how energy changes when two objects crash together.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS3-3" }],
      prerequisites: ["ngss.4-PS3-2"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps3-3"],
      evidenceStatements: [
        "Asks a question and makes a prediction about what will change when two objects collide, such as marbles or carts",
        "After the collision, describes where the energy appears to have gone — into motion, sound, heat, or shape change",
      ],
    },
    {
      id: "ngss.4-PS3-4",
      title: "Build an energy changer",
      description: "I can design and test a device that changes energy from one form to another.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS3-4" }],
      prerequisites: ["ngss.4-PS3-2", "ngss.3-5-ETS1-3"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps3-4"],
      evidenceStatements: [
        "Builds and tests a device that converts energy, such as a rubber-band car or a simple circuit lighting a bulb",
        "Names the energy form going in and the form coming out, and improves the device after a test",
      ],
    },
    {
      id: "ngss.4-PS4-1",
      title: "Model a wave",
      description:
        "I can model waves to show their height and spacing and how they make things move.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS4-1" }],
      // True disciplinary prerequisite (ngss.1-PS4-1, vibrations and
      // sound) is attested in ngss-k2-physical-science; in-graph the
      // skill leans on the model-revision practice it exercises.
      prerequisites: ["aivo.science.4.revise-a-model"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps4-1"],
      evidenceStatements: [
        "Builds a wave model with a rope, spring, or water tray and points out amplitude (height) and wavelength (spacing)",
        "Uses the model to show that waves can make a floating object move or bob in place",
      ],
    },
    {
      id: "ngss.4-PS4-2",
      title: "How light lets us see",
      description:
        "I can model how light bounces off things and enters our eyes so we see them.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS4-2" }],
      // True disciplinary prerequisite (ngss.1-PS4-2, light needed to
      // see) is attested in ngss-k2-physical-science; in-graph the
      // skill leans on the model-revision practice it exercises.
      prerequisites: ["aivo.science.4.revise-a-model"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps4-2"],
      evidenceStatements: [
        "Draws or builds a model tracing light from a source, off an object, and into the eye",
        "Uses the model to explain why the object cannot be seen when the light path is blocked or absent",
      ],
    },
    {
      id: "ngss.4-PS4-3",
      title: "Send a message in code",
      description:
        "I can design ways to send information using patterns and compare which design works best.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-PS4-3" }],
      prerequisites: ["ngss.4-PS4-1", "ngss.3-5-ETS1-2"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.4-ps4-3"],
      evidenceStatements: [
        "Designs a way to send a short message using a pattern, such as light flashes, drum beats, or symbols",
        "Compares two pattern solutions against the same criteria, such as speed and accuracy, and picks one with reasons",
      ],
    },

    // Life science
    {
      id: "ngss.4-LS1-1",
      title: "Body parts with jobs",
      description:
        "I can argue that the inside and outside parts of plants and animals have jobs that help them live.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-LS1-1" }],
      prerequisites: ["ngss.1-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.4-ls1-1"],
      evidenceStatements: [
        "Matches structures, such as thorns, heart, roots, or wings, to the survival, growth, behavior, or reproduction job each does",
        "States a claim about one structure's job and supports it with observed or researched evidence",
      ],
    },
    {
      id: "ngss.4-LS1-2",
      title: "Sense, think, react",
      description:
        "I can model how information from the senses travels to the brain and leads to an action.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-LS1-2" }],
      prerequisites: ["ngss.4-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.4-ls1-2"],
      evidenceStatements: [
        "Builds or completes a model tracing a stimulus from a sense organ to the brain to a response, such as pulling a hand from heat",
        "Uses the model to compare two responses, such as an instant reaction and a remembered choice",
      ],
    },

    // Earth & space science
    {
      id: "ngss.4-ESS1-1",
      title: "Read the rock layers",
      description:
        "I can use rock layers and the fossils in them to explain how a landscape changed over time.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS1-1" }],
      prerequisites: ["ngss.3-LS4-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess1-1"],
      evidenceStatements: [
        "Puts rock-layer cards or diagrams in order from oldest to newest and tells how they show change over time",
        "Uses a fossil found in a layer, such as a shell high in a canyon wall, as evidence for how the place once looked",
      ],
    },
    // scope_conflict variant (adversarial review): the attested
    // ngss.4-ESS2-1 (ngss-science-3-8) only teaches weathering; the
    // 4-ESS2-1 universe entry also expects measuring the rate of
    // erosion by water, ice, wind, or vegetation. This draft skill
    // carries that remainder; both skills list u.science.ngss.4-ess2-1.
    {
      id: "ngss.4-ESS2-1.erosion",
      title: "How fast does erosion move the land?",
      description:
        "I can measure how quickly water, ice, wind, or growing plants pick up earth materials and carry them somewhere new.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS2-1" }],
      prerequisites: ["ngss.2-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess2-1"],
      evidenceStatements: [
        "Runs a tray or stream-table test and records how moving water, ice, wind, or plant roots carried loose material away",
        "Measures or compares how much material moved under different conditions, such as faster water or a steeper slope, and matches each rate difference to its cause",
      ],
    },
    {
      id: "ngss.4-ESS2-2",
      title: "Patterns on Earth maps",
      description:
        "I can read maps to find patterns in where mountains, volcanoes, earthquakes, and oceans are.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS2-2" }],
      prerequisites: ["ngss.2-ESS2-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess2-2"],
      evidenceStatements: [
        "Marks or traces on a map where mountain ranges, volcanoes, earthquake zones, or ocean trenches cluster",
        "Describes one pattern the map shows, such as volcanoes ringing an ocean",
      ],
    },
    {
      id: "ngss.4-ESS3-1",
      title: "Where our energy comes from",
      description:
        "I can gather information on how people get energy from nature and how using it affects the environment.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS3-1" }],
      prerequisites: ["ngss.4-PS3-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess3-1"],
      evidenceStatements: [
        "Builds a chart from research showing energy sources, whether each is renewable, and one environmental effect of using it",
        "Cites the sources used and compares two energy sources on one environmental effect",
      ],
    },
    {
      id: "ngss.4-ESS3-2",
      title: "Plan for Earth's hazards",
      description:
        "I can come up with ways to protect people from earthquakes, floods, or volcanoes and compare them.",
      subject: "science",
      gradeBand: "4",
      frameworkRefs: [{ framework: "NGSS", code: "4-ESS3-2" }],
      prerequisites: ["ngss.3-ESS3-1", "ngss.3-5-ETS1-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.4-ess3-2"],
      evidenceStatements: [
        "Generates at least two solutions that reduce a chosen natural hazard's impact on people",
        "Compares the solutions against shared criteria, such as cost and protection, and shows the comparison",
      ],
    },

    // ---- Grade 5 ----
    // Science practices
    {
      id: "aivo.science.5.average-repeated-trials",
      title: "Average your trials",
      description:
        "I can average repeated trials to even out small differences and graph the averages.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.science.4.choose-tools-and-units"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.5.average-repeated-trials"],
      evidenceStatements: [
        "Computes the average of repeated trial measurements for each condition",
        "Plots the averages on a graph and tells why averaging beats trusting a single trial",
      ],
    },
    {
      id: "aivo.science.5.claim-evidence-reasoning",
      title: "Claim, evidence, reasoning",
      description:
        "I can write a paragraph that states a claim, gives my data as evidence, and links them with a science idea.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.science.4.weigh-a-classmates-claim"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.5.claim-evidence-reasoning"],
      evidenceStatements: [
        "Writes a claim-evidence-reasoning paragraph where the reasoning names the science idea connecting the data to the claim",
        "Identifies the claim, the evidence, and the reasoning parts in a peer's or model paragraph",
      ],
    },
    {
      id: "aivo.science.5.model-unseen-process",
      title: "Model what you cannot watch",
      description:
        "I can draw or build a picture of something nature does out of sight, like water traveling between sky and ground, and follow one bit of it the whole way around.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.science.4.revise-a-model"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.5.model-unseen-process"],
      evidenceStatements: [
        "Creates a labeled model of a process that cannot be watched directly, such as water cycling",
        "Traces one complete path through the model, naming each step in order",
      ],
    },
    {
      id: "aivo.science.5.name-the-variables",
      title: "Name the variables",
      description:
        "I can name the variable I change, the one I measure, and what I keep constant.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.science.4.plan-a-fair-test"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.5.name-the-variables"],
      evidenceStatements: [
        "Labels the independent (changed) and dependent (measured) variables in a planned investigation",
        "Lists the conditions held constant and tells why one of them matters",
      ],
    },

    // Physical science
    {
      id: "ngss.5-PS1-2",
      title: "Weight doesn't vanish",
      description:
        "I can measure to show that total weight stays the same when stuff melts, dissolves, or is mixed.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS1-2" }],
      // True disciplinary prerequisite (ngss.5-PS1-1, particle model)
      // is attested in ngss-science-3-8; in-graph the skill leans on
      // the measurement practice it exercises.
      prerequisites: ["aivo.science.5.average-repeated-trials"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps1-2"],
      evidenceStatements: [
        "Weighs materials before and after a change such as melting ice or dissolving sugar, keeping everything in the container",
        "Tables or graphs the before-and-after weights and states that the total stayed the same whatever the change",
      ],
    },
    {
      id: "ngss.5-PS1-3",
      title: "Identify the mystery material",
      description: "I can use measured properties to figure out which material something is.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS1-3" }],
      prerequisites: ["aivo.science.4.choose-tools-and-units"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps1-3"],
      evidenceStatements: [
        "Measures or observes properties such as hardness, color, solubility, or response to a magnet for unknown samples",
        "Matches each sample to a known material using at least two recorded properties",
      ],
    },
    {
      id: "ngss.5-PS1-4",
      title: "Did mixing make something new?",
      description:
        "I can test whether mixing two substances makes a new substance or just a mixture.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS1-4" }],
      prerequisites: ["ngss.5-PS1-3", "aivo.science.5.name-the-variables"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps1-4"],
      evidenceStatements: [
        "Mixes pairs of substances, such as baking soda and vinegar or sand and water, and records what happens",
        "Uses signs such as fizzing, color change, or temperature change to sort the mixes into new-substance and no-new-substance groups",
      ],
    },
    {
      id: "ngss.5-PS2-1",
      title: "Gravity pulls toward Earth's center",
      description:
        "I can argue with evidence that Earth's gravity pulls objects toward the planet, which we call down.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS2-1" }],
      prerequisites: ["aivo.science.5.claim-evidence-reasoning"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps2-1"],
      evidenceStatements: [
        "States the claim that dropped objects everywhere on Earth fall toward its center and supports it with observations or a globe model",
        "Uses the globe model to show why 'down' points in different directions for people on opposite sides of Earth",
      ],
    },
    {
      id: "ngss.5-PS3-1",
      title: "Sunlight on your plate",
      description:
        "I can use a model to show that the energy in food started as sunlight captured by plants.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-PS3-1" }],
      prerequisites: ["ngss.5-LS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.5-ps3-1"],
      evidenceStatements: [
        "Builds or completes a diagram tracing energy from the sun, to plants, to an animal's food, to body warmth and motion",
        "Uses the diagram to answer where the energy in a named food originally came from",
      ],
    },

    // Life science
    {
      id: "ngss.5-LS1-1",
      title: "What plants are made from",
      description:
        "I can argue from evidence that plants build their bodies mostly from air and water, not soil.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-LS1-1" }],
      prerequisites: ["ngss.2-LS2-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.5-ls1-1"],
      evidenceStatements: [
        "Uses evidence, such as a seedling grown in water alone or a potted plant gaining weight while the soil's weight barely changes, to support the claim that plant material comes chiefly from air and water",
        "Answers the challenge 'doesn't it all come from soil?' by pointing to the recorded evidence",
      ],
    },
    {
      id: "ngss.5-LS2-1",
      title: "Matter moves through the food web",
      description:
        "I can model how matter cycles among plants, animals, decomposers, and the environment.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-LS2-1" }],
      prerequisites: ["ngss.5-LS1-1", "aivo.science.5.model-unseen-process"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.5-ls2-1"],
      evidenceStatements: [
        "Builds a food-web model that includes plants, animals, decomposers, air, water, and soil, with arrows showing matter moving",
        "Traces matter from a dead organism through decomposers back into soil, air, or water on the model",
      ],
    },

    // Earth & space science
    {
      id: "ngss.5-ESS1-2",
      title: "Graph the sky's patterns",
      description:
        "I can graph sky data to reveal daily and seasonal patterns of shadows, day length, and stars.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-ESS1-2" }],
      prerequisites: ["ngss.1-ESS1-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.5-ess1-2"],
      evidenceStatements: [
        "Graphs recorded data on shadow length or direction through a day and points out the pattern",
        "Uses graphed or charted data to describe one seasonal pattern, such as different constellations appearing or day length changing",
      ],
    },
    {
      id: "ngss.5-ESS2-1",
      title: "Earth's systems talk to each other",
      description:
        "I can model one example of Earth's air, water, land, and living things affecting one another.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-ESS2-1" }],
      prerequisites: ["ngss.3-ESS2-2", "aivo.science.5.model-unseen-process"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.5-ess2-1"],
      evidenceStatements: [
        "Models one interaction between two Earth systems, such as rain carving land or forests adding moisture to the air",
        "Labels which spheres — geosphere, hydrosphere, atmosphere, biosphere — the model's parts belong to",
      ],
    },
    {
      id: "ngss.5-ESS2-2",
      title: "Earth's water budget",
      description:
        "I can graph how much of Earth's water is salty and how little is fresh, and where each kind is.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-ESS2-2" }],
      prerequisites: ["ngss.2-ESS2-3"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.5-ess2-2"],
      evidenceStatements: [
        "Builds a graph or proportional model of Earth's water distributed among oceans, ice, groundwater, lakes, and rivers",
        "Uses the graph to support a statement about how little fresh liquid water is available",
      ],
    },
    {
      id: "ngss.5-ESS3-1",
      title: "Science protecting Earth at home",
      description:
        "I can research real ways communities use science ideas to protect land, water, air, or living things.",
      subject: "science",
      gradeBand: "5",
      frameworkRefs: [{ framework: "NGSS", code: "5-ESS3-1" }],
      prerequisites: ["ngss.4-ESS3-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.5-ess3-1"],
      evidenceStatements: [
        "Gathers information from provided sources about one community practice, such as watershed protection or a recycling program",
        "Reports how the practice protects a resource, citing the sources used",
      ],
    },

    // ---- Grade 6 ----
    // NGSS middle-school PEs sit at grade 6 in the universe (band-start
    // placement, flag band_scope_sequence_pending); skills here match.
    // Science practices
    {
      id: "aivo.science.6.compute-from-data",
      title: "Crunch the numbers",
      description:
        "I can turn a pile of measurements into labeled rows and columns, then calculate the one number — a total, a difference, or a rate — my investigation is really asking for.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.science.5.average-repeated-trials"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.6.compute-from-data"],
      evidenceStatements: [
        "Organizes collected data in a table or spreadsheet with labeled columns",
        "Computes a total, difference, or rate from the data and states what it says about the question",
      ],
    },
    {
      id: "aivo.science.6.model-system-parts",
      title: "Map the system",
      description:
        "I can model a system's parts, inputs, and outputs and use it to explain how the parts interact.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.science.5.model-unseen-process"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.6.model-system-parts"],
      evidenceStatements: [
        "Builds a model naming a system's parts, inputs, and outputs",
        "Uses the model to explain one interaction between parts, such as what happens when an input changes",
      ],
    },
    {
      id: "aivo.science.6.refine-to-measurable",
      title: "Make the question measurable",
      description:
        "I can rewrite a fuzzy wondering into a question that says exactly what I would measure and how the measurements might be connected.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.science.5.name-the-variables"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.6.refine-to-measurable"],
      evidenceStatements: [
        "Rewrites a broad question so it names measurable quantities and the relationship between them",
        "Checks a question against the available tools and says whether the data could actually answer it",
      ],
    },
    {
      id: "aivo.science.6.sort-evidence-from-opinion",
      title: "Evidence or opinion?",
      description:
        "I can tell apart evidence, opinion, and inference when I read a science claim in an article.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.science.5.claim-evidence-reasoning"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.6.sort-evidence-from-opinion"],
      evidenceStatements: [
        "Marks which statements in a short article are evidence, which are opinion, and which are inference",
        "Explains which statements actually support the article's claim and which only sound supportive",
      ],
    },

    // Engineering in science (MS band PEs at band-start grade 6;
    // science-subject variants of the stem_engineering ngss.MS-ETS1-*
    // skills, hence the .g6 suffix to avoid id collisions).
    {
      id: "ngss.MS-ETS1-1.g6",
      title: "Define a problem worth engineering",
      description:
        "I can define a design problem precisely, including scientific limits and effects on people and nature.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ETS1-1" }],
      prerequisites: ["ngss.3-5-ETS1-1"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.ms-ets1-1", "u.science.ngss.ms-ets1-1"],
      evidenceStatements: [
        "Writes a problem definition with measurable criteria and constraints, naming the science principles that limit solutions",
        "Identifies potential effects of candidate solutions on people and on the natural environment, and states how each relevant effect constrains the design",
      ],
    },
    {
      id: "ngss.MS-ETS1-2.g6",
      title: "Judge designs with a process",
      description:
        "I can use a systematic process to judge how well competing designs meet the criteria and constraints.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ETS1-2" }],
      prerequisites: ["ngss.MS-ETS1-1.g6"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.ms-ets1-2", "u.science.ngss.ms-ets1-2"],
      evidenceStatements: [
        "Builds a criteria-based matrix or checklist and scores each competing design with it",
        "Recommends a design, or none, from the scores and justifies the recommendation",
      ],
    },
    {
      id: "ngss.MS-ETS1-3.g6",
      title: "Combine the best features",
      description:
        "I can analyze test data from several designs and combine their best features into a better one.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ETS1-3" }],
      prerequisites: ["ngss.MS-ETS1-2.g6"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.ms-ets1-3", "u.science.ngss.ms-ets1-3"],
      evidenceStatements: [
        "Analyzes test data from several designs to find which performs best on each criterion",
        "Proposes a new design that combines the best-performing features and explains the expected gain",
      ],
    },
    {
      id: "ngss.MS-ETS1-4.g6",
      title: "Model, test, tweak, repeat",
      description:
        "I can build a model that generates data so a design can be tested and improved again and again.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ETS1-4" }],
      prerequisites: ["ngss.MS-ETS1-3.g6"],
      subDomain: "engineering-in-science",
      universeRefs: ["u.engineering.ngss.ms-ets1-4", "u.science.ngss.ms-ets1-4"],
      evidenceStatements: [
        "Builds a physical or simulated model of a proposed design that produces test data",
        "Runs at least two test-and-modify cycles, recording what changed and how performance moved",
      ],
    },

    // Physical science
    {
      id: "ngss.MS-PS1-2.g6",
      title: "Reaction or not? Check the properties",
      description:
        "I can compare substance properties before and after mixing to decide whether a chemical reaction happened.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-2" }],
      prerequisites: ["ngss.5-PS1-4"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-2"],
      evidenceStatements: [
        "Records properties such as color, odor, density, or melting point before and after substances interact",
        "Uses the property changes to justify calling the result a chemical reaction, or no reaction when the properties persist",
      ],
    },
    {
      id: "ngss.MS-PS1-3.g6",
      title: "From nature to synthetic",
      description:
        "I can gather information showing that synthetic materials begin as natural resources and affect society.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-3" }],
      prerequisites: ["ngss.MS-PS1-2.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-3"],
      evidenceStatements: [
        "Traces one synthetic material, such as plastic or a medicine, from its natural-resource origin through the chemical change that makes it",
        "Reports one societal benefit and one cost or trade-off of the material, citing the sources used",
      ],
    },
    {
      id: "ngss.MS-PS1-4.g6",
      title: "Particles, heat, and states of matter",
      description:
        "I can model how adding or removing heat changes particle motion, temperature, and state in a pure substance.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-4" }],
      // True disciplinary prerequisite (ngss.5-PS1-1, particle model)
      // is attested in ngss-science-3-8; in-graph the skill leans on
      // the system-modeling practice it exercises.
      prerequisites: ["aivo.science.6.model-system-parts"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-4"],
      evidenceStatements: [
        "Models particle motion in a pure substance before and after thermal energy is added or removed",
        "Uses the model to predict the state and relative temperature after a described heating or cooling",
      ],
    },
    {
      id: "ngss.MS-PS1-5.g6",
      title: "Atoms in, atoms out",
      description:
        "I can use a model to show a chemical reaction keeps every atom, so mass stays the same.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-5" }],
      prerequisites: ["ngss.MS-PS1-2.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-5"],
      evidenceStatements: [
        "Builds before-and-after models of a reaction, matching every atom on both sides",
        "Uses the matched atoms to explain why the total mass cannot change in the reaction",
      ],
    },
    {
      id: "ngss.MS-PS1-6.g6",
      title: "Design with chemistry's heat",
      description:
        "I can build, test, and improve a device that uses a chemical process to release or soak up heat.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-6" }],
      prerequisites: ["ngss.MS-PS1-2.g6", "ngss.MS-ETS1-1.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-6"],
      evidenceStatements: [
        "Builds a device using a thermal-energy-releasing or -absorbing process, such as a hand-warmer mix or a cold pack",
        "Tests the device against the design criteria and modifies it based on the measured temperature change",
      ],
    },
    // scope_conflict variant (adversarial review): the attested
    // ngss.MS-PS1-1.g6 (ngss-science-3-8) only teaches models of simple
    // molecules; the MS-PS1-1 universe entry also expects modeling the
    // atomic composition of extended structures. This draft skill
    // carries that remainder; both skills list u.science.ngss.ms-ps1-1.
    {
      id: "ngss.MS-PS1-1.g6.extended",
      title: "Model extended structures",
      description:
        "I can model a substance whose atoms repeat in one connected network, like a salt crystal, rather than forming separate molecules.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS1-1" }],
      // True disciplinary prerequisite is the attested ngss.MS-PS1-1.g6
      // (cross-graph, not referenceable); the in-graph modeling practice
      // grounds the unseen-structure modeling.
      prerequisites: ["aivo.science.5.model-unseen-process"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps1-1"],
      evidenceStatements: [
        "Models the difference between a simple molecule and an extended structure, such as a salt crystal lattice",
        "Points to the repeating pattern of atoms in the model to explain why an extended structure has no single countable molecule",
      ],
    },
    {
      id: "ngss.MS-PS2-1.g6",
      title: "Collisions by design",
      description:
        "I can protect people or objects when things crash together by designing around the idea that every force comes paired with an equal push back.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS2-1" }],
      prerequisites: ["ngss.4-PS3-3", "ngss.MS-ETS1-1.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps2-1"],
      evidenceStatements: [
        "Applies the equal-and-opposite forces idea to explain what happens to each object in a described collision",
        "Designs and defends a solution to a collision problem, such as a cushioned barrier or helmet padding",
      ],
    },
    {
      id: "ngss.MS-PS2-3.g6",
      title: "What strengthens electric and magnetic forces?",
      description:
        "I can question data to find the factors that change the strength of electric and magnetic forces.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS2-3" }],
      prerequisites: ["ngss.3-PS2-3"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps2-3"],
      evidenceStatements: [
        "Asks questions answerable from given data about factors such as distance, current, or number of coil turns",
        "Uses the data to identify at least one factor that strengthens or weakens the force",
      ],
    },
    {
      id: "ngss.MS-PS2-4.g6",
      title: "Gravity everywhere, mass matters",
      description:
        "I can argue from evidence that gravity always pulls objects together and grows with their masses.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS2-4" }],
      prerequisites: ["ngss.5-PS2-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps2-4"],
      evidenceStatements: [
        "Constructs an argument using evidence, such as the orbits of moons and planets, that gravitational interactions always attract",
        "Uses mass comparisons, such as Earth versus the moon, to support that larger masses mean stronger gravitational pull",
      ],
    },
    {
      id: "ngss.MS-PS2-5.g6",
      title: "Force fields are real",
      description:
        "I can investigate and show that objects push or pull each other through fields even without touching.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS2-5" }],
      prerequisites: ["ngss.MS-PS2-3.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps2-5"],
      evidenceStatements: [
        "Carries out an investigation, such as magnets acting through paper or charged balloons deflecting a stream, showing force exerted without contact",
        "Evaluates whether the investigation's design truly shows a field acting across the gap, and suggests one improvement",
      ],
    },
    {
      id: "ngss.MS-PS3-2.g6",
      title: "Stored energy in positions",
      description:
        "I can model how moving objects apart or together changes the energy stored in the system.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS3-2" }],
      prerequisites: ["ngss.MS-PS2-5.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps3-2"],
      evidenceStatements: [
        "Models the potential energy change as two interacting objects, such as magnets or a ball and Earth, are moved apart or together",
        "Uses the model to state where the stored energy is greatest and the evidence for it",
      ],
    },
    {
      id: "ngss.MS-PS3-3.g6",
      title: "Trap the heat or let it flow",
      description:
        "I can design and test a device that keeps thermal energy in or moves it out as fast as possible.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS3-3" }],
      prerequisites: ["ngss.MS-PS1-4.g6", "ngss.MS-ETS1-1.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps3-3"],
      evidenceStatements: [
        "Designs a device that minimizes or maximizes thermal energy transfer, such as an insulated cup or a heat spreader",
        "Tests the device with temperature measurements and improves it against the stated criteria",
      ],
    },
    {
      id: "ngss.MS-PS3-4.g6",
      title: "Heat, mass, and temperature change",
      description:
        "I can investigate how the energy added and the amount of matter decide a sample's temperature change.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS3-4" }],
      prerequisites: ["ngss.MS-PS1-4.g6", "aivo.science.6.refine-to-measurable"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps3-4"],
      evidenceStatements: [
        "Plans and runs an investigation linking transferred energy and sample mass to the measured temperature change, with variables identified",
        "Uses the data to state how the same energy input changes the temperature of small versus large samples",
      ],
    },
    {
      id: "ngss.MS-PS3-5.g6",
      title: "Where did the motion energy go?",
      description:
        "I can argue from evidence that when an object's motion energy changes, energy moved in or out of it.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS3-5" }],
      prerequisites: ["ngss.4-PS3-3"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps3-5"],
      evidenceStatements: [
        "Uses observations of a slowing or speeding object to argue that energy was transferred to or from it",
        "Names the evidence for where the energy went or came from, such as warmer surfaces or a compressed spring",
      ],
    },
    {
      id: "ngss.MS-PS4-1.g6",
      title: "Wave math",
      description:
        "I can describe a simple wave with math and show that bigger amplitude means more energy.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS4-1" }],
      prerequisites: ["ngss.4-PS4-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps4-1"],
      evidenceStatements: [
        "Measures or reads amplitude, wavelength, and frequency from wave diagrams or generated waves",
        "Uses comparisons of waves to show that the energy carried grows with amplitude",
      ],
    },
    {
      id: "ngss.MS-PS4-2.g6",
      title: "Reflect, absorb, or pass through",
      description:
        "I can model what happens when waves hit different materials: bouncing, soaking in, or passing through.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS4-2" }],
      prerequisites: ["ngss.MS-PS4-1.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps4-2"],
      evidenceStatements: [
        "Models a wave meeting materials that reflect, absorb, or transmit it, covering both light and sound cases",
        "Predicts from the model what a named material will do to a wave and checks the prediction against observations",
      ],
    },
    {
      id: "ngss.MS-PS4-3.g6",
      title: "Why digital signals travel well",
      description:
        "I can use technical information to argue that digital signals carry information more reliably than analog ones.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-PS4-3" }],
      prerequisites: ["ngss.4-PS4-3", "ngss.MS-PS4-1.g6"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.ms-ps4-3"],
      evidenceStatements: [
        "Summarizes qualitative technical information comparing how analog and digital signals degrade and are corrected",
        "Constructs an argument, citing that information, that digitized signals encode and transmit information more reliably",
      ],
    },

    // Life science (grade 6 band-start placement)
    {
      id: "ngss.MS-LS1-2.g6",
      title: "Cell parts, cell jobs",
      description:
        "I can model a cell and explain how its parts keep the whole cell working.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-2" }],
      // True disciplinary prerequisite (ngss.MS-LS1-1.g6, all living
      // things are made of cells) is attested in ngss-science-3-8;
      // in-graph the skill leans on the system-modeling practice.
      prerequisites: ["aivo.science.6.model-system-parts"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-2"],
      evidenceStatements: [
        "Builds or labels a cell model and states the function of key parts such as the nucleus, membrane, and chloroplasts or mitochondria",
        "Uses the model to explain how one part's job supports the whole cell's function, such as the membrane controlling what enters and leaves",
      ],
    },
    {
      id: "ngss.MS-LS1-3.g6",
      title: "A body of systems",
      description:
        "I can argue from evidence that my body works as interacting systems built from groups of cells.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-3" }],
      prerequisites: ["ngss.MS-LS1-2.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-3"],
      evidenceStatements: [
        "Uses evidence, such as heart rate rising during exercise, to argue that two body systems interact",
        "Traces one function, such as getting oxygen to muscles, across the systems and the cell groups that carry it out",
      ],
    },
    {
      id: "ngss.MS-LS1-4.g6",
      title: "Built and behaving to reproduce",
      description:
        "I can explain with evidence how animal behaviors and plant structures raise the chance of successful reproduction.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-4" }],
      prerequisites: ["ngss.4-LS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-4"],
      evidenceStatements: [
        "Supports an explanation with examples such as courtship displays, bright flowers attracting pollinators, or seed-protecting structures",
        "Connects each example's behavior or structure to the higher odds of producing offspring, citing the evidence used",
      ],
    },
    {
      id: "ngss.MS-LS1-5.g6",
      title: "Genes and environment grow the organism",
      description:
        "I can explain with evidence how both inherited factors and living conditions shape how an organism grows.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-5" }],
      prerequisites: ["ngss.3-LS3-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-5"],
      evidenceStatements: [
        "Uses cases such as identical plants grown in different light, or size differences between breeds, to separate genetic from environmental influences on growth",
        "Explains one case where both influences act together, citing the evidence",
      ],
    },
    {
      id: "ngss.MS-LS1-6.g6",
      title: "Photosynthesis feeds the world",
      description:
        "I can explain with evidence how photosynthesis moves matter and energy into living things.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-6" }],
      prerequisites: ["ngss.5-LS1-1", "ngss.5-PS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-6"],
      evidenceStatements: [
        "Constructs an explanation, from investigation results or data, that plants build sugar from carbon dioxide and water using light energy",
        "Traces matter into the plant and sunlight energy into stored chemical energy on a diagram",
      ],
    },
    {
      id: "ngss.MS-LS1-7.g6",
      title: "Food becomes you",
      description:
        "I can model how food molecules are rearranged by chemical reactions to build the body or release energy.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-7" }],
      prerequisites: ["ngss.MS-LS1-6.g6", "ngss.MS-PS1-2.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-7"],
      evidenceStatements: [
        "Models food molecules being broken apart and reassembled into new molecules that build body structures",
        "Uses the model to show the alternative path where reactions release the food's stored energy",
      ],
    },
    {
      id: "ngss.MS-LS1-8.g6",
      title: "From senses to memories",
      description:
        "I can gather information on how sense receptors send signals the brain uses right away or stores as memories.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS1-8" }],
      prerequisites: ["ngss.4-LS1-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls1-8"],
      evidenceStatements: [
        "Summarizes gathered information on the path from a named receptor type to the brain and the immediate or stored response",
        "Presents one example of an immediate behavioral response and one of a stored memory, citing the sources used",
      ],
    },
    {
      id: "ngss.MS-LS2-1.g6",
      title: "Resources rule populations",
      description:
        "I can analyze data to show how the resources available shape organisms and their populations.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS2-1" }],
      prerequisites: ["ngss.3-LS4-3"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls2-1"],
      evidenceStatements: [
        "Analyzes population data against resource availability, such as food or water, and describes the relationship",
        "Predicts from the data what happens to a population when a resource grows scarce or plentiful, citing the values used",
      ],
    },
    {
      id: "ngss.MS-LS2-2.g6",
      title: "Predators, partners, and competitors",
      description:
        "I can describe the interaction patterns, like predation and mutualism, that repeat across ecosystems.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS2-2" }],
      prerequisites: ["ngss.MS-LS2-1.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls2-2"],
      evidenceStatements: [
        "Classifies described organism interactions as predatory, competitive, or mutually beneficial",
        "Constructs an explanation that a named interaction pattern appears across different ecosystems, giving two examples",
      ],
    },
    {
      id: "ngss.MS-LS2-3.g6",
      title: "Ecosystem matter and energy loops",
      description:
        "I can build an ecosystem diagram that traces nutrients looping around and around while the energy that enters passes through once and moves on.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS2-3" }],
      prerequisites: ["ngss.5-LS2-1", "ngss.MS-LS1-6.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls2-3"],
      evidenceStatements: [
        "Builds an ecosystem model with arrows separating matter cycling from energy flow among producers, consumers, decomposers, and the nonliving environment",
        "Uses the model to trace a carbon atom or an energy input through the system",
      ],
    },
    {
      id: "ngss.MS-LS2-5.g6",
      title: "Keep ecosystems serving",
      description:
        "I can evaluate rival plans for protecting biodiversity and the services ecosystems give us.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS2-5" }],
      // True disciplinary prerequisite (ngss.MS-LS2-4.g7, ecosystem
      // disruption) is attested in ngss-science-3-8; in-graph the skill
      // builds on resource-population analysis and the ETS evaluation
      // process it exercises.
      prerequisites: ["ngss.MS-LS2-1.g6", "ngss.MS-ETS1-2.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls2-5"],
      evidenceStatements: [
        "Evaluates competing design solutions for maintaining biodiversity or an ecosystem service against shared criteria, including social and economic constraints",
        "Recommends one solution and defends it with the criteria comparison",
      ],
    },
    {
      id: "ngss.MS-LS3-1.g6",
      title: "When genes change",
      description:
        "I can model why changes to genes can alter proteins and help, harm, or not affect an organism.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS3-1" }],
      prerequisites: ["ngss.3-LS3-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls3-1"],
      evidenceStatements: [
        "Models the chain from gene to protein to trait and shows where a mutation enters it",
        "Sorts example mutations into harmful, helpful, and neutral effects on structure and function, justifying each placement",
      ],
    },
    {
      id: "ngss.MS-LS3-2.g6",
      title: "Why offspring differ — or don't",
      description:
        "I can model why asexual reproduction copies genes exactly while sexual reproduction mixes them.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS3-2" }],
      prerequisites: ["ngss.MS-LS3-1.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls3-2"],
      evidenceStatements: [
        "Models asexual reproduction producing offspring with identical genetic information",
        "Models sexual reproduction combining genetic information from two parents and uses it to explain the resulting variation",
      ],
    },
    {
      id: "ngss.MS-LS4-1.g6",
      title: "Life's story in the fossil record",
      description:
        "I can analyze fossil-record patterns showing life appearing, changing, and going extinct through Earth's history.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-1" }],
      prerequisites: ["ngss.4-ESS1-1"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-1"],
      evidenceStatements: [
        "Analyzes a fossil-record data set to order organism groups by when they appear in the rock layers",
        "Identifies patterns such as extinctions and new body plans appearing, stating the assumption that natural laws stayed constant",
      ],
    },
    {
      id: "ngss.MS-LS4-2.g6",
      title: "Family resemblances across species",
      description:
        "I can use anatomy comparisons among living things and fossils to infer evolutionary relationships.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-2" }],
      prerequisites: ["ngss.MS-LS4-1.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-2"],
      evidenceStatements: [
        "Compares corresponding structures, such as forelimb bones across mammals, and records similarities and differences",
        "Uses the comparisons, including a fossil form, to infer which organisms share closer ancestry",
      ],
    },
    {
      id: "ngss.MS-LS4-3.g6",
      title: "Embryos tell a hidden story",
      description:
        "I can compare pictured embryos across species to find relationships adult bodies hide.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-3" }],
      prerequisites: ["ngss.MS-LS4-2.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-3"],
      evidenceStatements: [
        "Compares embryo image series across several species and records which features look alike at early stages",
        "Uses the pattern of early similarity to infer relatedness not obvious from the adult forms",
      ],
    },
    {
      id: "ngss.MS-LS4-4.g6",
      title: "Variation tips the odds",
      description:
        "I can explain with evidence how genetic differences give some individuals better odds of surviving and reproducing.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-4" }],
      prerequisites: ["ngss.3-LS4-2"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-4"],
      evidenceStatements: [
        "Constructs an explanation from a case, such as beak size in a drought, that a genetic variant raised survival or reproduction odds in that environment",
        "Supports the explanation with the case's data, naming the match between trait and environment",
      ],
    },
    {
      id: "ngss.MS-LS4-5.g6",
      title: "Choosing tomorrow's traits",
      description:
        "I can research how technologies let people influence which traits organisms inherit.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-5" }],
      prerequisites: ["ngss.MS-LS3-2.g6"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-5"],
      evidenceStatements: [
        "Gathers and synthesizes information on technologies such as selective breeding or genetic modification",
        "Reports how a chosen technology changes trait inheritance, plus one benefit and one concern, citing sources",
      ],
    },
    {
      id: "ngss.MS-LS4-6.g6",
      title: "Natural selection, by the numbers",
      description:
        "I can use math to show how natural selection shifts how common traits are over generations.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-LS4-6" }],
      prerequisites: ["ngss.MS-LS4-4.g6", "aivo.science.6.compute-from-data"],
      subDomain: "life-science",
      universeRefs: ["u.science.ngss.ms-ls4-6"],
      evidenceStatements: [
        "Uses counts, percentages, or simple probability across simulated generations to show a trait becoming more or less common",
        "Explains how the numbers support natural selection acting on the trait in that environment",
      ],
    },

    // Earth & space science (grade 6 band-start placement)
    {
      id: "ngss.MS-ESS1-2.g6",
      title: "Gravity builds the solar system's paths",
      description:
        "I can model how gravity shapes the motions of planets, moons, and galaxies.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS1-2" }],
      prerequisites: ["ngss.MS-PS2-4.g6"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess1-2"],
      evidenceStatements: [
        "Uses or builds a model showing gravity holding planets in orbits and stars gathered in galaxies",
        "Uses the model to explain one observed motion, such as moons orbiting planets or the solar system's flattened layout",
      ],
    },
    {
      id: "ngss.MS-ESS1-3.g6",
      title: "How big, how far?",
      description:
        "I can analyze data to compare the sizes, distances, and other scale properties of solar system objects.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS1-3" }],
      prerequisites: ["ngss.MS-ESS1-2.g6", "aivo.science.6.compute-from-data"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess1-3"],
      evidenceStatements: [
        "Analyzes tables or scale models of planet sizes, distances, and compositions to compare solar-system objects",
        "Computes or interprets a scale comparison, such as how many Earths would fit across Jupiter or the sun",
      ],
    },
    {
      id: "ngss.MS-ESS1-4.g6",
      title: "Deep time in the strata",
      description:
        "I can explain how layers of rock organize Earth's 4.6-billion-year history on the geologic time scale.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS1-4" }],
      prerequisites: ["ngss.4-ESS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess1-4"],
      evidenceStatements: [
        "Uses rock-strata evidence, such as layer order and the fossils within layers, to place events in relative order",
        "Explains how the geologic time scale organizes major events, citing the strata evidence used",
      ],
    },
    {
      id: "ngss.MS-ESS2-1.g6",
      title: "Earth's recycling machine",
      description:
        "I can model how Earth's materials are melted, cooled, squeezed, and moved in cycles driven by flowing energy.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-1" }],
      prerequisites: ["ngss.4-ESS1-1", "aivo.science.6.model-system-parts"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-1"],
      evidenceStatements: [
        "Builds a rock-cycle or materials-cycle model naming the processes that move matter between forms",
        "Labels the energy sources, such as Earth's interior heat and the sun, that drive each process in the model",
      ],
    },
    {
      id: "ngss.MS-ESS2-2.g6",
      title: "Fast quakes, slow canyons",
      description:
        "I can explain with evidence how Earth's surface has been reshaped by processes acting at very different speeds and sizes.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-2" }],
      prerequisites: ["ngss.4-ESS2-2", "ngss.2-ESS1-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-2"],
      evidenceStatements: [
        "Constructs an explanation pairing surface features with the processes that formed them, from sudden landslides to slow plate motion",
        "Cites evidence for one fast-process feature and one slow-process feature",
      ],
    },
    {
      id: "ngss.MS-ESS2-3.g6",
      title: "The case for moving plates",
      description:
        "I can use fossil, rock, and seafloor patterns as evidence that Earth's plates have moved.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-3" }],
      prerequisites: ["ngss.MS-ESS2-2.g6"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-3"],
      evidenceStatements: [
        "Analyzes matching fossils and rock formations across continents, continent shapes, and seafloor age patterns",
        "Uses at least two of the data sets to support the claim that the plates have moved over time",
      ],
    },
    {
      id: "ngss.MS-ESS2-4.g6",
      title: "Water's endless journey",
      description:
        "I can model how the sun's energy and gravity drive water through Earth's systems.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-4" }],
      prerequisites: ["ngss.5-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-4"],
      evidenceStatements: [
        "Builds a water-cycle model where sunlight drives evaporation and transpiration and gravity returns water as precipitation and flow",
        "Traces one water parcel through at least four parts of the cycle, naming the energy or force moving it at each step",
      ],
    },
    {
      id: "ngss.MS-ESS2-5.g6",
      title: "When air masses collide",
      description:
        "I can collect data showing how moving and meeting air masses change the weather.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-5" }],
      prerequisites: ["ngss.3-ESS2-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-5"],
      evidenceStatements: [
        "Collects or analyzes weather-map and station data tracking an air mass or front as it moves",
        "Uses the data to connect the air-mass interaction to the observed weather change, such as a temperature drop or a storm line",
      ],
    },
    {
      id: "ngss.MS-ESS2-6.g6",
      title: "Why climates sit where they do",
      description:
        "I can model how uneven heating and Earth's rotation move air and ocean water to set regional climates.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS2-6" }],
      prerequisites: ["ngss.MS-ESS2-5.g6", "ngss.3-ESS2-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess2-6"],
      evidenceStatements: [
        "Uses or builds a circulation model showing warm air and water moving from the equator and Earth's rotation bending the flows",
        "Uses the model to explain one regional climate, such as a mild coastal region warmed by an ocean current",
      ],
    },
    {
      id: "ngss.MS-ESS3-1.g6",
      title: "Why resources are where they are",
      description:
        "I can explain with evidence why minerals, energy sources, and groundwater are spread unevenly over Earth.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS3-1" }],
      prerequisites: ["ngss.MS-ESS2-1.g6", "ngss.4-ESS3-1"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess3-1"],
      evidenceStatements: [
        "Constructs an explanation linking a resource's locations to the past or present geoscience process that concentrated it",
        "Supports the explanation with map or data evidence for at least one mineral, energy, or groundwater example",
      ],
    },
    {
      id: "ngss.MS-ESS3-2.g6",
      title: "Reading disaster's warning signs",
      description:
        "I can analyze hazard data to forecast future events and inform technology that reduces their damage.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS3-2" }],
      prerequisites: ["ngss.4-ESS3-2"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess3-2"],
      evidenceStatements: [
        "Analyzes records of a natural hazard, such as earthquake or flood history, to describe where and how often events recur",
        "Uses the pattern to justify a forecast and name one mitigation technology the data supports",
      ],
    },
    {
      id: "ngss.MS-ESS3-3.g6",
      title: "Design a lighter footprint",
      description:
        "I can plan a science-backed way to keep watch on one harm people cause to the environment and to shrink it over time.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS3-3" }],
      prerequisites: ["ngss.5-ESS3-1", "ngss.MS-ETS1-1.g6"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess3-3"],
      evidenceStatements: [
        "Designs a monitoring-plus-mitigation method for one impact, such as litter, runoff, or energy waste, with measurable indicators",
        "Applies scientific principles to justify why the method should reduce the impact",
      ],
    },
    {
      id: "ngss.MS-ESS3-4.g6",
      title: "More people, more pressure",
      description:
        "I can argue from evidence how population growth and per-person consumption strain Earth's systems.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS3-4" }],
      prerequisites: ["ngss.5-ESS3-1", "aivo.science.6.sort-evidence-from-opinion"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess3-4"],
      evidenceStatements: [
        "Constructs an argument linking data on population or per-capita consumption to impacts on a named Earth system",
        "Addresses one counterclaim, such as efficiency gains, using the evidence gathered",
      ],
    },
    {
      id: "ngss.MS-ESS3-5.g6",
      title: "Question the warming data",
      description:
        "I can ask sharp questions about the evidence for what has raised global temperatures over the last century.",
      subject: "science",
      gradeBand: "6",
      frameworkRefs: [{ framework: "NGSS", code: "MS-ESS3-5" }],
      prerequisites: ["ngss.MS-ESS2-6.g6", "aivo.science.6.refine-to-measurable"],
      subDomain: "earth-space-science",
      universeRefs: ["u.science.ngss.ms-ess3-5"],
      evidenceStatements: [
        "Asks questions that identify which factors, human activities and natural processes alike, the temperature-rise evidence can distinguish",
        "Matches each question to the data set, such as atmospheric carbon dioxide records or solar output measurements, that could answer it",
      ],
    },

    // ---- Grade 7 ----
    // Science practices (Aivo-native)
    {
      id: "aivo.science.7.argue-with-counterargument",
      title: "Argue and answer back",
      description:
        "I can write an argument with at least two pieces of evidence that also answers a counterargument.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.science.6.sort-evidence-from-opinion"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.7.argue-with-counterargument"],
      evidenceStatements: [
        "Writes an argument using at least two pieces of evidence from data or sources",
        "States one counterargument fairly and answers it with evidence or reasoning",
      ],
    },
    {
      id: "aivo.science.7.find-patterns-and-error",
      title: "Patterns, outliers, and error",
      description:
        "I can find patterns and outliers in a data set and explain how possible errors could change the conclusion.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.science.6.compute-from-data"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.7.find-patterns-and-error"],
      evidenceStatements: [
        "Identifies patterns and outliers in a data set and marks likely sources of measurement error",
        "Describes how a named error source could change or weaken the conclusion",
      ],
    },
    {
      id: "aivo.science.7.justify-trials-and-controls",
      title: "How many trials is enough?",
      description:
        "I can design an investigation that controls variables and justify how many trials it needs.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.science.6.refine-to-measurable"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.7.justify-trials-and-controls"],
      evidenceStatements: [
        "Designs an investigation that names the controlled variables and states the number of trials",
        "Justifies the trial count, such as planning more trials where results vary more",
      ],
    },
    {
      id: "aivo.science.7.test-model-limits",
      title: "Where the model breaks",
      description:
        "I can put a model up against measurements it has never seen and map out which situations it handles well and which ones defeat it.",
      subject: "science",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.science.6.model-system-parts"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.7.test-model-limits"],
      evidenceStatements: [
        "Tests a model's predictions against new data and records the hits and misses",
        "Describes one condition where the model predicts well and one where it breaks down",
      ],
    },

    // ---- Grade 8 ----
    // Science practices (Aivo-native)
    {
      id: "aivo.science.8.compare-competing-models",
      title: "Two models, one phenomenon",
      description:
        "I can compare two competing models of the same thing and argue which explains more of the evidence.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.science.7.test-model-limits"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.8.compare-competing-models"],
      evidenceStatements: [
        "Lists which observations each competing model explains and which it cannot",
        "Argues from that comparison which model explains more, citing the observations",
      ],
    },
    {
      id: "aivo.science.8.evaluate-published-claims",
      title: "How strong is that study?",
      description:
        "I can judge the strength of a claim in an article by checking its sample size, controls, and repeatability.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.science.7.argue-with-counterargument"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.8.evaluate-published-claims"],
      evidenceStatements: [
        "Rates the evidence behind an article's claim by checking sample size, control conditions, and whether the results repeat",
        "Explains which weakness, if any, most undercuts the claim",
      ],
    },
    {
      id: "aivo.science.8.question-to-decide",
      title: "The question that decides",
      description:
        "I can generate questions about a phenomenon and pick the one whose answer best separates two explanations.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.science.7.justify-trials-and-controls"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.8.question-to-decide"],
      evidenceStatements: [
        "Generates several questions about a phenomenon that has two candidate explanations",
        "Picks the question whose answer would best tell the explanations apart and says what each outcome would mean",
      ],
    },
    {
      id: "aivo.science.8.read-relationships-from-graphs",
      title: "What the graph is really saying",
      description:
        "I can study plotted data, judge whether the pattern follows a straight line, and read off a sensible in-between value the measurements support.",
      subject: "science",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.science.7.find-patterns-and-error"],
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.8.read-relationships-from-graphs"],
      evidenceStatements: [
        "Decides from graphed data whether the relationship is linear and explains the visual evidence",
        "Estimates a value between measured points and states how much confidence the data allows",
      ],
    },
  ],
};
