/**
 * Wave 2 bespoke skill-lesson source for shard `music-g3-4` (40 Grades 3–4
 * Music skills, tutor: Cadence).
 *
 * Compiled by `scripts/curriculum/k12-9-wave2-lesson-packs.mjs` into:
 *   - `music-g3-lessons-fall-2026.ts` (20 Grade 3 skills)
 *   - `music-g4-lessons-fall-2026.ts` (20 Grade 4 skills)
 *
 * Every lesson follows the 7-phase instructional loop with concrete upper-elementary
 * rhythm grids, treble staff notation, melody contour maps, dynamics/tempo ladders,
 * form blueprints, culturally grounded documented listening examples, honest R12
 * recognition framing, and accessible visual/tactile/AAC/switch participation.
 */

export const lessons = {
  // =========================================================================
  // GRADE 3 (20 skills)
  // =========================================================================

  "aivo.music.3.compare-two-versions": {
    materials:
      "paired listening map strips, tempo/loudness/instrument comparison cards, highlight markers, and AAC label tiles",
    stimulus:
      "Listening Comparison Log — Traditional Melody 'Simple Gifts'\nVersion A: Solo acoustic guitar, soft volume (p), calm walking tempo; melody rises and falls through its familiar four phrases.\nVersion B: School brass quintet with snare drum, loud volume (f), brisk lively tempo; melody keeps the exact same pitch order and phrase contour.",
    teach:
      "Musicians can perform the very same song in strikingly different ways by changing performance choices without rewriting the tune. When you compare two versions, separate the melody itself—the pitch order and contour—from performance choices such as tempo, instrumentation, and loudness. In the 'Simple Gifts' log, Version B shifts from solo guitar to brass with snare drum, raises the loudness from piano to forte, and adopts a brisker tempo, yet the underlying melody remains unchanged. Listeners can track each difference on a four-phrase listening map using colored markers, printed cards, or AAC tiles.",
    guided: {
      prompt:
        "Review the Listening Comparison Log for 'Simple Gifts'. Which pair of observations accurately describes what changed from Version A to Version B while keeping the melody intact?",
      choices: [
        "The performers switched from solo guitar to a brass-and-drum ensemble and raised the dynamic level from soft to loud.",
        "The performers invented brand-new melody notes in every phrase and kept the exact same solo guitar timbre.",
        "The performers removed the snare drum in Version B and slowed the pulse down to a quiet lullaby.",
      ],
      correct: 0,
      hint: "Compare the instrument list and dynamic markings in Version A against Version B, then check the final note about pitch order.",
    },
    practice: {
      prompt:
        "Two classes record the Japanese folk song 'Sakura'. Recording 1 features a solo bamboo flute playing gently at a slow pace. Recording 2 features a string orchestra playing strongly at a moderate walking pace using the same pitches. How should you classify the changes?",
      choices: [
        "They are melody rewrites because changing from flute to violins always creates a new song.",
        "They are performance shifts in timbre, loudness, and tempo while the core tune stays recognizable.",
        "Neither recording changed anything musical because both versions stayed in the same key.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observation from a paired recording study to whether it describes a performance choice or a change to the melody itself.",
      pairs: [
        [
          "Switching from a wooden xylophone to a brass trumpet",
          "Performance choice: instrumentation",
        ],
        [
          "Moving a gentle lullaby pulse to a brisk marching pulse",
          "Performance choice: tempo",
        ],
        [
          "Lowering the volume from forte to pianissimo on the chorus",
          "Performance choice: dynamics",
        ],
        [
          "Rewriting the closing pitches so the tune leaps up instead of stepping down",
          "Melody change",
        ],
      ],
    },
    check: {
      prompt:
        "A student marks a four-box listening map for 'Twinkle, Twinkle, Little Star'. In Version 2, Box 1 stays identical to Version 1 on solo piano, but at Box 3 a cello enters and the volume swells louder while the tune continues unchanged. What belongs in Box 3 on the student's map?",
      choices: [
        "Label Box 3 as a melody rewrite because a low string instrument joined the piece.",
        "Leave Box 3 blank because only changes that begin in Box 1 count as performance differences.",
        "Mark Box 3 with two performance labels—added cello timbre and louder dynamics—noting the tune remained the same.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine a favorite photograph printed once in soft black-and-white and once in bright full color: the picture inside is the same, even though its presentation looks completely different. Songs work the same way. Ask two steady questions on every replay: First, did the tune's pitch pattern stay recognizable? Second, what did the performers alter in speed, loudness, or instrument color? Pointing to the exact box on your listening map or selecting AAC labels lets you prove where each performance shift begins.",
    transfer: {
      setting: "at a school concert comparison",
      prompt:
        "At a winter showcase, the third-grade choir sings 'This Little Light of Mine' softly a cappella, and later the jazz combo performs the same melody brightly with piano, bass, and trumpet. Which program note accurately compares both performances?",
      choices: [
        "Both groups presented the same melody while varying ensemble timbre, loudness, and accompaniment style.",
        "The jazz combo played an unrelated piece because no voices sang the lyrics aloud.",
        "The choir version lacked a melody because it did not include trumpet or drums.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "While comparing two recordings of 'Frère Jacques', Maya selects AAC cards for 'new instrument' and 'brisker tempo' at Measure 5, then taps 'same melody.' Devon argues that changing from glockenspiel to clarinet automatically means the melody changed too. Which analysis is musically accurate?",
      choices: [
        "Devon is right because every instrument produces a completely different melody even on the same notes.",
        "Maya is right because timbre and tempo are performance choices that can shift while the melody's pitches stay the same.",
        "Both students overlooked that recordings can only be compared if they have identical tempos.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing performance changes in tempo, instrumentation, or loudness from melody changes using listening evidence",
        notYet:
          "Treats any instrument, volume, or tempo shift as a brand-new melody or names only vague impressions without pointing to specific musical traits.",
        partly:
          "Identifies one valid change between paired excerpts and needs support to locate a second difference or separate performance choices from melody.",
        yes: "Locates and labels two or more performance differences in tempo, instrumentation, or dynamics via map, cards, or AAC while clearly distinguishing them from melody changes.",
      },
    },
  },

  "aivo.music.3.compose-pentatonic-melody": {
    materials:
      "C-pentatonic barred instruments (F and B bars removed), four-measure 4/4 grid sheets, stick-notation cards, and notation playback tablets",
    stimulus:
      "Four-Measure Composition Plan (Meter: 4/4, 4 beats per measure)\nAllowed C Major Pentatonic Pitch Bank: C (do), D (re), E (mi), G (sol), A (la)\nDraft Score:\nBar 1: C(1) D(1) E(1) G(1)  |  Bar 2: A(1) G(1) E(2)\nBar 3: G(1) E(1) D(1) C(1)  |  Bar 4: E(1) D(1) C(2)",
    teach:
      "A five-note pentatonic collection gives young composers a clear, balanced palette for writing a four-measure melody. In C major pentatonic, you build every pitch exclusively from C, D, E, G, and A, leaving out F and B so adjacent skips and steps blend smoothly. Each measure in 4/4 must hold pitches whose durations add up to exactly four beats—for example, four quarter notes (1+1+1+1) or two quarter notes plus one half note (1+1+2). Recording both pitch and duration on stick or staff notation lets another musician, or an accessible playback app, perform your exact design.",
    guided: {
      prompt:
        "Inspect the Draft Score in the Four-Measure Composition Plan. Which verification check confirms that Bar 2 follows both the pitch rule and the meter rule?",
      choices: [
        "Bar 2 includes the pitch F and totals five beats across three notes.",
        "Bar 2 uses only C-pentatonic notes (A, G, E) and sums to four beats (1 + 1 + 2 = 4).",
        "Bar 2 records pitch letters without showing how many beats each note lasts.",
      ],
      correct: 1,
      hint: "Check each note letter against C, D, E, G, A and add the beat numbers inside parentheses for Bar 2.",
    },
    practice: {
      prompt:
        "A composer drafts a four-measure tune in 4/4 using the C major pentatonic bank (C, D, E, G, A). Measure 3 currently reads: G (1 beat), F (1 beat), E (1 beat), D (1 beat). What single revision makes Measure 3 match the composition rules?",
      choices: [
        "Add a fifth quarter note on C at the end of Measure 3 so it sounds longer.",
        "Erase all beat values in Measure 3 so players can pick any rhythm they prefer.",
        "Replace F with a pentatonic pitch such as E or A while keeping all four quarter-note beats.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each four-beat composition measure to the feedback note that checks its C-pentatonic pitch bank and 4/4 duration total.",
      pairs: [
        ["C(1) E(1) G(2)", "Valid C-pentatonic pitches and 4 beats"],
        ["D(1) F(1) A(2)", "Uses pitch outside C pentatonic"],
        ["E(1) G(1) A(1)", "Totals only 3 beats in 4/4"],
        ["G(2) E(1) D(1) C(1)", "Totals 5 beats in 4/4"],
      ],
    },
    check: {
      prompt:
        "Noah enters his four-measure F-pentatonic melody (allowed notes: F, G, A, C, D) into a classroom playback sequencer. When he listens back, Measure 4 plays two quick eighth notes on A where his written score shows one half note on F. What should Noah do next?",
      choices: [
        "Edit the sequencer entry in Measure 4 so playback holds F for two full beats, matching his written score.",
        "Keep the mismatch because written scores and playback apps never need to agree.",
        "Delete Measures 1 through 3 so the piece only keeps the mismatched bar.",
      ],
      correct: 0,
    },
    reteach:
      "Treat your four-measure melody like a four-room building project with two clear blueprints: your pitch set and your beat budget. First, circle the five allowed notes—such as C, D, E, G, and A—and check that no outside letter sneaks into any bar. Second, add the durations inside each bar so every single measure totals four beats in 4/4. Finally, listen to a partner, barred instrument, or digital playback perform your score bar by bar, fixing any spot where the written symbol and the heard sound disagree.",
    transfer: {
      setting: "writing a theme for a class podcast",
      prompt:
        "Your class needs a four-measure pentatonic opening chime in 4/4 for its weekly science podcast using G major pentatonic (G, A, B, D, E). Which Measure 1 draft satisfies both the pitch bank and the meter?",
      choices: [
        "G (1 beat), B (1 beat), C (1 beat), D (1 beat)",
        "G (1 beat), A (1 beat), B (1 beat), D (1 beat)",
        "G (2 beats), D (2 beats), E (1 beat)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Eli writes a four-measure C-pentatonic score in 4/4 with clear pitch letters and stick-notation stems, checks every bar adds up to four beats, and uses an accessible playback pad to verify every note sounds as written. Which statement best explains why Eli's score is ready for another player?",
      choices: [
        "Eli used every single key on the piano keyboard and avoided writing any rhythms down.",
        "Eli chose random pitches after hearing the playback instead of writing them on the page.",
        "Eli stayed inside the five-note set, balanced each measure to four beats, and verified that playback matched both pitch and duration.",
      ],
      correct: 2,
      rubric: {
        what: "checking and organizing a four-measure pentatonic score with accurate pitch bank, meter totals, and score-to-sound match",
        notYet:
          "Includes non-pentatonic pitches, leaves durations unmarked, or skips checking whether playback aligns with the written score.",
        partly:
          "Builds a four-measure melody mostly within the pentatonic bank or meter and needs one cue to fix a beat total or score mismatch.",
        yes: "Organizes four complete measures inside the specified pentatonic set with clear pitch/duration notation and verifies score-to-sound alignment (original live composition evaluated via rubric).",
      },
    },
  },

  "aivo.music.3.conduct-simple-meters": {
    materials:
      "two-beat and three-beat conducting path cards, lightweight pointer wands, learner-controlled beat-light strips, and clear meter recordings",
    stimulus:
      "Simple-Meter Conducting Guide\nTwo-Beat Pattern (2/4 — Strong, weak):\n  Beat 1: Downward motion on the strong beat\n  Beat 2: Upward rebound on the weak beat\nThree-Beat Pattern (3/4 — Strong, weak, weak):\n  Beat 1: Downward motion on the strong beat\n  Beat 2: Outward motion to the side\n  Beat 3: Upward return preparing the next strong Beat 1",
    teach:
      "Conducting turns recurring beat groups into a clear, visible path that musicians can follow together. Whether you move a hand, guide a pointer along a laminated path card, or trigger beat lights on an accessible panel, Beat 1 always moves downward to mark each strong downbeat. In two-beat music (2/4), the path cycles cleanly Down–Up; in three-beat music (3/4), it forms a triangle shape moving Down–Out–Up. Staying aligned with the recording means landing every downward Beat 1 right on the strong beat at a steady, comfortable tempo.",
    guided: {
      prompt:
        "According to the Simple-Meter Conducting Guide, which motion sequence accurately traces a three-beat waltz cycle from one strong beat to the next?",
      choices: [
        "Down on Beat 1, straight up on Beat 2, and stop until the song finishes.",
        "Out on Beat 1, down on Beat 2, and down again on Beat 3.",
        "Down on Beat 1, outward to the side on Beat 2, and upward on Beat 3.",
      ],
      correct: 2,
      hint: "Look at the three-beat triangle instructions in the guide and find where the downward motion always lands.",
    },
    practice: {
      prompt:
        "You listen to a crisp march recording where a bass drum strikes firmly on Beat 1 and a snare tap answers lightly on Beat 2 in a repeating STRONG–weak cycle. Which conducting choice matches this meter?",
      choices: [
        "Trace the two-beat Down–Up pattern so every downward stroke lands on the bass drum.",
        "Trace the three-beat Down–Out–Up triangle so Beat 1 shifts onto the snare tap every other measure.",
        "Move only when the melody gets louder and ignore the steady drum cycle.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each conducting cue or beat accent pattern to the meter or beat position it represents.",
      pairs: [
        ["STRONG – weak – STRONG – weak", "Two-beat meter (2/4)"],
        ["STRONG – weak – weak – STRONG – weak – weak", "Three-beat meter (3/4)"],
        ["Downward stroke landing on the group boundary", "Beat 1 (downbeat)"],
        ["Upward rebound that leads smoothly into Beat 1", "Final beat of the measure"],
      ],
    },
    check: {
      prompt:
        "During a three-beat folk waltz, Sam uses a switch-controlled three-light beat board (Green = Beat 1, Yellow = Beat 2, Blue = Beat 3). Halfway through, Green begins flashing on the weak second beat instead of the strong beat. What adjustment restores alignment?",
      choices: [
        "Switch off Yellow and Blue permanently so only one light stays lit.",
        "Realign Green to flash on the next strong downbeat, followed evenly by Yellow and Blue.",
        "Press all three lights simultaneously on every melody note.",
      ],
      correct: 1,
    },
    reteach:
      "Every repeating meter has a home landmark: Beat 1, the strong downbeat. Think of Beat 1 like the bottom point of a bouncing ball—your hand, pointer, or first beat light always lands there right when the strong beat sounds. After Beat 1, count how many lighter beats pass before the next strong beat arrives. If one lighter beat passes (1–2), bounce straight back Up; if two lighter beats pass (1–2–3), sweep Out on 2 and lift Up on 3 so you arrive cleanly back at Down.",
    transfer: {
      setting: "leading a classroom folk dance warm-up",
      prompt:
        "A classroom recording of a Peruvian waltz begins with one short pickup note right before the first strong beat, then continues in steady groups of three. How should the student leader prepare the conducting motion?",
      choices: [
        "Begin with a downward Beat 1 on the weak pickup note so every later measure stays shifted off.",
        "Skip Beat 2 in the first four measures until the melody repeats.",
        "Give a gentle upward preparation on the pickup so the first downward Beat 1 lands squarely on the strong beat.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two students analyze a brass band recording that pulses STRONG–weak–weak throughout. Priya selects the 3/4 Down–Out–Up card and explains that the upward Beat 3 prepares each returning downbeat. Leo picks the 2/4 Down–Up card because the band sounds energetic. Which reasoning demonstrates accurate meter matching?",
      choices: [
        "Priya's choice fits because meter depends on the repeating three-beat accent group, not on how energetic the music feels.",
        "Leo's choice fits because lively music always uses a two-beat conducting cycle.",
        "Neither card fits because brass bands cannot be conducted with visual path cards.",
      ],
      correct: 0,
      rubric: {
        what: "matching two-beat and three-beat conducting patterns to recurring strong-beat groupings",
        notYet:
          "Confuses two-beat and three-beat accent groups or places the downward Beat 1 on weak beats without checking the recurring cycle.",
        partly:
          "Identifies 2/4 or 3/4 correctly in clear excerpts and needs a prompt to align the downward Beat 1 or upward preparation.",
        yes: "Distinguishes two-beat and three-beat groupings accurately and connects each to its repeating conducting path (live gesture/pointer/beat-light alignment observed separately with rubric).",
      },
    },
  },

  "aivo.music.3.design-a-soundscape": {
    materials:
      "short scene poems, acoustic classroom percussion (maraca, triangle, hand drum, rainstick), sound-trigger tablets, and start/stop cue charts",
    stimulus:
      "Scene Poem & Soundscape Cue Draft\nLine 1: 'Dry leaves skitter along the wooden porch rail.'\nLine 2: 'A faraway freight whistle hums down the misty valley.'\nLine 3: 'Soft snow settles across the quiet yard.'\nSound Sources: Maraca (crisp dry shake) | Low recorder tone (sustained airy hum) | Metal triangle (light clear ring)",
    teach:
      "A soundscape brings a poem or story scene to life by layering carefully chosen sounds with a clear start-and-stop plan. First, compare the acoustic qualities of your available sound sources—such as crisp dry shakes, sustained airy tones, or clear metallic rings—so each scene moment has a distinct timbre chosen by the composer rather than fixed cultural stereotypes. Next, write exact entrance and exit cues anchored to words or numbered beats in the poem. A readable cue chart allows live players or students using accessible switch triggers to enter cleanly and stop right on time.",
    guided: {
      prompt:
        "Look at the Scene Poem & Soundscape Cue Draft. Which cue plan gives performers a clear, contrasting start-and-stop map for Lines 1 and 2?",
      choices: [
        "Maraca enters on 'Dry leaves' and stops after 'rail'; low recorder enters on 'freight whistle' and fades out after 'valley.'",
        "All three instruments play continuously at full volume from the first word until the poem ends.",
        "Use only the maraca for all three lines without writing down when it should stop.",
      ],
      correct: 0,
      hint: "Look for contrasting sound sources paired with specific starting words and stopping words.",
    },
    practice: {
      prompt:
        "A group designs a soundscape for a poem about a quiet library where a grandfather clock ticks, pages turn, and a rainstorm taps the skylights. Their draft lists 'clock, pages, rain' with no stop cues. What is the main flaw in their cue plan?",
      choices: [
        "They selected too few instruments to represent a quiet room.",
        "Library poems cannot include soft percussion sounds.",
        "Without written start and stop cues, players will not know when each texture should enter, overlap, or exit.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each soundscape planning decision to the specific element of a working cue plan it satisfies.",
      pairs: [
        [
          "Pairing a short crisp woodblock click with a long shimmering cymbal roll",
          "Contrasting acoustic timbres",
        ],
        [
          "Marking 'Enter on the word thunder' above the drum line",
          "Clear entrance cue",
        ],
        [
          "Marking 'Mute gently on the word hush' above the shaker line",
          "Clear exit cue",
        ],
        [
          "Assigning recorded rain triggers to a single-switch tablet pad",
          "Accessible realization option",
        ],
      ],
    },
    check: {
      prompt:
        "During rehearsal of a sunrise-over-the-harbor poem, the cue chart says: 'Hand drum—soft steady heartbeat starts at Line 1, stops at Line 3; glockenspiel—gentle high shimmer enters at Line 2, fades out at Line 4.' Which line should feature BOTH sounds overlapping?",
      choices: [
        "Line 1 only, before the glockenspiel enters.",
        "Line 2, while the hand drum continues and the glockenspiel joins.",
        "Line 4 only, after the hand drum has already stopped.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a soundscape cue sheet like stage directions for sound instead of actors. Every sound needs three facts written right beside the poem: WHO makes the sound (a chosen instrument or digital trigger with a clear acoustic quality), WHEN it enters (an exact word or visual conductor signal), and WHEN it stops (so sounds do not blur into accidental noise). Testing your chart once with a reader lets you verify that each entrance and ending feels intentional and crisp.",
    transfer: {
      setting: "scoring a student puppet play",
      prompt:
        "Third graders are creating a two-minute puppet scene where a sailboat glides across a calm bay, passes a clanging buoy bell, and docks gently at twilight. Which soundscape plan best demonstrates contrasting timbres and clear cues?",
      choices: [
        "Brush a drumhead softly during the sailing text (stop at 'docked'), strike a clear metal bell twice on 'buoy,' and sound a single soft chime on 'twilight.'",
        "Play a steady loud marching snare drum throughout the entire play from curtain open to curtain close.",
        "Let each student pick an instrument spontaneously during the performance with no written cue sheet.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Tessa plans a soundscape for a canyon-echo poem using a wooden clave tap, a sustained rainstick, and a switch-triggered wind sample. She writes start words, stop words, and dynamic notes beside every line. What makes Tessa's plan well constructed?",
      choices: [
        "She assigns fixed cultural meanings to each instrument so every scene uses the same stereotype.",
        "She avoids writing stop cues so every sound lingers indefinitely.",
        "She chooses contrasting acoustic qualities, documents exact entrance and exit cues, and builds in accessible performance triggers.",
      ],
      correct: 2,
      rubric: {
        what: "selecting contrasting sound sources and documenting exact entrance/exit cues for a scene soundscape",
        notYet:
          "Lists sound sources without contrasting qualities or leaves out clear start and stop cues tied to the poem or scene.",
        partly:
          "Selects contrasting sounds or writes entrance cues, and needs support to specify exit cues or align overlaps cleanly.",
        yes: "Selects contrasting acoustic timbres without stereotypes and records clear entry/exit cues that performers or accessible triggers can realize (live realization observed via rubric).",
      },
    },
  },

  "aivo.music.3.follow-tempo-cues": {
    materials:
      "tempo-change cue cards (accelerando, ritardando, a tempo), conductor pointer, visual pulse light bar, and steady percussion instruments",
    stimulus:
      "Ensemble Tempo Cue Strip (12 Measures)\nMeasures 1–4: Steady moderate pulse (andante)\nMeasures 5–8: accelerando (accel.) — conductor's beat spacing gradually tightens step by step\nMeasures 9–12: ritardando (rit.) — conductor's beat spacing gradually widens smoothly to the final note",
    teach:
      "In an ensemble, tempo does not always stay locked to one unchanging pulse from start to finish; sometimes a leader guides everyone smoothly into a brisker or slower pace together. An 'accelerando' signals a gradual step-by-step increase in tempo, while a 'ritardando' signals a gradual step-by-step slowing down—never a sudden jump all at once. Watching a conductor's beat rebound, a visual pulse bar, or a tactile shoulder/table tap lets every player adjust the space between beats as one team. Previewing the tempo range and restarting cleanly during rehearsal helps the entire group stay comfortable and unified.",
    guided: {
      prompt:
        "Look at Measures 5–8 on the Ensemble Tempo Cue Strip marked 'accelerando (accel.)'. How should the ensemble respond to the conductor's cue?",
      choices: [
        "Jump suddenly to double speed on Measure 5 Beat 1 and stop watching the conductor.",
        "Gradually shorten the time between beats step by step together across Measures 5–8 while watching the leader's cue.",
        "Slow down steadily across Measures 5–8 until the music stops completely.",
      ],
      correct: 1,
      hint: "Notice the word 'gradual' in how accelerando changes beat spacing across four full measures.",
    },
    practice: {
      prompt:
        "As a class orchestra reaches the closing four measures of a folk dance marked 'ritardando', the conductor widens each conducting arc smoothly. Half the percussionists keep their earlier tempo while the rest slow down. What caused the ensemble to split apart?",
      choices: [
        "The percussionists who kept the original tempo stopped tracking the conductor's widening beat spacing.",
        "The conductor forgot to change the dynamic marking from piano to forte.",
        "Ritardando means every player chooses a different independent tempo at the end.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each tempo-change cue or visual conducting clue to the ensemble response it signals.",
      pairs: [
        ["accelerando (accel.)", "Gradually make the pulse brisker together"],
        ["ritardando (rit.)", "Gradually widen the pulse slower together"],
        ["a tempo", "Return cleanly to the original steady pulse"],
        [
          "Visual light pulse spacing growing wider beat by beat",
          "Accessible visual cue for slowing down",
        ],
      ],
    },
    check: {
      prompt:
        "A melody begins at a comfortable walking pulse, slows smoothly through a marked 'ritardando' in Measures 7–8, and prints 'a tempo' at Measure 9. What happens at Measure 9?",
      choices: [
        "The group keeps slowing down even further until Measure 12.",
        "The group stops playing and switches instruments.",
        "The group returns cleanly to the opening walking pulse guided by the leader's beat.",
      ],
      correct: 2,
    },
    reteach:
      "Picture a train smoothly leaving a station and later gliding smoothly into the next platform. It does not teleport from still to full cruise in a single snap—each wheel turn gets slightly closer together when accelerating (accelerando) and slightly farther apart when easing into the station (ritardando). Keep your eyes on the leader's beat point, light strip, or tactile cue on every single beat so you adjust spacing one gentle step at a time instead of jumping ahead or lagging behind.",
    transfer: {
      setting: "rehearsing a train song finale",
      prompt:
        "Your ensemble rehearses an arrangement of a train folk song whose final eight measures gradually slow down as the imagined locomotive coasts into the depot. A teammate uses a visual beat-bar tablet synced to the conductor. Which rehearsal habit keeps everyone aligned?",
      choices: [
        "Look away from the conductor during the final eight measures and count silently alone.",
        "Preview the widest final beat spacing together and track each widening visual or conducting beat smoothly.",
        "Wait until the last single note and abruptly pause for five seconds.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a playback check, Jordan spots that Measures 1–4 stay even, Measures 5–6 tighten beat spacing evenly, and Measures 7–8 widen back to a calm landing. Which sequence of markings matches what Jordan observed?",
      choices: [
        "Steady pulse, then accelerando, then ritardando.",
        "Ritardando, then steady pulse, then accelerando.",
        "Unchanging steady pulse across all eight measures.",
      ],
      correct: 0,
      rubric: {
        what: "recognizing gradual tempo-change cues (accelerando, ritardando, a tempo) and ensemble tracking strategies",
        notYet:
          "Confuses accelerando with ritardando or treats tempo changes as sudden jumps instead of gradual pulse adjustments.",
        partly:
          "Names accelerando or ritardando accurately and needs one reminder to distinguish gradual spacing changes from a tempo returns.",
        yes: "Distinguishes accelerando, ritardando, and a tempo accurately and identifies coordinated ensemble tracking via conducting or accessible visual/tactile cues (live performance observed via rubric).",
      },
    },
  },

  "aivo.music.3.maintain-ostinato": {
    materials:
      "woodblocks, hand drums, four-beat ostinato pattern cards, dual-track rhythm strips, and tap-pad controllers",
    stimulus:
      "Two-Layer Percussion Score (4/4 — 4 beats per cycle)\nOstinato Layer (Woodblock — repeats unchanged for 4+ cycles):\n  Beat 1: Quarter (ta) | Beat 2: Two eighths (ti-ti) | Beat 3: Quarter (ta) | Beat 4: Quarter rest (shh)\nContrasting Class Rhythm (Hand Drum):\n  Beat 1–2: Half note (ta-a) | Beat 3: Quarter (ta) | Beat 4: Quarter (ta)",
    teach:
      "A rhythmic ostinato is a short, stubborn rhythm pattern that repeats over and over without changing while other musical layers sound beside it. In the Two-Layer Percussion Score, the woodblock guards its four-beat cycle—ta, ti-ti, ta, rest—through at least four consecutive measures even though the hand drum plays a half note on Beats 1–2 and strikes on Beat 4 right where the woodblock stays silent. Protecting an ostinato takes two steady checks: keep every attack point on its exact beat, and guard every silent rest so you do not accidentally echo the other group's rhythm.",
    guided: {
      prompt:
        "Examine Beat 4 in the Two-Layer Percussion Score. When the hand drum strikes Beat 4, what must the woodblock ostinato player do to protect their pattern?",
      choices: [
        "Strike Beat 4 along with the hand drum so both layers sound identical.",
        "Add two extra eighth notes on Beat 4 to make the woodblock louder.",
        "Honor the written quarter rest on Beat 4 so the woodblock enters cleanly again on the next Beat 1.",
      ],
      correct: 2,
      hint: "Look directly at Beat 4 of the Ostinato Layer line—is there a sound or a silence there?",
    },
    practice: {
      prompt:
        "During Cycle 3 of a four-cycle ostinato ('ti-ti, ta, ti-ti, ta'), a partner group enters on claves playing 'ta-a, ta-a' (two half notes). A woodblock player switches to half notes in Cycle 3 so the parts match. Did they maintain the ostinato?",
      choices: [
        "Yes, because matching the partner group makes the ostinato stronger.",
        "No, because an ostinato keeps its original four-beat rhythm unchanged against contrasting parts.",
        "Yes, because ostinatos only need to last for the first two cycles before changing.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rehearsal observation from a two-part percussion piece to whether it protects or breaks the four-beat ostinato.",
      pairs: [
        [
          "Woodblock repeats 'ta, ti-ti, ta, rest' evenly for four full measures while drums play half notes",
          "Maintains ostinato",
        ],
        [
          "Tap-pad player triggers Beat 1 accurately at every new cycle despite contrasting shaker accents",
          "Maintains ostinato",
        ],
        [
          "Player drops the Beat 4 rest and jumps early into the next measure",
          "Breaks ostinato duration",
        ],
        [
          "Player abandons 'ta, ti-ti, ta, rest' and copies the hand drum's half-note rhythm",
          "Breaks ostinato independence",
        ],
      ],
    },
    check: {
      prompt:
        "A four-beat ostinato is written as 'quarter, quarter, two eighths, quarter' in 4/4. Across four unbroken cycles, how many total beats pass, and where does the two-eighth figure land inside every cycle?",
      choices: [
        "16 total beats pass, and the two-eighth figure lands consistently on Beat 3 of every cycle.",
        "12 total beats pass, and the two-eighth figure shifts to a different beat each measure.",
        "8 total beats pass, and the two-eighth figure only plays once in Cycle 1.",
      ],
      correct: 0,
    },
    reteach:
      "Think of an ostinato like a steady heartbeat ticking beneath a conversation: the words floating above may change rhythm every moment, yet the heartbeat keeps its exact four-beat loop. Before combining layers, say or tap your four-beat loop silently while pointing to Beats 1, 2, 3, and 4 on your card. When the contrasting rhythm joins in, anchor your eyes to your own beat strip—especially on rests—so your entry points and durations remain rock solid.",
    transfer: {
      setting: "accompanying a playground jump-rope chant",
      prompt:
        "While classmates chant a lively rhythmic poem with varied long and short words, you program an accessible percussion pad to loop a steady four-beat ostinato: 'quarter, rest, two eighths, quarter.' Which check verifies your loop stays faithful during the chant?",
      choices: [
        "Change the loop to match every syllable of the spoken chant.",
        "Delete the Beat 2 rest whenever the poem gets exciting.",
        "Confirm that Beat 1 re-enters every four beats and Beat 2 stays silent throughout all cycles.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a percussion duet, Elena tracks her four-beat ostinato ('two eighths, quarter, rest, quarter') across four full cycles against a classmate's contrasting rhythm. Afterward she reviews her beat grid and notes that Beat 3 stayed silent and Beat 1 lined up with the steady pulse every time. Why does Elena's check confirm ostinato control?",
      choices: [
        "It shows she played louder than her classmate on every beat.",
        "It verifies that her repeating pattern kept its exact entry points, rests, and durations across all cycles.",
        "It proves both percussion parts played the exact same rhythm in unison.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing and protecting a four-beat rhythmic ostinato against a contrasting rhythm",
        notYet:
          "Merges the ostinato into the contrasting rhythm or drops beats and rests across repeating cycles.",
        partly:
          "Keeps the ostinato recognizable for one or two cycles and needs a beat-grid cue to preserve rests or entry points against contrast.",
        yes: "Accurately identifies ostinato entry points, beat totals, and rest boundaries across four cycles against contrast (live percussion or trigger independence observed via rubric).",
      },
    },
  },

  "aivo.music.3.major-scale-patterns": {
    materials:
      "diatonic resonator bells or barred xylophones, vertical solfege ladder (do-re-mi-fa-sol-la-ti-do'), tonic home-card markers, and AAC pitch labels",
    stimulus:
      "C Major Scale Ladder (Home Tone / Tonic: do = C)\nAscending:  do(C) → re(D) → mi(E) → fa(F) → sol(G) → la(A) → ti(B) → high do(C')\nDescending: high do(C') → ti(B) → la(A) → sol(G) → fa(F) → mi(E) → re(D) → do(C)",
    teach:
      "A major scale is an ordered staircase of eight scale steps traveling from low 'do' up to high 'do' and stepping back down again. The starting and ending note 'do' is called the tonic, or home tone, because the surrounding pitches create a strong musical pull back toward it. In C major, C is 'do'; in G major, G is 'do'. When an ascending pattern pauses on 'ti' right underneath high 'do', or a descending pattern pauses on 're' just above low 'do', ears recognize immediately that returning to 'do' settles the phrase home.",
    guided: {
      prompt:
        "Use the C Major Scale Ladder. If a descending melody plays high do (C'), ti (B), la (A), sol (G), fa (F), mi (E), re (D) and pauses there, which pitch brings the pattern home to the tonic?",
      choices: [
        "Low do (C), stepping down one scale step from re to settle on the home tone.",
        "Sol (G), leaping up past mi and fa to stop in the middle of the staircase.",
        "Ti (B), jumping up near the top of the scale without landing on do.",
      ],
      correct: 0,
      hint: "Look at the final note at the bottom of the descending line on the C Major Scale Ladder.",
    },
    practice: {
      prompt:
        "A teacher sets the tonal context in G major (G–A–B–C–D–E–F#–G), where G is 'do'. Students listen to a short ascending fragment: G–A–B–C–D–E–F# (do–re–mi–fa–sol–la–ti). Which pitch completes the scale and serves as the home tone?",
      choices: [
        "C, because C is always the home tone in every key.",
        "High G (high do), because G is the tonic of G major and lies one step above F# (ti).",
        "D (sol), because D sits halfway down the G major scale.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each major-scale clue to its correct solfege name or tonal role.",
      pairs: [
        ["The home tone (tonic) that opens and closes a major scale", "do"],
        ["The leading step sitting right below high do", "ti"],
        ["The scale step sitting just above low do", "re"],
        ["Moving step by step from low do up through all notes to high do", "Ascending major scale"],
      ],
    },
    check: {
      prompt:
        "In C major, which sequence shows a complete descending major scale pattern from high do back to the home tone without skipping any scale degree?",
      choices: [
        "C' – B – A – G – F – E – D – C",
        "C' – A – G – E – D – C",
        "C – D – E – F – G – A – B – C'",
      ],
      correct: 0,
    },
    reteach:
      "Imagine climbing a tall slide from the bottom step (low do) up seven rungs to the top platform (high do), then walking back down every single step to the ground. Neither 're' (one step above the bottom) nor 'ti' (one step below the top) feels like a resting place—both lean directly toward 'do'. Whenever you check a new major key, locate 'do' first by pointing to its tonic card or AAC tile, and verify that every scale step appears in order before settling back home on 'do'.",
    transfer: {
      setting: "checking a chorus warm-up in F major",
      prompt:
        "Before singing a folk song in F major (F–G–A–B♭–C–D–E–F), the choir warms up by stepping down from high F to G and holding G expectantly. Which note must the choir sing next to resolve onto the home tone?",
      choices: [
        "High C, jumping back up to the middle of the warm-up.",
        "A, moving away from the bottom of the scale.",
        "Low F (do), stepping down from G (re) onto the F major tonic.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Liam hears an incomplete ascending phrase in C major: C–D–E–F–G–A–B. He points to the 'do' home-tone card and taps high C on his accessible keyboard to finish the phrase. Why does Liam's choice demonstrate understanding of a major tonic?",
      choices: [
        "Because B (ti) is the highest possible note on a keyboard.",
        "Because recognizing B as ti leads directly to high C (do), settling the major scale on its home tone.",
        "Because every musical phrase must finish on a louder note than it started.",
      ],
      correct: 1,
      rubric: {
        what: "identifying ascending/descending do-to-do major scale patterns and resolving to the home tone do",
        notYet:
          "Selects an unrelated middle pitch as home tone or omits scale degrees when tracing a major scale pattern.",
        partly:
          "Traces ascending or descending scale steps accurately and needs a tonal cue to identify do in a new key or resolve an incomplete phrase.",
        yes: "Identifies do as the tonic in supplied major keys, traces full do-to-do patterns, and selects the tonic resolution accurately (vocal/instrumental production observed via rubric).",
      },
    },
  },

  "aivo.music.3.name-orchestral-instruments": {
    materials:
      "sourced solo and ensemble audio clips (flute, trumpet, violin, timpani), orchestral family photo cards, listening mats, and AAC instrument labels",
    stimulus:
      "Orchestral Timbre Reference — Four Featured Instruments\n• Flute (Woodwind): Transverse silver/metal tube; player blows air across an open tone hole (no reed); bright, airy, agile high tone.\n• Trumpet (Brass): Coiled metal tubing with three valves; player buzzes lips into a cup mouthpiece; crisp, bold fanfare tone.\n• Violin (String): Four strings sounded with a horsehair bow or plucked fingers; warm, singing upper-register tone.\n• Timpani (Pitched Percussion): Large copper kettledrums struck with felt mallets and tuned to definite low pitches via foot pedals.",
    teach:
      "Each family in a symphony orchestra creates sound in a distinct physical way, giving its instruments an unmistakable tone color, or timbre. A flute belongs to the woodwind family because an air column vibrates as air splits across its tone hole, producing an airy, agile high sound. A trumpet belongs to the brass family, creating a bold fanfare voice when buzzed lips vibrate inside a cup mouthpiece. A violin produces singing, sustained melodies from bowed strings, while timpani—tuned copper kettledrums struck with felt mallets—provide resonant pitched drum rolls and thunderous low accents.",
    guided: {
      prompt:
        "Use the Orchestral Timbre Reference. A solo recording features a bold, bright metallic fanfare created by buzzing lips into a cup-shaped mouthpiece. Which instrument and family match this sound?",
      choices: [
        "Flute — Woodwind family",
        "Trumpet — Brass family",
        "Timpani — Percussion family",
      ],
      correct: 1,
      hint: "Look for the instrument whose sound starts with buzzed lips in a cup mouthpiece and creates a fanfare tone.",
    },
    practice: {
      prompt:
        "During an orchestral excerpt, a performer draws a horsehair bow smoothly across four taut strings to play a soaring high melody above quiet accompaniment. Which instrument picture card should you select?",
      choices: [
        "Timpani, because copper bowls carry high melodies.",
        "Flute, because bows vibrate air across a tone hole.",
        "Violin, because a bowed string produces that singing high string timbre.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each featured orchestral instrument to the sound-production clue and family that identify it.",
      pairs: [
        ["Flute", "Woodwind: air stream across open tone hole"],
        ["Trumpet", "Brass: buzzed lips into cup mouthpiece"],
        ["Violin", "String: horsehair bow drawn across four strings"],
        ["Timpani", "Pitched percussion: felt mallets on tuned copper drums"],
      ],
    },
    check: {
      prompt:
        "On a second replay of an ensemble passage, you hear rapid light scales floating high above the orchestra with an airy, silvery breathiness and no buzzing brass edge or string bow stroke. Which instrument is featured in the foreground?",
      choices: [
        "Timpani",
        "Flute",
        "Trumpet",
      ],
      correct: 1,
    },
    reteach:
      "When four orchestral timbres blend in a full ensemble, listen for HOW each sound starts and travels. Ask yourself: Do I hear a soft puff of air and light silvery agility? That is the flute. Do I hear a gleaming brassy ring that cuts cleanly through the hall? That is the trumpet. Do I hear smooth singing sustain from a bow gliding on strings? That is the violin. Do I hear deep, resonant drum strikes that change definite low pitches? Those are the timpani. Replay the excerpt as many times as needed while pointing to your picture cards or AAC labels.",
    transfer: {
      setting: "at a youth symphony concert",
      prompt:
        "At a live youth orchestra performance, the percussionist presses a foot pedal on two large copper kettledrums and rolls gently with soft felt mallets, shifting from low C up to G beneath the strings. Which instrument are you watching and hearing?",
      choices: [
        "Timpani, the pitched percussion kettledrums tuned with foot pedals.",
        "Trumpet, because copper metal always belongs to the brass section.",
        "Violin, because shifting from C to G requires four wooden strings.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student hears a flute made of shiny silver metal and places its picture card in the Brass family instead of Woodwind. Which correction explains the instrument's true family accurately?",
      choices: [
        "Flutes belong in Percussion because players tap metal keys with their fingers.",
        "Flutes belong in Strings because they often play alongside violins.",
        "Flutes belong in Woodwinds because sound is produced by splitting an air stream across an open hole—not by buzzing lips in a brass mouthpiece.",
      ],
      correct: 2,
      rubric: {
        what: "identifying flute, trumpet, violin, and timpani by timbre clues, sound production, and orchestral family",
        notYet:
          "Matches instruments solely by surface color or guesses randomly without connecting sound production or timbre clues.",
        partly:
          "Identifies two or three featured instruments accurately in solo excerpts and needs replay support to spot a foreground timbre inside an ensemble.",
        yes: "Accurately identifies flute, trumpet, violin, and timpani in solo and ensemble descriptions via cards or AAC using sound-production and timbre evidence.",
      },
    },
  },

  "aivo.music.3.one-or-two-sounds": {
    materials:
      "single-pitch vs. dyad audio tracks (matched loudness, non-octave intervals), '1 Pitch' and '2 Pitches' response cards, resonator bells, and AAC symbols",
    stimulus:
      "Pitch Texture Listening Cards\n• Card 1 — Single Pitch: One pitch sounding by itself (for example, solo recorder holding G4, or two bells striking the exact same pitch C5 together).\n• Card 2 — Two Different Pitches Together: Two distinct pitches sounding at the same moment (for example, C4 + E4 third or C4 + G4 fifth, balanced at equal loudness).",
    teach:
      "Harmony begins the moment two different pitches sound at the exact same time. A single pitch can sound soft or loud, bright or mellow—and two instruments playing the exact same pitch still create one unified pitch, called unison. By contrast, when two bells ring C and G together at matched loudness, your ear hears a richer combined sound made of a lower pitch and a higher pitch stacked simultaneously. Comparing clear non-octave intervals such as thirds and fifths helps you separate single-tone examples from two-tone pairs with confidence using '1' and '2' cards or AAC tiles.",
    guided: {
      prompt:
        "Review the Pitch Texture Listening Cards. Two students strike barred instruments at the exact same instant: Student A strikes C4 and Student B strikes E4 at equal moderate volume. Which card accurately classifies what sounds?",
      choices: [
        "Card 1 (Single Pitch), because both instruments are wooden xylophones.",
        "Card 1 (Single Pitch), because neither student struck loudly.",
        "Card 2 (Two Different Pitches Together), because C4 and E4 are two distinct simultaneous pitches.",
      ],
      correct: 2,
      hint: "Check whether the two players are sounding the exact same pitch name or two different pitch names at the same time.",
    },
    practice: {
      prompt:
        "On Replay 1, a keyboard holds a single loud G4. On Replay 2, the same keyboard holds soft D4 and A4 simultaneously. Which recording presents two different pitches sounding together?",
      choices: [
        "Replay 2, because D4 and A4 are two distinct simultaneous pitches even at soft volume.",
        "Replay 1, because louder sounds always contain more pitches than softer sounds.",
        "Neither recording, because two pitches must be played on two separate instruments.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each classroom sound event into either Single Pitch (one note or unison) or Two Different Pitches Together.",
      pairs: [
        ["Solo clarinet sustaining F4 steadily", "Single pitch"],
        ["Two metallophones both striking C5 simultaneously", "Single pitch"],
        ["Keyboard keys C4 and G4 pressed together", "Two different pitches together"],
        ["Flute holding B4 while clarinet holds G4 at the same moment", "Two different pitches together"],
      ],
    },
    check: {
      prompt:
        "During an introductory ear check, why does a teacher choose intervals like C4 + E4 or C4 + G4 instead of C4 + C5 (an octave) when first teaching students to distinguish one pitch from two pitches?",
      choices: [
        "Because octaves cannot be played on classroom pianos or xylophones.",
        "Because thirds and fifths sound clearly separate, avoiding octave fusion where two notes blend closely like one pitch.",
        "Because C4 and E4 are always louder than C4 and C5.",
      ],
      correct: 1,
    },
    reteach:
      "Do not let loudness trick your ears when deciding between one note and two notes! A lone trumpet playing forte is still just ONE pitch, while two gentle bells ringing C and G pianissimo are TWO different pitches sounding together. Listen past volume and instrument color to ask: Does the sound feel like one single laser beam of pitch, or can I hear a lower pitch and a higher pitch stacked side by side? Replay freely and hold up your '1' or '2' card (or AAC symbol) once you hear the texture.",
    transfer: {
      setting: "checking tuning before a bell choir piece",
      prompt:
        "Before rehearsing a handbell piece, the director tests whether two students are holding matching G4 bells. When both ring together, the class hears a blended third because one bell is actually B4 and the other is G4. Which card identifies what the class just heard?",
      choices: [
        "Card 1 (Single Pitch), because both students rang handbells of the same shape.",
        "Card 2 (Two Different Pitches Together), because G4 and B4 sounded simultaneously.",
        "Card 1 (Single Pitch), because both bells rang at the exact same moment.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a listening check with matched volume, Aria hears Example X (two flutes playing the exact same A4 in unison) and Example Y (one piano playing F4 and C5 together). She labels X as '1 pitch' and Y as '2 pitches.' Is Aria's classification accurate?",
      choices: [
        "Yes—unison instruments share a single pitch, whereas one piano pressing F4 and C5 produces two distinct simultaneous pitches.",
        "No—Example X must be '2 pitches' because two people are playing instruments.",
        "No—Example Y must be '1 pitch' because only one instrument is making the sound.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing one sounding pitch (including unison) from two simultaneous distinct pitches regardless of loudness or instrument count",
        notYet:
          "Bases the answer on how loud the sound is or how many players are visible rather than on whether one or two distinct pitches sound.",
        partly:
          "Identifies clear solo vs. dyad examples accurately and needs a prompt on unison pairs or soft two-note chords.",
        yes: "Reliably distinguishes single-pitch and simultaneous two-pitch examples via cards or AAC without being misled by volume or player count.",
      },
    },
  },

  "aivo.music.3.order-dynamic-marks": {
    materials:
      "six dynamic-ladder cards (pp, p, mp, mf, f, ff), visual thermometer strip, classroom hand drums or volume-controlled digital synth pads, and AAC cards",
    stimulus:
      "Six-Step Dynamic Ladder (Softest to Loudest)\npp (pianissimo — very soft)  <  p (piano — soft)  <  mp (mezzo piano — moderately soft)  <  mf (mezzo forte — moderately loud)  <  f (forte — loud)  <  ff (fortissimo — very loud)\nAll levels stay within a comfortable, musical volume range.",
    teach:
      "Dynamic markings tell musicians how softly or loudly to perform relative to the surrounding music. Six core Italian markings form an ordered ladder from softest to loudest: pp (pianissimo), p (piano), mp (mezzo piano), mf (mezzo forte), f (forte), and ff (fortissimo). Notice that 'mezzo' means medium or moderately, placing mp and mf right in the middle of the ladder between p and f. Even at ff, skilled performers keep their sound resonant, controlled, and comfortable for every listener in the room—never harsh or painful.",
    guided: {
      prompt:
        "Use the Six-Step Dynamic Ladder. Which sequence correctly orders all six dynamic markings from softest to loudest?",
      choices: [
        "pp, p, mp, mf, f, ff",
        "p, pp, mf, mp, f, ff",
        "pp, mp, p, f, mf, ff",
      ],
      correct: 0,
      hint: "Remember that double letters sit at the two outer ends (pp softest, ff loudest) and both 'mezzo' marks sit in the middle.",
    },
    practice: {
      prompt:
        "A score card shows a drum passage stepping one level softer at each measure, beginning on forte (f) in Measure 1 and stepping down one rung per measure across four measures. Which dynamic sequence appears across Measures 1 through 4?",
      choices: [
        "f → ff → mf → mp",
        "f → p → pp → mp",
        "f → mf → mp → p",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Italian dynamic abbreviation to its accurate relative loudness meaning.",
      pairs: [
        ["pp (pianissimo)", "Very soft"],
        ["mp (mezzo piano)", "Moderately soft"],
        ["mf (mezzo forte)", "Moderately loud"],
        ["ff (fortissimo)", "Very loud, still controlled and musical"],
      ],
    },
    check: {
      prompt:
        "A student lays out five dynamic cards in order from softest to loudest: pp, p, mp, [blank], f. Which card belongs in the blank spot between mp and f?",
      choices: [
        "mf (mezzo forte)",
        "ff (fortissimo)",
        "pp (pianissimo)",
      ],
      correct: 0,
    },
    reteach:
      "Picture a six-rung volume staircase where every step makes a clean, audible difference without ever hurting anyone's ears. The bottom two steps belong to the 'p' (piano/soft) family: pp at the very bottom, then p. The top two steps belong to the 'f' (forte/loud) family: f near the top, then ff at the peak. Right in the middle live the two 'm' (mezzo/medium) bridges: mp just above p, and mf just below f. Saying 'pp, p, mp, mf, f, ff' while pointing up your card strip locks the full ladder in order.",
    transfer: {
      setting: "setting volume levels on a classroom keyboard",
      prompt:
        "During a play rehearsal, the stage cue calls for background keyboard music to shift from 'moderately soft' during dialogue to 'very soft' during a whispered secret. Which dynamic card pair matches this cue?",
      choices: [
        "Shift from mf to f.",
        "Shift from mp to pp.",
        "Shift from p to ff.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "While arranging dynamic cards from loudest to softest, Mateo places 'mp' above 'mf' because he remembers 'p' is near the start of the alphabet. Which explanation corrects his order accurately?",
      choices: [
        "Alphabetical order decides dynamic order, so 'f' must always come before 'p'.",
        "Both 'mp' and 'mf' mean identical loudness, so their order never matters.",
        "Because 'forte' is louder than 'piano', 'mf' (moderately loud) stands higher on the loudness ladder than 'mp' (moderately soft).",
      ],
      correct: 2,
      rubric: {
        what: "ordering pp, p, mp, mf, f, and ff accurately and relating each symbol to controlled relative loudness",
        notYet:
          "Reverses the soft and loud ends of the ladder or swaps mp and mf without connecting them to piano and forte.",
        partly:
          "Orders the outer markings (pp, p, f, ff) accurately and needs one cue to place mp and mf correctly in the middle.",
        yes: "Orders all six dynamic markings accurately in either direction and matches each to relative musical volume within a comfortable range (live realization observed via rubric).",
      },
    },
  },

  "aivo.music.3.play-bordun-accompaniment": {
    materials:
      "alto/bass barred xylophones with removable bars, do-sol sticker markers, steady pulse strips, and accessible two-pad pitch controllers",
    stimulus:
      "Do-Sol Bordun Accompaniment Chart (Key of C Major: do = C, sol = G)\n• Chord Bordun (4/4): Strike C + G together on Beat 1, rest Beat 2, strike C + G together on Beat 3, rest Beat 4.\n• Broken Bordun (4/4): Alternate low C on Beat 1, G on Beat 2, C on Beat 3, G on Beat 4.\nClass Melody moves freely across C–D–E–G–A above the steady foundation.",
    teach:
      "A bordun (also spelled bourdon) is a steady, open-fifth accompaniment built on 'do' and 'sol' that grounds a pentatonic melody without clashing against any melody note. In C major, 'do' is C and 'sol' is G; in F major, 'do' is F and 'sol' is C. Whether you strike both notes together as a chord bordun or alternate them as a broken bordun—using mallets on barred instruments or two accessible pitch pads—your musical job is staying faithful to those two foundation notes and the agreed pulse instead of chasing the moving melody above you.",
    guided: {
      prompt:
        "Check the Do-Sol Bordun Accompaniment Chart for a song in C major. While classmates sing an active melody moving across E, G, and A, which accompaniment maintains the stated broken bordun?",
      choices: [
        "Copying every melody pitch E, G, and A so the bars match the singers note for note.",
        "Alternating C on Beat 1, G on Beat 2, C on Beat 3, and G on Beat 4 on the steady pulse.",
        "Striking C, D, E, and F in a rising scale across Beats 1 through 4.",
      ],
      correct: 1,
      hint: "Look at the Broken Bordun line in the chart and check which two pitches alternate across Beats 1 to 4.",
    },
    practice: {
      prompt:
        "A folk song is set in F major pentatonic (F, G, A, C, D), where F is do and C is sol. Before rehearsal, you need to set up two resonator bars (or two accessible pitch triggers) to accompany the melody with a chord bordun. Which pair of notes belongs on your setup?",
      choices: [
        "F and C, because they are do and sol in the key of F major.",
        "F and G, because neighboring notes always make the clearest bordun.",
        "C and E, because every bordun must begin on C regardless of the song's key.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each bordun accompaniment pattern or classroom rehearsal cue to its accurate description.",
      pairs: [
        ["Striking do and sol together on steady beats", "Chord bordun"],
        ["Alternating do, sol, do, sol one note per beat", "Broken bordun"],
        ["G and D in a G major pentatonic song", "Do-sol foundation pair"],
        ["Dropping the steady pulse to copy the singer's melody notes", "Leaving the accompaniment role"],
      ],
    },
    check: {
      prompt:
        "During a performance of 'Land of the Silver Birch' in D minor/pentatonic (where D and A form the steady fifth), a xylophone player notices their mallets drifting onto F whenever the singers sing F. What adjustment restores the bordun?",
      choices: [
        "Switch completely to singing the melody and stop playing the xylophone.",
        "Keep both mallets anchored on the assigned D and A bars while counting the steady pulse.",
        "Play twice as loudly on D, F, and A every time the chorus arrives.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a sturdy two-pillar bridge holding up a busy footpath above it. The melody is the lively traveler stepping and skipping across the top, while your do-sol bordun is the two solid pillars—never wandering off to chase the traveler's footsteps. Start by identifying 'do' and counting up five letter names to 'sol' (for example, C-D-E-F-G gives C and G). Mark those two bars or touch-pads clearly, lock onto the shared steady pulse, and check that your notes never stray off those two anchors.",
    transfer: {
      setting: "accompanying a grade-level folk song share",
      prompt:
        "Your class prepares a G major pentatonic song (do = G, sol = D) for families. You control an accessible two-button bass marimba trigger programmed for a chord bordun on Beats 1 and 3. How do you verify your part before the share?",
      choices: [
        "Program five separate buttons for G, A, B, D, and E so you can copy the singers.",
        "Trigger the sound only once at the very end of the entire song.",
        "Verify the trigger sounds G and D together strictly on Beats 1 and 3 at the rehearsed tempo while the melody plays.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Owen accompanies a C-pentatonic song using a C–G broken bordun on a barred metallophone. On Beats 1–4 of every measure he alternates C–G–C–G steadily, even when the singers hold a long A or skip down to D. Which statement explains why Owen succeeded in the bordun role?",
      choices: [
        "He kept his assigned do-sol pitches and steady pulse intact underneath an independent melody.",
        "He changed his bars every measure to match the highest note in the melody.",
        "He paused his accompaniment whenever the melody moved above G.",
      ],
      correct: 0,
      rubric: {
        what: "selecting accurate do-sol pitches and maintaining a steady bordun accompaniment role beneath an independent melody",
        notYet:
          "Chooses non-bordun pitches or abandons the repeating foundation to imitate the melody's rhythm and pitch changes.",
        partly:
          "Identifies do and sol in one familiar key and needs a reminder to separate chord vs. broken bordun or preserve the steady pulse.",
        yes: "Selects accurate do-sol foundation pairs across stated keys and distinguishes steady bordun support from melody imitation (live barred/trigger realization observed via rubric).",
      },
    },
  },

  "aivo.music.3.play-melody-by-ear": {
    materials:
      "short four-measure audio excerpts with replay controls, phrase-contour sketching strips, barred instruments or keyboards, and accessible pitch apps",
    stimulus:
      "Three-Hearing Ear-Learning Routine (4-Measure Folk Tune)\n• Hearing 1 — Big Picture: Trace the overall phrase shape (rises, stays level, dips) and spot if any measures repeat.\n• Hearing 2 — Anchor Notes: Locate the starting pitch, the ending home tone, and the highest turning-point pitch.\n• Hearing 3 — Exact Details: Test step, skip, and rhythm details measure by measure on a melodic instrument or pitch app, using replays freely.",
    teach:
      "Playing a four-measure melody by ear does not mean guessing random keys until luck strikes; musicians use a calm, three-hearing listening plan. On Hearing 1, step back and map the big contour—where the tune climbs, holds steady, or falls, and whether Bar 3 echoes Bar 1. On Hearing 2, find solid anchor landmarks such as the opening note and closing home tone. On Hearing 3, zoom into exact steps, skips, and rhythm details one short measure at a time, replaying and testing each piece on your keyboard, xylophone, or accessible pitch app without rush.",
    guided: {
      prompt:
        "Consult the Three-Hearing Ear-Learning Routine. What should a musician focus on during Hearing 1 before hunting for individual note details?",
      choices: [
        "Pressing every bar on the xylophone at once while the recording is still playing.",
        "Memorizing only the very last beat and ignoring Measures 1 through 3.",
        "Listening for the overall phrase contour and noticing whether any phrases repeat.",
      ],
      correct: 2,
      hint: "Look at the first bullet of the routine to see what 'Big Picture' listening captures first.",
    },
    practice: {
      prompt:
        "During Hearing 2 of a four-measure tune in C major, Clara finds that Measure 1 starts on E, Measure 4 settles on C, and Measure 3 sounds identical to Measure 1. How does noticing that Measure 3 repeats Measure 1 help her on Hearing 3?",
      choices: [
        "It prevents her from using replay controls on Measure 2.",
        "Once she solves Measure 1 accurately, she already knows Measure 3 and can focus her testing on Measures 2 and 4.",
        "It means she can skip Measure 4 entirely because repeating tunes never need endings.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each ear-reconstruction action to the stage of the Three-Hearing Routine where it works best.",
      pairs: [
        ["Drawing an arch line showing where phrases climb and descend", "Hearing 1: Big picture contour"],
        ["Testing the starting pitch and closing home tone against the recording", "Hearing 2: Anchor landmarks"],
        ["Checking whether Beat 3 moves by a step or a skip on a pitch app", "Hearing 3: Exact interval details"],
        ["Comparing your played Bar 2 directly against a short audio replay", "Verification check"],
      ],
    },
    check: {
      prompt:
        "After three hearings of a four-measure tune starting on C, Marcus plays C–E–G–E for Measure 1 on his keyboard, then listens to a replay and notices the recording moved smoothly upward step by step with no skipped keys. Which revision fixes Measure 1?",
      choices: [
        "Change the volume knob louder while keeping C–E–G–E.",
        "Reverse the notes to E–G–E–C without checking the stepwise climb.",
        "Test adjacent stepwise keys upward from C—such as C–D–E–F or C–D–E–D—against the replay.",
      ],
      correct: 2,
    },
    reteach:
      "Think of learning a melody by ear like putting together a jigsaw puzzle: you never stare at one tiny sky piece before building the border! Hearing 1 gives you the puzzle frame—how many phrases exist, which way each phrase bends, and which bars match. Hearing 2 snaps in the corner pieces—the opening pitch and the ending home tone. Hearing 3 fills the middle pieces calmly, testing one short measure on your barred instrument or touch-screen keyboard and replaying whenever you want to verify a step or skip.",
    transfer: {
      setting: "figuring out a familiar movie jingle at home",
      prompt:
        "At home, you hear a short four-measure cartoon theme on television and want to figure it out on a tablet keyboard with no sheet music. Which strategy reflects structured ear learning?",
      choices: [
        "Hum the contour first, match the starting and ending pitches on the tablet, then work out one measure at a time with replays.",
        "Tap random keys from bottom to top while ignoring whether the theme moves up or down.",
        "Play only the opening note sixteen times because there is no written score.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sofia uses three hearings to reconstruct a four-bar folk tune on resonator bells. On Hearing 1 she draws two matching arches, on Hearing 2 she locates starting note G and ending note C, and on Hearing 3 she compares each bar's steps against replays until all four bars match. Why is Sofia's approach reliable?",
      choices: [
        "Because she avoided touching any resonator bell until after the entire lesson ended.",
        "Because organizing listening from big contour to anchor pitches to measure details prevents random trial-and-error guessing.",
        "Because four-measure tunes always use the exact same notes G and C.",
      ],
      correct: 1,
      rubric: {
        what: "sequencing contour mapping, anchor-pitch identification, and replay-verified interval checks to reconstruct a four-measure melody by ear",
        notYet:
          "Guesses unrelated pitches across the instrument without tracing contour, identifying start/end anchors, or checking against replays.",
        partly:
          "Finds the general contour or opening pitch and needs a prompt to verify inner steps, skips, or ending tone with replay.",
        yes: "Applies the structured three-hearing routine (contour, anchors, detail checks with replay) to evaluate and plan accurate four-bar reconstructions (live playing by ear observed via rubric).",
      },
    },
  },

  "aivo.music.3.question-answer-melody": {
    materials:
      "C-pentatonic xylophones, two-phrase question/answer strip templates, '?' and '.' cadence cards, and AAC phrase labels",
    stimulus:
      "Question-and-Answer Melody Pair (4/4, Key of C Major — Home Tone: do = C)\n• Question Phrase (4 beats): C(1) – D(1) – E(1) – G(1)   → ends on sol (G), sounding open and unfinished (?)\n• Answer Phrase (4 beats):   E(1) – D(1) – E(1) – C(1)   → shares matching rhythm and settles on do (C), sounding complete (.)",
    teach:
      "Melodies often hold musical conversations using paired phrases called a question (antecedent) and an answer (consequent). A musical question sets up a rhythmic or melodic idea and deliberately pauses on a non-tonic note—often 'sol', 're', or 'mi'—so the listener expects more music to follow. A strong musical answer feels connected to the question by echoing part of its rhythm or contour, then brings the conversation cleanly home by landing on the tonic, 'do'. Marking '?' on the open question ending and '.' on the settled answer ending helps you verify both phrases visually and aurally.",
    guided: {
      prompt:
        "Inspect the Question-and-Answer Melody Pair in C major. Why does the Question Phrase sound open while the Answer Phrase sounds settled?",
      choices: [
        "The Question ends away from the home tone on G (sol), whereas the Answer lands cleanly on the tonic C (do).",
        "The Question has four beats while the Answer has ten beats.",
        "The Question uses loud brass instruments while the Answer uses silent rests.",
      ],
      correct: 0,
      hint: "Compare the final pitch of each phrase against C, the stated home tone (do).",
    },
    practice: {
      prompt:
        "In F major (home tone do = F), a composer writes the Question Phrase: F(1) – G(1) – A(1) – C(1) (ending on sol). Which four-beat Answer Phrase completes the conversation by relating to the rhythm and ending on the tonic?",
      choices: [
        "A(1) – G(1) – A(1) – C(1)",
        "A(1) – G(1) – A(1) – F(1)",
        "C(1) – A(1) – G(1) – G(1)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each phrase ending in C major (do = C) to whether it behaves like an open musical Question or a settled musical Answer.",
      pairs: [
        ["C – E – G – D (stops on re)", "Open question phrase (?)"],
        ["G – E – D – G (stops on sol)", "Open question phrase (?)"],
        ["G – E – D – C (lands on do)", "Settled answer phrase (.)"],
        ["E – D – E – C (lands on do)", "Settled answer phrase (.)"],
      ],
    },
    check: {
      prompt:
        "A student creates a G major question-and-answer pair (do = G). Their Question Phrase is G–A–B–D (four quarters, ending on D). Their drafted Answer Phrase is B–A–B–A (four quarters, ending on A). What needs to change in the Answer Phrase?",
      choices: [
        "Change the Question Phrase so it also ends on A.",
        "Erase the rhythm of the Answer Phrase and leave four silent beats.",
        "Adjust the final note of the Answer Phrase from A (re) to G (do) so the reply settles on the tonic.",
      ],
      correct: 2,
    },
    reteach:
      "Listen to how your voice naturally rises or hovers when you ask a spoken question like 'Where are we walking today?'—it leaves the air open for a reply. When someone answers 'Down to the park,' the voice settles calmly at the end. In music, ending a four-beat Question Phrase on 'sol' or 're' creates that hovering '?'; keeping a matching rhythm and landing the four-beat Answer Phrase squarely on 'do' gives the listener that satisfying musical period '.'.",
    transfer: {
      setting: "improvising a call-and-response dialogue in music club",
      prompt:
        "During an after-school recorder circle in G major (home tone G), Leader 1 plays a four-beat question: G(1) – B(1) – A(1) – D(1). You are invited to pick an answer card that echoes the four-beat rhythm and brings the dialogue home. Which card fits best?",
      choices: [
        "D(1) – B(1) – A(1) – D(1)",
        "B(1) – A(1) – B(1) – G(1)",
        "G(4) held for one single four-beat note with no moving melody",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Amir composes two related phrases in C major (do = C): Phrase 1 is C–D–E–D (ends on re) and Phrase 2 is E–D–C–C (ends on do). He places the '?' card under Phrase 1 and the '.' card under Phrase 2. Which explanation confirms Amir met the musical goal?",
      choices: [
        "Phrase 1 leaves the melody open on a non-tonic pitch while Phrase 2 echoes its contour and resolves cleanly on do.",
        "Both phrases end on completely unrelated non-tonic pitches so neither feels finished.",
        "Phrase 1 must always end on C while Phrase 2 must always end on high G.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing open question-phrase endings from related answer phrases that resolve on the stated home tone do",
        notYet:
          "Ends both phrases on non-tonic notes or pairs two unrelated rhythms without connecting the answer to the home tone.",
        partly:
          "Identifies the tonic ending accurately and needs a cue to connect the question and answer rhythms or check a non-C key.",
        yes: "Accurately identifies and constructs related question-answer phrase pairs where the question stays open and the answer settles on do via cards, notation, or AAC (live creation observed via rubric).",
      },
    },
  },

  "aivo.music.3.read-treble-patterns": {
    materials:
      "five-line treble staff cards with movable-do markers, magnetic noteheads, barred instruments, and score-to-note digital playback strips",
    stimulus:
      "Treble-Staff 'do-re-mi' Position Card (When do = Line 2 / G4)\n• Line 2 (G4) = do\n• Space 2 (A4) = re (one step up from Line 2 into the space above)\n• Line 3 (B4) = mi (one step up from Space 2 onto the next line)\nRule: Adjacent steps always alternate line → space → line on the five-line staff.",
    teach:
      "Reading short do-re-mi patterns on the five-line treble staff starts with spotting one anchor: where 'do' sits. Once you know whether 'do' is placed on a line or inside a space, 're' always lives on the very next adjacent position above it, and 'mi' lives one step higher still. For example, when 'do' is on Line 2 (G), 're' sits in Space 2 (A) and 'mi' sits on Line 3 (B)—forming a crisp line–space–line staircase. When 'do' moves to Space 1 (F), the pattern flips cleanly to space–line–space: Space 1 (do), Line 2 (re), Space 2 (mi). Checking each position with voice, bells, or a score-to-note app verifies that higher staff spots sound higher in pitch.",
    guided: {
      prompt:
        "Use the Treble-Staff 'do-re-mi' Position Card where do = Line 2. A four-note card displays notes on: Line 3 – Space 2 – Line 2 – Line 2. Which solfege pattern matches this staff card?",
      choices: [
        "do – re – mi – mi",
        "mi – re – do – do",
        "re – mi – do – re",
      ],
      correct: 1,
      hint: "Line 3 is the highest of the three pitches (mi), Space 2 is in the middle (re), and Line 2 is the lowest (do).",
    },
    practice: {
      prompt:
        "Now suppose the teacher places the 'do' marker in Space 1 (F4) on the five-line treble staff. Where must 're' and 'mi' sit directly above it?",
      choices: [
        "re sits in Space 2 and mi sits in Space 3, skipping every line.",
        "re sits on Line 1 below it and mi sits in Space 2 above it.",
        "re sits on Line 2 (G4) and mi sits in Space 2 (A4), alternating space–line–space.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "With do placed on Line 2 (G4) of the treble staff, match each staff-position sequence to its exact do-re-mi solfege pattern.",
      pairs: [
        ["Line 2 – Space 2 – Line 3", "do – re – mi"],
        ["Line 3 – Line 3 – Space 2 – Line 2", "mi – mi – re – do"],
        ["Line 2 – Line 3 – Space 2 – Line 2", "do – mi – re – do"],
        ["Space 2 – Line 3 – Space 2 – Line 2", "re – mi – re – do"],
      ],
    },
    check: {
      prompt:
        "On a treble staff card where do is Middle C (ledger line below the staff), re sits in the space directly beneath Line 1 (D4), and mi sits on Line 1 (E4). A student reads the pattern 'Line 1 – Space below Line 1 – Ledger line – Line 1'. Which solfege sequence did they decode?",
      choices: [
        "mi – re – do – mi",
        "do – re – mi – do",
        "re – do – mi – re",
      ],
      correct: 0,
    },
    reteach:
      "Treat the five-line treble staff like an elevator with alternating floors: line, space, line, space, line. First, touch the exact line or space marked 'do' so your eye locks onto Floor 1. Never jump from a line straight to the next line for 're'—that skips a whole floor! Step gently to the touching neighbor for 're', and one touching neighbor higher for 'mi'. Reading left to right and checking your pattern on a score-to-note audio interface confirms every up, down, and repeated note.",
    transfer: {
      setting: "decoding a recorder warm-up strip",
      prompt:
        "In beginning recorder class, a warm-up strip sets do on Line 2 (G), re in Space 2 (A), and mi on Line 3 (B). The melody prints: Line 3, Space 2, Line 2, Space 2, Line 3, Line 3, Line 3 (the opening shape of 'Mary Had a Little Lamb'). Which solfege reading matches the strip?",
      choices: [
        "do – re – mi – re – do – do – do",
        "re – mi – do – mi – re – re – re",
        "mi – re – do – re – mi – mi – mi",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "When do is in Space 1 (F), Hannah sees three notes printed at Space 1, Space 2, Space 1 and reads them as 'do – re – do.' Why does her reading need correction?",
      choices: [
        "Space 1 to Space 2 steps down instead of stepping up.",
        "Space 1 to Space 2 skips right over Line 2 (re), so those three notes are actually 'do – mi – do.'",
        "Treble staff patterns can never begin inside a space.",
      ],
      correct: 1,
      rubric: {
        what: "translating five-line treble-staff positions into do, re, and mi accurately given a stated do placement",
        notYet:
          "Treats every consecutive line or space as a single step or ignores the stated position of do on the staff.",
        partly:
          "Decodes ascending do-re-mi when do is on a line and needs support when patterns start on mi, include skips, or shift do to a space.",
        yes: "Accurately maps line/space treble positions to do, re, and mi across multiple do placements and checks sound against score (vocal/instrumental realization observed via rubric).",
      },
    },
  },

  "aivo.music.3.shape-a-phrase": {
    materials:
      "four-measure phrase arch cards, crescendo (<) and decrescendo (>) strips, colored contour yarn, and volume-expression controllers",
    stimulus:
      "Phrase Arch Map — Four-Measure Folk Song Phrase\nMeasure 1 (Opening): mp, gentle forward lean\nMeasure 2 (Building): gradual crescendo (<) growing steadily in expressive intensity\nMeasure 3, Beat 1 (Marked Peak ★): warm mf focal point—even if the pitch is mid-register\nMeasure 4 (Release): gradual decrescendo (>) relaxing smoothly back to mp",
    teach:
      "Phrasing turns a row of separate notes into a living musical sentence that breathes, travels toward a focal point, and settles afterward. Performers choose one meaningful peak note inside a four-measure phrase, build gentle intensity through a crescendo (<) leading into that peak, and relax smoothly through a decrescendo (>) toward the cadence. Crucially, musical peak intensity is an expressive choice—NOT an automatic rule that higher notes must always be loud! A quiet, floating high note or a warm mid-register peak can both carry gorgeous phrasing when intensity rises smoothly and eases back with control.",
    guided: {
      prompt:
        "Examine the Phrase Arch Map. How does the expressive contour move from Measure 1 through Measure 4?",
      choices: [
        "It starts at maximum ff on Measure 1 and stays completely flat without changing through Measure 4.",
        "It drops to silence in Measure 3 and explodes loudly on the very last beat of Measure 4.",
        "It starts softly at mp, grows smoothly toward the marked peak in Measure 3, and relaxes gently through Measure 4.",
      ],
      correct: 2,
      hint: "Follow the symbols in order across the four measures: mp, crescendo (<), marked peak ★, decrescendo (>).",
    },
    practice: {
      prompt:
        "In a gentle lullaby phrase, the melody leaps up to a high A on Beat 2, then settles warmly onto a held middle E in Measure 3 where the lyrics reach their most important word. A student argues that high A MUST be the loudest note simply because it is the highest pitch. How should a thoughtful musician respond?",
      choices: [
        "Higher pitch does not automatically require louder volume; performers can keep high A light and shape the phrase peak warmly toward the expressive focal word on E.",
        "Higher pitch always forces every musician to play fortissimo regardless of the song's character.",
        "Songs with high notes cannot use crescendos or decrescendos anywhere in the phrase.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each phrasing mark or expressive contour choice to its musical role in shaping a phrase.",
      pairs: [
        ["Crescendo hairpin (<) leading across Measure 2", "Gradually increasing intensity toward the peak"],
        ["Marked star (★) on Measure 3 Beat 1", "Chosen focal peak of the phrase"],
        ["Decrescendo hairpin (>) across Measure 4", "Relaxing intensity smoothly toward the phrase ending"],
        ["Singing a high note delicately at piano while peaking on a warm mid-range word", "Separating expressive intensity from pitch height"],
      ],
    },
    check: {
      prompt:
        "Which line drawing or AAC contour card represents a well-shaped arch phrase that rises gradually to a peak in the third measure and settles gently afterward?",
      choices: [
        "A completely flat straight line from Measure 1 to Measure 4 with zero change.",
        "A smooth curved arch rising steadily from Measure 1 to a crest at Measure 3, then sloping calmly down through Measure 4.",
        "A jagged zig-zag jumping randomly between whispering and shouting on every single beat.",
      ],
      correct: 1,
    },
    reteach:
      "Trace a gentle hill in the air with your finger—or along a piece of curved yarn on your desk—as the four-measure phrase plays. Notice how your hand glides smoothly upward toward the hilltop (the chosen peak note), pauses briefly at the crest with warm expressive energy, and coasts smoothly back down into a calm valley at the phrase ending. Remember: you—not pitch height alone—decide where the expressive hilltop belongs, and every step up or down stays gradual rather than bumpy.",
    transfer: {
      setting: "preparing a recorder solo for spring recital",
      prompt:
        "While rehearsing a four-measure lyrical folk melody on recorder (or an accessible expressive MIDI slider), you want listeners to feel the melody lean toward the third-measure dotted half note and settle softly onto the final tonic. Which phrasing plan matches that goal?",
      choices: [
        "Begin gently, swell slightly into the third-measure dotted half note, and taper smoothly onto the closing tonic.",
        "Blow every single note at the exact same flat loudness so no note stands out.",
        "Play Measures 1 through 3 silently and burst loudly only on the final note.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students mark phrasing plans on the same four-measure phrase. Keiko draws a smooth arch peaking on Measure 3 with a crescendo in Measure 2 and a taper in Measure 4, keeping a brief high passing note light. Samir marks 'ff' on every single high note and 'pp' on every low note regardless of where the phrase ends. Which plan demonstrates true musical phrasing?",
      choices: [
        "Samir's plan, because dynamic changes should always match high and low pitches mechanically.",
        "Neither plan, because phrases should never include gradual volume changes.",
        "Keiko's plan, because it guides intensity smoothly toward one intentional phrase peak and relaxes afterward without equating pitch height automatically with loudness.",
      ],
      correct: 2,
      rubric: {
        what: "planning and identifying smooth phrase shaping toward a chosen peak with relaxation afterward, without equating higher pitch automatically with louder sound",
        notYet:
          "Leaves the entire phrase dynamically flat or equates loudness mechanically with pitch height alone.",
        partly:
          "Marks a peak or crescendo accurately and needs a cue to show smooth relaxation afterward or separate pitch height from loudness.",
        yes: "Marks a coherent phrase peak, maps gradual buildup and relaxation accurately via drawing or AAC, and distinguishes expressive shaping from pitch height (live phrasing observed via rubric).",
      },
    },
  },

  "aivo.music.3.sing-round-parts": {
    materials:
      "two-color round score strips (Group 1 blue, Group 2 gold), visual phrase-entry markers, pitched classroom bells, and accessible sequence-trigger pads",
    stimulus:
      "Two-Group Round Entry Map (4-Measure Melody in 4/4)\nPhrase 1 (Bars 1–2): 'Row, row, row your boat, gently down the stream' (low register)\nPhrase 2 (Bars 3–4): 'Merrily, merrily, merrily, merrily, life is but a dream' (high descending register)\n• Group 1 (Blue): Starts Phrase 1 at Bar 1 → moves to Phrase 2 at Bar 3 → finishes at Bar 4.\n• Group 2 (Gold): Rests Bars 1–2 → starts Phrase 1 at Bar 3 → moves to Phrase 2 at Bar 5 → finishes at Bar 6.",
    teach:
      "A round (also called a canon) creates rich harmony out of ONE single melody performed by two or more groups starting at different times. In our Two-Group Round Entry Map, Group 2 begins Phrase 1 right at Bar 3—the exact moment Group 1 moves upward into Phrase 2. Because both groups sing or play the exact same melody offset by two measures, their overlapping phrases interlock cleanly, and Group 2 naturally finishes two measures after Group 1. Staying independent in a round means tracking your own color-coded phrase line and steady pulse rather than getting pulled into the other group's words or notes.",
    guided: {
      prompt:
        "Use the Two-Group Round Entry Map. At Measure 3, when Group 2 enters on Phrase 1 ('Row, row, row your boat'), what should Group 1 be performing at that exact same moment?",
      choices: [
        "Continuing cleanly into Phrase 2 ('Merrily, merrily, merrily, merrily') while holding the shared steady pulse.",
        "Stopping immediately and restarting Phrase 1 in unison with Group 2.",
        "Waiting silently until Group 2 finishes the entire song.",
      ],
      correct: 0,
      hint: "Trace the Group 1 (Blue) timeline at Bar 3 directly above Group 2's entrance.",
    },
    practice: {
      prompt:
        "Two groups perform a two-part round of 'Frère Jacques' on glockenspiels and accessible note triggers. Group 1 starts at Bar 1 and plays through the complete song once (8 measures total). Group 2 enters at Bar 3 and also plays the complete 8-measure song once. How do the two groups finish?",
      choices: [
        "Group 2 cuts off two measures early so both groups stop mid-phrase at Bar 8.",
        "Both groups restart together on Bar 7 so they never overlap.",
        "Group 1 finishes its final phrase at Bar 8 while Group 2 completes its last two measures and finishes cleanly at Bar 10.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each musical feature or ensemble habit to whether it accurately describes a two-group round or a different musical texture.",
      pairs: [
        ["Two groups perform the identical melody with staggered entrances", "Two-group round (canon)"],
        ["Both groups begin Phrase 1 at the exact same beat and stay locked on identical notes", "Unison singing or playing"],
        ["Keeping eyes on your own group's color-coded score strip and pulse leader", "Strategy for holding an independent round part"],
        ["Jumping onto the other group's words as soon as they sound louder", "Loss of part independence"],
      ],
    },
    check: {
      prompt:
        "During rehearsal of a two-group round, Group 2 struggles to hold Phrase 1 when Group 1 shifts into the higher Phrase 2 right beside them. Which rehearsal strategy best supports Group 2's independence?",
      choices: [
        "Double the tempo immediately so no one has time to hear the overlap.",
        "Practice at a comfortable steady tempo with Group 2 tracking its visual phrase strip (or accessible cue sequence) while Group 1 enters softly.",
        "Have Group 2 stop singing Phrase 1 and join Group 1 on Phrase 2 every time.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a two-group round like two friendly trains riding the exact same circular track two stations apart. Train 1 leaves Station A first; when Train 1 reaches Station B, Train 2 departs Station A on the very same route. Neither train teleports to catch up with the other—both keep the exact same steady pace along their own timetable until they arrive cleanly at the end of the line. Watching your own group's visual map and feeling the shared pulse keeps your part independent and steady.",
    transfer: {
      setting: "performing a two-group camp song round",
      prompt:
        "At outdoor science camp, Cabin A and Cabin B perform the traditional round 'Make New Friends' as a two-group round (4 phrases total, Cabin B enters after Phrase 1). When Cabin A begins Phrase 4, which phrase is Cabin B performing?",
      choices: [
        "Phrase 1, because Cabin B repeats only the opening line forever.",
        "Phrase 4, because both cabins catch up into unison on the last line.",
        "Phrase 3, staying exactly one phrase behind Cabin A until its own Phrase 4 finishes.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After rehearsing a two-group round using voice and accessible bell triggers, Mateo explains: 'A round uses two totally unrelated songs sung at the same time.' Zoe replies: 'No, a round uses one single melody where the second group enters later and keeps its own phrase position.' Which explanation is accurate?",
      choices: [
        "Zoe's explanation is accurate because a round layers one melody at staggered entry times while each group preserves its phrase sequence.",
        "Mateo's explanation is accurate because rounds always combine two completely different tunes.",
        "Neither explanation is accurate because rounds cannot be performed with bells or accessible triggers.",
      ],
      correct: 0,
      rubric: {
        what: "explaining staggered entry alignment and independent phrase tracking in a two-group round",
        notYet:
          "Confuses a round with unison or unrelated songs, or loses track of where Group 1 and Group 2 sit on the timeline.",
        partly:
          "Identifies that Group 2 enters later and needs a timeline cue to track overlapping phrase positions or staggered endings.",
        yes: "Accurately tracks staggered entries, overlapping phrase positions, and staggered endings in a two-group round (live vocal/instrumental/trigger independence observed via rubric).",
      },
    },
  },

  "aivo.music.3.sixteenth-note-patterns": {
    materials:
      "four-subdivision beat-grid strips (1-e-&-a), sixteenth/eighth/quarter rhythm tiles, percussion tap pads, and visual step sequencers",
    stimulus:
      "Four-Subdivision Beat Grid (1 Quarter-Note Beat = four even slots: [ 1 | e | & | a ])\n• Quarter note (ta):              [ X | . | . | . ]  → 1 attack lasting 4 sixteenth slots\n• Two eighth notes (ti-ti):       [ X | . | X | . ]  → 2 attacks (slots 1 and &)\n• Four sixteenths (tika-tika):    [ X | X | X | X ]  → 4 even attacks across 1 beat\n• Eighth + 2 sixteenths (ti-tika):[ X | . | X | X ]  → attacks on 1, &, a\n• 2 sixteenths + eighth (tika-ti):[ X | X | X | . ]  → attacks on 1, e, &",
    teach:
      "Sixteenth notes divide a single quarter-note beat into four perfectly even slices counted '1 – e – & – a', and they divide a single eighth-note half-beat into two even slices. That proportional math lets you combine sixteenth-note pairs smoothly with eighth notes and quarter notes inside one steady beat: one eighth note plus two sixteenths ('ti-tika') lands on slots 1, &, and a, whereas two sixteenths plus one eighth ('tika-ti') lands on slots 1, e, and &. Placing attack markers on a four-slot grid—or programming a step sequencer and tapping along—keeps every tiny subdivision accurately proportioned to the longer notes around it.",
    guided: {
      prompt:
        "Use the Four-Subdivision Beat Grid. Which attack-point pattern on the four slots [1 | e | & | a] represents one eighth note followed by two sixteenth notes (ti-tika)?",
      choices: [
        "[ X | X | X | . ] — attacks on 1, e, and &",
        "[ X | . | X | X ] — attacks on 1, &, and a",
        "[ X | . | X | . ] — attacks on 1 and & only",
      ],
      correct: 1,
      hint: "An eighth note occupies the first two slots (1 and e), leaving the final two slots (& and a) for the two sixteenth notes.",
    },
    practice: {
      prompt:
        "How many sixteenth notes fit evenly inside ONE eighth-note span, and how many fit evenly inside ONE quarter-note beat?",
      choices: [
        "Two sixteenth notes equal one eighth note, and four sixteenth notes equal one quarter note.",
        "Four sixteenth notes equal one eighth note, and two sixteenth notes equal one quarter note.",
        "Three sixteenth notes equal one eighth note, and six sixteenth notes equal one quarter note.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each one-beat rhythm pattern to its exact four-slot subdivision grid [1 | e | & | a].",
      pairs: [
        ["Four sixteenths (tika-tika)", "[ X | X | X | X ] (1, e, &, a)"],
        ["Two sixteenths + eighth (tika-ti)", "[ X | X | X | . ] (1, e, &)"],
        ["Eighth + two sixteenths (ti-tika)", "[ X | . | X | X ] (1, &, a)"],
        ["Two eighths (ti-ti)", "[ X | . | X | . ] (1, &)"],
      ],
    },
    check: {
      prompt:
        "A four-beat measure in 4/4 contains: Beat 1 = quarter note, Beat 2 = four sixteenths, Beat 3 = two sixteenths + eighth, Beat 4 = quarter note. How many total sound attacks occur across the entire four-beat measure?",
      choices: [
        "6 sound attacks total",
        "12 sound attacks total",
        "9 sound attacks total (1 + 4 + 3 + 1)",
      ],
      correct: 2,
    },
    reteach:
      "Picture a quarter-note beat as one chocolate bar scored into four equal squares labeled '1, e, &, a'. Eating the whole bar in one bite is a quarter note (attack on 1). Splitting it into two equal halves makes two eighth notes (attacks on 1 and &). Snapping off every single square gives four sixteenth notes (1, e, &, a). Leaving the left half whole and snapping only the right half gives eighth + two sixteenths (1, &, a); snapping the left half first and keeping the right half whole gives two sixteenths + eighth (1, e, &). Check your grid on a sequencer or tap pad so every slice stays even!",
    transfer: {
      setting: "programming a four-beat drum machine loop",
      prompt:
        "In music lab, you program a 16-step grid representing one 4/4 measure (4 sixteenth slots per beat). On Beat 3 (slots 9, 10, 11, 12), you light up steps 9, 10, and 11, leaving step 12 unlit. Which rhythm figure did you enter for Beat 3?",
      choices: [
        "Two sixteenth notes followed by one eighth note (tika-ti).",
        "One eighth note followed by two sixteenth notes (ti-tika).",
        "Four even sixteenth notes (tika-tika).",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "While verifying a rhythm card showing 'eighth + two sixteenths' (ti-tika), Priya marks attacks on slots 1, e, and & instead of 1, &, and a. Why does her sequencer playback sound different from the printed score?",
      choices: [
        "Because 'ti-tika' requires four attacks rather than three attacks.",
        "Because marking 1, e, and & puts the longer half-beat last (two sixteenths + eighth) instead of first (eighth + two sixteenths).",
        "Because eighth notes and sixteenth notes cannot share the same quarter-note beat.",
      ],
      correct: 1,
      rubric: {
        what: "mapping proportional sixteenth-note, eighth-note, and quarter-note combinations onto an even four-subdivision beat grid",
        notYet:
          "Places uneven or miscounted attacks on the four-slot grid or confuses eighth-plus-two-sixteenths with two-sixteenths-plus-eighth.",
        partly:
          "Maps four sixteenths (tika-tika) accurately and needs a grid reminder to distinguish ti-tika (1, &, a) from tika-ti (1, e, &).",
        yes: "Accurately counts and maps tika-tika, ti-tika, tika-ti, eighths, and quarters on an even subdivision grid (live rhythmic realization observed via rubric).",
      },
    },
  },

  "aivo.music.3.step-skip-repeat": {
    materials:
      "four-bar treble melody strips, motion label icons (= repeat, ↗/↘ step, ⤴/⤵ skip), barred instruments, and accessible pitch pads",
    stimulus:
      "Melodic Motion Key (Treble Staff & Letter Names)\n• Repeat: Stays on the exact same pitch/staff position (E4 → E4, Line 1 to Line 1).\n• Step (Diatonic Step): Moves to the immediately adjacent scale note—line to touching space, or space to touching line (E4 → F4, or G4 → F4).\n• Skip: Jumps over at least one staff position/scale letter in between—line to next line, or space to next space (E4 → G4, or A4 → F4).",
    teach:
      "Every pair of consecutive notes in a melody connects through one of three basic motions: repeat, step, or skip. A repeat holds the exact same line or space without moving. A diatonic step glides right next door—from a line into its touching space, or from a space onto its touching line (such as G up to A, or F down to E). A skip leaps cleanly over at least one line or space in between—such as Line 1 (E) jumping straight to Line 2 (G), skipping Space 1 (F). Spotting these three motions on sight makes reading and echoing a four-bar melody far clearer.",
    guided: {
      prompt:
        "Use the Melodic Motion Key. Look at the four-note motif: G4 (Line 2) → G4 (Line 2) → A4 (Space 2) → F4 (Space 1). Which motion sequence describes the three transitions between those four notes in order?",
      choices: [
        "Step up, repeat, step down.",
        "Skip up, step down, repeat.",
        "Repeat, step up, skip down.",
      ],
      correct: 2,
      hint: "Trace one arrow at a time: G to G (same), G to A (adjacent line to space), A to F (space jumping over Line 2 to Space 1).",
    },
    practice: {
      prompt:
        "A four-bar folk melody begins in Measure 1 with the pitches: E4 (Line 1) → G4 (Line 2) → G4 (Line 2) → F4 (Space 1). Which motion label belongs between the first note (E4) and the second note (G4)?",
      choices: [
        "Step up, because Line 1 and Line 2 are neighboring lines.",
        "Skip up, because moving from Line 1 to Line 2 jumps right over Space 1 (F4).",
        "Repeat, because both notes sit on staff lines.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-note melodic transition on the treble staff to its exact motion classification.",
      pairs: [
        ["B4 (Line 3) → B4 (Line 3)", "Repeat"],
        ["C5 (Space 3) → B4 (Line 3)", "Step down"],
        ["F4 (Space 1) → A4 (Space 2)", "Skip up"],
        ["D5 (Line 4) → B4 (Line 3)", "Skip down"],
      ],
    },
    check: {
      prompt:
        "You hear and see a short echo pattern on a C-major keyboard: D → E → F → F. How do the pitches move from start to finish?",
      choices: [
        "Step up, step up, repeat.",
        "Skip up, skip up, repeat.",
        "Repeat, step down, skip up.",
      ],
      correct: 0,
    },
    reteach:
      "Watch out for the classic staff optical illusion: moving from Line 1 to Line 2 LOOKS close on paper, yet there is a whole Space hiding between them—so line-to-line (or space-to-space) is always a SKIP, never a step! To step smoothly next door, your eyes must alternate: line to touching space, or space to touching line. When echoing a pattern on bars or pitch buttons, say 'same, neighbor, or jump' quietly between notes to keep your intervals crisp.",
    transfer: {
      setting: "decoding a chime melody at a museum exhibit",
      prompt:
        "At an interactive sound exhibit, a giant four-bar chime board lights up the pattern: C → E → D → C. Before tapping the echo pads, you classify the three transitions so you preserve every interval. Which description matches C → E → D → C?",
      choices: [
        "Step up, step up, skip down.",
        "Skip up, step down, step down.",
        "Repeat, skip up, step down.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a four-bar melody check, Rafael labels F4 (Space 1) → A4 (Space 2) as a 'step up' because Space 2 sits right above Space 1. Why is Rafael's label inaccurate?",
      choices: [
        "Because Space 1 to Space 2 is actually a repeat of the same pitch.",
        "Because staff spaces only move downward, never upward.",
        "Because Line 2 (G4) sits between Space 1 and Space 2, making F4 → A4 a skip up rather than a step.",
      ],
      correct: 2,
      rubric: {
        what: "accurately classifying repeat, diatonic step, and skip motions in four-bar melodies on the staff and by letter name",
        notYet:
          "Labels line-to-line or space-to-space leaps as steps or confuses repeating pitches with stepwise motion.",
        partly:
          "Identifies repeats and obvious large leaps accurately and needs a visual cue to recognize line-to-line or space-to-space skips.",
        yes: "Accurately classifies repeat, step, and skip motions across four-bar staff and pitch sequences via symbols or AAC (live echoing observed via rubric).",
      },
    },
  },

  "aivo.music.3.treble-note-names": {
    materials:
      "five-line treble staff dry-erase boards, musical alphabet wheel (A–G), magnetic pitch tiles, and notation software",
    stimulus:
      "Five-Line Treble Clef Orientation Rule\n• The inner spiral of the treble clef (G clef) wraps around Line 2, fixing Line 2 as G4.\n• Musical pitch names climb alphabetically A–B–C–D–E–F–G and repeat back to A.\n• Every single step upward alternates line → space → line (moving up one letter); every step downward moves back one letter.",
    teach:
      "Every line and space on the five-line treble staff holds one exact letter name from the repeating musical alphabet A through G. The clef symbol itself hands you a built-in landmark: its spiral curls right around Line 2, which is always G4. Counting alphabetically up and down from G4 reveals all five lines from bottom to top—E, G, B, D, F—and all four spaces from bottom to top—F, A, C, E—while Middle C (C4) rests on a short ledger line just below D4 under Line 1. Using both landmarks (like Line 2 = G and Space 3 = C) and alphabetical stepping lets you name notes quickly and place named letters accurately back on the staff.",
    guided: {
      prompt:
        "Using the Five-Line Treble Clef Orientation Rule (Line 2 = G4), step carefully upward from Line 2 into Space 2, Line 3, and Space 3. Which letter name sits in Space 3?",
      choices: [
        "C5, reached by stepping G (Line 2) → A (Space 2) → B (Line 3) → C (Space 3).",
        "D5, reached by skipping Space 2 and jumping straight to Line 4.",
        "F4, reached by stepping downward from Line 2 into Space 1.",
      ],
      correct: 0,
      hint: "Count one letter up for every line and every space starting from G on Line 2: G → A → B → ?",
    },
    practice: {
      prompt:
        "A notation card highlights four treble-staff notes in order: Space 1, Line 2, Space 2, Line 3. Which four letter names spell out this ascending fragment?",
      choices: [
        "E, G, B, D",
        "F, G, A, B",
        "G, A, B, C",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each treble-staff position within one octave to its exact pitch letter name.",
      pairs: [
        ["Line 1 (bottom line of treble staff)", "E4"],
        ["Space 2 (second space from bottom)", "A4"],
        ["Line 4 (fourth line from bottom)", "D5"],
        ["Space 4 (top space of treble staff)", "E5"],
      ],
    },
    check: {
      prompt:
        "You need to place the pitch D4 (one step below Line 1) and the pitch F5 (the very top line, Line 5) onto an empty treble staff board. Where does each note belong?",
      choices: [
        "Place D4 on Line 2 and F5 in Space 1.",
        "Place D4 on the ledger line below the staff and F5 in Space 4.",
        "Place D4 in the space touching directly under Line 1 (E4), and place F5 directly on Line 5.",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a treble-staff note looks unfamiliar, never guess—anchor to a landmark and walk the alphabet! Remember two trusty anchors: the treble clef curls around Line 2 (G), and the four spaces spell the word F–A–C–E from bottom to top. If a note sits on Line 3, you can step one up from Line 2 (G → A → B) OR step one down from Space 3 (C → B)—both routes land squarely on B! Checking from a nearby landmark works every single time without rushing.",
    transfer: {
      setting: "decoding a mystery word spelled on treble staff",
      prompt:
        "For a music-room puzzle board, the teacher places four treble-staff notes that spell an English word: Space 1 – Space 2 – Space 3 – Space 4. Which four-letter word do those four spaces spell from bottom to top?",
      choices: [
        "BEAD",
        "CAGE",
        "FACE",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "While placing notes into a notation app, Layla drags a notehead onto Line 3 expecting to hear A4, then checks the audio and hears B4 instead. Where should Layla move the notehead to place A4 accurately?",
      choices: [
        "Move it up one step into Space 3.",
        "Move it down one step into Space 2, directly between Line 2 (G4) and Line 3 (B4).",
        "Move it down two steps onto Line 1.",
      ],
      correct: 1,
      rubric: {
        what: "naming and placing treble-staff line and space pitches accurately across one octave",
        notYet:
          "Confuses line positions with space positions or counts downward from the top line instead of bottom to top.",
        partly:
          "Names space notes (F-A-C-E) or lower lines accurately and needs a landmark cue for upper lines (D5, F5) or notes below Line 1.",
        yes: "Accurately names mixed line and space pitches within a one-octave treble range and places named letters at their exact staff positions via tiles, software, or AAC.",
      },
    },
  },

  "aivo.music.3.verse-and-refrain": {
    materials:
      "verse-refrain listening timelines, 'Verse' and 'Refrain' response cards, printed song lyric sheets, and AAC section labels",
    stimulus:
      "Song Timeline Map — Traditional Canal Folk Song Form\n• Section 1 (8 measures): Tells the opening story of a boat crew setting out at dawn (new lyrics & melody).\n• Section 2 (4 measures): Returning chorus melody and signature lyrics sung together by everyone.\n• Section 3 (8 measures): Tells a new scene about locks and bridges along the canal (fresh story lyrics).\n• Section 4 (4 measures): The exact same 4-measure chorus melody and signature lyrics return.",
    teach:
      "Many folk, popular, and community songs organize their storytelling into Verse–Refrain form. Verses advance the story with new lyrics each time they appear, whereas the refrain (often called the chorus) brings back the same recognizable melody and signature words between verses. Pay careful attention to a common myth: a refrain does NOT need to have the same number of measures as a verse! In our Song Timeline Map, each verse spans eight measures while each refrain spans four measures; what proves Section 2 and Section 4 are the refrain is their returning melodic and lyrical material.",
    guided: {
      prompt:
        "Inspect the Song Timeline Map. Which two sections represent the returning refrain, and what evidence proves it?",
      choices: [
        "Sections 1 and 3, because they are each eight measures long.",
        "Sections 2 and 4, because both bring back the exact same recurring chorus melody and signature lyrics.",
        "Sections 1 and 2, because they happen during the first half of the song.",
      ],
      correct: 1,
      hint: "Look for the two sections whose melody and signature lyrics return unchanged rather than advancing new story events.",
    },
    practice: {
      prompt:
        "You listen to a narrative folk ballad. Section 1 lasts 6 measures with lyrics about a winter storm; Section 2 lasts 8 measures with a catchy repeated hook; Section 3 lasts 6 measures with new lyrics about spring thaw; Section 4 lasts 8 measures repeating that exact catchy hook. A partner claims Section 2 cannot be the refrain because it is longer than Section 1. How do you answer?",
      choices: [
        "Agree, because refrains are always strictly shorter than verses in every song.",
        "Explain that neither section is a refrain unless every section has identical measure counts.",
        "Explain that Section 2 and Section 4 are the refrain because returning melody and lyrics—not equal section length—define a refrain.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each listening-timeline observation to whether it identifies a Verse or a Refrain.",
      pairs: [
        ["Introduces brand-new story lyrics about the second stop on the journey", "Verse"],
        ["Brings back the exact memorable hook melody and words heard earlier", "Refrain"],
        ["Changes lyrics each time while the accompaniment pattern supports new lines", "Verse"],
        ["Returns unchanged after Verse 1, Verse 2, and Verse 3 for group singing", "Refrain"],
      ],
    },
    check: {
      prompt:
        "While tracking a recording of 'Oh! Susanna' on an annotated timeline, Maya holds up her 'Refrain' card each time the returning chorus begins. Which form sequence matches a song with three story verses separated by returning refrains?",
      choices: [
        "Verse 1 – Refrain – Verse 2 – Refrain – Verse 3 – Refrain",
        "Refrain – Refrain – Refrain – Verse 1 – Verse 2 – Verse 3",
        "Verse 1 – Verse 2 – Verse 3 with zero repeating sections",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Verse–Refrain song like a picture book with a favorite repeated motto printed between every chapter. Each chapter (Verse) tells you new information and moves the story forward. Between chapters, the familiar motto (Refrain) comes back with the same memorable tune and lyrics so everyone can recognize home base right away. Never judge by how long a section lasts—listen for whether the melody and signature words are returning intact, and mark each return with your card, timeline box, or AAC label.",
    transfer: {
      setting: "mapping a community sing-along song",
      prompt:
        "At a school Earth Day assembly, the song leader sings a new four-line stanza about planting trees, then invites the whole gym to join in on a familiar two-line chorus, followed by a new four-line stanza about clean rivers, then the exact same two-line chorus again. Where should students signal 'Refrain' on their listening sheets?",
      choices: [
        "On the two-line returning chorus each time the whole gym joins in.",
        "On the planting-trees stanza and the clean-rivers stanza.",
        "Only at the final chord after the song ends.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Daniel marks Sections 2 and 4 as 'Refrain' on a listening timeline after noticing both repeat the same melody and lyrics, even though Sections 1 and 3 are twice as long. Why is Daniel's evidence strong?",
      choices: [
        "Because even-numbered sections are always refrains in every piece of music.",
        "Because shorter sections automatically become refrains even if their words change completely.",
        "Because he anchored his classification to repeated melodic and lyrical material rather than relying on equal section lengths.",
      ],
      correct: 2,
      rubric: {
        what: "locating returning refrains and distinguishing them from verses using melodic and lyrical evidence rather than equal length",
        notYet:
          "Signals section changes at random or classifies sections by measure length instead of repeated melody and lyrics.",
        partly:
          "Signals one refrain return accurately and needs a prompt to explain how repeated lyrics/melody separate refrain from verse.",
        yes: "Accurately marks every refrain return via cards, timeline annotations, or AAC and cites repeated melodic or lyrical material as evidence.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 (20 skills)
  // =========================================================================

  "aivo.music.4.arrange-loops-digital": {
    materials:
      "digital audio workstation (DAW) loop library, 12-bar track-map planning grids, headphones, and AAC form/texture cards",
    stimulus:
      "Digital Track Map — 12-Measure Loop Arrangement (Key: C Major, 100 BPM)\n• Track 1 (Drum Groove):    Bars 1–12 (steady pulse)\n• Track 2 (Bass Line):      Bars 3–12 (enters after 2-bar opening)\n• Track 3 (Marimba Riff):   Bars 5–8  (bright contrasting middle layer)\n• Track 4 (Warm Synth Pad): Bars 1–4 and Bars 9–12 (fades smoothly to close Bar 12)",
    teach:
      "Arranging loops in a digital audio workstation turns short repeating clips into a complete musical piece with a purposeful beginning, middle, and end. Rather than stacking every compatible loop in Measure 1 and letting them run unchanged until an abrupt cutoff, composers shape form by staggering entrances and varying texture. In our 12-Measure Track Map, Bars 1–4 open smoothly with drums and synth pad before bass joins in Bar 3, Bars 5–8 lift the middle texture by swapping the pad for a crisp marimba riff, and Bars 9–12 thin out and fade intentionally on Bar 12. Documenting one placement reason on your track map or AAC board turns technical clicks into conscious composition.",
    guided: {
      prompt:
        "Inspect the Digital Track Map. How did the composer create a distinct contrasting middle texture during Bars 5 through 8?",
      choices: [
        "By muting every single track from Bar 5 through Bar 8 so the middle is totally silent.",
        "By pausing the warm synth pad and bringing in the bright marimba riff over the drums and bass.",
        "By switching the marimba loop to an incompatible tempo that drifts off the drum beat.",
      ],
      correct: 1,
      hint: "Look across Bars 5–8 on all four tracks to see which layer drops out and which new layer enters.",
    },
    practice: {
      prompt:
        "A fourth grader drags five compatible loops onto Bars 1–8 of a digital workstation so all five tracks start together on Beat 1 of Bar 1, never change for eight bars, and stop abruptly halfway through Beat 3 of Bar 8. What revision would best give the piece a shaped beginning, middle, and end?",
      choices: [
        "Add four more identical drum loops across Bars 1–8 so every bar stays equally dense.",
        "Leave all five tracks stacked together and end even earlier on Beat 2 of Bar 6.",
        "Stagger opening entrances across Bars 1–4, alter the active loop mix in Bars 5–8, and craft a clean thinning or fade-out cadence across the closing bars.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each digital loop-arrangement choice to the formal section or musical function it serves.",
      pairs: [
        ["Starting with solo Rhodes chords in Bars 1–2 before drums join at Bar 3", "Planned opening entrance"],
        ["Dropping the bass and introducing a crisp shaker-and-kalimba layer in Bars 5–8", "Changed middle texture"],
        ["Trimming tracks down to one sustained chord resolving cleanly on Bar 12", "Intentional ending"],
        ["Matching key signature and tempo grid before stacking two melodic loops", "Loop compatibility check"],
      ],
    },
    check: {
      prompt:
        "While building a loop piece in D minor, Carlos likes a cheerful acoustic guitar loop recorded in F# major alongside his D minor bass loop. When both play together, the pitches clash harshly. What is the best compositional fix?",
      choices: [
        "Choose a guitar loop in a compatible key (or transpose it digitally to match D minor) so the harmonic layers blend cleanly.",
        "Raise the drum volume to maximum so listeners cannot hear the guitar or bass.",
        "Delete the steady beat grid so the two loops drift to separate tempos.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a digital loop track map as a three-act skyline viewed from left to right. Act 1 (Beginning) welcomes the listener with one or two clear foundation layers so the groove establishes itself cleanly. Act 2 (Middle) changes the skyline—either building upward by adding a fresh melodic riff or carving out a lighter breakdown by muting a heavy track. Act 3 (End) guides the listener gently to a real landing on a barline via a closing cadence, thinned layers, or smooth fade-out rather than slamming the stop button mid-beat.",
    transfer: {
      setting: "scoring a 30-second school news intro",
      prompt:
        "Your media club needs a 12-bar digital music bed for the morning video announcements: a gentle opening for the title screen (Bars 1–4), an energetic middle for headline photos (Bars 5–8), and a tidy closing before the anchor speaks (Bars 9–12). Which track plan fits best?",
      choices: [
        "Run every percussion, brass, and synth loop at full density from Bar 1 through Beat 1 of Bar 11, then slice off mid-measure.",
        "Open with soft piano and light shaker (Bars 1–4), layer in bass and upbeat marimba (Bars 5–8), then drop back to piano resolving cleanly on Bar 12.",
        "Use a single unchanged snare-drum loop alone for all twelve measures.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After arranging a 12-bar track, Amara points to Bar 5 on her track map and selects AAC cards explaining: 'I muted the heavy drums here and entered solo acoustic guitar so the middle section breathes before the full beat returns in Bar 9.' Why does Amara's explanation show strong digital arranging?",
      choices: [
        "She used intentional texture contrast to mark a clear middle section and justified her track placement with musical reasoning.",
        "She proved that digital loop pieces should never include drum tracks anywhere in the middle.",
        "She randomly deleted bars until the timeline looked shorter on screen.",
      ],
      correct: 0,
      rubric: {
        what: "structuring compatible digital loops into a piece with an identifiable entrance, contrasting middle texture, intentional ending, and clear placement rationale",
        notYet:
          "Stacks loops uniformly from start to finish without texture shifts, combines clashing loops, or cuts off abruptly mid-phrase.",
        partly:
          "Creates a clear opening or middle texture change and needs a cue to shape an intentional closing cadence or explain a track choice.",
        yes: "Plans and explains a three-part digital loop arrangement with compatible layers, contrasting middle texture, and intentional ending via track map or AAC (original digital project evaluated via rubric).",
      },
    },
  },

  "aivo.music.4.compose-aba-piece": {
    materials:
      "barred instruments or notation software, 12-measure ternary (ABA) score sheets, contrasting feature checklist cards, and accessible playback tools",
    stimulus:
      "ABA Ternary Composition Plan (12 Measures in 4/4, Key of C Major)\n• Section A (Bars 1–4):  Smooth quarter-note stepwise tune in low/mid register (C4–G4), mezzo forte (mf).\n• Section B (Bars 5–8):  Contrasting brisk eighth-note leaps in higher register (G4–C5), piano (p).\n• Section A (Bars 9–12): Exact or recognizable return of opening low/mid stepwise tune, mezzo forte (mf), settling on C4.",
    teach:
      "ABA form—also called ternary form—gives a composition both unity and surprise through a three-part journey: statement (A), contrast (B), and return (A). To make listeners hear Section B as genuinely new, change at least one concrete, stated musical feature such as rhythmic density, pitch register, melodic contour, or dynamic level. Then bring back Section A so the closing measures feel unmistakably related to your opening bars—either repeating them verbatim or with a gentle closing cadence. Testing your finished notation through live performance or accessible software playback confirms that both the contrast and the return come through clearly.",
    guided: {
      prompt:
        "Examine the ABA Ternary Composition Plan. Which specific musical features make Section B clearly contrast with Section A?",
      choices: [
        "Section B repeats the exact same pitches, rhythm, register, and dynamics as Section A.",
        "Section B removes all pitch and duration symbols from Bars 5 through 8.",
        "Section B shifts to brisker eighth-note leaps in a higher register at a softer piano dynamic.",
      ],
      correct: 2,
      hint: "Compare every listed trait of Section B (rhythm, contour, register, dynamic) directly against Section A.",
    },
    practice: {
      prompt:
        "A student drafts a 12-measure piece intended to be in ABA form. Bars 1–4 feature stepwise C-pentatonic quarter notes at forte; Bars 5–8 feature crisp staccato eighth notes jumping between high G and C at piano; Bars 9–12 introduce a totally unrelated third rhythm in minor keys with zero melodies from Bars 1–4. Which form did the student actually compose?",
      choices: [
        "ABC form, because Bars 9–12 introduce brand-new material instead of returning to Section A.",
        "ABA form, because every 12-measure composition automatically counts as ternary form.",
        "AAA form, because all three sections stayed identical from start to finish.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each four-measure section description to its correct role inside a cohesive ABA ternary composition.",
      pairs: [
        ["Bars 1–4: Establishes the main stepwise melody in C major at mf", "Opening Section A"],
        ["Bars 5–8: Introduces high playful skips and half-note pauses at p", "Contrasting Section B"],
        ["Bars 9–12: Brings back the opening stepwise melody, settling cleanly on C", "Returning Section A"],
        ["Bars 9–12: Invents completely unrelated musical material with no link to Bars 1–4", "Breaks ABA return (creates C)"],
      ],
    },
    check: {
      prompt:
        "During accessible playback review of her notated ABA flute piece, Hana realizes Bars 5–8 sound nearly identical to Bars 1–4 except for one single changed note in Bar 7. How can she strengthen her ternary design?",
      choices: [
        "Leave Bars 5–8 unchanged because one tiny note guarantees strong section contrast.",
        "Revise Section B so it contrasts in a clear stated feature—such as shifting to flowing eighth notes or a higher register—before returning cleanly to Section A in Bar 9.",
        "Delete Bars 9–12 so the piece ends after eight measures.",
      ],
      correct: 1,
    },
    reteach:
      "Think of ABA form like a classic three-layer sandwich—top slice (A), a completely different flavorful filling in the middle (B), and the matching bottom slice (A) bringing everything cleanly back together! Before you write a single note of Section B, pick one or two crisp contrast switches from your checklist (for example: slow quarters → lively eighths, or low register → high register, or forte → piano). Then copy or lightly refine Section A for your closing four bars and listen to playback to verify that your ears immediately celebrate the return home.",
    transfer: {
      setting: "planning a class recital piece for xylophones",
      prompt:
        "Fourth graders plan an ABA recital piece for barred xylophones in G major pentatonic. Section A uses steady quarter-note melodies in the lower octave at mf. Which plan for Sections B and final A completes a true ABA design?",
      choices: [
        "Play Section A three identical times without altering rhythm, register, or dynamics.",
        "Write a contrasting B section with soft broken chords, then close with a third completely different C melody.",
        "Write Section B with crisp eighth-note leaps in the upper octave at p, then bring back the steady lower-octave Section A melody to close.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Devon notates a 12-bar piece: Bars 1–4 use smooth half-and-quarter notes on C–D–E–G; Bars 5–8 shift to playful dotted rhythms and rests on high A and C; Bars 9–12 bring back the smooth C–D–E–G theme ending on a long C. He checks it with notation playback. Which judgment accurately evaluates Devon's composition?",
      choices: [
        "It misses ABA form because Section B uses rests and dotted rhythms.",
        "It achieves clear ABA form because Section B contrasts in rhythm and register and the closing section recognizably returns to Section A.",
        "It achieves AB binary form because all twelve bars stay in C major.",
      ],
      correct: 1,
      rubric: {
        what: "designing and evaluating ABA ternary compositions with clear B-section contrast and recognizable A-section return",
        notYet:
          "Repeats Section A with minimal change across all sections or closes with unrelated material (ABC) instead of returning to A.",
        partly:
          "Creates clear contrast in Section B or returns accurately to A, and needs one cue to verify both traits in notation and playback.",
        yes: "Plans, distinguishes, and verifies ABA form with stated musical contrast in B and recognizable A return via score and playback (original notated piece evaluated via rubric).",
      },
    },
  },

  "aivo.music.4.compose-ostinato": {
    materials:
      "meter-matched composition strips (2/4, 3/4, 4/4), percussion instruments or sequencer pads, bracket stickers, and class song scores",
    stimulus:
      "Class Song Meter & Accompaniment Brief\nTarget Song: Traditional Paddle Song in 4/4 meter (4 quarter-note beats per measure)\nMelody Character: Flowing eighth-note melody with active rhythmic motion on Beats 1 and 2.\nOstinato Design Goal: Notate a 1-measure (4-beat) repeating accompaniment bracketed cleanly [ ... ] that matches 4/4 meter and leaves rhythmic breathing space.",
    teach:
      "Composing a rhythmic ostinato for a class song requires solving two musical puzzles at once: exact meter alignment and balanced accompaniment texture. First, your repeating unit must match the song's time signature—every measure inside your ostinato brackets must add up cleanly to four beats in 4/4, three beats in 3/4, or two beats in 2/4 so it never drifts across barlines. Second, a supportive ostinato complements the melody rather than crowding every single subdivision; weaving in a half note or a crisp quarter rest lets the singers' melody shine right through while your repeating pattern locks in the groove.",
    guided: {
      prompt:
        "Check the Class Song Meter & Accompaniment Brief for the 4/4 paddle song. Which one-measure rhythmic ostinato fits 4/4 meter cleanly AND leaves breathing room beneath the active melody?",
      choices: [
        "Quarter note (1) – quarter rest (1) – two eighth notes (1) – quarter note (1) = 4 beats.",
        "Quarter note (1) – half note (2) = 3 beats.",
        "Half note (2) – half note (2) – quarter note (1) = 5 beats.",
      ],
      correct: 0,
      hint: "Add the beat values in each candidate to verify it sums to exactly 4 beats for 4/4 meter.",
    },
    practice: {
      prompt:
        "A fourth-grade class learns a German folk waltz in 3/4 meter (3 beats per measure). A composer drafts a one-measure drum ostinato: 'quarter (1) – two eighths (1) – quarter (1) – quarter rest (1).' What happens if the drum repeats that pattern underneath the 3/4 waltz?",
      choices: [
        "The ostinato aligns cleanly with every waltz barline because rests never count as beats.",
        "The 4-beat ostinato clashes with the 3/4 meter and shifts off the song's strong Beat 1 every single measure.",
        "The waltz automatically turns into 4/4 meter once the drum enters.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each composed rhythmic ostinato unit to the time signature (meter) it fits cleanly as one repeating measure.",
      pairs: [
        ["Quarter (1) – two eighths (1)", "2/4 meter (2 beats)"],
        ["Half note (2) – quarter rest (1)", "3/4 meter (3 beats)"],
        ["Quarter (1) – quarter rest (1) – two eighths (1) – quarter (1)", "4/4 meter (4 beats)"],
        ["Dotted half note (3)", "3/4 meter (3 beats)"],
      ],
    },
    check: {
      prompt:
        "When notating an ostinato accompaniment on a four-measure class score, why do composers place a square bracket and 'ostinato' label directly over Measure 1?",
      choices: [
        "To show players that Measure 1 should be skipped during the performance.",
        "To indicate that every measure after Measure 1 must invent a brand-new rhythm.",
        "To mark the exact repeating rhythmic unit clearly so performers or AAC users can locate the loop at a glance.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a composed ostinato like a tailored picture frame built for a specific painting. Before cutting the wood, you measure the painting's exact size—that is the song's meter (2 beats in 2/4, 3 in 3/4, or 4 in 4/4). A four-beat frame will never sit squarely around a three-beat waltz! Next, keep the frame clean and supportive—include a steady pulse or rest instead of filling every sixteenth slot—bracket the repeating unit on your score, and test it beside the melody at a comfortable tempo.",
    transfer: {
      setting: "writing a percussion groove for a 3/4 folk dance",
      prompt:
        "Your group is composing a triangle-and-drum ostinato for a 3/4 ribbon dance whose melody uses active flowing eighth notes. Which notated one-measure ostinato best supports the 3/4 melody?",
      choices: [
        "Half note on Beats 1–2 followed by a crisp quarter note on Beat 3 (2 + 1 = 3 beats).",
        "Twelve continuous sixteenth notes hammered at fortissimo across every beat.",
        "Two half notes totaling four beats in every measure.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Elena writes a 4/4 woodblock ostinato for a class song: '[ quarter, two eighths, quarter rest, quarter ]', brackets the four-beat unit cleanly, and tests it via a rhythm sequencer while classmates sing. What makes Elena's composed ostinato effective?",
      choices: [
        "It fills all sixteen sixteenth-note subdivisions so the woodblock overrides the singers.",
        "It uses three beats inside a 4/4 song so the strong beat shifts every bar.",
        "It sums accurately to 4 beats in 4/4, clearly brackets the repeating unit, and uses a Beat 3 rest so the class melody stays clear.",
      ],
      correct: 2,
      rubric: {
        what: "composing and evaluating meter-accurate, bracketed rhythmic ostinatos that support a melody without overpowering it",
        notYet:
          "Writes patterns whose beat counts mismatch the song's meter or omits brackets showing the repeating unit.",
        partly:
          "Matches the song's meter accurately and needs a prompt to bracket the repeating unit cleanly or leave breathing room for the melody.",
        yes: "Accurately checks meter totals, locates bracketed ostinato units via score or AAC, and selects supportive accompaniment textures (original composition/performance evaluated via rubric).",
      },
    },
  },

  "aivo.music.4.dotted-syncopated-rhythms": {
    materials:
      "eighth-note subdivision bars (1 & 2 & 3 & 4 &), dotted-quarter/eighth and syncopation tiles, steady pulse click track, and tap-pad controllers",
    stimulus:
      "Eighth-Note Subdivision Guide (4/4 Meter — 8 eighth-note slots per bar: 1 & 2 & 3 & 4 &)\n• Dotted Quarter + Eighth (1.5 + 0.5 = 2 beats, 3:1 ratio):\n    Slots: [1] (hold &) (hold 2) [2-&]  → dotted quarter spans 3 eighths; final eighth lands on '2-&'.\n• Simple Syncopation (Eighth – Quarter – Eighth / ti – ta – ti = 0.5 + 1 + 0.5 = 2 beats):\n    Slots: [1] [1-&] (hold 2) [2-&]     → off-beat quarter starts on '1-&' and holds right across Beat 2!",
    teach:
      "In Grade 4, rhythms step playfully off the main beat while the underlying quarter-note pulse stays steady as clockwork. A dot placed after a note adds half of that note's value: since a quarter note equals 2 eighth notes, a dotted quarter note equals 3 eighth notes (1.5 beats). Pairing a dotted quarter with a single eighth note creates a crisp 3-to-1 long-short figure totaling exactly 2 beats, with the short eighth arriving on '2-&'. Simple syncopation ('eighth – quarter – eighth', or ti–ta–ti) also spans 2 beats, placing an accented quarter note right on the weak '&' of Beat 1 and holding it straight across Beat 2!",
    guided: {
      prompt:
        "Use the Eighth-Note Subdivision Guide. In a dotted quarter followed by an eighth note starting on Beat 1, how many eighth-note slots does the dotted quarter occupy, and on which exact slot does the following eighth note attack?",
      choices: [
        "The dotted quarter lasts 2 eighth slots (1 &), and the eighth note attacks on Beat 2.",
        "The dotted quarter lasts 3 eighth slots (1, &, 2), and the eighth note attacks on the '2-&' off-beat.",
        "The dotted quarter lasts 4 eighth slots (1 & 2 &), pushing the eighth note into Beat 3.",
      ],
      correct: 1,
      hint: "Remember the 3:1 duration ratio: count three eighth slots (1, &, 2) before the next attack lands.",
    },
    practice: {
      prompt:
        "Analyze the two-beat syncopated figure 'eighth – quarter – eighth' (ti – ta – ti) counted on the eighth-note grid '1 & 2 &'. What makes this rhythm syncopated?",
      choices: [
        "A longer quarter-note emphasis starts on the weak off-beat ('1-&') and holds straight through the stronger Beat 2.",
        "Every single attack lands strictly on strong downbeats with no notes ever sounding on '&'.",
        "The three notes add up to three full beats instead of two beats.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-beat rhythm pattern in 4/4 to its exact attack positions on the eighth-note grid [1 | & | 2 | &].",
      pairs: [
        ["Dotted quarter + eighth (3:1 long-short)", "Attacks on [1] and [2-&]"],
        ["Simple syncopation: eighth – quarter – eighth (ti – ta – ti)", "Attacks on [1], [1-&], and [2-&]"],
        ["Two even quarter notes (ta – ta)", "Attacks on [1] and [2]"],
        ["Four even eighth notes (ti-ti ti-ti)", "Attacks on [1], [1-&], [2], and [2-&]"],
      ],
    },
    check: {
      prompt:
        "A 4/4 measure holds: Beats 1–2 = dotted quarter + eighth; Beats 3–4 = eighth – quarter – eighth (syncopation). What is the exact beat sum of this measure, and how many total attacks sound?",
      choices: [
        "3 beats total with 4 attacks.",
        "5 beats total with 6 attacks.",
        "4 beats total (1.5 + 0.5 + 0.5 + 1 + 0.5) with 5 attacks landing on 1, 2-&, 3, 3-&, and 4-&.",
      ],
      correct: 2,
    },
    reteach:
      "Keep a quiet, steady subway-train pulse running underneath on '1, 2, 3, 4'—the train NEVER slows down or jumps tracks when dotted notes or syncopations ride on top! Count every half-beat out loud ('1 & 2 &') while tapping the steady numbers with your foot or watching a visual beat light. For dotted quarter + eighth, hold three counts ('1 – & – 2') and pop the short note on '&'. For syncopation ('ti – ta – ti'), step lightly on '1', lean boldly onto '1-&' holding right over '2', and bounce off '2-&' right back to Beat 3.",
    transfer: {
      setting: "checking a folk spiritual melody score",
      prompt:
        "While rehearsing a traditional spiritual in 4/4, Measure 1 begins with the syncopated figure 'eighth – quarter – eighth' on Beats 1–2 followed by a half note on Beats 3–4. A teammate plays 'quarter – eighth – eighth' instead (attacking on 1, 2, and 2-&). How did their version alter the written syncopation?",
      choices: [
        "It made the measure add up to six beats instead of four.",
        "It shifted the second attack from the off-beat '1-&' onto Beat 2, erasing the syncopated hold across Beat 2.",
        "It turned the closing half note into a dotted quarter note.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Liam checks a dotted quarter + eighth pattern on a step sequencer set to 8 eighth-note boxes per 4/4 bar. He places attacks on Box 1 and Box 3 (leaving Box 2 and Box 4 empty) and asks why it sounds like two plain quarter notes rather than a dotted long-short figure. What fixes his grid?",
      choices: [
        "Add attacks on every single box from 1 through 4 so all four eighths sound.",
        "Move the first attack from Box 1 to Box 2 and leave Box 3 empty.",
        "Move the second attack from Box 3 (Beat 2) to Box 4 ('2-&') so the first note holds three full eighth boxes before the short eighth enters.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing 3:1 dotted quarter-eighth ratios and off-beat eighth-quarter-eighth syncopations against a steady eighth-note subdivision grid",
        notYet:
          "Turns dotted quarter-eighth into two even quarters or places syncopated attacks squarely on the beat without tracking '&' subdivisions.",
        partly:
          "Calculates the 2-beat total accurately and needs an eighth-note grid cue to locate the exact '2-&' or '1-&' off-beat attack.",
        yes: "Accurately maps dotted quarter-eighth (3:1) and simple syncopation attack slots over a steady beat grid (live rhythmic realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.follow-listening-map": {
    materials:
      "multi-panel orchestral listening maps, tracking pointers, colored theme-return stickers, replay audio player, and AAC section symbols",
    stimulus:
      "Orchestral Listening Map — Five-Panel Concert Overture Movement\n• Panel 1 (0:00): Theme A — Bright violins & full strings present the main lively refrain (forte).\n• Panel 2 (0:35): Episode 1 — Solo flute and high violin trills trade light delicate patterns (mezzo piano).\n• Panel 3 (1:05): Theme A Returns — Full string orchestra brings back the opening refrain (forte).\n• Panel 4 (1:30): Episode 2 — Deep cellos, double basses, and rumbling timpani surge dramatically (sudden contrast).\n• Panel 5 (2:00): Theme A Returns — Full strings restate the opening refrain to close triumphantly (forte).",
    teach:
      "Longer orchestral works weave returning themes together with contrasting episodes over several minutes. A prepared listening map acts like a musical trail guide, pairing visual symbols, instrument icons, and timestamps with each major section so your ears stay oriented. As you listen—using a finger, an accessible pointer, colored annotations, or AAC tags—watch for musical landmarks that signal a section change: sudden shifts in timbre (full strings vs. solo winds), dynamic contrast (forte vs. mezzo piano), or the unmistakable return of Theme A. Replaying a boundary moment lets you confirm every map location with evidence.",
    guided: {
      prompt:
        "Follow the Five-Panel Orchestral Listening Map. If you hear the full string melody vanish and give way to deep cellos, double basses, and rumbling timpani, which panel have you reached?",
      choices: [
        "Panel 1 (Theme A opening)",
        "Panel 2 (Episode 1 with solo flute)",
        "Panel 4 (Episode 2 — low strings and timpani contrast)",
      ],
      correct: 2,
      hint: "Scan the instrument descriptions across Panels 1 through 5 to locate deep cellos, double basses, and timpani.",
    },
    practice: {
      prompt:
        "Using the Five-Panel Orchestral Listening Map, a student needs to place green 'Theme Return' stickers on every panel where Theme A comes BACK after contrasting music (not counting its opening introduction). Which two panels receive green stickers?",
      choices: [
        "Panels 2 and 4, because both feature solo instruments or deep drums.",
        "Panels 3 and 5, because both restate Theme A after contrasting episodes.",
        "Panels 1 and 2, because they appear first on the printed map.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each orchestral listening landmark to the map panel or listening-map function it represents.",
      pairs: [
        ["Full strings returning loudly with the opening tune at 1:05", "First return of Theme A (Panel 3)"],
        ["Delicate solo flute and high violin trills at 0:35", "Contrasting Episode 1 (Panel 2)"],
        ["Replaying the transition around 1:28 to verify where deep cellos enter", "Confirming section boundary with replay"],
        ["Pointing to Panel 5 icon or tapping 'Theme A' AAC tile at 2:00", "Tracking final theme return accessibly"],
      ],
    },
    check: {
      prompt:
        "Halfway through a four-minute symphonic movement, Maya loses her place on the visual listening map while taking a note. What is the smartest musical strategy to get right back on track?",
      choices: [
        "Listen for audible instrument, dynamic, and melody cues—or replay the previous 15 seconds—to match what is playing to its panel icon.",
        "Point straight to the final panel and wait silently until the recording finishes.",
        "Turn the audio off and guess panel numbers by counting evenly on her fingers.",
      ],
      correct: 0,
    },
    reteach:
      "Think of an orchestral listening map like a museum floor plan with picture icons for every gallery room. If you glance up and wonder which room you are standing in, you look around for clear visual clues—paintings, sculptures, or fossils! In music, your clues are heard instead of seen: Are full strings playing our main Theme A again? Did a solo flute take over quietly? Did deep cellos and timpani suddenly rumble in? Matching those sound clues to each panel—and using replay whenever a transition flies past—keeps you confidently oriented across long orchestral pieces.",
    transfer: {
      setting: "tracking a live symphony children's concert",
      prompt:
        "At a community orchestra matinee, the printed concert guide maps Tchaikovsky's 'Trepak' (Russian Dance) into three bold sections: Fast string-and-tambourine Theme A, a soaring brass-and-woodwind middle contrast, and a returning louder Theme A sprint to the finish. When the brass swell into the contrasting middle melody, which cue confirms you moved past Section 1?",
      choices: [
        "The conductor pauses for five minutes between every section.",
        "The tambourine plays alone with zero orchestral instruments.",
        "The opening string theme gives way to the new brass-and-woodwind melody described on the middle panel.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "While navigating a 6-panel orchestral listening map with replay, Jonas marks Panels 3 and 5 as Theme A returns and Panel 4 as a contrasting bassoon solo, checking each timestamp on a second playback. Why does Jonas's work show strong map-tracking skill?",
      choices: [
        "He matched concrete audible theme returns and contrasting timbres to specific map panels and verified each boundary through replay.",
        "He only marked Panel 1 because opening themes never come back later in orchestral music.",
        "He ignored the audio completely and labeled alternating panels without listening.",
      ],
      correct: 0,
      rubric: {
        what: "tracking returning themes and contrasting sections across a longer orchestral work using a listening map and replay verification",
        notYet:
          "Moves along the map at random without matching audible themes, timbres, or section shifts to the printed panels.",
        partly:
          "Locates one theme return or contrasting section accurately and needs a replay cue to verify a second boundary.",
        yes: "Accurately tracks and marks multiple theme returns and contrasting sections on a listening map via pointer, annotation, or AAC, verifying locations through replay.",
      },
    },
  },

  "aivo.music.4.full-diatonic-melodies": {
    materials:
      "full 8-bar diatonic xylophones (all F/B or B♭/F# bars installed), seven-degree solfege staircase, treble melody strips, and accessible pitch pads",
    stimulus:
      "Complete Seven-Note Major Scale Map (Key of C Major: do = C)\n• Familiar Pentatonic Core (5 notes): C(do) – D(re) – E(mi) – G(sol) – A(la)\n• Two Added Diatonic Degrees:\n    fa = F (sits a tight half step above mi [E] and a whole step below sol [G])\n    ti = B (sits a whole step above la [A] and a tight half step below high do [C'])\nInterval pull: fa leans gently down toward mi; ti pulls strongly upward into high do.",
    teach:
      "Adding 'fa' and 'ti' to the five pentatonic pitches completes all seven unique degrees of the major diatonic scale: do, re, mi, fa, sol, la, ti, high do. Both newly added degrees create vivid half-step magnetism that pentatonic tunes lack: 'fa' sits just one half step above 'mi' (such as F above E in C major), while 'ti'—called the leading tone—sits just one half step beneath 'high do' (such as B beneath C in C major). Recognizing exact placements of 'fa' and 'ti' in multiple keys (F and B in C major; B♭ and E in F major; C and F# in G major) unlocks melodies like 'Joy to the World' and 'Ode to Joy'.",
    guided: {
      prompt:
        "Use the Complete Seven-Note Major Scale Map in C major. Where do the two tight half steps occur inside a full seven-note major scale?",
      choices: [
        "Between mi–fa (E–F) and between ti–high do (B–C').",
        "Between do–re (C–D) and between sol–la (G–A).",
        "Between re–mi (D–E) and between fa–sol (F–G).",
      ],
      correct: 0,
      hint: "Look closely at the bullet descriptions of fa and ti on the map to spot which two adjacent pairs sit only a half step apart.",
    },
    practice: {
      prompt:
        "In the key of G major (G–A–B–C–D–E–F#–G, where G is do), a melody climbs all seven diatonic degrees from G up to high G. Which two letter pitches supply 'fa' (4th degree) and 'ti' (7th degree) in G major?",
      choices: [
        "fa = F natural and ti = B natural",
        "fa = D and ti = A",
        "fa = C and ti = F# (F-sharp)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each full diatonic scale description or key-specific pitch to the correct solfege degree.",
      pairs: [
        ["The pitch F in C major (one half step above E)", "fa (4th degree)"],
        ["The pitch B in C major (one half step below high C)", "ti (7th degree)"],
        ["The pitch B♭ in F major (between A and C)", "fa (4th degree)"],
        ["The pitch E in F major (leading into high F)", "ti (7th degree)"],
      ],
    },
    check: {
      prompt:
        "Look at the opening eight notes of Beethoven's 'Ode to Joy' in C major (do = C): E – E – F – G – G – F – E – D. Which newly added diatonic degree appears twice in this melody between E (mi) and G (sol)?",
      choices: [
        "ti (B)",
        "fa (F)",
        "la (A)",
      ],
      correct: 1,
    },
    reteach:
      "Think of your familiar pentatonic scale (do, re, mi, sol, la) as a sidewalk with two wide gaps—one gap between mi and sol, and a second gap between la and high do. Stepping 'fa' neatly into the first gap and 'ti' into the second gap fills every single rung of the seven-note major staircase! Notice how cozy each new note feels next to its half-step neighbor: 'fa' hugs right above 'mi' (E–F in C major), and 'ti' leans right underneath 'high do' (B–C in C major), creating that unmistakable pull home.",
    transfer: {
      setting: "checking bars for a full F major scale tune",
      prompt:
        "Before rehearsing 'Joy to the World' in F major (F–G–A–B♭–C–D–E–F) on a classroom barred xylophone, you inspect the bar box. Currently only natural B is installed instead of B♭. Which solfege degree will sound out of tune until you swap in the B♭ bar?",
      choices: [
        "fa (the 4th degree between A and C), because F major requires B♭ one half step above A (mi).",
        "do (the tonic), because F major starts on B♭.",
        "sol (the 5th degree), because sol always needs a flat bar.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In C major, a student plays the descending opening of 'Joy to the World'—C' – B – A – G – F – E – D – C—on an accessible keyboard, making sure B sits right below C' and F sits right above E. Which statement accurately describes the pitch set in this melody?",
      choices: [
        "It is a five-note pentatonic melody because it skips both F and B.",
        "It is a complete seven-note diatonic major melody incorporating both ti (B) and fa (F) accurately relative to tonic C.",
        "It is a two-note bordun because it starts on high C and ends on low C.",
      ],
      correct: 1,
      rubric: {
        what: "identifying and mapping fa and ti accurately within full seven-note diatonic major scales across stated keys",
        notYet:
          "Omits fa or ti or confuses their half-step placements relative to mi and high do.",
        partly:
          "Identifies fa and ti accurately in C major and needs a scale-pattern cue to locate them in F major (B♭, E) or G major (C, F#).",
        yes: "Accurately identifies fa, ti, and their half-step relationships across C, F, and G major melodies (live vocal/instrumental realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.hear-chord-changes": {
    materials:
      "two-chord accompaniment recordings (I and V/V7), 'Chord I' and 'Chord V' color cards, paused listening timelines, classroom ukuleles/autoharps, and AAC chord labels",
    stimulus:
      "Two-Chord Harmonic Chart (Key of C Major — Chord I vs. Chord V7)\n• Chord I (Tonic — C Major: C–E–G): Feels grounded and settled at home.\n• Chord V7 (Dominant — G7: G–B–D–F): Creates forward pull wanting to resolve back to Chord I.\nExcerpt Map (4/4):\n  Bar 1: Melody moves C – E – G – E  | Accompaniment holds Chord I (C)\n  Bar 2: Melody moves D – F – D – B  | Accompaniment shifts to Chord V7 (G7)\n  Bar 3: Melody moves E – G – E – C  | Accompaniment returns to Chord I (C)",
    teach:
      "Listening for chord changes means tuning your ears beneath the moving melody to notice when the supporting harmonic bed shifts. In many folk songs—such as 'Skip to My Lou' or 'Clementine'—just two chords carry the whole piece: the grounded home chord (Chord I) and the forward-leaning dominant chord (Chord V or V7). Here is the crucial skill: a melody can leap among several different notes (like C, E, and G in Bar 1) while the underlying chord stays completely unchanged! Hold up a chord-change card—or mark a timeline boundary via AAC—only when the supporting chord itself shifts from I to V or back to I.",
    guided: {
      prompt:
        "Inspect Bar 1 on the Two-Chord Harmonic Chart. The melody moves across three different notes (C, E, and G), while the guitar strums C major steadily underneath. Should you raise your chord-change card during Bar 1?",
      choices: [
        "Yes, raise the card on every single beat because the melody changed pitch three times.",
        "No, keep Chord I steady during Bar 1 because C, E, and G all fit inside the sustained C major chord with no harmonic shift until Bar 2.",
        "Yes, raise the card halfway through Bar 1 because G always forces a G7 chord.",
      ],
      correct: 1,
      hint: "Look at the accompaniment column for Bar 1: did the supporting chord change, or did only the melody notes move?",
    },
    practice: {
      prompt:
        "While listening to a clearly voiced two-chord recording of 'Skip to My Lou' in C major (Bars 1–2 on Chord I, Bars 3–4 on Chord V7, Bars 5–6 on Chord I, Bar 7 on Chord V7, Bar 8 on Chord I), where does the FIRST actual chord change occur?",
      choices: [
        "At Beat 2 of Bar 1, right when the singer moves from E to C.",
        "At Bar 8, right after the whole song ends.",
        "At the downbeat of Bar 3, when the accompaniment shifts from Chord I (C) to Chord V7 (G7).",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each musical event in a C major two-chord song as either a Chord Change or Staying on the Same Chord.",
      pairs: [
        ["Autoharp shifts from C major (I) to G7 (V7) at the start of Measure 3", "Chord change (I → V7)"],
        ["Melody steps from E up to G while piano sustains C–E–G underneath", "Same chord (melodic move only)"],
        ["Guitar resolves from G7 (V7) back home to C major (I) on the final cadence", "Chord change (V7 → I)"],
        ["Singer repeats 'Lou, Lou, skip to my Lou' while ukulele keeps strumming C major", "Same chord (melodic move only)"],
      ],
    },
    check: {
      prompt:
        "A class listens to a two-chord song in G major (Chord I = G major; Chord V7 = D7). On a paused listening timeline, Noah taps his AAC 'Change' symbol only when the deep bass root drops from G to D and again when it steps back to G. What listening cue is Noah using effectively?",
      choices: [
        "Tracking the shifting bass-root foundation beneath the melody to pinpoint genuine harmonic boundaries.",
        "Counting every word in the lyrics to guess chord changes.",
        "Tapping whenever the singer inhales between phrases regardless of harmony.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a melody as a dancer twirling across a lit stage floor, and the chords as the colored stage lights shining beneath the dancer's feet. The dancer can take four different steps (C–E–G–E) while the floor stays glowing steady blue (Chord I)—that is just melody motion, NOT a light change! Only when the floor switches from blue (Chord I) to glowing gold (Chord V7), or shifts back from gold to blue, has a true chord change occurred. Listening low for the bass note or strummed accompaniment helps you catch every real harmonic shift cleanly.",
    transfer: {
      setting: "accompanying a classroom ukulele sing-along",
      prompt:
        "During a fourth-grade ukulele sing-along of 'Polly Wolly Doodle' in C major, the chord chart reads: Bars 1–4 = C (I), Bars 5–6 = G7 (V7), Bar 7 = G7 (V7), Bar 8 = C (I). When do players switch fingerings from C to G7 and back?",
      choices: [
        "Switch from C to G7 at Bar 5, hold G7 through Bar 7, and return to C at Bar 8.",
        "Switch between C and G7 on every single syllable of the melody.",
        "Hold C continuously through all eight bars and ignore G7.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a two-chord listening check, Elena raises her card four times during Measure 1 alone because the flute plays four different pitches (C, E, G, E) above one sustained C-major organ chord. Which coaching feedback addresses Elena's misconception directly?",
      choices: [
        "Tell Elena to raise her card even more frequently so she catches eighth notes too.",
        "Tell Elena that flutes never belong in two-chord songs.",
        "Guide Elena to listen below the flute melody to the sustained organ chord, noting that melody notes can move freely without changing the underlying chord.",
      ],
      correct: 2,
      rubric: {
        what: "locating genuine harmonic chord boundaries in two-chord songs while distinguishing melodic motion from underlying chord changes",
        notYet:
          "Signals on melodic pitch changes or lyrical beats without tracking shifts in the supporting harmonic accompaniment.",
        partly:
          "Identifies the final V-to-I resolution accurately and needs a bass-line or paused-timeline cue to catch earlier I-to-V changes.",
        yes: "Marks each I/V chord boundary accurately via cards, paused timeline, or AAC and clearly separates melodic note changes from harmonic chord shifts.",
      },
    },
  },

  "aivo.music.4.identify-meter-conduct": {
    materials:
      "2/4, 3/4, and 4/4 conducting diagram boards, corroborated score excerpts, meter-card sets, pointers, and accessible beat-indicator switches",
    stimulus:
      "Meter & Conducting Reference Guide\n• 2/4 (Duple):  STRONG – weak  | Conducting cycle: Down (1) – Up (2)\n• 3/4 (Triple): STRONG – weak – weak  | Conducting cycle: Down (1) – Out (2) – Up (3)\n• 4/4 (Quadruple): STRONG – weak – medium – weak  | Conducting cycle: Down (1) – In (2) – Out (3) – Up (4)\nListening Honesty Note: When sound alone has steady strong–weak duple pulses without a distinct medium Beat 3, a corroborating score or grouping cue clarifies 2/4 versus 4/4.",
    teach:
      "Identifying whether music moves in 2/4, 3/4, or 4/4 starts with listening for recurring strong-beat groupings and connecting them to a clear conducting cycle. Triple meter (3/4) stands out immediately because two weak beats separate every strong downbeat (STRONG–weak–weak), matching the three-part triangle Down–Out–Up. Duple (2/4, Down–Up) and quadruple (4/4, Down–In–Out–Up) share even multiples of two: 4/4 typically reveals a secondary medium accent on Beat 3, whereas when audio alone gives only steady strong–weak pulses, a score or explicit grouping cue clarifies 2/4 versus 4/4—and thoughtful musicians recognize when either duple grouping is musically defensible by ear.",
    guided: {
      prompt:
        "Consult the Meter & Conducting Reference Guide. Which conducting sequence traces a full 4/4 quadruple measure from Beat 1 through Beat 4?",
      choices: [
        "Beat 1 Down, Beat 2 Out, Beat 3 Up, Beat 4 Down.",
        "Beat 1 Up, Beat 2 Down, Beat 3 Out, Beat 4 In.",
        "Beat 1 Down, Beat 2 In across the body, Beat 3 Out to the side, Beat 4 Up.",
      ],
      correct: 2,
      hint: "Look at the third bullet (4/4 Quadruple) and trace Beats 1, 2, 3, and 4 in exact order.",
    },
    practice: {
      prompt:
        "You hear a folk dance recording with an unmistakable pulsing accent pattern: ONE-two-three, ONE-two-three, paired with a score showing three quarter-note beats inside every measure. Which meter and conducting pattern match?",
      choices: [
        "3/4 meter, conducted with the three-beat Down–Out–Up pattern.",
        "4/4 meter, conducted with the four-beat Down–In–Out–Up pattern.",
        "2/4 meter, conducted with the two-beat Down–Up pattern.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each meter clue or conducting trajectory to the time signature (2/4, 3/4, or 4/4) it accurately identifies.",
      pairs: [
        ["Score barlines enclose two quarter-note beats; Down–Up gesture", "2/4 meter"],
        ["Waltz bass-chord-chord pulse (STRONG–weak–weak); Down–Out–Up gesture", "3/4 meter"],
        ["Four-beat cycle with strong Beat 1 and medium Beat 3; Down–In–Out–Up", "4/4 meter"],
        ["Audio with pure strong–weak pulses and no printed score yet", "Ambiguous duple (2/4 or 4/4 justifiable)"],
      ],
    },
    check: {
      prompt:
        "During a listening check with no score shown yet, a brisk march pulses evenly STRONG–weak–STRONG–weak with identical snare hits on every weak beat. Student A proposes 2/4 (conducting Down–Up) and Student B proposes 4/4 (pairing two strong–weak groups into Down–In–Out–Up). How should a fair music judge evaluate both answers before showing the score?",
      choices: [
        "Mark both students incorrect because marches must always be in 3/4.",
        "Accept both duple interpretations as justified from sound alone, then consult the corroborating score to verify the composer's barlines.",
        "Reject Student A immediately because 2/4 is never used in marches.",
      ],
      correct: 1,
    },
    reteach:
      "Always test the 'Rule of Three vs. Even Groups' first! Count aloud on the strong downbeat: if you count '1–2–3, 1–2–3' and every strong hit lands squarely on 1, you have locked in 3/4 (Down–Out–Up). If the beats group in even pairs instead, listen carefully for Beat 3: does the phrase settle into four-beat cycles (STRONG–weak–medium–weak → 4/4, Down–In–Out–Up), or brisk two-beat cycles (STRONG–weak → 2/4, Down–Up)? Checking the written time signature or conductor cue removes any duple guesswork.",
    transfer: {
      setting: "guiding an accessible beat display for band class",
      prompt:
        "A fourth-grade band score prints '4/4' at the start of a concert march with four quarter-note beats per bar, a firm bass drum on Beat 1, and a medium cymbal tap on Beat 3. You configure an accessible four-direction pointer board for conducting. Which movement sequence aligns with Beats 1–2–3–4?",
      choices: [
        "Down – Out – Up – Down",
        "Down – In – Out – Up",
        "Down – Up – Down – Up",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Looking at a corroborated score in 3/4 (three quarter notes per bar) while listening to a recording, Leo conducts Down–In–Out–Up and notices his downward Beat 1 keeps drifting away from the music's strong beat every measure. What explains the drift and fixes it?",
      choices: [
        "A four-beat conducting cycle cannot align with three-beat bars; switching to the 3/4 Down–Out–Up pattern keeps every downward Beat 1 locked onto Measure 1's downbeat.",
        "Leo should conduct even faster in 4/4 until he catches up with the bass line.",
        "The recording must have changed into 2/4 halfway through Measure 1.",
      ],
      correct: 0,
      rubric: {
        what: "matching 2/4, 3/4, and 4/4 meters to accent groupings, corroborating scores, and corresponding conducting cycles while honoring duple audio ambiguity",
        notYet:
          "Confuses triple (3/4) with duple/quadruple meters or pairs a time signature with a mismatched conducting cycle.",
        partly:
          "Identifies 3/4 and 4/4 accurately with score support and needs a cue to recall the 4/4 Beat 2 (In) vs. Beat 3 (Out) path or explain 2/4 vs. 4/4 audio ambiguity.",
        yes: "Distinguishes 2/4, 3/4, and 4/4 accurately with cues/scores, connects each to its conducting pattern, and reasons honestly about duple ambiguity (live conducting observed via rubric).",
      },
    },
  },

  "aivo.music.4.independent-rhythm-part": {
    materials:
      "16-measure three-part percussion scores (shaker, claves, tubano drum), rehearsal-letter markers (A, B, C), percussion instruments, and accessible event-trigger pads",
    stimulus:
      "Three-Part Percussion Ensemble Score — 16 Measures in 4/4\nForm Landmarks: Bars 1–4 (Intro) | Bars 5–12 (Full 3-Layer Groove) | Bars 13–16 (Closing Cadence)\n• Part 1 (Shaker):       Bars 1–16 — steady eighth notes throughout\n• Part 2 (Claves):       Bars 1–16 — quarter, quarter, half note (ta, ta, ta-a)\n• Part 3 (Tubano Drum):  Rests Bars 1–4 → Enters Bar 5 with half note, quarter rest, quarter note (ta-a, shh, ta) through Bar 16",
    teach:
      "Holding an independent rhythm part inside a three-part percussion ensemble across sixteen measures takes careful tracking of both measure landmarks and your own written durations. Instead of trying to memorize sixteen bars as one giant blur, break the score into four-measure sections—Bars 1–4 (Intro), Bars 5–8, Bars 9–12, and Bars 13–16 (Closing). When your assigned layer rests during the Intro—like Part 3 (Tubano Drum) resting for Bars 1–4—you count every silent measure steadily ('1-2-3-4, 2-2-3-4, 3-2-3-4, 4-2-3-4') so you enter cleanly on Bar 5 Beat 1 without copying the shaker or claves. Rehearsing at a learner-agreed tempo with calm restarts builds reliable independence on live drums or accessible event controls.",
    guided: {
      prompt:
        "Inspect the Three-Part Percussion Ensemble Score. Part 3 (Tubano Drum) rests across Bars 1 through 4 in 4/4 before entering at Bar 5. How many total silent quarter-note beats must the tubano player count before playing their first note?",
      choices: [
        "16 beats (four 4-beat measures counted 1-2-3-4 through 4-2-3-4).",
        "4 beats (only one single measure before entering at Bar 2).",
        "8 beats (two measures, entering halfway through the Intro).",
      ],
      correct: 0,
      hint: "Multiply 4 measures of rest by 4 beats per measure in 4/4 time.",
    },
    practice: {
      prompt:
        "During Bars 5–12 of the Three-Part Percussion Ensemble Score, Part 2 (Claves) plays 'quarter, quarter, half note' while Part 1 (Shaker) plays continuous eighth notes and Part 3 (Tubano) strikes on Beat 1 and Beat 4. On Beat 4, Part 2's half note is still holding silently from Beat 3 while Part 3 strikes strongly. What should the claves player do on Beat 4?",
      choices: [
        "Add an extra clave click on Beat 4 to match the tubano drum.",
        "Hold silently through Beat 4 as written so the half note finishes its full two-beat span before Beat 1 returns.",
        "Switch over to playing continuous eighth notes with the shaker.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rehearsal strategy or score landmark in a 16-measure three-part percussion piece to how it strengthens part independence.",
      pairs: [
        ["Counting '1-2-3-4, 2-2-3-4, 3-2-3-4, 4-2-3-4' during Intro rests", "Accurate measure-rest counting before entry"],
        ["Highlighting only Part 2's staff line in bright yellow across Bars 1–16", "Visual focus on assigned layer"],
        ["Rehearsing Bars 5–8 slowly with Part 1 and Part 3 before full 16-bar run", "Sectional ensemble layering"],
        ["Using an agreed reset cue if a layer slips during rehearsal", "Constructive tempo-steady restart"],
      ],
    },
    check: {
      prompt:
        "In Measure 11 of a 16-measure three-part piece, a student operating an accessible tubano event pad accidentally misses Beat 4. What is the strongest ensemble recovery move in the very next measure?",
      choices: [
        "Keep counting the shared steady pulse and re-enter cleanly on Measure 12 Beat 1 without halting the other two parts.",
        "Stop the entire group immediately during a concert and replay Measure 11 five times.",
        "Tap random beats throughout Measures 12 through 16 until the song ends.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a three-part percussion piece like three separate lanes on a calm running track—Shaker in Lane 1, Claves in Lane 2, Tubano in Lane 3. Every lane shares the exact same steady tempo clock (Beats 1, 2, 3, 4), yet each lane has its own unique pattern and landmark checkpoints at Bars 5, 9, and 13. Keep your eyes firmly in your own highlighted lane, count your measure numbers quietly during rests, and trust that letting contrasting rhythms bounce around you is what makes the three-part texture groove!",
    transfer: {
      setting: "performing a 16-bar percussion feature at arts night",
      prompt:
        "At Family Arts Night, your trio performs a 16-measure piece in 4/4 with four 4-measure sections (A, B, C, D). Your assigned cabasa part plays steady quarter notes in Sections A and C, rests completely during Section B (Bars 5–8), and plays half notes in Section D (Bars 13–16). Which checklist keeps your part accurate from Bar 1 to Bar 16?",
      choices: [
        "Play quarter notes nonstop from Bar 1 through Bar 16 so you never have to count rests.",
        "Copy the conga drum player's solos during Bars 5–8 so your hands stay busy.",
        "Track each four-bar section landmark—playing quarters in Bars 1–4, counting four silent bars in Bars 5–8, returning on quarters at Bar 9, and shifting to half notes at Bar 13.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Maya reviews a recording of her three-part percussion group's 16-measure rehearsal. She notices Part 3 entered accurately at Bar 5, protected its Beat 3 rest against the claves' Beat 3 attack across Bars 5–12, and landed together with Parts 1 and 2 on the Bar 16 cadence. Why does Maya's evidence confirm independent part control?",
      choices: [
        "It shows Part 3 played the exact same rhythm as Part 1 and Part 2 for all sixteen measures.",
        "It verifies Part 3 preserved its own entry points, rests, and written durations for the full 16-measure form alongside two contrasting parts.",
        "It shows Part 3 changed tempo every four bars to stay ahead of the claves.",
      ],
      correct: 1,
      rubric: {
        what: "tracking measure rests, landmarks, and written durations for one independent layer across a 16-measure three-part percussion score",
        notYet:
          "Loses measure placement during rests or abandons assigned durations to copy one of the other two percussion parts.",
        partly:
          "Tracks the assigned rhythm across one 4-measure section and needs landmark cues to maintain independence across all 16 measures.",
        yes: "Accurately counts rests, tracks 4-bar landmarks, and evaluates independent entries and durations across a 16-measure three-part score (live percussion/trigger mastery observed via rubric).",
      },
    },
  },

  "aivo.music.4.italian-tempo-terms": {
    materials:
      "four Italian tempo cards (largo, andante, allegro, presto), relative continuum strip, learner-controlled metronome/playback slider, and adapted movement props",
    stimulus:
      "Relative Italian Tempo Continuum (Broadest/Slowest → Briskest)\n• largo   — very slow, broad, and stately\n• andante — moderate, unhurried walking pace\n• allegro — lively, bright, and brisk\n• presto  — very brisk and energetic\nAccessibility Note: Italian tempo marks express relative musical motion adapted to comfortable seated/standing movement or learner-controlled playback—never a fixed physical speed test.",
    teach:
      "Italian tempo markings communicate the overall pulse feel of a piece along a relative continuum from very slow and broad to very brisk and energetic. Four essential Grade 4 terms step cleanly upward in order: 'largo' (very slow and broad), 'andante' (steady walking pace), 'allegro' (lively and brisk), and 'presto' (very brisk and energetic). Notice that tempo markings describe relative relationships rather than one rigid universal BPM number—a comfortable classroom 'allegro' is unmistakably brisker than your classroom 'andante' and calmer than your 'presto', whether demonstrated through seated arm sweeps, baton motion, or learner-controlled playback.",
    guided: {
      prompt:
        "Use the Relative Italian Tempo Continuum. Which list orders all four Italian tempo terms accurately from slowest/broadest to briskest?",
      choices: [
        "andante, largo, allegro, presto",
        "largo, andante, allegro, presto",
        "largo, allegro, andante, presto",
      ],
      correct: 1,
      hint: "Start with the broadest, slowest word (largo), step to the walking pace (andante), then move to lively and very brisk.",
    },
    practice: {
      prompt:
        "A suite for string orchestra opens with a stately Movement 1 marked 'largo' and transitions into a cheerful, lively Movement 2 marked 'allegro'. How does the relative pulse change between Movement 1 and Movement 2?",
      choices: [
        "The pulse shifts from very slow and broad to lively and brisk.",
        "The pulse slows down dramatically until Movement 2 nearly stops.",
        "The pulse stays completely unchanged because largo and allegro only describe loudness.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Italian tempo term to the relative musical motion description that fits it accurately.",
      pairs: [
        ["largo", "Very slow, broad, and expansive pulse"],
        ["andante", "Easy, steady walking-pace pulse"],
        ["allegro", "Lively, bright, and brisk pulse"],
        ["presto", "Very brisk and energetic pulse"],
      ],
    },
    check: {
      prompt:
        "A student demonstrates four distinct tempos using a digital playback tempo slider—starting broad and unhurried for 'largo', stepping to an easy walking pulse for 'andante', lifting to a lively bounce for 'allegro', and choosing a crisp energetic setting for 'presto'. A classmate insists 'allegro' is invalid unless the metronome reads exactly 132 BPM. Which response is musically accurate?",
      choices: [
        "Agree, because every Italian word stands for one single locked BPM number worldwide.",
        "Agree, because digital sliders cannot demonstrate tempo terms.",
        "Clarify that Italian tempo terms indicate relative musical pacing ranges adapted to the piece and performers, not one rigid BPM cutoff.",
      ],
      correct: 2,
    },
    reteach:
      "Connect each Italian tempo word to an everyday feeling of motion you can picture or tap comfortably at your desk: 'largo' glides like a giant ocean cruise ship turning broadly across calm water; 'andante' strolls at a relaxed neighborhood walking pace; 'allegro' bounces with lively daytime energy; and 'presto' darts like a crisp breeze sweeping leaves across a courtyard. Say the four words in ladder order—largo, andante, allegro, presto—and remember they tell you how brisk the pulse moves, never how loud the music plays.",
    transfer: {
      setting: "setting playback tempos for a four-scene animation",
      prompt:
        "For a student stop-motion film with four scenes—(1) a glacier drifting slowly, (2) a hiker strolling a trail, (3) dolphins leaping playfully, and (4) hummingbirds darting between flowers—which ordered sequence of Italian tempo cards matches Scenes 1 through 4?",
      choices: [
        "presto → allegro → andante → largo",
        "andante → largo → presto → allegro",
        "largo → andante → allegro → presto",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a seated movement-and-playback check, Jordan pairs 'andante' with a steady walking sway and 'allegro' with a brisker lively pulse, clearly separating all four relative levels from largo to presto while keeping movement comfortable. Why does Jordan's demonstration meet the musical standard?",
      choices: [
        "Jordan clearly differentiated the four relative tempo relationships accurately while using comfortable, accessible pacing rather than an arbitrary speed threshold.",
        "Jordan proved that seated movement cannot represent allegro or presto.",
        "Jordan demonstrated that Italian tempo words measure loud and soft dynamics.",
      ],
      correct: 0,
      rubric: {
        what: "ordering largo, andante, allegro, and presto accurately and relating them to distinct relative musical tempos",
        notYet:
          "Confuses tempo terms with dynamic levels or swaps slower terms (largo/andante) with brisker terms (allegro/presto).",
        partly:
          "Orders the outer terms (largo and presto) accurately and needs one cue to place andante and allegro in exact relative order.",
        yes: "Accurately orders and describes all four relative tempo terms without imposing fixed speed thresholds (live adapted movement or playback demonstration observed via rubric).",
      },
    },
  },

  "aivo.music.4.major-versus-minor": {
    materials:
      "parallel major/minor keyboard strips (C major vs. C minor, G major vs. G minor), 'Major' and 'Minor' mode cards, pitched resonator bars with E♭/B♭, and AAC mode symbols",
    stimulus:
      "Parallel Mode Comparison on Tonic C (First Five Scale Degrees)\n• C Major: C – D – E – F – G   → Tonic (C) to 3rd degree (E) spans a major third (4 half steps).\n• C Minor: C – D – E♭ – F – G  → Tonic (C) to 3rd degree (E♭) spans a minor third (3 half steps, lowered 3rd).\nMusical Accuracy Note: Mode is defined by pitch and interval relationships—never by oversimplified 'happy' versus 'sad' stereotypes.",
    teach:
      "Major and minor are two distinct tonal settings built around the exact same home tone (tonic), distinguished by their scale interval pattern—most audibly by the third scale degree above tonic. Compare the first five notes on C: C major uses E natural (four half steps above C, a major third), while C minor lowers that third degree by one half step to E♭ (three half steps above C, a minor third). Avoid relying on 'major equals happy, minor equals sad' stereotypes: celebratory folk dances around the world thrive in minor modes, while solemn memorials often use major modes. Listening closely to the interval from tonic to the third degree lets you classify major and minor accurately with cards or AAC.",
    guided: {
      prompt:
        "Inspect the Parallel Mode Comparison on Tonic C. Which exact pitch change transforms the five-note pattern C–D–E–F–G from C major into C minor?",
      choices: [
        "Raising the fifth note from G up to A while keeping E natural unchanged.",
        "Slowing the tempo down to largo while keeping the exact same notes C–D–E–F–G.",
        "Lowering the third degree by one half step from E natural to E♭, shrinking tonic-to-3rd from 4 half steps to 3 half steps.",
      ],
      correct: 2,
      hint: "Compare every pitch letter in the C Major line directly against the C Minor line to spot which single scale degree changed.",
    },
    practice: {
      prompt:
        "A classroom recording plays a lively, energetic dance melody built on G–A–B♭–C–D–B♭–G with tonic G clearly established. A student insists it must be in G major because the tempo is brisk and joyful. How should you classify the mode?",
      choices: [
        "G major, because energetic dance music cannot be written in minor modes.",
        "G minor, because the lowered third degree (B♭, three half steps above tonic G) defines minor mode regardless of tempo or mood.",
        "Neither major nor minor, because the melody only uses five notes.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each five-note pitch pattern (with its stated tonic) to either Major Mode or Minor Mode.",
      pairs: [
        ["Tonic C: C – D – E – F – G (major 3rd C–E)", "Major mode"],
        ["Tonic C: C – D – E♭ – F – G (minor 3rd C–E♭)", "Minor mode"],
        ["Tonic G: G – A – B – C – D (major 3rd G–B)", "Major mode"],
        ["Tonic A: A – B – C – D – E (minor 3rd A–C)", "Minor mode"],
      ],
    },
    check: {
      prompt:
        "On a classroom keyboard, Sofia builds an A minor five-note melody: A – B – C – D – E. She wants to hear the parallel A major version starting on the exact same tonic A. Which single key must she raise by one half step?",
      choices: [
        "Raise A to B♭ so the melody starts higher.",
        "Lower E to E♭ while keeping C natural.",
        "Raise the third degree from C natural up one half step to C# (producing A–B–C#–D–E).",
      ],
      correct: 2,
    },
    reteach:
      "When deciding whether a clear melody is major or minor, ignore tempo, loudness, and mood guesses—aim your ears directly at Note 3 above the home tone! Count half steps on a keyboard from tonic to Note 3: four half steps (like C up to E, or G up to B) creates the wider major third of major mode; three half steps (like C up to E♭, or A up to C) creates the closer minor third of minor mode. Replaying two versions back to back on the same home tone makes that lowered third pop out right away.",
    transfer: {
      setting: "sorting concert listening cards by tonal mode",
      prompt:
        "During a listening unit, you hear a calm, reflective lullaby in F major (F–G–A–B♭–C, using major third F–A) followed by a spirited folk march in D minor (D–E–F–G–A, using minor third D–F). Which mode pairing is accurate?",
      choices: [
        "The lullaby is Major (major third F–A) and the spirited march is Minor (minor third D–F).",
        "The lullaby must be Minor because it is calm, and the march must be Major because it is spirited.",
        "Both pieces are Minor because neither piece includes loud percussion.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a mode check on tonic D, Mateo hears D–E–F–G–A–F–D and taps his 'Minor' AAC card, explaining that F sits three half steps above D (a lowered third compared to D major's F#). Why is Mateo's reasoning exemplary?",
      choices: [
        "Because Mateo judged the mode purely by guessing how sad the melody felt.",
        "Because Mateo anchored his classification to the tonic-to-third interval relationship (D to F vs. D to F#) rather than mood stereotypes.",
        "Because every melody starting on D is automatically minor.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing major and minor tonal settings by interval and scale-degree structure (especially the third degree) without relying on mood stereotypes",
        notYet:
          "Guesses major or minor from tempo or happy/sad stereotypes without referencing the lowered third or pitch relationships.",
        partly:
          "Identifies clear C major vs. C minor patterns accurately and needs a keyboard or scale cue to explain the lowered third on another tonic.",
        yes: "Accurately classifies major and minor examples via cards or AAC using interval/third-degree evidence without emotional stereotypes (live production observed via rubric).",
      },
    },
  },

  "aivo.music.4.melodic-ostinato-part": {
    materials:
      "alto xylophones and glockenspiels, layered two-staff F-major score strips, color-coded ostinato bar tags, and accessible pitched event triggers",
    stimulus:
      "Layered Class Score (4/4 Meter, Key of F Major)\n• Class Song Melody (4-bar folk tune): Moves across F, G, A, C, and D with lyrical contour.\n• Melodic Ostinato Part (Alto Xylophone — 2-bar repeating pitched motif):\n    Bar 1: F(1) – A(1) – C(2)   |   Bar 2: A(1) – G(1) – F(2)\n  Repeats continuously in exact pitch order and rhythm underneath the entire song.",
    teach:
      "A melodic ostinato takes the repeating stability of a rhythmic ostinato and adds a fixed sequence of pitches—a short mini-melody looping steadily beneath a contrasting main song. Unlike a plain chord bordun (which stays on two open-fifth foundation notes) or an unpitched drum ostinato, a melodic ostinato keeps BOTH its exact pitch order (such as F–A–C, A–G–F in our F-major score) AND its exact rhythm unchanged every time it cycles. Performing this partner layer on voice, barred xylophone, or accessible pitched event triggers means locking onto your own repeating loop and pulse while letting the class melody soar freely above you.",
    guided: {
      prompt:
        "Check the Layered Class Score in F Major. What distinguishes the Alto Xylophone's part as a MELODIC ostinato rather than a purely rhythmic ostinato or a plain two-note bordun?",
      choices: [
        "It repeats a specific multi-note pitched tune (F–A–C, A–G–F) in exact note order and rhythm underneath the class song.",
        "It uses only unpitched hand claps and woodblocks with no definite pitches.",
        "It copies every note of the 4-bar class song melody in exact unison.",
      ],
      correct: 0,
      hint: "Look closely at the Alto Xylophone line: does it repeat fixed pitches in a short tune, unpitched taps, or only two drone notes?",
    },
    practice: {
      prompt:
        "During an 8-measure performance of the F-major song above, how many complete times does the 2-bar melodic ostinato ('F–A–C | A–G–F') cycle from Bar 1 through Bar 8, and what happens if the xylophone flips Bar 2 to 'F–G–A' halfway through?",
      choices: [
        "It cycles 8 complete times, and flipping Bar 2 is required on every repeat.",
        "It cycles 2 complete times, and ostinatos should change pitches every measure.",
        "It cycles 4 complete times (8 ÷ 2 = 4), and reversing the pitch order breaks the ostinato's consistent note sequence.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each layered accompaniment part beneath a C-major class song to its exact musical texture category.",
      pairs: [
        ["Glockenspiel repeats 'C(1)–E(1)–G(1)–E(1)' continuously while singers perform a separate tune", "Melodic ostinato"],
        ["Hand drum repeats 'ta, ti-ti, ta, rest' on unpitched skin", "Rhythmic ostinato"],
        ["Bass metallophone strikes C and G together steadily on Beats 1 and 3", "Chord bordun"],
        ["Recorder doubles the exact singer melody note for note", "Unison doubling"],
      ],
    },
    check: {
      prompt:
        "In a G-major class song, Hannah operates a four-pad accessible pitched trigger mapped to G, B, D, and A to repeat the 1-bar melodic ostinato 'G(1) – B(1) – D(1) – A(1)'. Halfway through Verse 2, the singers hold a long high E, and Hannah wonders whether she should hunt for an E button to match them. What should she do?",
      choices: [
        "Stop triggering altogether until the singers drop back down to G.",
        "Stay steadily on her four-note loop G–B–D–A in exact order and pulse while the melody floats above it.",
        "Switch her pattern to repeat high E four times to mirror the singers.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a melodic ostinato like a glowing little carousel tune turning steadily at the base of a musical fountain while the main song arches and dances overhead. Two rules keep your carousel turning cleanly: keep the exact order of pitches (do not scramble your note sequence or chase the singers' high notes) and keep every note's written duration aligned with the shared steady pulse. Rehearsing your short 1- or 2-bar pitched loop solo until it feels automatic lets you hold it calmly once the class melody enters.",
    transfer: {
      setting: "layering a vocal/barred accompaniment for a folk song",
      prompt:
        "For an autumn concert piece in C major (4/4), Group 1 sings a flowing 8-bar melody while Group 2 sings and plays a repeating 1-bar pitched ostinato: 'C(1) – D(1) – E(1) – G(1)'. Which rehearsal check confirms Group 2 is preserving its melodic ostinato?",
      choices: [
        "Group 2 improvises new pitches in Bars 3, 5, and 7 so no two measures sound alike.",
        "Group 2 repeats C–D–E–G cleanly on Beats 1–2–3–4 across all eight measures at the agreed tempo without drifting onto Group 1's tune.",
        "Group 2 waits until Group 1 finishes singing all eight bars before playing C–D–E–G once.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "While accompanying a class song with a 2-bar melodic ostinato ('C–G–A–G | E–D–C–rest'), Sam plays the right rhythm on Beats 1–4 every time, yet swaps Bar 1's pitches to 'C–E–F–G' whenever the class song reaches its chorus. Why does Sam's part need adjustment?",
      choices: [
        "Because melodic ostinatos are not allowed to include rests on Beat 4.",
        "Because a 2-bar loop can only be played on unpitched percussion.",
        "Because a melodic ostinato requires preserving both its assigned pitch order and its pulse consistently against the class melody.",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing a melodic ostinato from other textures and verifying consistent pitch order and steady pulse underneath a contrasting song",
        notYet:
          "Confuses a melodic ostinato with unison doubling or alters the assigned pitch sequence to chase the main melody.",
        partly:
          "Identifies the repeating pitched motif accurately and needs a cue to count full cycles or preserve pitch order during contrasting melody phrases.",
        yes: "Distinguishes melodic ostinato from rhythmic ostinato and bordun accurately and verifies exact pitch order and pulse alignment against a song (live realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.partner-songs": {
    materials:
      "paired two-line partner-song alignment charts, color-coded lyric/melody strips, chord-progression grid, and accessible pitched triggers",
    stimulus:
      "Compatible Partner-Song Alignment Chart (Key: G Major, Meter: 4/4, Length: 8 Measures)\nShared Harmonic Frame: Bars 1–4 = Chord I (G) | Bars 5–6 = Chord V7 (D7) | Bars 7–8 = Chord I (G)\n• Partner Song 1 (Blue): Complete independent 8-bar folk melody A (e.g., 'This Train'-style line).\n• Partner Song 2 (Gold): Complete DIFFERENT 8-bar folk melody B (e.g., 'Swing Low'-style line).\nPlanned Meeting Points: Both groups align on Bar 1 opening, Bar 5 chord shift, and Bar 8 final cadence.",
    teach:
      "Partner songs create vivid two-part harmony by performing TWO DIFFERENT complete melodies at the exact same time! Unlike a round—where two groups stagger entrances on ONE identical tune—partner songs start together with two separate songs that were carefully paired because they share the same key, meter, measure length, and underlying chord progression. In our Alignment Chart, both Song 1 and Song 2 span eight measures in G major (4/4) and shift from Chord I to Chord V7 right at Bar 5 before landing home together at Bar 8. Tracking planned phrase meeting points at Bar 5 and Bar 8 lets each singer or accessible-instrument player stay firmly on their own tune without crossing over.",
    guided: {
      prompt:
        "Use the Compatible Partner-Song Alignment Chart. What structural features allow Song 1 and Song 2—two completely different melodies—to sound harmonious when performed at the same time?",
      choices: [
        "Song 1 is in 3/4 time in C major while Song 2 is in 4/4 time in G major.",
        "Both melodies share the same key (G major), meter (4/4), 8-measure length, and matching chord progression (I → V7 → I).",
        "Both groups sing the exact same single melody starting two measures apart.",
      ],
      correct: 1,
      hint: "Check the top two lines of the chart for what Song 1 and Song 2 have in common.",
    },
    practice: {
      prompt:
        "A student compares a round (like 'Row, Row, Row Your Boat') with a partner-song pair (like 'Bow Belinda' paired with 'Skip to My Lou'). Which statement accurately contrasts the two musical forms?",
      choices: [
        "Both forms always use two completely different songs starting on Bar 1.",
        "A round uses different songs in different keys, while partner songs use one song sung in unison.",
        "A round layers ONE melody with staggered entries, whereas partner songs layer TWO distinct compatible melodies simultaneously.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each ensemble feature or classroom practice cue to Partner Songs or to another musical texture.",
      pairs: [
        ["Two separate complete songs sharing one key, meter, and chord progression performed together", "Partner songs"],
        ["One single melody performed by two groups starting two bars apart", "Round (canon)"],
        ["Checking that Group 1 and Group 2 both arrive cleanly at Bar 5 and Bar 8 together", "Planned phrase meeting points"],
        ["Group 2 sliding off Song B's lyrics onto Song A's melody halfway through Bar 3", "Crossing onto partner's part"],
      ],
    },
    check: {
      prompt:
        "During rehearsal of an 8-measure partner-song pair, Group 1 (Song A) finishes Bar 8 cleanly while Group 2 (Song B) is still back in Bar 7 because Group 2 paused to take an extra long breath at Bar 4. Which ensemble habit prevents this misalignment next run?",
      choices: [
        "Keep a shared steady pulse and verify that both groups hit the planned Bar 5 chord-shift landmark together.",
        "Have Group 1 stop singing after Bar 4 and listen silently to Group 2.",
        "Remove the steady beat so each song moves at its own unrelated tempo.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine two cyclists riding side by side along parallel bike paths toward the exact same park finish line. Each path curves through its own unique scenery (two different melodies!), yet both paths are the exact same length (8 measures), share the exact same steady pace (same meter and tempo), and cross the same landmark bridge together halfway through (Bar 5 chord shift). Keep your eyes on your own lyric/melody strip, feel the shared pulse, and celebrate crossing those planned meeting points side by side!",
    transfer: {
      setting: "selecting compatible songs for a winter concert duet",
      prompt:
        "Fourth graders want to pair two songs as partner songs for a concert. Song X is 8 measures long in C major (4/4) with chords I–I–V7–I. Candidate 1 is 8 measures in C major (4/4) with chords I–I–V7–I. Candidate 2 is 12 measures in F major (3/4) with minor chords. Which choice works as a compatible partner for Song X?",
      choices: [
        "Candidate 2, because contrasting meters and keys blend smoothly in partner songs.",
        "Neither candidate, because partner songs must always share identical lyrics.",
        "Candidate 1, because it matches Song X's key, 4/4 meter, 8-bar length, and I–I–V7–I chord structure.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a partner-song run of 'One Bottle of Pop' paired with 'Fish and Chips and Vinegar', Group B stays accurately on its own melody using voice and accessible bell chimes, aligning with Group A at the Bar 5 turn and Bar 8 finish. What proves Group B demonstrated partner-song mastery?",
      choices: [
        "Group B held its own distinct melody line without switching to Group A's tune and aligned cleanly at the planned phrase meeting points.",
        "Group B abandoned its melody in Bar 5 to double Group A in unison.",
        "Group B started two bars later than Group A using Group A's exact words.",
      ],
      correct: 0,
      rubric: {
        what: "explaining compatibility requirements for partner songs and monitoring independent alignment at planned meeting points",
        notYet:
          "Confuses partner songs with a staggered round or selects incompatible tunes with mismatched keys, meters, or chord plans.",
        partly:
          "Explains that partner songs combine two different melodies and needs a cue to verify matching key/meter/chord structure or phrase meeting points.",
        yes: "Accurately distinguishes partner songs from rounds, verifies key/meter/chord compatibility, and tracks planned meeting points (live vocal/instrumental independence observed via rubric).",
      },
    },
  },

  "aivo.music.4.perform-accents": {
    materials:
      "articulation strip cards (accent >, sforzando sfz), steady metronome/visual beat bar, classroom percussion/keyboards, and volume-controlled expression pads",
    stimulus:
      "Articulation & Emphasis Score Strip (4/4 Meter — Steady mf Pulse Throughout)\n  Beat 1: Quarter note with Accent ( > )       → crisp, focused weight at the note's start\n  Beat 2: Unmarked quarter note                → returns immediately to steady mf\n  Beat 3: Quarter note with Sforzando ( sfz )  → sudden strong emphasis on this single note\n  Beat 4: Unmarked quarter note                → returns immediately to steady mf\nPulse Rule: Onset spacing between Beats 1, 2, 3, and 4 stays strictly even—never rushed!",
    teach:
      "Expressive accents make selected notes pop cleanly out of a musical line without ever disturbing the steady beat. An accent mark ('>') signals crisp extra emphasis right at the start of one marked note, while a sforzando ('sfz') signals a sudden, strong punch of emphasis on one marked note or chord before dropping immediately back to the surrounding dynamic level. Two golden rules protect great accent playing on drums, melodic instruments, or accessible intensity controllers: keep emphasized notes inside a comfortable, non-harsh volume limit, and NEVER rush into the next beat right after an accented attack!",
    guided: {
      prompt:
        "Inspect the Articulation & Emphasis Score Strip. After performing the sudden strong 'sfz' on Beat 3, what should happen on Beat 4?",
      choices: [
        "Play Beat 4 even louder at ff and enter early before the pulse arrives.",
        "Skip Beat 4 completely because a sforzando takes up two full beats.",
        "Wait for the exact steady Beat 4 pulse and play Beat 4 normally back at the unmarked mf level.",
      ],
      correct: 2,
      hint: "Look at Beat 4's label and the Pulse Rule at the bottom of the strip.",
    },
    practice: {
      prompt:
        "During rehearsal of a march with accents (>) marked on Beats 1 and 4 of Measure 2, a snare drummer strikes Beat 1 with extra energy—and accidentally rushes Beats 2 and 3 faster than the conductor's beat. Which adjustment solves the problem?",
      choices: [
        "Separate dynamic emphasis from tempo by keeping the exact onset spacing aligned to the steady pulse while accenting only Beats 1 and 4.",
        "Remove every accent mark from Measure 2 so the entire bar sounds flat.",
        "Play every single beat in Measure 2 at maximum volume so no beat stands out.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each expressive marking or performance habit to its accurate musical meaning.",
      pairs: [
        ["Accent mark ( > ) placed over one quarter note", "Focused extra stress at that single note's attack"],
        ["Sforzando ( sfz ) placed under a single chord", "Sudden strong emphasis, then immediate return to baseline dynamic"],
        ["Keeping Beat 1–2–3–4 timing identical when emphasizing Beat 3", "Preserving steady pulse spacing"],
        ["Raising volume to ff for the entire rest of the piece after one sfz", "Misreading a single-note emphasis mark"],
      ],
    },
    check: {
      prompt:
        "In Haydn's famous 'Surprise' Symphony (2nd movement), the strings play softly (p/pp) through a gentle theme before striking one sudden loud chord (ff/sfz) on a single beat, then immediately continuing softly. Why does that single sudden chord create musical surprise?",
      choices: [
        "Because the orchestra doubles its tempo permanently for the rest of the movement.",
        "Because the sudden emphasis contrasts sharply against the surrounding soft texture while the steady pulse keeps moving calmly.",
        "Because every note after the surprise chord is also played at maximum ff.",
      ],
      correct: 1,
    },
    reteach:
      "Think of speaking the sentence 'I found MY blue notebook'—you give the word 'MY' crisp extra voice weight without speeding up the rest of the sentence or shouting 'blue notebook'! Musical accents ('>') and sforzandos ('sfz') work the exact same way. Keep your steady beat ticking evenly like footsteps on a paved walk, lean cleanly onto the marked note with controlled, comfortable strength (via mallet weight or accessible intensity button), and step right back onto your steady mf dynamic on the very next beat.",
    transfer: {
      setting: "performing an accented percussion ostinato in ensemble",
      prompt:
        "Your ensemble performs a 4/4 conga pattern where every measure uses four steady quarter notes at mp, with a single accent (>) marked on Beat 2 (creating a lively backbeat). How should a student using an accessible two-level velocity pad realize each measure?",
      choices: [
        "Trigger the soft mp pad on Beats 1, 3, and 4 and the crisp accented pad strictly on Beat 2 while keeping all four beat gaps strictly equal.",
        "Trigger the accented pad on all four beats so every note sounds identical.",
        "Trigger Beat 2 early and stretch Beat 3 longer to highlight the accent.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a four-bar accent playback check, Kai triggers 'sfz' loudly on Bar 2 Beat 1 while keeping the metronome alignment exact, immediately drops back to mf on Beat 2, and keeps peak loudness comfortable for the room. Which evaluation matches Kai's work?",
      choices: [
        "Kai rushed the beat spacing because he returned to mf too soon on Beat 2.",
        "Kai needed to hold the sforzando loudness across all of Bars 2, 3, and 4.",
        "Kai accurately separated single-note sforzando emphasis from tempo, preserving onset spacing, immediate dynamic release, and comfortable volume limits.",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing accents (>) and sforzandos (sfz) as single-note emphasis marks that preserve steady beat spacing and comfortable volume limits",
        notYet:
          "Rushes the tempo on accented beats or keeps unmarked surrounding notes just as loud as the marked accent or sforzando.",
        partly:
          "Identifies accented or sfz notes accurately and needs a pulse cue to return promptly to the baseline dynamic without rushing.",
        yes: "Accurately distinguishes accent and sfz markings, maintains even onset spacing, and balances single-note emphasis within comfortable volume limits (live realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.read-treble-melodies": {
    materials:
      "one-octave treble melody score cards (C4–C5 and E4–E5), barred instruments or keyboards, score-to-playback notation apps, and visual pitch/rhythm checklists",
    stimulus:
      "One-Octave Treble Melody Excerpt (Meter: 4/4, Range: C4 to C5)\n• Bar 1: C4 (ledger line below, quarter) – E4 (Line 1, quarter) – G4 (Line 2, half note)\n• Bar 2: A4 (Space 2, quarter) – G4 (Line 2, quarter) – F4 (Space 1, quarter) – E4 (Line 1, quarter)\n• Bar 3: D4 (space below Line 1, half note) – G4 (Line 2, half note)\n• Bar 4: C5 (Space 3, whole note — 4 full beats)",
    teach:
      "Reading a complete treble-staff melody across a full octave combines two skills simultaneously: decoding exact letter pitches from lines and spaces AND reading exact rhythmic durations across every measure. In our C4–C5 excerpt, your eyes scan Bar 1 to see both an upward arpeggio (C4–E4–G4) AND its rhythm (quarter, quarter, half note = 4 beats), followed by a smooth stepwise descent in Bar 2 (A4–G4–F4–E4) and a leap up to Space 3 (C5) held for four beats in Bar 4. Whether you sing, play a barred instrument or keyboard, or enter notes into an accessible playback app, auditing your sound directly against the written score catches both pitch slips and duration slips.",
    guided: {
      prompt:
        "Inspect Bar 2 and Bar 4 of the One-Octave Treble Melody Excerpt. What are the exact letter pitches and durations printed in Bar 2, and how long does the closing C5 in Bar 4 last?",
      choices: [
        "Bar 2 reads A4–G4–F4–E4 as four quarter notes (4 beats), and Bar 4 holds C5 (Space 3) as a whole note for 4 beats.",
        "Bar 2 reads G4–F4–E4–D4 as four half notes, and Bar 4 holds C4 for 1 beat.",
        "Bar 2 reads A4–B4–C5–D5 rising upward, and Bar 4 holds E5 for 2 beats.",
      ],
      correct: 0,
      hint: "Read Bar 2 from left to right (Space 2, Line 2, Space 1, Line 1) and check the note value named in Bar 4.",
    },
    practice: {
      prompt:
        "A treble-staff melody within the E4–E5 octave prints Bar 1 in 4/4 as: Line 1 (half note) – Line 2 (quarter note) – Line 3 (quarter note), and Bar 2 as: Space 4 (half note) – Line 4 (half note). Which exact pitch-and-duration decoding matches Bars 1 and 2?",
      choices: [
        "Bar 1: F4(2) – A4(1) – C5(1)  |  Bar 2: F5(2) – E5(2)",
        "Bar 1: E4(2) – G4(1) – B4(1)  |  Bar 2: E5(2) – D5(2)",
        "Bar 1: E4(1) – F4(1) – G4(2)  |  Bar 2: C5(2) – B4(2)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each written treble-staff note-and-rhythm clue to its exact pitch name and beat duration in 4/4 meter.",
      pairs: [
        ["Open notehead with no stem sitting in Space 3", "C5 held for 4 beats (whole note)"],
        ["Open notehead with stem sitting on Line 2", "G4 held for 2 beats (half note)"],
        ["Filled notehead with stem sitting on ledger line below staff", "C4 held for 1 beat (quarter note)"],
        ["Filled notehead with stem sitting in Space 4", "E5 held for 1 beat (quarter note)"],
      ],
    },
    check: {
      prompt:
        "After reading Bar 1 of the stimulus excerpt (C4 quarter, E4 quarter, G4 half) into a classroom notation playback app, Noah listens back and hears three equal one-beat notes followed by one beat of silence. Which score-checking diagnosis identifies the exact error?",
      choices: [
        "He entered the wrong key signature in Bar 4.",
        "He entered Line 1 as F4 instead of E4.",
        "He entered G4 as a one-beat quarter note instead of a two-beat half note, leaving Beat 4 silent.",
      ],
      correct: 2,
    },
    reteach:
      "When reading a brand-new treble melody spanning a full octave, give your brain a calm two-pass pre-scan before making a sound! Pass 1 (Rhythm Scan): clap or count the written durations bar by bar ('ta, ta, ta-a | ta, ta, ta, ta') so the beat frame is rock solid. Pass 2 (Pitch Scan): trace the starting landmark note (like Middle C on its ledger line or G on Line 2) and spot every step, skip, and high/low anchor across the octave. Combining both passes—then auditing your realization against the score—makes full-octave sight reading clear and manageable.",
    transfer: {
      setting: "decoding a recorder melody for a partner duet",
      prompt:
        "Your duet partner hands you a two-measure 4/4 treble melody card spanning G4 to E5: Bar 1 has G4 (Line 2, quarter), A4 (Space 2, quarter), B4 (Line 3, half); Bar 2 has D5 (Line 4, quarter), C5 (Space 3, quarter), B4 (Line 3, half). What melodic contour do you expect to hear when you play or trigger Bar 2?",
      choices: [
        "A leaping climb from low C4 up to high F5.",
        "A smooth stepwise descent from D5 down through C5 settling onto a two-beat B4.",
        "Four identical repeated notes on G4.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Priya decodes a four-measure treble melody spanning C4–C5, enters it into her accessible playback keyboard, and checks every measure against the printed score. In Bar 3 (written: Space 1 half note, Line 2 half note), she plays F4 for two beats and G4 for two beats. Did Priya decode Bar 3 accurately?",
      choices: [
        "Yes—Space 1 is F4 and Line 2 is G4, and two half notes total 4 beats cleanly in 4/4.",
        "No—Space 1 is E4 and Line 2 is A4, so both pitches need to shift.",
        "No—two half notes add up to only 2 beats in 4/4 meter.",
      ],
      correct: 0,
      rubric: {
        what: "decoding both treble-staff pitch names across a full octave and written rhythm durations together, then checking realization against the score",
        notYet:
          "Decodes pitches without tracking rhythm durations, or confuses upper/lower octave staff positions.",
        partly:
          "Reads lower-staff pitches and quarter/half rhythms accurately and needs a landmark cue for Space 3/Line 4/Space 4 notes or auditing playback.",
        yes: "Accurately combines one-octave treble pitch reading with exact rhythmic durations and verifies output against the written score (live vocal/instrumental realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.rhythm-dictation": {
    materials:
      "four-beat dictation strips with [1][2][3][4] beat boxes, standard notation tiles (quarter, pair of eighths, half, quarter rest, four sixteenths), replay audio calls, and digital notation pads",
    stimulus:
      "Four-Beat Rhythm Dictation Protocol (4/4 Meter — Beat Boxes: [1] [2] [3] [4])\n• Hearing 1 — Beat & Silence Check: Tap steady 1–2–3–4 and mark any completely silent beat box (quarter rest) or sound that stretches across two boxes (half note).\n• Hearing 2 — Subdivision Count: Count how many sounds land inside each active beat box (1 sound = quarter; 2 even sounds = pair of eighths; 4 even sounds = four sixteenths).\n• Hearing 3 — Standard Notation & Audit: Write standard rhythm symbols summing to exactly 4 beats and clap back against the call.",
    teach:
      "Rhythm dictation translates a heard rhythm into standard written notation that any other musician can read back accurately. Instead of trying to memorize a whole four-beat call in one frantic flash, use four labeled beat boxes ([1] [2] [3] [4]) across three calm hearings. Check three concrete questions in order: Where does each sound start? Where does sound stop for a rest? And how much pulse space—one beat, two beats, half a beat, or a quarter of a beat—does each event occupy? Always sum your finished symbols to verify they total exactly 4 beats in 4/4 meter.",
    guided: {
      prompt:
        "Follow the Four-Beat Rhythm Dictation Protocol. On a four-beat call in 4/4, Beat 1 has one sound, Beat 2 has two even sounds, Beat 3 is completely silent, and Beat 4 has one sound. Which standard notation strip records this call accurately?",
      choices: [
        "Half note – quarter note – quarter rest (beats: 2 + 1 + 1)",
        "Quarter note – two eighth notes – quarter rest – quarter note (beats: 1 + 1 + 1 + 1)",
        "Two eighth notes – quarter note – two eighth notes – quarter rest (beats: 1 + 1 + 1 + 1)",
      ],
      correct: 1,
      hint: "Match each beat box [1] [2] [3] [4] in exact order: 1 sound, 2 even sounds, silence, 1 sound.",
    },
    practice: {
      prompt:
        "During Hearing 1 of a four-beat dictation call, you notice one long tone starts right on Beat 1 and rings continuously through Beat 2 without re-attacking, followed by four even quick sounds on Beat 3 and one sound on Beat 4. Which written rhythm represents this four-beat call?",
      choices: [
        "Half note (Beats 1–2) – four sixteenth notes (Beat 3) – quarter note (Beat 4).",
        "Quarter note (Beat 1) – quarter rest (Beat 2) – two eighth notes (Beat 3) – quarter note (Beat 4).",
        "Two eighth notes (Beat 1) – half note (Beats 2–3) – quarter rest (Beat 4).",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each heard beat-box observation during dictation to the standard rhythm symbol that records it accurately.",
      pairs: [
        ["One sound starting on Beat 1 and ringing smoothly all the way across Beat 2", "Half note (2 beats)"],
        ["Complete silence filling all of Beat 3 while the steady pulse continues", "Quarter rest (1 beat)"],
        ["Two evenly spaced sounds splitting Beat 2 cleanly in half", "Pair of beamed eighth notes (1 beat)"],
        ["Four evenly spaced quick sounds fitting inside Beat 4", "Four beamed sixteenth notes (1 beat)"],
      ],
    },
    check: {
      prompt:
        "A student hears a four-beat call ('ta, ti-ti, ta-a'—1 sound on Beat 1, 2 even sounds on Beat 2, and 1 sustained tone spanning Beats 3 and 4) and writes: 'quarter – two eighths – quarter – quarter.' What mistake appears in Beats 3 and 4 of the student's dictation?",
      choices: [
        "The student left out Beat 1 completely.",
        "The student wrote a quarter rest on Beat 2 instead of two eighths.",
        "The student wrote two separate one-beat quarter attacks on Beats 3 and 4 instead of one continuous two-beat half note.",
      ],
      correct: 2,
    },
    reteach:
      "Draw four roomy beat boxes on your slate—[1] [2] [3] [4]—before the call even starts! On Hearing 1, just mark X for a sound, a straight tie line (—) if a sound keeps ringing into the next box, or Z for a silent beat. On Hearing 2, count quick splits inside each active box (XX for two eighths, XXXX for four sixteenths). On Hearing 3, trade your box marks for neat standard note tiles and add the beat counts to verify 1 + 1 + 1 + 1 = 4 (or 2 + 1 + 1 = 4). Using replay freely makes dictation calm and accurate.",
    transfer: {
      setting: "capturing a teammate's invented drum call",
      prompt:
        "In band warm-up, your partner invents a four-beat call on a snare drum so the class can read it tomorrow: Beat 1 has two even taps, Beat 2 is silent, Beat 3 has two even taps, and Beat 4 has one firm tap. Which written strip lets another player read your partner's exact rhythm back?",
      choices: [
        "Two eighth notes – quarter rest – two eighth notes – quarter note.",
        "Quarter note – two eighth notes – quarter note – quarter rest.",
        "Half note – two eighth notes – quarter note.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After three hearings of a four-beat call (Beat 1 = two even sounds, Beat 2 = one sound, Beat 3 = one sound, Beat 4 = silence), Carlos builds 'two eighths – quarter – quarter – quarter rest' on his accessible notation pad and verifies it totals 4 beats on playback. Why is Carlos's dictation complete?",
      choices: [
        "Because every dictation strip must begin with a half note and end with four sixteenths.",
        "Because every sound onset, duration, and silent beat matches the four-beat call in standard notation summing to 4 beats.",
        "Because leaving Beat 4 blank without a rest symbol saves paper.",
      ],
      correct: 1,
      rubric: {
        what: "translating heard four-beat rhythm calls (sound onsets, sustained notes, subdivisions, and silences) into accurate standard notation totaling 4 beats",
        notYet:
          "Writes rhythm symbols that do not add up to four beats or omits rests and sustained two-beat durations.",
        partly:
          "Notates single-beat quarters and eighths accurately and needs a replay cue to distinguish a sustained half note from a quarter plus quarter rest.",
        yes: "Accurately translates heard sound starts, stops, subdivisions, and holds into standard four-beat notation and verifies alignment via clap-back or playback.",
      },
    },
  },

  "aivo.music.4.rondo-and-variations": {
    materials:
      "rondo (ABACA) and theme-and-variations (A, A1, A2, A3) listening cards, section-change pointer strips, sourced orchestral recordings, and AAC form labels",
    stimulus:
      "Large Musical Form Comparison Blueprints\n• Rondo Form (A – B – A – C – A or A – B – A – C – A – B – A):\n    The main opening refrain (A) keeps returning unchanged between brand-new contrasting episodes (B, C).\n• Theme and Variations (A – A1 – A2 – A3):\n    One opening theme (A) repeats continuously, transformed in each new section (A1, A2, A3) by altering a musical element—such as rhythm, accompaniment, mode, instrumentation, or register—while keeping recognizable traits of the original theme.",
    teach:
      "Two classic large forms in orchestral and keyboard music—Rondo and Theme and Variations—both rely on memorable musical return, yet they organize return in totally different ways. In Rondo form (ABACA or ABACABA), the opening refrain 'A' departs completely for a brand-new contrasting episode 'B', returns home to 'A', departs for another fresh episode 'C', and returns to 'A' again. In Theme and Variations (A, A1, A2, A3), the opening theme NEVER leaves for unrelated episodes; instead, it returns in every single section wearing a new musical costume—such as brisker sixteenth-note decoration, a shift from major to minor, or a new instrument family—while preserving recognizable traits like its chord plan or core contour.",
    guided: {
      prompt:
        "Use the Large Musical Form Comparison Blueprints. A listening map traces five sections: Section 1 plays a stately brass fanfare (A); Section 2 plays a completely new light flute dance (B); Section 3 brings back the brass fanfare (A); Section 4 introduces a lyrical cello melody (C); Section 5 brings back the brass fanfare (A). Which form is this piece?",
      choices: [
        "Theme and Variations (A – A1 – A2 – A3), because every section uses the brass fanfare melody.",
        "ABA Ternary form, because there are only three total sections.",
        "Rondo form (A – B – A – C – A), because the main refrain A returns between contrasting episodes B and C.",
      ],
      correct: 2,
      hint: "Look at the exact letter pattern formed by Sections 1 through 5: A – B – A – C – A.",
    },
    practice: {
      prompt:
        "You listen to Mozart's variations on 'Twinkle, Twinkle, Little Star' (K. 265). After the plain piano Theme (A), Section 2 keeps the same tune's skeleton and chord plan while sparkling with running sixteenth notes (A1); Section 3 keeps the tune's shape in the right hand above busy left-hand scales (A2); Section 4 shifts the same familiar melody into minor mode (A3). What proves this is Theme and Variations rather than Rondo?",
      choices: [
        "Section 2 and Section 4 discard the 'Twinkle' tune completely for unrelated episodes.",
        "Every section transforms the same opening theme while retaining recognizable core features like melody contour and chord progression.",
        "Piano music is always written in Theme and Variations and never in Rondo.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each section map or listening description to either Rondo Form or Theme and Variations.",
      pairs: [
        ["Section map: A – B – A – C – A – B – A", "Rondo form"],
        ["Section map: A – A1 – A2 – A3 – A4", "Theme and variations"],
        ["Opening refrain returns unchanged between brand-new contrasting episodes", "Rondo form"],
        ["Opening tune repeats each section with changed rhythm, timbre, or mode while retaining its phrase contour", "Theme and variations"],
      ],
    },
    check: {
      prompt:
        "While listening to a Theme and Variations piece based on the folk song 'Simple Gifts', you hear Variation 2 shift the melody from solo clarinet to rich low brass at a slower tempo while preserving the exact familiar melodic intervals and phrase lengths. Which two pieces of evidence should you cite on your listening card?",
      choices: [
        "Retained feature: the familiar melodic contour and phrase lengths; changed features: instrumentation (low brass) and slower tempo.",
        "Retained feature: zero shared notes; changed feature: completely brand-new episode B.",
        "Retained feature: solo clarinet timbre; changed feature: deleting all phrases after Bar 2.",
      ],
      correct: 0,
    },
    reteach:
      "Picture two different photo albums! A Rondo album (A–B–A–C–A) alternates pictures of your favorite red lighthouse (A) with totally different places—a snowy mountain (B), back to the exact red lighthouse (A), a sunny desert canyon (C), and back to the red lighthouse (A). A Theme and Variations album (A–A1–A2–A3) shows ONLY that same red lighthouse on every single page—once at sunrise, once in watercolor paint, once in winter fog, and once in bold night silhouette—still unmistakably the lighthouse every time, yet creatively transformed!",
    transfer: {
      setting: "identifying form in a concert program booklet",
      prompt:
        "At a regional orchestra program, Piece 1 is labeled 'Rondeau' and alternates a festive trumpet refrain with contrasting oboe and string episodes (A–B–A–C–A). Piece 2 takes a simple 16-bar folk tune and reimagines it four consecutive times—first pizzicato strings, then brisk woodwind triplets, then minor-key horn choir, then grand full orchestra. How should you label Piece 1 and Piece 2?",
      choices: [
        "Piece 1 is Theme and Variations; Piece 2 is Rondo.",
        "Both Piece 1 and Piece 2 are Rondo form because both repeat earlier music.",
        "Piece 1 is Rondo (ABACA with returning refrain between episodes); Piece 2 is Theme and Variations (A–A1–A2–A3).",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a listening check, Maya maps a five-section excerpt as A–A1–A2–A3–A4 and selects AAC tags for 'Theme and Variations', noting that the 8-bar melody skeleton stayed recognizable while each variation altered rhythm or instrument family. Why is Maya's classification accurate?",
      choices: [
        "Because every five-section piece automatically uses Theme and Variations form.",
        "Because she identified continuous transformed repetitions that retain core theme traits while modifying specific musical features.",
        "Because Rondo form never contains more than two sections.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing rondo (ABACA) from theme-and-variations (A, A1, A2, A3) by citing returning refrains vs. retained-and-transformed theme features",
        notYet:
          "Labels both forms identically or confuses contrasting rondo episodes with transformed theme variations.",
        partly:
          "Identifies the letter pattern (ABACA vs. A–A1–A2) accurately and needs a prompt to cite a retained trait alongside a changed feature.",
        yes: "Accurately classifies rondo and theme-and-variations examples via section maps or AAC, citing returning refrains in rondo and retained-plus-transformed features in variations.",
      },
    },
  },

  "aivo.music.4.sight-read-sixteenths": {
    materials:
      "unrehearsed eight-beat (2-bar 4/4) rhythm sight-reading cards mixing sixteenths and dotted figures, untimed scan checklists, tap pads, and steady metronomes",
    stimulus:
      "Eight-Beat Sight-Reading Pre-Scan Card (Two Measures in 4/4 = 8 Total Beats)\n• Bar 1 (Beats 1–4): Quarter (1) | Two eighths (2 &) | Four sixteenths (3 e & a) | Quarter (4)\n• Bar 2 (Beats 5–8): Dotted quarter (1 & 2) | Eighth (2 &) | Two sixteenths + eighth (3 e &) | Quarter (4)\nUntimed Pre-Scan Steps: (1) Check 4/4 barlines; (2) Spot sixteenths and dotted quarter-eighth figures; (3) Choose a calm, steady tempo where accuracy—not speed—comes first.",
    teach:
      "Sight-reading an eight-beat rhythm pattern means giving a clear, accurate FIRST unrehearsed realization after a calm, untimed visual pre-scan. In Grade 4, two-bar (8-beat) patterns combine sixteenth-note groups (four sixteenths, two sixteenths + eighth, eighth + two sixteenths) with dotted quarter-eighth figures. Because accuracy—never speed—determines success, smart sight-readers use their untimed visual scan to spot the trickiest subdivision FIRST (such as the four sixteenths on Bar 1 Beat 3 and the 3:1 dotted quarter-eighth across Bar 2 Beats 1–2) and pick a comfortable tempo where every single sixteenth stays crystal clear and proportional.",
    guided: {
      prompt:
        "Inspect the Eight-Beat Sight-Reading Pre-Scan Card before making a sound. Which key subdivision trouble spots should you lock into your mind during your untimed pre-scan?",
      choices: [
        "Four sixteenths on Bar 1 Beat 3 ('3 e & a'), the dotted quarter + eighth across Bar 2 Beats 1–2 ('1, hold & 2, then 2-&'), and two sixteenths + eighth on Bar 2 Beat 3 ('3 e &').",
        "Doubling the tempo during Bar 1 and cutting the tempo in half during Bar 2 so the steady beat changes mid-card.",
        "Turning the dotted quarter in Bar 2 into a silent two-beat rest.",
      ],
      correct: 0,
      hint: "Scan Bar 1 Beat 3 and Bar 2 Beats 1 through 3 to locate every sixteenth-note group and dotted figure.",
    },
    practice: {
      prompt:
        "During an untimed pre-scan of a brand-new eight-beat (two 4/4 bars) sight-reading card, you see:\nBar 1: dotted quarter (1.5) + eighth (0.5) + eighth & two sixteenths (1) + quarter (1)\nBar 2: four sixteenths (1) + two eighths (1) + half note (2).\nBefore tapping your first beat, how do you confirm every measure is balanced and choose your tempo?",
      choices: [
        "Pick the briskest tempo possible on the metronome even if four sixteenths blur together.",
        "Start tapping immediately without looking at Bar 2 so it stays a surprise.",
        "Verify both bars sum to 4 beats (4 + 4 = 8) and choose a comfortable steady tempo determined by the four-sixteenth beat so all smaller values stay clean and proportional.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each eight-beat sight-reading preparation step or figure check to its accurate rhythmic purpose.",
      pairs: [
        ["Checking the four-sixteenth beat first before selecting a tempo", "Ensuring smallest subdivisions remain accurate and comfortable"],
        ["Silently counting '1 & 2 &' across a dotted quarter + eighth figure", "Holding the 3:1 ratio accurately across two beats"],
        ["Confirming Bar 1 totals 4 beats and Bar 2 totals 4 beats before starting", "Verifying eight-beat metric structure"],
        ["Keeping a steady pulse through an accessible tap pad or hand drum on first reading", "Prioritizing proportional accuracy over speed"],
      ],
    },
    check: {
      prompt:
        "Look at this unrehearsed two-bar sight-reading card in 4/4:\nBar 1: quarter | two sixteenths + eighth | quarter | quarter\nBar 2: dotted quarter | eighth | four sixteenths | quarter.\nWhich exact count sequence maps all attacks across Bar 2?",
      choices: [
        "1, 2, 3, 4 (four even quarter notes)",
        "1 (hold & 2), 2-&, 3-e-&-a, 4",
        "1-e-&-a, 2-&, 3, 4",
      ],
      correct: 1,
    },
    reteach:
      "Never let a cluster of beams or dots intimidate you on a first reading! Before you touch your drum or tap pad, take an untimed visual tour across all eight beats: find the busiest single beat (usually four sixteenths or eighth-plus-two-sixteenths) and silently hear 'tika-tika' at a relaxed pace you could perform effortlessly. Lock THAT exact comfortable quarter-note pulse in your head—and carry it steadily through the dotted quarter-eighth ('1, &, 2, &') so every tiny note and long note stay neatly in proportion.",
    transfer: {
      setting: "sight-reading a new percussion part in band rehearsal",
      prompt:
        "Your band director places a fresh eight-beat (two-bar 4/4) snare-drum sight-reading warmup on the stand containing both 'ti-tika' (eighth + two sixteenths) and a dotted quarter + eighth figure. You have untimed scan time before the first try. Which approach reflects strong sight-reading musicianship?",
      choices: [
        "Ignore the dotted figure, guess the sixteenths randomly, and rush straight through.",
        "Silently count both bars' subdivisions during the untimed scan, set a comfortable steady tempo from the sixteenth beat, and realize all eight beats cleanly.",
        "Refuse to read Bar 2 until someone plays the recording ten times first.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a first unrehearsed sight-reading check of an 8-beat card with sixteenths and a dotted quarter-eighth, Sofia takes an untimed visual scan, picks a calm moderate tempo, and performs every 3:1 dotted ratio and sixteenth subdivision accurately on her tap pad. A classmate says she should have gone much faster. Which evaluation is right?",
      choices: [
        "The classmate is right because sight-reading is always scored by total seconds elapsed.",
        "Sofia should have skipped the untimed visual scan and started tapping instantly.",
        "Sofia demonstrated strong sight-reading because choosing a manageable tempo after visual inspection kept every sixteenth and dotted value accurate and proportional.",
      ],
      correct: 2,
      rubric: {
        what: "pre-scanning and decoding unrehearsed eight-beat patterns containing sixteenths and dotted quarter-eighth figures accurately at a manageable tempo",
        notYet:
          "Begins without checking subdivisions, rushes into uneven sixteenth clusters, or misreads the 3:1 dotted quarter-eighth duration.",
        partly:
          "Decodes quarter/eighth and four-sixteenth beats accurately and needs a subdivision cue to navigate dotted quarter-eighth or mixed sixteenth combinations.",
        yes: "Uses untimed visual inspection to identify sixteenths and dotted figures, selects a manageable steady tempo, and verifies exact proportional counts across eight beats (live first-read realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.transpose-familiar-melody": {
    materials:
      "chromatic/diatonic barred xylophones (with F# and B♭ bars), keyboard visual interval strips, transposition start-note cards, and accessible pitch apps",
    stimulus:
      "Transposition Interval Blueprint\n• Original Motif in C Major (Start/Home Note: C = do):\n    Pitches:   C  →  D  →  E  →  C\n    Solfege:   do →  re →  mi →  do\n    Intervals: up whole step, up whole step, down major third\n• Transposed to G Major (New Start/Home Note: G = do):\n    Pitches:   G  →  A  →  B  →  G\n    Result: Same exact step-step-skip interval shape starting and ending on G!",
    teach:
      "Transposing a familiar melody means picking the entire tune up and relocating it to a brand-new starting pitch while preserving every single step, skip, direction, and half-step/whole-step interval intact! Think in solfege or exact interval distances rather than fixed letter names: if 'Hot Cross Buns' runs mi–re–do (E–D–C in C major), moving 'do' up to G shifts the tune cleanly to B–A–G. Watch closely when a melody includes 'fa' or 'ti': transposing C–D–E–F–G (do–re–mi–fa–sol) to start on F requires B♭ for 'fa' (F–G–A–B♭–C) so the tight half step between mi and fa stays faithful!",
    guided: {
      prompt:
        "Use the Transposition Interval Blueprint. If you transpose the familiar five-note motif 'do – re – mi – do' (C–D–E–C in C major) so it begins on F (F major, do = F), which four pitches keep the exact interval shape intact?",
      choices: [
        "F – G – B♭ – F",
        "F – G – A – F",
        "F – E – D – F",
      ],
      correct: 1,
      hint: "Starting from F (do), step up a whole step to re (G), up another whole step to mi (A), then skip back down to F (do).",
    },
    practice: {
      prompt:
        "The opening of 'Twinkle, Twinkle, Little Star' in C major (do = C) uses the solfege 'do – do – sol – sol – la – la – sol' (pitches: C – C – G – G – A – A – G). You transpose this melody to start on F (F major, where do = F, sol = C, la = D). Which exact pitch sequence preserves the tune?",
      choices: [
        "F – F – A – A – B – B – A",
        "F – F – G – G – A – A – G",
        "F – F – C – C – D – D – C",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each original C-major melody pattern to its accurately transposed version in the requested new key.",
      pairs: [
        ["C–D–E–C (do–re–mi–do) transposed to G major", "G–A–B–G"],
        ["E–D–C (mi–re–do) transposed to G major", "B–A–G"],
        ["C–D–E–F–G (do–re–mi–fa–sol) transposed to F major", "F–G–A–B♭–C"],
        ["C–D–E–F–G (do–re–mi–fa–sol) transposed to G major", "G–A–B–C–D"],
      ],
    },
    check: {
      prompt:
        "A student transposes 'C – D – E – F – G' (do–re–mi–fa–sol in C major) up to start on F on a keyboard and plays 'F – G – A – B natural – C.' When they listen, the fourth note sounds too bright and off-tune compared to the original melody. What single pitch fix restores the true interval pattern?",
      choices: [
        "Lower B natural one half step to B♭ so the interval between A (mi) and B♭ (fa) stays a half step just like E to F.",
        "Raise F to F# so the tune starts higher.",
        "Change the closing note C down to A.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a melody drawn on a clear transparency sheet sliding smoothly up or down a vertical piano staircase: the whole picture moves to a higher or lower address, yet NOT ONE bend, step, or skip inside the drawing gets stretched or squished! Always find two things first: your new starting note and the solfege or exact half-step/whole-step recipe of the original melody. Double-check any spot with a tight half step—like mi–fa in F major (A–B♭) or mi–fa in D major (F#–G)—so your transposed tune sounds unmistakably like the same song in a new neighborhood.",
    transfer: {
      setting: "adapting a class song to a comfortable vocal range",
      prompt:
        "Your choir's folk tune begins on high G (G–A–B–C–D, do–re–mi–fa–sol in G major), which feels slightly high for some voices. The director asks you to transpose those five notes down to start on D (D major, do = D, with F# as mi). Which five pitches preserve the major-scale shape starting on D?",
      choices: [
        "D – E – F# – G – A",
        "D – E – F natural – G – A",
        "D – F# – G – A – B",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Liam transposes 'Mary Had a Little Lamb' from C major (E–D–C–D–E–E–E, starting on mi and ending phrase 1 on mi, settling later on do = C) into G major (do = G) by playing B–A–G–A–B–B–B on his accessible keyboard and labeling start note B and home note G via AAC. Why is Liam's transposition accurate?",
      choices: [
        "Because B is simply any random note higher than E.",
        "Because transposing always means reversing a melody backward from its last note.",
        "Because shifting do from C to G shifts mi–re–do cleanly to B–A–G, preserving every exact step direction and corresponding start/home pitch.",
      ],
      correct: 2,
      rubric: {
        what: "transposing familiar melodies to a new starting pitch while preserving exact interval relationships (including needed accidentals) and identifying corresponding start/end pitches",
        notYet:
          "Shifts only the first note while returning to original pitches, or alters interval step/skip shapes when moving to a new starting pitch.",
        partly:
          "Transposes simple stepwise three-note motifs accurately and needs a half-step cue when a new key requires B♭ or F#.",
        yes: "Accurately transposes familiar melodies to new starting pitches with intact interval shapes and identifies matching start/end notes via labels or AAC (live instrument realization observed via rubric).",
      },
    },
  },

  "aivo.music.4.world-music-features": {
    materials:
      "three documented studio recordings with liner notes (Javanese gamelan, Mande kora/djembe, Andean sikuri), instrument photo cards, listening graphic organizers, and AAC terminology boards",
    stimulus:
      "Documented Classroom Listening Portfolio — Three Specific Studied Recordings\n1. Javanese Gamelan Excerpt (Central Java, Indonesia): Bronze metallophones (saron) and hanging bronze gongs (gong ageng) mark layered cyclic rhythmic punctuation across a five-tone sléndro pitch scale.\n2. Mande Kora & Djembe Excerpt (West Africa): A 21-string calabash bridge-harp (kora) plucks repeating melodic patterns (kumbengo) over interlocking hand-drum (djembe) polyrhythms.\n3. Andean Sikuri Ensemble Excerpt (Andean Altiplano, Peru/Bolivia): Paired bamboo panpipes (siku) interlock alternating notes of a pentatonic melody in hocket above a steady double-headed bombo bass drum pulse.\nScope Note: Every musical observation applies specifically to these documented recordings—never claiming one recording speaks for every style in a country or continent.",
    teach:
      "Studying music from diverse world traditions with care means listening closely for three concrete musical features in each documented recording: audible instruments, pitch organization (scale or melodic system), and rhythmic texture. In our classroom portfolio, the documented Javanese gamelan recording layers bronze metallophones and hanging gongs marking cyclic beats over a five-tone sléndro scale; the documented Mande recording pairs a 21-string kora bridge-harp's repeating plucked cycles with layered djembe polyrhythms; and the documented Andean sikuri recording interlocks paired bamboo panpipes in hocket over a steady bombo drum pulse. Just as important, responsible musicians limit every claim strictly to the specific documented recordings studied rather than overgeneralizing one piece to an entire continent or culture.",
    guided: {
      prompt:
        "Consult the Documented Classroom Listening Portfolio. Which documented recording features paired bamboo panpipes (siku) interlocking alternating pentatonic melody notes in hocket above a steady bombo drum pulse?",
      choices: [
        "The Andean Sikuri Ensemble Excerpt (Andean Altiplano, Peru/Bolivia).",
        "The Javanese Gamelan Excerpt (Central Java, Indonesia).",
        "The Mande Kora & Djembe Excerpt (West Africa).",
      ],
      correct: 0,
      hint: "Match 'siku' bamboo panpipes, interlocking hocket melody, and 'bombo' bass drum directly to one of the three numbered recordings.",
    },
    practice: {
      prompt:
        "You listen to the documented Javanese Gamelan excerpt in our portfolio and need to complete three columns on your listening chart: Instrument, Pitch Organization, and Rhythmic Feature. Which row matches the documented recording accurately?",
      choices: [
        "Instrument: 21-string kora | Pitch: chromatic twelve-tone row | Rhythm: unmeasured free silence",
        "Instrument: bronze metallophones (saron) and hanging gongs | Pitch: five-tone sléndro scale | Rhythm: cyclic gong-punctuated layers",
        "Instrument: bamboo panpipes (siku) | Pitch: major diatonic fanfare | Rhythm: solo snare-drum march",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific audible feature from our three documented recordings to the exact studied recording where it appears.",
      pairs: [
        ["Bronze saron metallophones and hanging bronze gongs in a five-tone sléndro cycle", "Documented Javanese gamelan excerpt"],
        ["21-string calabash bridge-harp (kora) over layered djembe polyrhythms", "Documented Mande kora & djembe excerpt"],
        ["Paired bamboo panpipes (siku) trading melody notes in hocket over bombo drum", "Documented Andean sikuri excerpt"],
        ["Claiming 'all Asian music uses only gongs' after hearing one Javanese recording", "Overgeneralization beyond documented evidence"],
      ],
    },
    check: {
      prompt:
        "After studying the documented Mande kora and djembe recording, a student writes in their listening journal: 'All music across every country in Africa uses only the kora harp and djembe drum.' How should you help revise this claim so it stays musically accurate and respectful?",
      choices: [
        "Keep the sentence unchanged because one recording proves how an entire continent makes music.",
        "Delete the names 'kora' and 'djembe' and call them 'old instruments' instead.",
        "Limit the claim specifically to the documented West African Mande excerpt studied, noting that Africa contains thousands of distinct musical traditions and ensembles.",
      ],
      correct: 2,
    },
    reteach:
      "When describing music from a studied tradition, be a careful sound scientist with three clear notebooks—Instruments (what exact named instruments are sounding?), Pitch Organization (what scale or melodic interaction—like sléndro, pentatonic hocket, or kumbengo cycle—do I hear?), and Rhythm (cyclic gong punctuation, layered polyrhythms, or steady bombo pulse?). Always pair your accurate terms or AAC cards with the specific phrase 'In this documented recording...' so you celebrate the artistry you actually studied without stereotyping whole regions.",
    transfer: {
      setting: "writing museum audio-guide notes for a music exhibit",
      prompt:
        "Your class writes short visitor cards to place beside three listening stations featuring our portfolio recordings. Which caption best demonstrates accurate, respectful musical reporting for the Andean Sikuri station?",
      choices: [
        "Every song in South America sounds just like these flutes and drums.",
        "In this documented Andean Altiplano sikuri recording, paired bamboo siku panpipes interlock pentatonic pitches in hocket above a steady bombo bass drum.",
        "This recording uses bronze Indonesian gongs and a 21-string bridge harp.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a listening review using AAC terminology cards, Elena describes the documented Mande recording by citing the 21-string kora bridge-harp (instrument), repeating kumbengo melodic cycle (pitch organization), and layered djembe polyrhythms (rhythm), and begins her statement with 'In this studied Mande recording.' Why does Elena's response meet the highest standard?",
      choices: [
        "She accurately identified instrument, pitch organization, and rhythmic texture using supplied terminology and properly limited her claim to the documented recording.",
        "She guessed stereotypes about an entire continent without listening to the recording.",
        "She mixed features from Javanese gamelan and Andean panpipes together into one description.",
      ],
      correct: 0,
      rubric: {
        what: "identifying audible instruments, pitch organization, and rhythmic features in three studied documented traditions with accurate terminology while limiting claims to documented examples",
        notYet:
          "Mixes features across unrelated recordings, uses vague stereotypes, or overgeneralizes one recording to an entire region or continent.",
        partly:
          "Identifies an audible instrument accurately in two or three studied recordings and needs a cue to add pitch/rhythmic terminology or scope claims to the documented example.",
        yes: "Accurately identifies audible instruments, pitch organization, and rhythmic features for all three documented recordings via accurate terms, annotations, or AAC while strictly limiting claims to the documented examples.",
      },
    },
  },
};



