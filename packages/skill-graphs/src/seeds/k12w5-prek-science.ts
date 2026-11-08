import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * All materials are safe, supervised, non-toxic and sized above choke
 * risk; observations are the learner's own and are never filled in for
 * them.
 */
export const k12w5PreKScience = preKGraph({
  universeSubject: "science",
  title: "Science: K12-5 PreK repair",
  skills: [
    {
      slug: "explore-with-senses",
      title: "Explore with my senses",
      description: "I can look at, touch and listen to a safe material and put it in the rough or smooth tray.",
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.prek.explore-with-senses"],
      entryPoint: true,
      evidence: [
        "Offered a safe material (sandpaper square, silk scrap, pine cone, smooth stone), the learner handles or examines it with at least two senses and then places or directs it into the rough or smooth tray. Independent: material explored and placed in the correct tray with no cue on 3 of 4 items. Prompted: placed after the adult rubs the material on the learner's hand and names the feel. Record not observed if the learner declines to touch.",
      ],
    },
    {
      slug: "pick-what-to-explore",
      title: "Choose what to find out about",
      description: "I can pick one of two things to explore next.",
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.prek.pick-what-to-explore"],
      entryPoint: true,
      evidence: [
        "Offered two safe objects to investigate, the learner reaches for, points to, looks at or picks up one to explore. Independent: a clear choice made within the learner's own time with no cue. Prompted: choice made after the adult brings each object closer in turn. The choice itself is the evidence; which object is chosen is never scored.",
      ],
    },
    {
      slug: "compare-side-by-side",
      title: "Compare two things",
      description: "I can stand two things side by side and point to the bigger or longer one.",
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.prek.compare-side-by-side"],
      prerequisites: ["explore-with-senses"],
      evidence: [
        "Given two familiar objects of clearly different size or length, the learner holds or stands them side by side (or watches the adult do so) and points to or looks at the bigger or longer one when asked. Independent: lines them up and chooses correctly on 2 of 3 pairs with no cue. Prompted: correct after the adult aligns the bases.",
      ],
    },
    {
      slug: "show-what-happened",
      title: "Show what happened",
      description: "I can show a partner what happened after I did something, like the water that spilled.",
      subDomain: "science-practices",
      universeRefs: ["u.science.aivo.science-practices.prek.show-what-happened"],
      prerequisites: ["push-pull-and-watch"],
      evidence: [
        "After an action with a visible result (rolling a ball, tipping a cup, dropping a block into water), the learner points to, looks at or brings a partner to the result when asked what happened, or selects the matching outcome card from two. Independent: result indicated on 2 of 3 events with no cue. Prompted: indicated after the adult repeats the action. The learner's own observation is recorded; the adult never records a result the learner did not indicate.",
      ],
    },
    {
      slug: "push-pull-and-watch",
      title: "Push, pull and watch",
      description: "I can push, pull, roll and drop safe things and show what they did.",
      subDomain: "physical-science",
      universeRefs: ["u.science.aivo.physical-science.prek.push-pull-and-watch"],
      entryPoint: true,
      evidence: [
        "With a ball, a toy car and a soft block, the learner pushes, pulls, rolls or drops each object and then points to or places a card for what it did (rolled, stopped, fell). Independent: action performed and an outcome card chosen that matches what the object did on 2 of 3 objects, no cue. Prompted: card chosen after the adult re-does the action slowly. Partner-assisted: hand-under-hand push or roll.",
      ],
    },
    {
      slug: "sort-by-feel",
      title: "Sort hard and soft",
      description: "I can sort things into hard and soft bins by how they feel.",
      subDomain: "physical-science",
      universeRefs: ["u.science.aivo.physical-science.prek.sort-by-feel"],
      prerequisites: ["explore-with-senses"],
      evidence: [
        "Given 6 everyday safe objects that are clearly hard or soft and two bins with picture labels, the learner feels each one and places or directs it into a bin. Independent: all 6 placed correctly with no cue. Prompted: correct after the adult presses the object against the learner's hand and names hard or soft. Record not observed for objects the learner will not touch.",
      ],
    },
    {
      slug: "explore-light-and-dark",
      title: "Find where the light lands",
      description: "I can cover and uncover a flashlight and point to where the light lands or where the shadow is.",
      subDomain: "physical-science",
      universeRefs: ["u.science.aivo.physical-science.prek.explore-light-and-dark"],
      prerequisites: ["push-pull-and-watch"],
      evidence: [
        "In a dimmed area with a flashlight, the learner covers and uncovers the beam with a hand or card (or operates a switch-adapted light) and points to or looks at where the light lands or where a shadow appears when asked. Independent: beam controlled and the light spot or shadow indicated on 2 of 3 turns with no cue. Prompted: indicated after the adult moves the light slowly across the wall.",
      ],
    },
    {
      slug: "sort-living-not-living",
      title: "Sort living and not living",
      description: "I can put pictures of living things like a bird in one group and not-living things like a rock in another.",
      subDomain: "life-science",
      universeRefs: ["u.science.aivo.life-science.prek.sort-living-not-living"],
      prerequisites: ["explore-with-senses"],
      evidence: [
        "Given 6 picture cards (3 animals or plants, 3 clearly not living such as a rock, a cup, a car) and two labeled mats, the learner places or directs every card. Independent: all 6 correct with no cue. Prompted: correct after the adult asks 'does it grow or eat?' about one card. A plant placed with not-living is recorded as not yet, with the card noted for teaching.",
      ],
    },
    {
      slug: "match-animal-families",
      title: "Match animal parents and babies",
      description: "I can match the dog to the puppy and the cat to the kitten.",
      subDomain: "life-science",
      universeRefs: ["u.science.aivo.life-science.prek.match-animal-families"],
      prerequisites: ["sort-living-not-living"],
      evidence: [
        "Given 3 adult-animal pictures laid out and 3 baby-animal pictures mixed, the learner places or directs each baby onto its parent. Independent: all 3 matched with no cue. Prompted: matched after the adult names each adult animal aloud. Partner-assisted: hand guided to the match.",
      ],
    },
    {
      slug: "tend-a-plant",
      title: "Help care for a plant",
      description: "I can help water the class plant and point to its leaf, stem or flower.",
      subDomain: "life-science",
      universeRefs: ["u.science.aivo.life-science.prek.tend-a-plant"],
      prerequisites: ["sort-living-not-living"],
      evidence: [
        "At the class plant, the learner pours or helps pour water at the soil, then points to or touches the leaf, the stem and the flower when each is named. Independent: water aimed at the soil and 3 parts found with no gesture cue. Prompted: parts found after the adult traces the plant from pot to top. Partner-assisted: hand-under-hand pouring. The watering routine is recorded as participation, the part-pointing as the skill.",
      ],
    },
    {
      slug: "explore-earth-materials",
      title: "Explore water, sand and rocks",
      description: "I can play with water, sand and rocks and put each one back in its picture bin.",
      subDomain: "earth-space-science",
      universeRefs: ["u.science.aivo.earth-space-science.prek.explore-earth-materials"],
      prerequisites: ["explore-with-senses"],
      evidence: [
        "At a sensory table with water, sand and large smooth rocks, the learner explores at least two of the materials and, at clean-up, places or directs each material into the bin with its matching picture. Independent: all materials returned to the correct bin with no cue. Prompted: correct after the adult holds the bin picture beside the material. Exploration is recorded as participation; the matching is the skill.",
      ],
    },
    {
      slug: "match-weather-card",
      title: "Match today's weather",
      description: "I can look out the window and pick the picture that matches today's weather.",
      subDomain: "earth-space-science",
      universeRefs: ["u.science.aivo.earth-space-science.prek.match-weather-card"],
      entryPoint: true,
      evidence: [
        "After looking outside (or at a live window view), the learner picks from 3 weather cards (sunny, rainy, cloudy or snowy as the season allows) the one that matches, by pointing, eye gaze or AAC. Independent: correct on 3 of 4 days with no cue. Prompted: correct after the adult describes one feature ('I see drops on the glass'). Recorded only on days with an unambiguous sky.",
      ],
    },
    {
      slug: "find-sun-and-moon",
      title: "Find the sun and the moon",
      description: "I can point to the sun or the moon in the sky or in a picture when it is named.",
      subDomain: "earth-space-science",
      universeRefs: ["u.science.aivo.earth-space-science.prek.find-sun-and-moon"],
      prerequisites: ["match-weather-card"],
      evidence: [
        "Shown a day-sky picture and a night-sky picture together, the learner points to or looks at the sun and the moon when each is named (and, when safe, points toward the real sun's glow or the moon outdoors without looking directly at the sun). Independent: both found in pictures with no cue on 2 of 3 trials. Prompted: found after the adult says 'daytime' or 'nighttime' first.",
      ],
    },
  ],
});
