import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * The artwork itself is the artifact; evidence names what the adult saw
 * the learner do with materials, never a mark count or a judgement of
 * beauty. Adapted grips, sponges and switch-operated spinners are valid
 * tools.
 */
export const k12w5PreKArt = preKGraph({
  universeSubject: "art",
  title: "Creative arts: K12-5 PreK repair",
  skills: [
    {
      slug: "mark-with-tools",
      title: "Make marks with three tools",
      description: "I can make marks on big paper with a crayon, a marker and a chunky brush.",
      subDomain: "media-making",
      universeRefs: ["u.art.aivo.media-making.prek.mark-with-tools"],
      entryPoint: true,
      evidence: [
        "Offered large paper and three tools (crayon, marker, chunky or adapted brush), the learner makes marks with each tool while looking at the paper. Independent: marks with all three tools after they are offered, no model. Prompted: after the adult makes one mark with each tool first. Partner-assisted: hand-under-hand. A switch-operated spinner or sponge stamp is a valid tool and is recorded as such.",
      ],
    },
    {
      slug: "squeeze-roll-dough",
      title: "Squeeze and roll dough",
      description: "I can squeeze, pat and roll dough into balls and snakes.",
      subDomain: "media-making",
      universeRefs: ["u.art.aivo.media-making.prek.squeeze-roll-dough"],
      entryPoint: true,
      evidence: [
        "With a fist-sized lump of safe dough, the learner squeezes it, pats it flat and rolls it into a ball or snake. Independent: at least two of the three actions produced with no model. Prompted: after the adult models each action. Partner-assisted: hand-under-hand rolling. Record not observed if the learner declines to touch the dough.",
      ],
    },
    {
      slug: "tear-stick-paper",
      title: "Tear paper and stick it",
      description: "I can tear or snip paper and press the pieces onto sticky paper.",
      subDomain: "media-making",
      universeRefs: ["u.art.aivo.media-making.prek.tear-stick-paper"],
      prerequisites: ["mark-with-tools"],
      evidence: [
        "Given tissue or light paper and a glued or contact-paper surface, the learner tears (or snips with adapted scissors) at least 3 pieces and presses each onto the surface. Independent: pieces torn and pressed with no model. Prompted: after the adult starts a tear or points to the surface. Partner-assisted: hand-under-hand tearing. Pressing pieces an adult has torn counts as prompted.",
      ],
    },
    {
      slug: "make-varied-marks",
      title: "Make dots, lines and zigzags",
      description: "I can make dots, straight lines and zigzag marks on big paper.",
      subDomain: "elements-principles",
      universeRefs: ["u.art.aivo.elements-principles.prek.make-varied-marks"],
      prerequisites: ["mark-with-tools"],
      evidence: [
        "On large paper with a crayon, marker or adapted-grip tool, the learner makes three kinds of marks (dots, straight lines, zigzags) when each is modelled once. Independent: all three kinds after one model each, no physical help. Prompted: after a second model or a start dot. Partner-assisted: hand-under-hand. Direction and roundness are the evidence; neatness is not.",
      ],
    },
    {
      slug: "match-basic-shapes",
      title: "Match shapes to outlines",
      description: "I can put the circle, square and triangle cutouts on their matching outlines.",
      subDomain: "elements-principles",
      universeRefs: ["u.art.aivo.elements-principles.prek.match-basic-shapes"],
      entryPoint: true,
      evidence: [
        "Given 3 shape cutouts (circle, square, triangle) and a board with the same shapes outlined, the learner places or directs each cutout onto its outline. Independent: all 3 placed with no cue; turning a piece to fit is allowed. Prompted: placed after the adult taps the right outline. Partner-assisted: hand guided to the match.",
      ],
    },
    {
      slug: "sort-rough-smooth",
      title: "Sort rough and smooth",
      description: "I can feel texture cards and sort them into rough and smooth trays.",
      subDomain: "elements-principles",
      universeRefs: ["u.art.aivo.elements-principles.prek.sort-rough-smooth"],
      entryPoint: true,
      evidence: [
        "Given 6 texture cards (3 clearly rough, 3 clearly smooth) and two trays with a sample card on each, the learner feels each card and places or directs it into a tray. Independent: all 6 sorted with no cue. Prompted: sorted after the adult rubs the card on the learner's hand and names the feel. Record not observed for cards the learner will not touch.",
      ],
    },
    {
      slug: "point-named-color",
      title: "Point to the color I hear",
      description: "I can point to red, blue or yellow when someone says the color.",
      subDomain: "color",
      universeRefs: ["u.art.aivo.color.prek.point-named-color"],
      entryPoint: true,
      evidence: [
        "Shown three color cards or objects (red, blue, yellow), the learner points to, looks at or touches the named color. Independent: 4 of 5 names correct with no cue. Prompted: correct after the adult narrows to two choices. Eye gaze counts as pointing; colour-vision differences are noted and the task is adapted.",
      ],
    },
    {
      slug: "match-color-objects",
      title: "Match things of the same color",
      description: "I can put red things in the red circle and blue things in the blue circle.",
      subDomain: "color",
      universeRefs: ["u.art.aivo.color.prek.match-color-objects"],
      prerequisites: ["point-named-color"],
      evidence: [
        "Given 6 objects in two colors and two colored bins or hoops, the learner places or directs every object into the bin of its color. Independent: all 6 correct with no cue. Prompted: correct after the adult holds one object beside each bin. Partner-assisted: hand guided to the bin.",
      ],
    },
    {
      slug: "spread-chosen-color",
      title: "Paint with the color I pick",
      description: "I can pick one paint color and spread it across my paper.",
      subDomain: "color",
      universeRefs: ["u.art.aivo.color.prek.spread-chosen-color"],
      prerequisites: ["point-named-color", "mark-with-tools"],
      evidence: [
        "Offered two paint colors, the learner picks one (pointing, reaching or eye gaze) and spreads it across the paper with a brush, sponge or adapted tool, covering more than one area. Independent: chooses and spreads with no model. Prompted: after the adult loads the tool and shows one stroke. Partner-assisted: hand-under-hand. The choice and the spreading are the evidence.",
      ],
    },
    {
      slug: "choose-start-making",
      title: "Choose and start making",
      description: "I can choose between two materials and start making something with my choice.",
      subDomain: "creative-process",
      universeRefs: ["u.art.aivo.creative-process.prek.choose-start-making"],
      entryPoint: true,
      evidence: [
        "Offered two materials or colors, the learner chooses one by reaching or pointing and begins making (marking, sticking, shaping) with it. Independent: a choice and a first action with no cue. Prompted: a first action after the adult places the chosen material in the learner's hand. The choice is honoured; which material is chosen is never scored.",
      ],
    },
    {
      slug: "stay-with-piece",
      title: "Keep working on my piece",
      description: "I can keep working on one piece for several minutes before I start something new.",
      subDomain: "creative-process",
      universeRefs: ["u.art.aivo.creative-process.prek.stay-with-piece"],
      prerequisites: ["choose-start-making"],
      evidence: [
        "Having started a piece, the learner keeps adding to the same piece across several actions (noted as a span, never scored as a duration), returning after any pause. Independent: continues on the same piece with the adult only narrating. Prompted: continues after the adult offers another material for the same piece. Choosing to stop is honoured and recorded as information, not failure.",
      ],
    },
    {
      slug: "share-finished-work",
      title: "Show my finished work",
      description: "I can hold up my finished piece or put it on the share shelf.",
      subDomain: "creative-process",
      universeRefs: ["u.art.aivo.creative-process.prek.share-finished-work"],
      prerequisites: ["stay-with-piece"],
      evidence: [
        "When the learner signals a piece is finished (or at the agreed end), the learner holds it up toward a partner or places or directs it onto the share shelf. Independent: shares with no cue beyond the routine's end. Prompted: shares after the adult points to the shelf or holds out hands. Partner-assisted: adult carries while the learner points to the shelf. The artwork is kept as the artifact with the learner's consent.",
      ],
    },
  ],
});
