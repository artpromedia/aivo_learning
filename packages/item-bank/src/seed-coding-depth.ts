/**
 * Coding item bank — grades 3-12 depth (honest K-12 coverage sprint).
 *
 * Hand-authored items layered over the generated expansion baseline in
 * `seed-expansion-subjects.ts` so every 3-12 band clears the coverage
 * gate's >= 3 authored-items bar (`curriculum-coverage-check.ts`). Each
 * item is a distinct, grade-appropriate computational-thinking
 * assessment — loop tracing at grade 3 up through complexity analysis
 * and algorithmic-bias evaluation at grade 12. Skill IDs follow the
 * subject's `coding.<grade>.<skill>` convention so the coverage
 * scanner's `gradeBandFromSkillId` attributes each item to its band.
 *
 * Items are multiple choice with text-only stems (no image or code-
 * runner dependency), so they render on the plain choice_grid surface.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

const META = {
  source: "AIVO K-12 depth authoring (Sprint: honest coverage completion)",
  reviewStatus: "engineering-authored",
} as const;

export const CODING_DEPTH_ITEMS: readonly Item[] = [
  // ---- Grade 3: tracing simple loops ----
  {
    id: "coding.3.loops.star-stamp",
    skillId: "coding.3.loops",
    authoringMeta: { ...META },
    variants: v("coding.3.loops.star-stamp", {
      stem: "A robot runs this program: repeat 3 times [ move forward, stamp one star ]. When the program ends, how many stars has the robot stamped?",
      choices: ["1", "3", "6", "9"],
      correctAnswer: "3",
    }),
  },

  // ---- Grade 4: conditionals inside a running program ----
  {
    id: "coding.4.conditionals.coin-points",
    skillId: "coding.4.conditionals",
    authoringMeta: { ...META },
    variants: v("coding.4.conditionals.coin-points", {
      stem: "A game follows this rule: IF the player touches a coin, THEN add 10 points. During one level the player touches 2 coins and 1 rock. How many points does the rule add in total?",
      choices: ["10", "30", "20", "0"],
      correctAnswer: "20",
    }),
  },

  // ---- Grade 5: variables and state changes ----
  {
    id: "coding.5.variables.score-trace",
    skillId: "coding.5.variables",
    authoringMeta: { ...META },
    variants: v("coding.5.variables.score-trace", {
      stem: "A program runs these steps in order: set score to 5, then change score by 3, then change score by -2. What is the value of score when the program finishes?",
      choices: ["6", "8", "10", "0"],
      correctAnswer: "6",
    }),
  },

  // ---- Grade 6: lists and zero-based indexing ----
  {
    id: "coding.6.lists.color-index",
    skillId: "coding.6.lists",
    authoringMeta: { ...META },
    variants: v("coding.6.lists.color-index", {
      stem: 'A program stores colors = ["red", "blue", "green", "yellow"], and list positions start counting at 0. Which color does colors[2] return?',
      choices: ["blue", "green", "red", "yellow"],
      correctAnswer: "green",
    }),
  },

  // ---- Grade 7: functions with parameters; loop accumulators ----
  {
    id: "coding.7.functions.greet-call",
    skillId: "coding.7.functions",
    authoringMeta: { ...META },
    variants: v("coding.7.functions.greet-call", {
      stem: 'A programmer defines the function greet(name), whose body displays "Hello, " followed by the value of name. What appears on screen when greet("Maya") runs?',
      choices: [
        "Hello, name",
        "greet(Maya)",
        "Hello, Maya",
        "Nothing, because defining a function never displays text",
      ],
      correctAnswer: "Hello, Maya",
    }),
  },
  {
    id: "coding.7.loops.sum-accumulator",
    skillId: "coding.7.loops",
    authoringMeta: { ...META },
    variants: v("coding.7.loops.sum-accumulator", {
      stem: "Trace this code: total starts at 0; for each number n in the list [4, 7, 2], the program sets total = total + n. What is the value of total after the loop finishes?",
      choices: ["3", "13", "472", "2"],
      correctAnswer: "13",
    }),
  },

  // ---- Grade 8: systematic debugging; boolean logic ----
  {
    id: "coding.8.debugging.off-by-one",
    skillId: "coding.8.debugging",
    authoringMeta: { ...META },
    variants: v("coding.8.debugging.off-by-one", {
      stem: "A loop is supposed to print the numbers 1 through 5, but it prints only 1 through 4. The counter starts at 1, and the loop repeats while counter < 5. Which change fixes the bug?",
      choices: [
        "Start the counter at 0 instead of 1",
        "Change the loop condition to counter <= 5",
        "Print the counter twice inside the loop",
        "Remove the loop condition entirely",
      ],
      correctAnswer: "Change the loop condition to counter <= 5",
    }),
  },
  {
    id: "coding.8.booleans.ride-gate",
    skillId: "coding.8.booleans",
    authoringMeta: { ...META },
    variants: v("coding.8.booleans.ride-gate", {
      stem: "In a theme-park program, canRide is true only when height >= 120 AND hasTicket is true. A guest is 130 cm tall but has no ticket. What value does canRide get, and why?",
      choices: [
        "true, because one true condition is enough",
        "true, because height is checked first",
        "false, because AND requires both conditions to be true",
        "The program cannot evaluate mixed conditions",
      ],
      correctAnswer: "false, because AND requires both conditions to be true",
    }),
  },

  // ---- Grade 9: composite data; algorithm choice ----
  {
    id: "coding.9.dictionaries.inventory-lookup",
    skillId: "coding.9.dictionaries",
    authoringMeta: { ...META },
    variants: v("coding.9.dictionaries.inventory-lookup", {
      stem: 'A Python program stores inventory = {"apples": 12, "pears": 5}. Which expression retrieves the number of pears?',
      choices: ["inventory[1]", "inventory.pears", 'inventory["pears"]', "inventory.get(5)"],
      correctAnswer: 'inventory["pears"]',
    }),
  },
  {
    id: "coding.9.algorithms.binary-search",
    skillId: "coding.9.algorithms",
    authoringMeta: { ...META },
    variants: v("coding.9.algorithms.binary-search", {
      stem: "A contact app searches a sorted list of 1,000 names. Compared with checking each name one at a time, what advantage does binary search provide?",
      choices: [
        "It works even if the list is unsorted",
        "It eliminates half of the remaining names with each comparison",
        "It checks the names in reverse order, which is faster",
        "It finds the name without doing any comparisons",
      ],
      correctAnswer: "It eliminates half of the remaining names with each comparison",
    }),
  },

  // ---- Grade 10: modular design; cybersecurity ----
  {
    id: "coding.10.modularity.weather-app",
    skillId: "coding.10.modularity",
    authoringMeta: { ...META },
    variants: v("coding.10.modularity.weather-app", {
      stem: "A team splits a weather app into three modules — one fetches data, one processes it, one displays it — each with a well-defined interface. What is the main engineering benefit of this design?",
      choices: [
        "Each module can be built, tested, and replaced independently as long as it honors its interface",
        "The app no longer needs any testing before release",
        "All three modules must be written by the same developer",
        "The design guarantees the app never crashes",
      ],
      correctAnswer:
        "Each module can be built, tested, and replaced independently as long as it honors its interface",
    }),
  },
  {
    id: "coding.10.security.phishing",
    skillId: "coding.10.security",
    authoringMeta: { ...META },
    variants: v("coding.10.security.phishing", {
      stem: "Which scenario is the clearest example of a phishing attack?",
      choices: [
        "A browser warns that a site's security certificate has expired",
        "An email that imitates a bank asks the user to enter their password on a look-alike website",
        "A server encrypts its traffic using HTTPS",
        "An app requests permission to use the device camera",
      ],
      correctAnswer:
        "An email that imitates a bank asks the user to enter their password on a look-alike website",
    }),
  },

  // ---- Grade 11: data-structure selection; recursion ----
  {
    id: "coding.11.data-structures.print-queue",
    skillId: "coding.11.data-structures",
    authoringMeta: { ...META },
    variants: v("coding.11.data-structures.print-queue", {
      stem: "A print server must handle jobs in exactly the order they arrive. Which data structure fits best, and why?",
      choices: [
        "A stack, because the most recent job should print first",
        "A binary search tree, because jobs need to stay sorted",
        "A queue, because it releases elements first-in, first-out",
        "A hash table, because it finds any job in constant time",
      ],
      correctAnswer: "A queue, because it releases elements first-in, first-out",
    }),
  },
  {
    id: "coding.11.recursion.factorial-trace",
    skillId: "coding.11.recursion",
    authoringMeta: { ...META },
    variants: v("coding.11.recursion.factorial-trace", {
      stem: "Consider the function f(n): if n <= 1, return 1; otherwise return n * f(n - 1). What value does f(4) return?",
      choices: ["4", "10", "16", "24"],
      correctAnswer: "24",
    }),
  },

  // ---- Grade 12: complexity analysis; algorithmic bias ----
  {
    id: "coding.12.complexity.pairwise",
    skillId: "coding.12.complexity",
    authoringMeta: { ...META },
    variants: v("coding.12.complexity.pairwise", {
      stem: "An algorithm compares every element of an n-element list with every other element. Which statement best characterizes its time complexity?",
      choices: [
        "O(n), because the list is traversed once",
        "O(n^2), because the number of comparisons grows with the square of the input size",
        "O(log n), because each comparison halves the input",
        "O(1), because each individual comparison takes constant time",
      ],
      correctAnswer:
        "O(n^2), because the number of comparisons grows with the square of the input size",
    }),
  },
  {
    id: "coding.12.ethics.hiring-model",
    skillId: "coding.12.ethics",
    authoringMeta: { ...META },
    variants: v("coding.12.ethics.hiring-model", {
      stem: "A company's resume-screening model was trained on ten years of its own hiring decisions and now scores applicants from certain demographic groups consistently lower. Which evaluation of the system is best supported?",
      choices: [
        "The model is neutral because software cannot hold opinions",
        "High accuracy on past decisions proves the outcomes are fair",
        "Automating the process removed any bias the human reviewers had",
        "The model can reproduce historical bias from its training data, so its outcomes require auditing",
      ],
      correctAnswer:
        "The model can reproduce historical bias from its training data, so its outcomes require auditing",
    }),
  },
];
