import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts) (speech-language specialist
 * review pending). See k12w5-prek-shared.ts.
 *
 * Educational communication evidence only: nothing here supports a clinical
 * diagnosis, a therapy outcome claim or an acoustic judgement. Articulation
 * and voice statements are recorded by a listening adult in play and are
 * explicitly qualified as adult-judged approximations. AAC, sign, gesture
 * and gaze are first-class response forms throughout.
 */
export const k12w5PreKSpeech = preKGraph({
  universeSubject: "speech",
  title: "Speech and communication: K12-5 PreK repair",
  skills: [
    {
      slug: "find-named-things",
      title: "Find what I hear",
      description: "I can look at or point to things, people and pictures when someone names them.",
      subDomain: "receptive-language",
      universeRefs: ["u.speech.aivo.receptive-language.prek.find-named-things"],
      entryPoint: true,
      evidence: [
        "With 2 to 3 familiar objects, people or pictures in view, the adult names one and the learner looks at, points to or touches it. Independent: 4 of 5 names located with no gesture from the adult. Prompted: located after the adult narrows to two choices. Record not observed if the learner is not attending.",
      ],
    },
    {
      slug: "follow-one-step",
      title: "Follow one direction",
      description: "I can follow a one-step direction like 'get the ball' without being shown.",
      subDomain: "receptive-language",
      universeRefs: ["u.speech.aivo.receptive-language.prek.follow-one-step"],
      prerequisites: ["find-named-things"],
      evidence: [
        "The adult gives one familiar direction ('get the ball', 'sit down', 'give me the cup') in a neutral voice without pointing or modelling, and the learner does or directs the action. Independent: 3 of 4 directions followed from the words alone. Prompted: followed after the adult adds a point or gesture. This is the one skill where the absence of a gesture defines independent; a gesture-supported response is always recorded as prompted.",
      ],
    },
    {
      slug: "show-position-words",
      title: "Put it in, on or under",
      description: "I can put an object in, on or under a box when I hear the word.",
      subDomain: "receptive-language",
      universeRefs: ["u.speech.aivo.receptive-language.prek.show-position-words"],
      prerequisites: ["follow-one-step"],
      evidence: [
        "With a toy and an open box, the adult says 'put it in / on / under' one at a time, and the learner places or directs the toy accordingly. Independent: all three positions correct from the spoken word alone. Prompted: correct after a picture card or point is added. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "request-with-words",
      title: "Ask with a word",
      description: "I can say or pick one word to ask for something I want or for help.",
      subDomain: "expressive-language",
      universeRefs: ["u.speech.aivo.expressive-language.prek.request-with-words"],
      prerequisites: ["find-named-things"],
      evidence: [
        "During snack or play with a wanted item in sight but out of reach, the learner requests it with a single spoken word or approximation, a sign or one AAC symbol (the item name, 'more', 'help' or 'open'). Independent: a word-level request on 3 of 4 opportunities after an expectant pause only. Prompted: request after the adult models the word or touches the symbol. Reaching alone is recorded as not yet, and is always honoured.",
      ],
    },
    {
      slug: "label-people-things",
      title: "Name people and things",
      description: "I can say or pick the names of people, things and actions in books and play.",
      subDomain: "expressive-language",
      universeRefs: ["u.speech.aivo.expressive-language.prek.label-people-things"],
      prerequisites: ["request-with-words"],
      evidence: [
        "When the adult points to a familiar person, object or action picture and waits, the learner labels it by speech, sign or AAC. Independent: 4 of 5 labels given with no model. Prompted: given after the adult offers the first sound or two choices. Word approximations and signs count; the evidence is labeling, not articulation.",
      ],
    },
    {
      slug: "two-word-combos",
      title: "Put two words together",
      description: "I can say or pick two words together like 'more juice' or 'daddy go'.",
      subDomain: "expressive-language",
      universeRefs: ["u.speech.aivo.expressive-language.prek.two-word-combos"],
      prerequisites: ["label-people-things"],
      evidence: [
        "In play or snack routines, the learner produces a two-word combination (more juice, daddy go, big ball) by speech, sign or two AAC symbols in sequence, on 2 of 3 opportunities. Independent: produced after an expectant pause only. Prompted: produced after the adult models the combination or supplies the first word. Single words are recorded as not yet, never as wrong.",
      ],
    },
    {
      slug: "get-attention-first",
      title: "Get attention first",
      description: "I can tap, make a sound or press a button to get someone's attention before I tell them something.",
      subDomain: "pragmatics-social-communication",
      universeRefs: ["u.speech.aivo.pragmatics-social-communication.prek.get-attention-first"],
      entryPoint: true,
      evidence: [
        "When the partner is turned away or busy, the learner taps the partner, vocalizes, waves or presses an attention button before sending a message or showing an object. Independent: attention gained first on 2 of 3 occasions with no adult cue. Prompted: after the adult says 'tap Ms. Lee' or points to the button. Eye contact is not required; the directed bid is the evidence.",
      ],
    },
    {
      slug: "greet-and-goodbye",
      title: "Say hello and goodbye",
      description: "I can greet and say goodbye to people with a wave, a sign, a word or my device.",
      subDomain: "pragmatics-social-communication",
      universeRefs: ["u.speech.aivo.pragmatics-social-communication.prek.greet-and-goodbye"],
      entryPoint: true,
      evidence: [
        "At arrival and departure, when a familiar person greets or says goodbye, the learner responds with a wave, sign, word, vocalization or AAC message. Independent: responds to the person's greeting alone on 2 of 3 occasions. Prompted: responds after the adult models the wave or taps the button. Initiating a greeting is noted as a strength, not required.",
      ],
    },
    {
      slug: "share-interest",
      title: "Show someone what I like",
      description: "I can point to or show a toy to a partner and check their face.",
      subDomain: "pragmatics-social-communication",
      universeRefs: ["u.speech.aivo.pragmatics-social-communication.prek.share-interest"],
      prerequisites: ["get-attention-first"],
      evidence: [
        "During play, the learner points to or holds up a toy toward a partner and glances toward the partner's face or body (joint attention), on at least 2 occasions in a session. Independent: a show-and-glance with no adult cue. Prompted: after the adult says 'show Dad' or holds out a hand. A glance toward the partner, not sustained eye contact, is the criterion.",
      ],
    },
    {
      slug: "imitate-early-sounds",
      title: "Play with early sounds",
      description: "I can copy sounds like 'ba-ba' and 'ma-ma' in sound play.",
      subDomain: "articulation-phonology",
      universeRefs: ["u.speech.aivo.articulation-phonology.prek.imitate-early-sounds"],
      entryPoint: true,
      evidence: [
        "In playful sound games, the adult models a syllable with an early sound (ba, ma, pa, wa) and the learner produces a recognizable attempt at the same syllable as judged by the listening adult. Independent: attempts on 3 of 4 models with no touch or mirror cue. Prompted: attempts after the adult taps the learner's lips gently (with consent) or uses a mirror. Adult-judged approximation in play; not an acoustic or clinical measure. A learner who uses AAC is recorded not observed, not not yet.",
      ],
    },
    {
      slug: "keep-final-sounds",
      title: "Keep the last sound",
      description: "I can say the ending sound in words like 'cup' and 'hat'.",
      subDomain: "articulation-phonology",
      universeRefs: ["u.speech.aivo.articulation-phonology.prek.keep-final-sounds"],
      prerequisites: ["imitate-early-sounds"],
      evidence: [
        "Naming or repeating simple words with a clear final consonant (cup, hat, bus), the learner includes an audible ending sound as judged by the listening adult in 3 of 4 words. Independent: ending present after the model word only. Prompted: present after the adult stretches the ending ('cu-p') or taps once for the last sound. Adult-judged in play; recorded as an approximation, never as a clinical finding.",
      ],
    },
    {
      slug: "hear-minimal-pairs",
      title: "Hear the different word",
      description: "I can point to the right picture when two words sound almost the same, like 'bear' and 'pear'.",
      subDomain: "articulation-phonology",
      universeRefs: ["u.speech.aivo.articulation-phonology.prek.hear-minimal-pairs"],
      prerequisites: ["find-named-things"],
      evidence: [
        "Shown two pictures whose names differ by one sound (bear/pear, cat/hat), the adult names one and the learner points to or looks at it. Independent: 4 of 5 pairs correct with no cue. Prompted: correct after the adult says the word a second time, slowly. Recorded with hearing status noted; if hearing access is uncertain, record not observed and refer to the care team.",
      ],
    },
    {
      slug: "hear-smooth-bumpy",
      title: "Hear smooth and bumpy talking",
      description: "I can point to the smooth road or the bumpy road to show how a sentence sounded.",
      subDomain: "fluency",
      universeRefs: ["u.speech.aivo.fluency.prek.hear-smooth-bumpy"],
      prerequisites: ["find-named-things"],
      evidence: [
        "The adult says a short sentence either smoothly or with playful, deliberate bumps (repeated syllables) and the learner points to the smooth-road or bumpy-road picture. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult traces the road picture while speaking. This is a listening-awareness task about the adult's speech; the learner's own fluency is never scored.",
      ],
    },
    {
      slug: "imitate-turtle-talk",
      title: "Try turtle talk",
      description: "I can copy slow, stretchy turtle talk on one word.",
      subDomain: "fluency",
      universeRefs: ["u.speech.aivo.fluency.prek.imitate-turtle-talk"],
      prerequisites: ["hear-smooth-bumpy", "imitate-early-sounds"],
      evidence: [
        "In turtle-and-rabbit play, the adult models a stretched, slow single word ('baaall') and the learner produces a slowed version of the word as judged by the listening adult, on 2 of 3 models. Independent: slowed attempt after the model only. Prompted: after the adult moves a toy turtle slowly along with the word. Recorded as a strategy tried in play; no judgement about stuttering is made or recorded.",
      ],
    },
    {
      slug: "unhurried-turns",
      title: "Take slow turns talking",
      description: "I can take my talking turn slowly and wait when the adult pauses.",
      subDomain: "fluency",
      universeRefs: ["u.speech.aivo.fluency.prek.unhurried-turns"],
      prerequisites: ["imitate-turtle-talk"],
      evidence: [
        "In play where the adult models slow speech and clear pauses, the learner waits for the adult's turn to end before taking a turn (speech, sign or AAC) on 3 of 4 exchanges. Independent: waits and takes turns with the adult's pacing model only. Prompted: waits after the adult holds up a 'my turn' card. Turn-taking is the evidence; the learner's rate of speech is never scored.",
      ],
    },
    {
      slug: "match-loud-quiet",
      title: "Match loud and quiet",
      description: "I can match a loud toy sound to the big picture and a quiet sound to the small picture.",
      subDomain: "voice",
      universeRefs: ["u.speech.aivo.voice.prek.match-loud-quiet"],
      prerequisites: ["find-named-things"],
      evidence: [
        "The adult makes a clearly loud or clearly quiet sound with a toy and the learner points to or looks at the big (loud) or small (quiet) picture. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult makes the sound again right next to the picture. Hearing status is noted; a learner with limited hearing access is recorded not observed, with a vibration-based alternative offered.",
      ],
    },
    {
      slug: "imitate-high-low",
      title: "Make high and low voices",
      description: "I can make a high bird voice and a low bear voice in pretend play.",
      subDomain: "voice",
      universeRefs: ["u.speech.aivo.voice.prek.imitate-high-low"],
      prerequisites: ["match-loud-quiet", "imitate-early-sounds"],
      evidence: [
        "In puppet play, the adult models a high bird voice and a low bear voice and the learner produces a noticeably higher and a noticeably lower vocalization as judged by the listening adult. Independent: both contrasts attempted after one model each. Prompted: attempted after the adult raises or lowers the puppet with the voice. Adult-judged in play; no acoustic claim is made. AAC users may select the bird or bear sound button, recorded as such.",
      ],
    },
    {
      slug: "inside-voice-cue",
      title: "Use my inside voice",
      description: "I can use a quiet play voice when I see the inside-voice picture.",
      subDomain: "voice",
      universeRefs: ["u.speech.aivo.voice.prek.inside-voice-cue"],
      prerequisites: ["match-loud-quiet"],
      evidence: [
        "During indoor play, when the adult shows the inside-voice picture, the learner lowers their voice or sound level for the next turn of play. Independent: lowers after the picture alone on 2 of 3 occasions. Prompted: lowers after the adult whispers a model. Recorded as a strategy used in response to a cue; a loud voice is never described as misbehaviour.",
      ],
    },
    {
      slug: "switch-makes-it-go",
      title: "Press to make it go",
      description: "I can press a switch or big button to start a toy, a song or a game.",
      subDomain: "aac",
      universeRefs: ["u.speech.aivo.aac.prek.switch-makes-it-go"],
      entryPoint: true,
      evidence: [
        "With a switch connected to a favourite toy, song or game, the learner presses the switch to start or continue it and looks toward or reacts to the effect, on at least 3 presses. Independent: purposeful presses with attention to the effect, no cue. Prompted: presses after the adult taps the switch. Partner-assisted: hand guided to the switch. The learner's own access method (hand, head, foot, eye gaze dwell) is used.",
      ],
    },
    {
      slug: "one-button-greetings",
      title: "Press one button to say hi or take a turn",
      description: "I can press a single-message button to greet people or take my turn in a group.",
      subDomain: "aac",
      universeRefs: ["u.speech.aivo.aac.prek.one-button-greetings"],
      prerequisites: ["switch-makes-it-go"],
      evidence: [
        "With a single-message button recorded with a greeting or the repeated line of a group song, the learner presses it at the right moment (when greeted, or when the group pauses for their turn) on 2 of 3 opportunities. Independent: pressed at the moment after the social cue alone. Prompted: pressed after the adult points to the button. The timing within the routine is the evidence.",
      ],
    },
    {
      slug: "choose-between-two",
      title: "Choose with two symbols",
      description: "I can choose between two real things or two symbols to ask for a snack or a toy.",
      subDomain: "aac",
      universeRefs: ["u.speech.aivo.aac.prek.choose-between-two"],
      prerequisites: ["switch-makes-it-go"],
      evidence: [
        "Offered two real items or two symbols (snack or toy choices), the learner indicates one by touching the symbol, eye gaze, reaching or a two-switch scan, and receives it immediately. Independent: a clear selection on 3 of 4 offers with no cue. Prompted: selection after the adult presents each option in turn. Which item is chosen is never scored; the preference is honoured.",
      ],
    },
  ],
});
