export const goals = [
  {
    id: "practice",
    title: "Independent practice",
    question: "Can students try a new problem on their own?",
    task: "Choose two related tasks of similar difficulty. Let students attempt the first before offering a hint.",
    observation:
      "Record whether students begin the second task independently, ask for a cue or work with an adult.",
    message: "Which parts can students try independently after a guided example?",
  },
  {
    id: "supports",
    title: "Learning supports",
    question: "Which prompts help students get started?",
    task: "Choose one activity and ask teachers to try a familiar support, such as showing one worked example.",
    observation:
      "Compare observations from two practice sessions. Note what the teacher offered and how the student responded.",
    message: "How can our team compare the prompts students need across two practice sessions?",
  },
  {
    id: "routines",
    title: "Classroom routines",
    question: "Where does a lesson fit into the school day?",
    task: "Choose a class period and a device setup. Ask a teacher to walk through sign-in, practice and the return to class.",
    observation:
      "Note setup time, interruptions and the points where an adult had to step in. Review those notes with staff.",
    message: "Can we walk through classroom setup, staff time and the return to regular instruction?",
  },
] as const;

export const support = [
  {
    id: "access",
    label: "Access to the task",
    question: "Can we test a specific lesson with the keyboard, switch or screen reader our students use?",
  },
  {
    id: "language",
    label: "Language and instructions",
    question: "Which instructions can we review in the language and format our students need?",
  },
  {
    id: "pace",
    label: "Pace and breaks",
    question: "What happens to unfinished work when a student pauses and comes back?",
  },
  {
    id: "response",
    label: "Showing understanding",
    question: "Can a student respond by selecting a picture or using a communication device for this task?",
  },
  {
    id: "review",
    label: "Team review",
    question: "What can a teacher and family review together, and who can access those observations?",
  },
] as const;

export const partners = [
  {
    id: "providers",
    label: "Learning and service providers",
    role: "provider",
    icon: "heart-handshake",
    title: "Where does practice fit between sessions?",
    body: "Describe the kind of instruction you offer and who would guide practice at home. Bring one example of a task without identifying a learner.",
    message: "We would like to discuss how practice between sessions might work for the families we serve.",
  },
  {
    id: "foundations",
    label: "Foundations and funders",
    role: "foundation",
    icon: "users",
    title: "Who should a funded project reach?",
    body: "Outline the community you hope to serve, the funding period and how you would decide whether to renew support. Consider what a group summary would need to show.",
    message: "We would like to discuss funding access for a group of families.",
  },
  {
    id: "government",
    label: "Government and public agencies",
    role: "other",
    icon: "landmark",
    title: "Which local requirements shape the project?",
    body: "Start with the public need and the region. Identify who handles procurement, language access and privacy review, and what they need before considering a pilot.",
    message: "We would like to discuss a public-sector project and our local review requirements.",
  },
  {
    id: "research",
    label: "Researchers",
    role: "research",
    icon: "book-open",
    title: "What question could a study answer?",
    body: "Describe your question, methods and review process. Discuss permissions, data access and publication terms before proposing any work with learners.",
    message: "We would like to explore a research question and the review process it would require.",
  },
  {
    id: "referral",
    label: "Referral and advocacy groups",
    role: "referral",
    icon: "message-circle",
    title: "What do families need to know before deciding?",
    body: "Tell us how your organization shares resources and what questions families ask most often. Discuss how to explain the relationship clearly in any materials.",
    message: "We would like to discuss how to introduce Aivo to the families we serve.",
  },
] as const;
