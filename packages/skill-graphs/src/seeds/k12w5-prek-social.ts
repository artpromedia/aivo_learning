import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * SEL evidence records the teachable move the learner made in context;
 * it never declares a feeling wrong, never requires eye contact, stillness
 * or emotional conformity, and never scores a child's regulation state.
 */
export const k12w5PreKSocial = preKGraph({
  universeSubject: "social",
  title: "Social-emotional learning: K12-5 PreK repair",
  skills: [
    {
      slug: "match-feeling-faces",
      title: "Match feeling faces",
      description: "I can match a happy, sad or mad face card to the puppet that feels the same way.",
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.prek.match-feeling-faces"],
      entryPoint: true,
      evidence: [
        "A puppet or storybook character shows a clear happy, sad or mad expression; the learner picks, from 3 photo cards, the card with the same feeling by pointing, eye gaze or AAC. Independent: 3 of 4 matches correct with no cue. Prompted: correct after the adult names the feeling. The task matches expressions; it does not ask the learner to say how they feel.",
      ],
    },
    {
      slug: "feeling-symbol-checkin",
      title: "Check in with a feeling symbol",
      description: "I can point to or place a feeling symbol when an adult asks how I feel.",
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.prek.feeling-symbol-checkin"],
      prerequisites: ["match-feeling-faces"],
      evidence: [
        "At check-in, offered a board with happy, sad and mad symbols (plus 'something else' or 'don't know'), the learner points to or places a symbol when asked how they feel. Independent: a symbol chosen with no further cue. Prompted: chosen after the adult holds the board closer or offers two symbols. The chosen feeling is never scored right or wrong; the evidence is that the learner used the symbol to communicate.",
      ],
    },
    {
      slug: "favorite-activity-photo",
      title: "Show what I like",
      description: "I can pick the photo of my favorite activity to show what I like.",
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.prek.favorite-activity-photo"],
      entryPoint: true,
      evidence: [
        "Offered a choice board of 3 to 4 activity photos, the learner points to, reaches for or looks at one when asked what they like, and the same photo (or the same one or two) is chosen across 3 separate days. Independent: a choice made with no cue. Prompted: made after the adult offers two photos at a time. Consistency across days is noted as information about preference, not as a score.",
      ],
    },
    {
      slug: "copy-slow-breathing",
      title: "Copy slow breathing",
      description: "I can copy slow breathing like smelling a flower and blowing a pinwheel.",
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.prek.copy-slow-breathing"],
      entryPoint: true,
      evidence: [
        "During a calm moment (never during distress), the adult models 'smell the flower, blow the pinwheel' and the learner copies the slow in-and-out breath for 3 breaths, shown by the pinwheel moving or a hand on the belly rising. Independent: 3 breaths copied after the first model only. Prompted: copied with the adult breathing alongside and holding the pinwheel. This records a learned strategy; it does not measure the learner's calm.",
      ],
    },
    {
      slug: "use-calm-space",
      title: "Go to the calm space",
      description: "I can go to the calm-down space or take a squeeze toy or headphones when I have a big feeling.",
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.prek.use-calm-space"],
      prerequisites: ["copy-slow-breathing"],
      evidence: [
        "When a big feeling starts (only naturally occurring moments; nothing is staged), the learner moves toward the calm space or reaches for an offered sensory tool (squeeze toy too large to mouth, headphones, weighted lap pad). Independent: moves or reaches after the adult simply holds out the tool or gestures to the space. Prompted: after the adult walks alongside or places the tool in reach. Recorded as a strategy used; how long the feeling lasts is never scored.",
      ],
    },
    {
      slug: "wait-with-sand-timer",
      title: "Wait with the sand timer",
      description: "I can wait for my turn while I watch the sand timer and an adult talks me through it.",
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.prek.wait-with-sand-timer"],
      prerequisites: ["copy-slow-breathing"],
      evidence: [
        "During play, with a short sand timer (about 30 seconds) started and the adult narrating ('the sand is going... almost your turn'), the learner stays near the activity and takes the turn when the sand runs out. Independent: stays and takes the turn with narration only. Prompted: stays with the adult also offering a squeeze toy or a hand. Leaving and returning is recorded as information; the timer length is adjusted to the learner, never extended as a test.",
      ],
    },
    {
      slug: "point-to-feeling-child",
      title: "Find the child who feels that way",
      description: "I can point to the child in a photo who looks happy, sad or mad.",
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.prek.point-to-feeling-child"],
      prerequisites: ["match-feeling-faces"],
      evidence: [
        "Shown a photo of 2 to 3 children with clearly different expressions, the learner points to or looks at the child who looks happy, sad or mad when asked. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult makes the facial expression themselves. Photos show expressions only; no real classmate's feelings are judged.",
      ],
    },
    {
      slug: "caring-pretend-play",
      title: "Show caring in pretend play",
      description: "I can copy caring actions, like feeding a doll or patting a stuffed animal gently.",
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.prek.caring-pretend-play"],
      entryPoint: true,
      evidence: [
        "After the adult models one caring action with a doll or stuffed animal (feeding with a toy spoon, gentle pat, covering with a blanket), the learner copies it or performs a different caring action with the toy. Independent: a caring action performed after one model, no physical help. Prompted: performed after the adult hands the learner the spoon or blanket. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "return-dropped-toy",
      title: "Give back a dropped toy",
      description: "I can hand a dropped toy back to a friend when an adult shows me what happened.",
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.prek.return-dropped-toy"],
      prerequisites: ["caring-pretend-play"],
      evidence: [
        "When a peer drops a toy nearby and the adult points it out ('Look, Sam dropped the car'), the learner picks up or pushes the toy toward the peer, or points to it for the peer. Independent: toy returned after the adult's pointing out only. Prompted: returned after the adult says 'give it to Sam' and gestures. Partner-assisted: hand guided to pass the toy.",
      ],
    },
    {
      slug: "respond-to-greeting",
      title: "Answer a hello",
      description: "I can wave, nod, sign or press a button when someone says hello to me.",
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.prek.respond-to-greeting"],
      entryPoint: true,
      evidence: [
        "When a familiar adult or peer greets the learner by name, the learner responds within their own time with a wave, nod, sign, vocalization, look toward the greeter or an AAC greeting button. Independent: responds to the greeting alone on 2 of 3 greetings. Prompted: responds after the adult models a wave or taps the button. Eye contact is not required; any directed response counts.",
      ],
    },
    {
      slug: "exchange-toy-play",
      title: "Pass a toy during play",
      description: "I can hand a toy to a friend or take a toy a friend offers while we play side by side.",
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.prek.exchange-toy-play"],
      prerequisites: ["respond-to-greeting"],
      evidence: [
        "During side-by-side play, the learner hands a toy to a peer or takes a toy the peer holds out, on at least 2 occasions in a session. Independent: an exchange with no adult word or gesture. Prompted: exchange after the adult says 'give one to Ana' or guides the peer to offer. Partner-assisted: hand guided to give or take. The exchange, not the smile or look, is the evidence.",
      ],
    },
    {
      slug: "back-and-forth-turns",
      title: "Roll the ball back and forth",
      description: "I can roll a ball to a partner and get it back for several turns.",
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.prek.back-and-forth-turns"],
      prerequisites: ["exchange-toy-play"],
      evidence: [
        "Seated or positioned facing a partner about a metre apart, the learner rolls or pushes a large ball to the partner and receives it back for at least 3 exchanges with the adult cheering each turn. Independent: 3 exchanges with encouragement only. Prompted: exchanges after the adult says 'roll it to me' and taps the ball. Partner-assisted: hand-under-hand roll. Aim is not scored.",
      ],
    },
    {
      slug: "choose-between-two",
      title: "Choose between two",
      description: "I can choose one of two things by pointing, reaching or placing a card.",
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.prek.choose-between-two"],
      entryPoint: true,
      evidence: [
        "Offered two real items or two symbol cards (snack, song, activity), the learner indicates one by pointing, reaching, eye gaze or placing the card on a 'my choice' spot. Independent: a clear choice with no cue on 3 of 4 offers. Prompted: a choice after the adult brings each item closer in turn. The choice is honoured immediately; which item is chosen is never scored.",
      ],
    },
    {
      slug: "follow-safety-cue",
      title: "Follow the safety picture",
      description: "I can stop at the red stop sign on the door.",
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.prek.follow-safety-cue"],
      prerequisites: ["choose-between-two"],
      evidence: [
        "Approaching a door or area with a red stop sign posted, the learner stops before it and looks to an adult, during ordinary transitions. Independent: stops at the sign on 3 of 4 approaches with no adult word. Prompted: stops after the adult says 'stop sign' and points to it. Partner-assisted: adult's hand on shoulder. An adult stays within reach throughout; the sign is a teaching cue, never the only safety measure.",
      ],
    },
    {
      slug: "cleanup-when-cued",
      title: "Clean up when the song starts",
      description: "I can put toys in the labeled bin when the clean-up song starts.",
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.prek.cleanup-when-cued"],
      prerequisites: ["choose-between-two"],
      evidence: [
        "When the clean-up song or visual signal starts, the learner puts at least 2 toys into the picture-labeled bin. Independent: starts within the song and places toys with no further cue. Prompted: places toys after the adult hands one over and taps the bin. Partner-assisted: hand-under-hand. Carrying toys to a partner who places them counts.",
      ],
    },
  ],
});
