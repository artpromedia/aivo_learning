---
status: current
owner: product
last_verified: 2026-12-18
---

# Aivo rebuild pack

This folder defines the refocused Aivo and how to rebuild it with Google AI Studio.

The working copy of these documents is in `artpromedia/aivo-core-prod`, and paths under `kit/`, `content/`, `content-src/` and `docs/legacy/` are in that repository. `aivo_learning` keeps a copy for reference.

The refocus serves learners in pre-K to grade 12 and keeps five subjects (Math, English, Science, Speech, Social-Emotional Learning) with one guide, the Cloud Coach, in place of tutors, a homework helper, the assessments that build each learner's profile (parent, caregiver, teacher, therapist and the learner's own baseline), and the school, district, partner and platform-admin journeys. Everything else is deferred or dropped.

| Document                                                   | Read it for                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [01-PRD.md](./01-PRD.md)                                   | What the product must do: rules, users, requirements with IDs, design, accessibility, privacy, AI, release plan, launch personas and owner decisions                                                          |
| [02-ARCHITECTURE.md](./02-ARCHITECTURE.md)                 | How the rebuilt system is structured: one repository, three Cloud Run services, Postgres, Firebase Authentication, Gemini on Vertex AI, and the "kit" of tested code lifted from aivo_learning                |
| [03-KEEP-PORT-DROP.md](./03-KEEP-PORT-DROP.md)             | The fate of every aivo_learning feature and component, with paths, and what has moved into this repository                                                                                                    |
| [04-AI-STUDIO-BUILD-PLAN.md](./04-AI-STUDIO-BUILD-PLAN.md) | Phase 0 preparation, the project instructions for AI Studio, thirteen build prompts with checks, and a mobile track for the Flutter apps                                                                      |
| [05-FOLLOW-UP-PROMPTS.md](./05-FOLLOW-UP-PROMPTS.md)       | A review of the first AI Studio build (`aivo-core-prod` at commit `2603022`), the repairs to make outside AI Studio, added project rules, twenty-three follow-up prompts with checks, and the owner's answers |

Order of work: the owner's decisions are recorded in PRD section 17, phase 0 prepares the new repository, then the build prompts run in order. After the first build, the repairs and follow-up prompts in 05 run in order.
