/**
 * C3 — the server-held copy of the Homework Studio domain cards (the
 * client catalog is apps/web homeworkStudioModel.ts HOMEWORK_DOMAIN_CATALOG;
 * mobile renders the same module). The release decision judges a card as
 * exactly the text a client renders: this constant and the web catalog are
 * both pinned to fixtures/homework-example-cards.json by their test suites.
 *
 * Three presentations per card:
 *   example           the worked-example panel of the "model" tab (badge,
 *                     example, steps, note, organizer)
 *   guided            the guided prompts and the work-notes label/placeholder
 *   suggestedReplies  the coach prompts a learner can send with one tap
 *
 * Generated from the catalog by scripts/sync-example-cards.ts (run it, and
 * bump the version, whenever a card's text changes; CI runs it with
 * --check). Since B1 no card carries a solved worked example. In
 * homework-example-cards/3 every card's `parallelPrompt` is the same neutral
 * practice line and its steps describe the method only, so a card's example
 * panel names no value from any assigned problem; it is still judged per
 * item and offered only where the release decision clears it. tutor-svc
 * never offers an `exampleCards.items[n].examples` entry for a card whose
 * line is empty. The card rules are tested on a frozen set of answer-bearing
 * cards that no client renders
 * (fixtures/homework-example-cards.answer-bearing-test-set.json).
 */
export const HOMEWORK_EXAMPLE_CARDS_VERSION = "homework-example-cards/3";

export interface HomeworkExampleCard {
  /** The client's domain key (HomeworkStudioDomainKey). */
  cardId: string;
  example: {
    badge: string;
    parallelPrompt: string;
    steps: readonly string[];
    integrityNote: string;
    representationTitle: string;
    representationPrompt: string;
    representationSteps: readonly string[];
  };
  guided: {
    guidedPrompts: readonly string[];
    workNotesLabel: string;
    workNotesPlaceholder: string;
  };
  suggestedReplies: ReadonlyArray<{ label: string; message: string }>;
}

export const HOMEWORK_EXAMPLE_CARDS: readonly HomeworkExampleCard[] = [
  {
    "cardId": "math",
    "example": {
      "badge": "Parallel Math Example (Practice Numbers)",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Identify the units or denominators so both parts speak the same unit.",
        "Rewrite equivalent parts, perform the operation, and check if your result makes sense."
      ],
      "integrityNote": "This model uses practice numbers so your own homework answer stays yours.",
      "representationTitle": "Visual Model & Step Planner",
      "representationPrompt": "Break the problem into known quantities, target unknown, and operation strategy.",
      "representationSteps": [
        "What quantities are given?",
        "Which operation or relationship connects them?",
        "Estimate before computing to check reasonableness."
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Name the first step in your own words.",
        "Write an intermediate setup or visual bar before simplifying."
      ],
      "workNotesLabel": "Show your math setup or steps",
      "workNotesPlaceholder": "Write your setup, equation, or step-by-step reasoning here…"
    },
    "suggestedReplies": [
      {
        "label": "Help me start Step 1",
        "message": "Can you help me figure out the first step without giving me the answer?"
      },
      {
        "label": "Explain with a visual model",
        "message": "Can you show me a parallel visual model for this kind of math problem?"
      }
    ]
  },
  {
    "cardId": "reading",
    "example": {
      "badge": "Parallel Reading Example",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Underline the action or clue words in the passage.",
        "Combine what the text says with what makes sense to explain why."
      ],
      "integrityNote": "Use this evidence-finding pattern on your own passage.",
      "representationTitle": "Passage Evidence Lens",
      "representationPrompt": "Spot the key clue words in the question and match them to text details.",
      "representationSteps": [
        "What is the question asking (main idea, detail, inference, vocabulary)?",
        "Which phrase or detail in the text gives a clue?",
        "Say what that detail shows in your own words."
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Point to one clue word or sentence from the reading.",
        "Connect that clue back to what the question asks."
      ],
      "workNotesLabel": "Clue words & text evidence",
      "workNotesPlaceholder": "Jot the detail or quote from the passage that supports your thinking…"
    },
    "suggestedReplies": [
      {
        "label": "What is this question asking?",
        "message": "Can you help me break down what this reading question is asking me to find?"
      },
      {
        "label": "How do I pick strong evidence?",
        "message": "How can I check whether a detail from the passage really supports my answer?"
      }
    ]
  },
  {
    "cardId": "writing",
    "example": {
      "badge": "Parallel Writing Frame",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Open with a direct response to the prompt in your own words.",
        "Support it with specific details and read it aloud to test flow."
      ],
      "integrityNote": "You author every sentence — your tutor coaches structure and revision.",
      "representationTitle": "Claim · Detail · Revision Frame",
      "representationPrompt": "Plan your main point, supporting detail, and clear sentence structure before drafting.",
      "representationSteps": [
        "My main idea / claim",
        "Supporting reason or example",
        "Check clarity, transitions, and punctuation"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Draft a starter idea in your own voice.",
        "Check whether each sentence connects clearly to the prompt."
      ],
      "workNotesLabel": "Outline / rough plan",
      "workNotesPlaceholder": "Plan your main point and supporting details before polishing your response…"
    },
    "suggestedReplies": [
      {
        "label": "Help me organize my ideas",
        "message": "Can you help me organize my ideas for this writing prompt without writing it for me?"
      },
      {
        "label": "Give revision questions",
        "message": "What revision questions should I ask about my draft to make it clearer?"
      }
    ]
  },
  {
    "cardId": "science",
    "example": {
      "badge": "Parallel Science CER Model",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Name the observable change (what happened).",
        "Connect the data to the underlying scientific mechanism (why it happened)."
      ],
      "integrityNote": "Apply Claim → Evidence → Reasoning to your own science question.",
      "representationTitle": "Cause · Mechanism · Evidence Organizer",
      "representationPrompt": "Identify what changes, what is observed, and the scientific principle linking them.",
      "representationSteps": [
        "What system, variable, or process is changing?",
        "What observation or data is given?",
        "Which science concept explains the cause-and-effect link?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "State your claim about what happens.",
        "Back it up with evidence from the prompt or diagram."
      ],
      "workNotesLabel": "Observations, variables & reasoning",
      "workNotesPlaceholder": "List variables, observations, or cause-and-effect notes…"
    },
    "suggestedReplies": [
      {
        "label": "Unpack the science concept",
        "message": "Can you explain the science concept behind this question using a parallel example?"
      },
      {
        "label": "Check my CER reasoning",
        "message": "Can you check if my claim connects clearly to scientific evidence?"
      }
    ]
  },
  {
    "cardId": "history",
    "example": {
      "badge": "Parallel Historical Analysis",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Place the event or source in time and identify its purpose.",
        "Link specific evidence from the source to broader historical cause and effect."
      ],
      "integrityNote": "Use sourcing and cause-effect reasoning on your assignment.",
      "representationTitle": "Context · Source · Consequence Lens",
      "representationPrompt": "Anchor when/where the event happened, whose perspective is shown, and cause → effect.",
      "representationSteps": [
        "Time period / historical context",
        "Key actors or primary-source clues",
        "Cause and historical impact"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Identify one historical clue or cause in the prompt.",
        "Explain what changed as a result."
      ],
      "workNotesLabel": "Timeline & source notes",
      "workNotesPlaceholder": "Note key dates, perspectives, causes, or effects…"
    },
    "suggestedReplies": [
      {
        "label": "Explain the historical context",
        "message": "Can you give me background context for this historical topic without answering the question?"
      },
      {
        "label": "Help connect cause and effect",
        "message": "What questions help me connect cause and effect here?"
      }
    ]
  },
  {
    "cardId": "geography",
    "example": {
      "badge": "Parallel Geography Model",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Observe physical features (water, elevation, latitude, resources).",
        "Explain how those features affect movement, settlement, or culture."
      ],
      "integrityNote": "Trace physical-to-human connections on your own geography task.",
      "representationTitle": "Spatial & Region Analyzer",
      "representationPrompt": "Look at location, landforms/climate, and how people interact with the environment.",
      "representationSteps": [
        "Where is this place or region located?",
        "What physical or map features stand out?",
        "How do landforms, climate, or trade shape daily life?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Spot the scale, legend, or region clues in the prompt.",
        "Connect physical geography to human activity."
      ],
      "workNotesLabel": "Map & region notes",
      "workNotesPlaceholder": "Record map clues, direction/scale details, or region features…"
    },
    "suggestedReplies": [
      {
        "label": "Help read map/region clues",
        "message": "How do I read the geographic clues in this question without getting the final answer?"
      },
      {
        "label": "Connect climate & people",
        "message": "How do physical features influence human settlement in a parallel region?"
      }
    ]
  },
  {
    "cardId": "coding",
    "example": {
      "badge": "Parallel Dry-Run Trace (Safe Static Walk)",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Write starting variable values before the loop or branch.",
        "Update one line at a time on a tiny input — no code execution needed."
      ],
      "integrityNote": "Static dry-run tracing builds debugging skill while keeping your solution yours.",
      "representationTitle": "Input → Step Trace → Output Table",
      "representationPrompt": "Trace variables line-by-line on a tiny sample input before writing or fixing logic.",
      "representationSteps": [
        "What are the inputs and expected output?",
        "Trace how variables change on each step or loop",
        "Check edge cases (0, empty list, boundary)"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Dry-run one small test case by hand.",
        "Describe what condition or step controls the result."
      ],
      "workNotesLabel": "Pseudocode / variable trace",
      "workNotesPlaceholder": "Trace variable values step-by-step or sketch pseudocode…"
    },
    "suggestedReplies": [
      {
        "label": "Walk through a dry-run trace",
        "message": "Can you show me how to trace a parallel loop or condition step by step?"
      },
      {
        "label": "Help me spot the bug pattern",
        "message": "What question should I ask to find where my logic diverges?"
      }
    ]
  },
  {
    "cardId": "engineering",
    "example": {
      "badge": "Parallel Engineering Tradeoff Model",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "List measurable success criteria and hard constraints.",
        "Justify how your structure or mechanism meets both."
      ],
      "integrityNote": "Use criteria-and-constraint reasoning on your own STEM challenge.",
      "representationTitle": "Criteria · Constraints · Iteration Matrix",
      "representationPrompt": "Separate what the design must achieve (criteria) from its limits (time, materials, cost).",
      "representationSteps": [
        "Goal / success criteria",
        "Limits & constraints (materials, force, cost)",
        "Test & improve tradeoff"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Name the top constraint your design must satisfy.",
        "Explain one tradeoff between two design choices."
      ],
      "workNotesLabel": "Criteria, constraints & design notes",
      "workNotesPlaceholder": "List design criteria, constraints, and how you would test your idea…"
    },
    "suggestedReplies": [
      {
        "label": "Separate criteria vs constraints",
        "message": "Can you help me distinguish the criteria and constraints in this STEM problem?"
      },
      {
        "label": "Evaluate a design tradeoff",
        "message": "What questions help compare two engineering designs fairly?"
      }
    ]
  },
  {
    "cardId": "art",
    "example": {
      "badge": "Parallel Art Critique Lens",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Describe concrete visual elements (color, line, shape, space).",
        "Explain how their arrangement guides attention or feeling."
      ],
      "integrityNote": "Your artistic eye and personal interpretation lead the response.",
      "representationTitle": "Observe · Elements · Mood Organizer",
      "representationPrompt": "Notice line, color, value, space, and texture before interpreting meaning or planning your piece.",
      "representationSteps": [
        "What visual elements stand out first?",
        "How are contrast, balance, or space arranged?",
        "What mood or idea does that choice communicate?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Name two visual elements you notice or plan to use.",
        "Connect those elements to the viewer's focus or mood."
      ],
      "workNotesLabel": "Visual observations & sketch plan",
      "workNotesPlaceholder": "Describe color, composition, contrast, or your creative plan…"
    },
    "suggestedReplies": [
      {
        "label": "Spot art elements",
        "message": "What art elements (line, color, balance, contrast) should I look for in this prompt?"
      },
      {
        "label": "Connect form to mood",
        "message": "How can I explain how visual choices create mood in my own words?"
      }
    ]
  },
  {
    "cardId": "music",
    "example": {
      "badge": "Parallel Rhythm & Theory Model",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Check the time signature or key signature first.",
        "Add beat values or scale steps systematically."
      ],
      "integrityNote": "Count and verify your own measure or listening prompt step by step.",
      "representationTitle": "Beat · Pattern · Expression Strip",
      "representationPrompt": "Count steady beats, spot repeating rhythmic or melodic patterns, and check dynamics/tempo.",
      "representationSteps": [
        "Meter / steady beat count",
        "Pitch, interval, or rhythm pattern",
        "Tempo & dynamics clues"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Count or clap the beat subdivisions first.",
        "Check how the pattern repeats or changes."
      ],
      "workNotesLabel": "Beat count & music theory notes",
      "workNotesPlaceholder": "Write beat counts (1 + 2 +), note names, or listening observations…"
    },
    "suggestedReplies": [
      {
        "label": "Help count the rhythm/meter",
        "message": "Can you explain how to count this kind of meter or note value on a parallel measure?"
      },
      {
        "label": "Explain the music term",
        "message": "What does the musical term in my question mean in simple words?"
      }
    ]
  },
  {
    "cardId": "speech",
    "example": {
      "badge": "Parallel Speaking Cue Card",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Keep each phrase short and mark natural breathing pauses.",
        "Use text or spoken rehearsal — no pronunciation score is ever fabricated."
      ],
      "integrityNote": "Rehearse at your own pace using speech, typing, or AAC choices.",
      "representationTitle": "Pace · Key Message · Audience Cue Card",
      "representationPrompt": "Plan your opening hook, clear key point, calm pacing, and supportive self-cue.",
      "representationSteps": [
        "Who is my listener and what is my main point?",
        "Chunk sentences with natural pause marks ( / )",
        "Pick one clear example or transition"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Mark where you want to pause and breathe.",
        "Practice or write your message in clear, comfortable phrases."
      ],
      "workNotesLabel": "Speaking cue card / practice notes",
      "workNotesPlaceholder": "Write your talking points with / pause markers…"
    },
    "suggestedReplies": [
      {
        "label": "Build a speaking cue card",
        "message": "Can you help me turn my idea into 3 calm speaking bullet points?"
      },
      {
        "label": "Practice clear phrasing",
        "message": "How can I make this explanation clearer for my audience?"
      }
    ]
  },
  {
    "cardId": "world_languages",
    "example": {
      "badge": "Parallel Language Pattern",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Use context and cognates to unlock meaning before guessing.",
        "Align subject, verb ending, and gender/number agreement."
      ],
      "integrityNote": "Build your own sentence using the pattern — never a blind full translation.",
      "representationTitle": "Subject · Verb Pattern · Context Frame",
      "representationPrompt": "Spot cognates and context clues first, then match subject + verb ending + vocabulary.",
      "representationSteps": [
        "Known words & cognates",
        "Who is doing the action & when (tense/person)?",
        "Word order & agreement check"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Translate or identify the words you already recognize.",
        "Match the verb form to the subject."
      ],
      "workNotesLabel": "Vocab clues & phrase builder",
      "workNotesPlaceholder": "List known words, subject pronoun, and verb pattern…"
    },
    "suggestedReplies": [
      {
        "label": "Break down vocab & grammar",
        "message": "Can you help me spot the vocabulary and verb pattern without translating the whole answer for me?"
      },
      {
        "label": "Show a parallel phrase",
        "message": "Can you show a parallel sentence using the same grammar rule?"
      }
    ]
  },
  {
    "cardId": "sel",
    "example": {
      "badge": "Parallel Reflection Walkthrough",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Pause and name emotions without judgment.",
        "Choose a response that is respectful, clear, and constructive."
      ],
      "integrityNote": "Educational reflection coaching only — your own voice and values lead.",
      "representationTitle": "Feelings · Perspective · Helpful Action",
      "representationPrompt": "Notice how each person might feel, what matters to them, and compare respectful options.",
      "representationSteps": [
        "What feelings or signals show up?",
        "How might the other person see the situation?",
        "Which choice keeps everyone safe and respected?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Name one feeling and why it makes sense.",
        "Compare two choices and what happens next for each."
      ],
      "workNotesLabel": "Reflection & choice notes",
      "workNotesPlaceholder": "Write what each person might feel and a helpful next step…"
    },
    "suggestedReplies": [
      {
        "label": "Explore both perspectives",
        "message": "Can you help me think through how each person in this scenario might feel?"
      },
      {
        "label": "Compare two choices",
        "message": "What could happen next for two different ways of responding?"
      }
    ]
  },
  {
    "cardId": "pe_health",
    "example": {
      "badge": "Parallel Wellness & Movement Model",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Check safety, space, and body signals first.",
        "Explain how the habit supports strength, focus, or recovery."
      ],
      "integrityNote": "Educational PE & health learning support — listen to your body and trusted adults.",
      "representationTitle": "Body Cue · Safe Form · Healthy Habit",
      "representationPrompt": "Connect the health or movement concept to safety, energy, hydration, or recovery.",
      "representationSteps": [
        "What body system, skill, or habit is involved?",
        "What keeps movement safe and comfortable?",
        "How does this habit support energy or recovery?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Identify the key safety or wellness cue.",
        "Connect the habit to how the body responds."
      ],
      "workNotesLabel": "Health & movement notes",
      "workNotesPlaceholder": "Jot safety cues, body systems, or healthy routine steps…"
    },
    "suggestedReplies": [
      {
        "label": "Explain the wellness concept",
        "message": "Can you explain the health or movement concept in this question in plain language?"
      },
      {
        "label": "Check safety cues",
        "message": "What safety or recovery factors matter most for this kind of activity?"
      }
    ]
  },
  {
    "cardId": "life_skills",
    "example": {
      "badge": "Parallel Everyday Task Sequence",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Gather what you need before starting Step 1.",
        "Walk through each step in order and finish with a quick check."
      ],
      "integrityNote": "Build a clear, practical plan tailored to your assignment.",
      "representationTitle": "Before · During · Check-Off Planner",
      "representationPrompt": "Sequence real-world tasks into calm, concrete preparation, action, and safety checks.",
      "representationSteps": [
        "What supplies or info do I need before starting?",
        "What happens first, next, and last?",
        "How do I check that I finished safely and completely?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Put the first two actions in practical order.",
        "Check for any safety, budget, or time detail in the prompt."
      ],
      "workNotesLabel": "Step-by-step routine checklist",
      "workNotesPlaceholder": "List Step 1, Step 2, Step 3 in practical order…"
    },
    "suggestedReplies": [
      {
        "label": "Help put steps in order",
        "message": "Can you help me think about what needs to happen first in this real-world task?"
      },
      {
        "label": "What safety/detail check matters?",
        "message": "What practical detail should I double-check before finishing?"
      }
    ]
  },
  {
    "cardId": "executive_function",
    "example": {
      "badge": "Parallel Task-Chunking Plan",
      "parallelPrompt": "Practice this skill with a different example and details from the assigned problem.",
      "steps": [
        "Define what finished looks like in one short sentence.",
        "Shrink Step 1 until it feels easy to start right now."
      ],
      "integrityNote": "Chunking lowers overwhelm while keeping all the thinking yours.",
      "representationTitle": "Goal · Micro-Chunks · Done Criteria",
      "representationPrompt": "Turn a big or overwhelming assignment into tiny 5-minute steps with a clear starting move.",
      "representationSteps": [
        "What does 'done' look like for this assignment?",
        "What is the tiniest 2-minute starter step?",
        "What order and time check will keep me unstuck?"
      ]
    },
    "guided": {
      "guidedPrompts": [
        "Pick just ONE micro-step to do first.",
        "Name how you'll know this question or task is ready."
      ],
      "workNotesLabel": "Micro-step plan & checklist",
      "workNotesPlaceholder": "Step 1 (2 min): …  Step 2: …  Done check: …"
    },
    "suggestedReplies": [
      {
        "label": "Break this into 3 tiny steps",
        "message": "Can you help me break this task into 3 small, manageable steps?"
      },
      {
        "label": "Help me get unstuck",
        "message": "What is the easiest 2-minute starter move I can do right now?"
      }
    ]
  }
];
