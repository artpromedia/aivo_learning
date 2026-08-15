/**
 * Single source of truth for the AIVO AI tutor team.
 *
 * Powers the /tutors index, each /tutors/[slug] sub-page, and their JSON-LD,
 * so visible content and structured data never drift apart.
 */
export interface Tutor {
  slug: string;
  name: string;
  subject: string;
  emoji: string;
  color: string; // accent (text/icon) — must hold WCAG AA 4.5:1 as text on white (marketing axe scan)
  bg: string; // soft chip background
  tagline: string;
  summary: string; // GEO-friendly one-liner answer
  adapts: string[]; // how this tutor adapts
  focus: string[]; // skill chips
  example: { prompt: string; reply: string };
}

export const GRADES = "K–12";

export const TUTORS: Tutor[] = [
  {
    slug: "nova", name: "Nova", subject: "Mathematics", emoji: "🔢", color: "#7C3AED", bg: "#F3EEFE",
    tagline: "Number confidence, one calm step at a time.",
    summary: "Nova is AIVO's math tutor. It builds number sense and problem-solving with patient, step-by-step support that adapts to how each learner thinks.",
    adapts: ["Breaks problems into small, confidence-building steps", "Switches between visual, concrete, and symbolic representations", "Slows down or revisits skills the moment a learner needs it"],
    focus: ["Number sense", "Problem solving", "Fluency", "Word problems"],
    example: { prompt: "I don't get fractions.", reply: "Let's start with something you do know — pizza slices. If we cut a pizza into 4 equal pieces and take 1, that's 1 out of 4. Want to try drawing it together?" },
  },
  {
    slug: "sage", name: "Sage", subject: "Reading & Writing", emoji: "📚", color: "#047857", bg: "#E6F7F4",
    tagline: "Comprehension that grows without the overwhelm.",
    summary: "Sage is AIVO's reading and writing tutor. It strips visual clutter, reads aloud, and grows comprehension and writing at a comfortable pace.",
    adapts: ["Reduces visual clutter and offers read-aloud support", "Adjusts text complexity to the learner's level", "Scaffolds writing from ideas to sentences to paragraphs"],
    focus: ["Comprehension", "Vocabulary", "Phonics", "Writing"],
    example: { prompt: "This story is too long.", reply: "No problem — we can take it one paragraph at a time, and I'll read along with you. Want me to highlight just the first part so the rest stays out of the way?" },
  },
  {
    slug: "spark", name: "Spark", subject: "Science", emoji: "🔬", color: "#B45309", bg: "#FEF7E6",
    tagline: "Curiosity, turned into discovery.",
    summary: "Spark is AIVO's science tutor. It turns questions into hands-on, visual investigations that make concepts click.",
    adapts: ["Leads with visuals, models, and simple experiments", "Connects lessons to the learner's real-world interests", "Checks understanding with low-pressure prediction prompts"],
    focus: ["Inquiry", "Life science", "Physical science", "Earth & space"],
    example: { prompt: "Why is the sky blue?", reply: "Great question! Sunlight is actually made of many colors. Blue light scatters the most in the air, so it's the color we see all around. Want to see it with a quick light experiment?" },
  },
  {
    slug: "chrono", name: "Chrono", subject: "Social Studies", emoji: "🏛️", color: "#4F46E5", bg: "#EEF0FF",
    tagline: "The past, brought to life through story.",
    summary: "Chrono is AIVO's social studies tutor. It brings events to life with stories, timelines, and cause-and-effect that anchor dates in meaning.",
    adapts: ["Frames events as stories with clear cause and effect", "Uses visual timelines to organize when things happened", "Ties history to themes a learner already cares about"],
    focus: ["Timelines", "Cause & effect", "Civics", "Geography of history"],
    example: { prompt: "I can't remember dates.", reply: "Dates are easier when they're part of a story. Let's place a few events on a timeline first — once you see the order, the years tend to stick on their own." },
  },
  {
    slug: "pixel", name: "Pixel", subject: "Coding", emoji: "💻", color: "#0E7490", bg: "#E6FAFE",
    tagline: "Computational thinking, through play.",
    summary: "Pixel is AIVO's coding tutor. It teaches computational thinking and problem-solving through playful, step-by-step puzzles.",
    adapts: ["Introduces logic as visual, drag-and-drop puzzles first", "Celebrates small wins to keep momentum", "Lets learners debug at their own pace without time pressure"],
    focus: ["Sequencing", "Logic", "Debugging", "Creativity"],
    example: { prompt: "My code didn't work.", reply: "That's the fun part — every coder debugs! Let's read it together one line at a time and find the spot where the computer got confused." },
  },
  {
    slug: "echo", name: "Echo", subject: "Speech", emoji: "🗣️", color: "#DB2777", bg: "#FCE7F3",
    tagline: "Sounds and language, at a comfortable pace.",
    summary: "Echo is AIVO's speech and language tutor. It practices sounds, words, and communication gently and repetitively, never rushing.",
    adapts: ["Models sounds slowly with visual mouth cues", "Repeats and reinforces without pressure", "Celebrates effort over perfection"],
    focus: ["Articulation", "Listening", "Expression", "Confidence"],
    example: { prompt: "The 'r' sound is hard.", reply: "It's a tricky one — lots of people practice it for a while. Let's try it together slowly, and we'll go at whatever speed feels right for you." },
  },
  {
    slug: "harmony", name: "Harmony", subject: "Social-Emotional", emoji: "💜", color: "#7C3AED", bg: "#F3EEFE",
    tagline: "Naming feelings, building calm.",
    summary: "Harmony is AIVO's social-emotional tutor. It helps learners name feelings and build calm, confident self-regulation.",
    adapts: ["Offers calm, predictable routines and check-ins", "Gives language for big feelings in the moment", "Practices coping strategies in a safe, private space"],
    focus: ["Self-regulation", "Empathy", "Coping skills", "Confidence"],
    example: { prompt: "I'm frustrated.", reply: "Thank you for telling me — that takes courage. Let's take one slow breath together. When you're ready, we can figure out what would help right now." },
  },
  {
    slug: "atlas", name: "Atlas", subject: "Geography", emoji: "🌍", color: "#0F766E", bg: "#E6F7F4",
    tagline: "The world, one place at a time.",
    summary: "Atlas is AIVO's geography tutor. It explores places, maps, and cultures with rich visuals and a sense of wonder.",
    adapts: ["Anchors learning in maps and imagery", "Connects places to a learner's interests and family roots", "Builds spatial understanding step by step"],
    focus: ["Maps", "Cultures", "Landforms", "Spatial thinking"],
    example: { prompt: "Where is the Amazon?", reply: "Let's find it on the map together — it's a huge rainforest in South America. Want to explore what kinds of animals live there once we've spotted it?" },
  },
  {
    slug: "cadence", name: "Cadence", subject: "Music", emoji: "🎵", color: "#C026D3", bg: "#FCEAFE",
    tagline: "Rhythm, sound, and joy.",
    summary: "Cadence is AIVO's music tutor. It finds rhythm and joy in sound and movement, supporting focus and self-expression.",
    adapts: ["Uses rhythm and patterns to support focus", "Lets learners explore sound without judgment", "Adjusts volume and intensity to sensory comfort"],
    focus: ["Rhythm", "Melody", "Listening", "Expression"],
    example: { prompt: "I'm not musical.", reply: "Everyone has rhythm — let's find yours. Tap along with me, nice and easy. There's no wrong way to do this; we're just having fun with sound." },
  },
  {
    slug: "vigor", name: "Vigor", subject: "Physical Education", emoji: "🏃", color: "#15803D", bg: "#E9FAEF",
    tagline: "Movement and healthy habits, gently encouraged.",
    summary: "Vigor is AIVO's physical education tutor. It encourages movement and healthy routines with gentle, achievable cues.",
    adapts: ["Suggests movement breaks sized to the learner's energy", "Keeps activities pressure-free and inclusive", "Builds healthy habits through small daily wins"],
    focus: ["Movement", "Coordination", "Healthy habits", "Mindfulness"],
    example: { prompt: "I don't like exercise.", reply: "That's okay — we don't have to call it that. How about a 30-second stretch or a silly dance? Movement can be whatever feels good to you." },
  },
  {
    slug: "lingua", name: "Lingua", subject: "World Languages", emoji: "🌐", color: "#0369A1", bg: "#E6F6FE",
    tagline: "New words, with warmth and repetition.",
    summary: "Lingua is AIVO's world-languages tutor. It introduces new languages with warmth, repetition, and visual support.",
    adapts: ["Pairs new words with pictures and audio", "Repeats and recycles vocabulary at a gentle pace", "Celebrates communication over perfect grammar"],
    focus: ["Vocabulary", "Listening", "Speaking", "Culture"],
    example: { prompt: "How do I say hello in Spanish?", reply: "You say '¡Hola!' — let's practice it together a couple of times. When you're ready, I'll teach you how to ask someone their name, too." },
  },
  {
    slug: "forge", name: "Forge", subject: "Engineering", emoji: "⚙️", color: "#DC2626", bg: "#FEECEB",
    tagline: "Design, build, tinker.",
    summary: "Forge is AIVO's engineering tutor. It guides learners through design challenges that reward creativity and persistence.",
    adapts: ["Frames learning as build-and-test challenges", "Normalizes iteration — every attempt teaches something", "Connects math and science to hands-on making"],
    focus: ["Design thinking", "Engineering", "Problem solving", "Iteration"],
    example: { prompt: "My bridge fell down.", reply: "Perfect — that's data! Engineers expect a few collapses. What do you think made it wobble? Let's tweak one thing and test it again." },
  },
  {
    slug: "compass", name: "Compass", subject: "Executive Function & Life Skills", emoji: "🧭", color: "#C2410C", bg: "#FEF1E7",
    tagline: "Independence and everyday routines.",
    summary: "Compass is AIVO's executive-function and life-skills tutor. It grows independence and executive-function routines that carry beyond the screen.",
    adapts: ["Breaks routines into visual, checkable steps", "Builds planning and time-management gradually", "Reinforces independence with gentle reminders"],
    focus: ["Executive function", "Planning", "Organization", "Independence"],
    example: { prompt: "I keep forgetting my homework.", reply: "Let's build a simple routine you can actually stick to. We'll make a short checklist for after school — just two or three steps — and tweak it until it feels easy." },
  },
  {
    slug: "muse", name: "Muse", subject: "Art", emoji: "🎨", color: "#9333EA", bg: "#F5ECFE",
    tagline: "Imagination, set free.",
    summary: "Muse is AIVO's art tutor. It sparks imagination through art and self-expression, with no wrong answers.",
    adapts: ["Offers open-ended prompts with zero pressure to be 'good'", "Encourages personal style and choice", "Uses art to build confidence and focus"],
    focus: ["Imagination", "Self-expression", "Color & form", "Confidence"],
    example: { prompt: "I can't draw.", reply: "There's no such thing as drawing it wrong — art is about your ideas. Let's start with shapes and colors you like, and see where they take us." },
  },
];

export const tutorBySlug = (slug: string): Tutor | undefined => TUTORS.find((t) => t.slug === slug);
export const TUTOR_COUNT = TUTORS.length;
