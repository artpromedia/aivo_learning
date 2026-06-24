/**
 * Mobile copy for the SHARED learner assessment instrument.
 *
 * The structure (section keys, question ids, option ids) comes from the single
 * source of truth — @/lib/assessment/instrument — which the web app also uses.
 * Mobile only supplies English display strings keyed to those SAME ids, so the
 * data mobile persists is identical to web's (same `${section}.${field}` keys,
 * same option values) and a learner's assessment is comparable across apps.
 */
export const SECTION_COPY: Record<
  string,
  { eyebrow: string; title: string; sub: string; say: string; q: Record<string, string> }
> = {
  focus: {
    eyebrow: "Focus areas",
    title: "Where should we begin?",
    sub: "Pick the subjects you’d most like AIVO to focus on first — you can change these anytime.",
    say: "Let’s start with what matters most to you.",
    q: { q: "What should we focus on first?" },
  },
  interests: {
    eyebrow: "What they love",
    title: "What lights them up?",
    sub: "AIVO weaves your child’s favorite things into examples, so lessons feel like play.",
    say: "I love learning what makes them light up!",
    q: { q: "Pick a few favorite things." },
  },
  sensory: {
    eyebrow: "Sensory profile",
    title: "Understanding their world.",
    sub: "Knowing what feels overwhelming helps us create a calmer, more focused learning space.",
    say: "I use these to keep lessons never too loud or surprising.",
    q: { q: "What sensory inputs can feel overwhelming?", q2: "How do they respond to unexpected changes in routine?" },
  },
  energy: {
    eyebrow: "Focus & energy",
    title: "How they stay in flow.",
    sub: "A few details about attention so sessions stay comfortable and just the right length.",
    say: "This helps me keep the energy just right.",
    q: { q: "What helps them focus best?" },
  },
  comfort: {
    eyebrow: "Comfort levels",
    title: "How things feel today.",
    sub: "No tests — just a gut sense of where reading and math are right now.",
    say: "No tests here — just how things feel right now.",
    q: { qReading: "How does reading feel?", qMath: "How does math feel?" },
  },
  goals: {
    eyebrow: "Goals",
    title: "What you’re hoping for.",
    sub: "Tell us what would feel like a win. AIVO shapes the plan around it.",
    say: "Almost there! Then I’ll build their plan.",
    q: { q: "What would you love help with?" },
  },
};

export const HELPER_LABELS: Record<string, string> = {
  selectAll: "Select all that apply.",
  pickClosest: "Pick the closest one.",
};

export const OPTION_LABELS: Record<string, string> = {
  // focus subjects
  math: "Math", reading: "Reading", writing: "Writing", science: "Science", social: "Social skills", coding: "Coding",
  // interests
  booksStories: "Books & stories", building: "Building", artDrawing: "Art & drawing", music: "Music", space: "Space", sports: "Sports",
  // sensory sensitivities
  loudNoises: "Loud noises", brightLights: "Bright lights", crowds: "Crowded spaces", textures: "Certain textures", smells: "Strong smells", touch: "Unexpected touch",
  // change response
  calm: "Stays calm", headsUp: "Likes a heads-up", tricky: "Finds it tricky", depends: "Depends on the day",
  // energy supports
  movementBreaks: "Movement breaks", quietSpace: "A quiet space", shortTasks: "Short tasks", visualTimer: "A visual timer", fidgetToy: "A fidget toy", rewards: "Earning rewards",
  // comfort
  new: "Just starting", buildingLevel: "Building", ongrade: "On grade", loves: "Loves it",
  // goals
  readingConfidence: "Reading confidence", stayingFocused: "Staying focused", enjoyingMath: "Enjoying math", writingSpelling: "Writing & spelling", makingFriends: "Making friends", independence: "Independence",
};

/** Emoji per option id — a lightweight visual without pulling icon deps into the form. */
export const OPTION_EMOJI: Record<string, string> = {
  math: "🔢", reading: "📖", writing: "✏️", science: "🔬", social: "💬", coding: "💻",
  booksStories: "📚", building: "🧱", artDrawing: "🎨", music: "🎵", space: "🚀", sports: "⚽",
  loudNoises: "🔊", brightLights: "☀️", crowds: "👥", textures: "🧶", smells: "👃", touch: "✋",
  movementBreaks: "🤸", quietSpace: "🤫", shortTasks: "✅", visualTimer: "⏱️", fidgetToy: "🌀", rewards: "⭐",
  readingConfidence: "📖", stayingFocused: "🎯", enjoyingMath: "🔢", writingSpelling: "✏️", makingFriends: "🤝", independence: "🌟",
};
