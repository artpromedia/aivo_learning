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
      universeRefs: ["u.science.ngss.k-2-ets1-1"],
      evidenceStatements: [
        "After observing a situation, points to, draws, or tells the problem that needs solving",
        "Asks a question or gathers one fact about the situation before settling on the problem",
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
      universeRefs: ["u.science.ngss.k-2-ets1-2"],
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
      universeRefs: ["u.science.ngss.k-2-ets1-3"],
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
      description: "I can run a test to find out whether plants need sunlight and water to grow.",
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
  ],
};
