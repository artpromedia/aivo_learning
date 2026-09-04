import type { SkillGraph } from "../types.js";

/**
 * CSTA — Coding depth graph filling the K-12 band gaps left by Pixel's
 * two existing CSTA graphs (honest-coverage sprint).
 *
 * `csta-coding-k2` carries skill nodes only at gradeBand "K", and
 * `csta-coding-3-12`'s Level 1B nodes start at gradeBand "4", so grades
 * 1, 2, and 3 had no routable skill node anywhere in Pixel's
 * `skillGraphRefs`. This graph adds three skills per missing band,
 * additively — no existing graph or node is renamed or removed.
 *
 * Every frameworkRef cites a real CSTA (2017) identifier, checked
 * verbatim against the published standard during authoring:
 *   1A-AP-11 "Decompose (break down) the steps needed to solve a
 *             problem into a precise sequence of instructions."
 *   1A-AP-12 "Develop plans that describe a program's sequence of
 *             events, goals, and expected outcomes."
 *   1A-DA-05 "Store, copy, search, retrieve, modify, and delete
 *             information using a computing device and define the
 *             information stored as data."
 *   1A-AP-13 "Give attribution when using the ideas and creations of
 *             others while developing programs."
 *   1A-AP-15 "Using correct terminology, describe steps taken and
 *             choices made during the iterative process of program
 *             development."
 *   1A-NI-04 "Explain what passwords are and why we use them, and use
 *             strong passwords to protect devices and information from
 *             unauthorized access."
 *   1B-AP-08 "Compare and refine multiple algorithms for the same task
 *             and determine which is the most appropriate."
 *   1B-AP-09 "Create programs that use variables to store and modify
 *             data."
 *   1B-AP-15 "Test and debug (identify and fix errors) a program or
 *             algorithm to ensure it runs as intended."
 * CSTA bands Level 1A as K-2 and Level 1B as 3-5; the gradeBand on each
 * skill records where the skill is introduced in this sequence.
 * Prerequisites stay within this graph (validateGraph enforces this).
 */
export const codingK12Depth: SkillGraph = {
  id: "coding-k12-depth",
  title: "Coding & Computational Thinking — K-12 Depth (Grades 1-3 band fill, CSTA-aligned)",
  version: "1.0.0",
  source: "CSTA K-12 Computer Science Standards (2017), Levels 1A (K-2) and 1B (3-5)",
  framework: "CSTA",
  subject: "coding",
  gradeBand: "1",
  status: "reviewed",
  skills: [
    // ---- Grade 1 ----
    {
      id: "csta.depth.1.AP.11",
      title: "Break a task into precise steps",
      description:
        "I can break a familiar task into small steps and put them in an exact order a computer could follow.",
      subject: "coding",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CSTA", code: "1A-AP-11" }],
      prerequisites: [],
    },
    {
      id: "csta.depth.1.AP.12",
      title: "Plan a program before building it",
      description:
        "I can make a simple plan that says what my program will do, in what order, and how I will know it worked.",
      subject: "coding",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CSTA", code: "1A-AP-12" }],
      prerequisites: ["csta.depth.1.AP.11"],
    },
    {
      id: "csta.depth.1.DA.05",
      title: "Save and find information as data",
      description:
        "I can save, find, and change information on a computing device and explain that what is stored is called data.",
      subject: "coding",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CSTA", code: "1A-DA-05" }],
      prerequisites: [],
    },

    // ---- Grade 2 ----
    {
      id: "csta.depth.2.AP.13",
      title: "Give credit for ideas I borrow",
      description:
        "I can say whose ideas or code I used when I build a program with help from others' work.",
      subject: "coding",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CSTA", code: "1A-AP-13" }],
      prerequisites: [],
    },
    {
      id: "csta.depth.2.AP.15",
      title: "Describe how I built and improved my program",
      description:
        "I can use the right coding words to describe the steps I took and the choices I made while building my program.",
      subject: "coding",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CSTA", code: "1A-AP-15" }],
      prerequisites: ["csta.depth.1.AP.12"],
    },
    {
      id: "csta.depth.2.NI.04",
      title: "Use passwords to protect information",
      description:
        "I can explain what a password is for and use a strong password to keep my device and information safe.",
      subject: "coding",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CSTA", code: "1A-NI-04" }],
      prerequisites: ["csta.depth.1.DA.05"],
    },

    // ---- Grade 3 ----
    {
      id: "csta.depth.3.AP.08",
      title: "Compare algorithms for the same task",
      description:
        "I can compare two ways of solving the same task and pick the one that fits the problem best.",
      subject: "coding",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CSTA", code: "1B-AP-08" }],
      prerequisites: ["csta.depth.1.AP.11"],
    },
    {
      id: "csta.depth.3.AP.09",
      title: "Use variables to store and change data",
      description:
        "I can create a program that uses a variable to store a value and change it while the program runs.",
      subject: "coding",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CSTA", code: "1B-AP-09" }],
      prerequisites: ["csta.depth.1.DA.05"],
    },
    {
      id: "csta.depth.3.AP.15",
      title: "Test and debug a program",
      description:
        "I can test my program, find where it does not run as intended, and fix the errors.",
      subject: "coding",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CSTA", code: "1B-AP-15" }],
      prerequisites: ["csta.depth.1.AP.12"],
    },
  ],
};
