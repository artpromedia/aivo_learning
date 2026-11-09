import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts) (adapted-PE specialist
 * review pending). See k12w5-prek-shared.ts. Every movement statement
 * names the learner's own mode of travel (walking, crawling, wheeling,
 * supported standing) as the form; nothing is inferred from a screen tap,
 * and no movement is required that the learner's care plan excludes.
 */
export const k12w5PreKPhysicalEducation = preKGraph({
  universeSubject: "physical-education",
  title: "Physical education and health: K12-5 PreK repair",
  skills: [
    {
      slug: "travel-open-space",
      title: "Move through open space",
      description: "I can move across the room without bumping into people or things.",
      subDomain: "motor-skills",
      universeRefs: ["u.physical-education.aivo.motor-skills.prek.travel-open-space"],
      entryPoint: true,
      evidence: [
        "In an open area with 3 or 4 other children or soft obstacles, the learner travels from one marked spot to another in their own way (walking, crawling, wheeling, walker) without colliding. Independent: 2 of 3 crossings with no contact and no cue. Prompted: after the adult points out the clear path. Partner-assisted: adult's hand on the chair or shoulder. Observed by an adult; never inferred from a device.",
      ],
    },
    {
      slug: "hold-steady-balance",
      title: "Hold still and steady",
      description: "I can hold a steady balance on my feet, my seat or my hands and knees for three seconds.",
      subDomain: "motor-skills",
      universeRefs: ["u.physical-education.aivo.motor-skills.prek.hold-steady-balance"],
      prerequisites: ["travel-open-space"],
      evidence: [
        "On a base the learner chooses (standing feet together, sitting on a wobble cushion, hands and knees), the learner holds a steady position while the adult counts slowly to three. Independent: held through the count with no touch. Prompted: held with the adult's hand hovering nearby or a visual anchor to look at. Partner-assisted: light hand support. The base is adapted to the care plan; only the chosen base is observed.",
      ],
    },
    {
      slug: "roll-ball-target",
      title: "Roll the ball to a partner",
      description: "I can roll or push a big ball toward a partner or a big target.",
      subDomain: "motor-skills",
      universeRefs: ["u.physical-education.aivo.motor-skills.prek.roll-ball-target"],
      prerequisites: ["travel-open-space"],
      evidence: [
        "Seated or standing about a metre from a partner or a wide target, the learner rolls or pushes a large ball toward it with hands, feet or a ramp. Independent: 2 of 3 rolls travel toward the target with no cue. Prompted: after the adult points to the target and says 'roll to me'. Partner-assisted: hand-under-hand push or a ramp the learner releases. Accuracy beyond 'toward' is not scored.",
      ],
    },
    {
      slug: "stay-personal-space",
      title: "Stay in my space bubble",
      description: "I can stay near my own spot during group movement.",
      subDomain: "movement-concepts",
      universeRefs: ["u.physical-education.aivo.movement-concepts.prek.stay-personal-space"],
      prerequisites: ["travel-open-space"],
      evidence: [
        "During a group movement song with each child on a spot marker, the learner moves on or near their own marker without crowding a neighbour for most of the song. Independent: stays near the marker with the music and the group alone. Prompted: returns to the marker after the adult points to it. Partner-assisted: adult positioned beside the learner. Movement style is the learner's own.",
      ],
    },
    {
      slug: "fast-slow-cues",
      title: "Go fast and slow on cue",
      description: "I can change between fast and slow moving when I see the picture or hand signal.",
      subDomain: "movement-concepts",
      universeRefs: ["u.physical-education.aivo.movement-concepts.prek.fast-slow-cues"],
      prerequisites: ["travel-open-space"],
      evidence: [
        "While traveling in their own way, the learner speeds up when shown the rabbit picture or fast hand signal and slows when shown the turtle picture or slow signal, on 3 of 4 cue changes. Independent: changes from the visual cue alone. Prompted: changes after the adult also says the word and models. Any mode of travel counts; speed is relative to the learner's own pace.",
      ],
    },
    {
      slug: "stop-look-adult",
      title: "Stop and look on the signal",
      description: "I can stop moving and look to the adult when the stop signal comes.",
      subDomain: "personal-social-responsibility",
      universeRefs: ["u.physical-education.aivo.personal-social-responsibility.prek.stop-look-adult"],
      prerequisites: ["fast-slow-cues"],
      evidence: [
        "During active play, when the adult gives the agreed stop signal (a raised hand, a drum beat or a flashed light), the learner stops moving within a few seconds and turns toward the adult. Independent: stops and orients on 3 of 4 signals with the signal alone. Prompted: after the adult says the learner's name as well. Orienting the body or gaze toward the adult counts; eye contact is not required.",
      ],
    },
    {
      slug: "take-turn-equipment",
      title: "Take a turn and pass it on",
      description: "I can take my turn with the ball or hoop and pass it on when the adult signals.",
      subDomain: "personal-social-responsibility",
      universeRefs: ["u.physical-education.aivo.personal-social-responsibility.prek.take-turn-equipment"],
      prerequisites: ["roll-ball-target"],
      evidence: [
        "In a small group with one piece of equipment, the learner takes a turn and, at the adult's signal, hands or passes it to the next child, on 2 of 3 turns. Independent: passes at the signal with no additional word. Prompted: passes after the adult names the next child and gestures. Partner-assisted: hand guided to pass. Distress at handing over is a regulation note, not a score.",
      ],
    },
    {
      slug: "stay-inside-boundaries",
      title: "Stay inside the cones",
      description: "I can stay inside the cones or lines during play.",
      subDomain: "safety",
      universeRefs: ["u.physical-education.aivo.safety.prek.stay-inside-boundaries"],
      prerequisites: ["stay-personal-space"],
      evidence: [
        "During free movement inside a cone- or tape-marked area, the learner stays inside the boundary for most of the activity, checking or glancing at the cones when near them. Independent: stays inside with the markers alone. Prompted: returns inside after the adult points to a cone. Partner-assisted: adult walks the boundary with the learner. An adult is always within reach; the markers are a teaching cue, not the safety measure.",
      ],
    },
    {
      slug: "wait-go-signal",
      title: "Wait for the go signal",
      description: "I can wait for the adult's go signal before I get on the climbing frame or swing.",
      subDomain: "safety",
      universeRefs: ["u.physical-education.aivo.safety.prek.wait-go-signal"],
      prerequisites: ["stop-look-adult"],
      evidence: [
        "At playground or gym equipment, the learner waits at the agreed waiting spot and starts only after the adult's go signal (thumbs up, 'go' card or word), on 3 of 4 turns. Independent: waits and starts on the signal alone. Prompted: waits with the adult's hand on the equipment until the signal. The wait is kept short and predictable; waiting is never extended as a test.",
      ],
    },
  ],
});
