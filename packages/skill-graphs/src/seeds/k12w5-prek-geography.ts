import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * PreK geography is the learner's own room, school and outdoors; photos
 * and symbols stand in for maps, and every "go to" task has a point-to or
 * carry-the-photo alternative for learners who do not move independently.
 */
export const k12w5PreKGeography = preKGraph({
  universeSubject: "geography",
  title: "Geography: K12-5 PreK repair",
  skills: [
    {
      slug: "go-to-shown-spot",
      title: "Go to the spot in the picture",
      description: "I can go to the rug or the door when I see its photo or symbol.",
      subDomain: "world-in-spatial-terms",
      universeRefs: ["u.geography.aivo.world-in-spatial-terms.prek.go-to-shown-spot"],
      entryPoint: true,
      evidence: [
        "Shown a photo or symbol of a classroom spot (rug, door, sink), the learner moves to it by walking, crawling or wheeling, or points toward it from where they are. Independent: 3 of 4 spots reached or indicated from the picture alone. Prompted: reached after the adult points toward the spot. Partner-assisted: adult accompanies with a hand. Indicating the direction counts fully for learners who do not move independently.",
      ],
    },
    {
      slug: "match-photo-place",
      title: "Carry the photo to its place",
      description: "I can carry a photo of a classroom area to the real area.",
      subDomain: "world-in-spatial-terms",
      universeRefs: ["u.geography.aivo.world-in-spatial-terms.prek.match-photo-place"],
      prerequisites: ["go-to-shown-spot"],
      evidence: [
        "Handed a photo of a classroom area (block corner, book nook, art table), the learner carries it to that area and places it there, or points from the photo to the area. Independent: 3 of 4 photos matched with no cue. Prompted: matched after the adult names one object visible in both the photo and the area. Partner-assisted: adult carries while the learner points the way.",
      ],
    },
    {
      slug: "place-object-position",
      title: "Put the toy on, under or in",
      description: "I can put a toy on, under or in a container when I hear the word with a gesture or picture.",
      subDomain: "world-in-spatial-terms",
      universeRefs: ["u.geography.aivo.world-in-spatial-terms.prek.place-object-position"],
      entryPoint: true,
      evidence: [
        "With a toy and a container, the adult says a position word paired with a gesture or picture cue (on, under, in) and the learner places or directs the toy accordingly. Independent: all three positions correct with the word-plus-cue presentation and no physical help. Prompted: correct after the adult models with a second toy. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "touch-room-features",
      title: "Touch the door and the window",
      description: "I can point to or touch the door, the window and other parts of the room when they are named.",
      subDomain: "places-regions",
      universeRefs: ["u.geography.aivo.places-regions.prek.touch-room-features"],
      entryPoint: true,
      evidence: [
        "In the classroom, the adult names a feature (door, window, light, sink) and the learner points to, looks at or touches it. Independent: 4 of 5 features located with no gesture from the adult. Prompted: located after the adult turns the learner's chair or body toward the right wall. Eye gaze counts as pointing.",
      ],
    },
    {
      slug: "sort-place-photos",
      title: "Sort home, school and park",
      description: "I can sort photos of home, school and the park into the right groups.",
      subDomain: "places-regions",
      universeRefs: ["u.geography.aivo.places-regions.prek.sort-place-photos"],
      prerequisites: ["touch-room-features"],
      evidence: [
        "Given 6 photos of familiar places (2 each of a home-type space, school and park, using stock or school-provided images so no family home is required) and three labeled picture mats, the learner places or directs every photo. Independent: all 6 sorted with no cue. Prompted: sorted after the adult names one object in a photo. Partner-assisted: hand guided to the mat.",
      ],
    },
    {
      slug: "choose-place-activity",
      title: "Pick where it happens",
      description: "I can pick the picture of the kitchen when someone asks where we cook.",
      subDomain: "places-regions",
      universeRefs: ["u.geography.aivo.places-regions.prek.choose-place-activity"],
      prerequisites: ["sort-place-photos"],
      evidence: [
        "Shown two place pictures, the adult names an activity ('Where do we cook?', 'Where do we sleep?', 'Where do we swing?') and the learner points to or looks at the matching place. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult mimes the activity.",
      ],
    },
    {
      slug: "show-todays-weather",
      title: "Show today's weather",
      description: "I can choose the card that shows today's weather after I look outside.",
      subDomain: "physical-systems",
      universeRefs: ["u.geography.aivo.physical-systems.prek.show-todays-weather"],
      entryPoint: true,
      evidence: [
        "After looking out of a window or stepping outside, the learner chooses from 3 weather cards the one that matches by pointing, eye gaze or AAC. Independent: correct on 3 of 4 days with no cue. Prompted: correct after the adult names one thing they can see ('wet ground'). Recorded only when the weather is unambiguous.",
      ],
    },
    {
      slug: "sort-weather-pictures",
      title: "Sort sunny and rainy",
      description: "I can sort pictures of sunny days and rainy days into two groups.",
      subDomain: "physical-systems",
      universeRefs: ["u.geography.aivo.physical-systems.prek.sort-weather-pictures"],
      prerequisites: ["show-todays-weather"],
      evidence: [
        "Given 6 pictures (3 clearly sunny, 3 clearly rainy) and two mats marked with a sun and a raindrop, the learner places or directs every picture. Independent: all 6 correct with no cue. Prompted: correct after the adult points to the sky in one picture. Partner-assisted: hand guided to the mat.",
      ],
    },
    {
      slug: "place-animal-habitat",
      title: "Put animals where they live",
      description: "I can put the fish on the water, the bird in the tree and the cow on the grass.",
      subDomain: "physical-systems",
      universeRefs: ["u.geography.aivo.physical-systems.prek.place-animal-habitat"],
      entryPoint: true,
      evidence: [
        "On a play mat with water, a tree and grass, the learner places or directs 3 animal figures (fish, bird, cow or similar) onto the part where each lives. Independent: all 3 placed correctly with no cue. Prompted: placed after the adult says what the animal does ('the fish swims'). Partner-assisted: hand guided to the place.",
      ],
    },
    {
      slug: "match-helper-workplace",
      title: "Match helpers to where they work",
      description: "I can match the firefighter to the fire station and the doctor to the clinic.",
      subDomain: "human-systems",
      universeRefs: ["u.geography.aivo.human-systems.prek.match-helper-workplace"],
      entryPoint: true,
      evidence: [
        "Given 3 helper figures or photos (firefighter, doctor, teacher) and 3 workplace pictures (fire station, clinic, school), the learner places or directs each helper onto their workplace. Independent: all 3 matched with no cue. Prompted: matched after the adult names what the helper does. Partner-assisted: hand guided to the match.",
      ],
    },
    {
      slug: "pick-job-props",
      title: "Pick the tools for the job",
      description: "I can pick the toy stethoscope for the doctor and the hose for the firefighter.",
      subDomain: "human-systems",
      universeRefs: ["u.geography.aivo.human-systems.prek.pick-job-props"],
      prerequisites: ["match-helper-workplace"],
      evidence: [
        "Offered 3 pretend-play props (toy stethoscope, toy hose or helmet, chalk or a pointer), the adult names a job and the learner picks or points to the matching prop, optionally acting it out. Independent: 3 of 3 props chosen correctly with no cue. Prompted: correct after the adult mimes the job. Acting out is encouraged and recorded as participation.",
      ],
    },
    {
      slug: "pair-people-places",
      title: "Match people to where they go",
      description: "I can put a classmate's photo next to the school and a family photo next to home.",
      subDomain: "human-systems",
      universeRefs: ["u.geography.aivo.human-systems.prek.pair-people-places"],
      prerequisites: ["sort-place-photos"],
      evidence: [
        "With consented photos of classmates and school staff (and family photos only where the family has offered them), the learner places or directs each photo next to the picture of the place that person is usually seen (classroom, office, home). Independent: 3 of 4 pairs placed with no cue. Prompted: placed after the adult names the person. Recorded not observed rather than not yet when photos are unavailable.",
      ],
    },
    {
      slug: "pick-weather-gear",
      title: "Pick what to wear for the weather",
      description: "I can pick the umbrella, sun hat or coat card that matches the weather outside.",
      subDomain: "environment-society",
      universeRefs: ["u.geography.aivo.environment-society.prek.pick-weather-gear"],
      prerequisites: ["show-todays-weather"],
      evidence: [
        "After looking outside, offered 3 gear cards (umbrella, sun hat, warm coat), the learner picks the one that fits today's weather by pointing, eye gaze or AAC. Independent: correct on 3 of 4 days with no cue. Prompted: correct after the adult names the weather first. Real items may replace cards.",
      ],
    },
    {
      slug: "sort-trash-recycle",
      title: "Sort trash and recycling",
      description: "I can put clean trash and recyclables into the right bins using the picture labels.",
      subDomain: "environment-society",
      universeRefs: ["u.geography.aivo.environment-society.prek.sort-trash-recycle"],
      entryPoint: true,
      evidence: [
        "Given 4 clean items (a paper scrap, a plastic bottle, a food wrapper, a used tissue) and two bins with picture labels, the learner places or directs each item into the right bin. Independent: all 4 correct with no cue. Prompted: correct after the adult holds the item beside each label. Partner-assisted: hand guided to the bin. All items are clean and safe to handle.",
      ],
    },
    {
      slug: "water-class-plant",
      title: "Water the class plant",
      description: "I can water the plant at the soil when I see its care card.",
      subDomain: "environment-society",
      universeRefs: ["u.geography.aivo.environment-society.prek.water-class-plant"],
      entryPoint: true,
      evidence: [
        "Shown the plant's care card (a watering-can picture), the learner picks up the small watering can and pours at the soil (or directs a partner to), stopping when the soil is wet. Independent: pours at the soil after seeing the card, no cue. Prompted: pours after the adult points to the soil. Partner-assisted: hand-under-hand pouring. Directing a partner counts as independent direction.",
      ],
    },
    {
      slug: "follow-picture-path",
      title: "Follow the picture path",
      description: "I can follow three pictures, rug to shelf to door, to find a hidden toy.",
      subDomain: "uses-of-geography",
      universeRefs: ["u.geography.aivo.uses-of-geography.prek.follow-picture-path"],
      prerequisites: ["go-to-shown-spot", "match-photo-place"],
      evidence: [
        "Given a strip of 3 photos of room spots in order, the learner moves (or directs a partner) to each spot in turn and finds the toy hidden at the last one. Independent: all 3 spots visited in order from the strip alone. Prompted: visited after the adult points to the next photo. Partner-assisted: adult walks alongside. Pointing the way for a partner counts fully.",
      ],
    },
    {
      slug: "pick-best-spot",
      title: "Pick the better spot",
      description: "I can pick the sunny window for a plant instead of the dark cupboard.",
      subDomain: "uses-of-geography",
      universeRefs: ["u.geography.aivo.uses-of-geography.prek.pick-best-spot"],
      prerequisites: ["water-class-plant"],
      evidence: [
        "Shown two spot pictures (a sunny window and a dark cupboard; a quiet corner and a busy doorway) and asked where to put a plant or where to read, the learner points to or looks at the better spot. Independent: correct on 2 of 3 choices with no cue. Prompted: correct after the adult names what the thing needs ('plants need light').",
      ],
    },
    {
      slug: "show-story-places",
      title: "Show where the story happened",
      description: "I can put pictures of story events on the scene board where they happened.",
      subDomain: "uses-of-geography",
      universeRefs: ["u.geography.aivo.uses-of-geography.prek.show-story-places"],
      prerequisites: ["sort-place-photos"],
      evidence: [
        "After a familiar story set in 2 or 3 places (home, park, shop), the learner places or directs each of 3 event pictures onto the matching place on a simple scene board. Independent: all 3 placed with no cue. Prompted: placed after the adult re-reads the page with the event. Pointing to the place for a partner to place counts.",
      ],
    },
  ],
});
