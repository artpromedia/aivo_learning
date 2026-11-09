import type { SkillGraph } from "../types.js";

/**
 * Next Generation Science Standards — Physical Science, K–2 band.
 * Source: https://www.nextgenscience.org/ (released 2013, available under
 * NGSS terms of use).
 *
 * Performance expectations (PEs) are the canonical NGSS unit. We model each
 * PE as one skill and express the K-2 progression with prerequisites.
 */
export const ngssK2PhysicalScience: SkillGraph = {
  id: "ngss-k2-physical-science",
  title: "Physical Science — Grades K–2 (NGSS-aligned)",
  version: "1.0.0",
  source: "Next Generation Science Standards, Grades K–2 Physical Science (2013)",
  framework: "NGSS",
  subject: "science",
  gradeBand: "K",
  skills: [
    // Kindergarten — Forces and Interactions: Pushes and Pulls
    {
      id: "ngss.K-PS2-1",
      title: "Plan investigations of pushes and pulls",
      description:
        "I can plan a way to test how strong or weak a push or pull changes the way an object moves.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "K-PS2-1",
          label:
            "Plan and conduct an investigation to compare the effects of different strengths or different directions of pushes and pulls on the motion of an object.",
        },
      ],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.k-ps2-1"],
      evidenceStatements: [
        "Sets up a test where the same ball or cart gets a gentle push and a strong push, and shows or tells what to watch for",
        "After a gentle pull and a strong pull on the same object, points to or places a marker where it stopped each time and compares how far it moved",
      ],
      // Deliberate K entry point: opens the K-2 forces strand.
      entryPoint: true,
    },
    {
      id: "ngss.K-PS2-2",
      title: "Use forces to change an object's motion",
      description: "I can use a push or a pull to make an object go in a different direction.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "K-PS2-2",
          label:
            "Analyze data to determine if a design solution works as intended to change the speed or direction of an object with a push or pull.",
        },
      ],
      prerequisites: ["ngss.K-PS2-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.k-ps2-2"],
      evidenceStatements: [
        "Gives a rolling or resting object a push or a pull and shows, signs, or says that it now moves a different way",
        "Points to or marks the new direction the object went after the push or pull, and matches it to the direction that was wanted",
      ],
    },

    // Kindergarten — Energy
    {
      id: "ngss.K-PS3-1",
      title: "Observe sunlight's warming effect",
      description: "I can show how sunlight makes things on Earth warmer.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "K-PS3-1",
          label: "Make observations to determine the effect of sunlight on Earth's surface.",
        },
      ],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.k-ps3-1"],
      evidenceStatements: [
        "Touches or measures matched spots in sun and shade and points to, signs, or says which one is warmer",
        "Sorts picture cards of sunny and shady places by which would feel warmer",
      ],
      // Deliberate K entry point: opens the K-2 sunlight-and-energy strand.
      entryPoint: true,
    },
    {
      id: "ngss.K-PS3-2",
      title: "Reduce sunlight warming with shade",
      description: "I can build a structure that keeps a spot cool by blocking sunlight.",
      subject: "science",
      gradeBand: "K",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "K-PS3-2",
          label:
            "Use tools and materials to design and build a structure that will reduce the warming effect of sunlight on an area.",
        },
      ],
      prerequisites: ["ngss.K-PS3-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.k-ps3-2"],
      evidenceStatements: [
        "Builds a cover or shade from the given materials that keeps a toy or marked spot cooler than an uncovered one",
        "Shows by touch, pictures, or a thermometer that the covered spot stayed cooler than the open spot",
      ],
    },

    // Grade 1 — Waves: Light and Sound
    {
      id: "ngss.1-PS4-1",
      title: "Vibrations make sound",
      description:
        "I can show that things that make sound shake (vibrate), and that sound can make things shake.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "1-PS4-1",
          label:
            "Plan and conduct investigations to provide evidence that vibrating materials can make sound and that sound can make materials vibrate.",
        },
      ],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.1-ps4-1"],
      evidenceStatements: [
        "Makes a rubber band, drum, or tuning fork sound and points to or describes the part that is shaking",
        "Shows that a sound can make rice or paper pieces move on a drumhead, and that stopping the shaking stops the sound",
      ],
      // Deliberate grade-1 entry point: opens the light-and-sound strand.
      entryPoint: true,
    },
    {
      id: "ngss.1-PS4-2",
      title: "Light is needed to see objects",
      description: "I can show that we can only see things when light shines on them.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "1-PS4-2",
          label:
            "Make observations to construct an evidence-based account that objects can be seen only when illuminated.",
        },
      ],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.1-ps4-2"],
      evidenceStatements: [
        "Predicts and then shows that an object in a dark box can only be seen when a light is turned on or let in",
        "Uses the dark-box observations to tell, sign, or select the statement that we need light to see things",
      ],
      // Deliberate grade-1 entry point: the light half of the strand starts here.
      entryPoint: true,
    },
    {
      id: "ngss.1-PS4-3",
      title: "Light passes through, around, or off materials",
      description: "I can compare what happens when light meets clear, solid, or shiny things.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "1-PS4-3",
          label:
            "Plan and conduct investigations to determine the effect of placing objects made with different materials in the path of a beam of light.",
        },
      ],
      prerequisites: ["ngss.1-PS4-2"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.1-ps4-3"],
      evidenceStatements: [
        "Sorts materials into see-through, blurry, light-blocking, and mirror-like groups after shining a light at each one",
        "Predicts and then checks what a light beam will do when a chosen material is placed in its path",
      ],
    },
    {
      id: "ngss.1-PS4-4",
      title: "Communicate over a distance with light or sound",
      description: "I can design a way to send a message to a friend using light or sound.",
      subject: "science",
      gradeBand: "1",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "1-PS4-4",
          label:
            "Use tools and materials to design and build a device that uses light or sound to solve the problem of communicating over a distance.",
        },
      ],
      prerequisites: ["ngss.1-PS4-1", "ngss.1-PS4-2"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.1-ps4-4"],
      evidenceStatements: [
        "Builds a device such as a flashlight code, bell signal, or string telephone that sends a simple message across the room",
        "Shows a partner receiving the message and tells or points to what each signal means",
      ],
    },

    // Grade 2 — Matter and Its Interactions
    {
      id: "ngss.2-PS1-1",
      title: "Describe and classify materials by properties",
      description: "I can describe and group materials by how they look and feel.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "2-PS1-1",
          label:
            "Plan and conduct an investigation to describe and classify different kinds of materials by their observable properties.",
        },
      ],
      prerequisites: [],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.2-ps1-1"],
      evidenceStatements: [
        "Sorts a set of materials by an observable property such as hardness, texture, color, or bendiness and names, signs, or points to the sorting rule",
        "Records observations of several materials in a chart with drawings, words, or picture labels",
      ],
      // Deliberate grade-2 entry point: opens the matter strand.
      entryPoint: true,
    },
    {
      id: "ngss.2-PS1-2",
      title: "Pick the right material for a job",
      description: "I can use what I know about materials to choose the best one for a task.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "2-PS1-2",
          label:
            "Analyze data obtained from testing different materials to determine which materials have the properties that are best suited for an intended purpose.",
        },
      ],
      prerequisites: ["ngss.2-PS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.2-ps1-2"],
      evidenceStatements: [
        "Uses test results in a chart to pick which material fits a job, such as the most absorbent paper for a spill, and points to the data that supports the pick",
        "Rejects one material for the job and shows the recorded result that rules it out",
      ],
    },
    {
      id: "ngss.2-PS1-3",
      title: "Take small pieces and build something new",
      description:
        "I can show that a small set of pieces can be put together to make many different things.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "2-PS1-3",
          label:
            "Make observations to construct an evidence-based account of how an object made of a small set of pieces can be disassembled and made into a new object.",
        },
      ],
      prerequisites: ["ngss.2-PS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.2-ps1-3"],
      evidenceStatements: [
        "Builds an object from a small set of blocks or pieces, takes it apart, and builds a different object from the same pieces",
        "Shows with before-and-after photos, drawings, or telling that the pieces stayed the same while the object changed",
      ],
    },
    {
      id: "ngss.2-PS1-4",
      title: "Reversible vs. irreversible change",
      description: "I can show whether heating or cooling a material can be undone or not.",
      subject: "science",
      gradeBand: "2",
      frameworkRefs: [
        {
          framework: "NGSS",
          code: "2-PS1-4",
          label:
            "Construct an argument with evidence that some changes caused by heating or cooling can be reversed and some cannot.",
        },
      ],
      prerequisites: ["ngss.2-PS1-1"],
      subDomain: "physical-science",
      universeRefs: ["u.science.ngss.2-ps1-4"],
      evidenceStatements: [
        "Sorts picture cards of changes such as melting ice, frozen juice, a baked cake, and burned toast into can-be-undone and cannot-be-undone groups",
        "Uses one observed example as evidence to argue, with words, signs, or selected cards, whether a heating or cooling change can be reversed",
      ],
    },
  ],
};
