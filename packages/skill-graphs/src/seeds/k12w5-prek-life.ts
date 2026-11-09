import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Daily-living statements respect the learner's care plan and privacy:
 * dressing and eating tasks are observed only in the ordinary routine,
 * recorded without video, and adapted to the learner's motor access.
 */
export const k12w5PreKLife = preKGraph({
  universeSubject: "life",
  title: "Life skills: K12-5 PreK repair",
  skills: [
    {
      slug: "choose-between-two",
      title: "Choose one of two",
      description: "I can choose one of two things by pointing, reaching or looking.",
      subDomain: "self-advocacy",
      universeRefs: ["u.life.aivo.self-advocacy.prek.choose-between-two"],
      entryPoint: true,
      evidence: [
        "Offered two real items (two snacks, two toys), the learner indicates one by pointing, reaching or eye gaze and receives it immediately. Independent: a clear choice on 3 of 4 offers with no cue. Prompted: a choice after the adult brings each item closer in turn. Which item is chosen is never scored.",
      ],
    },
    {
      slug: "request-preferred-item",
      title: "Ask for what I want",
      description: "I can ask for a wanted item by reaching, pointing, giving a picture or pressing a button.",
      subDomain: "self-advocacy",
      universeRefs: ["u.life.aivo.self-advocacy.prek.request-preferred-item"],
      prerequisites: ["choose-between-two"],
      evidence: [
        "With a wanted item in sight but out of reach, the learner requests it by pointing, exchanging a picture, signing or pressing an AAC button, on 3 of 4 opportunities after an expectant pause only. Independent: a directed request with no cue. Prompted: after the adult holds up the picture or touches the button. Reaching toward the item is recorded as not yet and is always honoured.",
      ],
    },
    {
      slug: "signal-no-done",
      title: "Say no or all done",
      description: "I can show no or all done with a gesture, a sign or a symbol to stop an activity.",
      subDomain: "self-advocacy",
      universeRefs: ["u.life.aivo.self-advocacy.prek.signal-no-done"],
      prerequisites: ["choose-between-two"],
      evidence: [
        "When offered a non-preferred item or when an activity has gone on long enough, the learner signals no or all done with a head shake, push-away, sign or AAC symbol, on 2 of 3 occasions. Independent: the signal with no cue. Prompted: after the adult shows the 'all done' card. The signal is honoured every time; this skill is never used to train compliance.",
      ],
    },
    {
      slug: "drink-open-cup",
      title: "Drink from an open cup",
      description: "I can drink from an open cup with two hands with only small spills.",
      subDomain: "daily-living",
      universeRefs: ["u.life.aivo.daily-living.prek.drink-open-cup"],
      entryPoint: true,
      evidence: [
        "At snack, with a small open cup a quarter full, the learner lifts it with two hands (or an adapted cup per the care plan), drinks and sets it down with only small spills. Independent: drinks and sets down with no help on 2 of 3 snacks. Prompted: after the adult steadies the cup at the start. Partner-assisted: hand-under-hand. Learners whose feeding plan excludes open cups are recorded not observed.",
      ],
    },
    {
      slug: "remove-shoes-socks",
      title: "Take off my shoes and socks",
      description: "I can take off my shoes and socks and put them in my cubby when I am shown where.",
      subDomain: "daily-living",
      universeRefs: ["u.life.aivo.daily-living.prek.remove-shoes-socks"],
      entryPoint: true,
      evidence: [
        "At a routine shoe-off time, with fastenings undone, the learner pulls off both shoes and socks and puts or directs them into the cubby the adult points to. Independent: shoes and socks off and in the cubby with the point only. Prompted: after the adult starts one shoe off the heel. Partner-assisted: hand-under-hand. Fastenings are a separate, later skill.",
      ],
    },
    {
      slug: "arms-through-sleeves",
      title: "Push my arms through the sleeves",
      description: "I can push my arms through my sleeves and my feet into my shoes while a grown-up holds them steady.",
      subDomain: "daily-living",
      universeRefs: ["u.life.aivo.daily-living.prek.arms-through-sleeves"],
      prerequisites: ["remove-shoes-socks"],
      evidence: [
        "At dressing time, with the adult holding the coat or shoe steady, the learner pushes each arm through its sleeve and each foot into its shoe. Independent: all four pushes with the adult only holding the garment, no guiding of the limb. Prompted: after the adult taps the opening. Partner-assisted: adult guides the hand or foot. Adapted clothing and the care plan govern the form.",
      ],
    },
    {
      slug: "wash-hands-pictures",
      title: "Wash my hands with the pictures",
      description: "I can wet, soap and rinse my hands by following three pictures at the sink.",
      subDomain: "daily-living",
      universeRefs: ["u.life.aivo.daily-living.prek.wash-hands-pictures"],
      prerequisites: ["two-step-routine"],
      evidence: [
        "At the sink with a three-picture strip (wet, rub with soap, rinse), the learner does or directs each step in order, touching the picture for the step if that is their routine. Independent: all three steps from the strip alone. Prompted: after the adult points to the next picture. Partner-assisted: hand-under-hand. Drying is encouraged but not part of this evidence.",
      ],
    },
    {
      slug: "first-then-board",
      title: "Finish first, then start the next",
      description: "I can finish the first pictured activity and then start the second.",
      subDomain: "everyday-sequencing",
      universeRefs: ["u.life.aivo.everyday-sequencing.prek.first-then-board"],
      entryPoint: true,
      evidence: [
        "Shown a first-then board (first put the puzzle piece in, then music), the learner completes the short first activity and moves to or asks for the second. Independent: both parts from the board alone. Prompted: after the adult points to the 'then' picture when the first part ends. The 'then' activity is never withheld to override distress or an unmet access need.",
      ],
    },
    {
      slug: "order-two-pictures",
      title: "Put wash and dry in order",
      description: "I can put two photos of a routine, like wash then dry, in the order it happens.",
      subDomain: "everyday-sequencing",
      universeRefs: ["u.life.aivo.everyday-sequencing.prek.order-two-pictures"],
      prerequisites: ["first-then-board"],
      evidence: [
        "Given two photos of a familiar routine (wash hands, dry hands; cup on table, drink) and a first-next strip, the learner places or directs them in order. Independent: correct order with no cue on 2 of 3 routines. Prompted: ordered after the adult places the first photo. Pointing for a partner to place counts.",
      ],
    },
    {
      slug: "two-step-routine",
      title: "Do a two-step routine",
      description: "I can do a two-step routine shown in pictures, like cup to the table then sit down.",
      subDomain: "everyday-sequencing",
      universeRefs: ["u.life.aivo.everyday-sequencing.prek.two-step-routine"],
      prerequisites: ["order-two-pictures"],
      evidence: [
        "Shown two pictures for a familiar routine (carry the cup to the table, sit down), the learner does or directs both steps in order. Independent: both steps from the pictures alone on 2 of 3 routines. Prompted: after the adult points to the second picture when the first is done. Partner-assisted: adult carries the cup while the learner points the way.",
      ],
    },
    {
      slug: "stop-on-signal",
      title: "Stop on the stop sign",
      description: "I can stop moving when a grown-up gives the stop word or sign.",
      subDomain: "safety",
      universeRefs: ["u.life.aivo.safety.prek.stop-on-signal"],
      prerequisites: ["first-then-board"],
      evidence: [
        "During play and on walks, when the adult gives the agreed stop word or sign, the learner stops moving within a few seconds, on 3 of 4 signals. Independent: stops at the word or sign alone. Prompted: stops after the adult also raises a stop card or says the learner's name. Partner-assisted: adult's hand on shoulder or chair. An adult stays within reach throughout; the signal is a teaching cue, not the only safety measure.",
      ],
    },
    {
      slug: "stay-in-boundaries",
      title: "Stay inside the line",
      description: "I can stay inside the fence, the carpet or the taped line during activities.",
      subDomain: "safety",
      universeRefs: ["u.life.aivo.safety.prek.stay-in-boundaries"],
      prerequisites: ["stop-on-signal"],
      evidence: [
        "During an activity inside a marked boundary (carpet edge, taped line, fence), the learner stays inside for most of the activity, glancing at or checking the boundary when near it. Independent: stays inside with the markers alone. Prompted: returns inside after the adult points to the line. Partner-assisted: adult walks the boundary alongside. An adult is always within reach.",
      ],
    },
    {
      slug: "use-stair-railing",
      title: "Hold the rail on the stairs",
      description: "I can hold the handrail and take one step at a time on the stairs.",
      subDomain: "safety",
      universeRefs: ["u.life.aivo.safety.prek.use-stair-railing"],
      prerequisites: ["stop-on-signal"],
      evidence: [
        "On a short flight of stairs the care plan permits, the learner holds the handrail and takes the steps one at a time (two feet per step is fine) with an adult alongside. Independent: rail held and one step at a time with no reminder. Prompted: after the adult taps the rail. Partner-assisted: adult holds the other hand. Learners who use ramps or lifts are recorded not observed, not not yet.",
      ],
    },
  ],
});
