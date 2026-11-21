/**
 * Wave 4 bespoke skill-lesson source for shard `music-g9-10` (26 Grades 9–10
 * Music skills across listening, composition, rhythm-meter, dynamics-expression,
 * harmony, pitch-melody, and notation).
 *
 * Compiled by `scripts/curriculum/k12-9-wave4-lesson-packs.mjs` into:
 *   - `music-g9-lessons-fall-2026.ts` (13 Grade 9 skills, 104 activities)
 *   - `music-g10-lessons-fall-2026.ts` (13 Grade 10 skills, 104 activities)
 *
 * Upholds R11–R15 invariants: authentic high-school scores, harmonic matrices,
 * rhythmic grids, media cue sheets, DAW blueprints, and culturally attributed
 * repertory references; exact per-grade key balance across 0/1/2; unique prompts
 * and distractor sets per grade pack; honest recognition checks (R12 — original
 * vocal, instrumental, or DAW performance is evaluated separately with educator
 * observation and rubric); and accessible voice, acoustic/adapted instrument,
 * MIDI controller, score playback, switch-trigger, and AAC access.
 */

export const lessons = {
  // =========================================================================
  // GRADE 9 — 13 SKILLS (65 keyed tasks: 0 -> 22, 1 -> 22, 2 -> 21)
  // =========================================================================

  // 1. ANALYZE LARGE WORK (G9 listening) — keys [0, 1, 2, 0, 1]
  "aivo.music.9.analyze-large-work": {
    materials:
      "annotated sonata-allegro movement map, color-coded theme index cards, score-playback timeline with captions, and AAC form-label board",
    stimulus:
      "Orchestral Movement Map — Symphony Study in G Minor (Allegro, 4/4, 168 bars):\n• Exposition (mm. 1–64): Primary Theme (P) in G minor, restless 4-note motive in first violins & oboes (mf); Transition (mm. 21–36) drives to dominant of Bb; Secondary Theme (S) in relative Bb major, lyrical cello & clarinet duet (p); Closing Theme (mm. 53–64) confirms Bb major.\n• Development (mm. 65–108): P's 4-note motive breaks into fragments tossed between horns, timpani, and low strings across C minor and D minor, culminating on an intense D dominant pedal (f).\n• Recapitulation (mm. 109–156): P returns in home G minor (strings & woodwinds); Transition adjusts to stay near tonic; S returns transposed into G minor in solo horn and violas.\n• Coda (mm. 157–168): full orchestra affirms G minor with P's opening rhythm (ff).",
    teach:
      "Tracking a full symphonic movement becomes manageable when you listen and read for three interacting layers: recurring themes, large-scale formal sections, and orchestration changes. In Classical sonata-allegro movements by composers such as Wolfgang Amadeus Mozart, Joseph Bologne (Chevalier de Saint-Georges), and Marianna Martines, the Exposition introduces contrasting thematic ideas in two different key areas, creating structural tension. The Development destabilizes that material through fragmentation, rapid modulations, and denser brass or percussion scoring before anchoring on the dominant. When the Recapitulation brings both the Primary and Secondary Themes back into the home key, the long harmonic conflict finally resolves, often sealed by a concise Coda.",
    guided: {
      prompt:
        "Inspect the Orchestral Movement Map above and compare how the Secondary Theme appears in the Exposition versus the Recapitulation. Which tonal and orchestration shift resolves the movement's central tension?",
      choices: [
        "It moves from Bb major in cellos and clarinets to home G minor in solo horn and violas.",
        "It shifts from G minor in full brass to distant D minor played quietly by solo oboe.",
        "It remains fixed in Bb major while switching from solo strings to unaccompanied timpani.",
      ],
      correct: 0,
      hint: "Compare the key center and featured instruments listed for S in measures 37–52 against measures 109–156.",
    },
    practice: {
      prompt:
        "During measures 65–108 of the movement map, the composer slices the Primary Theme's four-note motive across horns, timpani, and low strings while moving through C minor and D minor. What formal function does this passage serve?",
      choices: [
        "It establishes a brand-new tonic key for the rest of the symphony without referencing earlier themes.",
        "It builds harmonic and rhythmic instability by breaking apart earlier material before the home return.",
        "It closes the Exposition by restating both main melodies peacefully in their original instrument families.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each score observation from a large-scale movement with the analytical category it documents.",
      pairs: [
        [
          "Four-note restless motive first heard in mm. 1–4 and varied in mm. 65–72",
          "Thematic material",
        ],
        [
          "Solo clarinet and cello duet giving way to full brass and timpani pedal",
          "Orchestration",
        ],
        [
          "Exposition moving from G minor to Bb major followed by home-key Recapitulation",
          "Sonata-allegro form",
        ],
        [
          "Closing 12-measure affirmation after the Secondary Theme resolves in tonic",
          "Coda structure",
        ],
      ],
    },
    check: {
      prompt:
        "A ninth-grade listener hears an orchestral movement where a gentle flute melody from the opening returns midway through in jagged bassoon and trombone fragments, then reappears intact in violins at the end. Which structural summary accounts for all three appearances?",
      choices: [
        "The movement stitches three unrelated melodies together that merely share the same key, meter, and opening tempo.",
        "The composer accidentally omitted the flute melody during the middle section and substituted an unrelated brass solo.",
        "One recurring theme enters in the opening, develops via new scoring, and returns intact.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a large orchestral movement like a three-act play built around two memorable characters. In Act One (Exposition), you meet both characters in separate rooms—different keys and different instrument colors. In Act Two (Development), the lights dim, their dialogue gets cut into rapid exchanges, and heavier instruments heighten the conflict until tension peaks. In Act Three (Recapitulation), both characters walk back into the opening room together in the home key, so you recognize how far the musical story has traveled.",
    transfer: {
      setting: "In concert program notes",
      prompt:
        "You are drafting concise program notes for a youth orchestra performing a Classical first movement in D major. Which sentence gives audience members the clearest roadmap to follow recurring material across the work?",
      choices: [
        "Track the bright D-major violin fanfare as it splinters across woodwinds mid-movement before reuniting with the second tune back home.",
        "Expect every section to keep identical dynamics and string scoring from start to finish so no single melody interrupts the steady background texture.",
        "Focus only on the closing five seconds of the movement, because Classical symphonies introduce their main theme exclusively during the final cadence.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students submit listening analyses of the G minor movement map. Devon lists every instrument name in alphabetical order without mentioning measure numbers or themes; Maya traces the four-note violin motive from Exposition through the brass-led Development into the G minor Recapitulation and notes the shift of S to horn and violas. Whose analysis demonstrates complete movement analysis?",
      choices: [
        "Devon's analysis, because listing every orchestra instrument in alphabetical order proves careful attention to full score layout.",
        "Maya's analysis, because it links recurring themes, formal sections, key return, and scoring shifts with citations.",
        "Both analyses equally, because large-work analysis only requires identifying the opening key signature and full ensemble size.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing a large-scale movement by connecting themes, form, tonal plan, and orchestration",
        notYet:
          "Lists isolated surface traits such as loud moments or instrument names without connecting recurring themes to formal sections.",
        partly:
          "Identifies main themes and some orchestration changes but omits how the middle section develops ideas or how the return resolves key tension.",
        yes: "Traces recurring thematic material across formal sections with accurate orchestration and tonal citations from a score or listening map, with live listening discussion confirmed by educator rubric.",
      },
    },
  },

  // 2. COMPARE PERFORMANCES (G9 listening) — keys [2, 0, 1, 2, 0]
  "aivo.music.9.compare-performances": {
    materials:
      "side-by-side timestamped listening comparison table, annotated 16-bar score excerpt, score-playback toggle, and AAC critique prompt cards",
    stimulus:
      "Comparative Listening Log — Solo Cello & Piano Nocturne in D Major (16 bars, marked Andante espressivo, 3/4):\n• Recording A (Tempo ≈ 66 BPM): strict steady pulse; clean, narrow vibrato; piano stays soft (pp) so every cello articulation stands clear; gradual crescendo mm. 9–12 peaks at mf with restrained bow weight.\n• Recording B (Tempo ≈ 54 BPM): generous rubato stretching beat 2 of m. 10; wide warm vibrato; fuller piano resonance (mp–mf) blending with the cello; bold swell mm. 9–12 reaches f before dropping sharply to pp in m. 13.\n• Stated Interpretive Goal for Critique: selecting the reading that best communicates 'intimate chamber restraint and transparent counterpoint.'",
    teach:
      "Comparing two respected interpretations of the same score moves musical listening beyond vague reactions like 'better' or 'boring.' Every performer makes deliberate choices across measurable dimensions: tempo, rubato, articulation, dynamic range, timbre, and ensemble balance. To defend a preference convincingly, anchor both recordings to the exact same passage or measure numbers, describe how their musical decisions differ in concrete terms, and explain why one set of choices better serves a clearly stated interpretive goal. Because different artistic goals legitimately favor different performances, strong musical criticism always cites observable score-and-audio evidence rather than declaring one subjective taste absolute.",
    guided: {
      prompt:
        "Use the Comparative Listening Log to evaluate which recording aligns more closely with the stated goal of intimate chamber restraint and transparent counterpoint.",
      choices: [
        "Recording B, because its slow 54 BPM pace and forte swell make the cello line sound louder than the piano throughout.",
        "Neither recording, because authentic chamber music forbids any dynamic shaping or rubato between measures 9 and 12.",
        "Recording A, because its steady 66 BPM pulse, pp piano, and controlled mf peak keep both lines clear.",
      ],
      correct: 2,
      hint: "Match the stated goal of restraint and transparent lines against the specific dynamic balance and rubato notes in both logs.",
    },
    practice: {
      prompt:
        "Suppose a film director shifts the interpretive goal for the same 16-bar nocturne to 'heightened dramatic longing with sweeping emotional release in measure 12.' Which evidence-backed recommendation fits this new goal?",
      choices: [
        "Recording B, citing its 54 BPM pace, m. 10 rubato stretch, fuller piano blend, and f-to-pp shift at mm. 12–13.",
        "Recording A, citing its stricter meter and narrow vibrato as proof that dramatic longing requires zero rubato.",
        "Recording B solely because slower recordings automatically demonstrate stronger technical mastery than faster readings.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each comparative observation from a paired recording log to the musical parameter being evaluated.",
      pairs: [
        [
          "Recording A holds 66 BPM steadily while Recording B stretches beat 2 of m. 10",
          "Tempo and rubato",
        ],
        [
          "Recording A tops out at mf while Recording B swells to f then drops to pp in m. 13",
          "Dynamic range and contrast",
        ],
        [
          "Recording A pairs pp piano under solo cello while Recording B blends both instruments at mp–mf",
          "Ensemble balance",
        ],
        [
          "Recording A uses clean narrow vibrato while Recording B favors wide warm vibrato",
          "Timbre and tone color",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes: 'I prefer Recording A over Recording B because Recording A sounded nicer and had a better vibe.' Which revision turns this reaction into an evidence-based musical argument?",
      choices: [
        "Declare Recording B technically inaccurate simply because its performer took expressive rubato on beat 2 of measure 10.",
        "Cite mm. 9–12, contrast dynamic ceilings and piano balance, and tie both to a clear goal.",
        "Replace 'better vibe' with 'more professional energy' while keeping the same general claim without measure citations.",
      ],
      correct: 1,
    },
    reteach:
      "Comparing two performances of one piece is like comparing two stage directors staging the exact same Shakespeare monologue. One director might use crisp lighting and quiet stillness to highlight wordplay; another might use deep shadows and long pauses to spotlight grief. Neither reading breaks the script, yet each shapes what the audience notices most. When you cite the exact measure, name what changed in tempo, dynamics, or balance, and link that evidence to a specific artistic goal, your preference becomes a persuasive critical claim.",
    transfer: {
      setting: "In a jazz listening seminar",
      prompt:
        "Your class compares two trio recordings of an Autumn ballad standard: Trio 1 plays crisp brushes at 96 BPM with sparse piano voicings, while Trio 2 plays floating cymbals at 68 BPM with lush sustained chords. Which seminar response defends a choice for a 'conversational, dancing pulse'?",
      choices: [
        "Choose Trio 2 because slower ballad tempos are automatically more authentic for every classic jazz trio recording.",
        "Avoid choosing either trio because jazz interpretations cannot be compared using tempo or accompaniment texture.",
        "Choose Trio 1, citing its 96 BPM brush pulse and open piano comping that let melody and bass converse.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Four students critique two choir recordings of a Renaissance motet. Which written defense most effectively uses shared-passage evidence to justify an interpretive preference?",
      choices: [
        "For contrapuntal clarity, Choir 2 fits better: at mm. 14–18 its straight tone and 84 BPM pace separate each entry cleanly against Choir 1's 68 BPM vibrato.",
        "Choir 1 is clearly superior because a larger vocal ensemble on stage sounds much grander whenever the whole group sings full phrases together.",
        "Both choirs sing accurate score pitches throughout the motet, so arguing for one recorded interpretation over another is purely random guesswork.",
      ],
      correct: 0,
      rubric: {
        what: "comparing two performances of the same passage and defending a preference with specific musical evidence",
        notYet:
          "Offers general taste statements ('nicer,' 'more exciting') without referencing specific passages or contrasting musical parameters.",
        partly:
          "Notes one audible contrast between recordings, such as tempo or loudness, but does not tie both versions to the same passage or stated goal.",
        yes: "Contrasts both performances at specific passages across multiple musical parameters and ties the evidence clearly to a stated interpretive goal, with live listening discussion confirmed by educator rubric.",
      },
    },
  },

  // 3. DEVELOP A MOTIF (G9 composition) — keys [1, 2, 0, 1, 2]
  "aivo.music.9.develop-a-motif": {
    materials:
      "4-measure composition staff paper or notation software, pitch-interval ruler, rhythmic duration chips, and keyboard or MIDI controller",
    stimulus:
      "Source Motif M — C Major, 4/4 (1 measure = 4 beats):\n• Pitches & Durations: E4 (eighth, 0.5) – F4 (eighth, 0.5) – G4 (quarter, 1.0) – E4 (half, 2.0)  [Total = 4 beats]\n• Diatonic Step Contour: up 1 step (E4→F4), up 1 step (F4→G4), down 2 steps (G4→E4).\nThree Core Developmental Devices:\n1. Diatonic Sequence (up 1 scale step): F4 (eighth) – G4 (eighth) – A4 (quarter) – F4 (half)  [4 beats]\n2. Diatonic Inversion (mirror contour from E4: down 1, down 1, up 2): E4 (eighth) – D4 (eighth) – C4 (quarter) – E4 (half)  [4 beats]\n3. Rhythmic Augmentation (double every duration): E4 (quarter, 1.0) – F4 (quarter, 1.0) – G4 (half, 2.0) | E4 (whole, 4.0)  [8 beats across 2 bars]",
    teach:
      "Strong compositions rarely pile up endless unrelated tunes; instead, they grow out of a compact musical seed called a motif. Three classic developmental tools let you expand a single one-bar idea while keeping its DNA unmistakably audible. A diatonic sequence restates the motif starting on a higher or lower scale degree, preserving its rhythm and step contour. Melodic inversion flips every rising interval downward and every falling interval upward, mirroring the shape while keeping the rhythmic fingerprint intact. Rhythmic augmentation stretches every note value proportionally—typically doubling durations so a one-bar motif expands into a broad two-bar statement.",
    guided: {
      prompt:
        "Examine Source Motif M (E4–F4–G4–E4) in C major. If you construct a diatonic sequence starting one scale step HIGHER on F4, which pitch-and-rhythm measure results?",
      choices: [
        "F4 (eighth) – E4 (eighth) – D4 (quarter) – F4 (half) for 4 beats",
        "F4 (eighth) – G4 (eighth) – A4 (quarter) – F4 (half) for 4 beats",
        "F4 (quarter) – G4 (quarter) – A4 (half) – F4 (whole) across 8 beats",
      ],
      correct: 1,
      hint: "Keep the exact rhythm (eighth–eighth–quarter–half) and shift every C-major pitch up one diatonic letter name.",
    },
    practice: {
      prompt:
        "A composer doubles every duration of Source Motif M (eighth, eighth, quarter, half) to create a dramatic rhythmic augmentation in 4/4 time. How many beats and measures does the augmented motif occupy?",
      choices: [
        "2 beats inside half a measure, using two sixteenths, an eighth, and a quarter note",
        "4 beats inside one measure, shifting the final half note onto beat 1 of the next bar",
        "8 beats spanning two full measures: quarter, quarter, half in bar 1, then a whole note in bar 2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each musical transformation of Source Motif M (E4 eighth, F4 eighth, G4 quarter, E4 half) to the developmental technique it applies.",
      pairs: [
        [
          "G4 (eighth) – A4 (eighth) – B4 (quarter) – G4 (half)",
          "Diatonic sequence up a third",
        ],
        [
          "E4 (eighth) – D4 (eighth) – C4 (quarter) – E4 (half)",
          "Melodic inversion",
        ],
        [
          "E4 (quarter) – F4 (quarter) – G4 (half) | E4 (whole)",
          "Rhythmic augmentation",
        ],
        [
          "E4 (16th) – F4 (16th) – G4 (eighth) – E4 (quarter)",
          "Rhythmic diminution",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes an inversion of a new 3-note motif in C major that climbs up 2 steps then steps down 1 (C4–E4–D4). Starting from C5, which diatonic inversion mirrors every interval direction accurately?",
      choices: [
        "C5 – A4 – B4 (down 2 diatonic steps, then up 1 diatonic step)",
        "C5 – D5 – B4 (up 1 diatonic step, then down 2 diatonic steps)",
        "D4 – E4 – C4 (playing the original notes backward without flipping direction)",
      ],
      correct: 0,
    },
    reteach:
      "Picture your motif as a silhouette cut from sturdy cardstock. Sliding the cutout higher or lower along the staff without rotating it creates a sequence—same profile, new elevation. Flipping the cutout upside down across a horizontal mirror line creates an inversion—every uphill climb turns into a downhill drop of the same step size. Stretching the cutout horizontally to twice its width creates augmentation—every pitch stays in place, but each note lasts twice as long so the phrase feels broader and weightier.",
    transfer: {
      setting: "In a video-game boss theme sketch",
      prompt:
        "You have written a tense 1-bar hero motif in A minor: A4 (eighth) – C5 (eighth) – B4 (quarter) – A4 (half). To signal the final phase without losing recognition, you want an imposing, slower-moving brass version that keeps the exact pitch order. Which transformation achieves that effect?",
      choices: [
        "Write an unrelated descending chromatic scale in the brass so players hear an abrupt shift away from the opening theme.",
        "Double each duration via augmentation to quarter, quarter, half, and whole across two full measures.",
        "Invert every pitch while cutting all durations in half so the brass plays a rapid, light descending ornament.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review a student's 6-bar study in C major built on Motif M (E4–F4–G4–E4: eighth, eighth, quarter, half): m.1 states M; m.2 sequences M up to F4–G4–A4–F4; m.3 inverts M to E4–D4–C4–E4; m.4 holds a G4 sequence; mm.5–6 augment M to quarter–quarter–half | whole. Which assessment best describes this study?",
      choices: [
        "It misses augmentation because measures 5 and 6 cross a barline instead of compressing all notes into four beats.",
        "It loses connection to Motif M in measure 3 because flipping intervals downward always erases rhythmic identity.",
        "It applies sequence, inversion, and augmentation accurately while keeping Motif M recognizable.",
      ],
      correct: 2,
      rubric: {
        what: "developing a short motif via diatonic sequence, melodic inversion, and rhythmic augmentation",
        notYet:
          "Introduces unrelated melodic ideas or changes rhythm and contour arbitrarily so the source motif disappears.",
        partly:
          "Applies one or two transformations accurately but miscalculates inverted step directions or augmented measure beat totals.",
        yes: "Accurately constructs diatonic sequence, melodic inversion, and proportional rhythmic augmentation with aligned beat counts so the source motif stays audible, with full original score confirmed by educator rubric.",
      },
    },
  },

  // 4. EXECUTE ALL MARKINGS (G9 dynamics-expression) — keys [0, 2, 1, 0, 2]
  "aivo.music.9.execute-all-markings": {
    materials:
      "annotated 12-bar ensemble cue sheet, colored highlighters (dynamics/articulation/tempo), score-playback device, and AAC/switch cue cards",
    stimulus:
      "Ensemble Score Cue Sheet — Chamber Overture Excerpt (4/4, Allegro moderato = 104 BPM):\n• mm. 1–4: mp, legato slurs spanning two bars each (warm, connected tone).\n• mm. 5–6: cresc. poco a poco with tenuto (—) quarter notes building smoothly from mp to f.\n• m. 7: subito p, staccato (·) eighth notes across all four beats (strictly 104 BPM — no rushing).\n• m. 8: sfz on beat 1 quarter note, immediate drop to p on beat 2, then hairpin crescendo (<) to beat 4.\n• mm. 9–10: f, marcato (^) accents on beats 1 & 3; poco rit. across m. 10.\n• mm. 11–12: a tempo (104 BPM), ff chord on m. 11 beat 1 tapering with dim. to mp on m. 12 half note.",
    teach:
      "High-school ensemble scores pack three expressive instruction streams onto the same staff: dynamic levels (such as mp, subito p, and sfz), articulations (legato, tenuto, staccato, marcato), and tempo modifiers (poco rit. and a tempo). Reading pitches and rhythms accurately is only the foundation; unified ensemble performance depends on every musician changing volume, note shape, and pulse on the exact same beat. Color-coding or annotating sudden traps—especially subito drops, sforzando rebounds, and returns to tempo—lets players, vocalists, adapted-instrument performers, and digital controllers coordinate transitions cleanly together.",
    guided: {
      prompt:
        "Examine measures 6 and 7 of the Ensemble Score Cue Sheet. After building a gradual crescendo through measure 6, what coordinated change must the ensemble plan on beat 1 of measure 7?",
      choices: [
        "Drop immediately to piano with light detached eighth notes while holding the exact 104 BPM pulse.",
        "Maintain forte through beats 1 and 2, then taper slowly to piano while accelerating the eighth notes.",
        "Hold beat 1 as a heavy accented legato note and slow down smoothly before entering measure 8.",
      ],
      correct: 0,
      hint: "Look closely at the word subito (suddenly) before p and remember that staccato changes note separation, not tempo.",
    },
    practice: {
      prompt:
        "In measure 8 of the cue sheet, beat 1 carries an sfz mark followed by p on beat 2 and a crescendo hairpin to beat 4. Which execution plan realizes measure 8 accurately?",
      choices: [
        "Play beat 1 softly, accent beat 2 sharply, and keep beats 3 and 4 completely flat at mezzo-piano.",
        "Stay at fortissimo across all four beats of measure 8 because sfz permanently lifts the whole bar's volume.",
        "Strike beat 1 forcefully, pull immediately to piano on beat 2, and swell steadily through beat 4.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each printed ensemble score direction to the exact coordinated response it requires.",
      pairs: [
        [
          "subito p immediately after a 2-bar crescendo",
          "Abrupt volume drop on the very next downbeat with no gradual fade",
        ],
        [
          "sfz followed by p and a < hairpin",
          "Sharp explosive attack on one note, instant pullback, then smooth rebuild",
        ],
        [
          "marcato (^) on beats 1 and 3 at f",
          "Heavy, detached accented weight on the strong beats",
        ],
        [
          "poco rit. followed by a tempo at m. 11",
          "Slight gradual slowing, then immediate return to 104 BPM on the downbeat",
        ],
      ],
    },
    check: {
      prompt:
        "During rehearsal of measures 9–11, the brass section slows down nicely during the poco rit. in m. 10, but stays at the slower pulse throughout m. 11 while woodwinds jump back to 104 BPM. Which marking did the brass overlook?",
      choices: [
        "The heavy marcato accent symbols printed directly over beats 1 and 3 in measure 9.",
        "The a tempo mark at measure 11 restoring 104 BPM immediately.",
        "The smooth legato phrase slurs that governed the opening four measures of the excerpt.",
      ],
      correct: 1,
    },
    reteach:
      "Think of an ensemble score like a flight checklist where altitude (dynamics), engine thrust (articulation), and airspeed (tempo) all shift on cue. If half the crew misses a sudden drop in altitude—like subito p—or forgets to restore cruising speed at a tempo, the formation breaks apart immediately. Before playing or programming playback, scan the page solely for expressive changes, circle every sudden shift in pencil, and check the conductor or visual tempo cue right before each boundary measure.",
    transfer: {
      setting: "In a pit-orchestra dress rehearsal",
      prompt:
        "The musical-theater overture asks for a 2-bar cresc. poco a poco to f, a sudden subito pp under a spoken line on bar 33, and an a tempo burst on bar 37 after a brief ritardando. Which rehearsal preparation keeps the pit unified?",
      choices: [
        "Highlight bar 33's subito pp and bar 37's a tempo in every part and watch the conductor's downbeat cues.",
        "Have only the lead violin observe the subito pp while low instruments stay forte to preserve orchestral warmth.",
        "Ignore the ritardando before bar 37 because spoken theater dialogue always makes tempo changes impossible to align.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student programs a MIDI/notation realization of measures 5–12 to guide section practice. Which verification checklist confirms every printed dynamic, articulation, and tempo marking from the cue sheet is faithfully represented?",
      choices: [
        "Consistent mp volume across mm. 5–12, smooth legato throughout m. 7, and steady 104 BPM through m. 10 so players never shift pulse.",
        "Immediate jump to f at m. 5 beat 1, gradual fade into m. 7, and holding the slowed m. 10 tempo unchanged through the final cadence.",
        "Crescendo mm. 5–6, subito p staccato m. 7, sfz-to-p swell m. 8, poco rit. m. 10, and 104 BPM ff-to-mp taper mm. 11–12.",
      ],
      correct: 2,
      rubric: {
        what: "reading and coordinating printed dynamic, articulation, and tempo markings across an ensemble passage",
        notYet:
          "Tracks pitches and rhythms only while bypassing sudden dynamic shifts, articulation contrasts, or tempo returns.",
        partly:
          "Executes gradual crescendos and basic dynamics but overlooks subito shifts, sfz rebounds, or returning to tempo on the downbeat.",
        yes: "Plans and verifies every dynamic, articulation, and tempo instruction accurately in score analysis and rehearsal cues, with live ensemble execution evaluated separately by educator observation.",
      },
    },
  },

  // 5. FOLLOW TEMPO CHANGES (G9 rhythm-meter) — keys [1, 0, 2, 1, 0]
  "aivo.music.9.follow-tempo-changes": {
    materials:
      "tempo-curve map (BPM over measures), conductor gesture cue guide, DAW click-track automation screen, and visual/tactile pulse indicator",
    stimulus:
      "Ensemble Tempo Automation Map — 16-Bar Concert Etude (4/4):\n• mm. 1–4: Andante, steady 72 BPM (quarter note = 0.83 s).\n• mm. 5–8: accelerando (accel.) — smooth linear increase from 72 BPM to 108 BPM (+9 BPM per measure: m.5 ≈ 81, m.6 ≈ 90, m.7 ≈ 99, m.8 arrives at 108).\n• mm. 9–12: Allegretto, steady 108 BPM.\n• mm. 13–14: ritardando (rit.) — smooth decrease from 108 BPM back down toward 72 BPM.\n• m. 15: fermata (𝄐) over beat 3 half note (hold until conductor cutoff/release).\n• m. 16: Tempo I — returns directly to original opening pulse (72 BPM). [Note: 'a tempo' would instead resume the 108 BPM pulse active right before the rit.]",
    teach:
      "Real musical time breathes through gradual tempo curves rather than snapping mechanically between fixed speeds. An accelerando asks the entire ensemble to shorten each successive beat smoothly across the printed span, while a ritardando widens each beat steadily without collapsing the subdivision. Staying unified requires shifting attention from an isolated internal pulse to a shared external reference—watching the tip of a conductor's baton, tracking a visual pulsing metronome or DAW tempo lane, or listening closely to the moving subdivision in lead instruments. Knowing the distinction between a tempo (resuming the most recent steady speed) and Tempo I (returning to the piece's opening speed) prevents jarring misalignment after expressive slowdowns.",
    guided: {
      prompt:
        "Inspect the Tempo Automation Map for measures 5–8, where an accelerando spans four measures from 72 BPM to 108 BPM. Which pacing strategy keeps an ensemble together across the ramp?",
      choices: [
        "Jump abruptly from 72 BPM straight to 108 BPM on beat 1 of measure 5 so everyone finishes accelerating early.",
        "Step the pulse smoothly across all four bars (~9 BPM each) while following the conductor or click.",
        "Hold 72 BPM strictly through measure 7, then surge suddenly during the last two beats of measure 8.",
      ],
      correct: 1,
      hint: "Look at the per-measure BPM milestones in measures 5–8 and avoid jumping all the way to the target speed too soon.",
    },
    practice: {
      prompt:
        "Compare the ending of the etude: m. 16 is labeled 'Tempo I' rather than 'a tempo.' Based on the map's earlier sections (mm. 1–4 at 72 BPM; mm. 9–12 at 108 BPM; mm. 13–14 rit.), what tempo applies at measure 16?",
      choices: [
        "72 BPM, because Tempo I recalls the opening speed from measures 1–4.",
        "108 BPM, because Tempo I always selects the fastest section heard anywhere in the piece.",
        "90 BPM, because Tempo I averages the opening Andante and the middle Allegretto.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each tempo marking or visual cue with its exact musical meaning in an ensemble score.",
      pairs: [
        [
          "accelerando (accel.) across mm. 5–8",
          "Gradually increase beat speed smoothly over the marked span",
        ],
        [
          "ritardando (rit.) across mm. 13–14",
          "Gradually widen each beat to slow down smoothly",
        ],
        [
          "a tempo immediately following a ritardando",
          "Restore the steady tempo in effect right before the slowdown",
        ],
        [
          "fermata (𝄐) over a half note in m. 15",
          "Suspend the regular beat and sustain until the leader signals release",
        ],
      ],
    },
    check: {
      prompt:
        "During a ritardando in measures 13–14, the percussionist counts broad quarter notes only and enters early on beat 3, while the strings subdivide silent eighth notes and stay right with the conductor's slowing arc. Why does subdividing help during a ritardando?",
      choices: [
        "Subdividing removes any need to track the conductor's baton or a visual click track during tempo shifts.",
        "Subdividing converts a gradual ritardando into an accelerando by doubling every printed note value.",
        "Subdividing measures the widening space between slow beats accurately so entrances stay aligned.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine merging onto a highway on-ramp and later coasting down an exit ramp in a tight convoy of cars. Nobody slams the gas pedal to the floor in the first yard or jams the brakes ten feet before the stop sign; every driver watches the lead car continuously so acceleration and deceleration happen smoothly together. In music, subdividing the beat silently while keeping your eyes on the conductor's rebound—or syncing to a visual/tactile DAW click ramp—keeps every player in the convoy moving as one body.",
    transfer: {
      setting: "In a DAW click-track rehearsal",
      prompt:
        "Your chamber trio uses a DAW click track with a visual pulse bar (supporting deaf, hard-of-hearing, and acoustic players equally) to rehearse a piece that slows from 100 BPM to 76 BPM across four bars before restoring 100 BPM. How should you program the DAW tempo lane?",
      choices: [
        "Leave the tempo track locked at 100 BPM throughout and mute the visual pulse bar whenever the score marks ritardando.",
        "Program a smooth four-bar downward ramp from 100 to 76 BPM, then step right back to 100 BPM at a tempo.",
        "Drop the click track to 76 BPM two bars before the ritardando begins so musicians receive extra warning time.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review a rehearsal reflection after running the 16-bar etude: 'In mm. 5–8 we reached 108 BPM by m. 6, and in m. 14 we stopped watching the baton during the rit., causing a messy fermata cutoff.' Which revision plan solves both tempo-tracking breakdowns?",
      choices: [
        "Pace mm. 5–8 linearly (+9 BPM/bar) with baton cues, subdivide eighth notes through mm. 13–14, and watch the m. 15 cutoff into 72 BPM.",
        "Delete every accelerando, ritardando, and fermata marking from the score so the entire etude runs at one uniform speed of 90 BPM.",
        "Assign one solo player to continue alone across mm. 5–8 and mm. 13–15 while every other ensemble member rests until steady bars return.",
      ],
      correct: 0,
      rubric: {
        what: "tracking and coordinating gradual accelerando, ritardando, fermata, and tempo-return markings",
        notYet:
          "Treats gradual tempo curves as sudden jumps or maintains a rigid personal pulse disconnected from visual cues or click tracks.",
        partly:
          "Adjusts speed during accelerando or ritardando but peaks too early or loses alignment when returning to a tempo or Tempo I.",
        yes: "Plans and verifies smooth pacing across accelerando, ritardando, fermata, and Tempo I/a tempo cues using subdivision and visual or click references, with live performance evaluated separately by educator observation.",
      },
    },
  },

  // 6. HARMONIZE A MELODY (G9 harmony) — keys [2, 1, 0, 2, 1]
  "aivo.music.9.harmonize-a-melody": {
    materials:
      "G-major diatonic triad chart (I, IV, V, vi), 4-bar treble-staff harmonization sheet, keyboard or chord-pad app, and AAC Roman-numeral tiles",
    stimulus:
      "Diatonic Harmonization Reference — Key of G Major (1 sharp: F#):\n• I  = G major (G – B – D) — stable tonic home\n• IV = C major (C – E – G) — warm subdominant lift\n• V  = D major (D – F# – A) — active dominant pull toward tonic\n• vi = E minor (E – G – B) — reflective relative minor color\n4-Bar Target Melody (4/4):\n• m. 1: G4 (half), B4 (quarter), D5 (quarter)\n• m. 2: E5 (half), C5 (quarter), G4 (quarter)\n• m. 3: B4 (half), G4 (quarter), E4 (quarter)\n• m. 4: A4 (quarter), F#4 (quarter), G4 (half)",
    teach:
      "Harmonizing a diatonic melody means choosing chords whose pitches reinforce the tune's most prominent notes—especially pitches falling on strong beats or held for longer durations—while creating purposeful forward motion. In G major, four primary chords cover nearly every diatonic scale degree: I (G–B–D), IV (C–E–G), V (D–F#–A), and vi (E–G–B). Because several scale degrees belong to more than one triad (for example, G belongs to I, IV, and vi), context and harmonic function guide your decision. Strong harmonizations establish home on I, explore contrast through IV or vi in the middle, and prepare the closing tonic arrival with V so the phrase lands cleanly.",
    guided: {
      prompt:
        "Inspect measure 2 of the G-major melody (E5 half note, C5 quarter note, G4 quarter note) against the chord reference chart. Which diatonic chord contains every single melody pitch in measure 2?",
      choices: [
        "V (D major: D – F# – A)",
        "I (G major: G – B – D)",
        "IV (C major: C – E – G)",
      ],
      correct: 2,
      hint: "Check which triad in G major includes E, C, and G simultaneously.",
    },
    practice: {
      prompt:
        "Look at measure 4 of the target melody: A4 (beat 1), F#4 (beat 2), and G4 (beats 3–4). Which two-chord harmonic rhythm creates a strong cadential arrival under measure 4?",
      choices: [
        "IV on beats 1–2 (C–E–G) moving to vi on beats 3–4 (E–G–B)",
        "V on beats 1–2 (D–F#–A) resolving to I on beats 3–4 (G–B–D)",
        "vi on beats 1–2 (E–G–B) moving to IV on beats 3–4 (C–E–G)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each G-major melodic measure or pitch group to the chord symbol (I, IV, V, or vi) that fits its chord tones best.",
      pairs: [
        ["D5 (half), A4 (quarter), F#4 (quarter)", "V (D major: D–F#–A)"],
        ["B4 (half), G4 (quarter), E4 (quarter)", "vi (E minor: E–G–B)"],
        ["C5 (half), E5 (quarter), G4 (quarter)", "IV (C major: C–E–G)"],
        ["G4 (half), B4 (quarter), D5 (quarter)", "I (G major: G–B–D)"],
      ],
    },
    check: {
      prompt:
        "A composer writes a G-major melody bar containing B4 (beat 1, quarter), A4 (beat 2, eighth, passing), G4 (beat 3, quarter), and E4 (beat 4, quarter). Why does vi (E–G–B) harmonize this bar effectively even though A4 is not in the E minor triad?",
      choices: [
        "Because B4, G4, and E4 anchor the strong beats, while A4 acts as a brief weak-beat passing tone.",
        "Because any diatonic chord in G major fits equally well under any bar regardless of strong-beat pitches.",
        "Because an E-minor triad automatically absorbs A natural whenever a treble melody descends stepwise.",
      ],
      correct: 0,
    },
    reteach:
      "Think of harmonizing a melody like choosing lighting gels for an actor on stage. You match the gel to the main colors the actor is wearing on the big moments (strong beats and long notes), without worrying if a tiny button flashes past on a weak eighth note. First write down the triad spellings for I, IV, V, and vi in your key. Check which triad matches the long and strong-beat notes in each bar, then verify that your chord sequence tells a clear story: leave home (I), travel (IV or vi), build tension (V), and return home (I).",
    transfer: {
      setting: "In a songwriting workshop",
      prompt:
        "You are harmonizing a new folk chorus in C major (I = C–E–G, IV = F–A–C, V = G–B–D, vi = A–C–E). Bar 1 holds E5–C5 (I); bar 2 holds D5–B4; bar 3 holds C5–A4; bar 4 holds A4–F4 before moving to G4 on the cadence. Which chord sequence fits bars 1–4?",
      choices: [
        "I – IV – V – I, because every folk chorus in C major must repeat that standard formula.",
        "I – vi – IV – V, matching bar 2's D5–B4 to A minor and bar 3's C5–A4 to F major.",
        "I – V – vi – IV, matching bar 2 (D, B) to G, bar 3 (C, A) to Am, and bar 4 (A, F) to F.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two student harmonizations of the 4-bar G-major stimulus melody (m.1: G–B–D | m.2: E–C–G | m.3: B–G–E | m.4: A–F#–G). Plan X uses I | IV | vi | V–I; Plan Y uses I | V | IV | vi–IV. Which critique accurately evaluates both plans?",
      choices: [
        "Plan Y is stronger because placing V under E5–C5 creates dramatic tension and ending on IV avoids predictable closure.",
        "Plan X is stronger because every measure aligns chord tones with strong beats and resolves A–F#–G cleanly via V–I.",
        "Both plans align equally well because G major chords can swap interchangeably under any diatonic melody.",
      ],
      correct: 1,
      rubric: {
        what: "harmonizing a diatonic melody using I, IV, V, and vi chords aligned to melody tones and cadence goals",
        notYet:
          "Assigns chords that clash with sustained or strong-beat melody notes or omits dominant-tonic cadential support.",
        partly:
          "Matches chord tones in most bars but misses weak-beat passing tone logic or selects an unsupported cadential ending.",
        yes: "Selects I, IV, V, and vi chords whose chord tones support strong melodic notes and shape a coherent harmonic arc and cadence, with live accompaniment playback confirmed by educator rubric.",
      },
    },
  },

  // 7. HEAR COMMON MODES (G9 pitch-melody) — keys [0, 1, 2, 1, 0]
  "aivo.music.9.hear-common-modes": {
    materials:
      "modal degree comparison chart (Natural Minor vs. Dorian; Major vs. Mixolydian), drone/tonic playback tool, folk/jazz reference scores, and AAC mode-clue cards",
    stimulus:
      "Modal Comparison Table (Anchored to Tonic):\n• D Natural Minor: D – E – F (m3) – G – A – Bb (♭6) – C (♭7) – D\n• D Dorian:        D – E – F (m3) – G – A – B♮ (♮6) – C (♭7) – D   [Minor 3rd + RAISED 6th]\n  Repertory examples: traditional English/Celtic ballad 'Scarborough Fair'; Miles Davis's modal jazz classic 'So What.'\n\n• G Major (Ionian): G – A – B (M3) – C – D – E (♮6) – F# (♮7) – G\n• G Mixolydian:     G – A – B (M3) – C – D – E (♮6) – F♮ (♭7) – G   [Major 3rd + LOWERED 7th]\n  Repertory examples: traditional Scottish/Appalachian pipe and fiddle tunes; funk and rock I–♭VII vamps.",
    teach:
      "Dorian and Mixolydian are two of the most common diatonic modes across folk, modal jazz, rock, and film music, and each reveals itself through one unmistakable signature degree once you lock onto the tonic. Dorian belongs to the minor family because it has a minor third above tonic, yet its raised major sixth (♮6) gives it a brighter, bittersweet lift—heard vividly in traditional Celtic ballads like 'Scarborough Fair' and Miles Davis's jazz milestone 'So What.' Mixolydian belongs to the major family thanks to its major third, yet its lowered minor seventh (♭7) removes the sharp leading-tone pull, giving Scottish pipe tunes and rock vamps an earthy, grounded bounce. Checking the third first (major vs. minor) and then listening for the sixth or seventh isolates the exact mode reliably.",
    guided: {
      prompt:
        "A folk melody centers firmly on tonic D, uses F natural (minor 3rd) and C natural (minor 7th), and highlights B natural prominently in measures 2 and 6. Which mode and distinguishing degree identify this melody?",
      choices: [
        "D Dorian, signaled by the minor third (F) paired with the raised major sixth (B natural).",
        "D Natural Minor, signaled by the lowered sixth degree (B-flat) pulling down to A.",
        "D Mixolydian, signaled by a major third (F-sharp) paired with a lowered seventh (C natural).",
      ],
      correct: 0,
      hint: "First note whether F makes the scale minor or major above D, then compare B natural against D natural minor's Bb.",
    },
    practice: {
      prompt:
        "A rock guitar riff centers on tonic G using the notes G, A, B, D, E, and F natural, repeatedly alternating G major (I) and F major (♭VII) chords. Why is this riff Mixolydian rather than G major?",
      choices: [
        "It uses B-flat instead of B natural above tonic G, placing it inside the minor modal family.",
        "It keeps the major third (B) while lowering degree 7 from F-sharp to F natural.",
        "It raises the fourth degree to C-sharp to create an angular lydian pull toward dominant D.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tonic-anchored pitch set to the exact scale or mode it defines.",
      pairs: [
        ["A – B – C – D – E – F# – G – A", "A Dorian (minor 3rd, raised 6th F#)"],
        ["D – E – F# – G – A – B – C – D", "D Mixolydian (major 3rd, lowered 7th C)"],
        ["A – B – C – D – E – F – G – A", "A Natural Minor (minor 3rd, lowered 6th F)"],
        ["D – E – F# – G – A – B – C# – D", "D Major / Ionian (major 3rd, raised 7th C#)"],
      ],
    },
    check: {
      prompt:
        "A student hears a fiddle tune anchored on tonic E with G natural (minor 3rd) and a recurring C-sharp that brightens the middle of every phrase. Which quick two-step check confirms the mode?",
      choices: [
        "Step 1: G natural signals major above E; Step 2: C-sharp signals E Mixolydian.",
        "Step 1: E tonic proves no sharps belong; Step 2: C-sharp lies outside any diatonic mode.",
        "Step 1: G natural proves minor; Step 2: C-sharp is the raised 6th, proving E Dorian.",
      ],
      correct: 2,
    },
    reteach:
      "Use a simple two-door sorting rule once you know the home note (tonic). Door 1 checks scale degree 3: does the tonic chord sound minor or major? If it sounds minor, step inside and listen specifically to scale degree 6—a dark, low sixth (half step above 5) means Natural Minor, while a brighter raised sixth (whole step above 5, forming a major IV chord) means Dorian. If Door 1 sounds major, listen specifically to scale degree 7—a tense half step below tonic means Major (Ionian), while a relaxed whole step below tonic (forming a ♭VII chord) means Mixolydian.",
    transfer: {
      setting: "In a soundtrack composition brief",
      prompt:
        "A theater director asks for a medieval-tinged minor folk melody in A that feels resilient and adventurous rather than mournful, avoiding the heavy downward pull of F natural to E. Which modal pitch set fulfills the brief?",
      choices: [
        "A Mixolydian (A–B–C#–D–E–F#–G–A), replacing C natural with C-sharp to build a minor melody.",
        "A Dorian (A–B–C–D–E–F#–G–A), replacing F natural with the brighter raised sixth F-sharp.",
        "A Harmonic Minor (A–B–C–D–E–F–G#–A), keeping F natural and adding a raised G-sharp.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine two unfamiliar melodies transcribed over stated drones: Melody 1 (tonic C) contains Eb and A natural; Melody 2 (tonic F) contains A natural and Eb. Which modal classification identifies both melodies accurately?",
      choices: [
        "Melody 1 is C Dorian (minor 3rd Eb, raised 6th A♮); Melody 2 is F Mixolydian (major 3rd A♮, lowered 7th Eb).",
        "Melody 1 is C Mixolydian (major 3rd Eb, lowered 7th A♮); Melody 2 is F Dorian (minor 3rd A♮, raised 6th Eb).",
        "Both melodies are in Bb Major because both pitch sets contain Eb and A natural regardless of their stated drones.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing Dorian and Mixolydian modes from natural minor and major via tonic, 3rd, and characteristic 6th or 7th degree",
        notYet:
          "Identifies modes solely by key signature without anchoring to the stated tonic or checking the 3rd, 6th, and 7th degrees.",
        partly:
          "Separates minor-family from major-family tunes correctly but confuses the raised 6th (Dorian) with the lowered 7th (Mixolydian).",
        yes: "Consistently identifies Dorian (minor 3rd + raised 6th) and Mixolydian (major 3rd + lowered 7th) by citing the tonic and distinguishing scale degree, with live aural identification verified separately by educator rubric.",
      },
    },
  },

  // 8. IDENTIFY CADENCE TYPES (G9 harmony) — keys [2, 0, 1, 0, 2]
  "aivo.music.9.identify-cadence-types": {
    materials:
      "cadence function matrix (Authentic, Plagal, Half), annotated chorale score strips in F and Bb major, chord playback tool, and AAC cadence labels",
    stimulus:
      "Cadence Classification Chart — Key of F Major (1 flat: Bb):\n• Authentic Cadence (V → I, or V7 → I): C major (C–E–G) → F major (F–A–C).\n  Effect: decisive finality driven by leading tone E resolving up a half step to tonic F.\n• Plagal Cadence (IV → I): Bb major (Bb–D–F) → F major (F–A–C).\n  Effect: warm, settled closure ('Amen' cadence); tonic pitch F holds as a common tone.\n• Half Cadence (any chord → V, such as I → V, IV → V, or ii → V): e.g., Bb major → C major, or F major → C major.\n  Effect: open, expectant pause resting on the dominant (like a musical comma or question mark).",
    teach:
      "Musical phrases breathe and punctuate their ideas using harmonic resting points called cadences—the final two chords that close or pause a phrase. Three foundational cadence types shape Western tonal music from Baroque chorales to modern ballads. An authentic cadence moves from dominant to tonic (V → I), producing the strongest sense of arrival because the leading tone pulls upward into home. A plagal cadence moves from subdominant to tonic (IV → I), offering a gentler, reflective settlement while keeping tonic as a shared note. A half cadence pauses directly on the dominant chord (ending on V), leaving the harmonic thought open like a comma waiting for an answering phrase.",
    guided: {
      prompt:
        "Inspect a four-bar chorale phrase in F major whose final two chords are Bb major (Bb–D–F) resolving to F major (F–A–C). How should you classify this phrase ending?",
      choices: [
        "Half cadence (IV → V), because the phrase stops on a non-tonic harmony.",
        "Authentic cadence (V → I), because Bb major functions as the dominant of F major.",
        "Plagal cadence (IV → I), because the subdominant Bb major settles warmly into tonic F major.",
      ],
      correct: 2,
      hint: "Count scale degrees from F (1) up to Bb (4) and match that Roman numeral motion to the Cadence Classification Chart.",
    },
    practice: {
      prompt:
        "In a hymn excerpt in Bb major (I = Bb, IV = Eb, V = F), Phrase 1 ends with the chords Eb major → F major, and Phrase 2 ends with F7 → Bb major. Which pair of cadence labels matches Phrases 1 and 2?",
      choices: [
        "Phrase 1: Half cadence (IV → V); Phrase 2: Authentic cadence (V7 → I).",
        "Phrase 1: Plagal cadence (IV → I); Phrase 2: Half cadence (I → V).",
        "Phrase 1: Authentic cadence (V → I); Phrase 2: Plagal cadence (IV → I).",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-chord phrase ending in the key of D major (I = D, IV = G, V = A) to its cadence type.",
      pairs: [
        ["A7 (A–C#–E–G) resolving to D major (D–F#–A)", "Authentic cadence (V7 → I)"],
        ["G major (G–B–D) settling into D major (D–F#–A)", "Plagal cadence (IV → I)"],
        ["D major (D–F#–A) pausing on A major (A–C#–E)", "Half cadence (I → V)"],
        ["G major (G–B–D) pausing on A major (A–C#–E)", "Half cadence (IV → V)"],
      ],
    },
    check: {
      prompt:
        "A student sees a phrase in G major ending on D major → G major, with the soprano melody landing on B4 (the third of G major) instead of G4. Why is this ending still classified as an authentic cadence?",
      choices: [
        "Because any phrase ending with a soprano note on B4 automatically becomes a plagal cadence.",
        "Because the chord progression moves from dominant (V, D major) to tonic (I, G major), making it an imperfect authentic cadence.",
        "Because stopping on the third of the tonic chord converts the final harmony into a half cadence.",
      ],
      correct: 1,
    },
    reteach:
      "Compare cadences to punctuation at the end of sentences. A half cadence (ending on V) is a comma or question mark: your voice pauses mid-thought, and everyone expects a second clause to answer it. An authentic cadence (V → I) is a crisp period driven by the active leading tone snapping onto tonic home. A plagal cadence (IV → I) is a soft, peaceful period—famous from the final 'A-men' of traditional hymns—where home note tonic is already present inside the subdominant chord before the cadence even resolves.",
    transfer: {
      setting: "In a choir score study",
      prompt:
        "Your choir sings an 8-bar period in C major: bar 4 pauses on a sustained G major chord (with the lyrics asking 'Where will the morning lead?'), and bar 8 concludes with G7 → C major followed by a brief F → C 'Amen' tag. Which cadence sequence matches bar 4, bar 8, and the tag?",
      choices: [
        "Bar 4: Half cadence (on V); Bar 8: Authentic cadence (V7 → I); Tag: Plagal cadence (IV → I).",
        "Bar 4: Plagal cadence (IV → I); Bar 8: Half cadence (I → V); Tag: Authentic cadence (V → I).",
        "Bar 4: Authentic cadence (V → I); Bar 8: Plagal cadence (IV → I); Tag: Half cadence (IV → V).",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An analysis quiz presents three cadences in Eb major (I = Eb, IV = Ab, V = Bb): Excerpt 1 ends Ab → Bb; Excerpt 2 ends Bb7 → Eb; Excerpt 3 ends Ab → Eb. Which complete answer classifies all three accurately?",
      choices: [
        "Excerpt 1 is plagal (IV → V); Excerpt 2 is half (V7 → I); Excerpt 3 is authentic (IV → I).",
        "Excerpt 1 is authentic (IV → V); Excerpt 2 is plagal (V7 → I); Excerpt 3 is half (IV → I).",
        "Excerpt 1 is half (IV → V); Excerpt 2 is authentic (V7 → I); Excerpt 3 is plagal (IV → I).",
      ],
      correct: 2,
      rubric: {
        what: "classifying authentic (V→I), plagal (IV→I), and half (→V) cadences from score progressions and harmonic function",
        notYet:
          "Identifies chords by letter name only or confuses the dominant (V) and subdominant (IV) functions at phrase endings.",
        partly:
          "Distinguishes closed (tonic) cadences from open half cadences accurately but occasionally mixes authentic (V→I) and plagal (IV→I).",
        yes: "Accurately identifies authentic, plagal, and half cadences across multiple keys by citing final Roman-numeral motion, with live aural recognition confirmed separately by educator rubric.",
      },
    },
  },

  // 9. READ ENSEMBLE PARTS (G9 notation) — keys [1, 2, 0, 2, 1]
  "aivo.music.9.read-ensemble-parts": {
    materials:
      "24-bar ensemble sight-reading part (treble/bass/MIDI editions), STARS pre-read checklist card, pencil, and AAC rehearsal-landmark board",
    stimulus:
      "Ensemble Sight-Reading Part — Concert Suite Excerpt (24 bars):\n• [A] mm. 1–4: Key of Bb Major (2 flats: Bb, Eb) | 4/4 | Moderato (92 BPM) | mf | lyrical quarter/eighth melody.\n• mm. 5–8: 4-measure multi-measure rest (|--- 4 ---|); small cue notes printed in m. 8: 'Flute cue: D5–C5–Bb4 (beats 2–4).'\n• [B] mm. 9–16: Time signature changes to 3/4 | dynamic drops to p | legato slurs.\n• [C] mm. 17–24: Key signature changes to F Major (natural sign cancels Eb; 1 flat Bb remains) | subito f | marcato accents on beat 1.",
    teach:
      "Reading an unfamiliar ensemble part on the first pass requires scanning the entire architectural roadmap before the downbeat ever falls. Experienced ensemble players—whether on acoustic winds and strings, keyboards, adapted controllers, or digital score stations—run a structured silent preview: verify key signature and any mid-page key changes, inspect time signature shifts, locate rehearsal letters ([A], [B], [C]), count multi-measure rests with their printed cue notes, and circle sudden dynamic contrasts. Once the ensemble begins, keeping your place on the shared timeline matters far more than halting to fix a single missed note; eyes stay slightly ahead of the current beat so upcoming transitions never catch you by surprise.",
    guided: {
      prompt:
        "Before the ensemble starts reading the 24-bar Concert Suite Excerpt, you scan measure 8 (the final bar of the 4-measure rest) and notice small notes labeled 'Flute cue: D5–C5–Bb4.' How should you use those cue notes during a first reading?",
      choices: [
        "Play the printed small cue notes loudly on your own instrument so the flute section stays rhythmically aligned.",
        "Track the flute's D5–C5–Bb4 figure as a landmark confirming your upcoming entrance at [B].",
        "Skip counting measures 5–7 entirely and wait until the conductor stops the ensemble right at measure 9.",
      ],
      correct: 1,
      hint: "Small cue notes inside a multi-measure rest show what another section plays right before your own entrance.",
    },
    practice: {
      prompt:
        "Look closely at rehearsal mark [C] (measure 17) on the part. The key signature cancels E-flat with a natural sign while keeping B-flat, and the dynamic switches to subito f. What happens if a player misses that cancellation while sight-reading?",
      choices: [
        "The player will accidentally shift back into 4/4 meter even though the printed time signature stays in 3/4.",
        "The player will hold an extra four-measure multi-bar rest instead of re-entering cleanly at rehearsal mark [C].",
        "Every E in mm. 17–24 sounds E-flat instead of E-natural, clashing directly with the new F-major key.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each pre-reading scan step with the specific ensemble sight-reading hazard it prevents.",
      pairs: [
        [
          "Check measure 9 for the 4/4 → 3/4 meter change",
          "Prevents counting a fourth beat after rehearsal mark [B]",
        ],
        [
          "Inspect the natural sign cancelling Eb at rehearsal mark [C]",
          "Prevents playing stale flats after the modulation to F major",
        ],
        [
          "Track the Flute cue printed inside bar 8 of the multi-measure rest",
          "Confirms exact re-entry timing after resting four bars",
        ],
        [
          "Note rehearsal letters [A], [B], and [C] before playing",
          "Lets you jump instantly to a restart point if the director stops",
        ],
      ],
    },
    check: {
      prompt:
        "During a coordinated first reading of the 24-bar part, a student slips on an accidental in measure 11 while the rest of the ensemble continues steadily toward rehearsal mark [C]. Which recovery decision shows strong ensemble sight-reading?",
      choices: [
        "Keep moving on the shared 3/4 pulse, release the missed note, and lock onto m. 12 and [C].",
        "Stop playing, go back to measure 11 to replay the missed bar twice, and catch up by rushing measures 12–16.",
        "Close the part and rest until the piece finishes so no additional reading slips occur during the first pass.",
      ],
      correct: 0,
    },
    reteach:
      "Treat a first ensemble reading like navigating a new highway route with a convoy. Before pulling out of the lot, you check every major exit sign on the map: speed limit (tempo), lane shifts (meter change at [B]), highway split (key change at [C]), and landmarks (rehearsal letters and cue notes). Once the convoy rolls, you never slam on the brakes to re-read a billboard you passed—you keep your eyes scanning two seconds down the road so you stay aligned with every other vehicle.",
    transfer: {
      setting: "At a regional honor-band audition",
      prompt:
        "You receive 45 untimed seconds to inspect an unfamiliar 16-bar audition part in concert Eb major (3/4) that includes a 2-bar rest, a D.C. al Fine sign at bar 16, and a subito p at bar 9. Which silent scan order prepares you best?",
      choices: [
        "Focus exclusively on fingering the hardest sixteenth-note beat in bar 12 without reading the key signature or road map.",
        "Ignore the D.C. al Fine sign until reaching bar 16, because road-map loops apply only during final concert shows.",
        "Scan key (3 flats), 3/4 meter, tempo, the D.C. al Fine loop and Fine stop, plus bar 9's subito p.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "The conductor pauses the ensemble at bar 12 during a first reading of the Concert Suite Excerpt and announces, 'Let's pick up right at letter C, remember the new key and dynamic!' Which checklist confirms an ensemble member is ready for the pickup?",
      choices: [
        "Jump back to bar 9 in 4/4 meter, retain both Bb and Eb flats in the signature, and enter softly at piano.",
        "Find [C] at bar 17, keep 3/4, play E-natural (F major, 1 flat), and enter subito f marcato.",
        "Restart from measure 1 in concert Bb major and count through the four-bar rest before joining at bar 17.",
      ],
      correct: 1,
      rubric: {
        what: "previewing roadmaps, key/meter shifts, cues, and expression markings for a coordinated ensemble first reading",
        notYet:
          "Begins reading without scanning key, meter, or rehearsal landmarks, or stops moving with the group after a minor pitch slip.",
        partly:
          "Locates rehearsal marks and basic rhythms but overlooks mid-excerpt meter shifts, key cancellations, or dynamic contrasts.",
        yes: "Identifies key/meter transitions, cue notes, rehearsal landmarks, and recovery strategies accurately before and during reading, with live sight-reading execution evaluated separately by educator observation.",
      },
    },
  },

  // 10. REHEARSE AND SELECT (G9 dynamics-expression) — keys [0, 2, 1, 2, 0]
  "aivo.music.9.rehearse-and-select": {
    materials:
      "4-bar E-minor rehearsal log sheet, three-trial audio/MIDI comparison recorder, expressive parameter checklist, and AAC intent cards",
    stimulus:
      "Rehearsal Trial Matrix — 4-Bar Lyrical Phrase in E Minor (3/4):\nTarget Expressive Intent: 'Quiet determination rising to a poised resolve in bar 3, then settling thoughtfully.'\n• Trial 1 (Baseline): steady 88 BPM, uniform mf throughout, neutral detached articulation on every quarter note.\n• Trial 2 (Shaped Legato): starts mp at 84 BPM with connected legato phrasing, smooth crescendo across m. 2 into warm tenuto mf on the high E5 in m. 3, controlled taper to p in m. 4.\n• Trial 3 (Urgent Staccato): brisk 116 BPM, abrupt ff attack on beat 1 of m. 1, crisp staccato throughout with sharp accents on every downbeat.",
    teach:
      "Convincing musical interpretation rarely appears by accident on a first run-through; musicians discover it by experimenting deliberately in rehearsal. A disciplined rehearsal-and-select workflow starts with a concrete expressive intent—such as 'quiet determination' or 'playful wit'—then tests two or three contrasting readings that vary specific, controllable features like dynamic contour, articulation, and pacing. Listening back (or reviewing playback settings in notation software) lets you compare each trial objectively against your goal. Finally, writing the winning choices directly into your score turns a lucky experiment into a repeatable performance.",
    guided: {
      prompt:
        "Review the three rehearsal trials in the matrix against the stated target intent ('quiet determination rising to a poised resolve in bar 3, then settling thoughtfully'). Which trial best serves that intent and why?",
      choices: [
        "Trial 2, because its mp start, legato rise to a tenuto mf peak on E5 in bar 3, and p taper match the arc directly.",
        "Trial 1, because keeping every note uniformly mf and detached prevents any section from sounding emotional.",
        "Trial 3, because jumping immediately to ff at 116 BPM makes the phrase sound as loud and dramatic as possible.",
      ],
      correct: 0,
      hint: "Compare each trial's opening dynamic, bar 3 climax, and closing shape against the stated intent.",
    },
    practice: {
      prompt:
        "A vocalist wants to test whether articulation or dynamic contour makes a bigger difference on a nostalgic 4-bar ballad phrase. Which rehearsal design isolates musical choices most effectively?",
      choices: [
        "Change tempo, key, instrumentation, dynamics, and articulation all at once in a single take so every variable shifts together.",
        "Repeat the exact same reading three times at identical volume and articulation to prove the melody works unchanged.",
        "Hold tempo steady and compare Trial A (flat legato), Trial B (swelling legato), and Trial C (swelling detaché).",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step of the rehearse-and-select cycle to the action that makes it musically reliable.",
      pairs: [
        [
          "Define the expressive goal before playing",
          "Provides an objective standard for judging contrasting takes",
        ],
        [
          "Vary specific parameters across 2–3 recorded trials",
          "Reveals concrete alternatives in articulation, pacing, and dynamic shape",
        ],
        [
          "Review playback and name the musical difference",
          "Pinpoints exactly which phrasing choice fits the target intent",
        ],
        [
          "Mark dynamics, breath/bowings, and tenuto cues on the score",
          "Ensures the selected interpretation can be reproduced consistently",
        ],
      ],
    },
    check: {
      prompt:
        "After choosing Trial 2 in rehearsal, a guitarist cannot recreate the same expressive shape the next day because nothing was noted on the sheet music. Which follow-up step completes the rehearse-and-select process?",
      choices: [
        "Abandon Trial 2 and revert to Trial 1's flat dynamics because unshaped readings are simpler to recall.",
        "Mark 84 BPM, mp start, m. 2 hairpin, m. 3 tenuto mf, and m. 4 dim. on the score.",
        "Wait until concert night to improvise a brand-new fourth version without testing it in rehearsal first.",
      ],
      correct: 1,
    },
    reteach:
      "Think of expressive rehearsal like a photographer shooting three test frames of the same portrait with different lighting angles—flat overhead light, soft side light rising on the subject's face, and harsh high-contrast flash. Reviewing the frames side by side makes it obvious which setup serves the mood you want. Once you pick the winning setup, you write down the exact lamp positions and camera settings so you can reproduce that exact look every time.",
    transfer: {
      setting: "In a chamber trio coaching session",
      prompt:
        "Your trio disagrees on whether a lively scherzo phrase should sound 'mischievous and weightless' or 'bold and ceremonial.' How can the group resolve the artistic decision productively during rehearsal?",
      choices: [
        "Let whichever instrument projects loudest choose unilaterally without trying the rival interpretation.",
        "Compromise silently without aligning articulation so each performer keeps their own preferred style.",
        "Record one crisp p staccato run and one broad f marcato run, compare playback, and mark all parts alike.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two students document their rehearsal selection for a solo phrase targeting 'gentle suspense leading to relief.' Elena records three contrasting versions, chooses Version B, and writes 'Version B starts pp with slight tempo hesitation in m. 2 and opens into warm mp legato at m. 3—marked in pencil on my score.' Jordan writes 'I tried it once and liked it.' Whose process demonstrates mastery of rehearse-and-select?",
      choices: [
        "Elena's, because she tested contrasts, cited musical evidence, and marked her score for repeatability.",
        "Jordan's, because trusting a single first instinct prevents overthinking expressive phrasing during rehearsal.",
        "Neither student's, because performers must strictly avoid changing dynamics or pacing from a plain baseline read.",
      ],
      correct: 0,
      rubric: {
        what: "testing contrasting expressive interpretations, selecting one with musical evidence, and documenting reproducible markings",
        notYet:
          "Runs a phrase once or chooses a reading without contrasting specific musical parameters or noting how to repeat it.",
        partly:
          "Experiments with contrasting phrasing options and names a preferred take, though rationale or score annotations remain too vague to replicate.",
        yes: "Designs contrasting trials, justifies the selected reading using concrete dynamic, articulation, and pacing differences aligned to intent, and records repeatable score markings, with live execution evaluated separately by educator observation.",
      },
    },
  },

  // 11. SIGHT-SING MAJOR (G9 pitch-melody) — keys [1, 0, 2, 0, 1]
  "aivo.music.9.sight-sing-major": {
    materials:
      "major key-signature ladder (0–2 sharps/flats), treble-clef D-major and Bb-major score strips, movable-do solfège cards, and keyboard or digital pitch controller",
    stimulus:
      "Major Key Signature & Tonic Anchor Reference (Up to 2 Sharps / 2 Flats):\n• C Major (0): Do = C | Tonic triad (1–3–5) = C–E–G\n• G Major (1#: F#): Do = G | Tonic triad = G–B–D\n• D Major (2#: F#, C#): Do = D | Tonic triad = D–F#–A\n• F Major (1b: Bb): Do = F | Tonic triad = F–A–C\n• Bb Major (2b: Bb, Eb): Do = Bb | Tonic triad = Bb–D–F\n\nScore Excerpt — D Major, Treble Clef, 4/4 (Key Signature: F#, C#):\n• m. 1: D4 (q) – F#4 (q) – A4 (q) – G4 (q)   [Scale degrees: 1 – 3 – 5 – 4 | Do–Mi–Sol–Fa]\n• m. 2: F#4 (h) – E4 (q) – D4 (q)            [Scale degrees: 3 – 2 – 1 | Mi–Re–Do]\n• m. 3: A4 (q) – B4 (q) – C#5 (q) – D5 (q)   [Scale degrees: 5 – 6 – 7 – 8 | Sol–La–Ti–Do]\n• m. 4: A4 (h) – D4 (h)                      [Scale degrees: 5 – 1 | Sol–Do]",
    teach:
      "Sight-reading a new major-key melody accurately—whether by voice, pitched instrument, keyboard, or digital pitch controller—starts by establishing the tonic triad (scale degrees 1–3–5–8, or Do–Mi–Sol–Do) in your inner ear before looking at individual notes. For keys up to two sharps and two flats, two quick key-signature rules locate Do instantly: with sharps, the last sharp is Ti (7), so one half step higher is Do (F# and C# point straight to D major); with two or more flats, the second-to-last flat is Do (Bb and Eb point straight to Bb major), while one flat (Bb) is F major. Reading melody pitches as scale degrees relative to that tonic anchor turns leaps like 1–3–5 or 5–1 into familiar harmonic signposts rather than blind guesses.",
    guided: {
      prompt:
        "Inspect the Score Excerpt in D major (two sharps: F#, C#). Look at measure 3 (A4–B4–C#5–D5) and map its scale degrees and movable-do syllables.",
      choices: [
        "Scale degrees 1–2–3–4 (Do–Re–Mi–Fa), stepping smoothly up from tonic.",
        "Scale degrees 5–6–7–8 (Sol–La–Ti–Do), climbing stepwise from dominant to upper tonic.",
        "Scale degrees 4–5–6–7 (Fa–Sol–La–Ti), stopping one half step short of upper tonic.",
      ],
      correct: 1,
      hint: "In D major, D is 1 (Do); count upward from D to find where A, B, C#, and D sit in the scale.",
    },
    practice: {
      prompt:
        "A new treble-clef sight-reading melody has two flats in the key signature (Bb and Eb) and begins on the notes Bb4 – D5 – F5 – Eb5 – D5. Which key and scale-degree sequence are you reading?",
      choices: [
        "Bb major; scale degrees 1 – 3 – 5 – 4 – 3 (Do – Mi – Sol – Fa – Mi).",
        "Eb major; scale degrees 5 – 7 – 2 – 1 – 7 (Sol – Ti – Re – Do – Ti).",
        "F major; scale degrees 4 – 6 – 1 – 7 – 6 (Fa – La – Do – Ti – La).",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each key signature (up to two sharps or flats) to its major tonic (Do) and tonic triad (1–3–5).",
      pairs: [
        ["One sharp (F#)", "G major — triad G–B–D"],
        ["Two sharps (F#, C#)", "D major — triad D–F#–A"],
        ["One flat (Bb)", "F major — triad F–A–C"],
        ["Two flats (Bb, Eb)", "Bb major — triad Bb–D–F"],
      ],
    },
    check: {
      prompt:
        "In measure 4 of the D-major excerpt, the melody leaps down from A4 (half note) to D4 (half note). Which interval and scale-degree anchor help a sight-reader land accurately on D4?",
      choices: [
        "A descending minor third from scale degree 3 (Mi) down to 1 (Do).",
        "A descending perfect fourth from scale degree 4 (Fa) down to 1 (Do).",
        "A descending perfect fifth from scale degree 5 (Sol) down to tonic 1 (Do).",
      ],
      correct: 2,
    },
    reteach:
      "Think of a major key as a house with three sturdy load-bearing pillars: Do (1), Mi (3), and Sol (5). Before reading a single beat, find Do from the key signature and hum, tap, or play the tonic triad (1–3–5–3–1) to set the room's floor and ceiling. Every other pitch in a diatonic melody sits just one step away from one of those three pillars: Re sits between Do and Mi, Fa leans right onto Mi, La sits just above Sol, and Ti pulls upward straight into high Do.",
    transfer: {
      setting: "In a choir or band placement preview",
      prompt:
        "You are given an unfamiliar 4-bar melody in F major (one flat: Bb) whose opening leaps from C4 (beat 4 pickup) up to F4 (bar 1 beat 1), then steps G4–A4–Bb4–A4. How should you anchor the opening pickup before beginning?",
      choices: [
        "Establish F as Do (1), locate C4 as low Sol (5) a perfect fourth below tonic, then step up Do–Re–Mi–Fa–Mi with Bb as Fa.",
        "Treat C4 as Do (1) because it is the very first printed note in the melody, then ignore the B-flat in the key signature.",
        "Start on B-flat as Do (1) because one flat in a key signature always makes the flatted note tonic.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer prepares to sight-read a melody in G major (1 sharp: F#) containing G4–B4–D5 | C5–B4–A4–F#4 | G4. Which pre-reading annotation demonstrates reliable major-key sight-reading preparation?",
      choices: [
        "Labeling G4 as 5 (Sol) and playing F-natural in bar 2 because no sharp sits directly beside the notehead.",
        "Anchoring G–B–D as 1–3–5, stepping down 4–3–2, and remembering F#4 as leading tone 7→1.",
        "Reading every pitch solely as 'up' or 'down' without identifying tonic triad leaps or key accidentals.",
      ],
      correct: 1,
      rubric: {
        what: "identifying major key signatures up to 2 sharps/flats and mapping scale-degree/solfège anchors for sight-reading",
        notYet:
          "Guesses pitch direction without identifying tonic from the key signature or applying sharps/flats printed in the signature.",
        partly:
          "Identifies tonic and stepwise scale motion accurately but misreads tonic-triad leaps or forgets key-signature accidentals on degree 4 or 7.",
        yes: "Accurately identifies major key signatures up to two sharps/flats, anchors tonic triad degrees (1–3–5), and maps diatonic steps and leaps accurately, with live vocal or instrumental sight-reading evaluated separately by educator observation.",
      },
    },
  },

  // 12. SWING VERSUS STRAIGHT (G9 rhythm-meter) — keys [2, 1, 0, 1, 2]
  "aivo.music.9.swing-versus-straight": {
    materials:
      "subdivision grid comparing 2-part vs. 3-part beats, 4/4 rhythm strip, audio/MIDI feel-comparison player, and AAC groove-feel cards",
    stimulus:
      "Written Rhythm Figure (4/4): Four beamed eighth notes (beats 1–2) + quarter note (beat 3) + quarter rest (beat 4).\nThree Groove Realizations of the Exact Same Notation:\n1. Straight Feel (Equal 2-part split: 50% / 50%): each beat divides into two equal halves ('1-& 2-&'); even articulation; standard in classical, marching, funk, and pop/rock.\n2. Jazz Swing Feel (Triplet-derived uneven 'long–short' ≈ 2:1 at medium tempo): first eighth occupies triplet parts 1–2, second eighth lands on triplet part 3 ('1 - a 2 - a'); light ride-cymbal flow with subtle offbeat ('&') lift and backbeat on beats 2 & 4. Rooted in African American jazz traditions (e.g., Mary Lou Williams, Count Basie, Duke Ellington).\n3. Blues / R&B Shuffle Feel (Heavy continuous triplet 1 & 3 groove): crisp long–short triplet pairs driven emphatically on EVERY beat by bass, guitar, and snare/hi-hat. Rooted in African American blues and early R&B traditions (e.g., Muddy Waters, Big Mama Thornton).",
    teach:
      "One printed measure of beamed eighth notes can sound completely different depending on its stylistic groove feel. In straight feel, every beat splits cleanly in half (50/50), producing crisp symmetry suited to classical, funk, and straight-ahead rock. In jazz swing—developed by African American jazz innovators such as Mary Lou Williams, Count Basie, and Duke Ellington—those same written eighths shift into a relaxed triplet-based long–short ratio (about 2:1 at medium tempo), buoyed by a light ride pulse and subtle emphasis on the upbeats and beats 2 and 4. A blues or R&B shuffle also uses the triplet long–short subdivision (parts 1 and 3), yet it differs from light jazz swing by anchoring a heavy, driving push on every single beat.",
    guided: {
      prompt:
        "Examine the Subdivision Comparison in the stimulus. How do jazz swing and straight feel differ when realizing four written eighth notes across beats 1 and 2?",
      choices: [
        "Straight feel plays only three notes across two beats, whereas swing inserts an extra rest after beat 1.",
        "Jazz swing increases the quarter-note tempo by 50 percent, whereas straight feel keeps the pulse slower.",
        "Straight splits beats evenly (50/50), while medium swing uses an uneven ~2:1 triplet lilt with upbeat lift.",
      ],
      correct: 2,
      hint: "Look at how each beat's internal subdivision changes while the steady quarter-note pulse stays intact.",
    },
    practice: {
      prompt:
        "Both medium jazz swing and a blues shuffle rely on a triplet long–short subdivision (triplet parts 1 and 3). Which audible groove cue distinguishes a blues shuffle from a light jazz swing ride feel?",
      choices: [
        "A blues shuffle switches every odd measure into 3/4 time so the ensemble drops beat 4 consistently.",
        "A shuffle drives heavy long–short weight on every beat, whereas swing floats lightly with upbeat lift.",
        "A blues shuffle subdivides every quarter beat into four even sixteenth notes rather than triplet parts.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each groove description or DAW swing-quantize setting to its corresponding rhythmic feel.",
      pairs: [
        [
          "Equal 50/50 eighth-note spacing on a 2-part beat grid",
          "Straight feel",
        ],
        [
          "Triplet long–short (~66% swing) with light offbeat lift and ride pulse",
          "Jazz swing feel",
        ],
        [
          "Continuous heavy triplet 1–3 pulse hammered evenly across all four beats",
          "Blues / R&B shuffle feel",
        ],
        [
          "Very brisk jazz tempo where the long–short ratio narrows slightly while keeping upbeat articulation",
          "Up-tempo jazz swing",
        ],
      ],
    },
    check: {
      prompt:
        "A rhythm section plays a fast Bebop jazz chart at 240 BPM and notices that forcing an exaggerated 2:1 triplet ratio sounds sluggish and clunky. How does authentic jazz swing adjust at brisk tempos?",
      choices: [
        "The long–short ratio narrows closer to even eighths while keeping light upbeat articulation.",
        "Musicians convert the chart into a heavy blues shuffle on every beat to slow the groove down.",
        "Musicians omit written eighth notes completely because jazz swing only works below 100 BPM.",
      ],
      correct: 0,
    },
    reteach:
      "Think of walking along a flat sidewalk versus skipping lightly versus striding with a heavy train chug. Straight eighths are an even left-right march: every step takes identical space ('1-&-2-&'). Medium jazz swing is a buoyant, relaxed lilt ('1-uh-2-uh') where the short upbeat leans smoothly forward into the next beat, propelled by a gentle pulse on beats 2 and 4. A blues shuffle shares that same 'long–short' triplet clock, yet every single beat stomps steadily like a locomotive ('CHUG-a CHUG-a CHUG-a CHUG-a').",
    transfer: {
      setting: "In a DAW drum-programming lab",
      prompt:
        "You program an 8-bar pop-rock verse using rigid 50% straight quantization, then need a 12-bar Chicago blues turnaround that captures an authentic shuffle groove without rewriting the MIDI chart. Which DAW adjustment works best?",
      choices: [
        "Keep 50% straight quantization throughout and simply raise the master drum-bus fader by 6 dB.",
        "Set the eighth-note grid to triplet 1-and-3 (~66% swing) and weight all four beats heavily.",
        "Switch the project meter to 5/4 while leaving every hi-hat hit locked onto an even half-beat grid.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a listening log check, a student hears three tracks playing the same four-eighth + quarter figure: Track X has crisp equal halves (1-&-2-&); Track Y has a buoyant ride cymbal with light long–short upbeat accents; Track Z has an insistent guitar-and-drum triplet chug heavy on all four beats. Which classification identifies X, Y, and Z accurately?",
      choices: [
        "Track X = Jazz swing; Track Y = Blues shuffle; Track Z = Straight feel.",
        "Track X = Blues shuffle; Track Y = Straight feel; Track Z = Jazz swing.",
        "Track X = Straight feel; Track Y = Jazz swing; Track Z = Blues shuffle.",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing straight, jazz swing, and blues shuffle feels by beat subdivision, articulation, and groove weight",
        notYet:
          "Treats all written eighth-note passages as identical or confuses swing/shuffle with tempo changes rather than subdivision.",
        partly:
          "Separates straight feel from uneven triplet feels accurately but does not distinguish light upbeat jazz swing from heavy all-beat shuffle.",
        yes: "Accurately distinguishes straight, jazz swing, and shuffle feels by citing subdivision ratios, articulation, and rhythmic weight, with live rhythmic realization verified separately by educator observation.",
      },
    },
  },

  // 13. TERNARY FORM DUO (G9 composition) — keys [0, 1, 0, 2, 1]
  "aivo.music.9.ternary-form-duo": {
    materials:
      "2-staff chamber duet template (24 bars), instrument range chart, notation software with score playback, and AAC form-planning cards",
    stimulus:
      "Ternary Form (A – B – A') Duet Blueprint — Flute & Cello (24 bars, 4/4):\n• Section A (mm. 1–8): C major, mf, Flute carries a lyrical stepwise 8-bar theme (G4–E5) while Cello plays steady quarter-note bass roots & fifths (C3–G3); closes on an Authentic Cadence (G → C) in m. 8.\n• Section B (mm. 9–16): Contrasts on THREE dimensions — Key/Mode shifts to relative A minor; Texture/Role swaps so Cello leads a syncopated staccato melody while Flute plays crisp offbeat chords; closes on an open Half Cadence (E major, V of A minor) in m. 16.\n• Section A' (mm. 17–24): Returns to C major and restates the recognizable opening A melody—now shared via role-swap in mm. 17–20 (Cello takes the tune in tenor range C4–G4 while Flute adds light counter-arpeggios) before reuniting in mm. 21–24 for a firm C-major Authentic Cadence.",
    teach:
      "Ternary form (A–B–A or A–B–A') is one of the most satisfying blueprints for chamber composition because it balances departure with homecoming. Writing a complete ternary duet for two performers requires coordinating both horizontal form and vertical alignment. Section A establishes a memorable melody, tonal center, and texture; Section B creates clear, purposeful contrast by changing at least two musical elements—such as shifting to the relative minor, altering articulation and rhythm, or swapping who leads the melody. When Section A returns (verbatim or thoughtfully varied as A'), listeners immediately recognize home, while every measure across both staves must sum to identical beat totals inside comfortable, playable instrument ranges.",
    guided: {
      prompt:
        "Inspect Section B (measures 9–16) of the Flute & Cello Duet Blueprint. Why does ending measure 16 on an open Half Cadence (E major, V of A minor) strengthen the ternary structure?",
      choices: [
        "It builds harmonic expectancy so the C-major return of Theme A in measure 17 feels fresh and settled.",
        "It closes the composition permanently at measure 16 so the composer never needs to write a third section.",
        "It erases all contrast between Section A and Section B by locking both sections onto the same closing chord.",
      ],
      correct: 0,
      hint: "Think about what an unfinished pause at the end of a middle section makes a listener anticipate next.",
    },
    practice: {
      prompt:
        "In Section A' (measures 17–20), the composer gives the opening A melody to the cello while the flute weaves light counter-arpeggios above it. Why does this variation still qualify as a genuine ternary return?",
      choices: [
        "Because any eight-bar section written at the end of a duet automatically counts as Section A regardless of its melody.",
        "Because home key C major and the recognizable opening tune return intact despite varied roles.",
        "Because swapping roles between two instruments erases the original melody and creates a brand-new Section C.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each duet design decision to the compositional requirement of a playable ABA score it fulfills.",
      pairs: [
        [
          "Shifting from legato C major in A to syncopated A minor in B",
          "Creates clear multi-dimensional contrast in the middle section",
        ],
        [
          "Ensuring both Flute and Cello bars total exactly 4 beats in every measure",
          "Maintains vertical score alignment between performers",
        ],
        [
          "Keeping Flute within G4–E5 and Cello within C3–G4",
          "Respects comfortable playable instrument ranges",
        ],
        [
          "Restating the C-major opening theme at m. 17 after the m. 16 half cadence",
          "Delivers an unmistakable ternary homecoming",
        ],
      ],
    },
    check: {
      prompt:
        "While proofing a peer's 24-bar ternary duet in 3/4 time for clarinet and violin, you notice measure 11 gives the violin three quarter notes (3 beats) while giving the clarinet a half note and two quarter notes (4 beats). What problem does this score error cause?",
      choices: [
        "It breaks vertical barline alignment, throwing both players one beat out of sync from m. 12 on.",
        "It strengthens Section B's contrast by turning the mismatched clarinet bar into a clean key modulation.",
        "It makes the clarinet part easier to sight-read by inserting an extra breathing beat automatically.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a ternary duet as a round-trip scenic walk shared by two friends. During Leg A (bars 1–8), you establish the home neighborhood and steady pace. During Leg B (bars 9–16), you turn down a contrasting side street—different mood, different rhythm, maybe the other friend takes the lead—so the walk feels genuinely varied. On Leg A' (bars 17–24), you step back onto the home street; even if you notice a fresh detail along the way (a varied accompaniment or swapped melody), everyone recognizes immediately that you have returned home together, step for aligned step.",
    transfer: {
      setting: "In a studio composition showcase",
      prompt:
        "You are composing an ABA duet for alto saxophone and marimba (or two digital MIDI tracks) in G major. Section A (8 bars) is a calm lyrical waltz in 3/4. Which plan builds the strongest contrasting Section B before the return of A?",
      choices: [
        "Repeat Section A unchanged with identical rhythms, dynamics, and chord roots, changing only the title label to 'B.'",
        "Mute the marimba completely for eight bars and change the tempo every single beat so neither player shares a pulse.",
        "Shift to E minor staccato with marimba leading a syncopated tune, ending on a half cadence before A returns.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect two student ternary-duet drafts (each 24 bars, 4/4, violin + cello): Draft 1 uses C major legato in mm.1–8, contrasts with A minor staccato role-swap in mm.9–16, returns to C major's opening theme in mm.17–24, and keeps all bars aligned in comfortable ranges; Draft 2 writes three completely different tunes (A–B–C) with no return. Which evaluation is accurate?",
      choices: [
        "Draft 2 achieves ternary form because every three-section composition qualifies as ABA regardless of whether material returns.",
        "Draft 1 meets ternary standards via aligned playable parts, multi-feature B contrast, and clear A return.",
        "Neither draft works because a ternary duet must never swap melodic roles between the two performers during any section.",
      ],
      correct: 1,
      rubric: {
        what: "composing an aligned, playable two-part ternary (ABA/ABA') duet with clear middle contrast and recognizable return",
        notYet:
          "Writes three unrelated sections without a return, omits contrast in Section B, or leaves bars vertically misaligned across parts.",
        partly:
          "Establishes a clear ABA outline and playable parts, though Section B contrasts only minimally or a few measures misalign metrically.",
        yes: "Designs a vertically aligned, comfortably ranged two-part ABA or ABA' duet featuring clear multi-feature contrast in B and an unmistakable return to A, with complete original notated score verified separately by educator rubric.",
      },
    },
  },

  // =========================================================================
  // GRADE 10 — 13 SKILLS (65 keyed tasks: 0 -> 22, 1 -> 21, 2 -> 22)
  // =========================================================================

  // 14. ANALYZE MEDIA SCORING (G10 listening) — keys [1, 0, 2, 1, 2]
  "aivo.music.10.analyze-media-scoring": {
    materials:
      "timestamped film/game cue sheet, storyboard frame cards, DAW video-sync timeline (captioned), and AAC scoring-device cards",
    stimulus:
      "Film Scene Cue Sheet — 'Platform at Dusk' (30-second sequence, non-diegetic orchestral score + ambient station sound):\n• 0:00–0:09 (Wide shot: lone traveler enters empty train platform): low C2 cello pedal (pp) beneath sparse high piano tones (G5–F#5, minor 2nd dissonance) — creates eerie isolation.\n• 0:10–0:18 (Close-up: traveler spots an unclaimed vintage suitcase): dry muted marimba ostinato enters in 5/4 (uneven pulse) with rising string crescendo (pp → mf) — builds nervous anticipation.\n• 0:19–0:21 (Traveler's hand touches the brass latch): HARD CUT TO 2 SECONDS OF TOTAL SILENCE (tacet) — strips away sonic safety and focuses total attention on the reveal.\n• 0:22–0:30 (Suitcase opens to reveal a glowing family photo album): warm F-major French horn & string leitmotif swells smoothly (mp → mf, legato) — resolves dread into tender recognition.",
    teach:
      "Film, television, and video-game composers shape how audiences interpret every frame using deliberate musical cues—and sometimes deliberate silence. Rather than merely decorating visuals, scoring directs emotional subtext through harmonic color, timbre, rhythmic ostinatos, recurring character leitmotifs, and the boundary between diegetic music (heard inside the story world, like a cafe radio) and non-diegetic music (heard only by the audience). Just as striking is a sudden tacet—cutting all music right before a pivotal action so the silence itself magnifies suspense. Analyzing a scene rigorously means citing the exact timestamp, naming the concrete sonic event, and explaining how it steers or even contradicts the visual meaning.",
    guided: {
      prompt:
        "Inspect the 'Platform at Dusk' Cue Sheet at 0:19–0:21, right as the traveler's hand touches the suitcase latch. Why does the composer cut the crescendoing marimba and strings to two full seconds of silence?",
      choices: [
        "Because the musicians ran out of measures in the 5/4 ostinato and needed extra time to retune before F major.",
        "Because pulling the floor of sound away right before the latch opens heightens suspense and spotlights the reveal.",
        "Because film scenes cannot transition from a dissonant ostinato to a major-key leitmotif without a blank track.",
      ],
      correct: 1,
      hint: "Think about what happens to a viewer's anticipation when a rising crescendo abruptly vanishes at the moment of action.",
    },
    practice: {
      prompt:
        "In the same 30-second scene, suppose an alternate cue replaced the warm F-major horn theme at 0:22–0:30 with a slow, hollow bass-clarinet solo playing jagged minor seconds over a low timpani roll. How would that single musical substitution alter the scene's meaning?",
      choices: [
        "It would reframe the glowing photo album from tender homecoming into an ominous clue or unsettling memory.",
        "It would leave the scene's emotional meaning completely unchanged because audiences rely solely on visual lighting.",
        "It would transform the non-diegetic underscore into diegetic music playing from inside the suitcase itself.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each media-scoring technique to its concrete narrative function in a film or game scene.",
      pairs: [
        [
          "Recurring four-note brass theme returning whenever a specific mentor appears",
          "Leitmotif linking character identity across scenes",
        ],
        [
          "Muted 5/4 marimba ostinato pulsing under a quiet search sequence",
          "Rhythmic tension driving uneasy forward momentum",
        ],
        [
          "Pop song playing visibly from a car stereo inside the character's world",
          "Diegetic music grounding realism in the scene",
        ],
        [
          "Bright cheerful lullaby underscoring a tense, shadowed corridor (contrapuntal scoring)",
          "Ironic contrast intensifying psychological unease",
        ],
      ],
    },
    check: {
      prompt:
        "During a game-design critique, a student notes that a stealth level plays a steady ticking woodblock loop at 0:00–0:45, then layers low brass stabs only when a guard enters the hallway. Which analytical statement cites specific scoring mechanics accurately?",
      choices: [
        "The stealth music succeeds primarily because it maintains intense maximum volume throughout every second of gameplay.",
        "The brass stabs prove the level depends strictly on diegetic hallway effects rather than composed musical cues.",
        "The ticking ostinato sustains baseline tension while added low brass signals immediate danger.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine watching the exact same 15-second clip of a person walking down an empty hallway three times with three different soundtracks: first with a playful plucked pizzicato bounce, second with a sparse dissonant drone and sudden silence, and third with a soaring legato string melody. Not a single pixel on screen changed, yet the viewer reads the scene as comedy, thriller, or heartfelt reunion. When you analyze media scoring, tie every claim to a timestamp, name the exact instrument, harmony, rhythm, or silence, and show how that sound bends the viewer's interpretation.",
    transfer: {
      setting: "In a documentary post-production edit",
      prompt:
        "An editor cuts a documentary segment about a neighborhood bakery reopening after a storm. At 1:12, the owner unlocks the front door; the current track blasts heavy electronic trailer percussion. Which scoring revision aligns better with grounded warmth and community resilience?",
      choices: [
        "Raise the electronic trailer percussion by 6 dB so unlocking the bakery door feels like an action climax.",
        "Bring in quiet acoustic guitar and cello gently right after the natural door chime at 1:12.",
        "Keep the heavy percussion loop pulsing continuously beneath the owner's interview without any dip.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two student analyses of 'Platform at Dusk': Analysis 1 says 'The music was spooky at first and happier later.' Analysis 2 cites the pp C2 pedal and G5–F#5 minor-2nd piano at 0:00–0:09 for isolation, the 5/4 marimba ostinato at 0:10–0:18 for rising unease, the 2-second tacet at 0:19–0:21 for suspended reveal, and the F-major horn swell at 0:22–0:30 for resolution. Why is Analysis 2 stronger?",
      choices: [
        "Because it writes longer paragraphs while deliberately omitting any reference to visual camera shots.",
        "Because it assumes every minor-key passage feels frightening and every major horn passage feels cheerful.",
        "Because it ties exact timestamps, sonic cues, and silence directly to shifts in narrative meaning.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how specific musical cues and silence alter meaning in a film or game scene with timestamped evidence",
        notYet:
          "Describes mood generally ('spooky,' 'happy') without citing specific timestamps, instrumentation, harmonic devices, or silence.",
        partly:
          "Cites one or two audible instruments or volume shifts but does not explain how silence or contrasting cues reshape visual meaning.",
        yes: "Connects specific timestamped cues—timbre, harmony, ostinato, leitmotif, diegetic/non-diegetic framing, and silence—directly to shifts in scene meaning, with live media-analysis discussion confirmed by educator rubric.",
      },
    },
  },

  // 15. ARRANGE FOR ENSEMBLE (G10 composition) — keys [0, 2, 1, 0, 1]
  "aivo.music.10.arrange-for-ensemble": {
    materials:
      "3-stave chamber score template, instrument range & transposition chart, notation software with score playback, and AAC voicing-role cards",
    stimulus:
      "3-Part Chamber Arrangement Chart — Adapting an 8-Bar Folk Tune in Concert F Major (4/4, range F4–F5):\n• Part 1 (Flute / Violin — Melody): comfortable range G4–E6; carries main tune cleanly in upper register (F4–F5 sits nicely in middle-upper range).\n• Part 2 (Bb Clarinet — Countermelody / Inner Harmony): practical written range E3–C6; Bb transposition rule: SOUNDS a major 2nd LOWER than written → must WRITE a major 2nd HIGHER than concert pitch! (Concert F major [1 flat Bb] → Written G major [1 sharp F#]; concert F4 → written G4).\n• Part 3 (Cello / Bass — Harmonic Foundation): bass clef range C2–G4; supplies chord roots & fifths (F2–C3–Bb2–C3) on strong beats.\n• Voicing Balance Rule: give Part 2 complementary rhythm (moving gently when Part 1 sustains long notes) and avoid voice crossings that bury the melody.",
    teach:
      "Arranging an existing melody for three or more instruments or voices means translating one single line into a rich, playable miniature ecosystem where every player has a clear role. A reliable three-part texture assigns foreground melody to one voice, foundational chord roots and bass motion to the lowest voice, and inner harmony or rhythmic countermelody to the middle voice. Arrangers must verify three technical realities on every staff: comfortable practical ranges (avoiding extreme strains), accurate transposition for transposing instruments such as Bb clarinet (written a major second above concert pitch, adding two sharps to the concert key signature), and complementary rhythmic spacing so parts converse rather than collide.",
    guided: {
      prompt:
        "Check the Bb Clarinet transposition rule on the Arrangement Chart. You want the Bb clarinet to sound concert pitch A4 (the third of the F-major triad) during measure 1. What written note and written key signature belong on the clarinet's individual part?",
      choices: [
        "Written B4 in G major (one sharp: F#), raised a major second above concert pitch.",
        "Written G4 in Eb major (three flats: Bb, Eb, Ab), lowered a major second below concert.",
        "Written A4 in concert F major (one flat: Bb), since Bb clarinets read at concert pitch.",
      ],
      correct: 0,
      hint: "Because a Bb instrument sounds a major 2nd lower than written, raise both the concert pitch and the concert key signature up by one whole step.",
    },
    practice: {
      prompt:
        "In measures 3–4 of your 3-part arrangement, the Flute sustains a dotted half note on C5 while the Cello holds a half note on F2. How can you write Part 2 (Clarinet) to strengthen the arrangement without muddying the melody?",
      choices: [
        "Double the Cello's low F2 in the clarinet's bottom register so both voices crowd the bass foundation.",
        "Assign the clarinet continuous multi-measure rests throughout the entire piece so the flute stands alone.",
        "Add a gentle middle-register countermelody (G4–A4–B4–A4) moving beneath the flute's held note.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each arrangement voice or technical check to its primary musical role in a 3-part ensemble score.",
      pairs: [
        [
          "Flute carrying the concert F4–F5 tune in an uncluttered upper register",
          "Foreground melodic clarity",
        ],
        [
          "Bb clarinet written in G major (one whole step above concert F major)",
          "Accurate instrument transposition",
        ],
        [
          "Cello moving F2 → Bb2 → C3 → F2 on beats 1 and 3",
          "Harmonic root foundation",
        ],
        [
          "Inner voice answering with eighth-note motion only during melody half notes",
          "Complementary rhythmic spacing",
        ],
      ],
    },
    check: {
      prompt:
        "A student arranges a gentle vocal round in C major for Flute, Alto Saxophone (in Eb), and Bass Guitar, writing the Flute line down to A3 and placing the Bass Guitar on E4 right on top of the Alto Saxophone. What two arrangement problems appear in this score?",
      choices: [
        "C major cannot be arranged for woodwinds and strings together, and bass guitar is strictly a melody-only instrument.",
        "A3 falls below standard flute range (C4), and E4 crowds the inner voice instead of anchoring the bass.",
        "Flutes sound a major second lower than written, and bass guitars must always double the soprano melody in unison.",
      ],
      correct: 1,
    },
    reteach:
      "Think of arranging a melody for three players like designing a three-story townhouse where each resident needs comfortable ceiling height and clear furniture space. The top floor holds the main melody cleanly in view; the ground floor anchors the structure with sturdy bass chord roots; and the middle floor adds warm inner harmony and conversational fills whenever the top floor pauses on a long note. Checking each instrument's comfortable range and transposition before printing parts guarantees every player's room fits them naturally.",
    transfer: {
      setting: "For a school chamber recital",
      prompt:
        "Your trio (Violin, Viola in alto clef, Cello—or three digital synth voices) wants to arrange a traditional Korean pentatonic folk tune ('Arirang' in concert G major, 3/4) for three parts. Which blueprint preserves the tune's lyrical character while giving all three players engaging, playable parts?",
      choices: [
        "Let Violin lead Verse 1 while Viola weaves inner rhythm and Cello anchors roots, swapping melody in Verse 2.",
        "Keep Violin on unison melody with Viola and Cello duplicating identical notes one octave apart throughout the piece.",
        "Transpose the Cello above the Violin's range for the whole piece while stacking dense chromatic clusters on each beat.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review a 10th-grade student's 3-part score (Flute, Bb Clarinet, Cello) arranged in concert F major: Flute plays F4–F5; Bb Clarinet is written in G major (concert notes raised M2) with complementary countermelody inside written F4–D5; Cello plays bass-clef chord roots F2–C3; every measure totals 4 beats across all staves. Which evaluation is accurate?",
      choices: [
        "The Bb Clarinet part is transposed backward because Bb instruments must be written a major second lower than concert pitch.",
        "The arrangement meets every standard: valid transposition, playable ranges, clear roles, and aligned bars.",
        "The Cello part sits outside playable bass-clef range and must move up two octaves into treble clef to support Flute.",
      ],
      correct: 1,
      rubric: {
        what: "arranging an existing melody for three or more parts with playable ranges, accurate transposition, clear roles, and aligned notation",
        notYet:
          "Writes out-of-range notes, leaves transposing parts at untransposed concert pitch, or stacks all three lines into muddy unison/crossing.",
        partly:
          "Creates three vertically aligned staves with an audible melody and bass line, though transposition or complementary inner-voice rhythm needs refinement.",
        yes: "Produces a balanced, aligned three-part arrangement respecting practical ranges, accurate transpositions, and complementary harmonic/melodic roles, with complete notated score and ensemble playback verified separately by educator rubric.",
      },
    },
  },

  // 16. CHANGING METER PASSAGES (G10 rhythm-meter) — keys [2, 1, 0, 2, 0]
  "aivo.music.10.changing-meter-passages": {
    materials:
      "mixed-meter subdivision grid (3/4, 7/8, 4/4), eighth-note pulse click track, conductor pattern diagram, and tactile/visual beat-grouping strip",
    stimulus:
      "Mixed-Meter Score Strip (Metric Equivalence: ♪ = ♪ constant throughout at eighth note = 192 BPM):\n• m. 1 [3/4]: 6 eighth notes grouped 2 + 2 + 2   ('1-& | 2-& | 3-&' → three equal duple beats)\n• m. 2 [7/8]: 7 eighth notes grouped 2 + 2 + 3   ('1-2 | 1-2 | 1-2-3' → short–short–LONG macro-beats)\n• m. 3 [4/4]: 8 eighth notes grouped 2 + 2 + 2 + 2 ('1-& | 2-& | 3-& | 4-&' → four equal duple beats)\n• m. 4 [7/8]: 7 eighth notes grouped 3 + 2 + 2   ('1-2-3 | 1-2 | 1-2' → LONG–short–short macro-beats)\n• Total eighth notes across mm. 1–4 = 6 + 7 + 8 + 7 = 28 constant eighth notes.\nCultural Note: Asymmetric 7/8 groupings anchor traditional Balkan dance forms (Bulgarian rachenitsa = 2+2+3; Greek kalamatianos = 3+2+2) as well as 20th-century scores by Béla Bartók and Igor Stravinsky.",
    teach:
      "Changing smoothly among 3/4, 7/8, and 4/4 without losing your footing depends on locking onto the smallest shared rhythmic brick: the constant eighth-note subdivision (marked ♪ = ♪ above the barline). In simple meters like 3/4 and 4/4, every quarter-note beat contains two eighth notes (2+2+2 or 2+2+2+2). In an asymmetric meter like 7/8—central to Bulgarian rachenitsa (2+2+3) and Greek kalamatianos (3+2+2) folk dances as well as modern orchestral and fusion repertoire—those same steady eighth notes regroup into two short beats (2 eighths each) and one long beat (3 eighths). Keeping the eighth-note clock mathematically unchanging while feeling the macro-beat beams (short vs. long) lets an entire ensemble glide across barlines cleanly.",
    guided: {
      prompt:
        "Inspect the Mixed-Meter Score Strip above where ♪ = ♪ stays constant across measures 1 through 4. How many total eighth-note pulses fill measures 1–4 combined, and how do measures 2 and 4 differ internally?",
      choices: [
        "24 total eighth notes; measures 2 and 4 are identical because every 7/8 bar must group strictly as 4+3.",
        "32 total eighth notes; measures 2 and 4 stretch the eighth note slower so each bar matches the duration of 4/4.",
        "28 eighths total (6+7+8+7); m. 2 groups 7/8 as 2+2+3 (short–short–long) while m. 4 groups 3+2+2.",
      ],
      correct: 2,
      hint: "Add the eighth-note counts for 3/4 (6), 7/8 (7), 4/4 (8), and 7/8 (7), then inspect the beaming brackets in m. 2 versus m. 4.",
    },
    practice: {
      prompt:
        "During rehearsal of the transition from m. 1 (3/4) into m. 2 (7/8, 2+2+3), a player tries to squeeze all seven eighth notes of m. 2 into the same clock time as six eighth notes, causing the pulse to speed up sharply. Which mental anchor corrects this habit?",
      choices: [
        "Count only broad downbeats once per measure and ignore eighth-note subdivisions until 4/4 returns.",
        "Hold the eighth note strictly equal (♪ = ♪) so beat 3 of 7/8 lasts three eighths instead of two.",
        "Insert a silent eighth-note rest after m. 2 so 7/8 converts cleanly into an even 4/4 measure.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each meter and beaming pattern (with ♪ = ♪ constant) to its exact eighth-note total and macro-beat feel.",
      pairs: [
        ["3/4 beamed 2 + 2 + 2", "6 eighths: three even duple beats"],
        ["7/8 beamed 2 + 2 + 3 (rachenitsa feel)", "7 eighths: short – short – long"],
        ["7/8 beamed 3 + 2 + 2 (kalamatianos feel)", "7 eighths: long – short – short"],
        ["4/4 beamed 2 + 2 + 2 + 2", "8 eighths: four even duple beats"],
      ],
    },
    check: {
      prompt:
        "A composer writes a 7/8 measure beamed 3+2+2 using a dotted quarter note, a quarter note, and two beamed eighth notes. Does this measure contain the exact required duration for 7/8?",
      choices: [
        "Yes: dotted quarter (3) + quarter (2) + two eighths (2) equals 7 eighths grouped 3+2+2.",
        "No: a dotted quarter note occupies four eighth notes, giving the bar 8 eighths instead of 7.",
        "No: quarter notes cannot legally appear inside any asymmetric meter whose bottom number is 8.",
      ],
      correct: 0,
    },
    reteach:
      "Picture laying down identical square tiles (eighth notes) along a hallway at a completely steady rhythm. Every tile is the exact same width—you never shrink or stretch a tile when the meter changes! All the time signature does is change how many tiles you group inside each carpet mat: 3/4 lays mats of 2-2-2 (6 tiles), 7/8 lays mats of 2-2-3 or 3-2-2 (7 tiles), and 4/4 lays mats of 2-2-2-2 (8 tiles). Tap or track those constant tiles continuously (or use a visual 8th-note grid), and mixed-meter barlines become effortless landmarks instead of stumbling blocks.",
    transfer: {
      setting: "In a progressive-rock band rehearsal",
      prompt:
        "Your band's bridge cycles continuously through a 3-bar pattern at constant eighth note (♪ = ♪): 4/4 → 7/8 (2+2+3) → 3/4. To program a drummer/DAW visual click track that supports every musician (including players following visual LED cues), how should you set the accented macro-beats?",
      choices: [
        "Accent every single eighth note identically with no barline marker so players memorize all 21 eighths by ear.",
        "Lock the visual click to 4/4 across all three measures and ask the bass player to stretch the 7/8 bar freely.",
        "Keep a steady eighth-note grid and accent 1-3-5-7 (4/4), 1-3-5 (7/8, 2+2+3), and 1-3-5 (3/4).",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect a percussionist's rehearsal markings for the 4-bar Mixed-Meter Strip (3/4 | 7/8 [2+2+3] | 4/4 | 7/8 [3+2+2]): they pencil '♪=♪' at the top, draw triangles over each 3-eighth group and dashes over each 2-eighth group, and check that bar sums equal 6, 7, 8, and 7 eighths. Why is this preparation strategy effective?",
      choices: [
        "It locks in a constant eighth-note pulse while highlighting every short (2) and long (3) macro-beat visually.",
        "It replaces the printed time signatures with steady 4/4 counting so the player never has to track asymmetric bars.",
        "It speeds up the eighth note during 7/8 bars so the ensemble finishes all four measures in 24 eighth-note counts.",
      ],
      correct: 0,
      rubric: {
        what: "planning and maintaining constant eighth-note pulse references and asymmetric beat groupings across 3/4, 7/8, and 4/4",
        notYet:
          "Compresses or stretches eighth-note values inside 7/8 bars or loses track of macro-beat groupings at meter changes.",
        partly:
          "Calculates eighth-note totals accurately for individual meters but misplaces 2+2+3 versus 3+2+2 groupings across transitions.",
        yes: "Maintains ♪ = ♪ equivalence accurately, reads and marks duple/triple macro-beat groupings cleanly across 3/4, 7/8, and 4/4, with live mixed-meter execution evaluated separately by educator observation.",
      },
    },
  },

  // 17. HEAR HISTORICAL PERIODS (G10 listening) — keys [0, 1, 2, 0, 2]
  "aivo.music.10.hear-historical-periods": {
    materials:
      "Western art-music style-trait comparison matrix (Baroque–20th Century), timeline cards, score-and-recording cue sheets, and AAC period-evidence cards",
    stimulus:
      "Western Art-Music Style-Period Evidence Matrix (Recognizing Parallel Global Musical Traditions Alongside European Eras):\n• Baroque (c. 1600–1750 — e.g., Barbara Strozzi, J.S. Bach, Antonio Vivaldi): harpsichord/organ basso continuo; intricate contrapuntal imitation (fugue, concerto grosso); steady motoric rhythm; terraced loud/soft dynamics; crisp trills & mordents.\n• Classical (c. 1750–1820 — e.g., Joseph Haydn, Marianna Martines, Joseph Bologne, W.A. Mozart): balanced 4+4 periodic phrases; clear homophonic melody + Alberti bass; sonata-allegro clarity; moderate orchestra (strings, paired woodwinds/horns, timpani); graceful crescendos.\n• Romantic (c. 1820–1900 — e.g., Clara Schumann, Fanny Hensel, Frédéric Chopin, Samuel Coleridge-Taylor): lush chromatic harmony; expressive tempo rubato; wide dynamic extremes (ppp–fff); expanded orchestra (heavy brass, harp, extra percussion); lyrical programmatic drama.\n• 20th-Century / Modernist (1900–present — e.g., Florence Price, Béla Bartók, Igor Stravinsky, Kaija Saariaho): unconventional scales/modes/polychords/dissonance; shifting asymmetric meters; extended instrumental timbres; folk, jazz, and electronic synthesis.",
    teach:
      "Placing an unfamiliar Western art-music work into its likely historical period works like musical forensics: one isolated clue can mislead you, so strong listeners triangulate at least two independent traits—such as instrumentation/texture paired with harmony, rhythm, or phrasing. A harpsichord continuo driving interlocking polyphonic lines points strongly to the Baroque era, whereas symmetrical four-bar phrases floating over an Alberti-bass accompaniment signal Classical clarity. Sweeping rubato, rich chromaticism, and huge brass-heavy dynamic swells indicate Romantic expressivity, while asymmetric shifting meters, unresolved dissonance, or extended timbral effects point to the 20th century and beyond. Remembering that these four eras describe European concert traditions—running alongside vibrant classical and folk lineages worldwide—keeps historical placement culturally accurate.",
    guided: {
      prompt:
        "You hear an unfamiliar chamber recording featuring a harpsichord and cello anchoring a continuous bass line while two violins trade an identical rapid sixteenth-note theme back and forth in strict imitation with crisp sudden loud-to-soft echoes. Which period placement and dual-trait justification are strongest?",
      choices: [
        "Baroque period (c. 1600–1750), supported by harpsichord basso continuo, contrapuntal imitation, and terraced dynamics.",
        "Romantic period (c. 1820–1900), supported by expressive rubato, wide symphonic brass, and chromatic swells.",
        "Classical period (c. 1750–1820), supported by balanced homophonic Alberti bass and paired orchestral horns.",
      ],
      correct: 0,
      hint: "Look for the period in the matrix characterized by harpsichord basso continuo, polyphonic imitation, and terraced dynamics.",
    },
    practice: {
      prompt:
        "An unfamiliar solo piano recording opens with a delicate, singing right-hand melody over a rolling left-hand chord pattern, stretches the beat emotionally with generous rubato, climbs through rich chromatic modulations to a thunderous fff climax, and fades to ppp. Which style period does this evidence support?",
      choices: [
        "Baroque period, because solo keyboard music with continuous left-hand patterns existed exclusively before 1750.",
        "Romantic period, justified by chromatic harmony, sweeping expressive rubato, and wide ppp-to-fff dynamic extremes.",
        "Classical period, because solo piano repertoire always restricts itself to restrained dynamics and strict meter.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each paired listening clue to the Western historical style period it most strongly indicates.",
      pairs: [
        [
          "Harpsichord basso continuo + continuous driving motor rhythm",
          "Baroque (c. 1600–1750)",
        ],
        [
          "Balanced 4+4 question-answer phrases + transparent Alberti bass homophony",
          "Classical (c. 1750–1820)",
        ],
        [
          "Expanded brass/harp orchestra + lush chromaticism and expressive rubato",
          "Romantic (c. 1820–1900)",
        ],
        [
          "Shifting 5/8 and 7/8 meters + biting polychords and percussive string effects",
          "20th-Century / Modernist (1900–present)",
        ],
      ],
    },
    check: {
      prompt:
        "A student hears a string quartet playing crisp, balanced four-bar phrases where the first violin sings a graceful tune above transparent, light accompaniment in a clear major key, and argues: 'Because it has strings and sounds polite, it must be Baroque.' What counter-evidence corrects this placement?",
      choices: [
        "String quartets were invented in the 1920s, so any piece played by four bowed strings must belong to the Modernist era.",
        "Baroque composers never wrote in major keys, so hearing a bright major tonic automatically dates the piece as Romantic.",
        "Balanced 4+4 phrases and light homophony mark the Classical era, whereas Baroque favors basso continuo counterpoint.",
      ],
      correct: 2,
    },
    reteach:
      "Think of these four Western art-music eras as four distinct architectural styles you can spot by checking two features at once—structure plus decoration. Baroque is an ornate cathedral full of interlocking arches (polyphony) anchored by a stone harpsichord continuo floor. Classical is a sunlit neoclassical hall with symmetrical 4+4 columns and clean open sightlines (homophony). Romantic is a dramatic cliffside castle painted in bold chromatic light and sweeping emotional shadows (rubato, ppp–fff). Twentieth-century modernism breaks traditional blueprints open with asymmetric rhythms, novel scales, and unexpected timbral textures.",
    transfer: {
      setting: "On a music-history radio trivia panel",
      prompt:
        "The host plays an unannounced orchestral excerpt featuring jolting accents in changing 7/8 and 5/4 meters, stacked dissonant chords (polychords), and flutter-tongued flutes trading fragments with xylophone. Which concise on-air justification places the excerpt convincingly?",
      choices: [
        "20th-Century / Modernist, citing the shifting asymmetric meters, stacked polychords, and extended flute timbres.",
        "Classical period, because combining orchestral flutes with strings proves the work dates near the 1780s.",
        "Baroque period, because crisp rhythmic vitality and solo woodwind motifs were hallmarks of Vivaldi concertos.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students place an unfamiliar orchestral movement featuring symphonic harp, dense chromatic string swells from pp to fff, flexible tempo rubato, and a soaring French horn solo: Student A picks Classical ('it uses an orchestra'); Student B picks Romantic ('it pairs expanded harp/horn orchestration with chromatic harmony, wide dynamic extremes, and expressive rubato'). Whose argument meets Grade 10 historical-listening standards?",
      choices: [
        "Student A's argument, because identifying a full orchestra alone suffices to date any concert movement to the Classical era.",
        "Neither argument, because historical placement is impossible unless the listener already memorized the composer's birth year.",
        "Student B's argument, because it links expanded scoring, chromatic harmony, dynamic extremes, and rubato.",
      ],
      correct: 2,
      rubric: {
        what: "placing unfamiliar Western art-music works in historical style periods using multi-trait musical evidence",
        notYet:
          "Guesses a period from a single generic clue ('has strings,' 'sounds old') without citing specific style traits.",
        partly:
          "Names the likely style period accurately but supports the claim with only one surface observation rather than linked traits.",
        yes: "Justifies historical period placement by combining at least two observable musical traits (texture/instrumentation, harmony, phrasing, dynamics, or meter), with live unfamiliar-recording analysis confirmed by educator rubric.",
      },
    },
  },

  // 18. MELODIC DICTATION (G10 pitch-melody) — keys [1, 2, 0, 1, 0]
  "aivo.music.10.melodic-dictation": {
    materials:
      "four-hearing dictation worksheet (staff + rhythm lane above), G-major tonic cue card, pencil, and keyboard or digital playback verification tool",
    stimulus:
      "Four-Hearing Melodic Dictation Protocol — 4-Bar Diatonic Example in G Major (1 sharp: F#, 4/4):\n• Target Melody: m.1: G4 (q) – A4 (q) – B4 (q) – D5 (q) | m.2: C5 (q) – B4 (q) – A4 (h) | m.3: B4 (q) – A4 (q) – G4 (q) – F#4 (q) | m.4: G4 (whole).\n• Scale-Degree Map: [1–2–3–5 | 4–3–2– | 3–2–1–7 | 1].\nStructured Four-Pass Plan:\n  1. Hearing 1 (Frame): confirm meter (4/4), tonic (G = Do), opening note (1), and midpoint/final cadences (m. 2 rests on 2/Re = open; m. 4 closes on 1/Do).\n  2. Hearing 2 (Rhythm Skeleton): notate exact beat durations (quarters, half, whole) above the staff for all 4 bars.\n  3. Hearing 3 (Pitch Anchors & Contour): map scale degrees, stepwise runs, and leaps (notice m. 1 beat 3→4 leaps up a minor 3rd from B4 to D5, 3→5) onto the rhythmic grid.\n  4. Hearing 4 (Verification Pass): audiate/check written notes against playback for beat sums, F# key-signature accuracy, and contour.",
    teach:
      "Transcribing a short diatonic melody accurately within four hearings is a strategy skill rather than a feat of superhuman memory. Trying to write every pitch and duration sequentially on the very first hearing almost always causes listeners to freeze by measure 2. Instead, split the four hearings into distinct jobs: Hearing 1 captures the big frame (meter, tonic, starting note, and cadence endings); Hearing 2 locks in the complete rhythmic skeleton above the staff; Hearing 3 plots pitch anchors, scale-degree runs, and leaps directly beneath those rhythms; and Hearing 4 verifies every barline, leap, and key-signature accidental against the final playback.",
    guided: {
      prompt:
        "Review the Four-Hearing Dictation Protocol above. On Hearing 1, why should a student capture the meter, starting degree, and measure 2 & 4 cadence pitches BEFORE trying to write beat-by-beat notes in measure 1?",
      choices: [
        "Because measure 1 is always omitted during classroom dictation quizzes until the fourth and final playback.",
        "Because locking in the opening and cadential frame gives every interior note a clear anchor.",
        "Because beat-level rhythm cannot be heard until every individual pitch name sits on the treble staff.",
      ],
      correct: 1,
      hint: "Think about how knowing where a phrase starts and lands helps you fill in the stepping stones in between.",
    },
    practice: {
      prompt:
        "During Hearing 3 of the G-major target melody, you have already written the rhythm for bar 1 (four quarter notes) and recognized that beats 1–3 climb stepwise from tonic (G4–A4–B4), then beat 4 jumps up to the dominant scale degree (5) before stepping down through C5–B4–A4 in bar 2. Which pitch belongs on beat 4 of bar 1?",
      choices: [
        "C5, because diatonic melodies in G major can only move by adjacent stepwise intervals.",
        "E5, because dominant scale degree 5 in G major sits a major sixth above tonic G4.",
        "D5, because degree 5 (Sol) in G major sits a minor third above B4 before C5–B4–A4.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each hearing pass (1 through 4) in a disciplined dictation session to its primary analytical task.",
      pairs: [
        ["Hearing 1", "Confirm meter, tonic, starting pitch, and cadence landing points"],
        ["Hearing 2", "Sketch the complete beat-level rhythm skeleton above all measures"],
        ["Hearing 3", "Plot pitch contour, scale-degree steps, and leaps onto the rhythm grid"],
        ["Hearing 4", "Audit written bars against playback for beat sums and leap/accidental accuracy"],
      ],
    },
    check: {
      prompt:
        "On Hearing 4 of a 4/4 dictation in F major (1 flat: Bb), a student inspects their draft of bar 3: quarter note A4, eighth note G4, quarter note F4, half note E4. What rhythmic error should they catch immediately before final submission?",
      choices: [
        "Bar 3 totals 4.5 beats (1 + 0.5 + 1 + 2), exceeding 4/4 meter so one duration needs fixing.",
        "Bar 3 totals only 3.5 beats in 4/4 meter, so an extra eighth rest must fill beat 4 cleanly.",
        "Bar 3 contains E4, which sits outside F major's diatonic scale and must become E-flat.",
      ],
      correct: 0,
    },
    reteach:
      "Picture sketching a bridge across a river in four quick passes. On Pass 1, you mark both riverbanks and the center pier (opening note, midpoint cadence, final tonic). On Pass 2, you lay down the evenly spaced road planks (the rhythmic skeleton above each bar). On Pass 3, you curve the suspension cables across those planks (the pitch contour and leaps). On Pass 4, you inspect every bolt to make sure the planks fit the bridge span exactly. Separating rhythm, frame, and pitch across four passes turns overwhelming sound into calm, solvable layers.",
    transfer: {
      setting: "In a band-rehearsal riff transcription",
      prompt:
        "Your jazz combo director plays a 4-bar diatonic horn line in Bb major four times so you can jot it down for rehearsal. You catch the 4/4 groove and final Bb4 on Hearing 1, and capture every dotted-quarter and eighth rhythm on Hearing 2. What is your highest-value focus for Hearing 3?",
      choices: [
        "Erase your verified rhythm sketch and rewrite all four empty measure numbers from scratch.",
        "Plot the starting pitch, mark leaps, and fill stepwise runs right under your rhythm grid.",
        "Write dynamic markings like mf and cresc. first, then guess pitch heads after playback ends.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect a student's completed Hearing 4 verification check for a 4/4 dictation in D major (F#, C#): Rhythm skeleton totals 4 beats per bar; bar 1 rises 1–2–3–5 (D4–E4–F#4–A4); bar 2 steps down 4–3–2 (G4–F#4–E4 half); bar 3 moves 3–2–1–7 (F#4–E4–D4–C#4); bar 4 closes on whole note D4. Which evaluation is accurate?",
      choices: [
        "All four bars align in 4/4 and match D-major scale degrees accurately, including leading tone C#4.",
        "Bar 3 is inaccurate because leading tone 7 in D major should be written as C-natural instead of C-sharp.",
        "Bar 2 violates 4/4 meter because two quarter notes followed by one half note sum to only three beats.",
      ],
      correct: 0,
      rubric: {
        what: "using a structured four-hearing protocol to separate rhythmic skeleton, cadential frame, pitch contour, and verification in melodic dictation",
        notYet:
          "Attempts to transcribe all notes linearly from beat 1 on Hearing 1 without mapping meter, rhythm skeleton, or cadence anchors.",
        partly:
          "Captures general contour and rhythm accurately across some measures but miscounts beat sums or skips Hearing 4 verification of leaps.",
        yes: "Applies the four-hearing protocol systematically to align meter, rhythm skeleton, scale-degree contour, leaps, and verification checks, with live ear-to-staff dictation evaluated separately by educator rubric.",
      },
    },
  },

  // 19. PACE LONG CLIMAXES (G10 dynamics-expression) — keys [2, 0, 1, 2, 1]
  "aivo.music.10.pace-long-climaxes": {
    materials:
      "32-bar dynamic contour graph, orchestra/band full-score reduction, volume-fader/DAW automation strip, and AAC dynamic-tier cards",
    stimulus:
      "Whole-Work Dynamic Architecture Map — 32-Bar Symphonic Movement (4/4):\n• Section 1 — Opening Foundation (mm. 1–8): pp → mp (sparse woodwinds & low strings; preserves ample dynamic headroom).\n• Section 2 — Secondary Local Peak (mm. 9–16): rises smoothly mp → mf at m. 13, then pulls back (dim. → p) across mm. 15–16 to reset tension.\n• Section 3 — Long Terraced Build (mm. 17–24): gradual 8-bar crescendo paced cleanly across tiers (mm. 17–18 p, mm. 19–20 mp, mm. 21–22 mf, mm. 23–24 f) as brass and higher strings layer in.\n• Section 4 — Primary Structural Climax (mm. 25–27): full ff (fortissimo) arrival — highest melodic register, densest tutti scoring, maximum intensity reserved exclusively here.\n• Section 5 — Release & Coda (mm. 28–32): controlled diminuendo (f → mf → p → pp) to a poised final chord.",
    teach:
      "Shaping expression across an entire movement requires architectural thinking: if an ensemble spends its full volume too early, the true climax has nowhere left to go. Skilled performers and conductors protect dynamic headroom—starting softly enough in opening sections and pulling back deliberately after smaller local peaks so the primary climax stands unmistakably above everything else. During an extended eight-measure crescendo (like measures 17–24 above), pacing dynamics in deliberate steps (p → mp → mf → f) prevents premature peaking while allowing added orchestration and rising pitch register to magnify the arrival at fortissimo.",
    guided: {
      prompt:
        "Inspect Section 2 (measures 9–16) and Section 3 (measures 17–24) of the Dynamic Architecture Map. Why is the deliberate pullback to piano in measures 15–16 crucial for the primary climax at measure 25?",
      choices: [
        "Because ensemble instruments physically cannot play fortissimo unless they rest completely for four bars beforehand.",
        "Because dropping quietly to piano erases the opening melody so the audience forgets Section 1 completely.",
        "Because pulling back resets headroom so the 8-bar build (mm. 17–24) rises boldly to ff at m. 25.",
      ],
      correct: 2,
      hint: "Look at how starting the m. 17 build from p instead of staying loud at mf affects the impact of the m. 25 arrival.",
    },
    practice: {
      prompt:
        "During rehearsal of the 8-measure crescendo in mm. 17–24 (p → ff at m. 25), the ensemble hits full fortissimo by measure 20 and stays maxed out through measure 27. How does this premature peak weaken the piece's expressive arc?",
      choices: [
        "It flattens mm. 20–27 into one loud plateau so the structural climax at m. 25 loses punch.",
        "It improves the climax by giving listeners seven extra measures of maximum volume before the coda.",
        "It shifts the tonal center out of the home key because fortissimo changes printed pitch intervals.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each measure span on the 32-bar Dynamic Architecture Map to its structural pacing function.",
      pairs: [
        ["mm. 1–8 (pp → mp)", "Establish quiet floor and conserve dynamic headroom"],
        ["mm. 15–16 (dim. → p)", "Reset intensity after local peak before the main climb"],
        ["mm. 17–24 (p → mp → mf → f)", "Pace terraced crescendo so loudness does not peak early"],
        ["mm. 25–27 (ff tutti high register)", "Deliver the single reserved primary climax of the work"],
      ],
    },
    check: {
      prompt:
        "A solo pianist (or digital score programmer) wants to avoid peaking too early during a 6-bar crescendo marked from p to ff. Which quantitative rehearsal plan keeps the build steady and controlled?",
      choices: [
        "Play bars 1–5 completely flat at piano, then jump instantly to fortissimo on the final eighth note of bar 6.",
        "Step bars 1–2 at p, bars 3–4 at mp–mf, bars 5–6 at f, and reserve true ff for the target arrival.",
        "Start bar 1 at forte right away so the listener knows a crescendo is coming, then stay steady through bar 6.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine hiking toward a mountain summit with two smaller foothills along the trail. If you sprint up the first foothill at 100 percent effort, you arrive at the main summit exhausted and unable to rise any higher. Great musicians map dynamic elevation just like a trail guide: keep energy poised in the valley (pp–mp), crest the foothill modestly (mf), descend into the saddle (p) to catch your breath, and climb the final ridge in measured tiers so the summit (ff) truly towers over the entire landscape.",
    transfer: {
      setting: "In a concert-choir dress rehearsal",
      prompt:
        "Your choir performs a 4-minute ballad whose lyric centerpiece lands on bar 68 (marked ff). Earlier, bar 32 carries an emotional phrase marked mf with a brief swell. What direction ensures bar 68 remains the undisputed peak of the whole piece?",
      choices: [
        "Sing bar 32 at full ff too so both halves of the ballad sound equally forceful and dramatic.",
        "Drop bar 68 down to mp so the entire ballad stays uniformly quiet from start to finish.",
        "Cap bar 32 at warm mf with a clear taper afterward, saving resonant ff strictly for bar 68.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two dynamic roadmaps drawn onto a 40-bar orchestra piece whose composer placed the sole ff mark at bar 33: Plan A marks mm.1–12 pp–mp, mm.13–20 local peak mf tapering to p at m.22, mm.23–32 terraced build p→f, m.33 ff climax, mm.35–40 dim. to pp; Plan B plays mf–f everywhere from bar 5 onward. Which critique accurately distinguishes Plan A from Plan B?",
      choices: [
        "Plan B is stronger because playing near forte from bar 5 guarantees audiences never lose focus during quiet themes.",
        "Plan A builds a whole-work arc using headroom, local-peak contrast, paced build, and one climax at bar 33.",
        "Both plans produce identical musical impact because orchestration alone determines where a climax lands.",
      ],
      correct: 1,
      rubric: {
        what: "planning whole-work dynamic pacing, headroom conservation, local-peak pullbacks, and terraced crescendos toward one primary climax",
        notYet:
          "Treats every crescendo as an immediate jump to maximum loudness or gives local peaks the same intensity as the main climax.",
        partly:
          "Identifies the primary climax location accurately but misses pullback resets or terraced steps during long crescendos.",
        yes: "Designs a coherent whole-work dynamic arc with clear headroom, modest local peaks, paced builds, and one reserved primary climax, with live ensemble/solo realization evaluated separately by educator observation.",
      },
    },
  },

  // 20. PERFORM TUPLETS (G10 rhythm-meter) — keys [0, 2, 0, 1, 2]
  "aivo.music.10.perform-tuplets": {
    materials:
      "tuplet subdivision ratio grid, DAW piano-roll quantize comparison view, steady click-track reference, and percussion pad or switch-trigger device",
    stimulus:
      "Tuplet Ratio & Beat-Span Reference Table (Simple Meter 4/4: 1 quarter note = 1 beat; Compound 6/8: 1 dotted quarter = 1 beat):\n• Eighth-Note Triplet (3:2): fits 3 EQUAL eighth notes into the span of 2 standard eighths = 1 quarter-note beat (each note = 1/3 beat).\n• Quarter-Note Triplet (3:2 across 2 beats): fits 3 EQUAL quarter notes into the span of 2 standard quarters = 2 beats (each note = 2/3 beat; note 2 falls after beat 1, note 3 falls before beat 2 ends).\n• Sixteenth-Note Quintuplet (5:4): fits 5 EQUAL sixteenth notes into the span of 4 standard sixteenths = 1 quarter-note beat (each note = 1/5 beat).\n• Compound Duplet in 6/8 (2:3): fits 2 EQUAL eighth notes into the span of 3 standard eighths = 1 dotted-quarter beat (each note = 1.5 standard eighths).\n\nVerified 4/4 Bar Sums:\n• Bar A: Quarter (1) + Eighth-note triplet (1) + Quarter-note triplet (2) = 4 beats.\n• Bar B: Sixteenth-note quintuplet (1) + Two eighths (1) + Half note (2) = 4 beats.",
    teach:
      "A tuplet temporarily divides a fixed beat span into an irregular number of strictly equal parts without bending the underlying steady click. Reading any tuplet accurately begins with its ratio: an eighth-note triplet (3:2) spreads three equal notes evenly across one quarter-note beat; a quarter-note triplet (3:2 at the half-note level) spreads three equal notes cleanly across two beats; a sixteenth-note quintuplet (5:4) fits five even attacks into one beat; and in compound 6/8, a duplet (2:3) stretches two even notes across a dotted-quarter beat normally holding three. Because tuplets alter note density while keeping bar totals mathematically exact, anchoring the first attack squarely onto the click and spacing every interior note evenly prevents uneven 'galloping' rhythms.",
    guided: {
      prompt:
        "Inspect Bar A in the Tuplet Reference Table (4/4 meter): beat 1 is a quarter note (1 beat), beat 2 is an eighth-note triplet (1 beat), and beats 3–4 contain a quarter-note triplet. How many beats does the quarter-note triplet span, and how long is each of its three notes?",
      choices: [
        "It spans 2 beats (beats 3–4), with each triplet quarter lasting exactly 2/3 of a beat.",
        "It spans 3 beats (beats 2–4), forcing the measure to expand into 5/4 meter automatically.",
        "It spans 1 beat (beat 3 only), leaving beat 4 empty as an unwritten quarter rest.",
      ],
      correct: 0,
      hint: "Check the quarter-note triplet entry in the reference table: 3 triplet quarters fit into the time of 2 standard quarters.",
    },
    practice: {
      prompt:
        "A drummer programs a sixteenth-note quintuplet (5 equal notes in 1 beat) on beat 1 of a 4/4 bar, followed by two standard eighth notes on beat 2. What single note value completes beats 3–4 cleanly so the bar equals 4 beats?",
      choices: [
        "A dotted half note (3 beats), because a 5:4 quintuplet occupies only half a quarter beat.",
        "A quarter note (1 beat), because five sixteenth notes automatically spill over onto beat 3.",
        "A half note (2 beats), because the quintuplet (1) plus two eighths (1) leaves 2 beats.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each tuplet figure to the exact written beat span it occupies against a steady pulse.",
      pairs: [
        ["Eighth-note triplet (3:2) in 4/4", "3 equal notes across 1 quarter-note beat"],
        ["Quarter-note triplet (3:2) in 4/4", "3 equal notes across 2 quarter-note beats (half-note span)"],
        ["Sixteenth-note quintuplet (5:4) in 4/4", "5 equal notes across 1 quarter-note beat"],
        ["Eighth-note duplet (2:3) in 6/8", "2 equal notes across 1 dotted-quarter beat (3-eighth span)"],
      ],
    },
    check: {
      prompt:
        "When practicing a quarter-note triplet across beats 1 and 2 of 4/4 (3 notes against 2 steady clicks), why does subdividing silent eighth-note triplets underneath (6 pulses: 1-2-3-4-5-6, attacking on 1, 3, and 5) guarantee exact placement?",
      choices: [
        "Six is the common multiple of 2 and 3: clicks hit 1 & 4 while even triplet attacks land on 1, 3, and 5.",
        "Subdividing into six pulses converts the quarter-note triplet into six rapid sixteenth notes on beat 1.",
        "Attacking on pulses 1, 3, and 5 skips beat 2 entirely so the measure finishes one full beat early.",
      ],
      correct: 0,
    },
    reteach:
      "Picture stretching a rubber band across two fixed thumbtacks on a wooden board—the tacks are the steady metronome clicks, and they never move. Standard subdivision marks the halfway point cleanly between tacks; an eighth-note triplet places three evenly spaced beads between two adjacent tacks; a quintuplet spaces five equal beads across that exact same gap; and a quarter-note triplet stretches three equal beads across TWO gaps at once. Using a DAW piano-roll grid or a lowest-common-multiple chant (like '1-2-3-4-5-6' for 3-against-2) lets you see and feel exact spacing without rushing or dragging the click.",
    transfer: {
      setting: "In a film-score MIDI quantization check",
      prompt:
        "You record a harp flourish in 6/8 (compound duple: two dotted-quarter beats per bar) where beat 1 plays three normal eighth notes and beat 2 plays a smooth duplet (2 equal notes across the dotted-quarter beat). Your DAW quantizes beat 2 onto a regular 3-eighth grid by mistake, making it sound lopsided (2+1). How do you fix the DAW grid for beat 2?",
      choices: [
        "Switch the project time signature to 4/4 so compound beat 2 disappears from the harp staff.",
        "Set beat 2 to a 2:3 duplet grid (2 equal divisions of 1.5 standard eighth notes each).",
        "Quantize beat 2 onto a quintuplet grid so five extra harp notes fill the rest of the bar.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect two rhythmic explanations for a 4/4 bar containing [beat 1: eighth-note triplet | beat 2: sixteenth-note quintuplet | beats 3–4: quarter-note triplet]. Explanation X says the bar contains 4 beats (1 + 1 + 2) with 3 even attacks on beat 1, 5 even attacks on beat 2, and 3 even attacks spread evenly across beats 3–4; Explanation Y says the bar contains 11 beats because there are 11 total noteheads. Which explanation is musically sound?",
      choices: [
        "Explanation Y, because every printed notehead inside a tuplet bracket adds one full beat to the bar.",
        "Neither explanation, because a single measure of 4/4 can never mix triplets and quintuplets legally.",
        "Explanation X, because each tuplet fits evenly inside its written span (1 + 1 + 2 = 4 beats).",
      ],
      correct: 2,
      rubric: {
        what: "calculating beat spans, ratios, and even subdivision placement for triplets, quintuplets, and compound duplets against a steady pulse",
        notYet:
          "Counts tuplet noteheads as extra full beats or misjudges the written span of quarter-note triplets and duplets.",
        partly:
          "Identifies simple eighth-note triplets accurately but struggles with 2-beat quarter-note triplets, 5:4 quintuplets, or 2:3 compound duplets.",
        yes: "Accurately calculates beat spans, ratio mechanics, and even subdivision alignment for triplets, quintuplets, and duplets against a steady click, with live performance verified separately by educator observation.",
      },
    },
  },

  // 21. PRODUCE FULL TRACK (G10 composition) — keys [1, 0, 1, 2, 0]
  "aivo.music.10.produce-full-track": {
    materials:
      "DAW 64-bar session blueprint, multitrack mixer & EQ diagram, automation lane reference, and accessible MIDI/switch controller or mouse/keyboard DAW station",
    stimulus:
      "DAW Production Session Blueprint — Original Electronic-Acoustic Track (64 bars, 104 BPM, 4/4):\n• Arrangement Map: Intro (8) | Verse 1 (16) | Chorus 1 (8) | Verse 2 (8) | Bridge (8) | Final Chorus (8) | Outro (8) [Total = 64 bars].\n• Gain-Staged Track Levels (Master Bus peaks cleanly at -4.5 dBFS — safe headroom below 0 dBFS clipping):\n  1. Drums & Kick: -6 dBFS peak, Center pan (anchor punch)\n  2. Bass Synth / Electric Bass: -9 dBFS peak, Center pan (low-end weight below 120 Hz)\n  3. Rhythm Keys / Guitars: -12 dBFS, panned 35% Left / 35% Right, High-Pass Filter at 110 Hz (clears low-end mud)\n  4. Lead Vocal / Lead Synth: -5 dBFS peak, Center pan (foreground focus)\n  5. Atmospheric Pad: -16 dBFS, wide stereo (depth without masking lead)\n• Automation Lanes: (a) Low-pass filter sweep opening Intro bars 5–8; (b) +2 dB lead volume lift during Choruses; (c) reverb-send swell into Bridge bar 41.",
    teach:
      "Producing a complete track in a Digital Audio Workstation (DAW) unites songwriting structure with audio engineering craft. First, an intentional section roadmap—such as Intro, Verse, Chorus, Bridge, and Outro—guides listener energy through tension, payoff, and contrast. Second, clean gain staging and frequency/stereo separation prevent a crowded, muddy mix: anchoring kick, bass, and lead center while panning chord instruments wider and applying high-pass filtering (~100–120 Hz) to non-bass tracks keeps low frequencies uncluttered and preserves master headroom below 0 dBFS to avoid harsh digital clipping. Finally, programming time-based automation—filter sweeps, subtle chorus volume lifts, and reverb swells—gives a digital production dynamic life across every transition.",
    guided: {
      prompt:
        "Inspect Track 3 (Rhythm Keys / Guitars) on the DAW Production Blueprint. Why does the producer place a High-Pass Filter (HPF) at 110 Hz on the keys and guitars while leaving the Bass and Kick unfiltered in the low range?",
      choices: [
        "To eliminate all high treble brightness on the guitars so they sound completely muted inside the mix.",
        "To roll off sub-bass rumble from chords so Kick and Bass stay crisp in the low end.",
        "To push the master bus peak above +3 dBFS so the exported audio file hits maximum distortion.",
      ],
      correct: 1,
      hint: "A high-pass filter lets frequencies ABOVE the cutoff pass through while rolling off frequencies BELOW 110 Hz.",
    },
    practice: {
      prompt:
        "During final mixing of your 64-bar session, the Master Bus meter flashes red at +2.4 dBFS during the Final Chorus, introducing harsh digital distortion. Which engineering adjustment restores clean headroom while keeping your internal track balance intact?",
      choices: [
        "Lower all channel faders (or a mix bus) together by ~7 dB so the chorus peaks near -4.5 dBFS.",
        "Mute both the Lead Vocal and Drum tracks during the Final Chorus so only the Pad plays.",
        "Leave the Master Bus clipping at +2.4 dBFS and add extra sub-bass boost on every chord track.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each DAW production move to the musical or sonic problem it resolves.",
      pairs: [
        [
          "Automating a low-pass filter sweep opening across Intro bars 5–8",
          "Builds smooth anticipation leading into Verse 1",
        ],
        [
          "Panning rhythm guitar 35% left and electric piano 35% right",
          "Creates stereo width and leaves center space open for lead and bass",
        ],
        [
          "Keeping Master Bus peaks between -6 and -3 dBFS during mixing",
          "Protects digital headroom and prevents 0 dBFS clipping distortion",
        ],
        [
          "Adding a subtle +2 dB volume automation lift on the lead during Choruses",
          "Lifts the main hook cleanly above thicker chorus instrumentation",
        ],
      ],
    },
    check: {
      prompt:
        "A student builds a 64-bar track where all eight tracks play at identical fader volumes with zero section dropouts and zero automation from bar 1 to bar 64. Why do peers say the finished mix feels flat despite strong chord progressions?",
      choices: [
        "Because every modern DAW track must run at exactly 120 BPM or listeners cannot track harmonic progressions.",
        "Because skipping dynamic section layering and automation removes forward momentum and focal clarity.",
        "Because atmospheric synth pads and electric bass are incompatible instruments inside any digital workstation.",
      ],
      correct: 1,
    },
    reteach:
      "Think of mixing a full DAW track like curating a three-dimensional museum gallery. Left-to-right panning places exhibits across the width of the room so nothing piles up in the middle; EQ filtering assigns each instrument its own vertical shelf height (bass on the floor, keys in the middle, shimmering cymbals up high); fader balance puts the star exhibit (the lead) spotlighted in front; and automation acts as the lighting operator dimming and brightening smoothly as visitors walk from the Intro foyer into the grand Final Chorus hall.",
    transfer: {
      setting: "In a school podcast-theme commission",
      prompt:
        "You are commissioned to produce a 48-bar instrumental theme for your school's science podcast, with a quiet spoken-intro bed in bars 9–24 and a punchy full-band outro in bars 41–48. Which DAW automation plan fulfills the brief cleanly?",
      choices: [
        "Keep every instrument blasting at maximum level during bars 9–24 and turn off the bass completely in the outro.",
        "Export only the drum track at +4 dBFS so the host's spoken voice competes with loud cymbals throughout.",
        "Automate a -6 dB dip and gentle high-cut under bars 9–24 for speech, then lift levels cleanly in bars 41–48.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate a peer's DAW bounce checklist before exporting their finished track: (1) Clear Intro–Verse–Chorus–Bridge–Outro form; (2) Kick, Bass, and Lead centered with chords panned L/R and HPF at 110 Hz; (3) Volume and filter automation shaping transitions; (4) Master peaks at -4.2 dBFS with zero clipping. Which assessment is accurate?",
      choices: [
        "The session demonstrates strong production craft across form, EQ/panning balance, automation, and headroom.",
        "The session must be rejected because panning chord instruments left and right breaks stereo playback rules.",
        "The session needs fixing because Master peaks below 0 dBFS mean the final audio file will export silent.",
      ],
      correct: 0,
      rubric: {
        what: "planning and verifying a complete DAW production with structured sections, balanced EQ/panning/headroom, and purposeful automation",
        notYet:
          "Stacks tracks at uniform loudness with clipping peaks, unseparated low-end mud, or no discernible formal sections or automation.",
        partly:
          "Establishes clear song sections and basic fader balance, though EQ separation, headroom control, or transition automation remains incomplete.",
        yes: "Integrates clear multi-section structure, clean gain staging/headroom, EQ/panning balance, and purposeful automation curves accurately, with complete exported DAW audio evaluated separately by educator rubric.",
      },
    },
  },

  // 22. READ LEAD SHEETS (G10 notation) — keys [2, 1, 2, 0, 1]
  "aivo.music.10.read-lead-sheets": {
    materials:
      "8-bar lead-sheet chart with chord symbols, chord-spelling reference strip (maj7, m7, 7, slash chords), keyboard/guitar/MIDI chord pad, and AAC chord-quality cards",
    stimulus:
      "Compact Lead Sheet — 'Harbor Lights' (Key of C Major, 4/4, Medium Bossa/Pop Groove):\n• Chord Symbol Decoding Reference:\n  - Cmaj7 = C – E – G – B  (Root, M3, P5, M7 — warm, shimmering tonic)\n  - Am7   = A – C – E – G  (Root, m3, P5, m7 — smooth minor seventh)\n  - Dm7   = D – F – A – C  (Root, m3, P5, m7 — predominant minor seventh)\n  - G7    = G – B – D – F  (Root, M3, P5, m7 — dominant seventh with B–F tritone tension)\n  - C/E   = C – E – G with E in the lowest bass voice (slash chord = Chord / Bass Note, first inversion)\n  - Fmaj7 = F – A – C – E  (Root, M3, P5, M7 — lyrical subdominant seventh)\n• 8-Bar Chart Progression: | Cmaj7 | C/E | Fmaj7 | G7 | Am7 | Dm7 | G7 | Cmaj7 |\n• Melody Range: E4–D5 (treble staff) → Accompaniment comps cleanly in C3–C4 middle register so it never covers the tune.",
    teach:
      "A lead sheet condenses an entire song onto one readable page: the single melody staff sits in the center, while chord symbols printed directly above specific beats tell accompanists (on piano, guitar, ukulele, bass, harp, or digital MIDI chord controllers) what harmony to realize. Decoding chord symbols fluently means spotting the exact quality suffix—distinguishing major seventh (Cmaj7: C–E–G–B), minor seventh (Dm7: D–F–A–C), and dominant seventh (G7: G–B–D–F)—and reading slash chords accurately as 'chord on the left over bass note on the right' (C/E puts E in the bass beneath a C-major triad to create a smooth walking bass line C → E → F). Musical realization balances steady rhythmic comping with clear register spacing so the accompaniment supports the melody without colliding with it.",
    guided: {
      prompt:
        "Inspect measures 1 through 3 of the 'Harbor Lights' Lead Sheet (| Cmaj7 | C/E | Fmaj7 |). What exact bass-note motion and chord spelling does the slash chord C/E specify in measure 2?",
      choices: [
        "Play an E-major triad (E–G#–B) with a low C natural held underneath as the bass note.",
        "Alternate quickly between a C-major triad on beats 1–2 and an E-minor triad on beats 3–4.",
        "Play a C-major triad (C–E–G) over an E bass note, walking smoothly from C through E to F.",
      ],
      correct: 2,
      hint: "In any slash chord X/Y, the letter before the slash names the upper chord and the letter after the slash names the bass note.",
    },
    practice: {
      prompt:
        "Compare two seventh-chord symbols in the chart: Cmaj7 (m. 1) and G7 (m. 4). What pitch difference separates a 'maj7' chord quality from a plain '7' (dominant seventh) chord quality?",
      choices: [
        "Cmaj7 lowers its third by a half step below major, while G7 raises its fifth by a whole step.",
        "Cmaj7 adds a major 7th (B above C), whereas G7 adds a minor 7th (F above G) for dominant pull.",
        "Cmaj7 contains only three triad pitches, whereas G7 stacks seven distinct notes across two octaves.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each lead-sheet chord symbol to its exact pitch spelling and bass assignment.",
      pairs: [
        ["Cmaj7", "C – E – G – B (major triad + major 7th)"],
        ["Dm7", "D – F – A – C (minor triad + minor 7th)"],
        ["G7", "G – B – D – F (major triad + minor 7th)"],
        ["C/E", "C – E – G voiced over E in the lowest bass note"],
      ],
    },
    check: {
      prompt:
        "While realizing 'Harbor Lights' on keyboard (melody in E4–D5), a student plays dense four-note block chords in the exact same octave (C4–E4–G4–B4) loudly on every beat, obscuring the tune. Which voicing adjustment fixes the realization?",
      choices: [
        "Move the accompaniment comping chords slightly higher into C5–B5 so they ring loudly above the melody.",
        "Drop the seventh chord tones and double the melody in loud octaves across three registers simultaneously.",
        "Move light rhythmic comping down into C3–B3 (or compact guide tones) so the E4–D5 tune projects cleanly.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a lead sheet like a chef's recipe card rather than a pre-packaged frozen dinner: the melody is the signature dish, and the chord symbols are the exact spice blends you assemble fresh to taste. Always read every symbol left to right: root letter first, quality second (blank = major triad, m = minor, 7 = dominant seventh, maj7 = major seventh), and any slash note last as the bass foundation. Keeping your accompaniment rhythm groovy and tucked neatly below the melody's octave lets tune and chords lock together effortlessly.",
    transfer: {
      setting: "At a jazz-combo jam session",
      prompt:
        "A bassist and pianist sit down to sight-read a brand-new 4-bar standard turnaround in F major: | Fmaj7 | Dm7 | Gm7 | C7 |. Which exact pitch spellings keep both players harmonized without clashing?",
      choices: [
        "Fmaj7 (F–A–C–E), Dm7 (D–F–A–C), Gm7 (G–Bb–D–F), C7 (C–E–G–Bb).",
        "Fmaj7 (F–A–C–Eb), Dm7 (D–F#–A–C), Gm7 (G–B–D–F#), C7 (C–Eb–G–B).",
        "Fmaj7 (F–Ab–C–E), Dm7 (D–F–A–C#), Gm7 (G–Bb–Db–F), C7 (C–E–G–B).",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student prepares a solo keyboard/MIDI lead-sheet plan for | Cmaj7 | C/E | Fmaj7 | G7 |: right hand plays the printed E4–D5 tune legato; left hand plays bass roots C2 → E2 → F2 → G2 with compact middle-register comping (E–G–B, C–G, A–C–E, B–D–F) on syncopated beats. Which evaluation describes this realization?",
      choices: [
        "It misses the chord qualities because G7 requires F-sharp instead of F natural.",
        "It realizes melody, seventh-chord spellings, slash-chord bass motion, and balanced register spacing accurately.",
        "It breaks lead-sheet rules because accompanists are forbidden to play syncopated comping rhythms under a melody.",
      ],
      correct: 1,
      rubric: {
        what: "decoding lead-sheet chord symbols (triads, maj7, m7, 7, slash chords) and coordinating balanced accompaniment with a printed melody",
        notYet:
          "Misreads maj7 versus dominant 7th spellings, ignores slash-chord bass notes, or crowds the melody's octave.",
        partly:
          "Decodes basic triads and roots accurately but slips on seventh chord qualities, slash-chord inversions, or rhythmic balance with the tune.",
        yes: "Accurately spells triads, seventh chords, and slash chords while planning register-balanced, stylistically fitting accompaniment beneath the melody, with live performance verified separately by educator observation.",
      },
    },
  },

  // 23. SIGHT-SING MINOR (G10 pitch-melody) — keys [0, 1, 2, 1, 0]
  "aivo.music.10.sight-sing-minor": {
    materials:
      "minor-scale comparison strip (Natural / Harmonic / Melodic), treble/bass minor sight-reading cards (A, E, D, C minor), tonic pitch cue tool, and AAC scale-degree tiles",
    stimulus:
      "Minor Key Sight-Reading & Leading-Tone Reference:\n• Key Anchor Rule: Natural minor keeps a whole step (M2) below tonic (subtonic ♭7). Raising scale degree 7 by ONE HALF STEP creates the Leading Tone (♮7 / Ti or Si), sitting 1 semitone below tonic with strong upward pull.\n• Key-by-Key Leading-Tone Table:\n  - A minor (0 sharps/flats): Natural 7 = G  → Raised Leading Tone = G# (1 semitone below A) [Harmonic minor: A–B–C–D–E–F–G#–A; note F→G# = Augmented 2nd, 3 semitones!]\n  - E minor (1#: F#):         Natural 7 = D  → Raised Leading Tone = D# (1 semitone below E)\n  - D minor (1b: Bb):         Natural 7 = C  → Raised Leading Tone = C# (1 semitone below D)\n  - C minor (3b: Bb, Eb, Ab): Natural 7 = Bb → Raised Leading Tone = B♮ (CANCELLED with a natural sign!)\n• Score Excerpt — E Minor (1#: F#, 4/4):\n  m.1: E4 (q) – G4 (q) – B4 (q) – A4 (q) | m.2: G4 (h) – F#4 (q) – E4 (q) | m.3: B4 (q) – C5 (q) – D#5 (q) – E5 (q) | m.4: B4 (h) – E4 (h).",
    teach:
      "Sight-reading melodies in minor keys—using voice, instrument, keyboard, or digital pitch controller—demands instant awareness of the raised seventh scale degree, the leading tone. Unlike major keys, where the leading tone is baked into the key signature, minor keys require a printed accidental right beside scale degree 7 whenever the harmony shifts to dominant (V) or approaches a tonic resolution. In sharp or neutral minor keys like A minor, E minor, and D minor, that accidental is a sharp (G#, D#, C#); in flat minor keys like C minor (where Bb sits in the signature), raising degree 7 requires a natural sign (B♮). Spotting that raised 7th during your pre-read—and anticipating the wider 3-semitone augmented second whenever ♭6 moves straight to raised 7 (like C5 → D#5 in E minor)—keeps pitch intonation rock-solid.",
    guided: {
      prompt:
        "Inspect measure 3 of the E-minor Score Excerpt above: B4 – C5 – D#5 – E5. What interval separates C5 (scale degree ♭6) from D#5 (raised leading tone ♮7), and how does D#5 resolve into beat 4?",
      choices: [
        "C5→D#5 is an augmented 2nd (3 semitones), and D#5 resolves up 1 half step to E5.",
        "C5→D#5 is a narrow half step (1 semitone), and D#5 resolves up a whole step (2 semitones) to E5.",
        "C5→D#5 is a standard whole step (2 semitones), because D-sharp sits inside E minor's key signature.",
      ],
      correct: 0,
      hint: "Count semitones from C5 up to D#5 (C→C#→D→D#), then from D#5 up to tonic E5.",
    },
    practice: {
      prompt:
        "You are previewing a new sight-reading melody in C minor (key signature: 3 flats — Bb, Eb, Ab). In measure 3, the composer wants a raised leading tone resolving upward to C5 on the final barline. Which printed pitch and accidental will appear on the staff?",
      choices: [
        "B-sharp (B#4), because raising any minor seventh always requires printing a sharp symbol.",
        "B-natural (B♮4), cancelling the Bb signature to sit 1 semitone below tonic C5.",
        "B-flat (Bb4), because the third flat in C minor already functions as the raised leading tone.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each minor key and its key signature to its exact raised leading tone (one semitone below tonic).",
      pairs: [
        ["A minor (0 sharps/flats)", "G# resolving up a half step to A"],
        ["E minor (1 sharp: F#)", "D# resolving up a half step to E"],
        ["D minor (1 flat: Bb)", "C# resolving up a half step to D"],
        ["C minor (3 flats: Bb, Eb, Ab)", "B♮ resolving up a half step to C"],
      ],
    },
    check: {
      prompt:
        "In a D-minor melody (key signature: 1 flat Bb), measure 3 climbs smoothly upward using B-natural and C-sharp into D5 (A4 – B♮4 – C#5 – D5), while measure 4 descends using C-natural and B-flat (D5 – C♮5 – Bb4 – A4). Which minor scale behavior is this melody using?",
      choices: [
        "Natural minor throughout both measures, bypassing every accidental printed inside measure 3.",
        "Harmonic minor throughout both measures, preserving the wide augmented second on the descent.",
        "Melodic minor: raising 6th (B♮) and 7th (C#) ascending, then restoring natural minor descending.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a minor key's seventh degree as a magnetic door latch. In natural minor, the seventh sits a full whole step below tonic—relaxed, open, and gentle (like G below A). The moment a composer writes an accidental to raise that seventh one half step closer to tonic (G# below A, D# below E, or B♮ below C), the magnet snaps tight: your ear feels an unmistakable half-step pull straight home into tonic. Before sight-reading any minor melody, circle every raised-7th accidental on the page and check whether the note right before it is ♭6 (wide 3-semitone leap) or ♮6 (smooth melodic whole step).",
    transfer: {
      setting: "In a sight-reading adjudication room",
      prompt:
        "Before singing or playing an unfamiliar 8-bar melody in G minor (key signature: Bb, Eb), you spot F#4 on beat 4 of bar 3 and again on beat 3 of bar 7 leading to G4. How should you prepare your inner ear during the untimed silent preview?",
      choices: [
        "Anchor the G-major triad (G–B♮–D) because seeing F#4 guarantees the melody has permanently modulated to G major.",
        "Anchor the G-minor triad (G–Bb–D) first, then hear F#4 pulling up a half step into G4 at bars 3 and 7.",
        "Treat F#4 as an optional ornament and substitute F-natural if the leap feels wider than a standard whole step.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect a student's pre-reading markup of the E-minor excerpt (m.1: E4–G4–B4–A4 | m.2: G4–F#4–E4 | m.3: B4–C5–D#5–E5 | m.4: B4–E4): they bracket m.1 as minor tonic triad 1–3–5 (E–G–B), circle D#5 in m.3 as the raised leading tone (half step below E5), and mark the 3-semitone augmented 2nd between C5 and D#5. Which assessment is accurate?",
      choices: [
        "The markup correctly notes the minor tonic triad, raised leading tone D#5, and C5→D#5 augmented 2nd.",
        "The markup misidentifies m. 1 because E–G–B forms a major tonic triad rather than a minor tonic triad.",
        "The markup misses an accidental because m. 2 requires F-natural rather than F-sharp in the key of E minor.",
      ],
      correct: 0,
      rubric: {
        what: "reading minor-key melodies by anchoring the minor tonic triad and accurately handling raised leading-tone accidentals and augmented-second/melodic-minor shifts",
        notYet:
          "Overlooks printed raised-7th accidentals, defaults to major-3rd tonic triads, or misreads natural-sign cancellations in flat minor keys.",
        partly:
          "Anchors minor tonic triads cleanly and spots sharp leading tones, though flat-key natural-sign leading tones or ♭6→♮7 augmented seconds remain inconsistent.",
        yes: "Consistently anchors minor tonic triads, reads raised 7th degrees accurately in sharp and flat keys, and anticipates harmonic/melodic minor intervals, with live sight-singing or playing evaluated separately by educator observation.",
      },
    },
  },

  // 24. STYLE ORNAMENTATION (G10 dynamics-expression) — keys [2, 0, 1, 0, 2]
  "aivo.music.10.style-ornamentation": {
    materials:
      "Baroque & traditional folk ornamentation comparison guide, score excerpts (Handel/Bach minuet + Irish fiddle reel), notation playback comparison, and AAC style-cue cards",
    stimulus:
      "Repertory Ornamentation & Articulation Guide:\n• Baroque Art Music (c. 1600–1750 — e.g., Élisabeth Jacquet de La Guerre, J.S. Bach, G.F. Handel):\n  - Cadential Trill (tr): historically starts ON THE BEAT from the UPPER auxiliary note (1 scale step above written pitch) to create expressive dissonance resolving downward into the main note, often closing with a brief turn.\n  - Lower Mordent (zigzag with vertical bar): crisp rapid 'main → lower neighbor → main' flick right on the beat.\n  - Articulation: light, speech-like non-legato detachment between unslurred notes, with clear strong-vs.-weak beat hierarchy.\n• Traditional Irish & Scottish Folk Repertory (fiddle, flute, uilleann pipes):\n  - Cut: rapid single upper grace note flicked right before or between repeated pitches to create crisp rhythmic lift.\n  - Roll (5-note figure: main – upper cut – main – lower strike – main): decorates a long dotted-quarter or quarter note without ever breaking the dance tempo.\n• Appalachian Old-Time Fiddle Tradition: rhythmic bow-shuffle articulation, open-string drones, and brief upward pitch scoops into target chord tones.",
    teach:
      "Musical ornaments are not generic glitter sprinkled identically across every piece; they are dialect markers rooted in specific historical and cultural repertories. In Baroque art music by composers such as Élisabeth Jacquet de La Guerre, J.S. Bach, and George Frideric Handel, a cadential trill historically begins on the beat from the upper neighbor note to create pungent harmonic tension before settling onto the printed pitch, paired with poised, speech-like detached articulation. By contrast, traditional Irish and Scottish folk musicians use crisp grace-note cuts and five-note rolls to articulate repeated notes and propel dance rhythms without losing a microsecond of steady pulse. Choosing an ornament with evidence from the piece's repertory makes both the attack and release sound stylistically authentic.",
    guided: {
      prompt:
        "You are preparing a Baroque keyboard or flute minuet in G major (c. 1730) where the penultimate measure places a 'tr' sign over an A4 half note resolving to G4. Based on Baroque repertory convention, how should that cadential trill begin?",
      choices: [
        "Slide slowly upward from G#4 into A4 using heavy Romantic portamento and thick continuous legato.",
        "Insert a five-note Irish folk roll alternating below A4 while double-stopping an open drone string.",
        "Begin on the beat from upper neighbor B4 alternating into A4 to highlight dissonance before G4.",
      ],
      correct: 2,
      hint: "Check the Baroque cadential trill rule in the Repertory Guide: which note starts on the beat to create dissonance?",
    },
    practice: {
      prompt:
        "In a traditional Irish flute or fiddle jig in 6/8, a player encounters two consecutive D5 quarter notes on strong dance pulses and wants to separate them crisply while preserving the buoyant lift of the tune. Which folk ornament fits this repertory accurately?",
      choices: [
        "Insert a crisp upper grace-note 'cut' on the second D5 attack without breaking the dance beat.",
        "Stop the dance pulse completely with a long rubato fermata before playing a slow, drawn-out Baroque turn.",
        "Tie both D5 notes together into one flat, unarticulated half note so the lively dance rhythm vanishes.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific ornament or articulation practice to the historical or cultural repertory it authentically serves.",
      pairs: [
        [
          "On-the-beat upper-note cadential trill + crisp speech-like non-legato",
          "Baroque art music (c. 1600–1750)",
        ],
        [
          "Five-note roll (main–cut–main–strike–main) decorating a sustained dance beat",
          "Traditional Irish / Scottish folk repertory",
        ],
        [
          "Rapid lower mordent (main–lower neighbor–main) accenting a harpsichord downbeat",
          "Baroque art music (c. 1600–1750)",
        ],
        [
          "Rhythmic bow shuffle, open-string drones, and brief upward scoops into chord tones",
          "Appalachian old-time fiddle tradition",
        ],
      ],
    },
    check: {
      prompt:
        "A student performs a lively J.S. Bach Bourrée using thick, smeared Romantic legato throughout and inserts wide jazz-blues bends on every downbeat. What constructive stylistic critique uses repertory evidence effectively?",
      choices: [
        "Remind the performer that ornaments are forbidden in Baroque dance suites and every note must stay completely plain.",
        "Replace smeared legato and blues bends with light Baroque non-legato and crisp upper-note trills or mordents.",
        "Ask the performer to keep the blues bends but cut the Bourrée down to half tempo so the bends last longer.",
      ],
      correct: 1,
    },
    reteach:
      "Think of ornamentation like punctuation and accent in spoken regional dialects—the same basic sentence sounds completely natural when its inflection matches the tradition, and jarring when mismatched. A Baroque sarabande speaks with poised, crisp consonants (articulate non-legato) and poised upper-note trills leaning into the harmony; an Irish reel dances with agile cuts and five-note rolls tucked strictly inside the foot-tapping pulse. Before adding any ornament to a score, ask two quick questions: 'Which repertory does this tune come from?' and 'Does this ornament keep the core beat and harmony intact?'",
    transfer: {
      setting: "In a cross-cultural ensemble showcase",
      prompt:
        "Your chamber ensemble plays two contrasting pieces back-to-back: a Baroque trio sonata movement by Élisabeth Jacquet de La Guerre, followed by a traditional Scottish/Cape Breton fiddle set. How should the lead melodic players adapt their ornamentation and attack between the two works?",
      choices: [
        "Use upper-note trills, mordents, and light non-legato in Baroque, then shift to cuts, rolls, and dance bowings in the fiddle set.",
        "Apply identical heavy Romantic vibrato and smooth unbroken legato across both contrasting works so the concert sounds uniform.",
        "Swap ornaments deliberately—placing Scottish fiddle rolls into the French Baroque cadence and harpsichord mordents on every reel beat.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two rehearsal notes for ornamenting a Handel G-major Violin Sonata slow movement (Baroque, 1730s): Note 1 plans 'Begin the cadential trill on beat 3 from the upper neighbor, add one crisp lower mordent on the opening dotted quarter, and keep unslurred eighths gently articulated'; Note 2 plans 'Add continuous slides between every interval and heavy Irish five-note rolls on every bar.' Which note demonstrates repertory-grounded ornamentation?",
      choices: [
        "Note 2, because mixing folk rolls and continuous slides makes Baroque sonatas sound livelier and more modern.",
        "Neither note, because Baroque violinists played strictly what was printed without ever adding trills or mordents.",
        "Note 1, because its upper-note trill, lower mordent, and crisp attack match Baroque performance practice.",
      ],
      correct: 2,
      rubric: {
        what: "selecting style-appropriate ornaments and articulations supported by historical or cultural repertory evidence",
        notYet:
          "Applies mismatched ornaments across unrelated styles or disrupts core beat and harmony when adding embellishments.",
        partly:
          "Identifies common ornament names (trill, mordent, cut, roll) but does not match their attack or articulation accurately to Baroque versus folk conventions.",
        yes: "Selects and justifies ornaments and articulations accurately for Baroque and traditional folk repertories while preserving underlying meter and harmonic pull, with live instrumental/vocal execution verified separately by educator observation.",
      },
    },
  },

  // 25. TRANSCRIBE TO SOFTWARE (G10 notation) — keys [1, 2, 0, 2, 1]
  "aivo.music.10.transcribe-to-software": {
    materials:
      "notation software workstation (MuseScore / Flat / Dorico / Noteflight), 8-bar recorded reference clip, score-setup checklist, and MIDI/keyboard or switch-accessible note-entry interface",
    stimulus:
      "Digital Score Transcription Workflow — 8-Measure Reference Melody (Bb Major, 3/4, 96 BPM, with 1-beat Anacrusis / Pickup):\n• Step 1 — Document Setup: Treble clef | Key Signature = 2 flats (Bb, Eb) | Time Signature = 3/4 | Pickup bar = 1 quarter note (beat 3) | Tempo = 96 BPM.\n• Step 2 — Clean Notation Hygiene:\n  - Enharmonic spelling: write Eb4 (diatonic to Bb major), NEVER D#4!\n  - Beat-clear beaming in 3/4: beam eighth notes to reveal beats 1, 2, and 3 cleanly (e.g., pair eighths within beats rather than hiding beat 2 with awkward ties/beams).\n  - Barline alignment: because the pickup occupies 1 beat before m. 1, the final measure (m. 8) holds 2 beats (half note) so Pickup (1) + Final Bar (2) = 3 beats.\n• Step 3 — Playback Audit Loop: toggle software metronome ON and compare transcribed score playback phrase-by-phrase against the source recording to catch pitch, rhythm, tie, or barline drift.",
    teach:
      "Transcribing an eight-measure recorded melody into notation software goes far beyond dropping noteheads onto a screen—it requires configuring the digital score so both human performers and software playback match the recording cleanly. Before entering a single pitch, set the exact clef, key signature, time signature, tempo, and any pickup (anacrusis) measure so every strong downbeat lands on beat 1 rather than shifting all eight bars off-grid. During entry, uphold engraving clarity: use diatonic enharmonic spelling matching the key signature (writing Eb instead of D# in Bb major), group eighth-note beams cleanly to expose the meter, and use ties across beats or barlines properly. Finally, play your digital score back alongside the metronome and original recording to catch and fix even subtle rhythm or pitch mismatches.",
    guided: {
      prompt:
        "Inspect Step 1 and Step 2 of the Digital Score Transcription Workflow above. The recorded 8-bar melody in Bb major (3/4) starts on a 1-quarter-note pickup before the first strong downbeat. What happens if a student omits the pickup-bar setting and enters that opening note on beat 1 of measure 1?",
      choices: [
        "Nothing changes musically because notation software ignores barline accents during playback.",
        "Every strong downbeat across all eight bars shifts one beat late, breaking 3/4 alignment.",
        "The software automatically converts the key signature from Bb major into F major to adjust.",
      ],
      correct: 1,
      hint: "Trace where the true downbeat lands if a beat-3 pickup is placed onto beat 1 of measure 1.",
    },
    practice: {
      prompt:
        "While entering notes via MIDI keyboard into a Bb-major (2 flats: Bb, Eb) digital score, the software spells scale degree 4 as D#4 instead of Eb4 in measure 3. Even though D#4 and Eb4 sound identical in MIDI playback, why should you respell D#4 as Eb4?",
      choices: [
        "Because D#4 plays back at half the duration of Eb4 inside standard notation software.",
        "Because MIDI keyboards cannot trigger flat pitches unless tempo stays below 80 BPM.",
        "Because Eb4 fits Bb major's key signature cleanly, whereas D#4 adds a confusing accidental.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each notation-software check during an 8-bar transcription to the specific digital-score defect it prevents.",
      pairs: [
        [
          "Configure a 1-beat pickup (anacrusis) bar before m. 1",
          "Prevents every downbeat from shifting off-grid across all 8 bars",
        ],
        [
          "Respell MIDI-entered D#4 to Eb4 in a Bb-major score",
          "Eliminates confusing enharmonic accidentals outside the key signature",
        ],
        [
          "Group eighth-note beaming cleanly by beat in 3/4",
          "Keeps beats 1, 2, and 3 visually readable for live performers",
        ],
        [
          "Run software playback with metronome click against the recording",
          "Catches missed ties, shifted rhythms, and octave or pitch slips",
        ],
      ],
    },
    check: {
      prompt:
        "On playback audit of an 8-bar 4/4 transcription, measures 1–4 match the recording tightly, but starting at measure 5 every note sounds half a beat early compared to the reference track. Which transcription error in measure 4 most likely caused that persistent half-beat shift?",
      choices: [
        "Entering an eighth value instead of a quarter (or missing a tied eighth) in m. 4, shifting later notes early.",
        "Changing the printed dynamic marking in measure 4 from mezzo-forte down to mezzo-piano.",
        "Placing a smooth phrasing slur over two contrasting quarter notes inside measure 3.",
      ],
      correct: 0,
    },
    reteach:
      "Think of entering a melody into notation software like typing a clean architectural blueprint into CAD software. If your foundation grid is misaligned—wrong meter, missing pickup bar, or wrong tempo—every wall you draw afterward lands slightly crooked even if the individual bricks look fine. Set up clef, key, meter, pickup, and tempo first; enter notes using clean diatonic spelling and beat-clear beaming; then hit Play with the click on and compare bar by bar against the original audio until both tracks lock seamlessly.",
    transfer: {
      setting: "In a school songwriting archive project",
      prompt:
        "A classmate hums an original 8-bar chorus in G major (4/4, 108 BPM) into a voice memo, and asks you to produce a clean digital lead sheet in notation software for the band. One sustained melody note holds across beat 4 of bar 2 into beat 1 of bar 3. How should you notate that sustained pitch in software?",
      choices: [
        "Delete the barline separating bar 2 and bar 3 so a single half note floats freely across eight beats.",
        "Enter a staccato quarter note on beat 4 of bar 2 followed by a quarter rest on beat 1 of bar 3.",
        "Write a quarter on bar 2 beat 4 tied (not slurred) to the same pitch on bar 3 beat 1.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect a student's completed 8-bar digital transcription of the Bb-major (3/4, 96 BPM, 1-beat pickup) recording: pickup bar holds 1 quarter note; mm. 1–7 hold 3 beats each with beat-clear beaming; m. 8 holds a 2-beat half note (completing the pickup); all notes use Bb/Eb diatonic spelling; and playback aligns measure-for-measure with the reference clip. Which evaluation fits this work?",
      choices: [
        "Measure 8 is incomplete and needs an added quarter rest because pickup measures never borrow duration from the final bar.",
        "The digital score meets every standard for software setup, notation hygiene, and playback accuracy.",
        "The score must remove the key signature and write individual flat signs on every B and E to improve software readability.",
      ],
      correct: 1,
      rubric: {
        what: "configuring notation software accurately, applying clean beaming/enharmonic/tie hygiene, and auditing playback against a recorded 8-bar melody",
        notYet:
          "Enters notes without matching key, meter, tempo, or pickup setup, leaving barlines shifted or enharmonic spellings garbled.",
        partly:
          "Captures general pitch contour and basic rhythms in software, though beaming, ties across barlines, or enharmonic spelling need cleanup.",
        yes: "Sets up key, meter, tempo, and pickups accurately, applies clean beaming/ties/enharmonic spelling, and verifies accuracy via playback audit, with final exported digital score evaluated separately by educator rubric.",
      },
    },
  },

  // 26. VOICE LEADING BASICS (G10 harmony) — keys [0, 2, 1, 0, 2]
  "aivo.music.10.voice-leading-basics": {
    materials:
      "SATB 4-part voice-leading matrix (C, G, and F major), grand-staff notation worksheet, keyboard/chorale playback tool, and AAC voice-motion cards",
    stimulus:
      "Verified 4-Part SATB Voice-Leading Matrix — I – IV – V – I in C Major (Root Position, Doubled Roots):\n• Chord 1 [I  — C major: C–E–G]: Bass C3 | Tenor G3 | Alto C4 | Soprano E4\n• Chord 2 [IV — F major: F–A–C]: Bass F2 | Tenor A3 | Alto C4 | Soprano F4\n  → Rule 1 (Common Tone): I and IV share C → KEEP C4 stationary in the Alto; Tenor steps up G3→A3 (+M2), Soprano steps up E4→F4 (+m2).\n• Chord 3 [V  — G major: G–B–D]: Bass G2 | Tenor G3 | Alto B3 | Soprano D4\n  → Rule 2 (No Common Tone — Contrary Motion!): IV (F–A–C) and V (G–B–D) share ZERO notes. Because Bass steps UP (F2→G2), ALL THREE upper voices move DOWN to nearest chord tones (T: A3→G3, A: C4→B3, S: F4→D4) — preventing parallel 5ths and parallel 8ves!\n• Chord 4 [I  — C major: C–E–G]: Bass C3 | Tenor G3 | Alto C4 | Soprano E4\n  → Rule 3 (Common Tone + Leading Tone): V and I share G → KEEP G3 in Tenor; Leading Tone B3 in Alto resolves UP a half step to C4; Soprano steps up D4→E4.",
    teach:
      "Smooth voice leading turns a stiff block of disconnected chords into four independent, singable melodic lines moving gracefully together. Connecting root-position I – IV – V – I across SATB voices (Soprano, Alto, Tenor, Bass) follows three crisp principles. First, whenever two successive chords share a common tone—such as C between I and IV, or G between V and I—keep that shared pitch in the exact same voice while the remaining upper voices move by the smallest possible steps. Second, when moving from IV to V (adjacent roots with zero common tones), move all three upper voices in contrary motion—opposite the bass step—to avoid hollow parallel fifths and parallel octaves. Third, always resolve the dominant's leading tone upward by half step into tonic when returning to I.",
    guided: {
      prompt:
        "Examine the transition from Chord 1 (I: C3–G3–C4–E4) to Chord 2 (IV: F2–A3–C4–F4) in the SATB Matrix above. Which voice holds the common tone between I and IV, and how do the other two upper voices move?",
      choices: [
        "Alto holds common tone C4 while Tenor steps G3→A3 and Soprano steps E4→F4.",
        "Soprano holds E4 stationary while Alto leaps upward by a fourth from C4 to F4.",
        "All three upper voices jump upward in parallel fifths because I and IV share no tones.",
      ],
      correct: 0,
      hint: "Find which pitch appears in both C–E–G and F–A–C, then trace that exact letter name across Chord 1 and Chord 2.",
    },
    practice: {
      prompt:
        "Now look closely at Chord 2 (IV: F2–A3–C4–F4) moving to Chord 3 (V: G2–G3–B3–D4). Why do the Tenor, Alto, and Soprano all move DOWNWARD while the Bass steps UPWARD from F2 to G2?",
      choices: [
        "Because V chords in C major stay playable only when every upper choral line drops by an octave.",
        "Because IV and V share two common tones that must exchange registers between Alto and Bass.",
        "Because IV and V share no common tones, moving upper voices down contrary to Bass avoids parallel 5ths/8ves.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each harmonic station transition in a root-position I – IV – V – I progression to its governing voice-leading rule.",
      pairs: [
        [
          "I → IV in C major (C–E–G → F–A–C)",
          "Hold common tone C in same voice; move remaining upper voices by step",
        ],
        [
          "IV → V in C major (F–A–C → G–B–D)",
          "No common tones: move all three upper voices DOWN contrary to rising Bass",
        ],
        [
          "V → I in C major (G–B–D → C–E–G)",
          "Hold common tone G in same voice; resolve leading tone B up to C",
        ],
        [
          "Moving Bass F2→G2 while Tenor moves C3→D3 and Soprano moves F4→G4",
          "Forbidden parallel 5ths and parallel 8ves to avoid",
        ],
      ],
    },
    check: {
      prompt:
        "Apply the exact same smooth voice-leading rules to G major (I = G–B–D, IV = C–E–G, V = D–F#–A). Starting on IV (Bass C3, Tenor G3, Alto C4, Soprano E4) and stepping the Bass UP to V (D3), which upper-voice voicing uses proper contrary motion with zero parallels?",
      choices: [
        "Tenor A3, Alto D4, Soprano F#4 (every upper voice shifts upward in parallel with Bass C3→D3).",
        "Tenor F#3, Alto A3, Soprano D4 (every upper voice moves downward against Bass C3→D3).",
        "Tenor G3, Alto C4, Soprano E4 (holding all three upper notes unchanged over the new D3 bass).",
      ],
      correct: 1,
    },
    reteach:
      "Picture four choir singers walking calmly across a narrow bridge from station to station (I → IV → V → I). Good voice leading obeys the 'lazy-but-polite' principle: if your current note already belongs to the next chord, stay right where you are (hold the common tone!). If you must move, take the tiniest step to an available chord tone. And at the one tricky crossing with zero shared notes—IV stepping up to V—all three upper singers step smoothly downhill while the bass steps uphill, keeping every voice independent without sliding together in parallel octaves or fifths.",
    transfer: {
      setting: "In a choir-arrangement proofreading session",
      prompt:
        "You are checking a peer's 4-part chorale cadence in F major (I = F–A–C, IV = Bb–D–F, V = C–E–G): Chord 1 [I]: F2–F3–A3–C4; Chord 2 [IV]: Bb2–F3–Bb3–D4; Chord 3 [V]: C3–E3–G3–C4; Chord 4 [I]: F2–F3–A3–C4. Which voice-leading check confirms this F-major progression is textbook-clean?",
      choices: [
        "Tenor holds F3 (I→IV), upper voices drop contrary to Bass (IV→V), Soprano holds C4 and E3 resolves up to F3.",
        "It breaks voice leading because Tenor holds common tone F3 across I→IV instead of leaping cleanly up to Bb3.",
        "It breaks voice leading at V→I because Soprano holds C4 stationary while Tenor drops leading tone E3 down to D3.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two student solutions for connecting IV (F2–A3–C4–F4) → V (G major) → I (C major): Solution 1 moves IV→V via G2–B3–D4–G4 (all four voices rising together) then jumps to I; Solution 2 moves IV→V via G2–G3–B3–D4 (contrary motion) then holds G3 in Tenor and resolves B3→C4 and D4→E4 into I (C3–G3–C4–E4). Which critique identifies the error in Solution 1 and the strength of Solution 2?",
      choices: [
        "Solution 1 is stronger because shifting all four vocal lines upward together creates brighter choral projection.",
        "Both solutions are equally sound because root-position triads cannot create parallel octaves or parallel fifths.",
        "Solution 1 creates parallel 8ves/5ths on IV→V, whereas Solution 2 uses contrary motion, holds G3, and resolves B3→C4.",
      ],
      correct: 2,
      rubric: {
        what: "connecting root-position I–IV–V–I chords with common-tone retention, stepwise motion, IV→V contrary motion, and proper leading-tone resolution",
        notYet:
          "Shifts all four voices in parallel blocks (producing parallel 5ths/8ves) or leaps unnecessarily instead of holding common tones.",
        partly:
          "Holds common tones across I→IV and V→I cleanly but moves upper voices in parallel with the bass across IV→V.",
        yes: "Connects I–IV–V–I smoothly across SATB voices by retaining common tones, applying contrary motion on IV→V to prevent parallel 5ths/8ves, and resolving the leading tone upward to tonic, with full written/played chorale verified separately by educator rubric.",
      },
    },
  },
};

