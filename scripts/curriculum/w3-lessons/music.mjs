/**
 * Wave 3 bespoke skill-lesson source for shard `music` (50 Grades 6–8 Music
 * skills across notation, rhythm-meter, pitch-melody, harmony,
 * dynamics-expression, listening, and composition).
 *
 * Compiled by `scripts/curriculum/k12-9-wave3-lesson-packs.mjs` into:
 *   - `music-g6-lessons-fall-2026.ts` (18 Grade 6 skills, 144 activities)
 *   - `music-g7-lessons-fall-2026.ts` (17 Grade 7 skills, 136 activities)
 *   - `music-g8-lessons-fall-2026.ts` (15 Grade 8 skills, 120 activities)
 *
 * Upholds R11–R15 invariants: authentic middle-school musical scores, harmonic
 * tables, DAW track plans, timestamped listening logs, and cultural repertory
 * references; exact per-grade key balance across 0/1/2; unique prompts and
 * distractor sets per grade pack; honest recognition checks (R12 — original
 * vocal or instrumental performance is evaluated separately with educator
 * observation and rubric); and accessible voice, acoustic or adapted
 * instrument, score playback, switch-trigger, visual map, and AAC access.
 */

export const lessons = {
  // =========================================================================
  // GRADE 6 — 18 SKILLS
  // =========================================================================

  // 1. APPLY ARTICULATION MARKS (G6 dynamics-expression) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.apply-articulation-marks": {
    materials:
      "annotated 4-bar concert-band melody card, articulation symbol chips (slur, staccato, accent, tenuto), score-playback app, and AAC expression board",
    stimulus:
      "Articulation Reference Strip (4/4, Tempo = 96 BPM):\n• Slur (curved arc linking different pitches): connect notes smoothly with no break between attacks.\n• Staccato (dot above or below notehead): release early so brief space separates each note without speeding up the beat.\n• Accent (> mark): give the front of the note extra weight and focus while keeping pitch steady.\n• Tenuto (short horizontal bar): hold the note for its full written duration with warm, even weight.\nExcerpt — m.1: C4–D4 under a slur, then E4 (staccato) and F4 (staccato) | m.2: G4 (accent), F4 (tenuto), E4–D4 under a slur.",
    teach:
      "Articulation markings tell a performer how to start, sustain, and release each note inside the beat. Four core markings appear in almost every Grade 6 ensemble score: slur, staccato, accent, and tenuto. A slur joins two or more different pitches into one smooth breath, bow stroke, or legato touch, while staccato shortens the sound to leave clear daylight before the next beat. An accent pushes energy into the front of the attack, whereas tenuto asks for full written value with gentle, sustained weight. Notice that staccato never rushes the pulse, and a slur differs from a tie because a slur connects different pitches rather than combining identical notes.",
    guided: {
      prompt:
        "Examine measure 1 of the reference strip, where C4 and D4 sit beneath a curved line and E4 and F4 each carry a dot. Which performance plan realizes measure 1 accurately?",
      choices: [
        "Connect C4 into D4 smoothly, then play E4 and F4 detached on a steady pulse",
        "Hold C4 and D4 as one combined pitch, then rush E4 and F4 into beat 3",
        "Play C4 and D4 separated with silence, then connect E4 and F4 in one smooth line",
      ],
      correct: 0,
      hint: "Check whether the curved line joins two different pitches (a slur) and remember that dots shorten note release without changing tempo.",
    },
    practice: {
      prompt:
        "In measure 2 of the reference strip, G4 carries a > mark and F4 carries a short horizontal bar. How should a player or digital playback track contrast those two beats?",
      choices: [
        "Play G4 softer than the rest of the phrase and cut F4 off immediately after the attack",
        "Add an extra beat of duration to G4 and skip F4 to create a brief rest",
        "Give G4 a stronger front attack and sustain F4 across its full beat with even weight",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each printed articulation marking to the sound quality it directs a musician to produce.",
      pairs: [
        [
          "Curved arc connecting E4, F4, and G4",
          "Smooth legato connection with no gap between pitches",
        ],
        [
          "Small dot centered directly below a quarter note",
          "Crisp, detached release that keeps the underlying beat steady",
        ],
        [
          "Horizontal wedge (>) above a downbeat note",
          "Stronger front emphasis at the start of the pitch",
        ],
        [
          "Short flat line (—) placed above a quarter note",
          "Full written length held with steady, grounded tone",
        ],
      ],
    },
    check: {
      prompt:
        "During woodwind rehearsal, a student speeds up every time a measure contains four staccato eighth notes. Which correction keeps the staccato marking musically accurate?",
      choices: [
        "Replace the staccato notes with tenuto marks so the section can stay together",
        "Shorten only the release of each note while keeping every attack locked to the steady beat",
        "Double the volume on each staccato note so the short durations sound louder",
      ],
      correct: 1,
    },
    reteach:
      "Think of each beat as a locker space of fixed width on a timeline. Articulation does not shrink or stretch the locker—it changes how much of that space the sound fills and how strongly the sound enters. Tenuto fills the whole locker edge to edge, staccato taps the front half and leaves air at the back, an accent knocks boldly on the locker door, and a slur opens the divider so two neighboring pitches flow together. Comparing playback settings in a notation app makes all four shapes easy to hear and verify.",
    transfer: {
      setting: "In string orchestra rehearsal",
      prompt:
        "Your orchestra score shows a quiet lyrical melody where four quarter notes carry tenuto bars, followed by a sudden accented staccato quarter note on beat 1 of the next bar. Which cue matches the notation?",
      choices: [
        "Sustain all four lyrical notes to full value, then strike the next downbeat with strong, short bite",
        "Play the four lyrical notes detached and short, then hold the next downbeat softly across two beats",
        "Connect all five notes under one unaccented bow stroke so the dynamics never shift",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer edits a 2-bar melody in notation software to demonstrate all four Grade 6 articulations. Bar 1 has A4–B4 slurred and C5–D5 staccato; Bar 2 has E5 accented and D5 tenuto. Which listening check confirms the playback matches every printed mark?",
      choices: [
        "A4–B4 separate sharply, C5–D5 sustain without breaks, and E5 drops quieter than D5",
        "A4–B4 merge into one single pitch, C5–D5 speed up the tempo, and D5 stops halfway through its beat",
        "A4–B4 flow together, C5–D5 sound detached on beat, E5 pops at the attack, and D5 rings for its full beat",
      ],
      correct: 2,
      rubric: {
        what: "identifying and applying slur, staccato, accent, and tenuto markings without distorting the pulse",
        notYet:
          "Confuses articulation symbols with ties or tempo changes, or treats marked notes identically.",
        partly:
          "Identifies and realizes two or three articulation markings accurately but rushes staccato notes or blurs tenuto and accent.",
        yes: "Accurately distinguishes slur, staccato, accent, and tenuto in score reading and planned playback, with live instrument or vocal realization verified separately by educator observation.",
      },
    },
  },

  // 2. BALANCE MELODY (G6 dynamics-expression) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.balance-melody": {
    materials:
      "three-part ensemble score (melody, counter-rhythm, bass accompaniment), fader-level mix card, audio mixer or DAW playback, and AAC dynamic-level cards",
    stimulus:
      "Ensemble Balance Map — 3-Part Arrangement (4/4):\n• Part 1 (Flute / Lead Synth): carries the main 8-bar melody — marked mf in mm.1–4, then rests in mm.5–6.\n• Part 2 (Marimba / Guitar Chords): plays repeated eighth-note accompaniment — marked mp throughout.\n• Part 3 (Cello / Bass): plays half-note root bass line in mm.1–4 (mp), then takes over the main melody in mm.5–8 (marked mf).\nMix Rule: Foreground melody sits one dynamic tier above harmonic accompaniment so listeners track the tune effortlessly.",
    teach:
      "In an ensemble or multitrack recording, good balance means listeners can follow the main melody clearly without straining over the accompaniment. Even when every part reads the same printed dynamic, low instruments, dense chord strums, or bright percussion easily mask a softer lyrical tune. Musicians manage balance dynamically: when your part holds the melody, you project into the foreground; when another section takes the tune, you dial your volume back into a supportive background role. On the balance map above, the cello shifts from background in measures 1–4 to foreground in measures 5–8 when the melody moves to the low register.",
    guided: {
      prompt:
        "Use the Ensemble Balance Map to plan measures 5–6, where the flute rests and the cello takes over the main melody. How should the marimba and cello adjust their dynamic roles?",
      choices: [
        "Raise the marimba to forte to cover the missing flute while the cello stays quiet",
        "Keep the marimba at supportive mp while the cello projects its melody at mf",
        "Drop both the marimba and cello to pianissimo until the flute re-enters",
      ],
      correct: 1,
      hint: "Look at which instrument carries the foreground melody in measures 5–8 and keep the accompaniment one tier below it.",
    },
    practice: {
      prompt:
        "During sixth-grade band rehearsal, the alto saxophones play a lyrical melody at mf while the snare drum and brass chords also play at mf, burying the tune. Which ensemble adjustment fixes the balance?",
      choices: [
        "Lower the snare drum and brass chords to mp while saxophones maintain a focused mf",
        "Ask every section to play fortissimo so the melody gains energy from the room",
        "Have the saxophones double their tempo so the melody moves ahead of the brass",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each ensemble rehearsal situation with the most effective volume-balance adjustment.",
      pairs: [
        [
          "Bass line holds the tune while upper keyboards strum steady chords",
          "Upper keyboards soften below the low-register melody",
        ],
        [
          "Solo vocalist enters over a three-piece acoustic accompaniment",
          "Accompanists drop one dynamic level to create clear space for lyrics",
        ],
        [
          "Lead clarinet finishes a phrase and hands the melody to trumpet",
          "Clarinet eases into background level as trumpet steps forward",
        ],
        [
          "Percussion shaker masks quiet plucked strings in a recording mix",
          "Lower the shaker fader until the plucked melodic notes sit cleanly in front",
        ],
      ],
    },
    check: {
      prompt:
        "Two groups play the same score in a listening check. Group A plays every part at an equal loud level; Group B shapes accompaniment parts quieter whenever the melody shifts registers. Why does Group B sound clearer?",
      choices: [
        "Group B removes all accompaniment rhythms whenever the melody plays long notes",
        "Group B uses a slower metronome marking so each dynamic lasts longer",
        "Group B separates foreground melody from background harmony through intentional volume contrast",
      ],
      correct: 2,
    },
    reteach:
      "Picture a photograph with a clear subject in front and a calm background behind it. If the background is just as bright and busy as the subject, your eye gets lost; music works the exact same way for your ears. Before rehearsing or mixing a passage, ask one quick question: 'Who has the melody right now?' If it is your track or section, play with clear focus; if it is someone else, tuck your sound underneath so you can hear every note of their line while you play.",
    transfer: {
      setting: "Mixing a school podcast intro",
      prompt:
        "You are mixing a 16-bar music bed in a DAW with a keyboard melody, bass groove, and drum loop. When the bass and drums overpower the keyboard tune at bar 9, what is the cleanest mix fix?",
      choices: [
        "Delete the keyboard melody in bars 9–12 so only the groove remains",
        "Pull the bass and drum faders down slightly so the keyboard melody stands out clearly",
        "Turn every track fader up to maximum so the overall mix sounds fuller",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A quartet score marks Flute (melody, mm.1–4), Glockenspiel (melody, mm.5–8), and Piano plus Cello (accompaniment throughout). Which rehearsal balance plan keeps the melody audible across all eight measures?",
      choices: [
        "Piano and cello stay under the flute in mm.1–4, then flute drops back as glockenspiel leads mm.5–8",
        "Flute and glockenspiel stay softer than the piano so the chords anchor every measure equally",
        "All four players match the exact same forte volume from measure 1 through measure 8",
      ],
      correct: 0,
      rubric: {
        what: "adjusting ensemble or mix volume so the foreground melody remains clear over accompaniment",
        notYet:
          "Keeps accompaniment at the same or higher volume than the melody, or ignores role handoffs between sections.",
        partly:
          "Lowers accompaniment during an opening melody but overlooks balance adjustments when the tune transfers to another part.",
        yes: "Consistently identifies the active melodic voice and plans or models supportive background levels, with live ensemble balance evaluated separately by educator observation.",
      },
    },
  },

  // 3. BUILD TRIADS (G6 harmony) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.build-triads": {
    materials:
      "two-octave keyboard or barred-instrument diagram, half-step interval ruler, color-coded root/3rd/5th markers, and accessible synth keyboard app",
    stimulus:
      "Triad Half-Step Formula Chart (Root – Third – Fifth):\n• Major Triad = Root -> +4 half steps (major 3rd) -> +3 half steps (minor 3rd) [total: 7 half steps from root to 5th].\n  Examples: C–E–G (C->E = 4, E->G = 3) | D–F#–A (D->F# = 4, F#->A = 3) | F–A–C.\n• Minor Triad = Root -> +3 half steps (minor 3rd) -> +4 half steps (major 3rd) [total: 7 half steps from root to 5th].\n  Examples: A–C–E (A->C = 3, C->E = 4) | D–F–A (D->F = 3, F->A = 4) | C–Eb–G.\nChromatic Reference: C · C#/Db · D · D#/Eb · E · F · F#/Gb · G · G#/Ab · A · A#/Bb · B · C",
    teach:
      "A triad is a three-note chord stacked in thirds: a root, a third, and a fifth. You can build a major or minor triad starting on ANY pitch on a keyboard or barred instrument by counting half steps carefully. Both major and minor triads span 7 half steps from the root to the fifth, so the fifth stays identical—what changes quality is the middle note, the third. A major triad stacks 4 half steps from the root to the third, then 3 half steps to the fifth (for example, D–F#–A). Lowering that middle note by one half step flips the spacing to 3 half steps plus 4 half steps, creating a minor triad (D–F–A).",
    guided: {
      prompt:
        "Use the chromatic reference and formula chart to build a G major triad from root G. Which three pitches give 4 half steps to the third and 3 more half steps to the fifth?",
      choices: [
        "G, B-flat, and D, stacking 3 half steps then 4 half steps",
        "G, B, and D-flat, stacking 4 half steps then 2 half steps",
        "G, B, and D, stacking 4 half steps then 3 half steps",
      ],
      correct: 2,
      hint: "Count 4 half steps up from G (G#–A–A#–B) for the major third, then 3 half steps up from B (C–C#–D) for the fifth.",
    },
    practice: {
      prompt:
        "You already have an A major triad on your keyboard: A, C-sharp, and E. Which single adjustment transforms it into an A minor triad?",
      choices: [
        "Raise E to F so the top interval becomes larger",
        "Lower C-sharp by one half step to C-natural",
        "Lower A by one half step to A-flat while keeping C-sharp and E",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each set of three pitches to its exact triad name and quality.",
      pairs: [
        ["D – F# – A", "D major triad (4 + 3 half steps)"],
        ["E – G – B", "E minor triad (3 + 4 half steps)"],
        ["B-flat – D – F", "B-flat major triad (4 + 3 half steps)"],
        ["C – E-flat – G", "C minor triad (3 + 4 half steps)"],
      ],
    },
    check: {
      prompt:
        "A student tries to build an E major triad on a xylophone and places mallets on E, G, and B. Using the chromatic chart, why does that voicing sound minor instead of major?",
      choices: [
        "E to G spans only 3 half steps, so G must be raised to G-sharp to form a major third",
        "G to B spans 5 half steps, so B must be lowered to B-flat to narrow the chord",
        "E to B spans only 6 half steps, so B must be raised to C for a major fifth",
      ],
      correct: 0,
    },
    reteach:
      "Think of major and minor triads as sharing the exact same outer frame—a perfect fifth of 7 half steps—while a sliding door in the middle shifts by just one key. Push the middle note higher (4 half steps up from the root) for a bright major sound; slide the middle note one half step down (3 half steps from the root) for a darker minor sound. Always count every white and black key as one half step, and double-check that your three letter names skip every other letter (like F–A–C or D–F#–A).",
    transfer: {
      setting: "Programming chords in a DAW",
      prompt:
        "You are entering an F minor triad into a MIDI piano roll starting on F3. Which three note slots correctly assemble F minor?",
      choices: [
        "F3, A3, and C4",
        "F3, G3, and C4",
        "F3, A-flat3, and C4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A chord worksheet asks you to select one major triad and one minor triad built on roots with accidentals or black keys: B-flat major and F-sharp minor. Which pair of note lists builds both chords accurately?",
      choices: [
        "B-flat major = Bb–Db–F; F-sharp minor = F#–A#–C#",
        "B-flat major = Bb–D–F; F-sharp minor = F#–A–C#",
        "B-flat major = Bb–D–F#; F-sharp minor = F#–A–C",
      ],
      correct: 1,
      rubric: {
        what: "building major (4+3 half steps) and minor (3+4 half steps) triads from any given root",
        notYet:
          "Counts only white keys without half steps or chooses pitches that do not skip letter names in thirds.",
        partly:
          "Builds white-key triads accurately (such as C major or A minor) but misses black-key alterations on roots like D, E, or B-flat.",
        yes: "Accurately constructs major and minor triads from white-key and black-key roots using half-step spacing, with live keyboard or barred-instrument realization verified separately by educator observation.",
      },
    },
  },

  // 4. BY EAR TWO KEYS (G6 pitch-melody) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.by-ear-two-keys": {
    materials:
      "scale-degree number strip (1–2–3–4–5–6–7–8), C-major and G-major keyboard overlays, audio pitch player, and AAC solfège cards",
    stimulus:
      "Transposition Map — Same Tune in Two Major Keys:\nScale-Degree Pattern Heard:  1  –  2  –  3  –  5  –  3  –  2  –  1\nSolfège Pattern:             Do – Re – Mi – Sol – Mi – Re – Do\n• Key of C major (1=C, 2=D, 3=E, 4=F, 5=G, 6=A, 7=B):   C – D – E – G – E – D – C\n• Key of G major (1=G, 2=A, 3=B, 4=C, 5=D, 6=E, 7=F#):  G – A – B – D – B – A – G\n• Key of F major (1=F, 2=G, 3=A, 4=Bb, 5=C, 6=D, 7=E):  F – G – A – C – A – G – F",
    teach:
      "Playing a melody by ear in two different keys does not require memorizing two unrelated songs. Instead, you listen for the tune's contour and scale-degree numbers—like 1–2–3–5–3–2–1—relative to its home note (scale degree 1, or Do). Once you know the scale-degree blueprint, you can move Do to any new starting key and apply that new key's scale, including any required sharp or flat. On the transposition map above, the exact same melody starts on C in C major and on G in G major while preserving every step and skip between pitches.",
    guided: {
      prompt:
        "You hear a short four-note folk motif in C major: C – E – F – G (scale degrees 1 – 3 – 4 – 5). Using the transposition map, which four notes reproduce that exact motif in F major?",
      choices: [
        "F – A – B-flat – C, keeping scale degrees 1, 3, 4, and 5 in F major",
        "F – A – B-natural – C, keeping all white keys from the C-major version",
        "F – G – A – B-flat, stepping upward one key at a time from F",
      ],
      correct: 0,
      hint: "Check degree 4 on the F-major row of the transposition map so the half step between degrees 3 and 4 stays intact.",
    },
    practice: {
      prompt:
        "A classmate plays the melody G – A – B – G – A – F# – G (scale degrees 1–2–3–1–2–7–1) in G major. You want to transfer the same tune by ear into C major. Which pitch sequence preserves every scale degree?",
      choices: [
        "C – D – E – C – D – B-flat – C",
        "C – E – G – C – D – A – C",
        "C – D – E – C – D – B – C",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each melodic move in C major to the matching transposed move in G major.",
      pairs: [
        ["C up to G (scale degrees 1 to 5)", "G up to D (scale degrees 1 to 5)"],
        ["E stepping up to F (degrees 3 to 4)", "B stepping up to C (degrees 3 to 4)"],
        ["C stepping down to B (degrees 1 down to 7)", "G stepping down to F-sharp (degrees 1 down to 7)"],
        ["E skipping up to G (degrees 3 to 5)", "B skipping up to D (degrees 3 to 5)"],
      ],
    },
    check: {
      prompt:
        "When transferring a C-major melody into G major by ear, a student plays G – F-natural – G for scale degrees 1–7–1 and notices it sounds different from C – B – C. What caused the shift?",
      choices: [
        "Scale degree 7 in G major sits a whole step below G, so F-natural should move down to E",
        "Scale degree 7 in G major is F-sharp, a half step below G, matching the half step from B to C",
        "Scale degree 1 in G major must move up to A whenever the tune dips below home",
      ],
      correct: 1,
    },
    reteach:
      "Think of scale degrees as floor numbers in an elevator: ground floor is 1 (Do), third floor is 3 (Mi), and fifth floor is 5 (Sol). Moving a song to a new key simply moves the whole building onto a higher or lower hill—the distance between floor 3 and floor 4 is still a small half-step stair, and floor 7 still sits one half step beneath the roof of 8. Always anchor your ear by playing or hearing the new key's tonic (1) and five-note scale first, then follow the exact same scale-degree path.",
    transfer: {
      setting: "Supporting a singer's vocal range",
      prompt:
        "A vocalist finds a C-major chorus (starting on C5–D5–E5–G5) sits too high, so the guitarist shifts the song down to G major. Which starting notes match the melody in the singer's lower key?",
      choices: [
        "G4 – A4 – B4 – D5",
        "G4 – A4 – B-flat4 – D5",
        "G4 – B4 – C5 – E5",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You decode a heard tune in C major as E – D – C – D – E – F – E (degrees 3–2–1–2–3–4–3). Which two-key transposition plan accurately sets that melody in BOTH G major and F major?",
      choices: [
        "G major: B–A–G–A–B–C#–B; F major: A–G–F–G–A–B–A",
        "G major: A–G–F#–G–A–B–A; F major: G–F–E–F–G–A–G",
        "G major: B–A–G–A–B–C–B; F major: A–G–F–G–A–Bb–A",
      ],
      correct: 2,
      rubric: {
        what: "transposing a heard melody accurately between two major keys by preserving scale-degree relationships",
        notYet:
          "Shifts only the first note to a new key and reverts to original pitches or alters interval sizes randomly.",
        partly:
          "Maintains the general melodic direction in the second key but misses a required sharp or flat such as F-sharp in G major or B-flat in F major.",
        yes: "Accurately maps scale degrees and half-step relationships across two keys, with live playing or singing by ear verified separately by educator observation.",
      },
    },
  },

  // 5. COMPARE ERA STYLES (G6 listening) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.compare-era-styles": {
    materials:
      "two contrasting listening excerpts (Baroque concerto and Romantic character piece), era-trait listening checklist, audio player with captions, and AAC descriptor cards",
    stimulus:
      "Repertory Listening Log — Two Historical Excerpts:\n• Excerpt A — Baroque Ensemble Concerto (c. 1720, Europe): harpsichord and cello play a steady basso continuo; rapid, driving rhythmic motor runs continuously; dynamics shift in sudden blocks (terraced forte to piano); violins trade echoing imitative melodies.\n• Excerpt B — Romantic Solo Piano Piece (c. 1845, Europe): resonant modern-style piano uses sustain pedal for lush chords; tempo breathes flexibly around lyrical phrases; dynamics swell gradually from pp to ff and fade back; one singing melody sits above rich arpeggiated accompaniment.",
    teach:
      "Comparing music from two historical eras begins with listening closely for concrete musical evidence—not just naming a date. Style traits such as instrumentation, dynamic shaping, rhythm, and texture reveal how composers of different periods organized sound. In Baroque orchestral music (roughly 1600–1750), listeners often hear a harpsichord basso continuo, steady motoric rhythms, echoing polyphonic lines, and sudden 'terraced' shifts between loud and soft blocks. In Romantic music (roughly 1820–1900), composers favored wide, gradual crescendos and decrescendos, expressive tempo flexibility, expanded orchestras or pedaled pianos, and soaring melodies supported by colorful harmonies.",
    guided: {
      prompt:
        "Review Excerpt A and Excerpt B in the listening log. Which pair of heard traits best contrasts how dynamics behave in the two pieces?",
      choices: [
        "Excerpt A stays permanently fortissimo, while Excerpt B stays permanently pianissimo",
        "Excerpt A shifts in sudden loud-to-soft terraced blocks, while Excerpt B swells and fades gradually",
        "Excerpt A uses long pedal swells, while Excerpt B drops out all accompaniment during loud bars",
      ],
      correct: 1,
      hint: "Compare the dynamic notes on the log: look for 'sudden blocks' versus 'swell gradually.'",
    },
    practice: {
      prompt:
        "You hear a recording featuring a harpsichord chord line paired with a cello bass, continuous sixteenth-note drive, and two flutes imitating each other's melody. Which historical style and evidence match what you hear?",
      choices: [
        "Baroque style, supported by the basso continuo, steady rhythmic motor, and imitative lines",
        "Romantic style, supported by lush piano sustain pedal and flexible lyrical tempo",
        "Twentieth-century electronic style, supported by synthesized drum loops and studio echo",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific listening detail to the historical repertory style it most clearly exemplifies.",
      pairs: [
        [
          "Harpsichord and cello anchoring continuous counterpoint",
          "Baroque era ensemble trait",
        ],
        [
          "Balanced four-bar question-and-answer phrases with crisp, light accompaniment",
          "Classical era clarity trait",
        ],
        [
          "Rich chromatic harmonies with wide swells and flexible phrasing",
          "Romantic era expressive trait",
        ],
        [
          "Sudden echo repeats jumping straight from forte to piano without a fade",
          "Baroque terraced dynamics trait",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes, 'Piece 1 is older because it sounds fancy, and Piece 2 is newer because it sounds emotional.' How could the student revise this comparison using evidence from the listening log?",
      choices: [
        "Replace 'fancy' with 'prettier' and add each composer's birth city and birth year",
        "Shorten the claim to one sentence naming only the overall starting volume of each track",
        "Cite harpsichord continuo and terraced dynamics in Piece 1 versus pedaled swells in Piece 2",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two pieces from different eras, run a four-point ear scan: Instruments, Dynamics, Rhythm, and Texture. Ask yourself what instruments carry the sound (for example, harpsichord versus grand piano), whether volume jumps in blocks or glides smoothly, whether the beat drives like clockwork or bends with the phrase, and whether voices weave equally or back up one solo tune. Naming two concrete details from that four-point scan turns a vague opinion into strong historical listening analysis.",
    transfer: {
      setting: "Curating a museum audio guide",
      prompt:
        "You are writing a two-sentence placard contrasting a Classical string quartet (c. 1785) with a Romantic symphonic tone poem (c. 1880). Which comparison cites accurate style traits?",
      choices: [
        "Both works avoid clear melodies and rely exclusively on harpsichord accompaniment",
        "The Classical quartet favors crisp, balanced phrases and transparent texture, while the Romantic tone poem uses a large orchestra and dramatic dynamic swells",
        "The Classical quartet uses electric amplification, while the Romantic tone poem eliminates brass instruments",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After listening to Excerpt A (Baroque concerto) and Excerpt B (Romantic piano piece), which comparative statement accurately connects heard features to both repertories?",
      choices: [
        "Excerpt A pairs harpsichord continuo, driving pulse, and terraced dynamics, whereas Excerpt B highlights lyrical melody, gradual swells, and pedaled harmony",
        "Excerpt A pairs lush piano pedaling and flexible tempo, whereas Excerpt B relies on echoing violins and harpsichord blocks",
        "Both excerpts rely on identical terraced dynamics and continuous sixteenth-note motors without solo melody",
      ],
      correct: 0,
      rubric: {
        what: "comparing two pieces from different eras by citing specific heard style traits in instrumentation, dynamics, rhythm, and texture",
        notYet:
          "Describes pieces only with personal preference words (such as 'boring' or 'happy') without naming musical features.",
        partly:
          "Names one accurate trait for each piece but mixes up era vocabulary or leaves out how the two approaches contrast.",
        yes: "Clearly contrasts two historical repertories using accurate, observable listening evidence across instrumentation, dynamics, rhythm, or texture.",
      },
    },
  },

  // 6. ENTER NOTATION SOFTWARE (G6 notation) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.enter-notation-software": {
    materials:
      "printed 4-bar score model, music notation software or tablet app (MuseScore/Flat/NoteFlight), keyboard/mouse/switch input guide, and playback checklist",
    stimulus:
      "Target 4-Bar Digital Score (Treble Clef, 4/4, Key of G Major — 1 sharp on F#):\nm.1: G4 (quarter) – A4 (quarter) – B4 (half)\nm.2: C5 (eighth) – B4 (eighth) – A4 (quarter) – G4 (half)\nm.3: F#4 (quarter) – G4 (quarter) – A4 (quarter) – B4 (quarter)\nm.4: G4 (dotted half) – quarter rest\nSoftware Setup Checklist: 1) Treble Clef  2) Time Signature 4/4  3) Key Signature 1 sharp (G major)  4) Verify beat totals = 4 per bar  5) Audition with playback.",
    teach:
      "Entering a four-measure melody into notation software works best when you set up the musical frame BEFORE typing a single note. First choose the clef, time signature, and key signature so the program automatically applies sharps or flats and checks each measure's beat count. Next select each note duration—such as quarter, eighth, or half—before clicking or keying the pitch name so rhythms stay aligned with the printed model. Finally, press playback and follow the moving cursor against the printed score; your ears will catch a wrong octave, missed rest, or wrong key signature immediately.",
    guided: {
      prompt:
        "You are about to input the Target 4-Bar Digital Score into a notation app. Which setup step should you complete first so measure 3 plays F-sharp automatically without typing an accidental?",
      choices: [
        "Enter all notes in C major first and change the playback tempo to 120 BPM",
        "Switch the staff to bass clef so F sits on Line 4 instead of Space 1",
        "Set the clef to treble, time signature to 4/4, and key signature to one sharp (G major)",
      ],
      correct: 2,
      hint: "Look at the Software Setup Checklist on the stimulus card before entering measure 1.",
    },
    practice: {
      prompt:
        "While inputting measure 2 (C5 eighth, B4 eighth, A4 quarter, G4 half), you forget to switch the duration tool back from eighth note to quarter note on beat 2. What happens to measure 2 in the notation app?",
      choices: [
        "The app automatically changes the time signature of the entire piece to 3/4",
        "The measure comes up short of 4 beats and leaves leftover rests until durations are fixed",
        "The app raises every note in measure 2 up by one octave during playback",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each digital score playback bug to the notation-entry error that caused it.",
      pairs: [
        [
          "Measure 3 sounds F-natural instead of F-sharp in G major",
          "Key signature was left at zero sharps (C major)",
        ],
        [
          "Measure 4 cuts off after 3 beats with an extra rest showing",
          "Entered a half note instead of a dotted half note on beat 1",
        ],
        [
          "Measure 1 sounds an octave higher than the written staff",
          "Pitches were entered on G5–A5–B5 instead of G4–A4–B4",
        ],
        [
          "Beats 1 and 2 of measure 2 sound twice as slow as the model",
          "Selected quarter-note duration instead of eighth-note duration",
        ],
      ],
    },
    check: {
      prompt:
        "Inspect measure 4 of the target score: a dotted half note on G4 followed by a quarter rest. How many beats do those two symbols account for in 4/4 time?",
      choices: [
        "4 beats total: 3 beats for the dotted half note plus 1 beat for the quarter rest",
        "3 beats total: 2 beats for the dotted half note plus 1 beat for the quarter rest",
        "5 beats total: 4 beats for the dotted half note plus 1 beat for the quarter rest",
      ],
      correct: 0,
    },
    reteach:
      "Treat notation software like a digital calculator for music: it follows whatever clef, key, and duration button you currently have highlighted. Before clicking a pitch, run the quick two-step habit—'Duration first, Pitch second.' After finishing all four bars, do two checks: visually count that every bar adds up to 4 beats, then listen to the playback while pointing along on the original printed page. Any note that sounds odd or lands early tells you the exact measure and beat to fix.",
    transfer: {
      setting: "Sharing parts with a class ensemble",
      prompt:
        "You enter a 4-bar recorder duet into a notation app for classmates to practice at home, and measure 3 accidentally shows a red overflow warning with 4.5 beats. Which edit makes measure 3 valid in 4/4?",
      choices: [
        "Hide the measure barline so the extra half beat flows visually into measure 4",
        "Mute measure 3 during playback so classmates do not notice the extra beat",
        "Change the mistaken dotted quarter note back to a plain quarter note so the bar totals 4 beats",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student finishes entering the 4-bar G-major target score and checks the file before submitting. Which inspection verifies that the digital score matches the written model accurately?",
      choices: [
        "Only checking that the title is centered and the tempo slider is set to allegro",
        "Confirming treble clef, 4/4, one sharp, exact beat sums of 4 per bar, and matching pitches on playback",
        "Verifying that every note uses the same quarter-note duration and no rests appear anywhere",
      ],
      correct: 1,
      rubric: {
        what: "entering a four-measure rhythm and melody accurately into notation software with matching clef, key, durations, and playback",
        notYet:
          "Omits key or time signature setup, leaves incomplete beat counts, or submits without verifying pitches against playback.",
        partly:
          "Enters most pitches accurately in software but misses one duration value, octave placement, or key signature sharp.",
        yes: "Sets clef, time, and key signatures accurately, enters all four measures with exact pitches and beat totals, and verifies accuracy through score playback.",
      },
    },
  },

  // 7. I-IV-V ACCOMPANIMENT (G6 harmony) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.i-iv-v-accompaniment": {
    materials:
      "I–IV–V chord grid cards (keys of C, G, and F major), keyboard/ukulele/chord-app instrument, steady visual pulse bar, and AAC chord-function tiles",
    stimulus:
      "Primary Chord Function Chart:\n• I  (Tonic — Home): stable resting point that starts and concludes most phrases.\n• IV (Subdominant — Away): moves warmly away from home without sharp pull.\n• V  (Dominant — Tension): builds strong harmonic pull that resolves back to I.\nKey Reference:\n  Key of C:  I = C (C-E-G)  |  IV = F (F-A-C)  |  V = G (G-B-D)\n  Key of G:  I = G (G-B-D)  |  IV = C (C-E-G)  |  V = D (D-F#-A)\n  Key of F:  I = F (F-A-C)  |  IV = Bb (Bb-D-F) |  V = C (C-E-G)\n8-Bar Song Chart (Key of G, 4/4):  | G | G | C | G | D | C | G | G |",
    teach:
      "Hundreds of folk, pop, and ensemble songs rely on just three primary chords: I (tonic), IV (subdominant), and V (dominant). Each chord plays a distinct harmonic role—I feels like home base, IV steps away to open the phrase, and V creates musical tension that wants to resolve back to I. To switch smoothly on cue without stopping the beat, look ahead to the next barline by beat 3 and use close chord voicings (inversions) so your fingers move only one or two keys instead of jumping across the instrument.",
    guided: {
      prompt:
        "Look at the 8-Bar Song Chart in the key of G major (| G | G | C | G | D | C | G | G |). Which Roman-numeral sequence labels bars 3 through 7 accurately?",
      choices: [
        "IV – I – V – IV – I",
        "V – I – IV – V – I",
        "IV – V – I – V – IV",
      ],
      correct: 0,
      hint: "Use the Key of G row on the chart: G is I, C is IV, and D is V.",
    },
    practice: {
      prompt:
        "You are accompanying a class song in the key of F major using the pattern I – IV – V – I (one chord per measure). Which sequence of letter-name chords matches that progression?",
      choices: [
        "F – G – C – F",
        "F – C – B-flat – F",
        "F – B-flat – C – F",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each harmonic chord role or transition to its function inside a I–IV–V accompaniment.",
      pairs: [
        ["Chord I (Tonic)", "Home stability at the start and close of a phrase"],
        ["Chord IV (Subdominant)", "Gentle departure away from the home chord"],
        ["Chord V (Dominant)", "Forward tension that pulls strongly back to home"],
        ["Preparing finger shape on beat 4 before a barline", "Keeps chord transitions steady without pausing the pulse"],
      ],
    },
    check: {
      prompt:
        "A guitarist stops strumming for half a beat every time the song switches from G (I) to D (V) in bar 5. Which practice strategy solves that hesitation while keeping the ensemble steady?",
      choices: [
        "Skip the D chord completely and stay on G until the end of the song",
        "Simplify beat 4 to an open transition beat while looking ahead to land D squarely on beat 1",
        "Play bars 1–4 much louder so listeners do not notice the pause on bar 5",
      ],
      correct: 1,
    },
    reteach:
      "Think of I, IV, and V as a short neighborhood trip: I is your front porch, IV is walking down the block, and V is turning the corner with a strong pull back home. On a keyboard, you do not have to leap your whole hand to switch chords—keep a shared common tone still! For example, in C major, C–E–G (I) moves to C–F–A (IV) by keeping C anchored and lifting only two fingers, then shifts to B–D–G (V) with tiny neighboring steps.",
    transfer: {
      setting: "Backing a class sing-along",
      prompt:
        "Your group switches a campfire song from C major (C – F – G – C) into G major so everyone can sing comfortably. Which chord sequence keeps the exact same I – IV – V – I accompaniment?",
      choices: [
        "G – C – D – G",
        "G – D – C – G",
        "G – A – D – G",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An accompaniment lead sheet in C major calls for four bars of I – IV – V – I with smooth voice leading on keyboard or chord app. Which chord-voicing plan uses common tones and minimal motion while keeping every chord accurate?",
      choices: [
        "Bar 1: C–E–G | Bar 2: D–F#–A | Bar 3: G–B–D | Bar 4: C–E–G",
        "Bar 1: C–E–G | Bar 2: F–A–C (leap up an octave) | Bar 3: G–B–D (leap down two octaves) | Bar 4: C–E–G",
        "Bar 1: C–E–G | Bar 2: C–F–A | Bar 3: B–D–G | Bar 4: C–E–G",
      ],
      correct: 2,
      rubric: {
        what: "identifying and applying I, IV, and V chords cleanly in time to accompany a melody",
        notYet:
          "Selects chords outside the target key or pauses the pulse at every chord change.",
        partly:
          "Identifies I, IV, and V in C major accurately but misses IV or V in G or F major, or hesitates on barline transitions.",
        yes: "Maps I, IV, and V accurately across C, G, and F major and plans smooth on-cue changes, with live instrument accompaniment verified separately by educator observation.",
      },
    },
  },

  // 8. IDENTIFY TEXTURES (G6 listening) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.identify-textures": {
    materials:
      "texture line-drawing cards (monophonic, homophonic, polyphonic), three short audio clips, visual layer map, and AAC texture tiles",
    stimulus:
      "Musical Texture Comparison Board:\n• Monophonic (one line alone): a single unaccompanied melody—even if 30 singers sing the exact same pitches in unison or octaves, it is still ONE melodic line.\n• Homophonic (melody + accompaniment): one clear lead melody supported by chords, bass line, or rhythmic strumming moving underneath.\n• Polyphonic (interweaving melodies): two or more independent melodies sounding at the same time (such as a round/canon, fugue, or jazz frontline improvisation).\nClip Log: Clip 1 = solo flute playing a folk tune alone | Clip 2 = singer accompanied by piano chords | Clip 3 = three voices entering in a staggered canon.",
    teach:
      "Musical texture describes how many melodic lines share the listening space and how those lines relate to one another. In Grade 6, you distinguish three foundational textures: monophonic, homophonic, and polyphonic. Monophonic texture means one lone melody with zero accompaniment—crucially, an entire choir singing the exact same melody in unison is still monophonic because only one pitch line exists. Homophonic texture pairs one prominent melody with supportive chords or bass harmony. Polyphonic texture weaves two or more independent melodies together so your ear can follow multiple active tunes at once.",
    guided: {
      prompt:
        "Consult the Musical Texture Comparison Board to classify Clip 1, Clip 2, and Clip 3 from the clip log. Which ordered sequence labels all three clips accurately?",
      choices: [
        "Clip 1: homophonic | Clip 2: polyphonic | Clip 3: monophonic",
        "Clip 1: monophonic | Clip 2: homophonic | Clip 3: polyphonic",
        "Clip 1: monophonic | Clip 2: polyphonic | Clip 3: homophonic",
      ],
      correct: 1,
      hint: "Match 'solo flute alone', 'singer with piano chords', and 'staggered canon' directly to the three definitions on the board.",
    },
    practice: {
      prompt:
        "Twenty middle-school cellists play the exact same melody together in unison with no piano, percussion, or harmony parts. Which texture describes that performance?",
      choices: [
        "Monophonic texture, because all twenty players share one single melodic line",
        "Polyphonic texture, because twenty separate instruments are playing at once",
        "Homophonic texture, because low strings automatically create chordal accompaniment",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each musical example to the texture family it demonstrates.",
      pairs: [
        [
          "Solo voice singing an unaccompanied traditional ballad",
          "Monophonic texture",
        ],
        [
          "Acoustic guitar strumming chords behind a lead vocalist",
          "Homophonic texture",
        ],
        [
          "Trumpet and clarinet weaving two different independent melodies simultaneously",
          "Polyphonic texture",
        ],
        [
          "Full choir singing one melody together in strict unison without instruments",
          "Monophonic texture",
        ],
      ],
    },
    check: {
      prompt:
        "A song begins with a solo electric guitar riff alone (bars 1–4), adds a bass and drum groove supporting a lead singer (bars 5–12), and ends with two vocalists singing contrasting overlapping melodies (bars 13–20). How does the texture evolve?",
      choices: [
        "Polyphonic -> monophonic -> homophonic",
        "Homophonic -> polyphonic -> monophonic",
        "Monophonic -> homophonic -> polyphonic",
      ],
      correct: 2,
    },
    reteach:
      "Picture three ways strands of yarn can lie on a table. One single thread—or ten threads twisted tightly together along the exact same path—is monophonic. One bright main thread resting on top of a woven cloth background is homophonic. Two or three distinct colored threads braiding over and under each other in different directions is polyphonic. Whenever you listen to a recording, count independent melodies first—not total instruments!",
    transfer: {
      setting: "Analyzing a film score cue",
      prompt:
        "In a suspense scene, a solo oboe plays a quiet tune over sustained low string chords, then a French horn enters with a second, completely independent counter-melody against the oboe. What texture shift occurred?",
      choices: [
        "From monophonic to homophonic when the string chords stopped playing",
        "From homophonic to polyphonic when the independent horn counter-melody joined the oboe",
        "From polyphonic to monophonic as both wind instruments merged onto one pitch",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a listening quiz, you hear a Bach two-part keyboard invention where the left hand imitates and weaves around the right hand's melody throughout. Which identification and reasoning accurately describe its texture?",
      choices: [
        "Polyphonic texture, because the left and right hands carry two independent interweaving melodies",
        "Monophonic texture, because only one keyboard instrument is producing all the notes",
        "Homophonic texture, because the left hand always plays block chords below a right-hand tune",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing monophonic, homophonic, and polyphonic textures using how melodic lines interact rather than counting performers",
        notYet:
          "Assumes more players always means polyphonic texture or equates a single instrument automatically with monophonic texture.",
        partly:
          "Identifies solo monophony and singer-with-chords homophony accurately but struggles with unison ensembles or two-hand keyboard polyphony.",
        yes: "Accurately classifies monophonic, homophonic, and polyphonic excerpts and explains how melodic lines share musical space.",
      },
    },
  },

  // 9. LAYER TRACKS DAW (G6 composition) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.layer-tracks-daw": {
    materials:
      "3-track DAW project grid (BandLab/GarageBand/Soundtrap), tempo & key lock sheet, MIDI/loop selector cards, and accessible switch or touch controller",
    stimulus:
      "DAW 3-Track Arrangement Blueprint (Tempo: 100 BPM · Key: A Minor · Length: 8 Bars):\n• Track 1 — Drum Groove (Rhythm Foundation): steady kick on beats 1 & 3, snare on beats 2 & 4, hi-hat eighths (bars 1–8).\n• Track 2 — Synth Bass (Harmonic Anchor): long root notes A2 (bars 1–2), F2 (bars 3–4), G2 (bars 5–6), A2 (bars 7–8).\n• Track 3 — Lead Melody (Foreground): enters at bar 3 on A-minor pentatonic notes (A4–C5–D5–E5–G5) so the arrangement builds across time.\nCohesion Check: All tracks share 100 BPM, align to bar 1 on the beat grid, occupy distinct pitch registers, and follow the same chord progression.",
    teach:
      "Producing a clean three-track arrangement in a digital audio workstation (DAW) or sequencer depends on giving each track a clear musical job and locking them to the same tempo and key. A classic three-track setup combines a rhythm foundation (drums or percussion), a low harmonic anchor (bass or chords), and a foreground melody (synth, keyboard, or recorded instrument). Staggering when tracks enter—for instance, starting with drums and bass in bars 1–2 before bringing in the melody at bar 3—gives your piece shape and forward energy. Keeping each track in its own pitch register prevents low sounds from clashing and makes the whole mix easy to follow.",
    guided: {
      prompt:
        "Inspect the DAW 3-Track Arrangement Blueprint. Why does placing Track 2 (Synth Bass) around A2–G2 and Track 3 (Lead Melody) around A4–G5 improve the arrangement?",
      choices: [
        "Placing bass and melody two octaves apart forces the DAW to double the project tempo automatically",
        "Putting bass and melody in different keys creates extra rhythmic syncopation on beats 2 and 4",
        "Separating bass and melody into distinct pitch registers prevents clashing and keeps both parts clear",
      ],
      correct: 2,
      hint: "Look at the Cohesion Check line at the bottom of the blueprint regarding pitch registers.",
    },
    practice: {
      prompt:
        "A student drags a 120 BPM drum loop into a 100 BPM project without enabling tempo sync, then records an A-minor bass line and a G-major synth melody on top. What two cohesion fixes will make the three tracks lock together?",
      choices: [
        "Delete the drum track entirely and raise the master volume fader until the chords blend",
        "Match all loops to the shared 100 BPM grid and set every pitched track to the same key",
        "Move the synth melody backward by one beat and turn off the visual metronome grid",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each DAW arrangement element to the musical job it performs inside a three-track piece.",
      pairs: [
        ["Drum groove track (kick, snare, hi-hat)", "Establishes shared tempo and rhythmic feel"],
        ["Synth bass or chord pad track", "Anchors the harmony and key center in lower registers"],
        ["Lead instrument or vocal melody track", "Carries the memorable foreground musical idea"],
        ["Bringing Track 3 in at bar 3 instead of bar 1", "Shapes form by layering texture gradually"],
      ],
    },
    check: {
      prompt:
        "In a 3-track sequencer project, Track 1 (drums), Track 2 (bass), and Track 3 (melody) are all recorded on the right notes, yet the melody sounds half a beat off from the drums throughout bars 1–8. What should the producer check first?",
      choices: [
        "Whether Track 3's audio or MIDI region starts cleanly aligned on the barline grid",
        "Whether Track 1 uses acoustic drum sounds instead of electronic percussion",
        "Whether the project title includes the tempo number and composer name",
      ],
      correct: 0,
    },
    reteach:
      "Think of a three-track DAW project like a three-story building: the drums lay the concrete floor (steady beat), the bass and chords build the supporting walls (harmony), and the melody sits on the top balcony where everyone can see and hear it. Before adding effects, verify three essentials: Same Tempo (grid aligned), Same Key (matching chords and melody notes), and Separate Space (distinct registers and balanced track faders). One quick solo-and-unmute pass on each track shows immediately if any layer drifts off the grid.",
    transfer: {
      setting: "Creating a game menu loop",
      prompt:
        "You are designing an 8-bar looping menu soundtrack in a sequencer using three tracks: percussion, chord pad, and bell melody. Which edit guarantees a seamless repeat from bar 8 back to bar 1?",
      choices: [
        "Leave two beats of empty silence at the end of bar 8 so the loop pauses before restarting",
        "Stack three bass tracks in the same octave during bar 8 to mask the edit seam",
        "End every track region cleanly on beat 4 of bar 8 with a turnaround chord that leads back into bar 1",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Three students submit plans for a 3-track DAW piece in C major at 95 BPM. Which plan best demonstrates balanced, cohesive layering?",
      choices: [
        "Track 1: 110 BPM unsynced drum loop; Track 2: C-major bass; Track 3: F#-major lead synth playing nonstop",
        "Track 1: 95 BPM drum beat (bars 1–8); Track 2: C–Am–F–G chord pad (bars 1–8); Track 3: C-major lead entering at bar 3 mixed slightly above the pad",
        "Track 1: bass notes on C2–G2; Track 2: second bass on C2–F2; Track 3: third bass on C2–E2 all at maximum fader level",
      ],
      correct: 1,
      rubric: {
        what: "planning and organizing a cohesive 3-track DAW arrangement with aligned tempo, shared key, distinct registers, and balanced mix",
        notYet:
          "Combines unsynced tempos, clashing keys, or three identical low-register loops without distinct musical roles.",
        partly:
          "Layers three tracks on a shared tempo grid but leaves clashing registers or unbalanced track levels that hide the melody.",
        yes: "Organizes rhythm, harmony, and melody across three aligned tracks in a shared key and tempo with intentional entries and clear mix balance, with original DAW audio evaluated separately by educator rubric.",
      },
    },
  },

  // 10. NATURAL MINOR SCALES (G6 pitch-melody) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.natural-minor-scales": {
    materials:
      "whole-step/half-step scale cards, two-octave keyboard layout, A-minor and D-minor notation strips, and audio scale playback",
    stimulus:
      "Scale Step-Pattern Comparison:\n• Major Scale:         W – W – H – W – W – W – H   (half steps between degrees 3–4 and 7–8)\n  C Major:             C – D – E ^ F – G – A – B ^ C\n• Natural Minor Scale: W – H – W – W – H – W – W   (half steps between degrees 2–3 and 5–6)\n  A Natural Minor:     A – B ^ C – D – E ^ F – G – A   (all white keys)\n  E Natural Minor:     E – F# ^ G – A – B ^ C – D – E  (1 sharp: F#)\n  D Natural Minor:     D – E ^ F – G – A ^ Bb – C – D  (1 flat: Bb)\n  (^ marks each half step)",
    teach:
      "A natural minor scale uses a specific arrangement of whole steps and half steps—W–H–W–W–H–W–W—that creates a darker, more reflective character than a major scale. While a major scale puts its two half steps between scale degrees 3–4 and 7–8, a natural minor scale shifts both half steps lower, placing them between degrees 2–3 and 5–6. If you compare a major scale and a natural minor scale that start on the same tonic note (such as C major and C natural minor), you lower scale degrees 3, 6, and 7 by one half step. Following the W–H–W–W–H–W–W formula lets you build an accurate natural minor scale starting from any home pitch.",
    guided: {
      prompt:
        "Check the Scale Step-Pattern Comparison board for E natural minor. Why must scale degree 2 be F-sharp rather than F-natural?",
      choices: [
        "Natural minor starts with a whole step from degree 1 to 2, and E to F-sharp is a whole step",
        "Natural minor places a half step between degrees 1 and 2, which requires adding a sharp",
        "Every minor scale starting on a white key automatically adds two sharps to the bottom tetrachord",
      ],
      correct: 0,
      hint: "Look at the first step in the natural minor formula (W–H–W–W–H–W–W) starting on E.",
    },
    practice: {
      prompt:
        "You want to convert a D major scale (D – E – F# – G – A – B – C# – D) into D natural minor by lowering scale degrees 3, 6, and 7 by a half step. Which pitch set produces D natural minor?",
      choices: [
        "D – E-flat – F – G – A – B – C – D",
        "D – E – F – G – A-flat – B-flat – C# – D",
        "D – E – F – G – A – B-flat – C – D",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each scale clue to whether it describes a major scale or a natural minor scale.",
      pairs: [
        ["Half steps fall between scale degrees 2–3 and 5–6", "Natural minor scale"],
        ["Half steps fall between scale degrees 3–4 and 7–8", "Major scale"],
        ["Step pattern W – H – W – W – H – W – W", "Natural minor scale"],
        ["Step pattern W – W – H – W – W – W – H", "Major scale"],
      ],
    },
    check: {
      prompt:
        "Starting on G, a student builds G natural minor and writes: G – A – B-flat – C – D – E – F – G. Testing it against W–H–W–W–H–W–W, which note needs to be corrected?",
      choices: [
        "Raise F to F-sharp so degrees 7 to 8 form a half step",
        "Lower E to E-flat so degrees 5 to 6 (D to E-flat) form the required half step",
        "Raise B-flat to B-natural so degrees 2 to 3 form a whole step",
      ],
      correct: 1,
    },
    reteach:
      "An easy landmark for remembering natural minor is A natural minor on a keyboard: play every white key from A up to the next A. Look closely at where two white keys touch with no black key in between—B to C (steps 2 to 3) and E to F (steps 5 to 6). Those two spots lock in the natural minor blueprint (W–H–W–W–H–W–W). Whenever you move natural minor to a new starting note like D or G, keep those exact two half-step gaps at 2–3 and 5–6.",
    transfer: {
      setting: "Scoring a mystery theme on synth",
      prompt:
        "You are composing a mysterious melody in C natural minor instead of C major (C–D–E–F–G–A–B–C). Which three pitches must carry flats to form C natural minor?",
      choices: [
        "E-flat, A-flat, and B-flat (scale degrees 3, 6, and 7)",
        "D-flat, G-flat, and A-flat (scale degrees 2, 5, and 6)",
        "E-flat, F-flat, and B-flat (scale degrees 3, 4, and 7)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A theory prompt asks you to compare C major and A natural minor, then build E natural minor from scratch. Which statement is completely accurate?",
      choices: [
        "A natural minor uses one sharp (F#), while E natural minor uses all white keys with half steps at 3–4 and 7–8",
        "C major and A natural minor share the exact same step formula W–W–H–W–W–W–H starting on different letters",
        "A natural minor uses all white keys with half steps at 2–3 and 5–6, and E natural minor follows W–H–W–W–H–W–W as E–F#–G–A–B–C–D–E",
      ],
      correct: 2,
      rubric: {
        what: "building natural minor scales using W–H–W–W–H–W–W and contrasting their half-step placement with major scales",
        notYet:
          "Uses the major step pattern for minor scales or places half steps randomly without checking degrees 2–3 and 5–6.",
        partly:
          "Identifies A natural minor accurately on white keys but misses a required accidental when starting on E, D, or G.",
        yes: "Accurately constructs natural minor scales and explains how their step pattern differs from major, with live singing or instrumental playing evaluated separately by educator observation.",
      },
    },
  },

  // 11. READ BASS CLEF (G6 notation) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.read-bass-clef": {
    materials:
      "bass-clef magnetic staff board, F3 landmark strips, low-register keyboard/cello/trombone note cards, and pitch-playback app",
    stimulus:
      "Bass Clef (F Clef) Landmark Guide:\n• Clef Anchor: The two dots of the bass clef bracket Line 4 = F3 (the F below Middle C).\n• Five Lines (bottom to top):  Line 1 = G2 | Line 2 = B2 | Line 3 = D3 | Line 4 = F3 | Line 5 = A3\n• Four Spaces (bottom to top): Space 1 = A2 | Space 2 = C3 | Space 3 = E3 | Space 4 = G3\n• Ledger Line Above Staff:     1st ledger line above Line 5 = C4 (Middle C)\n4-Bar Bass Phrase (4/4, C Major):\nm.1: Space 2 (half) – Line 3 (half) | m.2: Space 3 (quarter) – Line 4 (quarter) – Space 4 (half)\nm.3: Line 4 (quarter) – Space 3 (quarter) – Line 3 (quarter) – Space 2 (quarter) | m.4: Space 2 (whole)",
    teach:
      "The bass clef—also called the F clef—is used by cello, bass, trombone, tuba, bassoon, and the left hand of the piano to read lower pitches without piles of ledger lines. Its key landmark sits right inside the clef symbol itself: the two dots surround Line 4, pinning that line permanently to F3 (the F just below Middle C). From F3, step up to Space 4 (G3), Line 5 (A3), and the first ledger line above the staff (Middle C, C4), or step down to Space 3 (E3), Line 3 (D3), Space 2 (C3), Line 2 (B2), Space 1 (A2), and Line 1 (G2). Reading by landmarks and stepwise intervals lets you decode bass-clef phrases fluently instead of guessing treble-clef names.",
    guided: {
      prompt:
        "Use the Bass Clef Landmark Guide to decode measure 1 and measure 2 of the 4-bar bass phrase (Space 2 -> Line 3 -> Space 3 -> Line 4 -> Space 4). Which five pitches are notated?",
      choices: [
        "A2 – B2 – C3 – D3 – E3",
        "C3 – D3 – E3 – F3 – G3",
        "E3 – F3 – G3 – A3 – B3",
      ],
      correct: 1,
      hint: "Anchor Line 4 as F3 (between the two clef dots), then read Space 2 as C3 and step upward line-space-line-space.",
    },
    practice: {
      prompt:
        "A sixth-grade pianist reads the left-hand bass staff and sees a four-note walking bass line on Line 1, Space 1, Line 2, and Space 2. Which letter names match those four bass-clef positions?",
      choices: [
        "G2 – A2 – B2 – C3",
        "E2 – F2 – G2 – A2",
        "F2 – G2 – A2 – B2",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each bass-clef staff position to its exact pitch name.",
      pairs: [
        ["Line 4 (framed by the two bass-clef dots)", "F3"],
        ["Space 2 (second space from the bottom)", "C3"],
        ["Line 5 (top line of the bass staff)", "A3"],
        ["First ledger line directly above the bass staff", "C4 (Middle C)"],
      ],
    },
    check: {
      prompt:
        "A student who usually plays flute (treble clef) looks at a bass-clef cello part and calls Line 4 'D' and Space 2 'A'. What reading habit caused that mix-up?",
      choices: [
        "The student read the staff upside down from Line 5 down to Line 1",
        "The student shifted every pitch up by one full octave in bass clef",
        "The student applied treble-clef note names instead of anchoring Line 4 as F3 in bass clef",
      ],
      correct: 2,
    },
    reteach:
      "Never try to translate bass clef by guessing 'two letters off from treble' in the middle of a song—anchor three solid landmarks instead! Landmark 1 is Line 4 = F3 (the clef dots literally point right at it). Landmark 2 is Space 2 = C3 (low C). Landmark 3 is the first ledger line above the staff = Middle C (C4). Almost every note in a sixth-grade bass melody sits only one or two steps away from F3, C3, or C4.",
    transfer: {
      setting: "Entering a bassline in a DAW",
      prompt:
        "You are transcribing a printed bass-clef bassline into a synth bass track: Line 1 (half), Line 3 (half), then Space 4 (whole). Which MIDI pitch sequence enters those three notes accurately?",
      choices: [
        "E2 (half), B2 (half), E3 (whole)",
        "G2 (half), D3 (half), G3 (whole)",
        "F2 (half), C3 (half), F3 (whole)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this 4-note bass-clef cadence from the bottom up: Space 1 (quarter), Line 3 (quarter), Line 1 (quarter), Space 2 (whole). Which pitch list identifies all four bass-clef notes accurately?",
      choices: [
        "A2 – D3 – G2 – C3",
        "F2 – B2 – E2 – A2",
        "C3 – F3 – B2 – E3",
      ],
      correct: 0,
      rubric: {
        what: "decoding bass-clef line, space, and Middle-C ledger-line pitch names accurately",
        notYet:
          "Applies treble-clef letter names to bass-clef staves or misidentifies the F3 clef landmark.",
        partly:
          "Names notes near Line 4 (F3) accurately but hesitates or slips on lower lines and spaces such as G2, A2, or B2.",
        yes: "Decodes all five bass-clef lines, four spaces, and Middle C accurately in phrases, with live pitched-instrument performance evaluated separately by educator observation.",
      },
    },
  },

  // 12. SIGHT-READ WITH MARKINGS (G6 notation) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.sight-read-with-markings": {
    materials:
      "unseen 8-measure sight-reading cards with printed dynamics and articulations, pre-read scan bookmark, steady visual pulse light, and playback tool",
    stimulus:
      "8-Bar Sight-Reading Scan Card (Treble Clef · 4/4 · F Major [1 flat: Bb] · Tempo: Moderato):\n• mm.1–2: marked p, slurred stepwise quarter and half notes ascending F4->A4->Bb4->A4.\n• mm.3–4: crescendo hairpin leading from p to mf, staccato quarter notes on C5–Bb4–A4–G4.\n• mm.5–6: marked f, accented half notes on F4 and C5, followed by quarter rest on beat 4 of m.6.\n• mm.7–8: decrescendo hairpin fading back to p, slurred G4–A4–G4 into whole note F4.\nPre-Read Scan (30 seconds before starting): Clef -> Key -> Meter -> Rhythmic Traps -> Dynamics & Articulations.",
    teach:
      "Sight-reading an eight-measure melody means coordinating pitches, rhythms, dynamics, and articulations together on your very first pass. Strong sight-readers never plunge straight into measure 1 blindly; they spend half a minute scanning the entire eight-bar roadmap before making a sound. During the scan, you lock in the key signature (such as B-flat in F major), spot the trickiest rhythm or rest, and map out the big expressive landmarks—where the passage starts softly, where a crescendo builds to forte, and where slurs shift to staccato. Once the steady pulse begins, keeping your eyes half a measure ahead prevents missed dynamic shifts.",
    guided: {
      prompt:
        "Before starting a first pass on the 8-Bar Sight-Reading Scan Card, you notice F major (one flat), a crescendo across mm.3–4, and accents at m.5. Which pre-read checklist catches the highest-impact pitfalls?",
      choices: [
        "Memorize only measure 1 so you can close your eyes on the first downbeat",
        "Ignore all hairpins and staccato dots on the first pass and read every note mezzo-forte",
        "Locate every B-flat, note the shift from p slurs to mf staccato in mm.3–4, and spot the m.6 beat-4 rest",
      ],
      correct: 2,
      hint: "Good first-pass sight-reading integrates pitch alterations, rests, and printed expressive markings from the start.",
    },
    practice: {
      prompt:
        "Midway through sight-reading measure 3, a player accidentally clips one B-flat as B-natural. What is the strongest sight-reading response to finish measures 4 through 8 musically?",
      choices: [
        "Stop completely, restart at measure 1, and drop all dynamic markings to concentrate on notes",
        "Keep the steady pulse moving forward into measure 4 while honoring the upcoming crescendo and accents",
        "Slow the tempo to half speed on measure 4 so every note can be double-checked before continuing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cue spotted during a pre-read scan of an 8-measure score to the action it guides during your first pass.",
      pairs: [
        [
          "One flat on Line 3 beside the treble clef",
          "Prepare to play every B as B-flat across all eight bars",
        ],
        [
          "Crescendo hairpin from p to mf across measures 3–4",
          "Gradually build volume across both measures instead of jumping loudly at once",
        ],
        [
          "Quarter rest on beat 4 of measure 6",
          "Release cleanly and count beat 4 silently before entering measure 7",
        ],
        [
          "Slur markings in mm.1–2 shifting to staccato dots in m.3",
          "Switch from connected legato flow to crisp detached notes on steady beats",
        ],
      ],
    },
    check: {
      prompt:
        "In measures 7–8 of the scan card, a decrescendo hairpin leads from f back to p under a slur ending on a whole note F4. Which first-pass plan captures every written instruction?",
      choices: [
        "Ease volume smoothly down to p while connecting G4–A4–G4 into a sustained 4-beat F4",
        "Drop abruptly to whisper-quiet before beat 1 of m.7 and shorten the final F4 to two beats",
        "Hold forte volume through m.7 and add an accent on the final whole note F4",
      ],
      correct: 0,
    },
    reteach:
      "Trying to decode eight bars one note at a time feels overwhelming—chunk the score into four two-bar phrases instead! On your pre-read scan, give each two-bar chunk a short nickname in your head: 'mm.1–2 soft and smooth,' 'mm.3–4 growing and crisp,' 'mm.5–6 bold with beat-4 silence,' 'mm.7–8 fading home.' Because your brain already knows the expressive story of each chunk, your eyes stay free to read pitches and rhythms steadily on beat.",
    transfer: {
      setting: "Auditioning for district band",
      prompt:
        "At a middle-school honor-ensemble audition, the adjudicator hands you an unseen 8-bar excerpt in G major marked mf with a sudden piano echo in bars 5–6 and staccato eighth notes in bar 7. How should you use the 30-second silent review?",
      choices: [
        "Play through the entire excerpt out loud twice before the adjudicator starts the evaluation",
        "Focus solely on naming the clef and skip scanning bars 5–8 until you arrive at them",
        "Scan for F-sharps, tap the bar-7 staccato rhythm silently, and mentally flag the sudden piano drop at bar 5",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two sixth graders describe their first-pass sight-reading approach for an 8-bar melody containing dynamics and articulations. Which plan best meets Grade 6 sight-reading expectations?",
      choices: [
        "Start immediately without scanning, stop to fix every wrong note, and add dynamics only on a second run",
        "Scan key, meter, tricky rhythms, and dynamic/articulation shifts beforehand, keep a steady pulse, and honor markings on the first pass",
        "Change every staccato note to slurred notes and play forte throughout so errors are less audible",
      ],
      correct: 1,
      rubric: {
        what: "coordinating pitches, rhythms, printed dynamics, and articulations during a first-pass scan and reading of an eight-measure melody",
        notYet:
          "Begins without scanning key or meter, stops repeatedly during reading, or omits printed dynamics and articulations.",
        partly:
          "Maintains steady pulse and mostly accurate pitches on a first pass but overlooks dynamic hairpins or articulation shifts.",
        yes: "Uses a structured pre-read scan to coordinate key signature, steady rhythm, dynamics, and articulations on a first pass, with live sight-reading performance evaluated separately by educator observation.",
      },
    },
  },

  // 13. SUBDIVIDE FOR ENTRIES (G6 rhythm-meter) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.subdivide-for-entries": {
    materials:
      "subdivision grid strips (1 & 2 & 3 & 4 & / 1 e & a), silent-pulse visual metronome, rhythm cue cards, and accessible percussion/tap or switch trigger",
    stimulus:
      "Silent Subdivision Grid (4/4 Meter — Eighth-Note Grid):\nSlot:       |  1   |  &   |  2   |  &   |  3   |  &   |  4   |  &   |\nPattern A:  | Rest | PLAY | PLAY | Rest | Rest | PLAY | PLAY | Rest |\n  (Eighth rest on 1, enter on '&' of 1; quarter rest covering '&' of 2 and beat 3 -> enter on '&' of 3)\nPattern B (Sixteenth Grid, beats 1–2): | 1 | e | & | a | 2 | e | & | a |\n  Rest on 1, e, & -> enter on 'a' of 1 -> hold into beat 2.\nCore Principle: Keep the smaller subdivision running silently inside every rest so off-beat entries land cleanly.",
    teach:
      "Entering right after a rest—or on an off-beat between main pulses—is one of the toughest skills in middle-school ensemble music if you only feel the big quarter-note beats. The secret professional musicians use is silent subdivision: dividing every beat mentally into steady smaller clicks, such as '1 & 2 & 3 & 4 &' for eighth notes or '1 e & a' for sixteenth notes. When a measure starts with an eighth rest, you feel '1' silently and enter decisively on '&'. Keeping that invisible subdivision ticking through every silence prevents early guessing and late scrambling.",
    guided: {
      prompt:
        "Inspect Pattern A on the Silent Subdivision Grid in 4/4 time. On which exact subdivision counts do the first and third played notes enter?",
      choices: [
        "The '&' of beat 1 and the '&' of beat 3",
        "Beat 1 and beat 3 directly on the main pulses",
        "Beat 2 and beat 4 directly on the main pulses",
      ],
      correct: 0,
      hint: "Trace across Pattern A from left to right and notice which columns say PLAY right after a Rest column.",
    },
    practice: {
      prompt:
        "A band measure in 4/4 opens with a quarter rest on beat 1, an eighth rest on beat 2, and an eighth note followed by a half note. Counting '1 & 2 & 3 & 4 &', on which exact syllable does the player enter?",
      choices: [
        "On beat 2, right after counting '1 &'",
        "On beat 3, after holding silence for two full beats",
        "On the '&' of beat 2, right after counting '1 & 2' silently",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each written rest combination in 4/4 to the exact subdivision count where the next note enters.",
      pairs: [
        ["Single eighth rest at the start of the bar", "Enter on '&' of beat 1"],
        ["Quarter rest + eighth rest at the start of the bar", "Enter on '&' of beat 2"],
        ["Half rest + eighth rest at the start of the bar", "Enter on '&' of beat 3"],
        ["Dotted eighth rest at the start of beat 1 (1 e &)", "Enter on 'a' of beat 1"],
      ],
    },
    check: {
      prompt:
        "In choir rehearsal, the altos repeatedly enter slightly early whenever a phrase starts after a quarter rest plus an eighth rest. Which rehearsal habit fixes the entry reliably?",
      choices: [
        "Hold their breath silently without counting until they hear the sopranos finish a word",
        "Subdivide '1 & 2' silently inside the pulse so every singer lands together on the '&' of 2",
        "Watch the floor and guess roughly half a second after beat 2 passes",
      ],
      correct: 1,
    },
    reteach:
      "Imagine stepping onto a moving escalator: if you only look every few seconds, you stumble, but if you track every single step rolling past, you step on smoothly. Silent subdivision is tracking every smaller rhythmic step rolling past inside the measure. Tap or whisper '1 & 2 & 3 & 4 &' steadily—giving the silent beats just as much care as the played notes—and your off-beat entrances will lock into place like clockwork.",
    transfer: {
      setting: "Playing off-beat ska guitar chords",
      prompt:
        "In a 4/4 reggae or ska rhythm section, the keyboardist plays short chord stabs exclusively on the off-beats ('&' of 1, '&' of 2, '&' of 3, '&' of 4) while resting on beats 1, 2, 3, and 4. Which counting grid keeps all four stabs centered?",
      choices: [
        "Subdivide '1 & 2 & 3 & 4 &' silently, feeling numbers as rests and striking only on each '&'",
        "Count only '1 – 2 – 3 – 4' and strike randomly slightly after each number",
        "Ignore the drummer's beat 1 and restart counting '1 – 2 – 3 – 4' on the first chord stab",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A snare-drum excerpt in 4/4 contains: m.1 = eighth rest, eighth note, quarter rest, quarter note, eighth rest, eighth note. Using an eighth-note subdivision grid ('1 & 2 & 3 & 4 &'), which set of counts lists EVERY sounded strike in m.1?",
      choices: [
        "Beats 1, 2, 3, and 4",
        "'&' of 1, '&' of 2, beat 3, and beat 4",
        "'&' of 1, beat 3, and '&' of 4",
      ],
      correct: 2,
      rubric: {
        what: "using silent eighth- and sixteenth-note subdivision to map and place off-beat and after-rest entries accurately",
        notYet:
          "Enters on main downbeats instead of off-beats, or skips silent rest counts altogether.",
        partly:
          "Locates off-beat entries on '&' of 1 accurately but loses track after longer combinations such as quarter rest plus eighth rest.",
        yes: "Consistently maps and explains silent subdivision counts for off-beat and after-rest entries, with live tapping or instrument entry verified separately by educator observation.",
      },
    },
  },

  // 14. SWITCH MIXED METERS (G6 rhythm-meter) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.switch-mixed-meters": {
    materials:
      "mixed-meter 3/4 and 4/4 rhythm strips, accent-grouping cards, steady quarter-note visual metronome, and tactile beat mats or switch pads",
    stimulus:
      "Mixed-Meter Phrase Board (Quarter Note Stays Constant: ♩ = ♩ at 92 BPM):\n| 3/4:  >1   2   3  | 4/4:  >1   2   3   4  | 3/4:  >1   2   3  | 4/4:  >1   2   3   4  |\nTotal Beats Across 4 Measures: 3 + 4 + 3 + 4 = 14 equal quarter-note beats.\nKey Rule: When shifting between 3/4 and 4/4, the bottom number (4) never changes, so every quarter-note beat keeps the exact same steady length—only the number of beats between downbeat accents shifts.",
    teach:
      "Mixed meter occurs when a piece changes time signature between measures—for example, alternating 3/4 and 4/4 within a single phrase. Because both 3/4 and 4/4 share the same bottom number (4), the quarter-note beat keeps the exact same steady tempo across every barline. What changes is the top number: how many beats fit inside a measure before the next strong beat 1 arrives. In the four-measure phrase above, you feel a rolling cycle of 3 + 4 + 3 + 4 (14 equal beats total), placing fresh downbeat weight right after beat 3 in a 3/4 bar and right after beat 4 in a 4/4 bar.",
    guided: {
      prompt:
        "Inspect the Mixed-Meter Phrase Board alternating 3/4 and 4/4 at 92 BPM. What happens to the length of a single quarter-note beat when crossing from measure 1 (3/4) into measure 2 (4/4)?",
      choices: [
        "Each quarter note speeds up in 4/4 so four beats squeeze into the same time as three beats",
        "Each quarter note stays the exact same length while the measure simply adds a fourth beat before the next beat 1",
        "Each quarter note slows down in 3/4 so three beats stretch out to match the length of four beats",
      ],
      correct: 1,
      hint: "Check the Key Rule on the stimulus board: look at the bottom number of both 3/4 and 4/4.",
    },
    practice: {
      prompt:
        "A four-measure dance pattern shifts meters in this order: 4/4 | 3/4 | 3/4 | 4/4. Keeping quarter notes steady, how many total quarter-note beats occur, and which beat numbers carry downbeat accents if you number all 14 beats continuously from 1 to 14?",
      choices: [
        "14 total beats; downbeat accents fall on continuous beats 1, 5, 8, and 11",
        "12 total beats; downbeat accents fall on continuous beats 1, 4, 7, and 10",
        "16 total beats; downbeat accents fall on continuous beats 1, 5, 9, and 13",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each mixed-meter counting sequence to the sequence of time signatures it represents.",
      pairs: [
        ["1-2-3 | 1-2-3-4", "3/4 followed by 4/4 (7 quarter-note beats)"],
        ["1-2-3-4 | 1-2-3", "4/4 followed by 3/4 (7 quarter-note beats)"],
        ["1-2-3 | 1-2-3 | 1-2-3-4", "3/4, 3/4, then 4/4 (10 quarter-note beats)"],
        ["1-2-3-4 | 1-2-3-4 | 1-2-3", "4/4, 4/4, then 3/4 (11 quarter-note beats)"],
      ],
    },
    check: {
      prompt:
        "During rehearsal of a piece alternating 3/4 and 4/4, one group automatically adds an invisible silent 'beat 4' at the end of every 3/4 measure. What happens to the ensemble as a result?",
      choices: [
        "The ensemble stays synchronized because extra silent beats cancel out in 4/4 bars",
        "The piece automatically shifts into a higher key signature at measure 2",
        "That group falls one full beat behind the rest of the ensemble at every 3/4 barline",
      ],
      correct: 2,
    },
    reteach:
      "Think of walking along a sidewalk made of identical concrete tiles: every step takes the exact same time. Painting a bright line every 3 tiles, then every 4 tiles, then every 3 tiles changes where the fresh stripe appears—never how wide each tile is! Keep a steady quarter-note click going in your head or on a visual pulse bar, and read one measure ahead so you know whether to turn back to '1' right after '3' or right after '4'.",
    transfer: {
      setting: "Accompanying a musical theater cue",
      prompt:
        "A middle-school stage musical number alternates two bars of 3/4 (waltz feel) with two bars of 4/4 (march feel) without any tempo change. Which rhythmic cue keeps the band and actors locked together?",
      choices: [
        "Pause for one full beat between the waltz bars and the march bars to signal the switch",
        "Keep a constant quarter-note pulse while clearly marking downbeat 1 after beat 3 in bars 1–2 and after beat 4 in bars 3–4",
        "Double the tempo during the 4/4 bars so both sections end in identical clock durations",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at this 4-measure mixed-meter score: m.1 (3/4): quarter, quarter, quarter | m.2 (4/4): half, quarter, quarter | m.3 (3/4): half, quarter | m.4 (4/4): whole. Which summary accurately checks both meter math and steady pulse?",
      choices: [
        "Each measure matches its printed beat count (3, 4, 3, 4 = 14 equal quarter beats) with constant quarter-note duration across every shift",
        "Measure 4 contains one beat too many because a whole note cannot appear after a 3/4 measure",
        "Measure 1 and Measure 3 must be played slower than Measures 2 and 4 so every bar lasts four seconds",
      ],
      correct: 0,
      rubric: {
        what: "tracking and shifting cleanly between 3/4 and 4/4 measures while preserving a constant quarter-note pulse",
        notYet:
          "Adds an extra beat to 3/4 bars or speeds up 4/4 bars so all measures feel equal in length.",
        partly:
          "Counts isolated 3/4 and 4/4 bars accurately but hesitates or inserts a pause right at the barline switch.",
        yes: "Maintains a constant quarter-note beat across 3/4 and 4/4 shifts and locates every regrouped downbeat accurately, with live stepping or tapping verified separately by educator observation.",
      },
    },
  },

  // 15. THEME AND VARIATION (G6 composition) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.theme-and-variation": {
    materials:
      "4-bar original theme notation card, variation strategy deck (rhythm, mode, texture), notation app or keyboard, and listening comparison chart",
    stimulus:
      "Theme and Variation Blueprint (4 Bars, 4/4):\n• Original Theme (C Major, Monophonic):  m.1: C4–E4–G4–E4 (quarters) | m.2: F4–A4–G4 (q, q, half) | m.3: E4–D4–C4–D4 (quarters) | m.4: E4–D4–C4 (q, q, half).\n• Variation Option 1 (Rhythmic): keeps the exact C-major melody pitches and outline, but subdivides beats into lively dotted-eighth/sixteenth and passing eighth-note rhythms.\n• Variation Option 2 (Modal): shifts the same rhythm and contour from C major into C natural minor (lowering E4->Eb4 and A4->Ab4).\n• Variation Option 3 (Textural): keeps the C-major melody intact while adding a rolling bass-clef chordal accompaniment underneath.",
    teach:
      "Theme and variation is one of music's oldest and most adaptable compositional forms—used by Mozart, Florence Price, jazz arrangers, and video-game composers alike. You begin by presenting a clear, memorable melody called the theme (A), then follow it with a variation (A') that transforms one purposeful element while keeping enough of the original skeleton that listeners still recognize the tune. Three reliable Grade 6 variation tools are rhythm (changing note durations or adding ornaments), mode (switching major to parallel minor), and texture (adding harmony, ostinato, or a counter-melody). If you change every element completely at once, you have written a brand-new song instead of a variation.",
    guided: {
      prompt:
        "Examine the Theme and Variation Blueprint. Which variation option changes the mood from bright to reflective solely by altering scale degrees 3 and 6?",
      choices: [
        "Variation Option 1, because adding passing eighth notes turns C major into minor",
        "Variation Option 3, because adding a bass chord accompaniment changes every melody pitch",
        "Variation Option 2, because lowering E4 to E-flat4 and A4 to A-flat4 shifts the theme into C minor",
      ],
      correct: 2,
      hint: "Look for the option labeled Modal and check which two pitches are lowered.",
    },
    practice: {
      prompt:
        "A composer writes a 4-bar theme in G major with simple quarter notes (G4–A4–B4–D5...) and wants to create a rhythmic variation without changing the key or texture. Which revision succeeds as a rhythmic variation?",
      choices: [
        "Discard all G-major pitches, switch to 5/4 time, and write an unrelated bass melody",
        "Keep the G4–A4–B4–D5 melodic contour in G major while transforming steady quarters into syncopated eighth-note patterns",
        "Replay the exact same quarter-note melody verbatim at the exact same tempo and volume",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each compositional revision of a 4-bar melody to the variation technique it demonstrates.",
      pairs: [
        [
          "Adding passing eighth notes and dotted rhythms along the original pitch path",
          "Rhythmic variation",
        ],
        [
          "Rewriting a bright F-major tune using F natural minor's lowered 3rd, 6th, and 7th",
          "Modal variation",
        ],
        [
          "Setting an unaccompanied solo melody above a steady cello ostinato and piano chords",
          "Textural variation",
        ],
        [
          "Keeping the 4-bar chord outline and recognizable contour across all versions",
          "Preserving thematic identity",
        ],
      ],
    },
    check: {
      prompt:
        "A student presents a theme in C major and a 'variation' that changes the melody, chord progression, time signature, length, and key all at once so classmates cannot hear any link to the theme. What revision makes it a genuine variation?",
      choices: [
        "Anchor the original melodic contour or chord structure while transforming one chosen element such as rhythm, mode, or texture",
        "Keep the completely unrelated second piece and add a louder drumbeat to connect them",
        "Delete the variation and play the original theme twice with no changes at all",
      ],
      correct: 0,
    },
    reteach:
      "Think of a variation like remixing a favorite jacket: you might add new stitching (rhythm), dye the fabric a deeper shade (mode), or layer it over a textured sweater (texture)—yet everyone still recognizes it as the same jacket! When composing your own variation, decide two things first: 'What stays recognizable from my theme?' (such as the 4-bar phrase outline or target notes on beats 1 and 3) and 'What one fresh element will I transform?'",
    transfer: {
      setting: "Arranging a game level theme",
      prompt:
        "A game composer writes a cheerful 4-bar daytime village theme in D major (melody + light acoustic guitar). For the nighttime version of the exact same village, which variation plan keeps the place recognizable while transforming the atmosphere?",
      choices: [
        "Replace the daytime tune with random unrelated drum hits so players forget the village melody",
        "Play the exact same daytime file identically so the music never reflects nighttime",
        "Keep the daytime melodic contour while shifting the mode to D natural minor and softening the accompaniment texture",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review the original C-major theme (m.1: C4–E4–G4–E4 quarters; m.2: F4–A4–G4). Which variation plan creates a genuine modal + textural variation while preserving the theme's identity?",
      choices: [
        "Keep C4–E4–G4–E4 unchanged in C major with no accompaniment and drop measures 3–4",
        "Keep the 4-bar contour and rhythm, lower E4 to E-flat4 and A4 to A-flat4 (C minor), and add sustained C-minor bass chords underneath",
        "Compose an eight-measure melody in F-sharp major with completely new leaps and unrelated harmonies",
      ],
      correct: 1,
      rubric: {
        what: "planning and composing a recognizable variation that purposefully alters rhythm, mode, or texture while preserving core theme identity",
        notYet:
          "Repeats the theme without meaningful change or writes an unrelated tune with no audible connection to the theme.",
        partly:
          "Changes one element of the theme but inconsistently applies the new mode, rhythm, or accompaniment across the full phrase.",
        yes: "Clearly explains and structures a variation that preserves recognizable theme identity while systematically transforming rhythm, mode, or texture, with original compositions evaluated separately by educator rubric.",
      },
    },
  },

  // 16. THREE-PART CANON (G6 harmony) — keys [0, 2, 1, 0, 2]
  "aivo.music.6.three-part-canon": {
    materials:
      "3-part staggered canon score (color-coded Parts 1, 2, and 3), steady visual measure counter, multitrack playback app, and AAC part-tracking cards",
    stimulus:
      "Three-Part Canon Alignment Grid (4-Bar Round in C Major, Staggered by 1 Measure):\nMeasure:  |   m.1    |   m.2    |   m.3    |   m.4    |   m.5    |   m.6    |\nPart 1:   | Phrase A | Phrase B | Phrase C | Phrase D | Phrase A | Phrase B |\nPart 2:   |  (rest)  | Phrase A | Phrase B | Phrase C | Phrase D | Phrase A |\nPart 3:   |  (rest)  |  (rest)  | Phrase A | Phrase B | Phrase C | Phrase D |\nHarmony Check at m.3: Part 1 sounds Phrase C, Part 2 sounds Phrase B, and Part 3 enters on Phrase A simultaneously—all built over a shared C-major chord cycle.",
    teach:
      "A three-part round or canon is a polyphonic piece where three independent voices perform the exact same melody starting at staggered entrances—typically one or two measures apart. Because every phrase is designed to harmonize with the other phrases above and below it, overlapping voices automatically create rich three-part harmony. The real challenge in Grade 6 is holding your own line securely when the group next to you enters with Phrase A while you are moving into Phrase B or C. Anchoring yourself to the shared pulse and tracking your own phrase sequence prevents the common mistake of drifting over onto a neighbor's part.",
    guided: {
      prompt:
        "Read down the Measure 4 column of the Three-Part Canon Alignment Grid. Which phrases are Parts 1, 2, and 3 performing simultaneously during measure 4?",
      choices: [
        "Part 1 is on Phrase D, Part 2 is on Phrase C, and Part 3 is on Phrase B",
        "All three parts are singing Phrase D together in unison",
        "Part 1 is resting, Part 2 is on Phrase D, and Part 3 is on Phrase A",
      ],
      correct: 0,
      hint: "Find the column labeled m.4 and read straight down the rows for Part 1, Part 2, and Part 3.",
    },
    practice: {
      prompt:
        "In this 4-bar canon where each new voice enters one measure later, Part 1 begins at measure 1. If every part performs the complete 4-bar melody exactly twice before stopping, which measure marks Part 3's final bar?",
      choices: [
        "Measure 8, stopping at the exact same instant as Part 1",
        "Measure 9, finishing one measure after Part 1 stops",
        "Measure 10, finishing two measures after Part 1 completes its second pass at measure 8",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each canon rehearsal habit to the musical problem it prevents.",
      pairs: [
        [
          "Tracking your own measure numbers and phrase order silently",
          "Prevents accidentally jumping onto a partner's overlapping phrase",
        ],
        [
          "Keeping a shared steady beat across all three sections",
          "Keeps staggered chord tones aligned at every barline",
        ],
        [
          "Balancing all three parts at an equal mezzo-forte level",
          "Lets listeners hear all three independent melodic entrances clearly",
        ],
        [
          "Counting Part 3's two full measures of opening rest before entering",
          "Places the third staggered entrance accurately on measure 3",
        ],
      ],
    },
    check: {
      prompt:
        "During a three-part canon, Part 2 finishes Phrase A accurately at measure 2, then gets pulled into repeating Phrase A again at measure 3 when Part 3 enters loudly beside them. What happened musically?",
      choices: [
        "Part 2 created a new four-part canon by doubling Part 1's octave",
        "Part 2 drifted off its own staggered line onto Part 3's entrance, collapsing three independent lines into two",
        "Part 2 improved the balance by waiting for Part 3 to catch up in unison",
      ],
      correct: 1,
    },
    reteach:
      "Imagine three runners jogging around the same circular track, starting ten seconds apart at the exact same pace. Runner 2 never slows down to match Runner 3's corner, nor sprints ahead to grab Runner 1's shoulder—everyone follows the same route on their own clock. When rehearsing a three-part canon, first master the whole melody solo so you know what comes after every bar without thinking, then practice against a recorded partner track (or muted/unmuted DAW layer) while keeping your eyes glued to your own color-coded phrase line.",
    transfer: {
      setting: "Recording a 3-track vocal/synth canon",
      prompt:
        "You record a 4-bar melody on Track 1 in a DAW and duplicate that audio region onto Track 2 and Track 3 to build a three-part canon staggered by two measures each. At which measure bars should Tracks 1, 2, and 3 start?",
      choices: [
        "Track 1 at bar 1, Track 2 at bar 3, and Track 3 at bar 5",
        "Track 1 at bar 1, Track 2 at bar 1, and Track 3 at bar 1",
        "Track 1 at bar 1, Track 2 at bar 2, and Track 3 at bar 6",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A choral director prepares a three-part canon staggered every two measures (Phrases A, B, C, each 2 bars long). At measure 5, Part 1 begins Phrase C, Part 2 begins Phrase B, and Part 3 enters on Phrase A. Which statement best describes what makes this three-part canon successful?",
      choices: [
        "Part 1 plays fortissimo while Parts 2 and 3 drop out whenever overlapping rhythms appear",
        "All three parts pause at measure 5 so they can align on Phrase A in monophonic unison",
        "All three parts hold a shared steady pulse and stay locked to their own staggered phrase order so Phrases A, B, and C interlock cleanly",
      ],
      correct: 2,
      rubric: {
        what: "tracking staggered entrances and maintaining an independent line inside a three-part round or canon",
        notYet:
          "Enters off the staggered cue measure or drifts immediately onto an adjacent part's phrase when overlapping voices enter.",
        partly:
          "Enters accurately on the staggered cue and holds independent phrasing briefly before slipping during dense three-part overlap.",
        yes: "Accurately maps staggered entrances, tracks measure alignment across all three parts, and explains strategies for independent line holding, with live vocal or instrumental canon performance evaluated separately by educator observation.",
      },
    },
  },

  // 17. TIES ACROSS BEAT (G6 rhythm-meter) — keys [1, 0, 2, 1, 0]
  "aivo.music.6.ties-across-beat": {
    materials:
      "syncopation tie-bridge rhythm cards, 4/4 eighth-note counting strip, adjustable slow/brisk visual metronome, and accessible percussion or switch pad",
    stimulus:
      "Syncopation & Tie-Bridge Map (4/4 Meter — Slow 72 BPM and Brisk 120 BPM):\n• Rule of a Tie: Connects two notes of the EXACT SAME pitch into one continuous duration—do NOT strike or re-articulate the second note.\n• Pattern 1 (Tie across beat 3):\n  Counts:  |  1  |  &  |  2  |  &   ===>  3  |  &  |  4  |  &  |\n  Action:  | Hit |  —  | Hit | HIT  (hold)    | Hit | Hit |  —  |\n  (Eighth note on '&' of 2 ties to eighth note on beat 3, creating a 1-beat syncopated sound starting off the beat!)\n• Pattern 2 (Tie across beat 2): eighth on 1, eighth on '&' of 1 tied to eighth on beat 2, eighth on '&' of 2, half note on beats 3–4.",
    teach:
      "A tie is a curved line joining two notes on the exact same pitch so their durations add together into one uninterrupted sound. When composers tie an off-beat note (such as the '&' of beat 2) across the next strong beat (beat 3), they create syncopation—shifting rhythmic weight onto an unexpected weak subdivision while the main beat glides silently underneath. Whether the tempo is a calm 72 BPM or a lively 120 BPM, the counting grid never changes: you attack cleanly on the '&' of beat 2, feel beat 3 quietly inside the sustained tone without striking again, and move cleanly to the '&' of beat 3.",
    guided: {
      prompt:
        "Inspect Pattern 1 on the Syncopation & Tie-Bridge Map, where the '&' of beat 2 ties directly into beat 3. What happens on beat 3?",
      choices: [
        "You strike the pitch a second time on beat 3 to emphasize the middle of the measure",
        "You sustain the note that started on '&' of beat 2 silently through beat 3 without re-striking",
        "You insert an eighth rest on beat 3 and silence the instrument completely",
      ],
      correct: 1,
      hint: "Look at the Action row under '3' in Pattern 1: notice the word '(hold)' bridging from '&' of 2.",
    },
    practice: {
      prompt:
        "A measure in 4/4 contains: quarter note (beat 1), eighth note (beat 2), eighth note ('&' of 2) TIED to a quarter note (beat 3), and quarter note (beat 4). How many total beats does that single tied sound last?",
      choices: [
        "1.5 beats (half a beat from the '&' of 2 plus one full beat from beat 3)",
        "1 beat (two eighth notes combined across beats 2 and 3)",
        "2 beats (one full beat from beat 2 plus one full beat from beat 3)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each written notation pair to how a musician realizes it rhythmically and pitch-wise.",
      pairs: [
        [
          "Curved line joining G4 ('&' of 2) to G4 (beat 3)",
          "Tie: sustain G4 continuously across beat 3 with no new attack",
        ],
        [
          "Curved line joining G4 ('&' of 2) to A4 (beat 3)",
          "Slur: move smoothly from G4 to A4 on beat 3",
        ],
        [
          "Two untied eighth notes on G4 ('&' of 2 and beat 3)",
          "Re-articulate G4 cleanly on beat 3",
        ],
        [
          "Keeping a steady foot tap or visual pulse click on beat 3 during a tie",
          "Anchors the hidden beat so '&' of 3 lands accurately at slow or brisk tempos",
        ],
      ],
    },
    check: {
      prompt:
        "When practicing Pattern 1 at a brisk 120 BPM after mastering it at 72 BPM, a student begins striking beat 3 again and loses the syncopated bounce. Which step restores the tie cleanly at the brisk tempo?",
      choices: [
        "Erase the tie from the part so the written notes match the accidental re-strike on beat 3",
        "Stop subdividing '1 & 2 & 3 & 4 &' and watch only beat 1 and beat 4 of each measure",
        "Rehearse at 96 BPM while silently nodding on beat 3 during the held note, then build up to 120 BPM",
      ],
      correct: 2,
    },
    reteach:
      "Think of a tie across a beat like holding a glowing flashlight beam across a painted sidewalk crack: the crack (beat 3) is still right there beneath your feet, so you feel yourself cross it, yet you never click the switch off and back on! To train your ear and hands, first clap the pattern with the tie removed so you feel every '&' and beat number, then glue '&' of 2 into beat 3 by pressing your hands together silently on beat 3 instead of clapping.",
    transfer: {
      setting: "Entering syncopated synth hooks",
      prompt:
        "You program a pop keyboard riff in a DAW grid (8 eighth-note boxes per bar in 4/4). You want a chord to strike on slot 4 ('&' of beat 2) and tie smoothly across slot 5 (beat 3) until slot 6 ('&' of beat 3). Which MIDI bar placement matches that syncopated tie?",
      choices: [
        "Place two separate 1-slot notes on slot 4 and slot 5 so the synth retriggers on beat 3",
        "Place one continuous 2-slot note starting on slot 4 and extending seamlessly across slot 5",
        "Leave slot 4 blank and place a single 2-slot note starting on slot 5",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Analyze Pattern 2 from the stimulus card (4/4: eighth on 1, eighth on '&' of 1 tied to eighth on beat 2, eighth on '&' of 2, half note on beats 3–4). Which count list names ONLY the counts where a fresh attack occurs?",
      choices: [
        "Beat 1, '&' of 1, '&' of 2, and beat 3",
        "Beat 1, '&' of 1, beat 2, '&' of 2, and beat 3",
        "Beat 1, beat 2, beat 3, and beat 4",
      ],
      correct: 0,
      rubric: {
        what: "identifying and sustaining syncopated notes tied across the beat accurately at slow and brisk tempos without re-articulating the tied beat",
        notYet:
          "Re-strikes the tied note on the main beat or shortens the tie and enters early on the following off-beat.",
        partly:
          "Sustains ties accurately at a slow tempo but re-strikes beat 3 or rushes the off-beat entry at a brisk tempo.",
        yes: "Maps exact attack counts and silent tied beats across slow and brisk tempos accurately, with live syncopated performance verified separately by educator observation.",
      },
    },
  },

  // 18. VAMP IMPROVISATION (G6 composition) — keys [2, 1, 0, 2, 1]
  "aivo.music.6.vamp-improvisation": {
    materials:
      "2-chord vamp backing loop (Dm – G or Am – F), scale-tone highlight strips on keyboard/barred instrument/synth app, rhythm-motif cue cards, and AAC phrase cards",
    stimulus:
      "Two-Chord Vamp Improvisation Board (4/4, Tempo: 92 BPM):\n• Backing Vamp (repeats continuously):  | Bar 1: D minor (D–F–A) | Bar 2: G major (G–B–D) |\n• Matching Scale (D Dorian — all white keys from D to D):  D – E – F – G – A – B – C – D\n• Safe Chord-Tone Targets: Bar 1 loves D, F, A; Bar 2 loves G, B, D (notice D is a shared anchor note in BOTH chords!).\n• Improvisation Craft Tools: 1) Start with a short 3–4 note motif  2) Leave intentional rests so phrases breathe  3) Repeat your motif with a small rhythmic or pitch twist.",
    teach:
      "A vamp is a short, repeating chord loop—often just two chords rocking back and forth—that creates an open groove for melodic improvisation. Improvising over a two-chord vamp does not mean hitting random keys nonstop; it means choosing notes from the shared matching scale and shaping them into clear musical phrases. On the Dm–G vamp board above, every white key of the D Dorian scale (D–E–F–G–A–B–C) fits smoothly, with D, F, and A locking into Bar 1 and G, B, and D highlighting Bar 2. Leaving intentional rests and repeating a short motif makes your invented line sound focused and musical.",
    guided: {
      prompt:
        "Inspect the Two-Chord Vamp Improvisation Board (| Dm | G |) using D Dorian (all white keys D–E–F–G–A–B–C). Which pitch is a strong chord tone inside BOTH measures of the vamp?",
      choices: [
        "F-sharp, because every two-chord vamp requires a sharp leading tone",
        "B-flat, because D minor always borrows a flat from F major",
        "D, because D serves as the root of D minor and the fifth of G major",
      ],
      correct: 2,
      hint: "Compare the pitch letters inside Dm (D–F–A) and G (G–B–D) on the stimulus board.",
    },
    practice: {
      prompt:
        "While improvising over a C major – F major two-chord vamp using the C major pentatonic scale (C – D – E – G – A), which pitch choice stays completely inside the assigned scale?",
      choices: [
        "C – D – E – F# – A – B-flat",
        "E – G – A – G – E – D – C",
        "C – E-flat – F – G – B-flat – C",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each improvisation craft choice over a two-chord vamp to its musical effect.",
      pairs: [
        [
          "Leaving a two-beat rest between two short melodic ideas",
          "Gives the solo breathing room and clear phrase boundaries",
        ],
        [
          "Repeating a 4-note rhythmic figure on slightly higher scale notes",
          "Builds melodic unity listeners can recognize and follow",
        ],
        [
          "Landing on B or G as the vamp moves into the G-major measure",
          "Highlights the harmonic shift inside the repeating chord pair",
        ],
        [
          "Restricting mallet bars or synth keys to the given five- or seven-note scale",
          "Keeps every spontaneous choice harmonically aligned with the vamp",
        ],
      ],
    },
    check: {
      prompt:
        "Two students plan four-bar solos over an Am – G vamp in A natural minor (A–B–C–D–E–F–G). Student X plays steady eighth notes nonstop across all 16 beats with no pauses; Student Y plays a 3-note motif in bar 1, rests on beats 3–4, and answers it in bar 2 using notes from A minor. Why does Student Y's plan sound more structured?",
      choices: [
        "Student Y uses motif, rest, and call-and-response phrasing inside the given scale instead of crowding every beat",
        "Student Y changes the backing track chords to C# minor halfway through bar 2",
        "Student Y eliminates all scale tones except one repeated note throughout all four bars",
      ],
      correct: 0,
    },
    reteach:
      "Think of improvising over a two-chord vamp like having a relaxed conversation with a drummer and pianist. If someone talks nonstop without taking a breath, nobody can follow their story; if they speak in short sentences with pauses, every idea lands clearly. Pick just three or four neighboring notes from the given scale first, invent a crisp two-beat rhythm, leave two beats of silence, and then answer your own idea when the second chord arrives.",
    transfer: {
      setting: "Trading 2-bar solos in jam club",
      prompt:
        "In after-school jam club, the rhythm section loops a two-chord groove: | Bar 1: Em (E–G–B) | Bar 2: Am (A–C–E) | using E minor pentatonic (E–G–A–B–D). Which 2-bar melodic idea stays inside the scale and highlights the chord shift?",
      choices: [
        "Bar 1: E–F#–G#–B (quarters) | Bar 2: C#–D#–E (quarters, quarter rest)",
        "Bar 1: B–B–B–B–B–B–B–B (eighths) | Bar 2: F-natural–Bb–Eb–Ab (quarters)",
        "Bar 1: E–G–B (quarter, quarter, half) | Bar 2: A–G–E (quarter, quarter, quarter, quarter rest)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Over the Dm (D–F–A) – G (G–B–D) vamp in D Dorian (D–E–F–G–A–B–C), which improvised 2-bar sketch stays strictly inside the given scale, uses rhythmic space, and lands on target chord tones?",
      choices: [
        "Bar 1: D–F#–A–C# (quarters) | Bar 2: G–Bb–D–F (quarters)",
        "Bar 1: D–F–A (eighth, eighth, quarter) + half rest | Bar 2: B–A–G (quarter, quarter, half)",
        "Bar 1: C#–Eb–Gb–Ab (quarters) | Bar 2: nonstop sixteenth notes across all chromatic keys",
      ],
      correct: 1,
      rubric: {
        what: "improvising structured, scale-aligned melodic motifs with intentional rests over a repeating two-chord vamp",
        notYet:
          "Chooses pitches outside the given scale or plays nonstop without pulse alignment or phrase space.",
        partly:
          "Stays within the given scale over the vamp but repeats one static note or omits clear rhythmic phrasing and rests.",
        yes: "Selects scale-aligned pitches, highlights chord-tone targets, and shapes rhythmic motifs with clear breathing room over a two-chord vamp, with live improvisation evaluated separately by educator observation.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 — 17 SKILLS
  // =========================================================================

  // 19. ANALYZE SONG PRODUCTION (G7 listening) — keys [0, 2, 1, 0, 2]
  "aivo.music.7.analyze-song-production": {
    materials:
      "annotated production timeline chart, multi-stem audio player (drums, bass, chords, vocals, effects), stereo panning diagram, and AAC production-element cards",
    stimulus:
      "Full-Track Production Breakdown — 'City Lights' (Pop/Electronic, 108 BPM, 2:40):\n• 0:00–0:16 (Intro): filtered electric piano chord loop panned center + soft vinyl texture; low-pass filter gradually opens so brightness increases.\n• 0:16–0:48 (Verse 1): crisp dry lead vocal enters center; muted bass pulse and finger snaps enter; backing synth stays tucked left and right.\n• 0:48–1:04 (Pre-Chorus): bass drops out briefly; rising snare build + reverb tail on vocal builds anticipation.\n• 1:04–1:36 (Chorus 1): full kick/snare/hi-hat groove drops in; catchy 4-note synth hook doubles the vocal hook; stacked vocal harmonies widen stereo field; rhythmic delay echoes the final word of lines 2 and 4.\n• 1:36–2:40 (Verse 2 -> Chorus 2 -> Bridge with stripped acoustic guitar -> Final Chorus -> Outro fade).",
    teach:
      "Modern popular recordings are built intentionally layer by layer, combining arrangement choices, hooks, and studio effects to guide a listener's attention across the full track. Producers create contrast by adding or removing layers—for instance, pulling the bass out during a pre-chorus so the full drum-and-bass entrance hits harder on the chorus downbeat. Hooks are short, memorable melodic, rhythmic, or lyrical ideas that return to anchor the song's identity. Studio effects shape space and movement: reverb places a voice inside a room, delay creates distinct rhythmic echoes, stereo panning spreads instruments left and right, and filter sweeps brighten or muffle a track across transitions.",
    guided: {
      prompt:
        "Inspect the 'City Lights' Production Breakdown from 0:48 to 1:36. How does the producer make Chorus 1 feel bigger and brighter than the Pre-Chorus?",
      choices: [
        "By dropping the bass during the pre-chorus, then entering full drums, synth hook, and wide vocal harmonies on the chorus",
        "By silencing every instrument except the finger snaps when Chorus 1 begins at 1:04",
        "By keeping the exact same muted bass and dry solo vocal unchanged from 0:16 through 1:36",
      ],
      correct: 0,
      hint: "Compare what is removed at 0:48–1:04 with the new layers and stereo width added right at 1:04.",
    },
    practice: {
      prompt:
        "While listening closely to a recorded pop track on headphones, you hear a lead vocal centered right between your ears, rhythmic acoustic guitar strums on the far left, electric guitar riffs on the far right, and a distinct repeated echo on the last syllable of the chorus. Which two studio techniques are you hearing?",
      choices: [
        "Key modulation and uneven time signatures",
        "Acoustic unison singing and terraced Baroque dynamics",
        "Stereo panning across the left-right field and rhythmic delay on the vocal line",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each audio production tool or element to its primary effect inside a finished recording.",
      pairs: [
        ["Reverb", "Adds realistic room depth and smooth sustain around a dry sound"],
        ["Delay", "Creates timed, distinct repeats or echoes of a phrase"],
        ["Stereo panning", "Places instruments across left, center, and right space to prevent clutter"],
        ["Melodic or rhythmic hook", "Provides the catchy recurring musical signature listeners remember"],
      ],
    },
    check: {
      prompt:
        "In Verse 1 of 'City Lights', the producer keeps the lead vocal dry and centered while panning backing synths left and right. Why does this production choice improve vocal clarity?",
      choices: [
        "Panning synths raises their pitch by an octave so they match the drum kit",
        "Clearing space in the center of the stereo image prevents backing synths from masking the lyrics",
        "Keeping a vocal dry automatically turns every synth note into a major triad",
      ],
      correct: 1,
    },
    reteach:
      "Listen to a song like an architect inspecting a stage set: first look at the layers standing onstage (who enters, who exits for contrast), next spot the spotlight star (the recurring hook), and finally notice the lighting and room acoustics (reverb space, delay echoes, left-right panning, and filter sweeps). Playing the same 30-second chorus twice—once tracking only the rhythm/bass foundation and once tracking only effects and stereo width—reveals dozens of production choices you might miss on a casual listen.",
    transfer: {
      setting: "Reviewing a student beat showcase",
      prompt:
        "A seventh-grade producer plays a 2-minute hip-hop beat where all six tracks run nonstop from 0:00 to 2:00 at identical volume, making the chorus indistinguishable from the verse. Which production revision creates strong section contrast?",
      choices: [
        "Strip out the synth hook and hi-hat during the verse, use a 1-bar drum drop before the hook, and bring all layers plus subtle delay back for the chorus",
        "Duplicate every existing track onto six more channels so all twelve tracks play nonstop at maximum loudness",
        "Remove the kick drum and snare drum from the entire recording so every section sounds equally quiet",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A listening analysis prompt asks you to explain how 'City Lights' builds energy from 0:00 to 1:36 using concrete production evidence. Which response cites layered parts, hooks, and effects accurately?",
      choices: [
        "The track builds energy solely because the lead vocalist sings steadily louder from start to finish with no layer changes",
        "The track relies strictly on monophonic acoustic cello lines and unison clapping with zero electronic processing or returning hooks",
        "The track opens with filtered piano, centers dry vocals in Verse 1, pulls bass in Pre-Chorus, and drops full drums, synth hook, and delay at Chorus 1",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how layered parts, recurring hooks, and studio effects shape contrast and focus across a full song recording",
        notYet:
          "Describes a track only with general mood words without identifying layered instruments, hooks, or production effects.",
        partly:
          "Identifies one or two instrument entrances accurately but omits how studio effects or layer dropouts shape section contrast.",
        yes: "Traces instrument layers, recurring hooks, and studio effects (reverb, delay, panning, filtering) accurately across a full recording with concrete listening evidence.",
      },
    },
  },

  // 20. ASYMMETRIC METERS (G7 rhythm-meter) — keys [1, 0, 2, 1, 0]
  "aivo.music.7.asymmetric-meters": {
    materials:
      "5/4 and 7/8 beat-grouping cards (2+3, 3+2, 3+2+2, 2+2+3), steady eighth-note visual click bar, hand percussion/switch pads, and listening clips",
    stimulus:
      "Asymmetric Meter Grouping Chart (Underlying Subdivision Stays Perfectly Equal!):\n• 5/4 Meter (5 equal quarter notes per measure):\n  - Grouped 3 + 2:  >1  2  3  |  >4  5      (macro feel: LONG – short; e.g., Paul Desmond/Dave Brubeck's 'Take Five')\n  - Grouped 2 + 3:  >1  2  |  >3  4  5      (macro feel: short – LONG)\n• 7/8 Meter (7 equal eighth notes per measure):\n  - Grouped 3 + 2 + 2:  >1 2 3  |  >4 5  |  >6 7    (LONG – short – short)\n  - Grouped 2 + 2 + 3:  >1 2  |  >3 4  |  >5 6 7    (short – short – LONG; common in Balkan rachenitsa folk dance)\n  - Grouped 2 + 3 + 2:  >1 2  |  >3 4 5  |  >6 7    (short – LONG – short)",
    teach:
      "In symmetric meters like 4/4 or 6/8, every large beat inside a measure has the exact same length. In asymmetric (or irregular) meters such as 5/4 and 7/8, measures combine UNEQUAL groups of 2s and 3s while keeping the smaller underlying pulse completely steady. In 5/4, five equal quarter notes group as either 3+2 (accents on beats 1 and 4) or 2+3 (accents on beats 1 and 3). In 7/8, seven equal eighth notes organize into one 'long' group of 3 and two 'short' groups of 2—such as 3+2+2 or 2+2+3—heard across Balkan folk dances, jazz standards, film scores, and progressive rock.",
    guided: {
      prompt:
        "Inspect the Asymmetric Meter Grouping Chart for 7/8 grouped as 3 + 2 + 2. On which eighth-note counts within each 7-pulse measure do the three group accents fall?",
      choices: [
        "Eighth-note counts 1, 3, and 5",
        "Eighth-note counts 1, 4, and 6",
        "Eighth-note counts 1, 3, and 6",
      ],
      correct: 1,
      hint: "Count 3 eighths for the first group (1-2-3), 2 eighths for the second group (4-5), and 2 eighths for the third group (6-7).",
    },
    practice: {
      prompt:
        "A concert-band ostinato in 5/4 carries a grouping instruction of 2 + 3 above measure 1. Which beat numbers receive the primary and secondary group stresses, and how do the five quarter notes relate in duration?",
      choices: [
        "Stresses fall on beats 1 and 3, while all five quarter notes stay strictly equal in length",
        "Stresses fall on beats 1 and 4, while beats 4 and 5 speed up to fit into one beat",
        "Stresses fall on beats 1, 3, and 5, while beat 2 is stretched to double length",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each asymmetric meter grouping to the macro-beat pattern (short = 2, long = 3) and accent counts it produces.",
      pairs: [
        ["5/4 grouped 3 + 2", "LONG–short; stresses on quarter beats 1 and 4"],
        ["5/4 grouped 2 + 3", "short–LONG; stresses on quarter beats 1 and 3"],
        ["7/8 grouped 2 + 2 + 3", "short–short–LONG; stresses on eighth counts 1, 3, and 5"],
        ["7/8 grouped 2 + 3 + 2", "short–LONG–short; stresses on eighth counts 1, 3, and 6"],
      ],
    },
    check: {
      prompt:
        "When clapping a 7/8 Balkan dance groove grouped 2 + 2 + 3, a student tries to make all three macro-beats last the same length, accidentally inserting an extra silent eighth note at the end of every measure. What meter did the student accidentally turn 7/8 into?",
      choices: [
        "6/8, because removing one pulse shortens the measure",
        "5/4, because five quarters equal eight eighth notes",
        "4/4 (8/8), because adding an eighth pulse turns 2+2+3 into 2+2+4 (8 eighths)",
      ],
      correct: 2,
    },
    reteach:
      "The golden rule of asymmetric meter is: 'Keep the little clicks identical; let the big chunks stay lopsided!' In 7/8, never stretch or rush the eighth notes—keep every single eighth-note tick as steady as a dripping faucet, and speak syllables that match your grouping, like '1-2, 1-2, 1-2-3' (or 'apple, apple, pine-ap-ple') for 2+2+3. Because the 3-unit group genuinely lasts 1.5 times longer than each 2-unit group, the joyful lopsided lilt appears automatically.",
    transfer: {
      setting: "Scoring an action-chase game cue",
      prompt:
        "You program a high-energy percussion loop in 7/8 (seven equal 8th-note slots per bar) using a 3 + 2 + 2 grouping for an adventure game. Which bass-drum kick placement makes the 3 + 2 + 2 grouping unmistakably audible?",
      choices: [
        "Kick on slots 1, 3, and 5 so the long group lands at the end of the bar",
        "Kick on slots 1, 4, and 6 so listeners clearly hear groups of 3, 2, and 2 eighths",
        "Kick on slots 1, 2, 3, 4, 5, 6, and 7 at identical volume so no grouping stands out",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A score excerpt switches from two bars of 5/4 (grouped 3+2) into two bars of 7/8 (grouped 2+2+3). Which reading guide prepares both meters accurately?",
      choices: [
        "In 5/4 feel equal quarter notes grouped 1-2-3 | 4-5; in 7/8 feel equal eighth notes grouped 1-2 | 3-4 | 5-6-7 with no extra pause at the barline",
        "In 5/4 accent beats 1, 2, and 5; in 7/8 slow the first two eighths down until all three groups equal three eighths",
        "In 5/4 add a sixth silent beat to even out the phrase; in 7/8 accent eighth counts 1, 4, and 6",
      ],
      correct: 0,
      rubric: {
        what: "identifying, counting, and accenting unequal beat groupings in 5/4 (3+2, 2+3) and 7/8 (3+2+2, 2+2+3, 2+3+2) while preserving equal subdivisions",
        notYet:
          "Adds an extra beat to force 5/4 or 7/8 into symmetric 4/4, or stretches short groups to match long groups.",
        partly:
          "Counts 5/4 groupings accurately but misplaces accents or loses steady eighth-note subdivision in 7/8.",
        yes: "Accurately maps equal subdivisions and unequal accent groupings across 5/4 and 7/8 patterns, with live performance verified separately by educator observation.",
      },
    },
  },

  // 21. BLUES SCALE IMPROV (G7 pitch-melody) — keys [2, 1, 0, 2, 1]
  "aivo.music.7.blues-scale-improv": {
    materials:
      "12-bar blues backing track (keys of C, G, and A), blues-scale keyboard/mallet strip, AAB phrase-structure map, and AAC motif cards",
    stimulus:
      "Blues Scale & Full-Chorus Improvisation Guide:\n• Blues Scale Formula (6 pitches):  1 – b3 – 4 – #4/b5 (Blue Note) – 5 – b7 – (8)\n  - C Blues Scale:  C – Eb – F – F#/Gb – G – Bb – C\n  - G Blues Scale:  G – Bb – C – C#/Db – D – F – G\n  - A Blues Scale:  A – C – D – D#/Eb – E – G – A\n• 12-Bar Chorus Structure (AAB Phrase Plan — 3 four-bar phrases):\n  - Bars 1–4  (Phrase A — over I7):   introduce a clear 2-bar riff, leave space in bars 3–4.\n  - Bars 5–8  (Phrase A' — over IV7 -> I7): repeat or answer your opening riff with a small twist.\n  - Bars 9–12 (Phrase B — over V7 -> IV7 -> I7): climb to a peak using the blue note (#4/b5) passing into 5 or 4, then resolve home on tonic (1).",
    teach:
      "Rooted in African American blues traditions, the six-note blues scale adds an expressive chromatic 'blue note' (#4/b5) to the minor pentatonic scale, giving the formula 1 – b3 – 4 – #4/b5 – 5 – b7. Sustaining a strong solo across an entire 12-bar chorus means shaping three connected four-bar phrases—often modeled on classic AAB blues lyrics—rather than wandering aimlessly through notes. You state a catchy short riff in bars 1–4, echo or vary it across the IV-chord lift in bars 5–8, and deliver a punchy answering line in bars 9–12 that resolves cleanly back to the tonic. Treating the blue note (#4/b5) as a tension color that slides into scale degrees 4 or 5 gives your phrasing authentic blues bite.",
    guided: {
      prompt:
        "Use the Blues Scale Formula on the guide (1 – b3 – 4 – #4/b5 – 5 – b7) to check the G blues scale. Which pitch serves as the chromatic blue note (#4/b5) between C and D?",
      choices: [
        "B-natural, sitting one half step above scale degree b3 (B-flat)",
        "E-flat, sitting one half step above scale degree 5 (D)",
        "C-sharp / D-flat, sitting directly between degrees 4 (C) and 5 (D)",
      ],
      correct: 2,
      hint: "Look at the G Blues Scale row in the stimulus and find the note labeled #4/b5 between 4 and 5.",
    },
    practice: {
      prompt:
        "You are improvising a 12-bar solo in C blues (C – Eb – F – F#/Gb – G – Bb) over a swing backing track. Which melodic plan uses the C blues scale accurately and reflects AAB chorus architecture?",
      choices: [
        "Play a steady chromatic scale from C4 up to C6 with zero rests from bar 1 through bar 12",
        "State a C–Eb–F–G riff in bars 1–2 with space in 3–4, vary it in bars 5–8, and peak on Gb->F->Eb->C across bars 9–12",
        "Use C–D–E–F–G–A–B major notes nonstop and end on B-natural in bar 12",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each element of a full-chorus blues improvisation to its musical role.",
      pairs: [
        [
          "Blue note (#4/b5, such as F#/Gb in C blues)",
          "Expressive tension pitch that resolves smoothly into scale degree 4 or 5",
        ],
        [
          "Bars 1–4 (Phrase A over the I7 chord)",
          "Introduces the core 2-bar rhythmic and melodic riff with breathing space",
        ],
        [
          "Bars 5–8 (Phrase A' moving to IV7 and back to I7)",
          "Repeats or adapts the opening motif as the harmony shifts",
        ],
        [
          "Bars 9–12 (Phrase B over V7 – IV7 – I7 turnaround)",
          "Delivers the contrasting climax and resolves cleanly to the tonic",
        ],
      ],
    },
    check: {
      prompt:
        "A student builds the A blues scale on a keyboard as A – C – D – E – F – G – A. Checking against the 1 – b3 – 4 – #4/b5 – 5 – b7 formula, which single note error slipped in?",
      choices: [
        "F-natural sits between 5 (E) and b7 (G); the true blue note sits between 4 (D) and 5 (E) as D#/Eb",
        "C-natural should be raised to C-sharp because blues scales use a major third",
        "G-natural should be raised to G-sharp to create a classical major leading tone",
      ],
      correct: 0,
    },
    reteach:
      "You do not need sixty different riffs to fill a full 12-bar blues chorus—one strong two-bar riff is enough to build an entire story! Think of bars 1–2 as 'Say your idea,' bars 3–4 as 'Let the band answer,' bars 5–6 as 'Say it again with a small twist while the IV chord rings,' and bars 9–12 as 'Give the punchline and land squarely on home base (scale degree 1).' Passing through the blue note (#4/b5) on your way to 5 or 4 adds instant blues character without ever losing the groove.",
    transfer: {
      setting: "Soloing in middle-school jazz band",
      prompt:
        "Your jazz ensemble plays a 12-bar blues in B-flat (Bb blues scale: Bb – Db – Eb – E – F – Ab). In bar 9 over the V7 chord (F7), you want to lean briefly on the blue note and resolve downward to scale degree 4, then home to tonic. Which note sequence executes that lick?",
      choices: [
        "Bb – C – D – F – G – A",
        "G – F# – D – C – B-natural",
        "E-natural -> E-flat -> D-flat -> B-flat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three student blueprints for sustaining an improvised C-blues chorus (bars 1–12). Which plan shows complete mastery of the blues scale and full-chorus phrasing?",
      choices: [
        "Uses C–D–E–G–A major pentatonic, ignores bar lines, and stops playing at bar 6",
        "Uses C–Eb–F–Gb–G–Bb, shapes three 4-bar AAB phrases with rests, uses Gb as a passing color to F or G, and resolves to C in bar 11–12",
        "Holds the single note Gb continuously for all 12 measures without rhythmic variety or resolution",
      ],
      correct: 1,
      rubric: {
        what: "applying the 6-note blues scale (1–b3–4–#4/b5–5–b7) and cohesive AAB phrasing across a complete 12-bar chorus",
        notYet:
          "Uses notes outside the blues scale, drops out before the 12-bar chorus finishes, or plays nonstop without phrase structure.",
        partly:
          "Applies accurate blues-scale pitches across most of the chorus but repeats disconnected fragments without shaping an AAB arc.",
        yes: "Selects accurate blues-scale pitches including expressive blue-note resolution and structures a complete 12-bar AAB phrase arc, with live solo improvisation verified separately by educator observation.",
      },
    },
  },

  // 22. FOLLOW ROADMAP SIGNS (G7 notation) — keys [0, 2, 1, 0, 2]
  "aivo.music.7.follow-roadmap-signs": {
    materials:
      "score roadmap chart with repeat signs, 1st/2nd endings, D.C. al Fine, and D.S. al Coda; highlighter tape; measure-order cards; and score playback",
    stimulus:
      "Musical Roadmap Navigation Chart (12 Printed Measures):\n• Repeat Signs ||:  ...  :|| -> return to the matching forward repeat (or bar 1 if none appears).\n• 1st & 2nd Endings [1.  ] [2.  ] -> play Ending 1 on Pass 1 before repeating; on Pass 2, skip Ending 1 and jump directly into Ending 2.\n• D.C. al Fine (Da Capo al Fine) -> jump back to Measure 1 ('the head') and stop at the word Fine.\n• D.S. al Coda (Dal Segno al Coda) -> jump back to the Segno sign (𝄋), play until 'To Coda', then leap straight to the Coda (⊕) closing section.\nWorked Score A (12 printed bars):  ||: mm.1–2 | [1. m.3 :|| [2. m.4 | (𝄋 at m.5) mm.5–8 ('To Coda' end of m.8) | mm.9–10 ('D.S. al Coda' end of m.10) | (⊕ Coda) mm.11–12 ||",
    teach:
      "Composers and publishers use musical roadmap signs so an ensemble can perform a long, structured piece cleanly off one or two pages instead of printing dozens of repeated measures. In Grade 7, four roadmap tools cover almost every band, choir, and orchestra score: repeat dots, first and second endings, D.C. al Fine, and D.S. al Coda. Reading a score's roadmap BEFORE playing saves everyone from train wrecks—you trace the exact measure sequence from start to finish like checking turns on a GPS route. On Worked Score A above, you play 1–2–3, repeat 1–2 and skip to 4, continue through 5–10, jump back to the Segno at 5, play 5–8, and leap from 'To Coda' straight to measures 11–12.",
    guided: {
      prompt:
        "Trace Worked Score A on the Musical Roadmap Navigation Chart from Measure 1 through Measure 4. In what exact order are those first four printed measures performed?",
      choices: [
        "1, 2, 3, then 1, 2, 4 (skipping the 1st ending on the second pass)",
        "1, 2, 3, 4, then repeat 1, 2, 3, 4 verbatim",
        "1, 2, 4, then jump back to 1, 2, 3 before entering measure 5",
      ],
      correct: 0,
      hint: "Follow the repeat dots at the end of Ending 1 (m.3), then skip Ending 1 on the repeat and land in Ending 2 (m.4).",
    },
    practice: {
      prompt:
        "A concert march has 16 printed measures: 'Fine' sits at the double barline after measure 8, and 'D.C. al Fine' sits at the end of measure 16 (with no other repeat signs). How many total measures are performed, and which measure ends the piece?",
      choices: [
        "16 measures total, stopping at measure 16 without returning to the start",
        "32 measures total, playing measures 1–16 twice completely",
        "24 measures total (1–16, then 1–8), stopping cleanly at measure 8 (Fine)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each printed musical roadmap sign to the exact navigation move it directs.",
      pairs: [
        ["D.C. al Fine", "Return to Measure 1 and stop when reaching Fine"],
        ["D.S. al Coda", "Return to the Segno (𝄋), play to 'To Coda', then jump to Coda (⊕)"],
        ["Bracket labeled 2. after a repeat barline", "Enter here on the second pass while skipping the 1st ending"],
        ["End repeat sign (:||) with no earlier start repeat (||:)", "Jump all the way back to Measure 1"],
      ],
    },
    check: {
      prompt:
        "Trace the second half of Worked Score A from measure 5 onward: Segno (𝄋) is at m.5, 'To Coda' is at the end of m.8, 'D.S. al Coda' is at the end of m.10, and the Coda (⊕) is mm.11–12. What is the exact measure order starting from m.5?",
      choices: [
        "5, 6, 7, 8, 11, 12, then 5, 6, 7, 8, 9, 10",
        "5, 6, 7, 8, 9, 10 -> jump to 5, 6, 7, 8 -> jump to 11, 12",
        "5, 6, 7, 8, 9, 10 -> jump back to Measure 1 and play straight to 12",
      ],
      correct: 1,
    },
    reteach:
      "Remember the two Italian initials with a quick memory hook: D.C. stands for Da Capo—'the Cap' on top of your head, meaning the very TOP (Measure 1)! D.S. stands for Dal Segno—'the Sign,' meaning jump to the fancy S-shaped Segno symbol (𝄋) parked partway down the page! And remember: on the very FIRST pass through a score, you walk right past 'To Coda' and keep going until you actually hit 'D.S. al Coda'—only on the return trip do you take the 'To Coda' exit ramp!",
    transfer: {
      setting: "Preparing a sheet-music lead sheet",
      prompt:
        "A pop vocal lead sheet places a Segno at Verse 2 (m.17), 'To Coda' at the end of Chorus 2 (m.32), 'D.S. al Coda' at the end of the Bridge (m.40), and an 8-bar Coda outro (mm.41–48). On your first pass through measure 32, what should you do?",
      choices: [
        "Walk past 'To Coda' straight into the Bridge (mm.33–40), and only take the 'To Coda' exit to m.41 after returning from the D.S.",
        "Leap immediately from m.32 to the Coda at m.41 and skip the Bridge completely",
        "Stop performing at m.32 because 'To Coda' functions the same as 'Fine'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this 10-bar score roadmap carefully: m.1–4 (Fine at end of m.4) | ||: m.5–6 | [1. m.7 :|| [2. m.8 | m.9–10 (D.C. al Fine at end of m.10). Which measure sequence accurately lists the ENTIRE performance from start to finish?",
      choices: [
        "1–4, 5–6, 7, 8, 9–10, then stop at measure 10",
        "1–4, 5–6, 8, 5–6, 7, 9–10, then 5–6, 8",
        "1–4, 5–6, 7, 5–6, 8, 9–10, then 1–4 (Fine)",
      ],
      correct: 2,
      rubric: {
        what: "tracing exact measure order through repeat signs, 1st/2nd endings, D.C. al Fine, and D.S. al Coda without hesitation",
        notYet:
          "Plays through repeat bars or 1st endings without jumping, or confuses D.C. (Measure 1) with D.S. (Segno sign).",
        partly:
          "Navigates simple repeats and 1st/2nd endings accurately but takes 'To Coda' on the first pass or overlooks 'Fine' after a D.C.",
        yes: "Accurately maps complete performance measure orders across repeats, 1st/2nd endings, D.C. al Fine, and D.S. al Coda, with live ensemble reading verified separately by educator observation.",
      },
    },
  },

  // 23. HEAR I-IV-V (G7 harmony) — keys [1, 0, 2, 1, 0]
  "aivo.music.7.hear-i-iv-v": {
    materials:
      "familiar-song harmonic listening clips (I–IV–V progressions), bass-line contour cards, I/IV/V visual cue paddles or AAC chord buttons, and keyboard reference",
    stimulus:
      "Ear-Training Anchor Guide — Hearing I, IV, and V in Real Time:\n• Bass Root Cue (in Major):  I = scale degree 1 (Do) | IV = scale degree 4 (Fa, leaps up a 4th from Do) | V = scale degree 5 (Sol, steps up from Fa or leaps down a 4th from Do).\n• Functional Ear Cue:\n  - I (Tonic): settled, stable home base—feels finished.\n  - IV (Subdominant): warm, open lift away from home (think of the opening two notes of 'Here Comes the Bride' = 1 -> 4).\n  - V (Dominant): bright, active tension carrying scale degree 7 (Ti) that pulls strongly back to I.\nListening Log — 8-Bar Familiar Folk Progression (4/4):\n  Bar 1: home (I) | Bar 2: home (I) | Bar 3: warm lift up a 4th (IV) | Bar 4: settles back home (I)\n  Bar 5: bright tension pulling forward (V) | Bar 6: steps down gently (IV) | Bar 7: bright tension (V) | Bar 8: resolved home (I).",
    teach:
      "Recognizing I, IV, and V chords by ear in a familiar song turns passive listening into active musicianship. Rather than guessing from the high melody alone, train your ear to track TWO linked signals: the lowest bass pitch (moving among scale degrees 1, 4, and 5) and the harmonic 'gravity' of each bar. Chord I feels completely settled at home, chord IV lifts warmly upward by a fourth without demanding an immediate return, and chord V builds bright forward tension—fueled by the leading tone—that wants to resolve back to I. Signaling each change cleanly right on the barline proves your ear is predicting and feeling harmonic rhythm in real time.",
    guided: {
      prompt:
        "Use the Ear-Training Anchor Guide to diagnose a 4-bar folk excerpt you hear: Bar 1 settles on home (Do), Bar 2 lifts warmly up a fourth in the bass (Fa), Bar 3 steps up one scale degree into strong tension (Sol), and Bar 4 resolves home (Do). Which Roman-numeral chart matches what you heard?",
      choices: [
        "I – V – IV – I",
        "I – IV – V – I",
        "IV – I – V – IV",
      ],
      correct: 1,
      hint: "Map the bass scale degrees Do -> Fa -> Sol -> Do directly to I, IV, and V on the anchor guide.",
    },
    practice: {
      prompt:
        "During an ear-training playback in G major, the bass stays on G for two bars, drops down a fourth to D in bar 3 creating strong pull, and resolves back up to G in bar 4. Which chord progression did the recording play?",
      choices: [
        "I – I – V – I (G – G – D – G)",
        "I – I – IV – I (G – G – C – G)",
        "I – IV – V – IV (G – C – D – C)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each aural bass or harmonic-feeling cue to the primary chord (I, IV, or V) it signals.",
      pairs: [
        [
          "Bass anchors on scale degree 1 (Do) with settled resting closure",
          "Chord I (Tonic)",
        ],
        [
          "Bass leaps up a perfect 4th to scale degree 4 (Fa) with a warm open lift",
          "Chord IV (Subdominant)",
        ],
        [
          "Bass hits scale degree 5 (Sol) with strong leading-tone pull back home",
          "Chord V (Dominant)",
        ],
        [
          "Bass steps smoothly upward by one whole step from Fa to Sol across bars 5–6",
          "Motion from IV to V",
        ],
      ],
    },
    check: {
      prompt:
        "A listener hears a familiar song move away from tonic in bar 3 and isn't sure whether the new chord is IV or V. What quick inner-ear test distinguishes IV from V reliably?",
      choices: [
        "Count how many snare drum backbeats occur across bar 3 and compare with bar 1",
        "Check whether the singer's melody phrase uses more than five syllables inside bar 3",
        "Hear whether the chord lifts openly to step up higher (IV) or pulls sharply back home (V)",
      ],
      correct: 2,
    },
    reteach:
      "Your secret weapon for hearing chords is listening to the BOTTOM of the band—the bass line! Hum the steady home note (Do) silently as the song plays. When the chord changes, notice whether the home note STILL fits inside the new chord: Do is actually part of BOTH I (1–3–5) and IV (4–6–1), so holding Do over IV sounds smooth and consonant! By contrast, Do clashes gently against V (5–7–2) and wants to slip down a half step to Ti—giving V its unmistakable pull.",
    transfer: {
      setting: "Learning a cover song by ear",
      prompt:
        "Your middle-school rock combo wants to play a classic three-chord song ('Twist and Shout' or 'La Bamba') by ear in C major. You hear each 2-bar loop start on home, lift warmly up a 4th on beat 3, and climb one step higher in the bass on beat 1 of bar 2 before cycling back home. Which chord loop are you hearing?",
      choices: [
        "C – G – F (I – V – IV)",
        "C – F – G (I – IV – V)",
        "F – C – G (IV – I – V)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review the 8-bar Listening Log in the stimulus (Bar 1: home | Bar 2: home | Bar 3: lift up a 4th | Bar 4: home | Bar 5: bright tension | Bar 6: gentle step down | Bar 7: bright tension | Bar 8: home). Which cue sequence signals every chord change accurately on time?",
      choices: [
        "I – I – IV – I – V – IV – V – I",
        "I – IV – I – V – IV – I – V – I",
        "I – I – V – I – IV – V – IV – I",
      ],
      correct: 0,
      rubric: {
        what: "identifying I, IV, and V chords by ear using bass motion and harmonic pull and signaling changes accurately in time",
        notYet:
          "Guesses chord numerals without tracking bass movement or confuses settled tonic bars with tension dominant bars.",
        partly:
          "Identifies tonic (I) accurately by ear and detects when a chord changes, but occasionally swaps IV and V.",
        yes: "Accurately distinguishes I, IV, and V by ear via bass motion and harmonic tension and maps timely change cues, with live in-time signaling verified separately by educator observation.",
      },
    },
  },

  // 24. IDENTIFY SCALE TYPES (G7 pitch-melody) — keys [2, 1, 0, 2, 1]
  "aivo.music.7.identify-scale-types": {
    materials:
      "three-family scale comparison cards (major, natural minor, major pentatonic), keyboard diagram, audio scale-comparison clips, and AAC scale-family tiles",
    stimulus:
      "Three Scale Families — Ear & Written Step-Pattern Reference:\n1) Major Scale (7 distinct pitches):           W – W – H – W – W – W – H\n   • Example (G Major):  G – A – B ^ C – D – E – F# ^ G   (two half steps: 3–4 and 7–8; bright, strong leading-tone pull)\n2) Natural Minor Scale (7 distinct pitches):   W – H – W – W – H – W – W\n   • Example (E Natural Minor): E – F# ^ G – A – B ^ C – D – E   (two half steps: 2–3 and 5–6; darker minor 3rd)\n3) Major Pentatonic Scale (5 distinct pitches): W – W – m3 – W – m3  (degrees 1 – 2 – 3 – 5 – 6)\n   • Example (C Major Pentatonic): C – D – E – [skip F] – G – A – [skip B] – C  (ZERO half steps; open, resonant skips of a minor 3rd)",
    teach:
      "Musicians recognize major, natural minor, and major pentatonic scales using two complementary clues: what they hear and how the written step pattern behaves. Major and natural minor both contain seven distinct pitches per octave and two half steps, yet major places its half steps at 3–4 and 7–8 (producing a bright major third and leading tone), while natural minor shifts them to 2–3 and 5–6 (producing a darker minor third). Major pentatonic stands apart immediately in both ears and eyes: it contains only FIVE distinct pitches (scale degrees 1, 2, 3, 5, and 6), omits scale degrees 4 and 7 so there are zero half steps, and features two open three-half-step leaps (minor thirds).",
    guided: {
      prompt:
        "Inspect the Three Scale Families Reference. You see a written five-note ascending scale: G – A – B – D – E – (G). Counting its distinct pitches and step sizes (W – W – m3 – W – m3), which scale family is shown?",
      choices: [
        "G major scale, because it begins on G and climbs through B-natural to the octave",
        "G natural minor scale, because it skips two pitches between G and the upper octave",
        "G major pentatonic, because it uses five pitches with degrees 4 and 7 omitted and no half steps",
      ],
      correct: 2,
      hint: "Count how many unique note names appear before the octave repeats and check whether any half steps exist.",
    },
    practice: {
      prompt:
        "You hear an ascending seven-note scale starting on D: D – E – F – G – A – B-flat – C – D. Checking both its dark minor third (D to F) and written spacing (W–H–W–W–H–W–W), which scale is it?",
      choices: [
        "D major pentatonic scale",
        "D natural minor scale",
        "D major scale",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each written or heard scale clue to the correct scale family.",
      pairs: [
        ["F – G – A – C – D – (F) with zero half steps", "Major pentatonic scale"],
        ["F – G – A – Bb – C – D – E – F (W–W–H–W–W–W–H)", "Major scale"],
        ["C – D – Eb – F – G – Ab – Bb – C (W–H–W–W–H–W–W)", "Natural minor scale"],
        ["Five black keys on a piano played in order from F# up to F#", "Major pentatonic scale"],
      ],
    },
    check: {
      prompt:
        "A student hears a scale with two clear 3-half-step gaps (minor thirds) and NO semitone tension anywhere, yet labels it 'Major' because it sounds bright and open. Which evidence corrects the identification?",
      choices: [
        "Major has 7 pitches and two half steps; a bright 5-pitch scale with no half steps is major pentatonic",
        "Any scale containing a skip larger than a whole step is automatically classified as natural minor",
        "Major scales never contain more than five notes when played ascending across a single keyboard octave",
      ],
      correct: 0,
    },
    reteach:
      "Use a quick two-step detective test whenever you hear or read a scale. Question 1: Count the distinct notes before the home note returns—if there are 5 notes with smooth wide skips and no half steps at all, you have nailed MAJOR PENTATONIC! Question 2: If there are 7 notes, zoom in on notes 1–2–3 at the very bottom: W–W (a bright major third like C–D–E) points straight to MAJOR, while W–H (a darker minor third like A–B–C) points straight to NATURAL MINOR.",
    transfer: {
      setting: "Analyzing traditional folk melodies",
      prompt:
        "Many traditional Chinese guzheng melodies, Appalachian ballads, and West African kora patterns rely on a 5-note pitch set such as D – E – F# – A – B with no half steps. Which scale family explains their open, non-clashing resonance?",
      choices: [
        "D natural minor, because its lowered 7th creates seven steps",
        "D major, because F# automatically forces seven pitches including G and C#",
        "D major pentatonic, using degrees 1, 2, 3, 5, and 6 so no half-step dissonances occur",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Identify all three written scales accurately:\nScale X: A – B – C# – D – E – F# – G# – A\nScale Y: A – B – C# – E – F# – (A)\nScale Z: A – B – C – D – E – F – G – A",
      choices: [
        "X = A natural minor | Y = A major | Z = A major pentatonic",
        "X = A major | Y = A major pentatonic | Z = A natural minor",
        "X = A major pentatonic | Y = A natural minor | Z = A major",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing major, natural minor, and major pentatonic scales using both auditory character and written step-pattern counts",
        notYet:
          "Confuses pentatonic pitch counts with seven-note scales or does not check half-step locations between major and minor.",
        partly:
          "Distinguishes 5-note pentatonic scales from 7-note scales accurately but mixes up major and natural minor step formulas.",
        yes: "Reliably identifies major, natural minor, and major pentatonic scales using both heard intervals and written step patterns.",
      },
    },
  },

  // 25. LAYER CONTRASTING PATTERNS (G7 rhythm-meter) — keys [0, 2, 1, 0, 2]
  "aivo.music.7.layer-contrasting-patterns": {
    materials:
      "two-layer 32-beat percussion grid (8 bars of 4/4), contrasting timbres (low drum/woodblock or digital drum pads), steady visual beat indicator, and AAC cue strip",
    stimulus:
      "Two-Layer Contrasting Rhythm Grid (4/4 · 32 Beats = 8 Measures · Shared Tempo: 96 BPM):\nBeat Slot (1 bar):   |  1  |  &  |  2  |  &  |  3  |  &  |  4  |  &  |\nLayer A (Low Drum):  |  X  |  —  |  —  |  X  |  X  |  —  |  —  |  —  |   (repeats 8 times = 32 beats)\nLayer B (Woodblock): |  —  |  X  |  X  |  —  |  —  |  X  |  X  |  X  |   (repeats 8 times = 32 beats)\nComposite Groove:    |  A  |  B  |  B  |  A  |  A  |  B  |  B  |  B  |   (Every eighth-note slot stays active without collisions!)",
    teach:
      "Layering two contrasting rhythmic patterns—and holding your own part steadily for a full 32-beat cycle (eight measures of 4/4)—is the foundation of ensemble percussion, drum-line writing, and groove production. Contrasting layers work best when they complement each other in BOTH rhythm and timbre: for example, a low drum striking grounded beats 1, '&' of 2, and 3 while a crisp woodblock fills the surrounding off-beats. Notice on the composite groove line above that Layers A and B interlock like puzzle pieces without stepping on each other. Holding your layer steadily across 32 beats depends on feeling the shared downbeat with your partner while resisting the urge to imitate their accents.",
    guided: {
      prompt:
        "Inspect the Two-Layer Contrasting Rhythm Grid. Which eighth-note counts carry Layer A (Low Drum), and how does Layer B (Woodblock) contrast with it?",
      choices: [
        "Layer A strikes beat 1, '&' of 2, and beat 3, while Layer B fills the opposite open slots ('&' of 1, beat 2, '&' of 3, beat 4, '&' of 4)",
        "Layer A and Layer B strike the exact same counts on every single beat so they reinforce each other in unison",
        "Layer A plays only in measures 1–4 while Layer B waits silently until measure 5 to enter",
      ],
      correct: 0,
      hint: "Compare the X marks in the Layer A row and the Layer B row across the eight slots of one bar.",
    },
    practice: {
      prompt:
        "Two partners plan to hold their 1-bar contrasting patterns steadily for 32 total beats in 4/4 time. How many complete repetitions of a 1-bar pattern make up 32 beats, and why should both partners agree on a clear visual or counted beat 1?",
      choices: [
        "4 repetitions make 32 beats, and partners should play at independent tempos so each layer stands out",
        "16 repetitions make 32 beats, and partners should pause for one rest beat after every repetition",
        "8 repetitions make 32 beats, and a shared downbeat keeps both contrasting layers aligned across the whole cycle",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rhythmic-layering rehearsal strategy to how it strengthens a 32-beat two-part groove.",
      pairs: [
        [
          "Pairing a deep hand drum with a crisp shaker or rim click",
          "Creates timbre contrast so listeners easily separate both layers",
        ],
        [
          "Auditioning the interlocking composite sound (A–B–B–A–A–B–B–B)",
          "Helps players hear how their part fits around the partner rather than fighting it",
        ],
        [
          "Keeping a steady foot pulse or visual bar counter on beats 1–2–3–4",
          "Prevents tempo drift or skipping beats across 8 measures",
        ],
        [
          "Placing accents in Layer B where Layer A rests",
          "Creates rhythmic complementarity instead of dense rhythmic collisions",
        ],
      ],
    },
    check: {
      prompt:
        "Around beat 17 (measure 5) of a 32-beat duet, Partner B starts unconsciously mimicking Partner A's low-drum rhythm whenever Partner A plays loudly. Which adjustment helps Partner B maintain independence?",
      choices: [
        "Switch Partner B to the exact same rhythm as Partner A so the two parts match from bar 5 to bar 8",
        "Anchor Partner B to the silent eighth-note subdivision and the composite interlock while balancing Partner A's volume",
        "Speed up Partner B slightly so Partner B finishes all 32 beats ahead of Partner A",
      ],
      correct: 1,
    },
    reteach:
      "When two rhythms run side by side, do not try to block your partner's sound out—plug your ears INTO the puzzle instead! Look at the Composite Groove row on the grid: your partner's hit on beat 1 acts like a trampoline launching your entrance on '&' of 1. Practicing first at a calm 76 BPM for four bars (16 beats), then doubling to eight bars (32 beats) while silently tracking measure numbers 1 through 8 makes rhythmic independence feel steady and natural.",
    transfer: {
      setting: "Building a two-part drum-machine beat",
      prompt:
        "In a sequencer step-grid (8 eighth-note steps per bar across 8 bars = 32 beats), Track 1 kicks on steps 1 and 5 (beats 1 and 3). Which contrasting Track 2 snare/clap layer interlocks cleanly across all 32 beats?",
      choices: [
        "Place Track 2 hits on steps 3, 6, and 7 (beat 2, '&' of 3, beat 4) across all 8 bars at the same tempo",
        "Place Track 2 hits strictly on steps 1 and 5 on top of Track 1 so no contrast occurs",
        "Set Track 2 to a 3/4 loop while Track 1 stays in 4/4 without planning a cycle alignment",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seventh graders design a 32-beat contrasting rhythm duet in 4/4. Which pairing creates genuinely contrasting, interlocking layers that stay steady for all eight measures?",
      choices: [
        "Layer 1 plays quarter notes on 1-2-3-4; Layer 2 also plays quarter notes on 1-2-3-4 on an identical drum for 4 bars",
        "Layer 1 plays at 100 BPM; Layer 2 plays at 112 BPM so the two patterns constantly drift apart",
        "Layer 1 (low tom) plays steady dotted-quarter/eighth pulses on 1, '&' of 2, and 4; Layer 2 (claves) plays contrasting syncopated hits on '&' of 1, 2, and 3 across 8 locked measures",
      ],
      correct: 2,
      rubric: {
        what: "designing and maintaining a contrasting rhythmic layer aligned with a partner's pattern across a steady 32-beat cycle",
        notYet:
          "Copies the partner's rhythm, loses the shared downbeat after one measure, or miscounts the 8-bar (32-beat) length.",
        partly:
          "Holds a contrasting layer accurately for 8–16 beats before drifting in tempo or slipping onto the partner's accents.",
        yes: "Maps complementary rhythmic and timbre contrast accurately across a 32-beat cycle and identifies ensemble alignment cues, with live partner performance verified separately by educator observation.",
      },
    },
  },

  // 26. MAP POP SONG FORM (G7 listening) — keys [1, 0, 2, 1, 0]
  "aivo.music.7.map-pop-song-form": {
    materials:
      "pop-song timestamp listening template, audio player with elapsed-time counter, color-coded section cards (Intro, Verse, Pre-Chorus, Chorus, Bridge, Outro), and AAC form tiles",
    stimulus:
      "Timestamped Pop Song Form Map — 'Paper Airplane' (Total Length: 3:08):\n• 0:00–0:14  Intro       — acoustic guitar arpeggio sets key and 112 BPM tempo; no lead vocal.\n• 0:14–0:44  Verse 1     — solo voice introduces story lyrics over light guitar and bass.\n• 0:44–1:12  Chorus 1    — full drums enter; main title hook ('Paper airplane, catch the wind') returns with fuller harmonies.\n• 1:12–1:42  Verse 2     — texture thins back; new story lyrics sing over the same verse chord loop.\n• 1:42–2:10  Chorus 2    — returns to full drums and the exact same title hook lyrics and melody.\n• 2:10–2:32  Bridge      — shifts to a brand-new chord progression and contrasting higher melody appearing only once.\n• 2:32–2:56  Chorus 3    — explosive return to the familiar title hook with full band.\n• 2:56–3:08  Outro       — drums drop out; solo acoustic guitar echoes the intro riff and resolves.",
    teach:
      "Mapping a popular song's form with accurate timestamps creates an audio index that lets any listener jump straight to returning hooks or contrasting sections. Each standard pop section carries clear sonic clues: the Intro establishes mood and tempo before the singer enters; Verses tell evolving story lyrics over a lighter musical bed; the Chorus repeats the same core hook, title lyric, and fullest texture; the Bridge introduces a one-time harmonic and melodic departure (usually after Chorus 2) to refresh the ear before the final Chorus; and the Outro brings the track to a smooth close.",
    guided: {
      prompt:
        "Inspect the 'Paper Airplane' Form Map. Which two timestamps mark where the song shifts into a completely new chord progression and contrasting melody that happens only once, and then returns to the final title hook?",
      choices: [
        "0:14 (Verse 1) and 1:12 (Verse 2)",
        "2:10 (Bridge) and 2:32 (Chorus 3)",
        "0:00 (Intro) and 2:56 (Outro)",
      ],
      correct: 1,
      hint: "Find the section labeled Bridge and the final Chorus immediately following it on the stimulus map.",
    },
    practice: {
      prompt:
        "You listen to an unfamiliar pop track and log: at 1:18 the full drum kit drops back to just voice and piano with new story lyrics, and at 1:48 the exact melody and title lyric from 0:48 explode back with full band. Which two form labels belong at 1:18 and 1:48?",
      choices: [
        "1:18 = Verse 2; 1:48 = Chorus 2",
        "1:18 = Outro; 1:48 = Intro",
        "1:18 = Chorus 2; 1:48 = Verse 1",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each listening clue from a pop recording to the song-form section it identifies.",
      pairs: [
        ["Opening instrumental riff setting tempo and key before lyrics start", "Intro"],
        ["Same musical accompaniment with changing storytelling lyrics each time", "Verse"],
        ["Returning title hook with the fullest arrangement and repeating lyrics", "Chorus"],
        ["One-time contrasting chord progression and fresh melody before the final hook", "Bridge"],
      ],
    },
    check: {
      prompt:
        "On 'Paper Airplane', a student writes 'Chorus 1: 0:14–1:12' and combines Verse 1 and Chorus 1 into one big label. What clear sonic boundary at 0:44 shows those are two distinct sections?",
      choices: [
        "The recording pauses completely for five seconds of silence before resuming at 0:49",
        "The tempo drops permanently from 112 BPM down to 40 BPM right at the 0:44 downbeat",
        "At 0:44 full drums enter and the lyrics switch from verse storytelling into the title hook",
      ],
      correct: 2,
    },
    reteach:
      "When time-mapping a song, keep your thumb over the pause button and listen for 'doors opening'—moments where drums kick in, lyrics repeat the song title, or chords suddenly head somewhere brand new. Label the repeating centerpiece first (every Chorus has the same catchy lyrics and melody), notice the storytelling sections sitting right before Choruses 1 and 2 (Verses 1 and 2), and spot the one-time surprise turn before the big finale (the Bridge). Double-check that your timestamps read continuously with no unexplained gaps!",
    transfer: {
      setting: "Editing music for a school video",
      prompt:
        "A video editor needs a clean 28-second clip of the main hook from 'Paper Airplane' (see map above) and a 12-second quiet ending clip with no drums. Which two timestamp windows should the editor export?",
      choices: [
        "0:00–0:14 for the main hook and 2:10–2:32 for the quiet ending",
        "0:44–1:12 (Chorus 1) for the 28-second hook and 2:56–3:08 (Outro) for the 12-second quiet ending",
        "0:14–0:44 (Verse 1) for the 28-second hook and 1:42–2:10 (Chorus 2) for the quiet ending",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate listens to a 2:50 song and submits this timestamp map:\n0:00–0:12 Intro | 0:12–0:42 Verse 1 | 0:42–1:10 Chorus 1 | 1:10–1:40 Verse 2 | 1:40–2:08 Chorus 2 | 2:08–2:26 [unlabeled: new chords, fresh melody, never repeats] | 2:26–2:40 Chorus 3 | 2:40–2:50 [unlabeled: vocals end, guitar fades].\nWhich labels complete the map accurately?",
      choices: [
        "2:08–2:26 = Bridge; 2:40–2:50 = Outro",
        "2:08–2:26 = Verse 3; 2:40–2:50 = Chorus 4",
        "2:08–2:26 = Intro; 2:40–2:50 = Bridge",
      ],
      correct: 0,
      rubric: {
        what: "mapping a popular song's form (intro, verse, chorus, bridge, outro) with accurate timestamps and structural listening cues",
        notYet:
          "Lists vague time markers or mislabels repeating choruses and one-time bridges interchangeably.",
        partly:
          "Identifies intro, chorus, and outro accurately with timestamps but blurs verse boundaries or misses the contrasting bridge.",
        yes: "Produces a continuous, accurate timestamp map distinguishing intro, verses, returning choruses, contrasting bridge, and outro using concrete sonic cues.",
      },
    },
  },

  // 27. MELODIES WITH ACCIDENTALS (G7 pitch-melody) — keys [2, 1, 0, 2, 1]
  "aivo.music.7.melodies-with-accidentals": {
    materials:
      "treble-staff accidental rule chart (#, b, ♮), chromatic keyboard reference, 4-bar score excerpts with barline resets, and score-playback app",
    stimulus:
      "Accidental Scope Rules (Key of C Major — zero sharps/flats in key signature):\n• Rule 1 (Within One Measure): A printed sharp (#), flat (b), or natural (♮) alters ONLY that specific staff line/space for the REMAINDER of that same measure.\n• Rule 2 (Barline Reset): Crossing a barline automatically cancels local accidentals and restores the key signature—UNLESS a tie connects the altered note across the barline (only the tied note stays altered; any fresh note later in the new bar reverts to the key signature).\n• Rule 3 (Octave Specific): A local accidental on F4 (Space 1) does NOT alter F5 (Line 5) in the same measure.\n4-Bar Excerpt (C Major, 4/4):\nm.1: E4 – F#4 – G4 – F4 (no symbol printed on beat 4!)\nm.2: F4 (no symbol) – E4 – D4 – C4\nm.3: G4 – Ab4 – G4 – A♮4\nm.4: Bb4 (beat 1) – A4 – G4 – Bb4 (beat 4 tied across the barline to beat 1 of m.5).",
    teach:
      "Accidentals—sharps (#), flats (b), and naturals (♮)—temporarily step a melody outside its home key signature for chromatic color, secondary leading tones, or modal inflections. Reading melodies with accidentals accurately requires knowing three strict notation rules about WHEN an alteration stays active and WHEN it turns off. First, an accidental lasts until the next barline for every repeated note on that exact same line or space. Second, crossing the barline cancels the local accidental automatically and hands control back to the key signature (unless a tie carries that altered note over the barline). Third, unlike key signatures, local accidentals apply only to their exact octave, not to higher or lower octaves.",
    guided: {
      prompt:
        "Inspect measures 1 and 2 of the C-major excerpt on the Accidental Scope Rules chart (m.1: E4 – F#4 – G4 – F4 | m.2: F4 – E4 – D4 – C4). How should a musician realize the F4 on beat 4 of m.1 AND the F4 on beat 1 of m.2?",
      choices: [
        "Play beat 4 of m.1 as F-natural and beat 1 of m.2 as F-sharp",
        "Play BOTH notes as F-sharp because the accidental stays active for the whole line",
        "Play beat 4 of m.1 as F-sharp (same measure rule) and beat 1 of m.2 as F-natural (barline reset)",
      ],
      correct: 2,
      hint: "Check Rule 1 for beat 4 inside measure 1 and Rule 2 once the music crosses the barline into measure 2.",
    },
    practice: {
      prompt:
        "In measure 3 of the C-major excerpt (G4 – Ab4 – G4 – A♮4), why did the composer print a natural sign (♮) in front of beat 4's A4?",
      choices: [
        "Because A is permanently flat in the C-major key signature",
        "To cancel the local A-flat from beat 2 so beat 4 returns to A-natural before the barline",
        "To raise beat 4 up one half step to A-sharp above the C-major scale",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each printed accidental situation in a G-major piece (key signature: 1 sharp on F#) to the pitch you actually sound.",
      pairs: [
        [
          "Beat 1 has C#5; beat 3 in the same measure shows an unmarked C5",
          "Play C-sharp5 (local accidental carries through the measure)",
        ],
        [
          "Beat 2 of m.2 has F♮4; beat 1 of m.3 shows an unmarked F4",
          "Play F-sharp4 (barline restores the G-major key signature)",
        ],
        [
          "Beat 4 of m.4 has C#5 tied across the barline to beat 1 of m.5",
          "Sustain C-sharp5 across the tie; any new unmarked C5 on beat 3 of m.5 reverts to C-natural5",
        ],
        [
          "Beat 1 of m.6 has (F#)4 inside parentheses after an F-natural in m.5",
          "Play F-sharp4 (courtesy accidental reminding you the key signature is back)",
        ],
      ],
    },
    check: {
      prompt:
        "In an F-major piece (key signature: Bb), measure 2 prints a natural sign on B4 (beat 1), then shows an unmarked B4 on beat 3, and measure 3 opens with an unmarked B4 on beat 1. Which pitch sequence matches beats 1 and 3 of m.2 and beat 1 of m.3?",
      choices: [
        "B-natural4, B-natural4, then B-flat4",
        "B-natural4, B-flat4, then B-flat4",
        "B-flat4, B-natural4, then B-natural4",
      ],
      correct: 0,
    },
    reteach:
      "Think of every barline as an automatic 'Reset to Key Signature' gate! Inside a single measure, a printed sharp, flat, or natural sticks like wet paint to that exact staff line or space—so if the same note returns two beats later in the same bar, it stays painted unless a natural sign wipes it off. The instant you step through the barline gate into the next measure, the paint washes away and the home key signature takes charge again.",
    transfer: {
      setting: "Playing a chromatic theater melody",
      prompt:
        "A chromatic Broadway melody in C major includes measure 4: C5 – C#5 – D5 – C5 (no sign on beat 4) | measure 5: C5 (no sign) – B4 – Bb4 – A4. Which pitch reading accurately handles every altered note?",
      choices: [
        "m.4 beat 4 is C-natural5; m.5 beat 1 is C-sharp5; m.5 beat 3 is B-natural4",
        "m.4 beat 4 is C-natural5; m.5 beat 1 is C-natural5; m.5 beat 3 is B-flat4",
        "m.4 beat 4 stays C-sharp5; m.5 beat 1 resets to C-natural5; m.5 beat 3 lowers to B-flat4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Decode this 2-bar excerpt in G major (1 sharp: F#):\nm.1: G4 – F♮4 – E4 – F4 (unmarked)\nm.2: F4 (unmarked) – G4 – G#4 – A4\nWhich list names EVERY pitch accurately from start to finish?",
      choices: [
        "m.1: G4, F♮4, E4, F#4 | m.2: F#4, G4, G#4, A4",
        "m.1: G4, F♮4, E4, F♮4 | m.2: F#4, G4, G#4, A4",
        "m.1: G4, F#4, E4, F#4 | m.2: F♮4, G4, G♮4, A4",
      ],
      correct: 1,
      rubric: {
        what: "interpreting sharps, flats, and naturals accurately across same-measure carryovers, barline resets, and key-signature interactions",
        notYet:
          "Ignores local accidentals, cancels them before the barline without a natural sign, or carries them permanently across later measures.",
        partly:
          "Applies printed accidentals on the first marked note accurately but misses an unmarked repeat inside the same measure or forgets the barline reset.",
        yes: "Consistently applies local accidentals through the measure, honors ties across barlines, and resets accurately to the key signature at each new bar, with live performance verified separately by educator observation.",
      },
    },
  },

  // 28. MORE KEY SIGNATURES (G7 notation) — keys [0, 2, 1, 0, 2]
  "aivo.music.7.more-key-signatures": {
    materials:
      "key-signature reference wheel (0 to 2 sharps and 2 flats), treble and bass staff boards, keyboard pitch strips, and playback app",
    stimulus:
      "Five Major Key Signatures (Up to 2 Sharps & 2 Flats):\n• 0 Sharps / 0 Flats -> C Major   (no altered notes)\n• 1 Sharp  (F#)      -> G Major   (every F becomes F#)\n• 2 Sharps (F#, C#)  -> D Major   (every F becomes F#; every C becomes C#)\n• 1 Flat   (Bb)      -> F Major   (every B becomes Bb)\n• 2 Flats  (Bb, Eb)  -> Bb Major  (every B becomes Bb; every E becomes Eb)\nQuick Identification Shortcuts:\n  - Sharp Keys: find the LAST sharp printed on the right and move UP one half step (F# -> G; C# -> D).\n  - Flat Keys: for 2+ flats, the SECOND-TO-LAST flat names the key (Bb, Eb -> Bb major); memorize 1 flat = F major.",
    teach:
      "Expanding your key-signature fluency to two sharps and two flats unlocks five of the most widely played major keys in middle-school band, orchestra, and choral repertory: C, G, D, F, and B-flat major. Sharps and flats always appear in a fixed left-to-right order—sharps begin F# then C#, while flats begin Bb then Eb—so you can recognize any signature at a glance. Two reliable shortcuts verify the major key every time: for sharp signatures, go one half step above the rightmost sharp (C# leads up to D major); for flat signatures with two or more flats, name the second-to-last flat (with Bb and Eb, the second-to-last flat is Bb major), and keep 1 flat = F major memorized. Every symbol in the signature alters its pitch letter across all octaves.",
    guided: {
      prompt:
        "Use the Five Major Key Signatures board to inspect a violin part displaying two sharps (F# and C#) beside the treble clef. Which major key is indicated, and which two pitches must be raised in every octave?",
      choices: [
        "D major, raising every F to F-sharp and every C to C-sharp",
        "A major, raising every F to F-sharp and every G to G-sharp",
        "G major, raising every C to C-sharp while keeping F natural",
      ],
      correct: 0,
      hint: "Find the rightmost sharp (C-sharp) and step up one half step to name the major key.",
    },
    practice: {
      prompt:
        "A clarinet concert-pitch score carries two flats right after the clef: B-flat and E-flat. Measure 2 contains the printed notes Bb4, C5, D5, and E5 with no extra accidentals. Which major key is this, and how must beat 4 (E5) be played?",
      choices: [
        "F major, keeping E5 as E-natural throughout measure 2",
        "E-flat major, lowering both E5 and A5 across the whole piece",
        "B-flat major, lowering E5 to E-flat5 because the key signature alters every E octave",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each key-signature symbol arrangement to its exact major key name.",
      pairs: [
        ["Two sharps printed in order: F# and C#", "D major"],
        ["Two flats printed in order: Bb and Eb", "B-flat major"],
        ["One sharp printed on F#", "G major"],
        ["One flat printed on Bb", "F major"],
      ],
    },
    check: {
      prompt:
        "A student sees two flats (Bb and Eb) on a bass-clef trombone part and calls it 'E-flat major' because Eb is the last flat printed. Which shortcut corrects that reading?",
      choices: [
        "For flat keys, move up one half step from the last flat to find F major",
        "For two or more flats, the second-to-last flat names the major key, so Bb and Eb identify B-flat major",
        "For bass clef, flat signatures always reverse to sharp keys starting on D major",
      ],
      correct: 1,
    },
    reteach:
      "Lock in the four signatures beyond C major by pairing their left-to-right order with their home note: Sharps start 'F–C' (1 sharp F# -> step up to G major; 2 sharps F#, C# -> step up from C# to D major). Flats start 'B–E' (1 flat Bb -> F major; 2 flats Bb, Eb -> look back one flat to Bb major). Before playing measure 1, say the key name AND the exact altered notes out loud—for example, 'D major: F-sharp and C-sharp'—so your fingers and ears prepare every octave automatically.",
    transfer: {
      setting: "Setting up a DAW transposition",
      prompt:
        "You import a folk melody in D major (key signature: F#, C#) into a notation app, then transpose the whole piece down to B-flat major for brass band. Which key signature should now appear beside the clef?",
      choices: [
        "Two flats on B-flat and E-flat",
        "Two sharps on F-sharp and C-sharp",
        "One flat on B-flat only",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Match all four beyond-C key signatures to their exact altered pitch sets:\n1) D major  2) B-flat major  3) G major  4) F major\nWhich reference table lists every key signature accurately?",
      choices: [
        "D major: Bb, Eb | Bb major: F#, C# | G major: Bb | F major: F#",
        "D major: F# only | Bb major: Bb only | G major: F#, C# | F major: Bb, Eb",
        "D major: F#, C# | Bb major: Bb, Eb | G major: F# | F major: Bb",
      ],
      correct: 2,
      rubric: {
        what: "identifying C, G, D, F, and B-flat major key signatures (up to two sharps and two flats) and applying their altered pitches accurately",
        notYet:
          "Confuses sharp and flat identification rules or misnames keys with two sharps or two flats.",
        partly:
          "Names 1-sharp (G) and 1-flat (F) keys accurately but mixes up D major and B-flat major or forgets the second altered pitch.",
        yes: "Reliably identifies all five major keys up to two sharps and two flats in treble and bass clef and applies every altered pitch across octaves.",
      },
    },
  },

  // 29. PERCUSSION TRIO (G7 composition) — keys [1, 0, 2, 1, 0]
  "aivo.music.7.percussion-trio": {
    materials:
      "3-stave unpitched percussion score paper or notation software, contrasting percussion timbres (bass drum, snare/woodblock, shaker/triangle), dynamic cards, and playback engine",
    stimulus:
      "Notated 4-Bar Percussion Trio Score Blueprint (4/4 · Tempo: 100 BPM):\n• Staff 1 — Triangle / High Woodblock (High Timbre, Color & Call): enters with crisp off-beat accents on '&' of 2 and beat 4 (mp -> mf), resting in bar 2 for contrast.\n• Staff 2 — Snare Drum / Rim Click (Mid Timbre, Syncopated Pattern): plays repeating eighth/quarter motif with rests on beat 1 of bar 3 (mf).\n• Staff 3 — Bass Drum / Floor Tom (Low Timbre, Pulse Foundation): anchors beats 1 and 3 steadily across bars 1–3, then joins a unison accented climax on beats 1–4 of bar 4 (f).\nNotation Alignment Standard: All three staves connect with a left vertical bracket, share one 4/4 signature, and align beat 1, 2, 3, and 4 vertically down the page.",
    teach:
      "Composing a short percussion trio challenges you to create clear musical contrast and form using rhythm, timbre, and dynamics alone—without pitched melodies. Strong percussion trios assign three distinct roles across high, middle, and low registers: a low foundation holding the structural groove, a middle voice carrying a memorable rhythmic motif, and a high instrument adding crisp accents or call-and-response answers. For three real players to read your piece together, your notated score must join all three staves with a vertical bracket, label every instrument clearly, include dynamics, and line up beats 1, 2, 3, and 4 vertically so players can see exactly how their parts interlock.",
    guided: {
      prompt:
        "Inspect the Percussion Trio Score Blueprint. Why does resting Staff 1 in measure 2 and joining all three parts on an accented unison rhythm in measure 4 strengthen the composition?",
      choices: [
        "It hides beat-count errors in Staff 1 so the composer does not have to write 4 beats per bar",
        "It creates textural contrast in bar 2 and a clear structural climax that unites the ensemble in bar 4",
        "It forces the bass drum to double its tempo while the triangle stops listening to the pulse",
      ],
      correct: 1,
      hint: "Think about how rests open space for other instruments and how a shared unison bar shapes a 4-bar phrase ending.",
    },
    practice: {
      prompt:
        "You review a classmate's handwritten 3-part percussion score before rehearsal and notice that beat 3 of the snare part is drawn far to the left of beat 3 in the bass-drum part below it, and none of the three lines list instrument names. Which score revision makes the trio readable for ensemble players?",
      choices: [
        "Bracket all three staves together, label each instrument on the left, and align beats 1, 2, 3, and 4 strictly vertically across all three parts",
        "Erase the barlines on all three staves so each percussionist chooses their own tempo independently",
        "Combine all three contrasting instruments onto one unlabeled staff with no dynamic markings",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each percussion-trio element to its role in a well-crafted, playable score.",
      pairs: [
        ["Low drum (bass drum or floor tom)", "Anchors the metric foundation and strong beats"],
        ["Mid percussion (snare, conga, or woodblock)", "Drives an interlocking syncopated rhythmic motif"],
        ["High metal/shaker (triangle, bell, or cabasa)", "Adds bright timbre color and off-beat punctuation"],
        ["Vertical beat alignment and shared left bracket", "Shows three players exactly which hits sound together or alternate"],
      ],
    },
    check: {
      prompt:
        "A student writes a percussion trio for three identical bass drums playing continuous quarter notes at fortissimo from measure 1 to measure 8. Why does this score fall short of the trio composition goal?",
      choices: [
        "Percussion trios are prohibited from using 4/4 time signatures or quarter notes",
        "Bass drums cannot be notated on single-line or five-line unpitched percussion staves",
        "It lacks contrasting timbres, distinct rhythmic roles, intentional rests, and dynamic shaping",
      ],
      correct: 2,
    },
    reteach:
      "Think of a percussion trio like a three-person conversation at three different vocal pitches: a deep grounded voice (low drum), an energetic middle voice (woodblock or snare), and a bright sparkling voice (triangle or shaker). Before writing measure 1, sketch a simple 4-bar story: Bar 1 introduces the groove, Bar 2 spotlights a call-and-response trade between two voices while the third rests, Bar 3 layers all three with a crescendo, and Bar 4 lands a tight synchronized cadence. Check vertically down every beat column—every measure in every part must total the exact same number of beats!",
    transfer: {
      setting: "Preparing a concert percussion feature",
      prompt:
        "Your trio is writing an 8-bar drumline cadence in 4/4 for bass drum, tenor drum, and cymbals. In measures 5–6, you want a dramatic call-and-response solo spotlight for the tenor drum without losing the pulse. How should you notate the other two parts?",
      choices: [
        "Have cymbals crash continuously on every eighth note while bass drum plays random loud fills",
        "Notate sparse quiet pulses or measured rests in bass drum and cymbals (mp) while marking the tenor solo mf with clear vertical beat alignment",
        "Stop writing measures 5–6 on the bass and cymbal parts completely so their pages end early",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which percussion-trio score plan fulfills every musical and notational criterion for a contrasting, playable 3-part composition?",
      choices: [
        "Bracketed 3-stave 4/4 score labeled Floor Tom (low pulse), Woodblock (syncopated mid motif), and Shaker (high accents), vertically aligned by beat with rests, dynamics, and a unified bar-8 cadence",
        "Three unaligned single sheets with no meter or labels, where all three players repeat identical loud eighth notes nonstop for eight bars",
        "A 3-stave score where Staff 1 is in 3/4, Staff 2 is in 4/4, and Staff 3 has 5 beats per bar with no tempo indication",
      ],
      correct: 0,
      rubric: {
        what: "composing and notating a vertically aligned 3-part percussion score with contrasting timbres, distinct rhythmic roles, rests, and dynamics",
        notYet:
          "Writes identical rhythms across all parts, omits instrument labels or meter totals, or leaves beats unaligned vertically across staves.",
        partly:
          "Creates contrasting rhythms across three percussion instruments but leaves beat-sum errors, missing dynamics, or dense nonstop writing with no rests.",
        yes: "Designs three complementary percussion roles across contrasting timbres with accurate beat sums, vertical alignment, rests, and dynamic shape, with original scores and live performances evaluated separately by educator rubric.",
      },
    },
  },

  // 30. PERFORM SIMPLE RUBATO (G7 dynamics-expression) — keys [2, 1, 0, 2, 1]
  "aivo.music.7.perform-simple-rubato": {
    materials:
      "lyrical 8-bar solo melody score marked espressivo and rubato / a tempo, visual tempo-arc curve, audio demonstration clips (strict vs. rubato vs. erratic), and AAC tempo-shape cards",
    stimulus:
      "Solo Phrase Rubato Arc (3/4, Reference Tempo = 84 BPM, Romantic Lyrical Solo):\n• mm.1–2 (Phrase Opening): begins steadily near 84 BPM so listeners establish the home pulse.\n• m.3 (Push Toward Climax): presses slightly forward (gently accelerating toward high G5 peak on beat 1 of m.4).\n• m.4 (Expressive Peak): lingers momentarily on high G5, letting the peak note breathe warmly.\n• mm.5–6 (Easing Down): relaxes gently into a slight ritardando at the phrase cadence.\n• m.7 (a tempo): returns cleanly to the exact 84 BPM reference pulse for the closing phrase.\nDefinition: Rubato ('robbed time') borrows small fractions of tempo expressively inside a phrase and pays them back, returning smoothly to the reference pulse rather than losing rhythmic control.",
    teach:
      "Rubato—an Italian term literally meaning 'robbed time'—is the art of subtly stretching and easing the tempo inside a lyrical solo phrase to heighten expression, then returning cleanly to the original pulse (*a tempo*). Great rubato NEVER sounds like accidental rushing or stumbling over difficult notes; it grows directly out of the melody's shape. First, establish the clear home tempo so the listener knows what steady time feels like. Then press gently forward as a phrase rises toward its climax, linger slightly on the expressive peak or cadence, and step smoothly back into *a tempo* as the next phrase begins.",
    guided: {
      prompt:
        "Inspect the Solo Phrase Rubato Arc in the stimulus. Why is establishing a steady 84 BPM pulse in measures 1–2 essential BEFORE introducing rubato in measures 3–6?",
      choices: [
        "Because rubato means doubling the speed permanently after measure 2 without ever slowing down",
        "Because rubato requires shifting time signature from 3/4 into 5/4 before the melodic climax",
        "Because listeners need a clear reference pulse so expressive stretching sounds intentional rather than unsteady",
      ],
      correct: 2,
      hint: "Consider how a listener tells the difference between expressive tempo bending and losing track of the beat.",
    },
    practice: {
      prompt:
        "You hear two solo flute recordings of the same lyrical 8-bar melody marked rubato. Recording A slows down abruptly whenever tricky sixteenth notes appear and never recovers the starting tempo; Recording B leans subtly into the melodic peak in bar 4 and returns cleanly to the home pulse at bar 5. Which recording demonstrates artistic rubato?",
      choices: [
        "Recording A, because slowing down for hard technical passages defines rubato",
        "Recording B, because its tempo bending aligns with the melodic peak and recovers the reference pulse cleanly",
        "Neither recording, because true rubato eliminates all steady beats throughout the entire piece",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tempo-shaping term or decision to its role in performing expressive rubato.",
      pairs: [
        ["a tempo", "Return cleanly to the original steady reference pulse"],
        ["Subtle forward push into a rising melodic climb", "Builds expressive momentum toward the phrase climax"],
        ["Brief lingering stretch on the highest climax pitch", "Highlights the emotional peak before easing downward"],
        ["Slowing down randomly because of an unpracticed fingering", "Technical hesitation rather than intentional rubato"],
      ],
    },
    check: {
      prompt:
        "A pianist plays a solo Chopin-style waltz phrase marked rubato with the right hand shaping expressive melody while the left hand keeps a gentle, flexible anchor. How should the pianist conclude the rubato passage when 'a tempo' appears at measure 9?",
      choices: [
        "Settle smoothly back into the original opening pulse so measure 9 feels grounded and coherent",
        "Stop completely for three full seconds before restarting at a much faster speed",
        "Continue slowing down progressively until the final measure reaches half the opening tempo",
      ],
      correct: 0,
    },
    reteach:
      "Think of rubato like bending a flexible wooden bow—not snapping it in half! Pull slightly forward as the melody climbs excitedly, linger for a heartbeat at the highest note as if pausing at the top of a hill to take in the view, and glide gently back down onto the original tempo road (*a tempo*). If an audience can still feel the underlying heartbeat of the piece even while the melody breathes flexibly around it, your rubato is working beautifully.",
    transfer: {
      setting: "Accompanying a solo vocalist",
      prompt:
        "You are accompanying a solo singer on piano during a ballad marked 'con rubato' in measures 13–16 and 'a tempo' at measure 17. What ensemble awareness keeps your accompaniment aligned with the singer's rubato?",
      choices: [
        "Lock rigidly to a loud mechanical metronome so the singer cannot stretch any phrase peak",
        "Stop playing chords during measures 13–16 and guess when to re-enter around measure 20",
        "Track the singer's breath and phrase peak closely across bars 13–16, then lock back into the shared opening tempo together at bar 17",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A soloist prepares an 8-bar melody peaking on a dotted half note in bar 4 and returning to the opening theme in bar 5 (marked a tempo). Which expressive interpretation plan demonstrates controlled simple rubato?",
      choices: [
        "Play bars 1–8 rigidly at identical mechanical speed with zero dynamic or tempo contour",
        "Establish steady time in bars 1–2, lean subtly into bar 3, breathe briefly on the bar-4 peak, ease out of the cadence, and restore the exact opening pulse at bar 5",
        "Play bar 1 very slowly, sprint unpredictably through bars 2–4, and keep accelerating through bar 8 without returning to the home tempo",
      ],
      correct: 1,
      rubric: {
        what: "planning and explaining controlled rubato—subtle tempo pushing and stretching tied to melodic shape with clean recovery to a tempo",
        notYet:
          "Treats rubato as erratic speed changes or technical slowdowns without recovering the original pulse.",
        partly:
          "Identifies where a phrase peak invites stretching but overlooks establishing the opening pulse or returning cleanly to a tempo.",
        yes: "Connects subtle tempo flexibility directly to phrase peaks and cadences while preserving clean return to the reference pulse, with live solo rubato performance verified separately by educator observation.",
      },
    },
  },

  // 31. PLAY FROM CHORD SYMBOLS (G7 harmony) — keys [0, 2, 1, 0, 2]
  "aivo.music.7.play-from-chord-symbols": {
    materials:
      "lead-sheet chord-symbol deck (C, G, Am, F, D, Em, Dm, G7), keyboard/barred-instrument/chord-app interface, voice-leading diagram, and AAC chord-quality cards",
    stimulus:
      "Lead-Sheet Chord Symbol Translation Chart:\n• Major Triad (plain capital letter):       C = C–E–G  |  F = F–A–C  |  G = G–B–D  |  D = D–F#–A\n• Minor Triad (capital letter + 'm'):       Am = A–C–E |  Dm = D–F–A |  Em = E–G–B\n• Dominant 7th (capital letter + '7'):      G7 = G–B–D–F  |  D7 = D–F#–A–C  |  C7 = C–E–G–Bb\nSmooth Voicing Example — Progression | C | Am | F | G7 | C |:\n  C  -> C4–E4–G4   |   Am -> C4–E4–A4 (only G moves up to A!)\n  F  -> C4–F4–A4 (only E moves up to F!)   |   G7 -> B3–F4–G4 (or B3–D4–F4–G4)   |   C -> C4–E4–G4.",
    teach:
      "Lead sheets in pop, jazz, worship, and musical theater often show just a melody plus letter chord symbols printed above the staff—such as C, Am, F, and G7—leaving the performer to turn those symbols into playable voicings. Reading chord symbols fluently takes two steps: first decode the chord's exact pitch set from its root and suffix (plain letter = major triad, 'm' = minor triad, '7' = major triad plus minor 7th), then arrange those pitches into smooth neighboring voicings (inversions) so your hand moves cleanly instead of leaping wildly on every barline. On the smooth voicing chart above, moving from C (C–E–G) to Am (C–E–A) shifts only ONE note!",
    guided: {
      prompt:
        "Consult the Lead-Sheet Chord Symbol Translation Chart to decode the 4-bar chord progression | G | Em | C | D7 |. Which pitch sets correctly spell all four chords?",
      choices: [
        "G = G–B–D | Em = E–G–B | C = C–E–G | D7 = D–F#–A–C",
        "G = G–Bb–D | Em = E–G#–B | C = C–Eb–G | D7 = D–F–A–C#",
        "G = G–B–D | Em = E–F#–B | C = C–F–G | D7 = D–F#–A–B",
      ],
      correct: 0,
      hint: "Check each suffix carefully: plain letters are major, 'm' means minor (3+4 half steps), and '7' adds a minor 7th above the major triad.",
    },
    practice: {
      prompt:
        "You are voicing | C | F | G | C | on a keyboard and start on root-position C (C4–E4–G4). Which inversion voicing for F major (F–A–C) keeps the common tone C4 anchored in the exact same spot with minimum hand motion?",
      choices: [
        "Jump up to F5–A5–C6 so every pitch climbs an octave",
        "Play F3–A3–C4 by shifting all three fingers down a fifth",
        "Keep C4 on the bottom and move E4->F4 and G4->A4 to play C4–F4–A4",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each lead-sheet chord symbol to its exact chord quality and pitch spelling.",
      pairs: [
        ["Chord symbol Dm", "D minor triad: D – F – A"],
        ["Chord symbol D", "D major triad: D – F# – A"],
        ["Chord symbol D7", "D dominant seventh: D – F# – A – C"],
        ["Chord symbol C7", "C dominant seventh: C – E – G – Bb"],
      ],
    },
    check: {
      prompt:
        "A student reads the symbol 'Am' on a lead sheet and plays A – C# – E, noticing it clashes sharply with the song's C-major melody. What decoding slip caused the clash?",
      choices: [
        "The student left out the chordal seventh G above the triad",
        "The student missed the lowercase 'm' indicating minor and played A major (C#) instead of A minor (C-natural)",
        "The student inverted the chord with E on the bottom instead of A on the bottom",
      ],
      correct: 1,
    },
    reteach:
      "Read every chord symbol in two tiny bites: the CAPITAL LETTER gives you the root (home of the chord), and the SUFFIX right after it gives you the recipe—nothing means major (4+3 half steps), 'm' means minor (3+4 half steps), and '7' adds a minor seventh (two half steps below the octave). Once you have the notes, look for 'sticky fingers'—notes shared by the old chord and the new chord—and keep those sticky notes parked while the other fingers slide just one or two steps!",
    transfer: {
      setting: "Backing a school talent-show singer",
      prompt:
        "A singer hands you a chord chart for a ballad in F major: | F | Dm | Bb | C7 |. Which smooth pitch plan spells all four chords accurately?",
      choices: [
        "F (F–A–C) -> Dm (D–F–A) -> Bb (Bb–D–F) -> C7 (C–E–G–Bb)",
        "F (F–Ab–C) -> Dm (D–F#–A) -> Bb (Bb–Db–F) -> C7 (C–E–G–B)",
        "F (F–A–C) -> Dm (D–G–A) -> Bb (B–D–F#) -> C7 (C–Eb–G–Bb)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You need a playable keyboard voicing sequence with smooth voice leading for | G | Em | C | D7 | G | starting on G4–B4–D5 (or B3–D4–G4). Which voicing sequence spells EVERY chord accurately while minimizing leaps?",
      choices: [
        "G (G–B–D) -> Em (E–G#–B) -> C (C–E–G) -> D7 (D–F–A–C) -> G (G–B–D)",
        "G (G3–B3–D4) -> Em (E5–G5–B5) -> C (C3–E3–G3) -> D7 (D5–F#5–A5–C6) -> G (G3–B3–D4)",
        "G (B3–D4–G4) -> Em (B3–E4–G4) -> C (C4–E4–G4) -> D7 (C4–D4–F#4–A4) -> G (B3–D4–G4)",
      ],
      correct: 2,
      rubric: {
        what: "decoding major, minor, and dominant-seventh letter chord symbols into accurate pitches and arranging playable smooth voicings",
        notYet:
          "Ignores 'm' or '7' suffixes or chooses pitches outside the labeled chords.",
        partly:
          "Spells root-position major and minor triads accurately from symbols but misses chordal sevenths or jumps awkwardly between every bar.",
        yes: "Accurately translates major, minor, and dominant-seventh symbols into clean, smooth-voiced progressions, with live keyboard, barred-instrument, or app realization evaluated separately by educator observation.",
      },
    },
  },

  // 32. SHOW EXPRESSION TERMS (G7 dynamics-expression) — keys [1, 0, 2, 1, 0]
  "aivo.music.7.show-expression-terms": {
    materials:
      "Italian expression-term glossary cards (dolce, maestoso, cantabile, agitato, marcato, espressivo), contrasting melody strips, playback samples, and AAC character tiles",
    stimulus:
      "Musical Expression Terms Translation & Realization Board:\n• dolce      = sweetly, gently -> smooth legato phrasing, warm tone, soft-to-moderate volume (p–mp), unhurried attacks.\n• maestoso   = majestically, stately -> broad, dignified tempo, full supported tone (mf–f), grand weighted articulation.\n• cantabile  = in a singing style -> lyrical connected melody projecting cleanly above accompaniment with shaped rises and falls.\n• agitato    = agitated, restless -> urgent forward drive, sharper accented attacks, tighter dynamic contrasts.\n• marcato    = marked, emphasized -> strong, distinct weight on each note with crisp separation.\nComparison Challenge — Same 4-bar melody (C4–E4–G4–A4–G4–F4–E4–D4–C4) marked dolce in Excerpt 1 and maestoso in Excerpt 2.",
    teach:
      "Expression terms written above or below the staff—usually in traditional Italian—tell performers the character, tone color, and energy of a passage, going far beyond pitch and rhythm alone. Terms like *dolce* (sweetly), *maestoso* (majestically), *cantabile* (in a singing style), *agitato* (restlessly), and *marcato* (strongly marked) combine choices about dynamics, articulation, tone weight, and phrasing into one concise cue. Notice on the board above that the EXACT same nine pitches sound completely different when realized *dolce* versus *maestoso*: *dolce* softens volume and cushions every note into a tender legato line, while *maestoso* expands tone fullness and broad stately weight.",
    guided: {
      prompt:
        "Use the Musical Expression Terms Board to compare Excerpt 1 (marked dolce) and Excerpt 2 (marked maestoso) using the same C-major melody. Which contrast plan makes the two readings unmistakably distinct?",
      choices: [
        "Play Excerpt 1 with sharp loud accents and Excerpt 2 whisper-soft and detached",
        "Play Excerpt 1 gently with warm legato phrasing at p–mp, and Excerpt 2 broadly with full stately tone and dignified weight at f",
        "Change the written pitches of Excerpt 2 into C minor while keeping dynamics identical to Excerpt 1",
      ],
      correct: 1,
      hint: "Look up dolce ('sweetly, gently') and maestoso ('majestically, stately') on the stimulus board.",
    },
    practice: {
      prompt:
        "At measure 25 of a middle-school string orchestra piece, the composer writes 'agitato' above a pulsing minor-key passage. Which combination of musical choices brings out *agitato* authentically?",
      choices: [
        "Urgent forward energy, sharper accented bow attacks, and tense dynamic surges",
        "Dreamy sustained pianissimo chords with slow floating phrasing and zero accents",
        "Playful light staccato bounces at a relaxed strolling dynamic throughout",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Italian expression term to its accurate meaning and performance cue.",
      pairs: [
        ["dolce", "Sweetly and gently, with warm connected tone and soft-to-moderate volume"],
        ["maestoso", "Majestically and stately, with broad dignified pulse and full tone"],
        ["cantabile", "In a singing style, projecting a smooth lyrical line with clear phrase arcs"],
        ["marcato", "Strongly marked, giving crisp weight and emphasis to each pitch"],
      ],
    },
    check: {
      prompt:
        "During rehearsal, a student translates *cantabile* correctly as 'in a singing style,' yet performs the phrase with dry, clipped staccato notes and flat dynamics. What adjustment aligns the sound with *cantabile*?",
      choices: [
        "Drop every note an octave lower so the melody blends into the bass accompaniment",
        "Double the tempo and add heavy march accents on every single beat",
        "Connect the pitches smoothly with warm breath-like phrasing and gentle dynamic swells toward each phrase peak",
      ],
      correct: 2,
    },
    reteach:
      "Many Italian expression words share recognizable cousins in English or Spanish: *dolce* connects to *dulce* (sweet), *maestoso* echoes *majestic*, *cantabile* links to *cantar* (to sing), *agitato* matches *agitated*, and *marcato* sounds like *marked*! Once you translate the word, translate it into THREE concrete knobs on your instrument or DAW: Dynamic Level (loud vs. soft), Articulation (smooth vs. sharp), and Tone Weight (light vs. broad). Turning all three knobs together makes the expression leap off the page.",
    transfer: {
      setting: "Designing MIDI expression in a score app",
      prompt:
        "You enter a 4-bar brass fanfare into notation software and label it 'maestoso, marcato.' Which playback velocity and articulation adjustments match those two Italian markings?",
      choices: [
        "Low velocity (soft pp), heavy slur overlap, and thin airy flute timbre",
        "High full velocity (f), broad dignified tempo, and distinct weighted attack on every brass note",
        "Quiet fade-out velocity with clipped delicate staccato dots on beats 2 and 4 only",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A concert piece contains three contrasting sections: Section A marked *dolce*, Section B marked *agitato*, and Section C marked *maestoso*. Which performance roadmap interprets all three terms accurately?",
      choices: [
        "Section A: sweet, warm, legato p–mp; Section B: urgent, restless, sharp-accented tension; Section C: broad, stately, full-toned f",
        "Section A: broad stately f; Section B: sweet lullaby legato; Section C: restless hushed whisper",
        "All three sections maintain identical mezzo-forte volume and unvaried neutral articulation so the melody stays uniform",
      ],
      correct: 0,
      rubric: {
        what: "translating common Italian expression terms (dolce, maestoso, cantabile, agitato, marcato) and designing contrasting realizations through dynamics, articulation, and tone",
        notYet:
          "Mistranslates expression terms or performs contrasting expressive labels with the same neutral dynamics and articulation.",
        partly:
          "Translates terms accurately in words but changes only loudness without adjusting articulation, tone weight, or phrasing.",
        yes: "Accurately translates common expression terms and maps multi-dimensional dynamic, articulation, and phrasing contrasts, with live vocal or instrumental performance evaluated separately by educator observation.",
      },
    },
  },

  // 33. SIGHT-READ SYNCOPATION (G7 notation) — keys [2, 1, 0, 2, 1]
  "aivo.music.7.sight-read-syncopation": {
    materials:
      "syncopated sight-reading strips featuring ties across barlines, eighth-note subdivision ruler, silent-pulse visual bar, and playback app",
    stimulus:
      "Barline-Carryover Sight-Reading Card (4/4 Meter · Eighth-Note Subdivision: 1 & 2 & 3 & 4 &):\n  m.1:  | 1 (q) | 2 (e)  & (e) | 3 (e)  & (e) | 4 (e)  & (e) ~~~|\n  m.2:  |~~~ 1 (e)  & (e) | 2 (q) | 3 (e)  & (e) ~~~ 4 (e)  & (e) |\nKey Notation Detail:\n• The '~~~' between '&' of beat 4 in m.1 and beat 1 in m.2 is a TIE ACROSS THE BARLINE.\n• Result: Attack cleanly on '&' of beat 4 in m.1, HOLD silently across the barline through beat 1 of m.2 (NO new attack on beat 1!), then re-enter cleanly on '&' of beat 1 in m.2.",
    teach:
      "Sight-reading syncopation becomes dramatically more expressive—and trickier—when a composer ties an off-beat note right across a barline into beat 1 of the next measure. Because musicians are trained to lean on every new measure's downbeat, a tie across the barline feels like stepping over a missing stair: beat 1 still arrives right on time in the silent pulse, yet your instrument stays smoothly sustained from the '&' of beat 4 without a fresh attack. Keeping a silent eighth-note count ('1 & 2 & 3 & 4 & | 1 & ...') running continuously lets you hear the downbeat mentally and hit the '&' of beat 1 right in the pocket on a first reading.",
    guided: {
      prompt:
        "Inspect the Barline-Carryover Sight-Reading Card where the '&' of beat 4 in m.1 ties across the barline into an eighth note on beat 1 of m.2. On which exact count does the FIRST fresh note attack occur inside measure 2?",
      choices: [
        "Directly on beat 1 of measure 2, re-striking the tied pitch",
        "Directly on beat 2 of measure 2, treating beat 1 as a full quarter rest",
        "On the '&' of beat 1 in measure 2, right after holding silently through beat 1",
      ],
      correct: 2,
      hint: "Trace across the barline on the stimulus card: beat 1 of m.2 is held from m.1, so check the very next eighth-note slot.",
    },
    practice: {
      prompt:
        "During a first-pass sight-read in 4/4, measure 3 ends with a quarter note on beat 4 tied across the barline to a quarter note on beat 1 of measure 4, followed by a quarter note on beat 2 and a half note on beats 3–4. How many total beats does that barline-tied sound sustain?",
      choices: [
        "1 full beat, because the barline cuts the tie off before beat 1 of measure 4",
        "2 full beats (beat 4 of measure 3 sustained continuously through beat 1 of measure 4)",
        "3 full beats (beats 3 and 4 of measure 3 plus beat 1 of measure 4)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each written syncopated carryover across a 4/4 barline to the accurate rhythmic execution.",
      pairs: [
        [
          "Eighth note on '&' of 4 (m.1) tied to eighth note on beat 1 (m.2)",
          "Sustain 1 full beat across the barline; next attack lands on '&' of 1",
        ],
        [
          "Eighth note on '&' of 4 (m.1) tied to quarter note on beat 1 (m.2)",
          "Sustain 1.5 beats across the barline; next attack lands on beat 2",
        ],
        [
          "Quarter note on beat 4 (m.1) tied to eighth note on beat 1 (m.2)",
          "Sustain 1.5 beats across the barline; next attack lands on '&' of 1",
        ],
        [
          "Quarter note on beat 4 (m.1) tied to quarter note on beat 1 (m.2)",
          "Sustain 2 full beats across the barline; next attack lands on beat 2",
        ],
      ],
    },
    check: {
      prompt:
        "While sight-reading an ensemble piece with a tie from '&' of beat 4 into beat 1 of the next measure, several players lose count during the held note and enter half a beat late on beat 2 instead of '&' of 1. What internal habit fixes this on sight?",
      choices: [
        "Feel the silent pulse on beat 1 inside the held sound ('...4 & [hold 1] & 2') using a gentle toe tap or silent subdivision",
        "Erase the tie mentally and re-articulate beat 1 softly so everyone hears the downbeat",
        "Pause briefly at the barline before entering measure 2 to confirm everyone is ready",
      ],
      correct: 0,
    },
    reteach:
      "When you spot a tie crossing a barline during your 20-second sight-reading scan, draw a mental circle around the 'hidden beat 1' waiting right on the other side of the barline! Say the counts quietly: '3 & 4 & — (one) — & 2'. Put parentheses around '(one)' because your voice or instrument keeps holding the pitch right through it while your internal beat silently ticks 'one.' That single parentheses habit keeps syncopated barline carryovers rock-solid even on brand-new music.",
    transfer: {
      setting: "Reading a pop horn chart on sight",
      prompt:
        "At jazz-band rehearsal, the trumpet chart hits a syncopated accent on the '&' of beat 4 in bar 8 tied to a half note on beats 1–2 of bar 9, followed by a quarter rest on beat 3 and a quarter note on beat 4. Counting '1 & 2 & 3 & 4 &', where do the two attacks occur?",
      choices: [
        "Beat 4 of bar 8 (held 1 beat into bar 9) and beat 3 of bar 9",
        "Beat 1 of bar 9 (re-struck across the barline) and beat 4 of bar 9",
        "'&' of beat 4 in bar 8 (held 2.5 beats into bar 9) and beat 4 of bar 9",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Sight-read this 2-bar rhythmic notation mentally (4/4):\nm.1: half note (beats 1–2), quarter note (beat 3), eighth rest (beat 4), eighth note ('&' of 4) TIED to ->\nm.2: eighth note (beat 1), eighth note ('&' of 1), quarter note (beat 2), half note (beats 3–4).\nWhich attack list names EVERY fresh strike across both measures?",
      choices: [
        "m.1: beat 1, beat 3, beat 4 | m.2: beat 1, beat 2, beat 3",
        "m.1: beat 1, beat 3, '&' of 4 | m.2: '&' of 1, beat 2, beat 3",
        "m.1: beat 1, beat 2, beat 3, '&' of 4 | m.2: beat 1, '&' of 1, beat 3",
      ],
      correct: 1,
      rubric: {
        what: "sight-reading syncopated rhythms and ties crossing the barline accurately while preserving silent beat-1 subdivision",
        notYet:
          "Re-strikes tied notes on beat 1 after the barline or drops a half beat and misaligns the rest of the measure.",
        partly:
          "Sustains ties inside a single measure accurately but hesitates or re-articulates when a tie crosses a barline.",
        yes: "Accurately reads syncopation and barline-spanning ties while tracking the silent downbeat subdivision, with live sight-reading verified separately by educator observation.",
      },
    },
  },

  // 34. SUSTAIN TIMELINE PATTERN (G7 rhythm-meter) — keys [0, 2, 1, 0, 1]
  "aivo.music.7.sustain-timeline-pattern": {
    materials:
      "Afro-Cuban 3–2 son clave and West African 12/8 bell timeline grid cards, wooden claves/agogo bell or digital percussion pads, steady visual pulse bar, and AAC rhythm cards",
    stimulus:
      "Culturally Grounded Timeline Patterns (Shared Rhythmic Reference Cycles):\n1) Afro-Cuban 3–2 Son Clave (2-bar cycle in 4/4 — 16 eighth-note slots):\n   Bar 1 (3-side): | 1 | & | 2 | & | 3 | & | 4 | & |  -> Strikes on: 1, '&' of 2, and 4  (3 strikes)\n   Bar 2 (2-side): | 1 | & | 2 | & | 3 | & | 4 | & |  -> Strikes on: 2 and 3             (2 strikes)\n2) West African Ewe / Yoruba Standard Bell Timeline (12/8 — 12 equal eighth-note pulses):\n   Pulses: | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |\n   Bell:   | X | . | X | . | X | X | . | X | . |  X |  . |  X |  (7 strokes; spacing: 2–2–1–2–2–2–1)\nEnsemble Role: The timeline player holds the exact repeating pattern with unwavering pulse and clear tone while classmates improvise contrasting rhythms around it.",
    teach:
      "In many West African bell ensembles (such as Ewe *gankogui* traditions) and Afro-Cuban dance music (centered on the *clave*), a repeating asymmetric pattern called a timeline acts as the entire ensemble's rhythmic compass. Unlike a soloist who varies and invents phrases freely, the timeline musician holds the exact same cyclic pattern steadily over and over—such as the two-bar Afro-Cuban 3–2 son clave or the 12-pulse West African standard bell pattern (strikes on pulses 1, 3, 5, 6, 8, 10, 12). Because improvisers rely on the timeline to hear where measure 1 begins and how phrases align, holding the timeline steady without adding fills or flipping sides is one of the highest-trust ensemble jobs in music.",
    guided: {
      prompt:
        "Inspect the Afro-Cuban 3–2 Son Clave on the Timeline Patterns board. Which exact counts carry the three strikes of Bar 1 (the 3-side) and the two strikes of Bar 2 (the 2-side)?",
      choices: [
        "Bar 1 strikes on 1, '&' of 2, and 4; Bar 2 strikes on 2 and 3",
        "Bar 1 strikes on 1, 2, and 3; Bar 2 strikes on 1 and 4",
        "Bar 1 strikes on '&' of 1, '&' of 3, and '&' of 4; Bar 2 strikes on 1 and 2",
      ],
      correct: 0,
      hint: "Read the two rows under 'Afro-Cuban 3–2 Son Clave' on the stimulus card carefully.",
    },
    practice: {
      prompt:
        "While classmates improvise lively drum solos around your repeating 3–2 son clave, one soloist plays a dramatic syncopated fill right over Bar 2. What should you—as the timeline player—do in response?",
      choices: [
        "Stop playing the clave and copy the soloist's syncopated fill to match their excitement",
        "Double your tempo temporarily so the soloist finishes their phrase sooner",
        "Maintain the exact 3–2 clave cycle steadily with clear tone so the entire ensemble stays anchored to the cycle",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each timeline tradition or ensemble responsibility to its accurate description.",
      pairs: [
        [
          "Afro-Cuban 3–2 son clave",
          "Two-measure 4/4 cycle placing 3 strikes in Bar 1 and 2 strikes in Bar 2",
        ],
        [
          "West African 12/8 standard bell pattern",
          "Seven bell strokes on pulses 1, 3, 5, 6, 8, 10, 12 of a 12-pulse cycle",
        ],
        [
          "Timeline player's primary ensemble job",
          "Provide an unwavering rhythmic reference without improvising embellishments",
        ],
        [
          "Flipping 3–2 clave accidentally into 2–3 mid-song",
          "Disorients improvising classmates who track phrase starts from the 3-side",
        ],
      ],
    },
    check: {
      prompt:
        "Examine the West African 12/8 standard bell timeline on the board: X . X . X X . X . X . X (pulses 1, 3, 5, 6, 8, 10, 12). Where do the ONLY two back-to-back consecutive bell strokes occur inside the 12-pulse cycle?",
      choices: [
        "On pulses 5 and 6 (and wrapping around from pulse 12 back into pulse 1)",
        "On pulses 1 and 2 right at the opening of the cycle",
        "On pulses 7 and 8 right in the dead center of the cycle",
      ],
      correct: 0,
    },
    reteach:
      "Think of a bell or clave timeline like the painted lanes and mile markers on a highway: soloists can weave expressively around the road ONLY because the lanes never wiggle or vanish! To internalize the 3–2 son clave, speak the classic rhythmic guide '1, &, 4 | rest, 2, 3' steadily while tapping an even eighth-note pulse underneath; to internalize the 12/8 bell timeline, feel the asymmetric sparkle of pulses 1–3–5–6–8–10–12 (long-long-short-long-long-long-short) looping seamlessly from 12 right back into 1.",
    transfer: {
      setting: "Anchoring a class drum circle",
      prompt:
        "During a 7th-grade percussion workshop inspired by West African ensemble traditions, four students take turns improvising 2-cycle solos on djembe while you play the 12/8 bell timeline (1, 3, 5, 6, 8, 10, 12). Why do soloists listen closely to your pulse 12 -> pulse 1 turnaround?",
      choices: [
        "Because pulse 12 tells the soloists to stop the song immediately and change keys",
        "Because the distinct 12->1 bell cue clearly marks the start of each fresh 12-pulse cycle for clean solo handoffs",
        "Because the bell player changes to a brand-new pattern on pulse 12 of every cycle",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three student approaches to sustaining a repeating Afro-Cuban 3–2 son clave while classmates improvise around it. Which approach fulfills the timeline role authentically?",
      choices: [
        "Adds spontaneous extra rim clicks whenever soloists pause so the clave stays busy",
        "Holds the exact 2-bar cycle (Bar 1: 1, '&' of 2, 4; Bar 2: 2, 3) with steady tempo, crisp tone, and zero flipped measures across every solo",
        "Speeds up during energetic solos and drops out during quiet solos so the volume changes constantly",
      ],
      correct: 1,
      rubric: {
        what: "maintaining an accurate, culturally grounded repeating bell or clave timeline steadily while classmates improvise around it",
        notYet:
          "Alters the timeline rhythm to imitate improvisers, drops beats, or flips the 2-bar cycle mid-performance.",
        partly:
          "Plays the clave or bell pattern accurately solo but drifts in tempo or adds unintended hits when contrasting solos enter.",
        yes: "Accurately maps and sustains culturally attributed bell or clave timelines as a steady ensemble reference, with live percussion performance verified separately by educator observation.",
      },
    },
  },

  // 35. TWELVE-BAR BLUES (G7 composition) — keys [1, 0, 2, 1, 2]
  "aivo.music.7.twelve-bar-blues": {
    materials:
      "12-bar blues lead-sheet grid (bars 1–12), chord-symbol chart (I7–IV7–V7), blues-scale pitch palette, notation/DAW sequencer app, and AAC form-bar tiles",
    stimulus:
      "12-Bar Blues Composition Blueprint (Key of C · 4/4 · AAB Melodic Architecture):\n• Phrase A  (Bars 1–4):   | m.1: C7 (I7) | m.2: C7 (I7) | m.3: C7 (I7) | m.4: C7 (I7) |\n    Melody: 2-bar opening statement (mm.1–2) + 2-bar breathing space or short turnaround fill (mm.3–4).\n• Phrase A' (Bars 5–8):   | m.5: F7 (IV7)| m.6: F7 (IV7)| m.7: C7 (I7) | m.8: C7 (I7) |\n    Melody: repeats or adapts the opening statement over F7 (highlighting F or Eb), then settles back to C7.\n• Phrase B  (Bars 9–12):  | m.9: G7 (V7) | m.10: F7 (IV7)| m.11: C7 (I7)| m.12: G7 (V7 turnaround) or C7 (final ending) |\n    Melody: contrasting closing answer starting higher over G7 -> F7 and resolving cleanly home onto C in m.11.\nPitch Palette (C Blues Scale): C – Eb – F – F#/Gb – G – Bb – C",
    teach:
      "Writing a 12-bar blues brings harmony, form, and melody together inside one of American music's most influential structures, created by African American musicians and foundational to jazz, rhythm and blues, and rock. The classic 12-bar chord progression divides neatly into three four-bar phrases: four bars of I7 (bars 1–4), two bars of IV7 returning to two bars of I7 (bars 5–8), and the signature turnaround V7 -> IV7 -> I7 -> I7/V7 (bars 9–12). Fitting a memorable melody inside that chorus works best with AAB phrasing: state your catchy melodic idea in bars 1–2 with space in 3–4, echo or vary it over the IV7 lift in bars 5–6 with space in 7–8, and write a contrasting answering phrase in bars 9–11 that lands firmly on the tonic.",
    guided: {
      prompt:
        "Check the 12-Bar Blues Composition Blueprint in the key of C. Which chord symbols occupy bars 5, 6, 9, and 10 of the standard 12-bar progression?",
      choices: [
        "Bar 5: G7 | Bar 6: G7 | Bar 9: F7 | Bar 10: C7",
        "Bar 5: F7 (IV7) | Bar 6: F7 (IV7) | Bar 9: G7 (V7) | Bar 10: F7 (IV7)",
        "Bar 5: C7 (I7) | Bar 6: G7 (V7) | Bar 9: C7 (I7) | Bar 10: G7 (V7)",
      ],
      correct: 1,
      hint: "Look at Phrase A' (bars 5–6) and the start of Phrase B (bars 9–10) on the blueprint.",
    },
    practice: {
      prompt:
        "You decide to compose your 12-bar blues in the key of G major/blues instead of C (where I7 = G7, IV7 = C7, V7 = D7). Which complete 12-bar chord sequence maps bars 1 through 12 accurately in G?",
      choices: [
        "G7–G7–G7–G7 | C7–C7–G7–G7 | D7–C7–G7–G7 (or D7 turnaround)",
        "G7–C7–D7–G7 | G7–C7–D7–G7 | C7–D7–G7–C7",
        "G7–G7–D7–D7 | C7–C7–C7–C7 | G7–G7–D7–G7",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each section of a composed 12-bar blues to its harmonic progression and melodic function.",
      pairs: [
        ["Bars 1–4 (I7 – I7 – I7 – I7)", "Phrase A: introduces the core 2-bar blues statement and response space"],
        ["Bars 5–8 (IV7 – IV7 – I7 – I7)", "Phrase A': echoes or adapts the statement over the subdominant shift"],
        ["Bars 9–10 (V7 – IV7)", "Phrase B climax: moves to the dominant chord for a contrasting melodic answer"],
        ["Bar 12 (V7 turnaround vs. I7 ending)", "Uses V7 to loop into another chorus or I7 to conclude the piece"],
      ],
    },
    check: {
      prompt:
        "A student sequences a 12-bar blues in C (bars 1–12) and puts continuous dense melody notes through every beat of bars 1–12 with no chord changes until bar 11. What two revisions align the piece with authentic 12-bar blues craft?",
      choices: [
        "Shorten the piece to 8 bars and delete all chord symbols from the printed lead sheet",
        "Use the 4+4+4 blues chord map (I7 -> IV7–I7 -> V7–IV7–I7) with rests in bars 3–4 and 7–8",
        "Shift every measure into a different key signature so no two bars share a chord function",
      ],
      correct: 1,
    },
    reteach:
      "Memorize the 12-bar blues chords with a simple number code: '4–2–2–1–1–2' -> FOUR bars of I, TWO bars of IV, TWO bars of I, ONE bar of V, ONE bar of IV, TWO bars of I (with bar 12 optionally flipping to V7 to spin back to bar 1). Then match your melody to that 3-row chart like three lines of a classic blues poem: Line 1 states the problem (bars 1–4), Line 2 repeats the problem with extra feeling over IV (bars 5–8), and Line 3 delivers the twist over V–IV and lands right back on home base in bar 11!",
    transfer: {
      setting: "Sequencing a class blues jam in a DAW",
      prompt:
        "You sequence a 12-bar blues backing + melody in F (I7 = F7, IV7 = Bb7, V7 = C7) in a DAW and want the 12-bar loop to cycle seamlessly for classmates to improvise over multiple choruses. Which chord belongs in bar 12 to pull listeners smoothly back into bar 1 (F7)?",
      choices: [
        "F7 (I7), adding a silent two-bar pause afterward to signal the loop restart",
        "Bb7 (IV7), skipping bar 9 and bar 10 completely to shorten the chorus",
        "C7 (V7 turnaround), building dominant tension that pulls cleanly back into F7 on bar 1",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three student lead sheets for a composed 12-bar blues in C (C blues scale: C–Eb–F–Gb–G–Bb). Which lead sheet accurately integrates chord symbols, 12-bar structure, and blues melody?",
      choices: [
        "10 bars total alternating only C and G major triads, paired with a continuous melody written in F-sharp major",
        "12 bars repeating C–Am–F–G three times in a row, paired with identical eighth-note melody bars copied throughout",
        "12 bars of C7, F7, C7, and G7–F7–C7 paired with an AAB C-blues melody using call-and-response rests and tonic resolution",
      ],
      correct: 2,
      rubric: {
        what: "composing a complete 12-bar blues lead sheet with accurate I7–IV7–V7 chord symbols and fitting AAB blues-scale melody",
        notYet:
          "Uses an uneven measure count, misplaces IV7 and V7 chords, or writes melody notes unrelated to the key and blues scale.",
        partly:
          "Maps the 12-bar chord symbols accurately in one key but writes a continuous melody without AAB phrasing or chord alignment.",
        yes: "Constructs an accurate 12-bar I7–IV7–V7 progression paired with an AAB blues-scale melody featuring call-and-response space and tonic resolution, with original scored or sequenced blues evaluated separately by educator rubric.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 — 15 SKILLS
  // =========================================================================

  // 36. ALL DIATONIC INTERVALS (G8 pitch-melody) — keys [0, 2, 1, 0, 2]
  "aivo.music.8.all-diatonic-intervals": {
    materials:
      "diatonic octave interval ladder (P1 through P8), keyboard half-step chart, interval ear-training audio clips, and AAC interval cards",
    stimulus:
      "Diatonic Intervals Within an Octave (Key of C Major from C4):\n• Unison (P1):        C4 -> C4   (0 half steps — identical pitch)\n• Major 2nd (M2):     C4 -> D4   (2 half steps — whole step)\n• Major 3rd (M3):     C4 -> E4   (4 half steps — bright opening of a major triad)\n• Perfect 4th (P4):   C4 -> F4   (5 half steps — open, bright leap)\n• Perfect 5th (P5):   C4 -> G4   (7 half steps — hollow, strong foundational leap)\n• Major 6th (M6):     C4 -> A4   (9 half steps — warm, wide upward leap)\n• Major 7th (M7):     C4 -> B4   (11 half steps — sharp tension one half step below octave)\n• Perfect Octave (P8):C4 -> C5   (12 half steps — same pitch class doubled higher)\nOther Diatonic Pairs inside C Major: Minor 2nd (1 hs: E–F, B–C) | Minor 3rd (3 hs: D–F, E–G, A–C) | Minor 6th (8 hs: E–C5) | Minor 7th (10 hs: D–C5).",
    teach:
      "Every melody moves through a sequence of intervals—the exact pitch distances separating two notes. Naming any diatonic interval accurately combines two measurements: its generic NUMBER (counting letter names inclusively from bottom to top, so C–D–E–F–G is a 5th) and its specific QUALITY (counting exact half steps, so 7 half steps = Perfect 5th). Within a major scale starting from tonic, all seven upward intervals are either Perfect (unison, 4th, 5th, octave) or Major (2nd, 3rd, 6th, 7th), while pairs starting on other scale degrees also yield Minor 2nds, 3rds, 6ths, and 7ths. Pairing half-step verification with clear aural landmarks lets you recognize and realize every diatonic interval up to an octave reliably.",
    guided: {
      prompt:
        "Use the Diatonic Intervals chart to identify the ascending interval from G4 up to E5 in G major. Count both letter names (G–A–B–C–D–E) and half steps (9 half steps). Which interval is it?",
      choices: [
        "Major 6th (6 letter names, 9 half steps)",
        "Perfect 5th (5 letter names, 7 half steps)",
        "Major 7th (7 letter names, 11 half steps)",
      ],
      correct: 0,
      hint: "Count G–A–B–C–D–E inclusively (6 letters) and match 9 half steps on the reference chart.",
    },
    practice: {
      prompt:
        "During an ear-training check, you hear a wide ascending leap spanning 11 half steps that creates sharp dissonant tension just one half step shy of the upper octave (such as F4 up to E5). Which interval did you hear?",
      choices: [
        "Perfect 5th (7 half steps)",
        "Minor 7th (10 half steps)",
        "Major 7th (11 half steps)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each written pitch pair to its exact interval number and quality.",
      pairs: [
        ["D4 up to A4 (7 half steps)", "Perfect 5th (P5)"],
        ["E4 up to G4 (3 half steps)", "Minor 3rd (m3)"],
        ["F4 up to B-flat4 (5 half steps)", "Perfect 4th (P4)"],
        ["G4 up to F#5 (11 half steps)", "Major 7th (M7)"],
      ],
    },
    check: {
      prompt:
        "A student is asked to realize a Perfect 4th above F4 on a keyboard and plays F4 up to B-natural4 (6 half steps), noticing it sounds tense instead of open and stable. What correction produces a true Perfect 4th above F4?",
      choices: [
        "Raise B-natural4 to C5 to span 7 half steps",
        "Lower B-natural4 one half step to B-flat4 so the interval spans exactly 5 half steps",
        "Lower F4 to E4 while keeping B-natural4 so the letter count becomes a 5th",
      ],
      correct: 1,
    },
    reteach:
      "Never judge an interval by letter names alone—always run a two-step check: 'Letters for the Number, Half Steps for the Quality!' First count fingers from the bottom letter to the top letter (for A up to F: A–B–C–D–E–F = 6th). Next count half steps (A to F = 8 half steps -> Minor 6th, whereas A to F# = 9 half steps -> Major 6th). Hearing how close a 7th sits to the octave (1 half step shy for M7, 2 half steps shy for m7) makes wide leaps just as recognizable as steps and thirds.",
    transfer: {
      setting: "Tuning vocal harmony parts",
      prompt:
        "In eighth-grade choir, the soprano melody sings E5–F#5–G#5 while the alto harmony sits a consistent Minor 3rd (3 half steps) or Major 3rd (4 half steps) diatonically below in E major. If the soprano holds G#5 and the alto sings E5 underneath, which interval separates the two voices?",
      choices: [
        "Major 3rd (E5 up to G#5 = 4 half steps)",
        "Minor 3rd (E5 up to G#5 = 3 half steps)",
        "Perfect 4th (E5 up to G#5 = 5 half steps)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "From starting note D4, build three requested intervals accurately: a Minor 3rd, a Perfect 5th, and a Major 6th. Which pitch list realizes all three intervals accurately?",
      choices: [
        "Minor 3rd = F#4 | Perfect 5th = G4 | Major 6th = Bb4",
        "Minor 3rd = F4 | Perfect 5th = A-flat4 | Major 6th = C5",
        "Minor 3rd = F4 (3 hs) | Perfect 5th = A4 (7 hs) | Major 6th = B4 (9 hs)",
      ],
      correct: 2,
      rubric: {
        what: "identifying all diatonic intervals within an octave by ear and half-step count and realizing them accurately from a given starting pitch",
        notYet:
          "Counts only letter names without half steps, confuses 4ths with 5ths, or misidentifies major versus minor qualities.",
        partly:
          "Identifies 2nds, 3rds, 5ths, and octaves accurately but confuses 4ths with 5ths or 6ths with 7ths on unfamiliar roots.",
        yes: "Accurately names and constructs all diatonic intervals from unison through octave using letter count, half-step span, and aural character, with live vocal or instrumental performance verified separately by educator observation.",
      },
    },
  },

  // 37. ANALYZE CHORD LOOP (G8 harmony) — keys [1, 0, 2, 1, 0]
  "aivo.music.8.analyze-chord-loop": {
    materials:
      "pop 4-chord loop audio excerpts, Roman-numeral wheel (I, ii, iii, IV, V, vi), bass-root pitch finder, and AAC Roman-numeral tiles",
    stimulus:
      "Diatonic Roman-Numeral Map & Common Pop 4-Chord Loops:\n• Uppercase = Major Triad (I, IV, V) | Lowercase = Minor Triad (ii, iii, vi)\n  Key of C:  I = C   | ii = Dm | iii = Em | IV = F  | V = G  | vi = Am\n  Key of G:  I = G   | ii = Am | iii = Bm | IV = C  | V = D  | vi = Em\n  Key of D:  I = D   | ii = Em | iii = F#m| IV = G  | V = A  | vi = Bm\n• Three Signature Pop 4-Chord Loops:\n  1) Axis Loop:       I – V – vi – IV   (in C: C – G – Am – F; in G: G – D – Em – C)\n  2) Anthem Rotation: vi – IV – I – V   (in C: Am – F – C – G; in G: Em – C – G – D)\n  3) Classic Doo-Wop: I – vi – IV – V   (in C: C – Am – F – G; in F: F – Dm – Bb – C)",
    teach:
      "Most chart-topping pop songs repeat a single four-chord harmonic loop underneath entire verses and choruses. Analyzing a four-chord loop by ear uses two reliable cues working together: first find the song's home key (scale degree 1) and track the bass root of each bar by scale degree (such as 1 -> 5 -> 6 -> 4), then confirm each chord's quality—major (uppercase Roman numeral: I, IV, V) or minor (lowercase Roman numeral: ii, iii, vi). Notice how the Axis loop (I–V–vi–IV) and the Anthem rotation (vi–IV–I–V) actually cycle through the exact same four chords starting on a different chord—shifting whether the loop feels bright and rooted (starting on I) or dramatic and bittersweet (starting on vi).",
    guided: {
      prompt:
        "Use the Diatonic Roman-Numeral Map to analyze a pop recording in G major whose repeating 4-bar chord loop is | G | D | Em | C |. Which Roman-numeral sequence labels both scale degree and major/minor quality accurately?",
      choices: [
        "I – IV – vi – V",
        "I – V – vi – IV",
        "ii – V – iii – IV",
      ],
      correct: 1,
      hint: "Find G, D, Em, and C on the Key of G row and keep uppercase for major triads and lowercase for minor triads.",
    },
    practice: {
      prompt:
        "You listen to a pop chorus in C major and hear the bass move down by step/skip: A (minor chord, bar 1) -> F (major, bar 2) -> C (major home, bar 3) -> G (major tension, bar 4), looping continuously. Which Roman-numeral label identifies this loop?",
      choices: [
        "vi – IV – I – V",
        "IV – vi – V – I",
        "ii – IV – I – V",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each repeating 4-chord progression in its listed major key to its exact Roman-numeral analysis.",
      pairs: [
        ["Key of D major: D – A – Bm – G", "I – V – vi – IV"],
        ["Key of C major: C – Am – F – G", "I – vi – IV – V"],
        ["Key of G major: Em – C – G – D", "vi – IV – I – V"],
        ["Key of F major: F – C – Dm – Bb", "I – V – vi – IV"],
      ],
    },
    check: {
      prompt:
        "A student analyzes the C-major loop C – G – Am – F and writes 'I – V – VI – IV' using uppercase 'VI' for A minor. Why is writing lowercase 'vi' musically important?",
      choices: [
        "Lowercase numerals indicate the chord should be played softly during the verse",
        "Lowercase numerals show that the chord lasts half as many beats as uppercase chords",
        "Lowercase numerals explicitly denote a minor triad (A–C–E), whereas uppercase VI would indicate a major triad (A–C#–E)",
      ],
      correct: 2,
    },
    reteach:
      "When decoding a pop loop by ear, hunt for the ONE minor chord in the four-chord cycle first! In almost every mainstream major-key pop loop, three chords sound bright and open (I, IV, V) and ONE chord sounds wistful and shadowed (usually vi, built on scale degree 6). Pin down which bar holds that minor chord—Bar 1 points straight toward vi–IV–I–V, Bar 2 points toward I–vi–IV–V, and Bar 3 points toward I–V–vi–IV! Then confirm every bass root against scale degrees 1, 4, 5, and 6.",
    transfer: {
      setting: "Transposing a cover for band rehearsal",
      prompt:
        "Your band learns a pop hit whose loop in C major is I – vi – IV – V (C – Am – F – G), and the singer asks to transpose it up to D major. Using the Roman-numeral formula, which four chords replace C – Am – F – G?",
      choices: [
        "D – Em – G – A",
        "D – Bm – G – A",
        "D – A – Bm – G",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You hear an 8-bar pop excerpt in G major repeating the same 4-bar chord loop twice: Bar 1 sounds settled and major (root G), Bar 2 drops a minor third in the bass to a shadowed minor chord (root E), Bar 3 steps down to a warm major chord (root C), and Bar 4 steps up a whole step to bright dominant tension (root D). Which chord-name AND Roman-numeral analysis is completely accurate?",
      choices: [
        "G – Em – C – D labeled as I – vi – IV – V in G major",
        "G – Em – D – C labeled as I – vi – V – IV in G major",
        "Em – C – G – D labeled as vi – IV – I – V in G major",
      ],
      correct: 0,
      rubric: {
        what: "analyzing repeating four-chord pop loops by ear using bass root motion and chord quality to assign accurate uppercase/lowercase Roman numerals",
        notYet:
          "Uses random chord numbers or ignores major/minor quality capitalization when labeling loops.",
        partly:
          "Identifies tonic (I) and the minor vi chord accurately by ear but swaps IV and V or mixes up key-specific letter translations.",
        yes: "Reliably identifies bass root scale degrees and major/minor chord qualities to label four-chord pop loops with accurate Roman numerals and transpose them across keys.",
      },
    },
  },

  // 38. ANALYZE GROOVE (G8 rhythm-meter) — keys [2, 1, 0, 2, 1]
  "aivo.music.8.analyze-groove": {
    materials:
      "16-step drum-and-bass groove analyzer chart, audio groove clips (funk, rock, hip-hop, R&B), tap/switch trigger pads, and visual beat-grid highlighter",
    stimulus:
      "Groove Anatomy Grid — Classic Funk / Pop 4/4 Bar (16 Sixteenth-Note Slots):\nSubdivision: | 1 | e | & | a | 2 | e | & | a | 3 | e | & | a | 4 | e | & | a |\nSnare (Back):| . | . | . | . | X | . | . | . | . | . | . | . | X | . | . | . |  <- Steady Backbeat on Beats 2 & 4\nKick (Sync): | X | . | . | . | . | . | X | . | . | . | X | . | . | . | . | . |  <- Downbeat 1 + Syncopated '&' of 2 & '&' of 3\nHi-Hat:      | x | . | x | . | x | . | x | . | x | . | x | . | x | . | x | . |  <- Straight Eighth-Note Frame\nGroove Formula: Recurring Backbeat (anchoring beats 2 & 4) + Displaced Syncopations (kicks/bass hitting off-beats like '&' of 2 and '&' of 3) = Forward Kinetic Pocket.",
    teach:
      "A song's 'groove'—the irresistible rhythmic feel that makes listeners nod their heads—comes from how steady anchor accents interact with playful off-beat displacements. Two essential rhythmic pillars define most modern popular grooves (rooted in African American R&B, funk, jazz, and rock traditions): the BACKBEAT and SYNCOPATION. The backbeat anchors beats 2 and 4 consistently—usually via crisp snare drum or handclaps—creating an energetic lift against beats 1 and 3. Syncopation weaves around that steady backbeat by placing kick-drum punches, bass plucks, or keyboard chords on unexpected off-beats (such as '&' of 2 or '&' of 3), generating tension that resolves cleanly back onto beat 1.",
    guided: {
      prompt:
        "Examine the Groove Anatomy Grid in the stimulus. Which two rhythmic layers demonstrate the steady backbeat AND the displaced syncopation working together?",
      choices: [
        "Hi-hat playing straight eighths on every beat while kick and snare rest silently",
        "Kick striking exclusively on beats 2 and 4 while snare plays continuous sixteenth notes",
        "Snare anchoring the recurring backbeat on beats 2 and 4 while kick pairs beat 1 with syncopated hits on '&' of 2 and '&' of 3",
      ],
      correct: 2,
      hint: "Check the Snare (Back) row for beats 2 and 4 and the Kick (Sync) row for off-beat '&' hits.",
    },
    practice: {
      prompt:
        "During a groove-analysis session, you hear a hip-hop track in 4/4 where a crisp clap strikes unwaveringly on beats 2 and 4, while the low sub-bass hits beat 1, skips beat 3 completely, and punches hard on the '&' of 2 and the 'a' of 3. What creates the track's syncopated pull?",
      choices: [
        "The sub-bass hitting beat 1 on the downbeat without any other drum layers",
        "The sub-bass placing strong accents on off-beat subdivisions ('&' of 2 and 'a' of 3) against the steady beats-2-and-4 backbeat",
        "The track changing time signature from 4/4 into 3/4 on every alternate measure",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each groove feature to its exact rhythmic definition and musical function.",
      pairs: [
        ["Backbeat", "Consistent rhythmic emphasis on weak beats 2 and 4 in 4/4"],
        ["Syncopated kick or bass attack", "Displaced accent landing on an off-beat subdivision such as '&' or 'a'"],
        ["Steady hi-hat subdivision", "Provides the uniform pulse grid measuring whether the groove is straight or swung"],
        ["Pocket consistency", "Tight micro-alignment between bass, drums, and accompaniment around the shared beat"],
      ],
    },
    check: {
      prompt:
        "A student tries to model the Groove Anatomy Grid by tapping beats 1, 2, 3, and 4 evenly with both hands together. Why does that demonstration miss the essential mechanics of the groove?",
      choices: [
        "Tapping all four downbeats equally erases both the beats-2-and-4 backbeat contrast and the off-beat '&' syncopations",
        "Grooves cannot be modeled with tapping because only electric guitars can create syncopation",
        "Beats 1 and 3 must always be accented louder than beats 2 and 4 in rock and funk backbeats",
      ],
      correct: 0,
    },
    reteach:
      "Think of a great groove like a suspension bridge: the steady snare backbeat on beats 2 and 4 forms the tall steel towers holding the whole span upright, while the syncopated kick drum and bass line are the swooping cables jumping off-beat between those towers! When analyzing any song's groove, lock onto beats 2 and 4 first (snap or tap the backbeat), then ask: 'Where is the kick drum or bass guitar sneaking in BETWEEN the beats?' Naming both the backbeat anchor and the exact off-beat slot gives you a complete rhythmic model.",
    transfer: {
      setting: "Programming a funk beat in a DAW",
      prompt:
        "You open a 16-step drum sequencer (1 e & a 2 e & a 3 e & a 4 e & a) to recreate an R&B groove with a crisp backbeat and sixteenth-note syncopation. Which drum placement satisfies both features cleanly?",
      choices: [
        "Snare on beats 1 and 3 (steps 1 and 9); kick on beats 1, 2, 3, and 4 (steps 1, 5, 9, 13)",
        "Snare on every single step 1–16; kick muted completely",
        "Snare on beats 2 and 4 (steps 5 and 13); kick on beat 1 (step 1), 'a' of 2 (step 8), and '&' of 3 (step 11)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An eighth grader listens to a funk track in 4/4 and writes an analysis of its groove. Which explanation accurately models how the backbeat and syncopation interact?",
      choices: [
        "The snare drum plays random off-beats with no steady pattern while the kick plays only quarter notes on 1–2–3–4",
        "The snare drum locks down a crisp backbeat on beats 2 and 4, giving the ear a predictable frame that makes the bass and kick's displaced '&' and 'a' accents pop out as syncopation",
        "The groove works because all instruments accelerate gradually from 90 BPM to 120 BPM inside every single measure",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how a recurring beats-2-and-4 backbeat and displaced off-beat syncopations interact to shape a groove",
        notYet:
          "Confuses beats 1 and 3 with the backbeat or cannot locate off-beat syncopated attacks on a subdivision grid.",
        partly:
          "Identifies the snare backbeat on beats 2 and 4 accurately but misses specific off-beat syncopations in kick or bass layers.",
        yes: "Accurately maps both the recurring backbeat and specific off-beat syncopations and explains how their interaction drives a groove, with live tapping demonstration verified separately by educator observation.",
      },
    },
  },

  // 39. ANALYZE MELODIC DESIGN (G8 pitch-melody) — keys [0, 2, 1, 0, 2]
  "aivo.music.8.analyze-melodic-design": {
    materials:
      "8-bar classical/folk melody contour score, range & climax highlight markers, cadence reference cards (half vs. authentic), and score playback",
    stimulus:
      "8-Bar Melodic Design Score — 'Evening River' (Key of G Major · 3/4 · Moderato):\n• Phrase 1 (mm.1–4): starts on D4 (m.1, mp), arches steadily up through G4–B4–D5, and pauses openly on A4 (over D major / V chord) at m.4 -> HALF CADENCE (sounds like a musical comma/question).\n• Phrase 2 (mm.5–8): starts on D4 (m.5), climbs boldly past D5 to reach the melody's single highest note G5 on beat 1 of m.6 (CLIMAX, crescendo to mf/f), then descends gracefully stepwise down to rest on G4 (over G major / I chord) at m.8 -> AUTHENTIC CADENCE (musical period/closure).\n• Melodic Range: Lowest pitch = D4 | Highest pitch = G5 -> Total Span = 11th (octave + perfect 4th).",
    teach:
      "Every memorable melody is built like a piece of architecture with three structural landmarks: RANGE, CLIMAX, and CADENCES. Range measures the span from the lowest note to the highest note, showing whether a tune stays compact and intimate or opens expansively across registers. The climax is the melody's highest or most dramatic focal point—composers often save that single peak pitch for roughly two-thirds through the melody so the music builds naturally toward one rewarding summit. Cadences are the musical punctuation marks closing each phrase: a half cadence pauses openly on V (like a comma or question), while an authentic cadence settles conclusively from V to I on tonic (like a period). Identifying these landmarks lets you shape dynamics and phrasing purposefully.",
    guided: {
      prompt:
        "Inspect the 'Evening River' Melodic Design Score in G major. Where is the melody's climax located, and what phrasing choice brings out that structural landmark?",
      choices: [
        "Beat 1 of measure 6 (high G5); crescendo gradually through measure 5 to arrive with warm focus on G5, then taper toward the m.8 cadence",
        "Measure 1 (low D4); play fortissimo immediately on the first note and stay loud through measure 8",
        "Measure 4 (A4); drop to sudden silence before measure 5 and play measure 6 whisper-soft",
      ],
      correct: 0,
      hint: "Locate the label CLIMAX on Phrase 2 of the stimulus score and trace the natural dynamic arc leading into and out of it.",
    },
    practice: {
      prompt:
        "In 'Evening River' (Key of G Major), Phrase 1 ends on A4 over a D-major (V) chord at measure 4, whereas Phrase 2 ends on G4 over a G-major (I) chord at measure 8. How do those two cadences contrast structurally?",
      choices: [
        "Measure 4 is an authentic cadence giving final closure, while measure 8 is a half cadence leaving a question open",
        "Both measures 4 and 8 are identical tonic cadences that conclude the melody completely",
        "Measure 4 is a half cadence creating open expectancy like a comma, while measure 8 is an authentic cadence delivering full resolution like a period",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each melodic-design landmark to how a musician identifies and shapes it.",
      pairs: [
        ["Melodic range", "Total pitch distance from the lowest written note to the highest written note"],
        ["Melodic climax", "The unique high point or peak of tension shaped with a purposeful crescendo"],
        ["Half cadence (pausing on V)", "Open phrase ending that leaves forward expectancy into the answering phrase"],
        ["Authentic cadence (V -> I on tonic)", "Conclusive resolution where the phrase tapers calmly to home base"],
      ],
    },
    check: {
      prompt:
        "A melody in C major stays between G4 (lowest) and G5 (highest), reaching G5 only once in measure 6. What is the melody's exact range, and why does hitting G5 only once strengthen its design?",
      choices: [
        "Its range is a Perfect 5th, and repeating the peak note in every bar creates the strongest contrast",
        "Its range is a Perfect Octave (G4 to G5), and saving G5 for a single arrival makes measure 6 an unmistakable climax",
        "Its range is a Major 3rd, and the lowest pitch always serves as the emotional climax",
      ],
      correct: 1,
    },
    reteach:
      "Draw an imaginary mountain-trail map right over any eight-measure melody! Mark the valley floor (lowest note) and the summit (highest note) to measure the RANGE. Circle the single tallest summit flag—that is your CLIMAX, so climb steadily in dynamic energy toward it and coast gently down the far slope afterward. Finally, place a comma at the open halfway overlook (HALF CADENCE on V) and a period at the camp back at the trailhead (AUTHENTIC CADENCE on I).",
    transfer: {
      setting: "Shaping a solo audition etude",
      prompt:
        "You receive an 8-bar solo etude in F major with no printed dynamics: lowest note C4 (m.1), open pause on C5 over C major (V) at m.4, single peak on F5 at m.6, and stepwise descent to F4 over F major (I) at m.8. Which added dynamic plan reflects the melody's built-in architecture?",
      choices: [
        "Start mp at m.1, ease slightly at the open m.4 half cadence, build steadily toward f at the m.6 F5 climax, and decrescendo warmly to mp at the m.8 tonic resolution",
        "Play ff from beat 1 of m.1 through beat 4 of m.8 without breathing or changing intensity anywhere",
        "Crescendo to ff on the lowest note C4 in m.1 and fade down to pp right on the peak note F5 in m.6",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Examine an 8-bar melody in D major: lowest pitch A3 (m.1), Phrase 1 pauses on E4 over A major (m.4), highest pitch D5 arrives once on beat 1 of m.7, and Phrase 2 closes on D4 over D major (m.8). Which complete melodic analysis and phrasing plan is accurate?",
      choices: [
        "Range = D4 to D5 (octave); Climax = m.4 E4; m.4 is an authentic cadence and m.8 is a half cadence",
        "Range = A3 to E4 (5th); Climax = m.1 A3; both cadences pause unresolved on the dominant chord",
        "Range = A3 to D5 (11th); m.4 is an open half cadence on V; m.7 D5 is the climax shaped by rising dynamic build; m.8 closes with an authentic cadence on tonic I",
      ],
      correct: 2,
      rubric: {
        what: "analyzing a melody's range, climax, and half/authentic cadences and linking those landmarks directly to phrasing and dynamic shape",
        notYet:
          "Misidentifies the lowest or highest pitch, ignores phrase cadences, or applies random dynamics unrelated to contour.",
        partly:
          "Finds the highest pitch (climax) and range accurately but confuses half and authentic cadences or leaves phrasing flat.",
        yes: "Accurately identifies melodic range, peak climax, and half versus authentic cadences and explains coherent dynamic phrasing, with live expressive performance verified separately by educator observation.",
      },
    },
  },

  // 40. DESIGN AN INTERPRETATION (G8 dynamics-expression) — keys [1, 0, 2, 1, 0]
  "aivo.music.8.design-an-interpretation": {
    materials:
      "unmarked 16-bar short score (pitches and rhythms printed, dynamics/tempo/articulation left open), interpretation planning rubric, audio comparison clips, and AAC rationale cards",
    stimulus:
      "Open Score for Interpretation — 'Winter Lantern' (16 Bars · E Natural Minor · 3/4 Time):\n• Section A (mm.1–8): low-to-middle register flowing stepwise eighth- and quarter-note melody over sparse sustained E-minor bass fifths; ends with an open half cadence on B major (V) at m.8.\n• Section B (mm.9–12): moves higher into upper register with wider dramatic leaps and faster harmonic changes (C -> Am -> F#dim -> B7).\n• Section A' (mm.13–16): opening theme returns softly in low register, settling calmly onto E minor (I) at m.16.\nInterpretive Decisions Required: 1) Tempo  2) Dynamic Arc  3) Articulation  4) Musical Justification citing score evidence.",
    teach:
      "When a score leaves dynamics, tempo, and articulation choices open—as in Baroque manuscripts, folk arrangements, or contemporary lead sheets—the musician steps into the role of interpreter. Designing a persuasive interpretation is NOT picking random loud or soft spots; every choice about tempo, dynamics, and articulation must work together to illuminate evidence already written into the score: its mode, register, harmonic tension, rhythmic density, and form. On 'Winter Lantern' above, the sparse E-minor opening invites a reflective, connected mood, the climbing upper-register Section B with rapid chord shifts justifies swelling intensity and forward drive, and the low-register return at m.13 supports a quiet, resolved close.",
    guided: {
      prompt:
        "Review 'Winter Lantern' (E natural minor, 3/4, A–B–A'). Which interpretive plan best aligns tempo, dynamics, and articulation with the score's written harmonic and register shifts?",
      choices: [
        "Fast march tempo (140 BPM), constant ff throughout all 16 bars, and harsh staccato on every note",
        "Flowing moderate tempo (Andante, ~76 BPM), legato mp in Section A, crescendo to f with slightly weighted forward push in high Section B, and soft legato p with gentle ritardando at m.16",
        "Play Section A at 130 BPM loud and crisp, drop suddenly to 40 BPM whisper-soft at the climbing Section B climax, and blast ff on the quiet final chord",
      ],
      correct: 1,
      hint: "Match the calm low opening, climbing tense middle section (mm.9–12), and returning low ending to coherent dynamic and articulation arcs.",
    },
    practice: {
      prompt:
        "Two eighth graders propose contrasting interpretations of the exact same unmarked lively G-major dance tune in 6/8. Student 1 chooses a crisp Allegro with light staccato leaps and echo piano repeats, citing the buoyant 6/8 dance rhythm and bright major key. Student 2 says, 'I picked random loud beats because it sounded fun.' Why is Student 1's defense stronger musically?",
      choices: [
        "Student 1 justifies coherent tempo, dynamic, and articulation choices directly using score evidence (meter, key, and rhythmic character)",
        "Student 1 proves there is only one legally acceptable tempo for every piece in 6/8 time",
        "Student 1 avoids changing dynamics anywhere in the piece so every bar sounds identical",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each written clue inside an unmarked score to a musically grounded interpretive choice it supports.",
      pairs: [
        [
          "Long stepwise phrases in a minor key over sparse sustained bass notes",
          "Legato articulation, warm p–mp opening, and unhurried lyrical tempo",
        ],
        [
          "Rising leaps paired with rapid chord changes into a high climax bar",
          "Gradual crescendo and subtle forward energy leading into the peak",
        ],
        [
          "Exact repeat of a four-bar rhythmic motif right after its first statement",
          "Contrasting echo dynamic (mf then p) to keep the repetition engaging",
        ],
        [
          "Final two measures descending stepwise to tonic at the end of a quiet piece",
          "Gentle decrescendo and slight ritardando signaling arrival and closure",
        ],
      ],
    },
    check: {
      prompt:
        "Suppose a pianist decides to perform 'Winter Lantern' with a bolder, more dramatic character than a classmate's quiet lullaby reading. Under what condition can TWO different interpretations of the same score both earn full credit?",
      choices: [
        "Whenever both students alter written pitches and time signatures freely to match their personal mood",
        "Whenever each student sustains louder dynamics than the other during the climax and closing bars",
        "Whenever each reading keeps tempo, dynamics, and articulation consistent and cites score evidence",
      ],
      correct: 2,
    },
    reteach:
      "Designing an interpretation works just like building a persuasive argument in English class: Claim + Evidence! Your CLAIM is your trio of musical decisions (Tempo + Dynamic Map + Articulation Plan). Your EVIDENCE comes straight off the staff—pointing to exact measures where the melody climbs to a peak, where harmony shifts to tense V7 chords, or where a familiar theme returns. When your three decisions reinforce each other and match what the composer wrote on the page, your interpretation sounds convincing and purposeful.",
    transfer: {
      setting: "Directing a chamber trio rehearsal",
      prompt:
        "You are coaching a flute, clarinet, and cello trio on a 12-bar unmarked folk arrangement where mm.1–4 introduce a playful dotted-rhythm dance, mm.5–8 switch to sustained lyrical half notes, and mm.9–12 bring back the dance theme louder. How should you defend your interpretive plan to the players?",
      choices: [
        "Play all twelve measures heavily slurred and slow at an unchanging dynamic so every section shares one continuous somber texture",
        "Match crisp mf staccato to the mm.1–4 dotted dance, smooth mp legato to the mm.5–8 half notes, and accented f to the mm.9–12 return",
        "Let each player choose an independent tempo, articulation, and dynamic arc across the three sections so the trio sounds spontaneous",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate submits this interpretive defense for 'Winter Lantern' (E minor, A–B–A'): 'I chose Andante (76 BPM) with smooth legato mp in mm.1–8 because of the stepwise minor melody and open bass fifths; I build to mf–f with broad tenuto weight in mm.9–12 because the register rises and chords change every measure into B7; I return to soft legato p with a slight ritardando in mm.13–16 to honor the returning low theme.' Which evaluation accurately assesses this plan?",
      choices: [
        "The plan coordinates tempo, dynamics, and articulation coherently across A–B–A' and justifies each choice with score evidence",
        "The plan contradicts minor-key performance practice because E-minor pieces must remain pianissimo even through rising harmonic tension",
        "The plan omits articulation decisions completely and leaves out any reference to register changes or chord movement in measures 9–12",
      ],
      correct: 0,
      rubric: {
        what: "designing a coherent interpretation (tempo, dynamics, articulation) of a short score and defending choices with specific musical evidence",
        notYet:
          "Picks disconnected tempo or volume choices without citing score features such as contour, harmony, rhythm, or form.",
        partly:
          "Selects reasonable dynamics and tempo for a piece but offers only vague mood preferences instead of citing concrete score evidence.",
        yes: "Designs a unified tempo, dynamic, and articulation plan and defends every interpretive choice with clear score-based evidence, with live realization evaluated separately by educator observation.",
      },
    },
  },

  // 41. EVIDENCE-BASED CRITIQUE (G8 listening) — keys [2, 1, 0, 2, 1]
  "aivo.music.8.evidence-based-critique": {
    materials:
      "agreed ensemble critique rubric (intonation, rhythmic precision, balance, expression), timestamped performance recording log, score excerpt, and AAC feedback frames",
    stimulus:
      "Agreed Concert Critique Criteria & Listening Evidence Log (8th-Grade Wind Ensemble — 'Northern Ridge', 2:15):\nAgreed Criteria:  1) Rhythmic Alignment   2) Ensemble Balance   3) Dynamic Contrast   4) Articulation Clarity\nTimestamped Listening Notes:\n• 0:00–0:28 (mm.1–12): Low brass and woodwinds lock cleanly onto the dotted-quarter pulse; staccato accompaniment stays crisp.\n• 0:29–0:54 (mm.13–24): Flute/clarinet melody is marked mf, while trumpet accompaniment marked mp plays noticeably louder, masking the woodwind tune at 0:38 (m.17).\n• 0:55–1:30 (mm.25–40): Smooth crescendo across mm.29–32 builds effectively from p to f with clear, unified accents on beat 1 of m.33 (1:14).\n• 1:31–2:15 (mm.41–60): Tempo accelerates slightly at 1:48 (m.49) during the snare-drum solo transition before stabilizing at m.53.",
    teach:
      "An evidence-based music critique goes far beyond saying 'that sounded great' or 'I didn't like the middle.' Professional adjudicators and thoughtful musicians evaluate a performance against AGREED CRITERIA—such as rhythmic alignment, ensemble balance, dynamic contrast, or articulation clarity—and back every strength or growth suggestion with LOCATABLE EVIDENCE (an exact timestamp or measure number and a concrete description of what sounded there). When you write 'At 0:38 (m.17), trumpet accompaniment overpowered the mf woodwind melody,' both the performers and any other listener can replay 0:38 immediately, hear the exact evidence, and act on constructive, respectful feedback.",
    guided: {
      prompt:
        "Inspect the 'Northern Ridge' Listening Evidence Log. Which critique sentence best pairs an agreed criterion with locatable listening evidence for a constructive growth area?",
      choices: [
        "The trumpets ruined the whole song because brass instruments are always way too harsh",
        "The performance had good energy overall, though some unspecified middle part sounded messy",
        "For Ensemble Balance, at 0:38 (m.17) the mp trumpet accompaniment played louder than the mf woodwind melody, masking the foreground line",
      ],
      correct: 2,
      hint: "Look for a statement that names one agreed criterion, cites a specific timestamp/measure from the log, and describes what happened objectively.",
    },
    practice: {
      prompt:
        "A classmate reads a peer's critique draft: 'Dynamic Contrast was awesome because the band got really cool and exciting near the middle.' Which revision transforms that vague compliment into a strong evidence-based critique using the log?",
      choices: [
        "Change 'awesome' to 'extraordinary' and add three exclamation points at the end",
        "Cite 0:55–1:14 (mm.29–33), noting how the ensemble shaped a gradual crescendo from p to f and aligned unified accents on beat 1 of m.33",
        "Remove the Dynamic Contrast criterion completely and write only about the uniforms on stage",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each critique statement into whether it uses cited listening evidence tied to agreed criteria or relies on unsupported general opinion.",
      pairs: [
        [
          "At 1:48 (m.49), tempo rushed during the snare transition before settling at m.53",
          "Evidence-based critique tied to Rhythmic Alignment",
        ],
        [
          "At 0:00–0:28 (mm.1–12), crisp staccato wind accompaniments stayed locked to the dotted-quarter pulse",
          "Evidence-based strength tied to Articulation and Rhythm",
        ],
        [
          "I thought the middle part sounded boring and kind of annoying",
          "Unsupported personal opinion without criteria or evidence",
        ],
        [
          "Everyone played super nicely and deserved an A+ for effort",
          "Unsupported general praise without locatable musical evidence",
        ],
      ],
    },
    check: {
      prompt:
        "Why do music adjudicators agree on explicit evaluation criteria BEFORE listening to a concert or recording?",
      choices: [
        "Shared criteria anchor every judgment to observable musical goals (like balance and rhythm) rather than shifting personal taste",
        "Shared criteria guarantee that every single ensemble receives the exact same score regardless of performance",
        "Shared criteria prevent listeners from writing down measure numbers or timestamps during playback",
      ],
      correct: 0,
    },
    reteach:
      "Build every sentence of an evidence-based critique with the three-part C–L–O formula: CRITERION (which agreed goal you are judging), LOCATION (exact timestamp or measure number anyone can replay), and OBSERVATION (concrete sound detail—what happened and why it mattered). For example: 'On Dynamic Contrast [C], between 0:55 and 1:14 in mm.29–33 [L], the unified crescendo from p to f landed cleanly on accented beat 1 [O].' That formula keeps feedback fair, respectful, specific, and genuinely helpful to performers.",
    transfer: {
      setting: "Peer-reviewing a choir concert video",
      prompt:
        "Your choir agrees to evaluate a rehearsal recording on Intonation, Diction, and Balance. At 1:05 (m.34), you notice the final 't' consonants on 'bright' land scattered across beats 3 and 4, while at 0:22 (m.9) the alto harmony blends warmly beneath the sopranos. Which peer-review summary applies the critique standard best?",
      choices: [
        "Offer general praise like 'Nice job, try harder on the singing next time' without citing timestamps or criteria",
        "Focus solely on harsh personal criticism of the m.34 consonants while ignoring the strong vocal balance at m.9",
        "Cite Balance at 0:22 (m.9) where altos supported sopranos cleanly, and suggest aligning Diction at 1:05 (m.34) on beat 4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using the 'Northern Ridge' log in the stimulus, which short two-part critique (one strength + one next step) fully satisfies Grade 8 evidence-based critique criteria?",
      choices: [
        "Strength: The band sounded awesome and very musical throughout the piece. Next step: Practice the middle bars more so the group feels tighter at the concert.",
        "Strength (Dynamics): Smooth p-to-f crescendo across 0:55–1:14 (mm.29–33) into unified accents. Next step (Balance & Rhythm): Lower trumpets to mp at 0:38 (m.17) and steady the 1:48 snare transition.",
        "Strength: The snare drum played energetically and loudly at 1:48. Next step: Replace the woodwind melody players with extra trumpets because brass projects farther.",
      ],
      correct: 1,
      rubric: {
        what: "writing a constructive, respectful performance critique grounded in agreed musical criteria and specific locatable listening evidence",
        notYet:
          "Offers only subjective taste judgments ('good', 'boring') with no musical criteria, measure numbers, or timestamps.",
        partly:
          "Names agreed musical criteria accurately but cites vague locations ('near the middle') rather than specific timestamps or observable details.",
        yes: "Evaluates strengths and constructive next steps clearly against agreed criteria backed by exact timestamps or measure references listeners can verify.",
      },
    },
  },

  // 42. FASTER SYNCOPATION (G8 rhythm-meter) — keys [0, 2, 1, 0, 2]
  "aivo.music.8.faster-syncopation": {
    materials:
      "sixteenth-note syncopation drill strips (1 e & a), adjustable tempo visual metronome (72 -> 92 -> 112 BPM), drum/mallet/switch pads, and tempo-drift monitor",
    stimulus:
      "Sixteenth-Note Syncopation Grid (4/4 Meter · Performance Tempo Target: 112 BPM):\nBeat 1 & Beat 2 Slots:  | 1 | e | & | a | 2 | e | & | a | 3 | e | & | a | 4 | e | & | a |\nPattern X (Syncopa):    | X | X | . | X | X | . | X | . | X | X | . | X | X | . | . | . |\n  Beat 1: sixteenth (1) + eighth (e–&) + sixteenth (a)  [classic '1 e - a' sixteenth syncopation!]\n  Beat 2: eighth (2–e) + eighth (&–a)                    [steady anchor beat]\n  Beat 3: sixteenth (3) + eighth (e–&) + sixteenth (a)  [repeated syncopa]\n  Beat 4: quarter note (4–e–&–a)                         [grounded cadence]\nAnti-Rushing Strategy: Keep every sixteenth subdivision ('1 e & a') strictly equal in length; rushing happens when players shorten the held middle eighth ('e–&') and attack 'a' too early.",
    teach:
      "Sixteenth-note syncopation—such as the classic 'sixteenth–eighth–sixteenth' pattern counted '1 e (hold &) a'—gives funk, Latin jazz, concert-band marches, and modern pop their crisp rhythmic snap. At a lively performance tempo (like 112 BPM), the single biggest trap is RUSHING: players instinctively clip the middle eighth note ('e' through '&') short, causing 'a' and the following downbeat to arrive early and snowball the tempo forward. Keeping all four sixteenth slots ('1 e & a') evenly spaced inside a steady pulse—and stepping up tempo gradually with a metronome rather than jumping straight to full speed—locks brisk sixteenth syncopations cleanly into the pocket.",
    guided: {
      prompt:
        "Examine Beat 1 of Pattern X on the Sixteenth-Note Syncopation Grid (sixteenth on '1', eighth spanning 'e' and '&', sixteenth on 'a'). Which exact subdivision slots carry a sounded attack, and which slot is held silently?",
      choices: [
        "Attacks land on '1', 'e', and 'a', while the '&' slot is sustained from 'e' without re-striking",
        "Attacks land on '1', '&', and 'a', while the 'e' slot is left as a silent rest",
        "Attacks land on all four slots '1', 'e', '&', and 'a' evenly with no syncopation",
      ],
      correct: 0,
      hint: "Look across the first four boxes (1 | e | & | a) in the Pattern X row and spot the single dot (.) indicating the held slot.",
    },
    practice: {
      prompt:
        "When stepping up a sixteenth-note syncopated passage ('1 e - a | 2 &') from 76 BPM to a brisk 112 BPM performance tempo, a percussionist consistently arrives ahead of the metronome by beat 3. What is the most common rhythmic cause of rushing in this figure?",
      choices: [
        "Holding beat 2 too long so the following measure enters behind the pulse",
        "Playing soft dynamics, which automatically pushes every subdivision faster",
        "Clipping the held middle eighth ('e–&') short, pulling 'a' and beat 2 early",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each sixteenth-note rhythmic cell inside one 4/4 beat to its exact '1 e & a' attack counts.",
      pairs: [
        ["Sixteenth – eighth – sixteenth (syncopa)", "Attacks on 1, e, and a (hold across &)"],
        ["Eighth – two sixteenths", "Attacks on 1, &, and a (hold across e)"],
        ["Two sixteenths – eighth", "Attacks on 1, e, and & (hold across a)"],
        ["Dotted eighth – sixteenth", "Attacks on 1 and a (hold across e and &)"],
      ],
    },
    check: {
      prompt:
        "You have mastered a brisk sixteenth-note syncopated etude accurately at 80 BPM, and your target concert tempo is 112 BPM. Which practice progression builds accuracy at 112 BPM without rushing?",
      choices: [
        "Jump immediately to 132 BPM right away so 112 BPM feels slow even if subdivisions blur together",
        "Raise the metronome in steps (80 -> 92 -> 102 -> 112 BPM), keeping relaxed motion and full length on '&'",
        "Turn the metronome off completely and guess a lively pulse while glancing only at beat 1 of each bar",
      ],
      correct: 1,
    },
    reteach:
      "In a brisk '1 e (hold) a | 2' syncopation, the magic ingredient that stops rushing is giving the held middle note ('e–&') its FULL two-sixteenth breath! Silently hear the hidden '&' tick inside that middle note—say '1–e–(and)–a–2' steadily—and keep your hand or airstream relaxed rather than tense. Tension squeezes tiny subdivisions together and pulls the tempo ahead; relaxed even subdivisions make 112 BPM feel spacious and rock-steady.",
    transfer: {
      setting: "Playing a brass-band funk riff",
      prompt:
        "A pep-band horn line plays a 2-bar funk motif at 108 BPM featuring 'dotted eighth + sixteenth' on beat 1 ('1 - - a') followed by a quarter note on beat 2. Where must the sixteenth note land so the riff grooves cleanly without rushing?",
      choices: [
        "Precisely on the fourth sixteenth slot ('a' of beat 1), after sustaining calmly across '1', 'e', and '&'",
        "Halfway through beat 1 on '&', turning the figure into two even eighth notes",
        "Immediately after beat 1 on 'e', leaving silence through '&' and 'a'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare the exact sixteenth-note attack counts for this 1-bar syncopated rhythm in 4/4 at 112 BPM:\nBeat 1: sixteenth–eighth–sixteenth | Beat 2: eighth rest–eighth note | Beat 3: dotted eighth–sixteenth | Beat 4: quarter note.\nWhich grid lists EVERY sounded attack slot accurately?",
      choices: [
        "1, &, a | 2, & | 3, e, & | 4",
        "1, e, & | 2 | 3, & | 4, a",
        "1, e, a | & (of 2) | 3, a | 4",
      ],
      correct: 2,
      rubric: {
        what: "preserving exact, even sixteenth-note subdivisions inside syncopated patterns at a steady performance tempo without rushing",
        notYet:
          "Compresses held middle eighth notes, turns dotted-eighth/sixteenth figures into even eighths, or accelerates steadily ahead of the pulse.",
        partly:
          "Counts and realizes sixteenth syncopations accurately at slow tempos but rushes held '&' slots at performance tempo.",
        yes: "Accurately maps all sixteenth-note syncopated attack slots and explains anti-rushing subdivision strategies at performance tempo, with live realization verified separately by educator observation.",
      },
    },
  },

  // 43. NOTATE FULL MELODY (G8 notation) — keys [1, 0, 2, 1, 0]
  "aivo.music.8.notate-full-melody": {
    materials:
      "8-bar manuscript paper or engraving software, music-engraving rules reference card (stems, beams, rests, spacing), treble/bass clef strips, and peer readability checklist",
    stimulus:
      "Music Engraving Standards — Making an 8-Bar Melody Instantly Readable (4/4 Meter):\n1) Stem Direction: Noteheads BELOW Line 3 -> stem goes UP on the RIGHT side of notehead. Noteheads ABOVE Line 3 -> stem goes DOWN on the LEFT side. Noteheads ON Line 3 -> stem goes DOWN (or matches beamed neighbors).\n2) Beaming Across Beats: Beam eighth and sixteenth notes cleanly within beats (or pairs beats 1–2 and 3–4); NEVER beam across the center of a 4/4 measure (between beat 2 and beat 3)!\n3) Center-of-Bar Rest Rule: Keep the middle of a 4/4 bar visible! Silence on beats 2 & 3 = TWO quarter rests (beat 2 + beat 3), NEVER one half rest straddling beats 2–3. Silence on beats 1–2 or beats 3–4 = one half rest.\n4) Proportional Horizontal Spacing: Whole and half notes receive noticeably wider blank horizontal space after them than quarter, eighth, or sixteenth notes.",
    teach:
      "Writing down an eight-measure melody is only half finished when the pitches are right—for another musician to sight-read your score smoothly on the first try, your notation must obey standard engraving grammar for stems, beams, rests, and spacing. Stem rules keep stems tucked neatly inside the staff (up on the right below Line 3, down on the left above Line 3). Beaming and rest rules reveal the invisible midpoint of a 4/4 measure—never beam notes across beats 2 and 3, and never hide beat 3 inside a half rest covering beats 2–3. Finally, proportional spacing gives long notes wider horizontal room than short notes so a player's eyes read rhythmic proportions instantaneously.",
    guided: {
      prompt:
        "Inspect the Music Engraving Standards card. In treble clef, you need to notate a standalone quarter note on F4 (Space 1) followed by a standalone quarter note on D5 (Line 4). How must both stems be drawn?",
      choices: [
        "F4 stem down on the left side; D5 stem up on the right side",
        "F4 stem up on the right side (below Line 3); D5 stem down on the left side (above Line 3)",
        "Both stems pointing upward on the left side of the noteheads",
      ],
      correct: 1,
      hint: "Check Rule 1 on the card: compare whether Space 1 (F4) and Line 4 (D5) sit below or above the middle line (Line 3 = B4).",
    },
    practice: {
      prompt:
        "In measure 4 of your 4/4 melody, a player strikes a quarter note on beat 1, rests through beats 2 and 3, and strikes a quarter note on beat 4. Which rest notation follows the Center-of-Bar Rest Rule so sight-readers immediately see beat 3?",
      choices: [
        "Two separate quarter rests (one on beat 2 and one on beat 3) so the middle of the measure stays clear",
        "One single half rest spanning across beats 2 and 3 so fewer symbols appear on the page",
        "Four separate eighth rests squeezed tightly next to beat 1 with no spacing before beat 4",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each engraving correction on an 8-measure 4/4 melody to the readability standard it enforces.",
      pairs: [
        [
          "Splitting an eighth-note beam between beat 2 ('&' of 2) and beat 3",
          "Beaming rule: never obscure the center of a 4/4 measure",
        ],
        [
          "Flipping a C5 (Space 3) stem from upward-right to downward-left",
          "Stem direction rule for notes above the middle line",
        ],
        [
          "Leaving twice as much horizontal white space after a half note as after a quarter note",
          "Proportional horizontal spacing for instant sight-reading",
        ],
        [
          "Using one half rest for silence across beats 3 and 4",
          "Valid half-bar rest grouping that respects the bar midpoint",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes an 8-bar melody in 4/4 and beams six consecutive eighth notes together across beats 1, 2, and 3 into one giant beam, then squeezes measure 8's whole note into a tiny corner at the end of the line. How will those two engraving habits affect a classmate sight-reading the part?",
      choices: [
        "Both habits improve speed because one long beam reduces ink on the page",
        "Both habits automatically change the key signature from major into natural minor",
        "Beaming across beats 2–3 hides beat 3's location, and cramped spacing disguises the whole note's 4-beat duration",
      ],
      correct: 2,
    },
    reteach:
      "Imagine an invisible dashed centerline slicing every 4/4 measure cleanly in half between beat 2 and beat 3! Treat that centerline as sacred for clarity: beams stop before it and restart after it, and rests never straddle across it (so beats 1–2 can share a half rest and beats 3–4 can share a half rest, but beats 2–3 MUST split into quarter rest + quarter rest). Add correct stem sides (like the letters 'd' for up-right and 'p' for down-left!) and give long notes generous breathing space—and any musician will read your eight-bar score cleanly at first glance.",
    transfer: {
      setting: "Submitting a clean lead sheet for print",
      prompt:
        "You are proofreading a peer's handwritten 8-bar treble-clef flute part in 4/4 before printing copies for class. Measure 6 shows: E4 (Line 1, quarter, stem down on left), half rest covering beats 2–3, and D5 (Line 4, quarter, stem up on right). Which complete edit fixes EVERY engraving flaw in measure 6?",
      choices: [
        "Keep both drawn stem directions unchanged and replace the beats 2–3 half rest with a single dotted half rest",
        "Flip E4 stem up-right, replace the beats 2–3 half rest with two quarter rests, and flip D5 stem down-left",
        "Transpose D5 down an octave to D4 so all stems point downward and erase the barlines around measure 6",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect three engraving plans for Measure 5 of an 8-bar treble-clef melody in 4/4 containing four eighth notes (G4–A4–B4–C5 on beats 1–2) followed by two beats of silence (beats 3–4). Which plan meets EVERY standard notation rule?",
      choices: [
        "Beam beats 1–2 cleanly together (staying before the bar midpoint) with unified stems following the farthest note from Line 3, followed by one half rest on beats 3–4 with generous proportional space",
        "Draw all four eighth notes with unconnected flags, alternate random stem directions up/down, and write four sixteenth rests squeezed together on beat 3",
        "Beam beat 1 separately, beam '&' of 2 across into a rest on beat 3, and draw every stem sticking out the wrong side of each notehead",
      ],
      correct: 0,
      rubric: {
        what: "notating a clear, readable eight-measure melody with accurate stem directions/sides, beat-aligned beaming, proper rest groupings, and proportional spacing",
        notYet:
          "Draws backward stems, beams across the midpoint of 4/4 bars, misuses rests across beats 2–3, or crowds durations unevenly.",
        partly:
          "Notates accurate pitches and beat totals across eight bars but misses several stem-direction rules or obscures beat 3 with awkward beams or rests.",
        yes: "Consistently applies standard stem direction and attachment, beat-aligned beaming, center-preserving rests, and proportional spacing across eight measures, with original handwritten or digital scores verified separately by educator rubric.",
      },
    },
  },

  // 44. SAME MELODY TWO STYLES (G8 dynamics-expression) — keys [2, 1, 0, 2, 1]
  "aivo.music.8.same-melody-two-styles": {
    materials:
      "single 8-bar melody score (no printed style marks), paired repertory style cards (Baroque Dance vs. Romantic Nocturne; Classical March vs. Jazz Swing), playback tool, and AAC style-contrast cards",
    stimulus:
      "One Shared 8-Bar Melody — Two Repertory Treatments (Key of C Major · 4/4):\nCore Melody (mm.1–4):  C5 (q) – B4 (e) – A4 (e) – G4 (q) – E4 (q) | F4 (q) – G4 (q) – A4 (half) | G4 (e) – A4 (e) – G4 (e) – F4 (e) – E4 (q) – D4 (q) | C4 (whole)\n• Treatment 1 — Baroque Crisp Dance Style: straight even eighth notes, light detached non-legato articulation on quarter notes, terraced dynamic echo (mm.1–2 mf -> mm.3–4 p), steady unyielding tempo.\n• Treatment 2 — Romantic Lyrical Nocturne Style: connected cantabile legato slurs spanning four-bar arcs, warm gradual crescendo toward A4 in m.2 and gentle decrescendo into m.4, subtle expressive rubato breathing around phrase peaks.",
    teach:
      "Performing one single melody in two contrasting historical or genre styles proves how dramatically articulation, dynamics, rhythmic feel, and phrasing shape musical identity—even when every printed pitch stays untouched. Rather than relying on vague labels like 'fast' or 'slow,' repertory-based treatments draw directly on authentic style practices. In Treatment 1 above, crisp detached quarters, straight eighth notes, steady motoric pulse, and sudden terraced echoes immediately evoke Baroque chamber dance; in Treatment 2, long connected slurs, smooth crescendo-decrescendo arcs, and gentle rubato recast the exact same pitches as a Romantic nocturne. Listeners should recognize both the shared tune AND two distinct musical worlds.",
    guided: {
      prompt:
        "Inspect the Two Repertory Treatments of the shared C-major melody in the stimulus. Which set of changes transforms Treatment 1 (Baroque Dance) into Treatment 2 (Romantic Nocturne) while keeping the melody pitches intact?",
      choices: [
        "Transpose the melody into F-sharp minor and delete measures 3 and 4",
        "Keep every dynamic terraced and make every quarter note shorter and sharper",
        "Shift from detached non-legato and terraced echoes to long connected slurs, gradual dynamic swells, and gentle phrase rubato",
      ],
      correct: 2,
      hint: "Compare the articulation, dynamic shaping, and tempo phrasing lines between Treatment 1 and Treatment 2 on the stimulus card.",
    },
    practice: {
      prompt:
        "An eighth-grade clarinetist prepares one folk melody in two styles: Style A is a Classical March and Style B is Classic Big-Band Jazz Swing. Which articulation and rhythmic contrast fits both repertories authentically?",
      choices: [
        "Style A uses swung long–short eighth notes with soft sighs; Style B uses rigid equal quarters at whispered pianissimo",
        "Style A uses straight crisp dotted rhythms, firm staccato separation, and strong beats 1 and 3; Style B uses swung long–short eighth notes, smooth legato lines, and accented off-beats",
        "Both Style A and Style B use identical flat mezzo-forte volume and unvaried straight legato phrasing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each repertory-based performance trait to the style treatment it authentically represents.",
      pairs: [
        ["Terraced loud-to-soft echo blocks with light detached quarter notes", "Baroque dance treatment"],
        ["Long singing legato slurs with gradual swells and gentle phrase rubato", "Romantic lyrical treatment"],
        ["Swung long–short eighth pairs with crisp accents on off-beats ('&')", "Jazz swing treatment"],
        ["Firm marcato attacks, steady straight pulse, and strong beats 1 and 3", "Concert march treatment"],
      ],
    },
    check: {
      prompt:
        "A student performs a melody twice to demonstrate 'two contrasting styles,' playing Take 1 at mf and Take 2 slightly louder at f while keeping identical articulation, phrasing, and rhythmic feel. Why do listeners hear only one style?",
      choices: [
        "Changing volume slightly without shifting articulation, dynamic shaping, phrasing, or rhythmic feel does not create two distinct repertory approaches",
        "Contrast requires changing at least half of the melody's printed pitch names between takes",
        "Two contrasting styles can only be heard when performed on two completely unrelated instruments",
      ],
      correct: 0,
    },
    reteach:
      "Think of a single melody as an actor putting on two completely different costumes and voices while reciting the exact same script! Every pitch in the script stays true to the page, yet you transform FOUR stylistic dials together: Articulation (crisp detached vs. singing connected), Dynamic Contour (terraced blocks vs. gradual swells), Accent Placement (beats 1 & 3 vs. off-beats 2 & 4), and Rhythmic Feel (straight vs. swung or gently flexible). Turning all four dials purposefully lets any audience identify both styles in seconds.",
    transfer: {
      setting: "Arranging a theme for school film club",
      prompt:
        "A school documentary uses the same 4-bar original melody first for an upbeat 1920s jazz montage and later for a solemn classical memorial tribute. Which pair of stylistic markings sets up those two contrasting scenes cleanly?",
      choices: [
        "Scene 1: slow heavy marcato in straight eighths; Scene 2: brisk swung off-beat accents with staccato lifts",
        "Scene 1 and Scene 2: identical mp straight legato phrasing with unchanging volume and zero dynamic swells",
        "Scene 1: brisk swung eighths with off-beat accents; Scene 2: unhurried sustained legato with warm p–mp swells",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You must present one 8-bar melody in two repertory styles—Classical Minuet (3/4 elegance) and Bold Folk Stomp (heavy accented dance)—without altering any pitches. Which side-by-side plan creates authentic, unmistakable style contrast?",
      choices: [
        "Rewrite the melody into 4/4 for the Folk Stomp and invert all pitches upside down for the Minuet",
        "Minuet: light graceful legato-staccato balance, delicate beat-1 lift, p–mp poise; Folk Stomp: grounded marcato accents, hearty f projection, brisk earthy energy",
        "Play both versions at identical moderate volume with continuous slurs and simply announce the titles beforehand",
      ],
      correct: 1,
      rubric: {
        what: "planning and executing two distinct repertory-based treatments of one unchanged melody through coordinated articulation, dynamics, phrasing, and rhythmic feel",
        notYet:
          "Plays both versions nearly identically or alters printed melody pitches instead of transforming style through expression.",
        partly:
          "Changes tempo or loudness slightly between versions but leaves articulation, accent placement, and phrasing largely unchanged.",
        yes: "Coordinates articulation, dynamic contour, accent placement, and rhythmic feel purposefully to project two authentic contrasting repertory styles on one melody, with live performance verified separately by educator observation.",
      },
    },
  },

  // 45. SCORE VIDEO CLIP (G8 composition) — keys [0, 2, 1, 0, 2]
  "aivo.music.8.score-video-clip": {
    materials:
      "30-second silent animation video clip, timestamped spotting sheet, DAW/video-sync sequencer (Soundtrap/GarageBand/BandLab), and timbre/cue palette cards",
    stimulus:
      "Film-Scoring Spotting Sheet — 30-Second Animated Clip ('The Rooftop Map'):\n• 0:00–0:10 (Scene 1 — Quiet Dawn Over City): camera pans slowly across misty rooftops -> Cue Plan: soft sustained string pad + sparse gentle piano notes (mp, slow pulse).\n• 0:10.5    (HIT POINT 1 — Metal Latch Snaps Open!): character unlocks a glowing compass box -> Cue Plan: crisp high bell chime + sharp plucked chord synced cleanly to 0:10.5.\n• 0:11–0:23 (Scene 2 — Rooftop Sprint & Leap): rapid cuts as character dashes across beams -> Cue Plan: driving ostinato percussion + rising staccato strings building crescendo from mf to f.\n• 0:23.5    (HIT POINT 2 — Lands Safely on Clocktower): sudden stillness as city panorama opens -> Cue Plan: percussion cuts out completely on 0:23.5; warm major brass/synth chord blooms.\n• 0:24–0:30 (Scene 3 — Closing Horizon): calm sustained tonic resolution fading out cleanly by 0:30.",
    teach:
      "Scoring a short 30-second video clip combines musical composition with visual storytelling. Film and game composers start with a SPOTTING SHEET—a timestamped log pinpointing every mood shift and key visual event ('hit point'), such as a door snapping open at 0:10.5 or a sudden landing at 0:23.5. Rather than pasting a generic background track that ignores the screen, you synchronize musical events directly to the visual timeline: changing tempo or rhythmic density when action begins, landing crisp sonic accents directly on visual cuts, and cutting percussion out cleanly to underscore sudden stillness. Locking your DAW's timecode display (seconds and frames) to the video lets you verify every cue by watching playback with sound.",
    guided: {
      prompt:
        "Inspect the 'Rooftop Map' Spotting Sheet at 0:10.5 and 0:23.5. How do those two synchronized musical events reinforce the visual storytelling?",
      choices: [
        "The bell chime accents the glowing latch opening at 0:10.5, and the percussion dropout + chord bloom marks the safe landing at 0:23.5",
        "Both hit points trigger loud random snare fills that mask the visual cuts while leaving texture and harmony completely unchanged",
        "Both hit points mute the entire soundtrack for five full seconds of silence right before each scene change begins",
      ],
      correct: 0,
      hint: "Read the visual actions and paired Cue Plans at HIT POINT 1 (0:10.5) and HIT POINT 2 (0:23.5) on the spotting sheet.",
    },
    practice: {
      prompt:
        "In a 30-second nature clip, a hummingbird hovers quietly in slow motion from 0:00 to 0:14, darts abruptly off-screen at 0:14.5, and settles peacefully onto a blossom at 0:22. A student drops a single continuous loud heavy-metal guitar loop across all 30 seconds. What essential film-scoring step did the student skip?",
      choices: [
        "Exporting the audio track as mono instead of stereo before watching the video",
        "Adding lyrics that read every frame number aloud over the guitar track",
        "Spotting visual mood changes and hit points so timbre, rhythm, and dynamics respond directly to the on-screen action",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each film-scoring concept to how composers apply it across a 30-second video cue.",
      pairs: [
        ["Spotting sheet", "Timestamped log mapping every scene shift and key visual hit point before composing"],
        ["Hit point", "Exact visual moment (cut, reveal, impact) synced cleanly to a musical accent or drop"],
        ["Underscore bed", "Supportive harmonic or textural layer sustaining a scene's emotional mood"],
        ["Sudden textural dropout", "Silencing drums or bass right on a visual reveal to heighten awe or suspense"],
      ],
    },
    check: {
      prompt:
        "While scoring 'The Rooftop Map' in a DAW, your rising percussion swell hits its dramatic cymbal crash at 0:25.0 instead of aligning with the character's clocktower landing at 0:23.5. How should you refine the score so the cue syncs accurately?",
      choices: [
        "Leave the crash 1.5 seconds late because audiences rarely notice misaligned visual impacts",
        "Adjust the phrase length or tempo slightly—or trim 1.5 seconds from the ostinato—so the cymbal release and chord bloom land directly on 0:23.5",
        "Delete the video clip after 0:23 so the mismatched crash plays over a blank black screen",
      ],
      correct: 1,
    },
    reteach:
      "Scoring a short scene works smoothly in three steps: Watch Silent, Spot First, Compose Second! Watch the 30-second clip muted twice and jot down 3–4 exact timestamps where the camera mood changes or an action snaps into focus. Next, place markers on your DAW timeline at those exact timestamps BEFORE recording a single note. Composing from marker to marker guarantees your crescendos arrive right on the reveal and your closing chord resolves cleanly before 0:30.",
    transfer: {
      setting: "Scoring a science time-lapse clip",
      prompt:
        "You are scoring a 30-second science time-lapse video: 0:00–0:12 shows dark clouds gathering over a desert, 0:12.5 shows a sudden flash of lightning, 0:13–0:24 shows pouring rain reviving desert plants, and 0:24–0:30 shows flowers blooming in warm sunlight. Which cue plan aligns musical events accurately to every visual shift?",
      choices: [
        "Low drone (0:00–0:12) -> sharp timpani/cymbal hit at 0:12.5 -> cascading marimba arpeggios (0:13–0:24) -> bright major chord bloom (0:24–0:30)",
        "Cheerful upbeat kazoo polka at identical forte volume from 0:00 through 0:30 with zero timbre or dynamic changes at 0:12.5 or 0:24",
        "Unbroken silence from 0:00 through 0:28 followed by one abrupt unpitched bell hit right at 0:29.5 after the flowers finish blooming",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two 30-second video-score project plans for a mystery scene (0:00 footsteps in hallway -> 0:15 secret bookcase swings open -> 0:22 glowing artifact discovered -> 0:30 fade to black). Which plan demonstrates Grade 8 video-sync scoring mastery?",
      choices: [
        "Drop an unrelated 30-second upbeat dance loop at constant loud volume that peaks at 0:07 and cuts off abruptly mid-beat at 0:30",
        "Record unaligned piano chords without creating a spotting sheet or synchronizing any musical cue to 0:15, 0:22, or the 0:30 fade",
        "Spot 0:15 and 0:22: quiet pizzicato footsteps (0:00–0:15), low brass creak at 0:15, shimmering high strings at 0:22, and clean taper by 0:30",
      ],
      correct: 2,
      rubric: {
        what: "planning and synchronizing musical cues, timbres, dynamics, and hit points directly to visual actions across a 30-second video clip",
        notYet:
          "Applies generic background music that ignores scene shifts, misses key visual hit points, or cuts off abruptly at 0:30.",
        partly:
          "Matches general mood to part of the video clip but misses alignment on key visual hit points or leaves static texture across scene changes.",
        yes: "Spots key visual moments accurately and aligns timbre, rhythm, dynamics, and synchronized hit points seamlessly across a 30-second scene, with original audiovisual scores evaluated separately by educator rubric.",
      },
    },
  },

  // 46. SIGHT-READ BOTH CLEFS (G8 notation) — keys [1, 0, 2, 1, 0]
  "aivo.music.8.sight-read-both-clefs": {
    materials:
      "grand-staff sight-reading cards (treble and bass clef with local accidentals), Middle-C ledger-line bridge diagram, moderate-tempo visual pulse bar, and playback app",
    stimulus:
      "Grand-Staff Sight-Reading Bridge (Key of G Major [1 sharp: F#] · 4/4 · Moderato = 88 BPM):\n• Treble Clef (G Clef — Line 2 = G4): Lines E4–G4–B4–D5–F5 | Spaces F4–A4–C5–E5\n• Middle C Bridge: First ledger line BELOW treble staff = C4 = First ledger line ABOVE bass staff!\n• Bass Clef (F Clef — Line 4 = F3):   Lines G2–B2–D3–F3–A3 | Spaces A2–C3–E3–G3\n2-Bar Alternating-Clef Excerpt (G Major — 1 sharp on F#):\n  m.1 (Bass Clef):   Line 4 (F#3, q) – Space 4 (G3, q) – Line 5 (A3, q) – First ledger line above with '#' (C#4, q)\n  m.2 (Treble Clef): First ledger line below unmarked (C4, q) – Space below Line 1 (D4, q) – Line 1 with 'b' (Eb4, q) – Line 1 unmarked (E4, q)",
    teach:
      "Sight-reading smoothly across BOTH treble and bass clefs—while tracking key signatures and local accidentals at a moderate tempo—is a hallmark of eighth-grade musical literacy used by pianists, composers, conductors, and arrangers. The two staves meet seamlessly right at Middle C (C4), which sits on the first ledger line below treble clef and the exact same pitch on the first ledger line above bass clef. When a melody jumps between clefs or includes sharps, flats, and naturals, anchor your eyes first to the active clef's reference line (G4 on Line 2 in treble; F3 on Line 4 in bass) and apply the strict barline-reset rule for every local accidental.",
    guided: {
      prompt:
        "Decode measure 1 (bass clef, G major) and measure 2 (treble clef, G major) on the Grand-Staff Sight-Reading Bridge. Remember that C#4 appears on beat 4 of m.1, while beat 1 of m.2 crosses the barline unmarked, and beat 3 of m.2 prints Eb4 before an unmarked E4 on beat 4. Which pitch sequence reads BOTH measures accurately?",
      choices: [
        "m.1: D3 – E3 – F#3 – C#4 | m.2: C#4 – D4 – Eb4 – E♮4",
        "m.1: F#3 – G3 – A3 – C#4 | m.2: C♮4 – D4 – Eb4 – Eb4",
        "m.1: F♮3 – G3 – A3 – C♮4 | m.2: C♮4 – D4 – E♮4 – E♮4",
      ],
      correct: 1,
      hint: "Anchor bass Line 4 = F#3 (key of G), notice the barline cancels C#4 back to C-natural4 in m.2, and remember Eb4 carries through beat 4 of m.2!",
    },
    practice: {
      prompt:
        "In a C-major grand-staff excerpt (4/4), beat 1 sits on bass-clef Space 3 with a flat sign, beat 2 sits on bass-clef Line 4 unmarked, beat 3 switches to treble-clef Space 1 with a sharp sign, and beat 4 stays on treble-clef Line 2 unmarked. Which four pitches are notated?",
      choices: [
        "E-flat3 – F3 – F-sharp4 – G4",
        "C-flat3 – D3 – A-sharp4 – B4",
        "E-flat3 – D3 – E-sharp4 – F4",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each grand-staff visual position and accidental cue to its exact sounding pitch (assuming a C-major key signature).",
      pairs: [
        ["Bass Clef Space 2 with a printed sharp (#)", "C-sharp3"],
        ["Treble Clef Line 3 with a printed flat (b)", "B-flat4"],
        ["First ledger line above bass staff = first ledger line below treble staff", "C4 (Middle C)"],
        ["Bass Clef Line 2 with a printed flat (b) followed by unmarked Line 2 in the next bar", "B-flat2 in the first bar, then B-natural2 after the barline"],
      ],
    },
    check: {
      prompt:
        "While sight-reading an F-major melody (key signature: 1 flat on Bb) that switches from treble clef into bass clef at measure 5, a student sees an unmarked note on bass-clef Line 2 and plays B-natural2 instead of B-flat2. Why must bass-clef Line 2 be lowered to B-flat2?",
      choices: [
        "Because bass clef automatically lowers every single line pitch by one half step regardless of key",
        "Because Line 2 in bass clef is G2, which becomes G-flat in F major",
        "Because Line 2 in bass clef is B2, and the F-major key signature alters every B across all octaves in both clefs",
      ],
      correct: 2,
    },
    reteach:
      "When reading across both clefs, treat Middle C (C4) as the central bridge linking two mirror-image landmarks: step UP a fifth from Middle C to treble Line 2 (G4, where the treble clef curls), and step DOWN a fifth from Middle C to bass Line 4 (F3, where the bass-clef dots sit)! Before starting your moderate-tempo pass, do a quick 15-second clef-and-accidental sweep: spot every clef switch, check the key signature across both staves, and mentally flag any local sharps or flats that carry to the barline.",
    transfer: {
      setting: "Reading a piano-vocal accompaniment",
      prompt:
        "You sight-read an accompaniment in D major (F#, C#) at a moderate 84 BPM. In measure 3, the bass staff prints Line 3 (quarter), Space 4 with a sharp (quarter), Line 5 (quarter), and Space 4 unmarked (quarter). Which four bass pitches do you sound in measure 3?",
      choices: [
        "B2 – E#3 – F#3 – E♮3",
        "D3 – G#3 – A3 – G#3",
        "D3 – G♮3 – A3 – G♮3",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sight-read this 2-bar grand-staff passage in C major at a moderate tempo:\nm.1 (Treble Clef): Line 2 (G4) – Space 2 with '#' (A#4) – Line 3 (B4) – Space 2 unmarked (A4)\nm.2 (Bass Clef):   Space 2 (C3) – Line 3 with 'b' (Db3) – Space 2 (C3) – Line 1 (G2)\nWhich complete pitch list decodes EVERY note and accidental accurately across both clefs?",
      choices: [
        "m.1: G4, A#4, B4, A#4 | m.2: C3, Db3, C3, G2",
        "m.1: G4, A#4, B4, A♮4 | m.2: A2, Bb2, A2, E2",
        "m.1: B4, C#5, D5, C#5 | m.2: C3, Db3, C3, G2",
      ],
      correct: 0,
      rubric: {
        what: "decoding pitches and local accidentals fluently across both treble and bass clefs at a moderate tempo on first reading",
        notYet:
          "Applies treble-clef letter names to bass staves, loses Middle-C orientation, or drops key/local accidentals when switching clefs.",
        partly:
          "Reads treble and bass clefs separately accurately but slips on unmarked same-measure accidentals or hesitates across clef transitions.",
        yes: "Decodes treble and bass staves, Middle-C ledger bridges, key signatures, and local accidentals accurately at a moderate tempo, with live sight-reading verified separately by educator observation.",
      },
    },
  },

  // 47. TRACE STYLE INFLUENCE (G8 listening) — keys [2, 1, 0, 2, 1]
  "aivo.music.8.trace-style-influence": {
    materials:
      "paired historical/global recording excerpts, primary-source liner notes and musician interview cards, Resemblance vs. Influence evidence organizer, and AAC citation cards",
    stimulus:
      "Historical Listening & Evidence Case File — Tracing Style Influence:\n• Recording 1 — Jamaican Sound-System Dub Track (Kingston, early 1970s): producer strips vocals to spotlight isolated drum-and-bass 'riddim' breaks, layers tape-delay echo, and features an MC rhythmically 'toasting' spoken rhymes over the break.\n• Recording 2 — Early Bronx Hip-Hop Track (New York, late 1970s): DJ extends instrumental funk/soul percussion 'breaks' seamlessly across two turntables while an MC delivers rhythmic spoken rhymes over the repeating groove.\n• Historical Source Excerpt: Documented interviews and cultural histories confirm Jamaican-born DJ Kool Herc moved from Kingston to the Bronx in 1967, bringing Jamaican sound-system speaker setups, dub-inspired break isolation, and vocal toasting practices directly to 1973 Bronx block parties.\nKey Analytical Distinction:\n  - Musical Resemblance = shared audible features alone (could arise independently in two distant cultures without contact).\n  - Claim of Influence  = cited audible features across BOTH recordings PLUS documented historical/cultural contact explaining how the approach traveled.",
    teach:
      "Tracing how one musical style influenced another requires careful listening AND careful historical reasoning—just like a musicologist or historian. Noticing that two recordings share a musical trait (such as pentatonic melodies or syncopated drums) establishes a RESEMBLANCE, which by itself does NOT prove influence, because distant cultures frequently invent similar patterns independently. To build a credible CLAIM OF INFLUENCE, you must unite TWO pillars: (1) specific heard evidence from both recordings—such as isolated instrumental breaks and spoken rhythmic vocalizing—and (2) documented historical or cultural transmission (liner notes, artist interviews, migration, radio, or live touring) showing how musicians actually encountered and adapted the earlier tradition.",
    guided: {
      prompt:
        "Inspect the Historical Listening & Evidence Case File on Jamaican dub and early Bronx hip-hop. Why does this case file support a grounded claim of influence rather than mere coincidence?",
      choices: [
        "Because both tracks were recorded in the exact same studio room in London during the exact same week",
        "Because any two popular tracks containing drums and bass automatically prove one artist copied another",
        "Because it pairs heard traits (isolated drum-bass breaks, rhythmic MC vocals) with documented contact via DJ Kool Herc",
      ],
      correct: 2,
      hint: "Look at the Key Analytical Distinction at the bottom of the Case File requiring BOTH heard features AND documented contact.",
    },
    practice: {
      prompt:
        "A listener notices that a 17th-century Scottish highland bagpipe tune and a traditional 17th-century East Asian folk melody both use five-note pentatonic scales, and writes: 'Scottish pipers clearly learned pentatonic scales directly from East Asian composers.' What flaw weakens that claim?",
      choices: [
        "Pentatonic scales do not contain five pitches, so the listener's basic musical description is inaccurate",
        "Shared pentatonic scales show resemblance, not influence, without documented contact linking those repertories",
        "Highland bagpipes cannot play melodic scales or drones, so no meaningful listening comparison is possible",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each music-history statement as either a musical resemblance alone or an evidence-backed claim of influence.",
      pairs: [
        [
          "Both 1920s Delta blues and 1950s Chuck Berry rock & roll use 12-bar chord forms and bent blue notes, and Berry cited blues records and Muddy Waters directly in interviews",
          "Evidence-backed claim of influence (heard traits + documented transmission)",
        ],
        [
          "Two unrelated folk lullabies from distant islands both use gentle 6/8 meter and quiet dynamics",
          "Musical resemblance alone (no documented historical contact)",
        ],
        [
          "Early New Orleans jazz incorporates ragtime syncopation and brass-band instrumentation, documented through musicians like Buddy Bolden and Jelly Roll Morton performing in both settings",
          "Evidence-backed claim of influence (heard traits + documented transmission)",
        ],
        [
          "A medieval European chant and a solo modern synthesizer drone both feature monophonic texture",
          "Musical resemblance alone (shared texture without documented transmission)",
        ],
      ],
    },
    check: {
      prompt:
        "Suppose a student cites a real 1964 interview where a British rock guitarist praises American blues recordings by Muddy Waters, yet the student NEVER describes any heard musical features from either recording in their essay. What piece is still missing to trace style influence completely?",
      choices: [
        "Cited heard evidence from both tracks—such as 12-bar harmony, riffs, or blues bends—showing how the influence sounds",
        "A detailed table listing record-chart sales figures, vinyl pressing counts, and concert ticket prices from both decades",
        "Proof that both artists performed exclusively on identical electric guitars manufactured inside the exact same factory",
      ],
      correct: 0,
    },
    reteach:
      "Think of a solid influence claim as a two-legged stool: Leg 1 is YOUR EARS (citing concrete musical traits heard in Recording A and Recording B, like 12-bar harmony, off-beat comping, or call-and-response breaks), and Leg 2 is THE HISTORY (citing a real source—interview, migration, touring band, radio broadcast, or teacher—showing how Style A reached Artist B). If Leg 2 is missing, you have an interesting musical resemblance, not proven influence; if Leg 1 is missing, you have biography without musical listening evidence!",
    transfer: {
      setting: "Writing concert program notes",
      prompt:
        "You are writing middle-school concert program notes explaining how late-1950s Brazilian bossa nova blended Brazilian samba rhythms with American cool jazz harmonies. Which program note accurately traces this documented cross-cultural influence?",
      choices: [
        "Bossa nova composers invented every chord and guitar pattern in total isolation with zero exposure to Brazilian samba or American jazz recordings",
        "Bossa nova shares minor similarities with jazz purely by parallel coincidence, with no Brazilian or American musicians ever exchanging records or touring",
        "Jobim and Gilberto fused syncopated Rio samba guitar patterns with cool jazz seventh chords heard on US records in Brazil, leading to collaborations with Stan Getz",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate three student conclusions after comparing an early 1950s electric Chicago blues recording with a late 1950s rock & roll recording alongside liner notes documenting how rock & roll pioneers studied Chicago blues radio broadcasts. Which conclusion separates resemblance from influence accurately?",
      choices: [
        "Both tracks sound loud, upbeat, and energetic, which automatically proves rock & roll copied every European ballad written in the 1800s",
        "Shared 12-bar forms, blues bends, and call-and-response riffs paired with documented radio study support blues influence on early rock & roll",
        "Because rock & roll uses a brisker tempo and sharper snare backbeat, there is zero musical connection or transmission from Chicago blues",
      ],
      correct: 1,
      rubric: {
        what: "tracing one musical style's influence on another by combining cited listening evidence across two recordings with documented historical or cultural transmission while distinguishing resemblance from influence",
        notYet:
          "Assumes any shared musical trait automatically proves influence without historical context, or offers unsupported guesses without citing heard features.",
        partly:
          "Describes shared heard traits across two recordings accurately but omits historical transmission evidence—or cites biography without musical evidence.",
        yes: "Distinguishes simple resemblance from documented influence clearly by integrating concrete heard traits from two recordings with credible historical or cultural transmission evidence.",
      },
    },
  },

  // 48. TWO AGAINST THREE (G8 rhythm-meter) — keys [0, 2, 1, 0, 2]
  "aivo.music.8.two-against-three": {
    materials:
      "6-pulse polyrhythm grid card (LCM = 6), two contrasting percussion timbres (low/high hand pads or voice + tap), visual cycle ring, and AAC count cards",
    stimulus:
      "Two-Against-Three (2:3) Polyrhythm Cycle Grid (Shared Span Divided into 6 Equal Sub-Pulses):\nSub-Pulse:       |   1   |   2   |   3   |   4   |   5   |   6   | -> repeats cleanly at 1\n2-Layer (Left):  |   X   |   .   |   .   |   X   |   .   |   .   |   (2 even strikes: spaced 3 units apart -> 1, 4)\n3-Layer (Right): |   X   |   .   |   X   |   .   |   X   |   .   |   (3 even strikes: spaced 2 units apart -> 1, 3, 5)\nComposite Sound: | BOTH  |   .   | RIGHT | LEFT  | RIGHT |   .   |   (Spoken composite cue: 'Not  dif - fi - cult')\nMath Check: Lowest Common Multiple of 2 and 3 = 6 equal units -> both layers align simultaneously ONLY on Pulse 1!",
    teach:
      "A two-against-three (2:3) polyrhythm fits two evenly spaced beats against three evenly spaced beats across the EXACT same span of time—a signature sound in West African 12/8 drumming, Latin American hemiola, Brahms piano works, and modern polyrhythmic grooves. The key to unlocking 2:3 cleanly is finding the lowest common multiple of 2 and 3, which is 6 equal sub-pulses (counted 1–2–3–4–5–6). On that 6-unit grid, the 2-layer strikes every 3 units (pulses 1 and 4) while the 3-layer strikes every 2 units (pulses 1, 3, and 5). Putting both hands—or voice and hand—together reveals the crisp composite melody: BOTH (1), wait (2), 3-layer (3), 2-layer (4), 3-layer (5), wait (6).",
    guided: {
      prompt:
        "Inspect the Two-Against-Three Polyrhythm Cycle Grid (6 equal sub-pulses). On which exact pulses do the 2-layer and 3-layer strike TOGETHER, and on which pulses does each layer strike ALONE?",
      choices: [
        "Together ONLY on pulse 1; 3-layer alone on pulses 3 and 5; 2-layer alone on pulse 4",
        "Together on pulses 1 and 4; 3-layer alone on pulses 2 and 6; 2-layer alone on pulse 5",
        "Together on pulses 1, 3, and 5; 2-layer alone on pulses 2, 4, and 6",
      ],
      correct: 0,
      hint: "Read down the Composite Sound row on the 6-pulse grid and notice which columns say BOTH, RIGHT, and LEFT.",
    },
    practice: {
      prompt:
        "Why does dividing the shared span into 6 equal sub-pulses (LCM of 2 and 3) prove that BOTH layers stay mathematically even?",
      choices: [
        "Because 6 splits unevenly into 1+5 for the 2-layer and 2+1+3 for the 3-layer across the measure",
        "Because every polyrhythm in music must use a 6-pulse cycle regardless of the beat ratio involved",
        "Because 2-layer hits space every 3 units (1, 4) while 3-layer hits space every 2 units (1, 3, 5)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pulse slot inside the 6-unit two-against-three cycle to the exact action taking place.",
      pairs: [
        ["Pulse 1", "Both the 2-layer and 3-layer strike simultaneously"],
        ["Pulse 3 and Pulse 5", "Only the 3-layer strikes"],
        ["Pulse 4", "Only the 2-layer strikes (exactly halfway through the 6-unit cycle)"],
        ["Pulse 2 and Pulse 6", "Silent hold slots separating the composite attacks"],
      ],
    },
    check: {
      prompt:
        "While practicing 2:3 between left hand (2-layer) and right hand (3-layer), a student rushes pulse 4 so the left hand hits almost immediately on top of pulse 3, destroying the evenness of the 2-layer. Which cue fixes the timing of pulse 4?",
      choices: [
        "Shift the right hand off pulse 3 onto pulse 4 so both hands strike twice together in unison",
        "Center pulse 4 cleanly between right-hand pulses 3 and 5 while keeping all six sub-pulses equal",
        "Stop counting a 6-pulse cycle and switch the left hand into a four-beat pattern instead",
      ],
      correct: 1,
    },
    reteach:
      "Never try to force your brain to think of two unrelated clocks at once—hear the ONE unified groove they create together! Count a slow, steady '1–2–3–4–5–6' loop: say 'BOTH' on 1, whisper '2', tap Right on '3', tap Left on '4', tap Right on '5', whisper '6'. Notice the symmetry right in the middle: Right–Left–Right (3–4–5) sits neatly sandwiched between silent 2 and silent 6! Once that four-syllable composite rhythm ('Nice cup of tea' = Both, Right, Left, Right) feels effortless, speed up gently while listening to both even layers lock in.",
    transfer: {
      setting: "Sequencing a polyrhythmic game loop",
      prompt:
        "You program a 6-step MIDI bar in a DAW (steps 1–6 looping continuously) to create a hypnotic two-against-three polyrhythm between a low bass synth (2-layer) and a high marimba (3-layer). Which step placement builds an exact 2:3 polyrhythm?",
      choices: [
        "Bass synth on steps 1 and 4; high marimba on steps 1, 3, and 5",
        "Bass synth on steps 1 and 3; high marimba on steps 2, 4, and 6",
        "Bass synth on steps 1 and 5; high marimba on steps 1, 2, and 3",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In 6/8 meter (six equal eighth notes per bar), a vocalist sings two dotted-quarter beats per bar (2-layer: counts 1 and 4) while tapping three quarter-note beats per bar (3-layer: counts 1, 3, and 5). Which rhythmic check confirms accurate 2:3 alignment?",
      choices: [
        "Voice and tap land together on counts 1 and 3, while counts 2, 4, and 5 remain completely silent",
        "Voice sings counts 1, 2, and 3 evenly while tap answers on counts 4, 5, and 6 in alternation",
        "Voice and tap meet on 1, tap strikes on 3 and 5, voice enters on 4, and counts 2 and 6 stay open",
      ],
      correct: 2,
      rubric: {
        what: "analyzing and mapping a two-against-three polyrhythm across a 6-sub-pulse cycle with accurate composite alignment and even spacing in both layers",
        notYet:
          "Collapses both layers into unison strikes or distorts the 2-layer or 3-layer into uneven spacing.",
        partly:
          "Identifies the 6-unit cycle counts accurately on paper but rushes pulse 4 or pauses between cycles when combining layers.",
        yes: "Accurately maps all six sub-pulses, explains equal spacing in both layers (1, 4 vs. 1, 3, 5), and identifies the composite groove, with live two-hand or voice-and-hand polyrhythm verified separately by educator observation.",
      },
    },
  },

  // 49. V7 RESOLUTION (G8 harmony) — keys [1, 0, 2, 1, 0]
  "aivo.music.8.v7-resolution": {
    materials:
      "V7-to-I voice-leading cards (keys of C, G, F, and D major), keyboard/synth app with color-coded leading-tone and chordal-7th arrows, and cadence audio clips",
    stimulus:
      "V7 -> I Authentic Cadence Voice-Leading Chart (The Two Tendency Tones):\nInside every Dominant Seventh chord (V7), TWO unstable tendency tones form a tense tritone (6 half steps) that demands resolution into the Tonic triad (I):\n  1) Scale Degree 7 (Leading Tone = 3rd of V7) -> pulls UP by 1 half step to Scale Degree 1 (Tonic Root).\n  2) Scale Degree 4 (Chordal 7th = 7th of V7)  -> pulls DOWN by 1 half step to Scale Degree 3 (3rd of Tonic).\nWorked Resolutions Across Four Major Keys:\n• Key of C Major: G7 (G–B–D–F)   -> C (C–E–G)    | Leading tone B -> UP to C;    7th F  -> DOWN to E.\n• Key of G Major: D7 (D–F#–A–C)  -> G (G–B–D)    | Leading tone F# -> UP to G;   7th C  -> DOWN to B.\n• Key of F Major: C7 (C–E–G–Bb)  -> F (F–A–C)    | Leading tone E -> UP to F;    7th Bb -> DOWN to A.\n• Key of D Major: A7 (A–C#–E–G)  -> D (D–F#–A)   | Leading tone C# -> UP to D;   7th G  -> DOWN to F#.",
    teach:
      "Adding the minor seventh onto a dominant triad creates a dominant seventh chord (V7)—one of the strongest harmonic magnets in tonal music. Why does V7 pull so irresistibly toward home (I)? Inside V7 sit two unstable tendency tones separated by a tense six-half-step tritone: the leading tone (scale degree 7, the third of V7) strains UPWARD by a half step to tonic (scale degree 1), while the chordal seventh (scale degree 4) leans DOWNWARD by a half step to scale degree 3. In C major, G7 (G–B–D–F) contains B and F; when B steps up to C and F steps down to E, the tritone collapses into peaceful tonic closure!",
    guided: {
      prompt:
        "Check the V7 -> I Voice-Leading Chart for the key of G major (D7 resolving to G). Which two pitches form the unstable tritone inside D7 (D–F#–A–C), and exactly where does each pitch resolve?",
      choices: [
        "D resolves down to C, and A resolves up to B-flat",
        "F-sharp (leading tone) resolves UP a half step to G, and C (chordal 7th) resolves DOWN a half step to B",
        "F-sharp resolves DOWN a half step to F-natural, and C resolves UP a whole step to D",
      ],
      correct: 1,
      hint: "Look at the Key of G Major row on the stimulus chart to trace both F-sharp (degree 7) and C (degree 4).",
    },
    practice: {
      prompt:
        "You are voicing a V7 -> I cadence in F major: C7 (C–E–G–Bb) resolving to F (F–A–C). How do the leading tone and chordal seventh resolve cleanly by half step?",
      choices: [
        "Leading tone E steps UP to F, and chordal seventh B-flat steps DOWN to A",
        "Leading tone E steps DOWN to D, and chordal seventh B-flat steps UP to C",
        "Root C steps UP to D, and fifth G stays frozen as an unresolved dissonance",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each dominant seventh chord (V7) to its key and exact tendency-tone resolutions into tonic (I).",
      pairs: [
        ["G7 (G–B–D–F) -> C", "B steps up to C; F steps down to E"],
        ["D7 (D–F#–A–C) -> G", "F# steps up to G; C steps down to B"],
        ["C7 (C–E–G–Bb) -> F", "E steps up to F; Bb steps down to A"],
        ["A7 (A–C#–E–G) -> D", "C# steps up to D; G steps down to F#"],
      ],
    },
    check: {
      prompt:
        "A student builds a V7 chord in D major as A – C-natural – E – G and wonders why it lacks the crisp magnetic pull into D major. What crucial pitch error weakened the dominant tension?",
      choices: [
        "The chordal seventh G should have been raised to G-sharp to match the key of D major",
        "The fifth E should have been lowered to E-flat to narrow the top interval of A7",
        "The third must be C-sharp—D major's leading tone—to pull up to D and form a tritone with G",
      ],
      correct: 2,
    },
    reteach:
      "Picture the two tension notes inside V7 like opposite poles of a magnet snapping cleanly shut onto the tonic chord! Between scale degree 7 (Ti) and scale degree 4 (Fa) sits a jagged tritone (like B and F in G7). The very next half step inward solves ALL the tension at once: Ti lifts one tiny half step UP to Do (B -> C), and Fa melts one tiny half step DOWN to Mi (F -> E). Test that two-note squeeze (B+F -> C+E) on a keyboard or synth app and your ears will immediately feel why composers across four centuries rely on V7 -> I to bring a song home.",
    transfer: {
      setting: "Arranging a 4-part choir ending",
      prompt:
        "You are finalizing the closing V7 -> I cadence of a four-part choir arrangement in B-flat major: F7 (F–A–C–Eb) resolving to Bb (Bb–D–F). The altos sing E-flat4 and the tenors sing A3 on F7. Which smooth single-step resolutions assign both voices cleanly on the final Bb chord?",
      choices: [
        "Altos leap up to F4 while tenors leap down to F3, leaving the third (D) missing",
        "Altos step DOWN by half step from E-flat4 to D4, and tenors step UP by half step from A3 to B-flat3",
        "Both altos and tenors hold E-flat4 and A3 unchanged across the final barline",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Explain the complete harmonic mechanics of a V7 -> I cadence in D major (A7 -> D) by identifying the four pitches of A7, the unstable interval inside it, and both tendency-tone resolutions.",
      choices: [
        "A7 = A–C#–E–G; C# and G form a tritone; leading tone C# resolves UP to D and 7th G resolves DOWN to F# in D",
        "A7 = A–C–E–G#; A and E form a tritone; G# resolves DOWN to F while C resolves DOWN to B inside D major",
        "A7 = D–F#–A–C; D and A form a tritone; F# resolves DOWN to E while C resolves UP to D inside A major",
      ],
      correct: 0,
      rubric: {
        what: "constructing V7-to-I cadences across multiple keys and explaining how the leading tone resolves up by half step and the chordal seventh resolves down by half step",
        notYet:
          "Misspells V7 chords without the leading tone or chordal seventh, or cannot explain why V7 pulls toward tonic I.",
        partly:
          "Identifies G7 -> C resolution accurately in C major but misses sharps/flats or tendency-tone directions in keys like G, F, or D major.",
        yes: "Accurately spells V7 -> I cadences across multiple keys and explains the tritone tension and half-step resolution of both the leading tone (7->1) and chordal 7th (4->3), with live keyboard or ensemble realization verified separately by educator observation.",
      },
    },
  },

  // 50. VERSE-CHORUS SONG (G8 composition) — keys [2, 1, 0, 2, 1]
  "aivo.music.8.verse-chorus-song": {
    materials:
      "verse-and-chorus songwriting worksheet (lyrics, melody staff, chord boxes), keyboard/guitar/DAW sequencer, prosody rhythm grid, and AAC songwriting-craft cards",
    stimulus:
      "Verse & Chorus Contrast Songwriting Blueprint (Key of G Major · 4/4 · 8-Bar Verse + 8-Bar Chorus):\n• Verse (mm.1–8 — Narrative Setup):\n  - Lyrics: specific story imagery ('Rain taps the subway glass at seven / Notebooks open on my knee...').\n  - Melody: conversational stepwise rhythm sitting in lower-mid range (D4–B4) so the singer has headroom.\n  - Harmony: Em – C – Em – D (vi – IV – vi – V -> ends on open D major [V] building lift into Chorus!).\n• Chorus (mm.9–16 — Memorable Returning Hook):\n  - Lyrics: concise repeatable title hook ('Turn the page, catch the spark / Write our rhythm in the dark!').\n  - Melody: leaps upward into brighter upper range (B4–E5) with a catchy syncopated hook motif.\n  - Harmony: G – D – Em – C (I – V – vi – IV -> arrives triumphantly on tonic G major [I] at m.9!).",
    teach:
      "Writing an original verse and chorus with lyrics, melody, and chords means designing TWO contrasting sections that belong to the same song yet play opposite dramatic jobs. The VERSE sets the scene with specific storytelling lyrics, a lower conversational melodic register, and chords that build gentle forward momentum—often ending on an open dominant chord (V) to launch cleanly into the hook. The CHORUS delivers the song's emotional takeaway and repeatable title lyric, opening up into a higher or wider melodic range, a punchier rhythmic hook, and a strong harmonic arrival on tonic (I) so listeners recognize the chorus instantly whenever it returns.",
    guided: {
      prompt:
        "Inspect the Verse & Chorus Contrast Songwriting Blueprint in G major. How do the melody, harmony, and lyrics work together at measure 9 so listeners instantly feel the Chorus arrive?",
      choices: [
        "The melody drops even lower than the verse while the chords avoid tonic G major completely",
        "The verse and chorus reuse the exact same pitches, chord loop, and dense paragraph lyrics without change",
        "The open V chord (D) at bar 8 resolves onto tonic I (G) at bar 9 as the melody lifts into a higher range (B4–E5) with a concise, repeatable title hook",
      ],
      correct: 2,
      hint: "Compare the Harmony, Melody range, and Lyrics lines for Verse (mm.1–8) versus Chorus (mm.9–16) on the blueprint.",
    },
    practice: {
      prompt:
        "A songwriter writes lyrics whose natural spoken stress falls on 'to-MOR-row' (weak–STRONG–weak), yet sets the syllable 'to-' on accented beat 1 as a half note and squeezes 'MOR-row' onto weak beat 4. Which songwriting principle helps fix that awkward lyric setting?",
      choices: [
        "Remove lyrics completely from the phrase and convert the opening chorus into a percussion solo",
        "Align prosody by placing stressed 'MOR-' on a strong beat and unstressed 'to-' on an upbeat pickup",
        "Ask vocalists to emphasize the weak syllable 'to-' loudly so it matches the downbeat accent",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each songwriting choice to whether it strengthens the Verse (setup) or the Chorus (returning centerpiece).",
      pairs: [
        [
          "Conversational storytelling details sitting in a comfortable lower-mid vocal range",
          "Verse craft choice",
        ],
        [
          "Ending measure 8 on an open V chord that builds anticipation for what comes next",
          "Verse-to-chorus launch choice",
        ],
        [
          "Repeatable title phrase set to a higher, wider, rhythmically catchy melodic hook",
          "Chorus craft choice",
        ],
        [
          "Landing cleanly on the tonic I chord on beat 1 with fuller accompaniment energy",
          "Chorus arrival choice",
        ],
      ],
    },
    check: {
      prompt:
        "You listen to a peer's original verse and chorus in C major and notice both sections stay inside C4–G4 with the exact same C–G–Am–F loop and rhythm, making it hard to tell where the chorus begins. Which single pair of revisions creates strong verse-to-chorus contrast?",
      choices: [
        "Start the verse on Am ending on G (V) in a lower range, then lift the chorus to C5–E5 on tonic C (I)",
        "Keep every melody pitch and chord identical in both sections while doubling the volume across the whole song",
        "Modulate the chorus abruptly into an unrelated distant key signature with mismatched chord tones throughout",
      ],
      correct: 0,
    },
    reteach:
      "Think of a verse and chorus like climbing stairs onto a sunlit rooftop terrace! The verse walks steadily up the steps—telling the story in a lower relaxed register, holding back your highest notes, and pausing expectantly on a V chord right at the doorway (bar 8). Then beat 1 of the chorus throws the rooftop doors wide open: the tonic I chord hits home, the melody soars into a fresh higher register, and the title lyric locks into a simple rhythmic hook everyone can hum after just one listen.",
    transfer: {
      setting: "Co-writing a school showcase anthem",
      prompt:
        "Your songwriting team is writing an anthem in D major for an 8th-grade showcase. Your 8-bar verse sits between A3 and F#4 over Bm – G – Bm – A (vi – IV – vi – V) with specific school-year memories. Which 8-bar chorus blueprint completes the song cohesively?",
      choices: [
        "Stay between A3 and D4 over Bm – Em – Bm – Em using brand-new dense prose paragraphs that never mention the title",
        "Switch abruptly to 7/8 in E-flat minor with zero melodic rhythm or chord structure",
        "Resolve from the verse's A (V) onto D major (I) with D – A – Bm – G (I – V – vi – IV), lifting the melody up to A4–D5 on a concise, repeatable title hook",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three student plans for composing an original verse and chorus with lyrics, melody, and chords in C major. Which plan demonstrates complete Grade 8 verse-chorus songwriting craft?",
      choices: [
        "Repeats one 4-bar chord loop and one monotone C4 melody across all sixteen bars with unaligned words and zero section contrast",
        "Verse (C4–G4): story lyrics over Am–F–Dm–G ending on V; Chorus (G4–E5): repeatable title hook arriving on tonic C–G–Am–F",
        "Writes prose lyrics for the verse without beat stress, sets unharmonized chromatic notes for the chorus, and omits chord symbols",
      ],
      correct: 1,
      rubric: {
        what: "composing a contrasting verse and chorus integrating prosody-aligned lyrics, register-contrasted melodies, and functional chord progressions",
        notYet:
          "Writes nearly identical verse and chorus sections without melodic range contrast, chord progression alignment, or clear hook identity.",
        partly:
          "Creates accurate chord symbols and lyrics for both sections but keeps verse and chorus in the same narrow register or misaligns lyric stresses with beats.",
        yes: "Integrates natural lyric prosody, clear melodic register and hook contrast, and purposeful verse-to-chorus harmonic motion (such as V launching into tonic I), with original song recordings or scores evaluated separately by educator rubric.",
      },
    },
  },
};
