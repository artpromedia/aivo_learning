export interface FeelingExample {
  scene: string;
  clues: [string, string];
  feelings: [string, string];
  excluded: string;
  question: string;
}
export interface HarmonyFeelingSpec {
  construct: string;
  demo: FeelingExample;
  guided: FeelingExample;
  fresh: FeelingExample;
  why: string;
  misconception?: "face_proves_feeling" | "one_feeling_only" | "single_clue_certainty";
}
function example(scene: string, first: string, second: string, a: string, b: string, excluded: string, question = "What words fit how you feel?"): FeelingExample {
  return { scene, clues: [first, second], feelings: [a, b], excluded, question };
}
export const HARMONY_FEELING_SPECS: Record<string, HarmonyFeelingSpec> = {
  "aivo.sel.1.wider-feeling-words": {
    construct: "Use more feeling words",
    demo: example("Ari finishes a tall block tower.", "Ari says: I like what I made.", "Ari says: I feel peaceful now that the tower stands.", "proud", "calm", "frustrated"),
    guided: example("Bo waits for a turn with the paint.", "Bo says: Waiting is hard.", "Bo says: I keep wondering if my turn will come.", "frustrated", "worried", "calm"),
    fresh: example("Cy finds a lost toy.", "Cy says: I am glad it is here.", "Cy says: Whew, finding it feels good.", "happy", "relieved", "angry"),
    why: "Proud means pleased with something you did. A person can feel calm at the same time. Ask instead of guessing from a face.",
  },
  "aivo.sel.2.feeling-when-frame": {
    construct: "Link a feeling to a moment",
    demo: example("Dee says: I felt this when my seed grew.", "Dee says: I was glad to see a leaf.", "Dee says: I feel eager to see what grows next.", "happy", "curious", "angry"),
    guided: example("Em says: I felt this when my drawing tore.", "Em says: I wanted to keep it.", "Em says: Fixing this tear is making me cross.", "sad", "frustrated", "proud"),
    fresh: example("Flo says: I felt this when I found my book.", "Flo says: I could stop worrying.", "Flo says: Reading my book feels good again.", "relieved", "happy", "angry"),
    why: "When names the moment. The person's words link feelings to that moment, not to how their face looks.",
  },
  "aivo.sel.2.rate-feeling-size": {
    construct: "Feeling size is a person's own report",
    demo: example("Gia marks small on an optional feeling scale.", "Gia says: I am a little unsure about the puzzle.", "Gia says: Finding out how the pieces fit feels fun.", "uncertain", "curious", "angry"),
    guided: example("Hal marks big on an optional feeling scale.", "Hal says: I really miss my old room.", "Hal says: Thinking about the new room makes me want to hide.", "sad", "worried", "excited"),
    fresh: example("Ira skips the feeling-size scale.", "Ira says: I am pleased with my picture.", "Ira says: I feel like celebrating my picture.", "proud", "excited", "angry"),
    why: "Small, medium and big are optional words for intensity. Only the person can report their feeling size; skipping is okay.",
  },
  "aivo.sel.3.two-feelings-at-once": {
    construct: "Two feelings can fit one moment",
    demo: example("Jay gets ready for a new club.", "Jay says: I cannot wait to build things.", "Jay says: Meeting so many new people makes my stomach flutter.", "excited", "nervous", "calm"),
    guided: example("Kai finishes a play with friends.", "Kai says: I liked our show.", "Kai says: I feel sad that rehearsals are over.", "proud", "sad", "angry"),
    fresh: example("Lee moves to a new classroom.", "Lee says: I want to explore it.", "Lee says: Whew, knowing a friend is here helps me settle.", "curious", "relieved", "worried"),
    why: "Mixed feelings are not a mistake. Keep both words when the person's clues support both.",
  },
  "aivo.sel.4.exact-feeling-words": {
    construct: "Choose precise feeling vocabulary",
    demo: example("Mika's model breaks after many attempts.", "Mika says: This obstacle is wearing on me.", "Mika says: I feel let down after all that work.", "frustrated", "disappointed", "scared"),
    guided: example("Noor's suggestion is used in the class garden.", "Noor says: My contribution mattered.", "Noor says: I feel thankful that the group listened.", "proud", "grateful", "resentful"),
    fresh: example("Oli receives instructions for a new game.", "Oli says: I do not understand the steps yet.", "Oli says: Learning how this game works sounds fun.", "confused", "curious", "furious"),
    why: "Frustrated names a blocked effort; disappointed names an outcome below a hope. Specific words can overlap without proving a person's whole experience.",
  },
  "aivo.sel.4.think-feel-do-triangle": {
    construct: "Separate thought, feeling and action",
    demo: example("Paz thinks the model may fall and asks for a base.", "Paz reports concern about it falling.", "Paz says: I feel drawn to finding out what makes it steady.", "worried", "curious", "angry"),
    guided: example("Quin thinks a partner forgot the plan and sends a question.", "Quin reports feeling let down.", "Quin says: I feel unsettled until I know what happened.", "disappointed", "uncertain", "pleased"),
    fresh: example("Ren thinks a revision may work and tries a new draft.", "Ren reports hope about the change.", "Ren says: Trying the new draft feels exciting.", "hopeful", "excited", "afraid"),
    why: "A thought is an interpretation, a feeling is an experience, and an action is what someone does. An action alone does not prove a feeling.",
  },
  "aivo.sel.5.week-feelings-log": {
    construct: "Describe a pattern without assuming its cause",
    demo: example("Sam's fictional log has three entries after art.", "Each entry says: pleased with my work.", "Two entries say: I feel peaceful after making art.", "proud", "calm", "angry"),
    guided: example("Tao's fictional log has two entries before a new game.", "Both say: concerned about the rules.", "Both entries say: I feel eager for the game to start.", "worried", "excited", "bored"),
    fresh: example("Uma's fictional log has three entries after a puzzle.", "All say: glad I finished.", "Two entries say: Whew, I can relax now that it is finished.", "happy", "relieved", "disappointed"),
    why: "Repeated reports suggest a pattern, not a diagnosis or proof that an activity causes a feeling. Check with the person before planning a change.",
  },
  "aivo.sel.7.feeling-shaped-decision": {
    construct: "Notice a feeling's influence on a choice",
    demo: example("Val delays joining a debate and later reviews the choice.", "Val reports worry about being misunderstood.", "Val says: I feel drawn into the question and want to explore it.", "anxious", "curious", "indifferent"),
    guided: example("Wren accepts a project role quickly and reflects afterward.", "Wren reports eagerness to contribute.", "Wren says: Being asked made me feel valued.", "excited", "proud", "resentful"),
    fresh: example("Xan asks for time before replying to criticism.", "Xan reports disappointment with the feedback.", "Xan says: I can see a promising way forward in the revision.", "disappointed", "hopeful", "hopeless"),
    why: "A reported feeling can help explain a choice without excusing harm or determining the only possible action. Separate what is reported from what is inferred.",
  },
  "aivo.sel.8.media-mood-tracking": {
    construct: "Read before-and-after mood reports cautiously",
    misconception: "single_clue_certainty",
    demo: example("Yara's fictional media log compares two evenings.", "After each craft feed, Yara reports interest in trying an idea.", "Yara writes: I feel eager to try a craft tonight.", "curious", "excited", "bored"),
    guided: example("Zed records two check-ins after a comparison feed.", "Zed reports disappointment in a project.", "Zed writes: Thoughts about being judged keep circling.", "disappointed", "worried", "content"),
    fresh: example("Asha records a check-in after muting an account.", "Asha reports a sense of release.", "Asha writes: I feel at ease with my screen put away.", "relieved", "calm", "tense"),
    why: "Before-and-after reports can guide a small experiment; they do not establish that a feed caused a mood. Other events and missing entries matter.",
  },
  "aivo.sel.k.sort-situation-feelings": {
    construct: "Use words from a story as feeling clues",
    misconception: "face_proves_feeling",
    demo: example("Bea sees a new box.", "Bea says: I want to look.", "Bea says: Opening this feels fun!", "curious", "happy", "sad"),
    guided: example("Cam drops a toy.", "Cam says: I miss my toy.", "Cam says: My toy is gone. That worries me.", "sad", "worried", "happy"),
    fresh: example("Dev gets the toy back.", "Dev says: I am glad.", "Dev says: Whew. I feel peaceful now.", "happy", "calm", "mad"),
    why: "A story gives clues. A face alone cannot tell us for sure. We can ask.",
  },
  "casel.k2.self_awareness.feelings": {
    construct: "Name a feeling or choose a symbol",
    misconception: "face_proves_feeling",
    demo: example("Eli looks at a new game.", "Eli says: I want to play.", "Eli says: This game feels fun!", "excited", "happy", "sad"),
    guided: example("Fay looks for a lost hat.", "Fay says: I miss it.", "Fay says: I feel scared about losing my hat.", "sad", "scared", "happy"),
    fresh: example("Gus sits by a friend.", "Gus says: I feel still inside.", "Gus says: Being here feels good.", "calm", "happy", "mad"),
    why: "A person may pick more than one word or symbol. We ask; we do not decide from a face.",
  },
  "casel.sa.feelings.3": {
    construct: "Explore a range of feeling words",
    demo: example("Hope waits to show a project.", "Hope says: I like the work I did.", "Hope says: My friends are here with me, and I feel nervous about presenting.", "proud", "nervous", "lonely"),
    guided: example("Indy hears a plan for a surprise trip.", "Indy says: I want to know more.", "Indy says: This trip sounds exciting!", "curious", "excited", "angry"),
    fresh: example("Joss ends a busy day.", "Joss says: I am glad the hard part is over.", "Joss says: I feel at ease as I rest.", "relieved", "calm", "worried"),
    why: "Body sensations can be clues, but the same sensation can go with several feelings. Use the person's words and leave room to ask.",
  },
  "prek.sel.name-feeling": {
    construct: "Notice a feeling",
    demo: example("Kit has a ball.", "Kit says: Yay!", "Kit says: I feel like playing!", "happy", "excited", "sad", "How do you feel?"),
    guided: example("Lou lost a bear.", "Lou says: I miss it.", "Lou says: I feel scared.", "sad", "scared", "happy", "How do you feel?"),
    fresh: example("Mo rests on a mat.", "Mo says: I feel still.", "Mo says: Being here feels good.", "calm", "happy", "mad", "How do you feel?"),
    why: "We can ask. We can point. Two words can fit. You may skip.",
  },
  "aivo.social.11.review-mood-data": {
    construct: "Use mood records to propose a cautious experiment",
    demo: example("Nico reviews a fictional fortnight of check-ins after studio sessions.", "Five entries describe satisfaction with a contribution.", "Four entries say: I feel at ease and grateful for the shared time.", "proud", "calm", "resentful"),
    guided: example("Orla reviews fictional check-ins before application deadlines.", "Three entries report concern about uncertainty.", "Two entries say: These opportunities feel promising and worth pursuing.", "anxious", "hopeful", "indifferent"),
    fresh: example("Perry checks fictional records after trialling a quieter workspace.", "Two entries report release from tension.", "Both entries say: Returning to this workspace feels inviting.", "relieved", "curious", "afraid"),
    why: "Look for a repeated self-report, missing observations and alternative explanations. Propose one reversible routine experiment, then collect new reports rather than claiming causation.",
  },
};
