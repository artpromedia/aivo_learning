import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts) (early-childhood AND
 * world-languages specialist review pending). See k12w5-prek-shared.ts.
 *
 * Pre-novice EXPOSURE only. These skills describe how a three- or four-
 * year-old meets a target language in play; they claim no ACTFL
 * proficiency level, and "target language" means whichever language the
 * program offers for the setting. A learner's home language is never
 * assumed from nationality, family name or appearance; where a learner's
 * home language IS the target language, that is recorded as context and
 * these exposure objectives are not used as evidence of learning it.
 */
export const k12w5PreKWorldLanguages = preKGraph({
  universeSubject: "world-languages",
  title: "World languages: K12-5 PreK repair (pre-novice exposure)",
  skills: [
    {
      slug: "orient-to-target-song",
      title: "Notice the song in another language",
      description: "I can turn toward or move along when a song in another language starts.",
      subDomain: "interpretive-listening",
      universeRefs: ["u.world-languages.aivo.interpretive-listening.prek.orient-to-target-song"],
      entryPoint: true,
      evidence: [
        "When a familiar target-language song or rhyme starts, the learner turns toward the sound, settles to listen, or moves, sways or vocalizes along, within their own time. Independent: an orienting response on 2 of 3 starts with the music alone. Prompted: after the adult begins the gestures. Recorded as exposure engagement, never as comprehension; hearing access noted.",
      ],
    },
    {
      slug: "respond-target-greeting",
      title: "Answer a hello in another language",
      description: "I can wave, look, sign or press my button when someone greets me in another language.",
      subDomain: "interpersonal-communication",
      universeRefs: ["u.world-languages.aivo.interpersonal-communication.prek.respond-target-greeting"],
      entryPoint: true,
      evidence: [
        "During the arrival routine, when a familiar adult greets the learner in the target language (the same greeting each day), the learner responds with a wave, look, sign, sound or an AAC greeting button. Independent: responds to the greeting alone on 2 of 3 days. Prompted: after the adult models a wave or taps the button. The response, not the language of the response, is the evidence; eye contact is not required.",
      ],
    },
    {
      slug: "hand-over-named-object",
      title: "Give the toy I hear named",
      description: "I can hand over or reach for a toy when I hear its word in another language and see the toy.",
      subDomain: "interpersonal-communication",
      universeRefs: ["u.world-languages.aivo.interpersonal-communication.prek.hand-over-named-object"],
      prerequisites: ["respond-target-greeting"],
      evidence: [
        "In play, with a familiar toy in view, the adult says its target-language word while looking at or gesturing toward it, and the learner hands it over or reaches for it. Independent: 3 of 4 requests answered with the word plus look or gesture, no touch. Prompted: after the adult also says the home-language word. The word is always paired with the visible object; this is exposure, not a vocabulary test.",
      ],
    },
    {
      slug: "point-two-target-words",
      title: "Point to the word I hear",
      description: "I can point to one of two toys when I hear its word in another language with a gesture.",
      subDomain: "interpretive-listening",
      universeRefs: ["u.world-languages.aivo.interpretive-listening.prek.point-two-target-words"],
      prerequisites: ["hand-over-named-object", "orient-to-target-song"],
      evidence: [
        "After repeated play with two familiar objects and their target-language words, the adult says one word with a small gesture toward both objects, and the learner points to, looks at or touches the named one. Independent: 3 of 4 correct with the word and a neutral gesture only. Prompted: correct after the adult touches the named object. Recorded as exposure recognition; no claim about word knowledge beyond these two practised words is made.",
      ],
    },
    {
      slug: "join-target-song-gesture",
      title: "Join the action song",
      description: "I can copy one gesture or make a sound at the repeated part of a song in another language.",
      subDomain: "presentational-speaking",
      universeRefs: ["u.world-languages.aivo.presentational-speaking.prek.join-target-song-gesture"],
      prerequisites: ["orient-to-target-song"],
      evidence: [
        "During a familiar target-language action song, the learner copies one of the gestures or produces a sound, sign or AAC press at the repeated line, on 2 of 3 repetitions. Independent: joins with the song and the group alone. Prompted: joins after the adult guides the gesture once. Any gesture or vocalization counts; pronunciation is never judged from a child this age or from a typed or symbol response.",
      ],
    },
    {
      slug: "explore-culture-objects",
      title: "Explore things from another community",
      description: "I can explore objects, music or picture books from another community and pick one to look at longer.",
      subDomain: "culture",
      universeRefs: ["u.world-languages.aivo.culture.prek.explore-culture-objects"],
      entryPoint: true,
      evidence: [
        "Offered 2 or 3 everyday objects, instruments or picture books from the target-language community (chosen with community input, never costumes or caricature), the learner handles or looks at them and chooses one to spend longer with. Independent: exploration and a choice with no cue. Prompted: a choice after the adult offers each item in turn. Which item is chosen is never scored; the exploration is recorded as participation.",
      ],
    },
    {
      slug: "notice-two-ways-to-say",
      title: "Notice two words for one thing",
      description: "I can look or point when I hear a familiar thing named in two languages.",
      subDomain: "connections-comparisons-communities",
      universeRefs: ["u.world-languages.aivo.connections-comparisons-communities.prek.notice-two-ways-to-say"],
      prerequisites: ["hand-over-named-object"],
      evidence: [
        "The adult holds a familiar object and names it in the home or classroom language and then in the target language; the learner looks at or points to the object at both words, or repeats a sound for either. Independent: attends to the object across both words on 2 of 3 objects with no cue. Prompted: attends after the adult taps the object at each word. Recorded as exposure to the idea of two languages; no proficiency is inferred.",
      ],
    },
  ],
});
