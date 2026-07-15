/**
 * Social-Emotional Learning, K-2 band — Fall 2026.
 *
 * Hand-authored SEL pack anchored on `casel-sel-k2`: naming feelings from
 * faces and body clues, calming strategies sized to the feeling, taking a
 * friend's perspective, joining play with words, and safe choices with
 * strangers. Sequence: feelings-in-the-body hook → guided identification
 * and strategy items → a stretch item on matching a strategy to a small
 * feeling. Complements sel-k-fall-2026 with new scenarios.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const HAPPY_FACE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='24' fill='#fd5' stroke='#a80' stroke-width='2'/><circle cx='22' cy='24' r='3' fill='#333'/><circle cx='38' cy='24' r='3' fill='#333'/><path d='M18 36 q12 12 24 0' stroke='#333' stroke-width='3' fill='none'/></svg>`;
const SAD_FACE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='24' fill='#fd5' stroke='#a80' stroke-width='2'/><circle cx='22' cy='24' r='3' fill='#333'/><circle cx='38' cy='24' r='3' fill='#333'/><path d='M18 42 q12 -12 24 0' stroke='#333' stroke-width='3' fill='none'/><path d='M40 30 q2 4 0 6' stroke='#39c' stroke-width='2' fill='none'/></svg>`;
const SURPRISED_FACE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='24' fill='#fd5' stroke='#a80' stroke-width='2'/><circle cx='22' cy='24' r='3' fill='#333'/><circle cx='38' cy='24' r='3' fill='#333'/><circle cx='30' cy='40' r='5' fill='none' stroke='#333' stroke-width='3'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "sel-k2-fall-2026",
  title: "Social-Emotional Learning · K-2 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "K",
  skillGraphRefs: ["casel-sel-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-happy-face",
      kind: "inline_svg",
      src: HAPPY_FACE_SVG,
      alt: "A yellow face with a big smile.",
    },
    {
      id: "img-sad-face",
      kind: "inline_svg",
      src: SAD_FACE_SVG,
      alt: "A yellow face with a frown and a small tear.",
    },
    {
      id: "img-surprised-face",
      kind: "inline_svg",
      src: SURPRISED_FACE_SVG,
      alt: "A yellow face with wide eyes and a round open mouth.",
    },
  ],
  activities: [
    {
      id: "sel-k2-001",
      title: "Feelings live in our bodies",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      prompt:
        "Feelings show up in our bodies. A worried tummy can feel fluttery. An angry body can feel hot and tight. When we notice a feeling and name it, we can choose what to do next.",
      difficulty: "intro",
    },
    {
      id: "sel-k2-002",
      title: "Find the sad face",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      prompt: "Look at the faces. Tap the face that shows SAD.",
      difficulty: "core",
      assetRefs: ["img-happy-face", "img-sad-face", "img-surprised-face"],
      choices: [
        { id: "sad", label: "Sad face", correct: true },
        { id: "happy", label: "Happy face", correct: false },
        { id: "surprised", label: "Surprised face", correct: false },
      ],
    },
    {
      id: "sel-k2-003",
      title: "Cool down the volcano",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      prompt:
        "Your block tower crashes before you finish it. Your body feels hot and tight. What can help FIRST?",
      difficulty: "core",
      choices: [
        {
          id: "breathe",
          label: "Smell-the-flower breath in, blow-the-candle breath out",
          correct: true,
        },
        { id: "kick", label: "Kick the blocks across the rug", correct: false },
        { id: "hold", label: "Hold your breath until the feeling goes away", correct: false },
      ],
    },
    {
      id: "sel-k2-004",
      title: "How does Milo feel?",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      prompt:
        "Milo has been waiting a long, long time for a turn on the swing. His arms are crossed and he is stomping his foot. How might Milo feel?",
      difficulty: "core",
      choices: [
        { id: "frustrated", label: "Frustrated", correct: true },
        { id: "sleepy", label: "Sleepy", correct: false },
        { id: "excited", label: "Excited", correct: false },
      ],
    },
    {
      id: "sel-k2-005",
      title: "Words that open the door",
      skillId: "casel.k2.relationship.share",
      type: "voice",
      prompt: "Some friends are building a zoo with blocks. What can you SAY to join their game?",
      expectedAnswer: "can i play|can i play with you|do you want to play|may i play|can i join|can i build with you",
      difficulty: "core",
    },
    {
      id: "sel-k2-006",
      title: "The safe choice",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      prompt:
        "At the playground, a grown-up you do not know says, 'Come help me find my puppy.' What is the SAFE choice?",
      difficulty: "core",
      choices: [
        {
          id: "tell",
          label: "Stay where you are and tell your trusted grown-up right away",
          correct: true,
        },
        { id: "go", label: "Go with them — puppies need help fast", correct: false },
        { id: "secret", label: "Help them, but keep it a secret", correct: false },
      ],
    },
    {
      id: "sel-k2-007",
      title: "Match the strategy to the feeling",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      prompt:
        "You feel a LITTLE nervous before sharing at circle time — like one butterfly, not a whole swarm. Which strategy fits this small feeling?",
      difficulty: "stretch",
      choices: [
        { id: "one-breath", label: "Take one slow breath and give it a try", correct: true },
        { id: "run", label: "Run out of the room", correct: false },
        { id: "never", label: "Decide never to talk at circle time again", correct: false },
      ],
    },
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

export const selK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["casel-sel-k2"],
  releaseNotes:
    "Initial authored release of Social-Emotional Learning · K-2 · Fall 2026.",
});
