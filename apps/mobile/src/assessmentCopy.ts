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
  // --- Extended intake (matches @/lib/assessment/instrument new sections) ---
  communicationMode: { eyebrow: "Communication", title: "How they share ideas.", sub: "Knowing how your child communicates lets every activity meet them there.", say: "I’ll meet them where they communicate.", q: { q: "How does your child communicate most often?" } },
  deviceInteraction: { eyebrow: "Access", title: "How they reach the screen.", sub: "We adapt the controls so the activity tests understanding, not dexterity.", say: "I’ll adapt the controls to them.", q: { q: "How do they interact with a device or screen?" } },
  responseMethod: { eyebrow: "Responding", title: "How they answer.", sub: "We accept answers in the way that works for them.", say: "Any way they answer works for me.", q: { q: "How do they prefer to respond or make choices?" } },
  diagnoses: { eyebrow: "Background", title: "What you’d like us to know.", sub: "Documented background — used to personalize supports, never to limit expectations.", say: "Context helps me personalize, never label.", q: { q: "Any diagnoses you’d like to share? (optional)" } },
  services: { eyebrow: "Supports", title: "Who’s already helping.", sub: "Knowing the team helps us complement, not duplicate, their work.", say: "I’ll work with their team.", q: { q: "Are they getting any of these supports or therapies?" } },
  writing: { eyebrow: "Writing", title: "How writing feels.", sub: "A gut sense is perfect — we fine-tune from real work.", say: "We’ll start gently with writing.", q: { q: "How does writing feel right now?" } },
  motorAccess: { eyebrow: "Hands-on access", title: "Using the materials.", sub: "Hands-on support needs never imply anything about understanding.", say: "Support with materials, not ideas.", q: { q: "How much hands-on support do they need to use materials?" } },
  frustration: { eyebrow: "Frustration", title: "What makes it hard.", sub: "Knowing the triggers lets us design calmer activities and recovery.", say: "I’ll design around what’s hard.", q: { q: "What tends to lead to frustration?" } },
  accommodations: { eyebrow: "Supports that help", title: "What already works.", sub: "We carry forward what already helps.", say: "I’ll keep what works.", q: { q: "Which supports already help them?" } },
  pace: { eyebrow: "Pace", title: "The right speed.", sub: "We keep the pace comfortable and adjust as we learn.", say: "I’ll keep the pace comfortable.", q: { q: "What learning pace feels best?" } },
  parentConcerns: { eyebrow: "Your priorities", title: "What to watch.", sub: "These guide what we look at — questions to explore, not conclusions.", say: "I’ll keep an eye on what matters to you.", q: { q: "What would you most like us to keep an eye on?" } },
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
  // communication mode
  verbal: "Speaks in words", aac_device: "Uses an AAC device", sign_language: "Uses sign language", limited_verbal: "A few words", non_verbal: "Communicates without speech", pre_symbolic: "Pre-symbolic",
  // device interaction + motor access ratings
  independent: "Independent", with_prompts: "Independent with prompts", guided: "Guided/hand-steadied", switch_access: "Switch access", eye_gaze: "Eye-gaze", partner_assisted: "Partner-assisted", hand_over_hand: "Hand-over-hand",
  // response method
  typing: "Typing", voice: "Voice", touch_select: "Touch to choose", switch_scan: "Switch scanning", partner_response: "Tells a partner",
  // diagnoses (documented background)
  autism_spectrum: "Autism spectrum", adhd: "ADHD", dyslexia: "Dyslexia", dyscalculia: "Dyscalculia", dysgraphia: "Dysgraphia", speech_language: "Speech/language", sensory_processing: "Sensory processing", intellectual_disability: "Intellectual disability", other: "Something else",
  // services
  speech_therapy: "Speech therapy", occupational_therapy: "Occupational therapy", physical_therapy: "Physical therapy", counseling: "Counseling", aba: "ABA", tutoring: "Tutoring", rti_mtss: "RTI/MTSS",
  // motor access
  emerging: "Emerging", with_support: "With support", significant_support: "Significant support",
  // frustration triggers
  transitions: "Transitions", unexpected_change: "Unexpected change", hard_tasks: "Tasks too hard", loud_environments: "Loud environments", time_pressure: "Time pressure", social_demands: "Social demands", sensory_overload: "Sensory overload",
  // accommodations
  extended_time: "Extended time", read_aloud: "Read-aloud", speech_to_text: "Speech-to-text", large_print: "Large print", movement_breaks: "Movement breaks", quiet_space: "Quiet space", visual_supports: "Visual supports",
  // pace
  slow: "Slow and steady", steady: "Steady", fast: "Quick",
  // parent concerns
  academicProgress: "Academic progress", socialInteraction: "Social interaction", behavior: "Behavior", anxiety: "Anxiety", motivation: "Motivation", frustration: "Frustration",
};

/** Emoji per option id — a lightweight visual without pulling icon deps into the form. */
export const OPTION_EMOJI: Record<string, string> = {
  math: "🔢", reading: "📖", writing: "✏️", science: "🔬", social: "💬", coding: "💻",
  booksStories: "📚", building: "🧱", artDrawing: "🎨", music: "🎵", space: "🚀", sports: "⚽",
  loudNoises: "🔊", brightLights: "☀️", crowds: "👥", textures: "🧶", smells: "👃", touch: "✋",
  movementBreaks: "🤸", quietSpace: "🤫", shortTasks: "✅", visualTimer: "⏱️", fidgetToy: "🌀", rewards: "⭐",
  readingConfidence: "📖", stayingFocused: "🎯", enjoyingMath: "🔢", writingSpelling: "✏️", makingFriends: "🤝", independence: "🌟",
};
