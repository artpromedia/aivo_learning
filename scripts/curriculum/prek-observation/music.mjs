/** PreK observation protocols — music (k12w5-prek-music). Adult-judged in play; any body part counts; hearing access is noted. */
export const protocols = {
  "copy-loud-quiet": {
    easier: { prompt: "Play a drum very loud, then very quiet, saying 'big' and 'tiny' with hand size, and hand over the drum.", exemplar: "A matching big or small volume.", criteria: ["Independent: matches after the model alone on 3 of 4.", "Prompted: matches after 'big' or 'tiny' and the hand size are repeated.", "AAC loud or quiet drum choice is recorded as such."] },
    on_level: { prompt: "Play a drum clearly loud or clearly quiet and hand it over; four models.", exemplar: "A noticeably matching volume on most.", criteria: ["Independent: matches after the model alone on 3 of 4.", "Prompted: after 'big' or 'tiny' and the hand size.", "Adult-judged in play."] },
    harder: { prompt: "Play loud and quiet on a different instrument from the child's (adult on bell, child on drum).", exemplar: "Matches volume across instruments.", criteria: ["Independent: matches on 3 of 4 models.", "Prompted: after 'big' or 'tiny'.", "Different instruments are the difficulty."] },
  },
  "copy-one-move": {
    easier: { prompt: "Face the child, clap once slowly and loudly, and wait; four models.", exemplar: "One clap, tap or switch press after each model.", criteria: ["Independent: a single matching action after 3 of 4 models.", "Prompted: after the adult takes the child's hands into a clap position.", "Hand-under-hand is partner-assisted."] },
    on_level: { prompt: "Clap once or stomp once and wait; four models mixing the two.", exemplar: "The matching action, clap or stomp.", criteria: ["Independent: a single matching action after 3 of 4 models with no further cue.", "Prompted: after hands are placed in position.", "A tap on a tray or a switch press are equivalent forms."] },
    harder: { prompt: "A peer claps once or stomps once; the adult only watches.", exemplar: "Copies a peer's single action.", criteria: ["Independent: a matching action after 3 of 4 peer models.", "Prompted: after the adult points to the peer.", "Copying a peer is the difficulty."] },
  },
  "find-the-sound": {
    easier: { prompt: "Shake a loud shaker just to one side, out of direct view, and wait; four times.", exemplar: "Turns head, eyes or body toward it.", criteria: ["Independent: locates 3 of 4 sources with no cue.", "Prompted: locates after the sound is repeated louder.", "A vibrating or lighted source is the alternative form for limited hearing."] },
    on_level: { prompt: "A shaker, bell or recorded music plays from spots out of direct view; four sources.", exemplar: "Locates the source by turning or pointing.", criteria: ["Independent: locates 3 of 4 with no cue.", "Prompted: after a louder repeat.", "Hearing access noted."] },
    harder: { prompt: "A quiet sound (a soft bell) plays from behind the child; four sources.", exemplar: "Locates a quiet sound from behind.", criteria: ["Independent: locates 3 of 4 with no cue.", "Prompted: after a louder repeat.", "Quiet and behind are the difficulty."] },
  },
  "match-high-low-picture": {
    easier: { prompt: "Play a very high or very low note and hold the bird and bear pictures far apart.", exemplar: "Points to bird for high, bear for low.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: correct after the adult hums the sound again while touching the picture.", "Limited hearing is recorded not observed on this form."] },
    on_level: { prompt: "Play a clearly high or low sound; offer the bird and bear pictures; four sounds.", exemplar: "The right picture on most sounds.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after the sound is hummed by the picture.", "Hearing access noted."] },
    harder: { prompt: "Play high or low on a different instrument each time (voice, xylophone, keyboard).", exemplar: "High or low judged across instruments.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after a hummed repeat.", "Varied instruments are the difficulty."] },
  },
  "match-sound-instrument": {
    easier: { prompt: "Drum and bell in view. Play each in view once, then one behind a screen. Ask 'which one?'.", exemplar: "Points to the instrument that made the sound.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: correct after both are played in view and the hidden one again.", "Hearing access noted."] },
    on_level: { prompt: "Drum and bell in view. Play one behind a screen and ask 'which one?'; four trials.", exemplar: "The right instrument on most trials.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after both are played in view and the hidden one again.", "Eye gaze counts."] },
    harder: { prompt: "Drum, bell and shaker in view. Play one behind the screen; four trials.", exemplar: "The right instrument among three.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after a replay in view.", "Three instruments is the difficulty."] },
  },
  "move-and-freeze": {
    easier: { prompt: "A freeze game with long music sections and very clear stops; the adult freezes dramatically too.", exemplar: "Moves with the music and stops soon after silence.", criteria: ["Independent: stops with the music alone on 3 of 4 stops.", "Prompted: stops after 'freeze' or a stop card.", "Stillness is a game move, never a behavioural demand."] },
    on_level: { prompt: "A freeze game with clear starts and stops; four stops.", exemplar: "Begins moving when music starts and stops within a few seconds of silence.", criteria: ["Independent: with the music alone on 3 of 4 stops.", "Prompted: with 'freeze' or a stop card.", "Any body part, scarf or chair movement counts."] },
    harder: { prompt: "A freeze game with short music sections and the adult not modelling the freeze.", exemplar: "Freezes on short sections without a model.", criteria: ["Independent: with the music alone on 3 of 4 stops.", "Prompted: with 'freeze'.", "No adult model is the difficulty."] },
  },
  "move-fast-slow": {
    easier: { prompt: "Music that switches between very fast and very slow, with the adult moving alongside.", exemplar: "Changes movement speed with the music.", criteria: ["Independent: changes with the music alone on 3 of 4 changes.", "Prompted: after 'slow now' or a model.", "Speed is relative to the child's own range."] },
    on_level: { prompt: "Music that switches clearly between fast and slow; four changes.", exemplar: "Movement speed changes within a few seconds of each switch.", criteria: ["Independent: changes with the music alone on 3 of 4.", "Prompted: after 'slow now' or a model.", "Whole body, arms, scarf or wheelchair push all count."] },
    harder: { prompt: "Music with three speeds (slow, medium, fast) switching; four changes.", exemplar: "Three distinct movement speeds.", criteria: ["Independent: changes with the music alone on 3 of 4.", "Prompted: after a word or model.", "A third speed is the difficulty."] },
  },
  "move-to-volume": {
    easier: { prompt: "Music that changes between very loud and very quiet with the adult modelling big and small movements.", exemplar: "Bigger movements for loud, smaller for quiet.", criteria: ["Independent: changes with the music alone on 3 of 4 changes.", "Prompted: after a model.", "Hearing access noted."] },
    on_level: { prompt: "Music that changes clearly between loud and quiet; four changes.", exemplar: "Movement size follows volume.", criteria: ["Independent: changes with the music alone on 3 of 4.", "Prompted: after a model.", "Any body part counts."] },
    harder: { prompt: "Music that grows gradually louder then softer rather than switching.", exemplar: "Movement grows and shrinks with the gradual change.", criteria: ["Independent: follows the change with the music alone on 3 of 4 passes.", "Prompted: after a model.", "Gradual change is the difficulty."] },
  },
  "pat-steady-beat": {
    easier: { prompt: "A very familiar song at a slow tempo, the adult patting knees in clear view; count 'pat pat'.", exemplar: "Pats roughly in time for several beats.", criteria: ["Independent: 8 beats with the adult's patting as the only model.", "Prompted: 8 beats with a shoulder tap on each beat.", "No metronomic accuracy is scored."] },
    on_level: { prompt: "A familiar song at a slow steady tempo with the adult patting; no counting.", exemplar: "At least 8 consecutive beats roughly in time on knees, drum, tray or switch.", criteria: ["Independent: 8 beats with the adult's patting as the only model.", "Prompted: 8 beats with a shoulder tap each beat.", "Adult-judged approximation."] },
    harder: { prompt: "A familiar song at a slow tempo with the adult not patting.", exemplar: "Keeps the beat without a visual model.", criteria: ["Independent: 8 beats with the music alone.", "Prompted: with the adult patting as a model.", "No visual model is the difficulty."] },
  },
  "show-high-low": {
    easier: { prompt: "Play a very high then very low note while raising or lowering a ball in a tube alongside.", exemplar: "Reaches up for high, down for low.", criteria: ["Independent: correct direction on 3 of 4 sounds with sound and ball alone.", "Prompted: correct after the adult models the movement.", "The visual pitch cue is the alternative form for limited hearing."] },
    on_level: { prompt: "Play clearly high or low sounds (voice, xylophone, keyboard); four sounds.", exemplar: "Up for high, down or crouch for low, by hand, arm or gaze.", criteria: ["Independent: correct direction on 3 of 4 with the sound alone.", "Prompted: after a modelled movement.", "Hearing access noted."] },
    harder: { prompt: "Play high or low sounds that are closer together in pitch; four sounds.", exemplar: "Direction shown for closer pitches.", criteria: ["Independent: correct direction on 3 of 4 with the sound alone.", "Prompted: after a model.", "Closer pitches are the difficulty."] },
  },
  "stop-start-play": {
    easier: { prompt: "Shaker in hand, long music sections with very clear stops, the adult shaking and stopping alongside.", exemplar: "Shakes with the music, stops soon after it stops.", criteria: ["Independent: with the music alone on 3 of 4 starts and stops.", "Prompted: with the adult's 'go' and 'stop' gesture.", "Hand-under-hand shaking is partner-assisted."] },
    on_level: { prompt: "Shaker, wrist bell or switch-triggered shaker; music with clear starts and stops; four of each.", exemplar: "Starts with the music and stops within a few seconds.", criteria: ["Independent: with the music alone on 3 of 4.", "Prompted: with 'go' and 'stop' gestures.", "Any shaker form counts."] },
    harder: { prompt: "Shorter music sections and the adult not playing alongside.", exemplar: "Starts and stops without a model.", criteria: ["Independent: with the music alone on 3 of 4.", "Prompted: with 'go' and 'stop'.", "No model is the difficulty."] },
  },
  "trace-sound-direction": {
    easier: { prompt: "A slow slide-whistle glide up, then down, with the adult tracing alongside the first time.", exemplar: "Arm, hand, scarf or gaze traces the direction.", criteria: ["Independent: correct direction on 3 of 4 glides with the sound alone.", "Prompted: correct after the adult traces alongside.", "Any limb or gaze movement counts."] },
    on_level: { prompt: "Slide-whistle or voice siren glides up or down; four glides.", exemplar: "Direction traced on most glides.", criteria: ["Independent: correct direction on 3 of 4 with the sound alone.", "Prompted: after the adult traces alongside.", "Adult-judged."] },
    harder: { prompt: "Glides that change direction mid-way (up then down).", exemplar: "Traces the change of direction.", criteria: ["Independent: both directions traced on 3 of 4 glides.", "Prompted: after a trace alongside.", "The mid-way change is the difficulty."] },
  },
};
