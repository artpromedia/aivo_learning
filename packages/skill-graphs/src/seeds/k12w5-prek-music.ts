import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Pitch and dynamics statements are adult-judged in play and qualified as
 * such; hearing access is recorded, and every listening task has a
 * vibration or visual alternative so a learner with limited hearing is
 * recorded not observed on the auditory form rather than not yet.
 */
export const k12w5PreKMusic = preKGraph({
  universeSubject: "music",
  title: "Music: K12-5 PreK repair",
  skills: [
    {
      slug: "copy-one-move",
      title: "Copy one clap",
      description: "I can copy one clap or one stomp right after someone shows me.",
      subDomain: "rhythm-meter",
      universeRefs: ["u.music.aivo.rhythm-meter.prek.copy-one-move"],
      entryPoint: true,
      evidence: [
        "Immediately after the adult or a peer claps once or stomps once, the learner produces one matching action (clap, stomp, tap on a tray or switch press). Independent: a single matching action after 3 of 4 models with no further cue. Prompted: after the adult takes the learner's hands into a clap position. Partner-assisted: hand-under-hand clap.",
      ],
    },
    {
      slug: "pat-steady-beat",
      title: "Pat the beat",
      description: "I can pat a steady beat on my knees or a drum along with a song I know.",
      subDomain: "rhythm-meter",
      universeRefs: ["u.music.aivo.rhythm-meter.prek.pat-steady-beat"],
      prerequisites: ["copy-one-move"],
      evidence: [
        "During a familiar song at a slow steady tempo, the learner pats knees, a drum or a tray, or presses a switch, roughly in time for at least 8 consecutive beats as judged by the adult. Independent: 8 beats with the adult's own patting as the only model. Prompted: 8 beats with the adult tapping the learner's shoulder on each beat. Adult-judged approximation; no metronomic accuracy is scored.",
      ],
    },
    {
      slug: "move-fast-slow",
      title: "Move fast and slow with the music",
      description: "I can move fast when the music is fast and slow when it is slow.",
      subDomain: "rhythm-meter",
      universeRefs: ["u.music.aivo.rhythm-meter.prek.move-fast-slow"],
      prerequisites: ["pat-steady-beat"],
      evidence: [
        "With music that switches clearly between fast and slow, the learner changes movement speed (whole body, arms, a scarf or a wheelchair push) to match, within a few seconds of each change, on 3 of 4 changes. Independent: changes with the music alone. Prompted: changes after the adult says 'slow now' or models. Any body part the learner can move counts.",
      ],
    },
    {
      slug: "show-high-low",
      title: "Reach high and crouch low",
      description: "I can reach up tall for high sounds and crouch down for low sounds.",
      subDomain: "pitch-melody",
      universeRefs: ["u.music.aivo.pitch-melody.prek.show-high-low"],
      entryPoint: true,
      evidence: [
        "As clearly high or clearly low sounds play (voice, xylophone, keyboard), the learner reaches up for high and down or crouches for low, or raises and lowers a hand, arm or gaze. Independent: correct direction on 3 of 4 sounds with the sound alone. Prompted: correct after the adult models the movement. Adult-judged in play; hearing access noted, and a visual pitch cue (a ball moving up a tube) is the alternative form.",
      ],
    },
    {
      slug: "match-high-low-picture",
      title: "Point to the bird or the bear",
      description: "I can point to the bird for a high sound and the bear for a low sound.",
      subDomain: "pitch-melody",
      universeRefs: ["u.music.aivo.pitch-melody.prek.match-high-low-picture"],
      prerequisites: ["show-high-low"],
      evidence: [
        "After a clearly high or clearly low sound plays, the learner points to or looks at the bird (high) or bear (low) picture. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult hums the sound again while touching the picture. Hearing access noted; a learner with limited hearing is recorded not observed on this form.",
      ],
    },
    {
      slug: "trace-sound-direction",
      title: "Trace the siren in the air",
      description: "I can move my arm up when a siren sound goes up and down when it goes down.",
      subDomain: "pitch-melody",
      universeRefs: ["u.music.aivo.pitch-melody.prek.trace-sound-direction"],
      prerequisites: ["show-high-low"],
      evidence: [
        "As a slide-whistle or voice siren glides up or down, the learner traces the direction with an arm, a hand, a scarf or gaze. Independent: correct direction on 3 of 4 glides with the sound alone. Prompted: correct after the adult traces alongside. Adult-judged; any limb or gaze movement counts.",
      ],
    },
    {
      slug: "find-the-sound",
      title: "Find where the sound is",
      description: "I can turn toward or point to where a sound is coming from.",
      subDomain: "listening",
      universeRefs: ["u.music.aivo.listening.prek.find-the-sound"],
      entryPoint: true,
      evidence: [
        "A sound source (shaker, bell, recorded music) plays from a spot out of the learner's direct view; the learner turns head, eyes or body toward it or points to it. Independent: locates 3 of 4 sources with no cue. Prompted: locates after the adult repeats the sound louder. Hearing access noted; for a learner with limited hearing, a vibrating or lighted source is the alternative form.",
      ],
    },
    {
      slug: "match-sound-instrument",
      title: "Which one made the sound?",
      description: "I can point to the drum or the bell to show which one just played.",
      subDomain: "listening",
      universeRefs: ["u.music.aivo.listening.prek.match-sound-instrument"],
      prerequisites: ["find-the-sound"],
      evidence: [
        "With a drum and a bell in view, the adult plays one behind a screen and the learner points to or looks at the instrument that made the sound. Independent: 3 of 4 correct with no cue. Prompted: correct after the adult plays both in view and then the hidden one again. Hearing access noted.",
      ],
    },
    {
      slug: "move-and-freeze",
      title: "Move and freeze",
      description: "I can move when the music plays and freeze when it stops.",
      subDomain: "listening",
      universeRefs: ["u.music.aivo.listening.prek.move-and-freeze"],
      prerequisites: ["find-the-sound"],
      evidence: [
        "During a freeze game with clear starts and stops, the learner begins moving (any body part, scarf or chair movement) when the music starts and stops within a few seconds of silence, on 3 of 4 stops. Independent: with the music alone. Prompted: with the adult saying 'freeze' or showing a stop card. Stillness is a game move here, never a behavioural demand.",
      ],
    },
    {
      slug: "copy-loud-quiet",
      title: "Play loud and quiet",
      description: "I can play the drum loud or quiet to copy the adult.",
      subDomain: "dynamics-expression",
      universeRefs: ["u.music.aivo.dynamics-expression.prek.copy-loud-quiet"],
      prerequisites: ["copy-one-move"],
      evidence: [
        "After the adult plays a drum clearly loud or clearly quiet, the learner plays with a noticeably matching volume as judged by the adult, on 3 of 4 models. Independent: matches after the model alone. Prompted: matches after the adult says 'big' or 'tiny' and shows the hand size. Adult-judged in play. Learners who cannot strike may choose a loud or quiet recorded drum on AAC, recorded as such.",
      ],
    },
    {
      slug: "move-to-volume",
      title: "Big moves for loud, small moves for quiet",
      description: "I can make big movements for loud music and small movements for quiet music.",
      subDomain: "dynamics-expression",
      universeRefs: ["u.music.aivo.dynamics-expression.prek.move-to-volume"],
      prerequisites: ["copy-loud-quiet", "move-fast-slow"],
      evidence: [
        "With music that changes clearly between loud and quiet, the learner makes bigger movements for loud and smaller for quiet (arms, scarf, head or chair movement), on 3 of 4 changes. Independent: changes with the music alone. Prompted: changes after the adult models. Any body part counts; hearing access noted.",
      ],
    },
    {
      slug: "stop-start-play",
      title: "Start and stop with the music",
      description: "I can start shaking my shaker when the music starts and stop when it stops.",
      subDomain: "dynamics-expression",
      universeRefs: ["u.music.aivo.dynamics-expression.prek.stop-start-play"],
      prerequisites: ["move-and-freeze"],
      evidence: [
        "Holding a shaker (or a wrist bell, or a switch-triggered shaker sound), the learner starts playing when the music starts and stops within a few seconds of it stopping, on 3 of 4 starts and stops. Independent: with the music alone. Prompted: with the adult's 'go' and 'stop' gesture. Partner-assisted: hand-under-hand shaking.",
      ],
    },
  ],
});
