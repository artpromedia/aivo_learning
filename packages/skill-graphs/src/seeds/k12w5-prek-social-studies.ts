import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Family photos and personal history materials are used only with family
 * consent and stay with the family; no claim about a learner's home life
 * is inferred from them.
 */
export const k12w5PreKSocialStudies = preKGraph({
  universeSubject: "social-studies",
  title: "Social studies: K12-5 PreK repair",
  skills: [
    {
      slug: "follow-picture-rules",
      title: "Follow the picture rules",
      description: "I can follow two classroom rules when an adult points to the pictures.",
      subDomain: "civics",
      universeRefs: ["u.social-studies.aivo.civics.prek.follow-picture-rules"],
      entryPoint: true,
      evidence: [
        "At circle time, with two rule pictures posted (sit on the rug, hands to self), the adult points to each picture; the learner does the pictured action in a way that suits their body (sitting, kneeling, using a wobble seat or wheelchair at the rug edge). Independent: both rules followed after the adult points to the pictures with no further word or touch. Prompted: followed after the adult names the rule and models it. Alternative seating and movement needs are honoured, never recorded as not following.",
      ],
    },
    {
      slug: "cleanup-matching-bins",
      title: "Clean up into the matching bins",
      description: "I can put things back in the bin with the same picture when the clean-up signal comes.",
      subDomain: "civics",
      universeRefs: ["u.social-studies.aivo.civics.prek.cleanup-matching-bins"],
      prerequisites: ["follow-picture-rules"],
      evidence: [
        "When the clean-up song or signal starts, the learner picks up at least 2 items and places or directs each into the bin with the matching picture label. Independent: items placed in the correct bins after the signal with no cue. Prompted: after the adult hands the learner one item and points to its bin. Partner-assisted: hand-under-hand. Carrying items to a partner who places them counts.",
      ],
    },
    {
      slug: "take-turns-signal",
      title: "Take turns with the timer",
      description: "I can hand over a shared toy when the timer or card shows my turn is done.",
      subDomain: "civics",
      universeRefs: ["u.social-studies.aivo.civics.prek.take-turns-signal"],
      prerequisites: ["follow-picture-rules"],
      evidence: [
        "During shared play with a visual timer or a 'my turn / your turn' card, the learner hands over or releases the toy when the timer ends or the card flips. Independent: hands over at the signal on 2 of 3 turns with no additional adult word. Prompted: hands over after the adult says 'turn is done' and holds out a hand. Distress at the hand-over is recorded as a regulation note, never as refusal to share.",
      ],
    },
    {
      slug: "choose-and-give-up",
      title: "Choose one and let go of the other",
      description: "I can pick one thing from two and know I do not get the other one.",
      subDomain: "economics",
      universeRefs: ["u.social-studies.aivo.economics.prek.choose-and-give-up"],
      entryPoint: true,
      evidence: [
        "From a two-item choice board (two snacks, two songs, two toys), the learner picks one by pointing, reaching or placing a card, and the adult removes the other; the learner stays with the choice. Independent: choice made and the removed item not requested on 2 of 3 trials, no cue. Prompted: choice made after the adult offers each item in turn. Changing the mind once is recorded as information, not as failure.",
      ],
    },
    {
      slug: "match-worker-products",
      title: "Match workers to what they make",
      description: "I can match the baker to the bread and the builder to the house.",
      subDomain: "economics",
      universeRefs: ["u.social-studies.aivo.economics.prek.match-worker-products"],
      entryPoint: true,
      evidence: [
        "Given 3 worker picture cards (baker, farmer, builder) laid out and 3 product cards (bread, vegetables, house) mixed, the learner places or directs each product onto its worker. Independent: all 3 matched with no cue. Prompted: matched after the adult names each worker and what they do. Partner-assisted: hand guided to the match.",
      ],
    },
    {
      slug: "token-for-item",
      title: "Trade a token for an item",
      description: "I can hand a token to the pretend shopkeeper to get one thing in store play.",
      subDomain: "economics",
      universeRefs: ["u.social-studies.aivo.economics.prek.token-for-item"],
      prerequisites: ["choose-and-give-up"],
      evidence: [
        "In pretend store play with large tokens, the learner hands a token to the shopkeeper (adult or peer) and takes one item in exchange. Independent: token given before taking the item on 2 of 3 purchases with no cue. Prompted: token given after the shopkeeper holds out a hand. Partner-assisted: hand guided to give the token. Taking the item first is recorded as not yet.",
      ],
    },
    {
      slug: "point-activity-places",
      title: "Show where things happen",
      description: "I can point to where we eat, sleep and play in photos of rooms.",
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.aivo.geography-in-social-studies.prek.point-activity-places"],
      entryPoint: true,
      evidence: [
        "Shown 3 photos of rooms (kitchen or lunch area, bedroom or rest area, playroom or playground), the learner points to or looks at the place where the named activity happens. Independent: 3 of 3 correct with no cue on 2 sessions. Prompted: correct after the adult mimes the activity. Photos may be of the learner's own school spaces so no home arrangement is assumed.",
      ],
    },
    {
      slug: "move-toy-directions",
      title: "Move the toy where I am shown",
      description: "I can move a toy up, down, in and out of a box when I see the picture and the gesture.",
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.aivo.geography-in-social-studies.prek.move-toy-directions"],
      entryPoint: true,
      evidence: [
        "With a toy and an open box, the adult shows a direction picture paired with a gesture (up, down, in, out) and the learner moves or directs the toy that way. Independent: all four directions followed with the picture-and-gesture cue only, no physical help. Prompted: followed after the adult also moves a second toy as a model. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "order-daily-photos",
      title: "Put my day in order",
      description: "I can put arrive, play and go home in first-next-last order.",
      subDomain: "history",
      universeRefs: ["u.social-studies.aivo.history.prek.order-daily-photos"],
      entryPoint: true,
      evidence: [
        "Given 3 photos of the class routine (arriving, playing, going home) and a first-next-last strip, the learner places or directs the photos in order. Independent: all 3 in order with no cue. Prompted: ordered after the adult places the first photo. Partner-assisted: hand-under-hand. Pointing in order for a partner to place counts.",
      ],
    },
    {
      slug: "baby-now-sort",
      title: "Sort baby-me and now-me",
      description: "I can sort photos onto the me-as-a-baby board and the me-now board.",
      subDomain: "history",
      universeRefs: ["u.social-studies.aivo.history.prek.baby-now-sort"],
      prerequisites: ["order-daily-photos"],
      evidence: [
        "With family-consented photos (or stock baby/child photos if a family prefers), the learner sorts 4 photos onto a 'baby' board and a 'now' board. Independent: all 4 sorted with no cue. Prompted: sorted after the adult points to a size or clothing difference. Record not observed rather than not yet if the family has not provided or consented to photos.",
      ],
    },
    {
      slug: "point-past-events",
      title: "Find past events in our photo book",
      description: "I can point to pictures of things that happened before when an adult names them.",
      subDomain: "history",
      universeRefs: ["u.social-studies.aivo.history.prek.point-past-events"],
      prerequisites: ["order-daily-photos"],
      evidence: [
        "In a class photo book of past events (a walk, a party, a visitor), the adult names an event and the learner points to, looks at or touches its photo on a two-photo page. Independent: 3 of 4 events found with no cue. Prompted: found after the adult describes one detail in the photo. Class events are used so no family history is assumed.",
      ],
    },
    {
      slug: "object-box-explore",
      title: "Find the object that answers",
      description: "I can look in a box of real things and hold up the one that answers a show-me question.",
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.aivo.inquiry-and-sources.prek.object-box-explore"],
      entryPoint: true,
      evidence: [
        "With a box of 3 to 4 safe real objects (keys, a shell, a photo, a spoon), the adult asks a show-me question ('Show me what opens a door') and the learner holds up, points to or looks at the answering object. Independent: 3 of 4 questions answered with no cue. Prompted: answered after the adult removes one distractor. Exploring the box first is encouraged and recorded as participation.",
      ],
    },
    {
      slug: "point-photo-answers",
      title: "Point to the answer in a photo",
      description: "I can point to the part of a class photo that answers a who or where question.",
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.aivo.inquiry-and-sources.prek.point-photo-answers"],
      prerequisites: ["object-box-explore", "point-past-events"],
      evidence: [
        "Shown a class photo, the adult asks a who or where question ('Who is holding the ball?', 'Where is the slide?') and the learner points to or looks at the detail that answers it. Independent: 3 of 4 questions answered with no cue. Prompted: answered after the adult covers half the photo. Eye gaze counts as pointing.",
      ],
    },
  ],
});
