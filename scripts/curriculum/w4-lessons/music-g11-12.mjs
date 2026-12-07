/**
 * Wave 4 bespoke skill-lesson source for shard `music-g11-12` (26 Grades 11–12
 * High-School Music skills across listening, pitch-melody, notation, harmony,
 * dynamics-expression, rhythm-meter, and composition).
 *
 * Compiled by `scripts/curriculum/k12-9-wave4-lesson-packs.mjs` into:
 *   - `music-g11-lessons-fall-2026.ts` (13 Grade 11 skills, 104 activities)
 *   - `music-g12-lessons-fall-2026.ts` (13 Grade 12 skills, 104 activities)
 *
 * Upholds R11–R15 invariants: college-and-career-ready music theory, formal
 * analysis, orchestration, engraving, acoustics, DAW workflow, copyright ethics,
 * and culturally attributed repertory; exact per-grade key balance across 0/1/2;
 * balanced choice lengths; honest recognition checks (R12 — original vocal or
 * instrumental performance is evaluated separately with educator observation
 * and rubric); and equitable voice, acoustic/adapted instrument, digital
 * controller, switch, and AAC access.
 */

export const lessons = {
  // =========================================================================
  // GRADE 11 — 13 SKILLS
  // =========================================================================

  // 1. AURAL FORM DIAGRAM (G11 listening) — keys [0, 1, 2, 0, 1]
  "aivo.music.11.aural-form-diagram": {
    materials:
      "timestamped audio-player log, blank form-timeline grid, colored cadence markers (PAC, HC, IAC), and visual section-label cards or AAC board",
    stimulus:
      "Timestamped Listening Log — Unfamiliar Classical Keyboard Movement (F major, 4/4, Allegro):\n• 0:00–0:24: Theme 1 opens in F major and closes on a C-major Half Cadence (HC).\n• 0:24–0:42: Driving eighth-note bridge introduces B-natural and lands firmly in C major.\n• 0:42–1:10: Lyrical Theme 2 enters in C major and seals the section with a C-major Perfect Authentic Cadence (PAC).\n• 1:10–1:52: Short fragments of Theme 1 shift through D minor and G minor before holding a long C-major dominant pedal.\n• 1:52–2:46: Theme 1 returns in F major; the bridge stays centered in F major, and Theme 2 returns in F major ending on an F-major PAC.\n• 2:46–3:04: Closing flourish holds an F tonic pedal to the final chord.",
    teach:
      "Mapping an unfamiliar piece before seeing a score means tracking three clear landmarks across time: themes, key centers, and cadences. First, log exact timestamps whenever a main melody enters, returns, or gives way to new material. Next, check whether each phrase pauses with open tension (a half cadence on V) or closes with settled arrival (a perfect authentic cadence on I). When a contrasting theme first appears in the dominant key and later returns resolved inside the home key, that harmonic plan marks sonata-allegro form rather than simple ternary repetition.",
    guided: {
      prompt:
        "Inspect the listening log from 0:00 to 3:04. Which formal diagram accurately labels the sections and key trajectory?",
      choices: [
        "Sonata-allegro form: Exposition (I to V), Development (vi/ii to V pedal), Recapitulation (both themes in I), and Coda",
        "Five-part rondo form: recurring F-major refrain alternating with two unrelated minor episodes and a quiet fade-out ending",
        "Strophic variation form: one single F-major theme repeated five times with heavier ornamentation and zero key departure",
      ],
      correct: 0,
      hint: "Track where Theme 2 first arrives in the dominant key (C major) and where both themes later resolve together in the tonic key (F major).",
    },
    practice: {
      prompt:
        "An audio log shows three clear spans: 0:00–0:48 states a lyrical A-minor melody ending on a PAC; 0:48–1:32 shifts to C major with crisp dotted rhythms; 1:32–2:20 repeats the opening A-minor melody verbatim. Which form matches these landmarks?",
      choices: [
        "Through-composed form, because each phrase introduces fresh melodies without bringing back any earlier thematic ideas",
        "Ternary form (ABA), because two self-contained tonic statements frame a contrasting middle section in a new key",
        "Twelve-bar blues form, because three four-measure phrases cycle continuously over dominant-seventh harmonic changes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each musical landmark heard on a recording with the structural label it supports on a listening map.",
      pairs: [
        [
          "Closing phrase pauses on a V chord with lingering expectation",
          "Half Cadence (HC)",
        ],
        [
          "Brief fragments shift across minor keys before a sustained V pedal",
          "Development section",
        ],
        [
          "Main refrain returns between contrasting episodes in an ABACA plan",
          "Rondo form",
        ],
        [
          "Opening theme and contrasting theme both conclude in the home key",
          "Recapitulation",
        ],
      ],
    },
    check: {
      prompt:
        "During a first listening pass, a student draws a new section line every four seconds whenever the instrument plays louder. Why does that habit weaken a formal diagram?",
      choices: [
        "Dynamic swells always confirm a full key modulation and therefore require separate Roman numerals on every measure",
        "Accurate formal diagrams exclude all timing stamps and rely strictly on Italian tempo headings from the top margin",
        "Surface volume shifts happen inside one phrase, whereas true section boundaries align with cadences, keys, or themes",
      ],
      correct: 2,
    },
    reteach:
      "Think of a listening map as an architectural floor plan sketched while walking through a building. Loudness or ornament is only paint on the wall; cadences and key shifts are the real doorways between rooms. On pass one, mark only big doorways where a melody finishes cleanly and a fresh texture opens. On pass two, compare whether each room revisits earlier themes or resolves a contrasting theme back into the home key.",
    transfer: {
      setting: "for a radio-broadcast program timeline",
      prompt:
        "A student host adds chapter markers for a baroque dance movement whose first repeated half moves from D major to A major, and whose second half visits B minor before returning the opening theme in D major. Which formal label belongs in the broadcast guide?",
      choices: [
        "Rounded binary form (||: A :||: B A' :||), where a two-part tonal plan returns the opening theme in tonic",
        "Continuous canon form, where every voice imitates one melody at a fixed time delay with no tonal shift",
        "Theme-and-variations form, where the harmonic progression stays locked in D major across both halves",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two juniors map the F-major log above. Elena logs 0:00 (Theme 1, F major, HC), 0:42 (Theme 2, C major, PAC), 1:10 (Development in D minor and G minor to C pedal), 1:52 (Recapitulation in F), and 2:46 (Coda). Marcus writes '0:00 fast part, 1:10 moody part, 1:52 fast part again.' Why does Elena's diagram meet Grade 11 standards?",
      choices: [
        "Marcus's map is stronger because plain mood labels avoid technical bias and leave key areas open to personal taste",
        "Elena's map ties exact timestamps to themes, keys, and cadences so another musician can verify the form",
        "Both maps meet the same bar because neither student examined a printed score before finishing the timeline",
      ],
      correct: 1,
      rubric: {
        what: "diagramming large-scale musical form by timestamping themes, tonal centers, and cadence arrivals",
        notYet:
          "Lists general mood or volume impressions without marking clear section boundaries, tonal shifts, or cadence arrivals.",
        partly:
          "Identifies main section returns and approximate timestamps but omits cadence types or mislabels tonal departures.",
        yes: "Produces an accurate, timestamped formal diagram coordinating themes, key areas, and cadences, with live aural dictation verified separately by educator observation.",
      },
    },
  },

  // 2. CHROMATIC MELODIES (G11 pitch-melody) — keys [2, 0, 1, 2, 0]
  "aivo.music.11.chromatic-melodies": {
    materials:
      "annotated G-major melodic staff strip, tonic drone playback app, keyboard or MIDI pitch grid, and chromatic-tone reference card",
    stimulus:
      "Chromatic Melody Excerpt (Key of G major: 1 sharp F#, 4/4 time, Tempo = 84 BPM):\n• m. 1: G4 (bt 1) – G#4 (bt 2) – A4 (bt 3) – B4 (bt 4)\n• m. 2: C5 (bt 1) – C#5 (bt 2) – D5 (bt 3–4, half note)\n• m. 3: B4 (bt 1) – A#4 (bt 2) – B4 (bt 3) – A4 (bt 4)\n• m. 4: G4 (bt 1–2, half note) – F#4 (bt 3) – G4 (bt 4)\nHarmonic frame: Tonic triad G–B–D anchors strong beats (m. 1 bt 1, m. 2 bt 3, m. 3 bt 1 & 3, m. 4 bt 1 & 4).",
    teach:
      "Chromatic non-chord tones add vivid color and half-step pull to a melody without uprooting the home key. A chromatic passing tone fills a whole step moving in one direction, such as G4 climbing through G#4 into A4. A chromatic neighbor tone steps a half step away from a diatonic pitch and returns straight back, as in B4 dipping to A#4 and resolving to B4. Good spelling clarifies melodic direction: sharps suit rising passing tones and lower neighbors, while flats suit falling lines. Anchoring strong beats on tonic-triad pitches keeps the key center solid.",
    guided: {
      prompt:
        "Inspect measures 1 and 3 of the G-major excerpt. How do G#4 (m. 1, beat 2) and A#4 (m. 3, beat 2) function differently?",
      choices: [
        "Both pitches establish a lasting key shift into B major by cancelling the G-major key signature permanently",
        "G#4 acts as a lower chromatic neighbor returning to G4, while A#4 steps downward from B4 toward A4 in m. 3",
        "G#4 is an ascending chromatic passing tone linking G4 to A4, while A#4 is a lower chromatic neighbor decorating B4",
      ],
      correct: 2,
      hint: "Compare the pitches right before and after each accidental: passing tones move straight through, while neighbors leave and return to the same note.",
    },
    practice: {
      prompt:
        "A composer writes a descending line in F major from A4 down to G4 with a chromatic passing tone on the offbeat. Which spelling accurately displays downward pull toward G4?",
      choices: [
        "A4 – Ab4 – G4, using a flatted passing tone to signal downward half-step motion",
        "A4 – G#4 – G4, because sharps always improve sight-reading clarity regardless of melodic contour",
        "A4 – Gb4 – G4, because a lowered seventh degree replaces the diatonic tonic in falling phrases",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each three-note melodic motion in D major (F#, C#) by the exact chromatic embellishment it shows.",
      pairs: [
        [
          "D4 – D#4 – E4",
          "Ascending chromatic passing tone",
        ],
        [
          "A4 – G#4 – A4",
          "Lower chromatic neighbor tone",
        ],
        [
          "B4 – Bb4 – A4",
          "Descending chromatic passing tone",
        ],
        [
          "E4 – F4 – E4",
          "Upper chromatic neighbor tone",
        ],
      ],
    },
    check: {
      prompt:
        "While rehearsing a chromatic line in Bb major against a keyboard or synth, a player drifts flat whenever a lower chromatic neighbor enters. Which practice fix restores key stability?",
      choices: [
        "Delete every chromatic accidental during rehearsal and skip those measures completely during performance",
        "Hold a quiet Bb drone while isolating each accidental and checking its half-step return to the chord tone",
        "Raise the rehearsal tempo sharply so chromatic pitches go by before anyone hears pitch-center drift",
      ],
      correct: 1,
    },
    reteach:
      "Picture a diatonic scale as solid stepping-stones across a stream, with the tonic triad standing tallest above the water. Chromatic pitches work like narrow half-step bridges tucked between stones or leaning tightly against one edge. Pausing heavily on a narrow bridge without aiming for the next stone makes your key center slip. Rehearsed over a steady tonic drone, each raised pitch leans cleanly upward like a temporary leading tone, and each lowered pitch leans smoothly downward into its home stone.",
    transfer: {
      setting: "in a jazz-combo ballad transcription",
      prompt:
        "You sequence a chromatic pickup in C major (E4 -> F4 -> F#4 -> G4, then G4 -> F#4 -> G4) in a DAW piano roll and print a lead sheet. Which notation choice keeps C major clarity intact?",
      choices: [
        "Change the key signature to G major for one bar so F#4 appears as a permanent diatonic scale degree",
        "Respell every F#4 as Gb4 so both ascending passing motion and lower-neighbor motion point downward away from G4",
        "Spell F#4 with a sharp to show upward pull into G4 while landing G4 squarely on the strong downbeat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two juniors plan practice for the G-major excerpt in the stimulus. Noah marks G4, B4, and D5 as tonic anchors, labels G#4 and C#5 as ascending passing tones and A#4 as a lower neighbor, and practices over a G drone before checking live tuning with his teacher. Priya rewrites A#4 as Bb4 and practices detached without harmonic reference. Whose plan preserves the tonic center?",
      choices: [
        "Noah's plan, because tonic anchors and directional chromatic spelling keep key orientation clear",
        "Priya's plan, because changing A#4 to Bb4 removes chromatic tension and turns G major into G minor",
        "Neither plan, because chromatic accidentals automatically erase any home key until the final bar",
      ],
      correct: 0,
      rubric: {
        what: "analyzing, spelling, and planning accurate realization of chromatic passing and neighbor tones while preserving tonal center",
        notYet:
          "Confuses passing tones with neighbor tones, uses misleading enharmonic spellings, or loses sight of structural tonic pitches.",
        partly:
          "Identifies chromatic tones accurately in score reading but omits directional spelling rules or a concrete tonic-anchoring strategy.",
        yes: "Correctly classifies chromatic passing and neighbor tones, applies directional spelling, and pairs score analysis with drone-anchored pitch-center strategies, with live vocal or instrumental performance evaluated separately by educator observation.",
      },
    },
  },

  // 3. CONTEXT SHAPES HEARING (G11 listening) — keys [1, 2, 0, 1, 2]
  "aivo.music.11.context-shapes-hearing": {
    materials:
      "credited historical program dossier, comparative listening organizer (context fact vs. specific heard feature), and score excerpt cards",
    stimulus:
      "Cultural Context Dossier — Florence Price, Symphony No. 1 in E minor (1932), Movement III ('Juba Dance'):\n• Historical Context: Completed in 1932, the symphony won first prize in the Rodman Wanamaker Competition and was premiered by the Chicago Symphony Orchestra in June 1933—the first symphony by a Black woman performed by a major American orchestra.\n• Cultural Lineage: Juba (pattin' juba) originated in enslaved African American communities in the American South, where restrictions on drums led musicians to generate syncopated polyrhythms through hand-clapping, thigh-slapping, and foot-stomping.\n• Specific Musical Choices: In the classical third-movement scherzo slot, Price embeds buoyant off-beat syncopations, call-and-response woodwind/string interplay, pentatonic melodic turns, and crisp percussive accents (woodblock and snare/celesta colors) inside a disciplined orchestral form.",
    teach:
      "Historical and cultural context changes how you listen only when you tie a verified fact directly to a specific sound in the piece. Listing a composer's birth year or prize history adds biography, yet leaves your ears unchanged unless you ask how community practices, venues, or social history shaped rhythm, timbre, or form. In Florence Price's 'Juba Dance,' learning about pattin' juba alerts you to hear crisp off-beat jabs and call-and-response exchanges as deliberate African American rhythmic voice inside symphonic architecture. Honest scholarship always credits cultural lineages accurately and tests contextual claims against audible details.",
    guided: {
      prompt:
        "Using the dossier on Florence Price's 'Juba Dance,' which statement connects cultural context directly to one specific heard choice?",
      choices: [
        "Because Florence Price was born in Arkansas and studied in Boston, Movement III sounds lively and upbeat to listeners today",
        "Knowing pattin' juba highlights why Price weaves crisp off-beat jabs and call-and-response into a symphonic scherzo",
        "Winning the 1932 Wanamaker competition proves that every American third movement written in the 1930s featured woodblocks",
      ],
      correct: 1,
      hint: "Select the claim that links a specific historical practice from the dossier to an exact rhythmic or textural feature you can actually hear.",
    },
    practice: {
      prompt:
        "A listener trained mainly on Western symphonies hears a Central Javanese gamelan gongan cycle for wayang kulit shadow theater and calls it repetitive because it never modulates to a dominant key. How does reliable cultural context redirect listening?",
      choices: [
        "It confirms that gamelan ensembles lack structured musical form and rely mostly on sudden volume contrasts",
        "It shows that Western tonic-dominant progressions should be added mentally to follow Indonesian bronze percussion",
        "It highlights colotomic gong cycles, interlocking kotekan parts, and tempo or density shifts shaping dramatic scenes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each attributed historical or cultural setting with the specific heard feature that context trains a listener to notice.",
      pairs: [
        [
          "J. S. Bach's Leipzig Lutheran church cantatas (1720s)",
          "Familiar congregational chorale tunes woven into polyphonic text-painting",
        ],
        [
          "Regional Mexican mariachi son jalisciense dance repertory",
          "Alternating 6/8 and 3/4 sesquiáltera cross-rhythms driving zapateado footwork",
        ],
        [
          "Florence Price's 1932 Chicago symphonic premiere context",
          "African American Juba syncopation and pentatonic turns in orchestral form",
        ],
        [
          "Javanese court wayang kulit gamelan accompaniment",
          "Cyclic bronze gong markers guiding drama through tempo and density shifts",
        ],
      ],
    },
    check: {
      prompt:
        "Which research habit best guards a student presenter against stereotyping when explaining a musical work's cultural context?",
      choices: [
        "Cite reliable sources naming the exact region, era, and musical practice instead of speaking for an entire continent",
        "Avoid mentioning any community history at all so the recording stays completely detached from its human creators",
        "Quote anonymous online comment threads to summarize how original audiences reacted when the work first premiered",
      ],
      correct: 0,
    },
    reteach:
      "Treat cultural context like an audio lens rather than a trivia sheet. A trivia sheet says, 'This symphony premiered in 1933.' A listening lens says, 'Because pattin' juba forged syncopated hand-and-body rhythms under drumming bans, listen at 0:18 for how strings snap the off-beats like claps while woodwinds answer back.' Run a two-part check on your presentation: verify the cultural source first, then name the exact bar or timestamp where that context reshapes what your ears catch.",
    transfer: {
      setting: "for a community concert pre-talk",
      prompt:
        "You draft a 90-second captioned introduction for a brass ensemble playing a Renaissance Venetian polychoral motet originally written for St. Mark's Basilica, which placed two choir lofts on opposite sides of the hall. Which talking point best prepares listeners?",
      choices: [
        "Recite a timeline of sixteenth-century Venetian dukes without mentioning how the brass choirs are seated on stage",
        "Point out the opposing-balcony layout so listeners track antiphonal call-and-response echoes trading left and right",
        "Tell the audience that Renaissance composers wrote softly because loud brass instruments did not exist in the 1500s",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors prepare notes for Florence Price's Movement III. Camila cites the 1933 Chicago premiere and links pattin' juba's syncopated heritage straight to Price's off-beat accents and crisp woodwind-string exchanges. Jordan copies a paragraph of general life dates without naming one rhythm, instrument, or passage. Whose work meets the Grade 11 standard?",
      choices: [
        "Jordan's notes, because comprehensive life timelines automatically explain every aspect of a composer's musical style",
        "Both sets of notes equally, because citing the correct premiere year is enough to reshape how listeners hear a symphony",
        "Camila's notes, because she pairs verified cultural history with exact audible features that actively guide listening",
      ],
      correct: 2,
      rubric: {
        what: "connecting verified cultural and historical context to specific audible musical features",
        notYet:
          "Recites general biography or unverified cultural claims without connecting context to any specific rhythm, timbre, harmony, or formal feature.",
        partly:
          "Presents accurate historical background and mentions one general trait of the piece without tying a concrete context detail to a pinpointed passage.",
        yes: "Uses accurately attributed, verified cultural-historical sources to illuminate specific audible passages and musical choices, with live presentation delivery evaluated separately by educator rubric.",
      },
    },
  },

  // 4. FOLLOW FULL SCORE (G11 notation) — keys [0, 2, 1, 0, 2]
  "aivo.music.11.follow-full-score": {
    materials:
      "16-bar condensed orchestral full-score sheet, colored theme-tracking highlighters, instrument-family order card, and digital score-playback cursor",
    stimulus:
      "Full-Score Entrance Map — Orchestral Overture Excerpt (Concert Pitch, D minor, 4/4, Allegro):\nTop-to-Bottom Score Order: [Woodwinds] Flute 1, Oboe 1, Clarinet in Bb 1, Bassoon 1 | [Brass] Horn in F 1–2, Trumpet in Bb 1, Trombone | [Percussion] Timpani (D, A) | [Strings] Violin I, Violin II, Viola (alto clef), Cello, Contrabass.\n• mm. 1–4: Cello & Bassoon introduce 4-bar Primary Theme (D3–F3–A3–G3–F3–E3–D3) in unison (mp); Violins marked tacet.\n• mm. 5–8: Oboe takes Primary Theme one octave higher (mf) while Violin II & Viola play steady eighth-note pulses; Cello drops to sustained D2–A2 bass.\n• mm. 9–12: Horn in F plays an inverted motif (f) answered in canon two beats later by Clarinet; Timpani rolls crescendo on A2.\n• mm. 13–16: Tutti (ff): Flute & Violin I double Primary Theme in octaves; Brass & Timpani punctuate beats 1 and 3.",
    teach:
      "Following a multi-staff orchestral score gets much easier once you rely on standard vertical score order instead of trying to scan twenty lines at once. Symphonic scores stack instrument choirs top to bottom: woodwinds first, brass second, percussion in the middle, and strings at the bottom—highest to lowest within each family (with horns placed above trumpets). While listening, lock your eyes onto the active melody and scan vertical barlines for sudden entrances after rests. Knowing score terms such as tacet (silent), a 2 (both paired winds in unison), divisi (strings splitting chord notes), and alto clef for viola helps you trace moving themes smoothly.",
    guided: {
      prompt:
        "According to the Full-Score Entrance Map, which instruments carry the Primary Theme in measures 5–8 and at the measure 13 tutti?",
      choices: [
        "Oboe carries the theme in mm. 5–8, and Flute plus Violin I double it in octaves in mm. 13–16",
        "Cello and Bassoon hold the theme nonstop from m. 1 through m. 16 while woodwinds remain tacet",
        "Horn in F introduces the theme in mm. 5–8, and Viola carries it solo in alto clef during mm. 13–16",
      ],
      correct: 0,
      hint: "Trace the label 'Primary Theme' across the measure table from mm. 1–4 into mm. 5–8 and finally mm. 13–16.",
    },
    practice: {
      prompt:
        "Scanning an orchestral score in standard top-to-bottom order, you see a theme marked a 2 directly beneath the Flute staff and right above the Clarinet staff. Which players enter?",
      choices: [
        "Violins I and II splitting into two independent harmonic lines below the percussion",
        "First and second Trombones answering the Timpani roll near the middle of the page",
        "Both Oboe 1 and Oboe 2 playing the printed melody together in unison on that staff",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each full-score directive or layout feature to its exact meaning during score study.",
      pairs: [
        [
          "tacet",
          "The instrument remains silent for the passage or movement",
        ],
        [
          "divisi (div.)",
          "One string section splits to divide printed chord notes",
        ],
        [
          "Alto clef (C clef centered on line 3)",
          "Standard clef for Viola between Violin II and Cello",
        ],
        [
          "Standard vertical choir order",
          "Woodwinds, Brass, Percussion, then Strings top to bottom",
        ],
      ],
    },
    check: {
      prompt:
        "At measure 9 of the map, Horn in F enters with an inverted motif, Clarinet answers two beats later, and Timpani starts a roll on A2. What visual move keeps you aligned across those staves?",
      choices: [
        "Read only the top Flute staff on every page even when Flute rests across eight straight bars",
        "Scan the m. 9 barline across brass, woodwinds, and timpani, marking each active entry ahead of time",
        "Wait until m. 16 finishes before checking which instruments entered during the middle measures",
      ],
      correct: 1,
    },
    reteach:
      "Picture a full orchestral score as a multi-lane highway photographed from overhead at numbered mile markers—the barlines. Every instrument keeps its own fixed lane from Flute at the top down to Contrabass at the bottom, and empty rests show open pavement. Rather than staring at blank lanes, draw bright arrows whenever the theme jumps choirs: Cello and Bassoon at m. 1, up to Oboe at m. 5, into Horn and Clarinet canon at m. 9, and out to Flute plus Violin I at m. 13.",
    transfer: {
      setting: "as a pit-orchestra cue assistant",
      prompt:
        "During musical-theater rehearsal, the conductor asks you to track a leitmotif jumping between Pit Strings, Reed 1, and Brass on a 12-staff score before lighting cues fire. Which workflow builds the sharpest cue sheet?",
      choices: [
        "Highlight each motif entry at exact bar numbers with rehearsal letters so lighting and podium cues stay synced",
        "Erase accompaniment staves from the printed score so only single-line vocal lyrics remain visible on the podium",
        "Time lighting cues strictly by stopwatch seconds because live theater pit tempos never shift across shows",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Using the 16-bar score map in the stimulus, which notebook summary accurately tracks the Primary Theme and score geography?",
      choices: [
        "Strings sit at the top of the score, Violin I opens the theme in m. 1, and Timpani doubles the main melody in m. 9",
        "The theme stays inside the woodwind choir from m. 1 to m. 16 while brass, timpani, and strings remain tacet throughout",
        "Bassoon/Cello launch (1–4), Oboe raises an octave (5–8), Horn/Clarinet invert (9–12), and Flute/Violin I double at m. 13",
      ],
      correct: 2,
      rubric: {
        what: "tracking migrating themes, entrances, and orchestration details across a multi-staff full score",
        notYet:
          "Loses measure alignment across staves or misidentifies instrument-family score order and entrance locations.",
        partly:
          "Locates opening and tutti entrances accurately but misses mid-excerpt handoffs, score directives, or instrument family placement.",
        yes: "Consistently tracks themes, entrances, clefs, and score directives across multi-staff orchestral layouts, with real-time score-following during live playback verified separately by educator observation.",
      },
    },
  },

  // 5. HEAR MODULATIONS (G11 harmony) — keys [1, 0, 2, 1, 0]
  "aivo.music.11.hear-modulations": {
    materials:
      "annotated harmonic-progression comparison sheet, Circle of Fifths chart, keyboard/DAW chord-audition tool, and Roman-numeral pivot organizer",
    stimulus:
      "Harmonic Comparison — Two 8-Measure Progressions Starting in D Major (Key Signature: F#, C#):\n• Excerpt X: m.1 D (I) | m.2 G (IV) | m.3 E7 (V7/V, introduces G#) | m.4 A (V) | m.5 G (IV, G-natural returns) | m.6 Em7 (ii7) | m.7 A7 (V7) | m.8 D (PAC in D major).\n• Excerpt Y: m.1 D (I) | m.2 Bm (vi in D = ii in A, pivot chord) | m.3 E7 (V7 in A, introduces G#) | m.4 A (I in A) | m.5 D (IV in A) | m.6 Bm7 (ii7 in A) | m.7 E7 (V7 in A) | m.8 A (PAC in A major).",
    teach:
      "Recognizing a true modulation means separating a brief secondary emphasis (tonicization) from a settled shift to a new key. In a tonicization, one chromatic chord spotlights a neighbor chord—such as E7 leaning into A inside D major—before original scale tones promptly return and close in the home key. A genuine modulation typically crosses a shared pivot chord, sustains the new key's defining accidental (like G# for A major or a raised leading tone for a relative minor), and confirms the new tonic with a cadence. Dominant and relative key shifts anchor most tonal repertoire.",
    guided: {
      prompt:
        "Compare Excerpt X and Excerpt Y in the stimulus. What proves Excerpt Y modulates to A major while Excerpt X only tonicizes A?",
      choices: [
        "Excerpt X avoids using any E7 chord altogether, whereas Excerpt Y adds three flat accidentals starting in measure 4",
        "Excerpt Y pivots on Bm, sustains G#, and cadences in A at m. 8, while Excerpt X restores G-natural in m. 5 and closes in D",
        "Excerpt Y remains strictly inside D major because both B minor and D major chords appear naturally in measures 1 and 5",
      ],
      correct: 1,
      hint: "Check what happens after measure 4 in each excerpt: does G-natural cancel the shift, or does a full cadence confirm A major as the new tonic?",
    },
    practice: {
      prompt:
        "A chorale opens in Bb major (Bb, Eb) and modulates cleanly to its relative minor key by measure 8. Which new key and confirming cadence should you expect?",
      choices: [
        "G minor, confirmed by raised leading tone F# in D7 resolving to Gm (V7 -> i)",
        "F major, confirmed by cancelling Bb to B-natural in C7 resolving to F (V7 -> I)",
        "Eb major, confirmed by lowering A-natural to Ab in Bb7 resolving to Eb (V7 -> I)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each starting key and modulation target with the accidental and dominant resolution confirming the new key.",
      pairs: [
        [
          "F major modulating to its dominant key (C major)",
          "B-natural introduced in G7 resolving to C",
        ],
        [
          "F major modulating to its relative minor (D minor)",
          "C# introduced in A7 resolving to Dm",
        ],
        [
          "C minor modulating to its relative major (Eb major)",
          "B-natural cancelled to Bb in Bb7 resolving to Eb",
        ],
        [
          "G major modulating to its dominant key (D major)",
          "C# introduced in A7 resolving to D",
        ],
      ],
    },
    check: {
      prompt:
        "In Excerpt Y, measure 2's B-minor triad works as a pivot chord between D major and A major. Why does B minor bridge both keys smoothly?",
      choices: [
        "B minor contains a chromatic G# accidental that lies outside both the D-major and A-major scales",
        "B minor acts as the dominant seventh of A major while also doubling as the tonic triad of D major",
        "B minor is diatonic in both keys, acting as vi in D major and reinterpreting smoothly as ii in A major",
      ],
      correct: 2,
    },
    reteach:
      "Picture tonicization as stepping onto a neighbor's porch for two seconds before heading straight back home, whereas modulation is moving your furniture across the street and unpacking. In D major, one G# inside an E7 chord knocks on A major's door. If G-natural returns in the very next bar and the phrase ends on D, you never moved in. Only when the new leading tone stays active and seals a cadence—such as E7 -> A in A major, or D7 -> Gm in G minor—has a true modulation landed.",
    transfer: {
      setting: "in a film-score cue breakdown",
      prompt:
        "A film cue opens in C minor (Bb, Eb, Ab), pivots on Ab major (VI in C minor = IV in Eb major), drops B-natural in favor of Bb inside Bb7, and resolves onto an Eb-major PAC at sunrise. How should the orchestrator label this shift?",
      choices: [
        "Brief tonicization of G minor, because C minor returns immediately on the downbeat after Bb7",
        "Pivot-chord modulation from C minor to its relative major (Eb major), sealed by Bb7 -> Eb",
        "Direct chromatic modulation into C major, because the cue removes every flat from the key signature",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 12-bar score starts in G major (F#). Bars 5–6 move A7 -> D (with C#), bar 7 restores C-natural in C -> G, and bars 9–12 pivot Am -> B7 (with D#) -> Em (PAC in E minor). Which analysis correctly distinguishes both events?",
      choices: [
        "Bars 5–6 briefly tonicize D major (V) before restoring G, while bars 9–12 modulate to relative minor (E minor)",
        "Bars 5–6 establish a permanent modulation to D major, while bars 9–12 return straight to G major via D#",
        "All twelve measures stay strictly inside diatonic G major with neither tonicization nor key modulation",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing confirmed modulations to the dominant or relative key from brief tonicizations using pivot chords, accidentals, and cadences",
        notYet:
          "Treats every chromatic accidental as a full key modulation or misses the confirming cadence in the destination key.",
        partly:
          "Identifies the new key center accurately on obvious shifts but confuses tonicization with modulation or omits the pivot chord.",
        yes: "Accurately distinguishes tonicization from pivot-chord modulation to dominant and relative keys using confirming accidentals and cadences, with live aural recognition verified separately by educator observation.",
      },
    },
  },

  // 6. JUSTIFY INTERPRETATION (G11 dynamics-expression) — keys [2, 1, 0, 2, 1]
  "aivo.music.11.justify-interpretation": {
    materials:
      "8-bar G-minor solo score excerpt, dual-column interpretive-claim vs. score-evidence organizer, DAW expression-curve viewer, and AAC expression cards",
    stimulus:
      "Solo Excerpt — Lyrical Romance (G minor, 3/4, Andante espressivo — for solo woodwind, string, voice, or MIDI/adapted solo instrument):\n• mm. 1–2: Ascending leap D4 -> Bb4 (p, slur, espressivo) settling gently on A4 over tonic-to-dominant pedal.\n• mm. 3–4: Sequential rise D4 -> C5 (cresc.) cresting on Eb5 (m. 4, beat 2, sfz, tenuto) over a dissonant fully diminished seventh chord.\n• mm. 5–6: Stepwise descent D5 -> C5 -> Bb4 -> A4 (dim., poco rit.) easing harmonic tension.\n• mm. 7–8: Quiet cadence F#4 -> G4 (pp, morendo, fermata on G4).",
    teach:
      "A strong personal interpretation never ignores the printed page; instead, it makes expressive choices inside the score's boundaries and backs every decision with musical evidence. Scores specify pitch and proportion far more tightly than nuance, leaving genuine artistic space for rubato, tone color, vibrato, and dynamic taper. Defending your reading means tying each decision directly to harmonic tension, melodic contour, phrasing, or markings like sfz, tenuto, and morendo. Whether realized on voice, acoustic instrument, or MIDI/MPE automation, persuasive interpretation unites personal voice with textual respect.",
    guided: {
      prompt:
        "Inspect measures 3–4 of the G-minor solo excerpt. Which interpretive choice is best supported by concrete score evidence?",
      choices: [
        "Play all eight measures at steady fortissimo so the solo projects boldly over any accompaniment from start to finish",
        "Skim swiftly past beat 2 of measure 4 as quietly as possible so the dissonant chord disappears without emphasis",
        "Lean warmly into the m. 4 Eb5 apex with slight breath expansion, honoring the cresc., sfz tenuto, and diminished chord",
      ],
      correct: 2,
      hint: "Look for the decision backed by all four cues converging at m. 4 beat 2: highest pitch, dynamic mark, articulation, and harmony.",
    },
    practice: {
      prompt:
        "At a jury critique, a soloist says, 'I lingered on the m. 7 F#4 before G4 because I enjoy dramatic endings.' How should they strengthen that defense against the score?",
      choices: [
        "Cut all timing flexibility because rubato contradicts every single Romantic-era solo score",
        "Link the slight F#4 stretch to its raised leading-tone pull into the pp morendo fermata",
        "Cite the metronome mark from a fast allegro concerto to justify stretching the closing bar",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each rehearsal-journal note as either a score-grounded justification or an unsupported preference.",
      pairs: [
        [
          "Warming tone color in mm. 1–2 to fit G minor, soft p, and slurred D4–Bb4 leap",
          "Score-grounded justification",
        ],
        [
          "Ignoring poco rit. in m. 6 simply because fast passages feel livelier to play",
          "Unsupported preference",
        ],
        [
          "Shaping DAW CC11 expression smoothly across mm. 5–8 to honor dim. into pp morendo",
          "Score-grounded justification",
        ],
        [
          "Adding sharp loud accents across mm. 7–8 because soft sustained cadences feel plain",
          "Unsupported preference",
        ],
      ],
    },
    check: {
      prompt:
        "Two soloists read the same classical adagio differently: Performer A keeps an intimate singing legato inside p–mf, while Performer B builds wider contrast up to f at the harmonic peak while honoring every slur and cadence. Why are both readings defensible?",
      choices: [
        "Both respect the printed structure while exercising valid expressive latitude backed by harmony and phrasing",
        "Any reading with accurate pitches and rhythms automatically qualifies as a strong musical interpretation",
        "Classical scores omit dynamic markings completely, forcing every performer to invent volume from scratch",
      ],
      correct: 0,
    },
    reteach:
      "Think of a musical score as a play script and yourself as the actor shaping a monologue. The script provides exact words, punctuation, and stage cues—just like pitches, slurs, chords, and sfz or morendo marks. Two skilled actors color the same speech differently, yet neither shouts a whispered confession or skips the climax. Frame every interpretive defense with one clean bridge: 'I chose [specific expressive action] at [measure], supported by [exact harmonic, melodic, or notated cue].'",
    transfer: {
      setting: "for a college-audition artistic statement",
      prompt:
        "An audition asks applicants to defend their interpretive plan for an unaccompanied Bach suite movement whose Baroque Urtext score prints pitches and rhythms with minimal dynamic cues. Which defense is most compelling?",
      choices: [
        "State that because Baroque scores print few dynamics, every measure must stay strictly flat at mezzo-forte",
        "Claim dynamic contrast is purely personal taste and omit any reference to harmonic sequence or dance meter",
        "Tie your terraced dynamics, phrasing, and articulation choices directly to dance meter, sequences, and cadences",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In the G-minor excerpt above, a junior plans warm legato in mm. 1–2 (p), builds urgency through mm. 3–4 into a bold sfz Eb5 over the diminished chord, and unwinds via poco rit. into the pp morendo G4 cadence. Which rubric evaluation fits this defense?",
      choices: [
        "Incomplete, because a personal interpretation must change printed rhythms and dynamics to show originality",
        "Strong, because phrasing, peak weighting, and cadential release each tie directly to printed score cues",
        "Unsupported, because writing down musical reasons interferes with spontaneous emotional performance",
      ],
      correct: 1,
      rubric: {
        what: "developing a coherent personal interpretation of a solo work and defending every expressive choice with concrete score evidence",
        notYet:
          "Describes personal preferences vaguely or proposes choices that contradict printed dynamics, phrasing, or harmonic structure.",
        partly:
          "Identifies valid expressive ideas for one or two passages but connects them inconsistently to score markings or harmonic contour.",
        yes: "Articulates a personal, unified interpretation backed by specific melodic, harmonic, and notated evidence, with live vocal, acoustic, or digital-controller realization evaluated separately by educator observation.",
      },
    },
  },

  // 7. LEAD RHYTHM GROUP (G11 rhythm-meter) — keys [0, 1, 2, 1, 0]
  "aivo.music.11.lead-rhythm-group": {
    materials:
      "16-bar rhythm-section cue chart, metronome with visual flash/haptic option, visual cue cards (Enter, Drop, Cutoff), and hand-drum or digital-pad setup",
    stimulus:
      "Rhythm-Section Cue Plan (4/4 meter, Tempo = 108 BPM, 16-Bar Layered Groove):\n• Pre-entry Count-in: Leader establishes 108 BPM with 1 silent subdivided bar, then delivers 4 unmistakable preparatory beats (gesture, vocal count, or switch-triggered light pulse).\n• Bars 1–4: Timekeeper layer (hi-hat/shaker + bass drum steady pulse).\n• Bar 4, beat 3: Leader gives a 2-beat pickup signal (gesture, vocal count, or light pulse) so Congas/Hand Drums enter cleanly on Bar 5, beat 1.\n• Bar 8, beat 4: Leader gives an upward preparatory breath/lift cue so Clave/Cowbell enters together on Bar 9, beat 1.\n• Bar 12, beat 3–4: Lowering palm/visual card signals dynamic drop from f to mp for Bar 13.\n• Bar 15, beats 1–4: Four-beat unison cadence cue prepares a crisp collective stop on Bar 16, beat 1.",
    teach:
      "Leading a drum circle or rhythm section means signaling time before events occur rather than reacting after downbeats slip. Every unified start begins with a clear count-in or preparatory beat set squarely at the target tempo so players lock onto the subdivision before beat 1. Once the groove rolls, strong leaders cue entries in advance with a pickup gesture, count, or light signal, shape volume shifts with clear visual or light signals, and frame stops with a full cadence bar. Pairing clear spatial gestures with visual beat flashes or AAC cue cards ensures seated, d/Deaf, hard-of-hearing, and nonspeaking musicians can lead and follow equally.",
    guided: {
      prompt:
        "Using the Rhythm-Section Cue Plan, when must the leader signal Clave and Cowbell so they lock onto Bar 9, beat 1?",
      choices: [
        "On Bar 8, beat 4—giving a clear advance preparatory lift right in the 108 BPM pulse",
        "Just after Bar 9, beat 1 sounds—letting players jump in once they hear the timekeeper hit the downbeat",
        "Halfway through Bar 10—allowing the clave to enter unannounced while the hand drums adjust their groove",
      ],
      correct: 0,
      hint: "Players need the preparatory cue one full beat ahead of their target downbeat so they strike together on beat 1.",
    },
    practice: {
      prompt:
        "A student leader counts '1, 2, 3, 4' slowly at 84 BPM, then abruptly starts the drum groove at 112 BPM, scattering the bass and percussion. What caused the ragged entrance?",
      choices: [
        "The rhythm section lacked enough auxiliary percussionists to follow a standard four-beat count-in",
        "The count-in pulse clashed with the real groove tempo, depriving players of a reliable preparatory beat",
        "Using a four-beat count-in usually confuses rhythm sections more than starting without any cue at all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rhythm-section leadership goal to the specific cueing technique that keeps the group unified.",
      pairs: [
        [
          "Launching the full section cleanly on Bar 1, beat 1",
          "Give a clear 4-beat count-in or visual pulse locked to target BPM",
        ],
        [
          "Layering seated hand drums on Bar 5 without rushing",
          "Cue a 2-beat pickup on Bar 4, beat 3, in tempo",
        ],
        [
          "Dropping ensemble volume from forte to mezzo-piano",
          "Lower gesture height or hold up an mp cue card before Bar 13",
        ],
        [
          "Stopping all layers cleanly on Bar 16, beat 1",
          "Signal a 4-beat cadence across Bar 15 into one crisp cutoff",
        ],
      ],
    },
    check: {
      prompt:
        "Your group includes a d/Deaf percussionist and a peer playing a switch-triggered electronic drum pad. Which leadership adjustment keeps every musician synced on entries and stops?",
      choices: [
        "Rely strictly on shouted verbal callouts from behind the drum kit while facing away from the circle",
        "Ask those players to sit out during dynamic drops and endings so acoustic players stay lined up",
        "Pair clear spatial gestures with visual or haptic beat cues in direct sight before every shift",
      ],
      correct: 2,
    },
    reteach:
      "Think of a rhythm leader as an air-traffic controller guiding planes onto one shared runway. Speaking after a plane passes the beacon invites collisions; every cue must land at least one beat early. Lock the pulse inside your body or visual metronome first, turn toward the entering player before their bar begins, lift cleanly on the preparatory beat, and frame every stop with a visible closing cadence.",
    transfer: {
      setting: "in a student jazz-funk rehearsal",
      prompt:
        "During an open 8-bar drum breakdown, bass and guitar must re-enter together on Bar 9, beat 1 right after a sudden stop on Bar 8, beat 4. Which cueing plan prevents scattered attacks?",
      choices: [
        "Freeze completely on beat 3 and assume the bassist remembers silently where Bar 9's downbeat lands",
        "Show the beat-4 break, keep the pulse visibly steady, and deliver a sharp upward prep into Bar 9, beat 1",
        "Accelerate across Bar 8 so guitarists sense the energy climbing and jump back in whenever ready",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors lead a 16-bar rhythm drill. Malik silently subdivides 108 BPM, gives a clear 4-beat multimodal count-in, cues every entering layer ahead of the barline, and leads a 4-beat cutoff cadence. Taylor starts solo without warning, gestures vaguely mid-bar, and quits abruptly. Whose protocol demonstrates Grade 11 leadership?",
      choices: [
        "Malik's protocol, because advance in-tempo cues let every player enter, shift dynamics, and stop together",
        "Taylor's protocol, because unexpected starts train rhythm players to listen closely without visual cues",
        "Both protocols equally, because drum circles normally rely on spontaneous entries rather than shared cues",
      ],
      correct: 0,
      rubric: {
        what: "planning and executing clear tempo-setting, entry, dynamic, and cutoff cues for a rhythm group",
        notYet:
          "Initiates tempo or transitions without advance preparatory cues, or gives count-ins inconsistent with the target pulse.",
        partly:
          "Sets a steady opening tempo accurately but delivers entry or cutoff cues late or omits clear visual access for all players.",
        yes: "Designs clear, accessible multimodal count-ins, advance entry signals, dynamic shifts, and decisive cutoffs locked to steady pulse, with live conducting and ensemble leading verified separately by educator observation.",
      },
    },
  },

  // 8. LEAD SECTIONAL FEEDBACK (G11 dynamics-expression) — keys [2, 0, 1, 0, 2]
  "aivo.music.11.lead-sectional-feedback": {
    materials:
      "annotated sectional score (mm. 25–32), one-variable rehearsal-cycle checklist (Diagnose -> Prescribe -> Isolate -> Verify), and balance/articulation cue cards",
    stimulus:
      "Concert Band Sectional Rehearsal Log — Chorale and Fanfare, mm. 25–32 (4/4, mf building to f):\n• Issue A (Balance): Flute/Oboe melody marked mf is buried under 2nd/3rd Trumpets and Tenor Sax sustaining inner chord tones at ff.\n• Issue B (Blend/Timbre): Clarinet section plays unison C5 with inconsistent embouchure/voicing, leaving one bright piercing tone sticking out of the core sound.\n• Issue C (Articulation): Measure 29 prints four accented staccato eighth notes; half the brass section plays them full-length marcato while the other half clips them short.",
    teach:
      "Effective sectional leadership turns vague complaints ('that sounded messy') into one sharp revision cycle peers can hear and verify right away. Strong leaders keep three ensemble concepts distinct: balance (loudness between melody, bass, and inner harmony), blend (matching tone color, vowel shape, or bow contact so unison voices fuse), and articulation (aligning attacks, note lengths, and releases). Fix one specific variable per cycle: name the exact measure and issue, give one concrete adjustment, test those few bars, and confirm aloud whether the sound improved.",
    guided: {
      prompt:
        "Review Issue A in the Sectional Rehearsal Log (mm. 25–32). Which focused cue starts a productive revision cycle?",
      choices: [
        "Ask the entire ensemble to play louder from measure 1 so the trumpets stop sounding too heavy in the mix",
        "Scold the trumpet section personally for missing dynamic marks and stop rehearsal until they memorize the chart",
        "Drop 2nd/3rd Trumpets and Tenor Sax to mp at m. 25 under the mf Flute/Oboe melody, then test mm. 25–28",
      ],
      correct: 2,
      hint: "Target one exact measure and variable (balance) with an objective adjustment the section can immediately test.",
    },
    practice: {
      prompt:
        "In Issue B, all four clarinetists hit C5 accurately at equal loudness, yet one player's bright, edgy tone cuts outside the group timbre. Which dimension is involved, and what fix works?",
      choices: [
        "Blend—sustain unison C5 softly and match dark, centered voicing until individual voices fuse into one timbre",
        "Tempo—turn on a louder metronome click until every clarinetist attacks the downbeat at the exact same instant",
        "Form—ask the arranger to split unison C5 into four different chord tones so player timbres stop overlapping",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each sectional diagnosis and cue under the main ensemble dimension it targets.",
      pairs: [
        [
          "Lowering inner harmony parts to mp so melody and bass stand out cleanly",
          "Balance",
        ],
        [
          "Matching vocal vowel shape or bow contact so a unison section sounds like one voice",
          "Blend",
        ],
        [
          "Agreeing on a crisp tongue release so staccato eighths end at the same instant",
          "Articulation",
        ],
        [
          "Scaling horn crescendos so countermelody supports without burying solo oboe",
          "Balance",
        ],
      ],
    },
    check: {
      prompt:
        "After noticing uneven staccato notes in measure 29, a student leader says: 'Fix m. 29 articulation, tune m. 26, play softer in m. 25, and swell m. 31—let's run from the top!' Why will that approach stall progress?",
      choices: [
        "Bundling four separate targets across eight bars stops players from isolating and testing whether any single fix worked",
        "Student sectional leaders are never allowed to call out measure numbers or printed dynamic marks during peer rehearsals",
        "Measure 29 cannot be isolated cleanly until the whole movement has been played nonstop at concert volume first",
      ],
      correct: 0,
    },
    reteach:
      "Picture a sectional rehearsal like troubleshooting an audio mix one fader at a time. Grabbing EQ, loudness, reverb, and pan knobs simultaneously hides which move actually cleared the muddiness. Follow four crisp steps on every stop: Pinpoint (name the exact bar and dimension—balance, blend, or articulation), Prescribe (offer one concrete adjustment), Test (isolate those 2–4 bars), and Confirm (check aloud whether the section heard the fix before moving on).",
    transfer: {
      setting: "in an a cappella vocal sectional",
      prompt:
        "You coach four singers (or adaptive MIDI-vocal parts) on a cadence where baritone drowns out the lead melody and final 't' consonants land unevenly. Which two-cycle plan resolves both issues cleanly?",
      choices: [
        "Run the whole song louder on neutral vowels without mentioning either the lead melody or final consonant timing",
        "Cycle 1: unify the 't' release on a beat-4 cutoff; Cycle 2: drop baritone to mp under lead and verify",
        "Replace printed lyrics permanently with hummed sustained chords so consonant releases never require group alignment",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review all three issues in the Sectional Log. Which written rehearsal plan best exemplifies Grade 11 sectional leadership?",
      choices: [
        "Play mm. 25–32 five times nonstop from top to bottom while urging everyone broadly to listen harder and fix slips",
        "Spend the entire sectional tuning open fifths unrelated to mm. 25–32 and save blend, balance, and articulation for later",
        "Run three focused cycles—m. 25 balance, clarinet C5 blend, and m. 29 staccato—verifying each fix in turn",
      ],
      correct: 2,
      rubric: {
        what: "leading a focused sectional revision cycle with objective, element-specific feedback on blend, balance, and articulation",
        notYet:
          "Offers vague or personal critique without isolating blend, balance, or articulation, or overloads players with unrelated fixes at once.",
        partly:
          "Identifies a real musical problem in the score but omits a concrete prescription or skips testing whether the revision worked.",
        yes: "Distinguishes blend, balance, and articulation accurately and structures concise, one-variable diagnose-prescribe-verify cycles, with live rehearsal leadership verified separately by educator observation.",
      },
    },
  },

  // 9. METRIC MODULATION (G11 rhythm-meter) — keys [1, 2, 0, 2, 1]
  "aivo.music.11.metric-modulation": {
    materials:
      "metric-modulation score excerpt, tempo-ratio calculation card, dual-tempo programmable metronome, and tactile/visual subdivision grid",
    stimulus:
      "Metric Modulation Score Excerpt (Contemporary Chamber Duet):\n• Section A (mm. 1–8): Meter = 4/4, Tempo = quarter note (♩) = 90 BPM.\n• Measures 7–8 introduce steady eighth-note triplets (3 triplet eighths per quarter beat = 270 triplet eighths per minute).\n• Barline Pivot into Section B (m. 9, Meter = 3/4): Printed equation reads [old triplet eighth note = new regular eighth note].\n• Derivation: Because the shared subdivision holds steady at 270 eighth-note attacks per minute and Section B groups 2 regular eighths per quarter beat, the new quarter-note tempo equals 270 ÷ 2 = 135 BPM (a 3:2 tempo acceleration).",
    teach:
      "Metric modulation—systematized by composers like Elliott Carter and common in modern jazz and film scoring—derives a brand-new tempo cleanly by holding one note duration completely steady across a barline while regrouping how it counts. Treat every pivot equation as an exact rate calculation: multiply the old tempo by how many shared units fit per old beat, then divide by how many fit per new beat. Holding a triplet eighth from ♩ = 90 BPM (270/min) as a regular duple eighth yields 270 ÷ 2 = 135 BPM. Practicing only the shared subdivision first—on hands, switch pad, or DAW grid—locks in both tempos seamlessly.",
    guided: {
      prompt:
        "Examine the Section A-to-B shift in the stimulus (♩ = 90 BPM, old triplet eighth = new eighth). Why does the new tempo equal exactly 135 BPM?",
      choices: [
        "Shifting from 4/4 into 3/4 automatically multiplies any starting tempo by 1.5 no matter what equation appears",
        "The shared subdivision stays at 270/min (90 × 3), and grouping 2 per new quarter yields 270 ÷ 2 = 135 BPM",
        "Triplet eighths slow down by half right at the barline before snapping back to the opening quarter-note pulse",
      ],
      correct: 1,
      hint: "Find the steady subdivision rate first (90 × 3 = 270/min), then divide by 2 new eighths per quarter beat.",
    },
    practice: {
      prompt:
        "A chamber piece in 6/8 runs at dotted quarter = 80 BPM (three eighths per beat). At m. 17, it shifts to 4/4 with old eighth = new eighth. What is the new quarter-note tempo?",
      choices: [
        "60 BPM, because switching from compound meter to simple meter reduces the beat rate by one quarter",
        "100 BPM, because moving from two macro-beats to four macro-beats adds 20 BPM to any starting tempo",
        "120 BPM, because steady eighths run at 80 × 3 = 240/min, giving 240 ÷ 2 = 120 quarter beats/min",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each starting tempo and metric-modulation equation to the exact resulting beat tempo.",
      pairs: [
        [
          "4/4 at ♩ = 90 BPM; old triplet eighth = new eighth (into 3/4)",
          "New ♩ = 135 BPM (3:2 ratio)",
        ],
        [
          "4/4 at ♩ = 96 BPM; old dotted eighth (3 sixteenths) = new quarter",
          "New ♩ = 128 BPM (4:3 ratio)",
        ],
        [
          "4/4 at ♩ = 120 BPM; old dotted quarter (3 eighths) = new quarter",
          "New ♩ = 80 BPM (2:3 ratio)",
        ],
        [
          "3/4 at ♩ = 120 BPM; old eighth = new eighth (into 6/8 dotted quarter)",
          "New dotted quarter = 80 BPM (2:3 ratio)",
        ],
      ],
    },
    check: {
      prompt:
        "In a 4/4 jazz chart at ♩ = 96 BPM, the drummer runs steady sixteenths (384/min) grouped in threes across bar 16. At bar 17, the equation reads old dotted eighth = new quarter. What new BPM results?",
      choices: [
        "128 BPM, because 384 sixteenths/min grouped in 3-sixteenth beats yields 384 ÷ 3 = 128 BPM",
        "72 BPM, because a dotted note lasts longer than a regular eighth and therefore slows the pulse",
        "144 BPM, because four sixteenths per beat divided across three measures adds 48 BPM overall",
      ],
      correct: 0,
    },
    reteach:
      "Picture a metric modulation like shifting bicycle gears while keeping the steady rate at which chain links pass the sprocket completely unchanged. That chain link is your shared duration—such as a constant eighth or sixteenth note. Keep one reliable formula on your score: New BPM = Old BPM × (pivot units per old beat) ÷ (pivot units per new beat). When ♩ = 120 BPM shifts via old triplet quarter = new quarter, 3 triplet quarters span 2 old quarters, giving 120 × 3 ÷ 2 = 180 BPM. Pulse the shared link steadily across the barline, then shift your accents cleanly.",
    transfer: {
      setting: "when programming a DAW tempo track",
      prompt:
        "You automate a metric modulation in a DAW from 4/4 at ♩ = 120 BPM into a new section where the previous bar's quarter-note triplet (3 equal notes across 2 beats) becomes the new quarter note. Which DAW tempo setting matches the math?",
      choices: [
        "Draw a gradual tempo ramp slowing smoothly from 120 BPM down to 80 BPM across four measures",
        "Leave the DAW tempo fixed at 120 BPM and quantize every note in the new section to thirty-second notes",
        "Step tempo cleanly to 180 BPM at the barline (120 × 3 ÷ 2) so each triplet quarter becomes one quarter",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A score shifts from 3/4 at ♩ = 120 BPM into 6/8 with the rule old eighth = new eighth. Which analysis computes the new dotted-quarter tempo and practice plan accurately?",
      choices: [
        "Keep the metronome fixed at 120 BPM in 6/8 and squeeze three eighth notes into every old quarter-note beat",
        "Compute 240 eighths/min ÷ 3 = 80 BPM dotted quarter, rehearsing steady eighths shifting 2-groups to 3-groups",
        "Compute 120 × 3 ÷ 2 = 180 BPM on the dotted quarter because compound 6/8 always moves quicker than simple 3/4",
      ],
      correct: 1,
      rubric: {
        what: "deriving exact tempos from metric-modulation equations and planning steady-subdivision transitions between meters",
        notYet:
          "Guesses tempo changes loosely by feel or inverts the ratio between old and new beat subdivisions.",
        partly:
          "Identifies the shared duration correctly in simple 3:2 shifts but miscalculates compound or dotted-value tempo ratios.",
        yes: "Accurately calculates resulting tempos from shared-duration equations and designs reliable subdivision-bridge practice steps, with live two-tempo realization verified separately by educator observation.",
      },
    },
  },

  // 10. REVISE AFTER READING (G11 composition) — keys [0, 2, 1, 2, 0]
  "aivo.music.11.revise-after-reading": {
    materials:
      "woodwind-quintet draft score, post-read-through revision change log (measure, part, issue, revision, rationale), instrument-range chart, and notation software",
    stimulus:
      "Read-Through Change Log — Original Woodwind Quintet Draft (Autumn Sketch, 32 measures):\n• m. 6 (Oboe): Printed low Bb3 marked ppp -> Player reported extreme risk of cracking or honking on the lowest oboe pitch at whisper volume -> Revision: Reassign low Bb3 (pp) to Bassoon and move Oboe up an octave to Bb4 (pp).\n• mm. 11–14 (Flute & Clarinet): Unbroken sixteenth-note duet for four full bars with zero rests -> Players ran out of breath mid-phrase -> Revision: Stagger brief eighth-note breath gaps on alternating weak beats so continuous motion survives.\n• m. 19 (Horn in F): Abrupt major-tenth leap G3 -> B4 at p over loud Bassoon ostinato -> Unreliable attack masked by bassoon -> Revision: Lower Bassoon to mp and reshape Horn approach through stepwise pickup into a secure fifth.\n• m. 24 (All parts): Key shift from G minor to D major lacked rehearsal mark and courtesy accidentals -> Revision: Insert Rehearsal [C] and courtesy F# / C# reminders.",
    teach:
      "A live ensemble read-through exposes realities that software MIDI playback hides—because computers never run out of air, crack on a fragile extreme note, or stumble over missing courtesy accidentals. Professional post-reading revision logs exact observations from musicians, weighs which edits solve playability bottlenecks while preserving musical intent, and documents every update clearly. Tracking measure/part, read-through finding, score change, and musical reason in a structured change log keeps version 2 organized for the next rehearsal.",
    guided: {
      prompt:
        "Check measure 6 of the Change Log, where Oboe originally held low Bb3 at ppp. Why is reassigning low Bb3 to Bassoon while raising Oboe to Bb4 stronger than changing Oboe to ff?",
      choices: [
        "It keeps the hushed dynamic and pitch line intact while placing both winds in secure, idiomatic registers",
        "It eliminates resting measures in the bassoon part so all five winds play continuously across measure 6",
        "Standard orchestral oboes cannot physically finger any pitch below middle C in chamber ensemble works",
      ],
      correct: 0,
      hint: "Choose the revision that honors the composer's quiet musical mood while respecting how real oboes respond at low Bb3.",
    },
    practice: {
      prompt:
        "During a string-quartet reading, the cellist flags measure 18 for asking a sudden pizzicato chord right after unbroken arco sixteenth notes with zero rest, causing late downbeats. Which logged fix resolves it best?",
      choices: [
        "Leave the notation untouched and instruct the cellist to play the arco sixteenths softly with less bow weight",
        "Cut the cello part out of the whole section so the viola takes over the bass line pizzicato instead",
        "Trim the final arco beat by an eighth rest (or cue Viola) to leave time for a clean pizzicato attack",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each live read-through symptom with the targeted score revision that solves the root cause.",
      pairs: [
        [
          "Flute and clarinet both run out of breath during a 4-bar sixteenth duet",
          "Stagger alternating eighth-note breath rests across the two parts",
        ],
        [
          "Players repeatedly miss F# after an abrupt m. 24 key shift",
          "Insert Rehearsal [C] and clear courtesy accidentals at the key change",
        ],
        [
          "Soft low-register flute solo vanishes beneath forte brass chords",
          "Drop brass to mp and raise flute into its projecting middle register",
        ],
        [
          "Horn player misses a fragile soft leap of a major 10th entering cold",
          "Lead into the target pitch with a stepwise pickup or secure fifth",
        ],
      ],
    },
    check: {
      prompt:
        "Why does keeping a written change log (measure, part, edit, and musical rationale) matter after revising a score from a live reading?",
      choices: [
        "It eliminates the need to distribute updated individual sheet-music parts at the next full rehearsal",
        "It ties player feedback transparently to exact score edits, preventing version mix-ups and tracking growth",
        "It ensures that notation-software MIDI audio sounds louder and brighter than acoustic instruments",
      ],
      correct: 1,
    },
    reteach:
      "Treat your first score draft like an aircraft prototype tested in a wind tunnel—the live read-through is that wind tunnel. When an oboist warns that low Bb3 cracks at ppp, or a flutist runs out of air at bar 13, that is acoustic engineering data, not rejection of your piece. Ask two questions for every logged point: 'What musical effect did I want here?' and 'What idiomatic rewrite delivers that exact sound reliably for real players?' Record the before, after, and why.",
    transfer: {
      setting: "in a film-cue scoring session",
      prompt:
        "At a live chamber session for a short film, the singer strains on a high G5 closed 'ee' vowel at pp, and the pianist hits an awkward page turn mid-arpeggio at bar 30. Which edits keep the cue expressive and playable?",
      choices: [
        "Ask the mixing engineer to repair both bottlenecks in post-production by muting bars 28–32 completely",
        "Tell the singer to belt G5 fortissimo and have the pianist drop two beats while flipping page 2",
        "Use an open vowel or lower comfortable chord tone for pp, and shift bar 30's page turn to a rest",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After a quintet reading, Hannah logs four targeted fixes—staggered breaths in mm. 11–14, low Bb3 moved to Bassoon in m. 6, lighter Bassoon under Horn in m. 19, and Rehearsal [C] with courtesy accidentals—with clear reasons. Devon leaves every note unchanged because MIDI sounded clean, editing only the cover font. Whose workflow meets Grade 11 standards?",
      choices: [
        "Hannah's workflow, because she turns live-reading evidence into idiomatic, documented revisions preserving intent",
        "Devon's workflow, because software MIDI playback models ideal acoustic balance better than live performers",
        "Neither workflow, because composers should discard and restart any draft that draws read-through suggestions",
      ],
      correct: 0,
      rubric: {
        what: "translating live read-through observations into idiomatic score revisions supported by a documented change log",
        notYet:
          "Leaves playability or notation problems unaddressed after a read-through, or edits parts randomly without documenting reasons.",
        partly:
          "Makes one or two helpful score fixes from performer feedback but omits clear rationale or leaves rehearsal/balance bottlenecks unresolved.",
        yes: "Uses live read-through evidence to execute idiomatic scoring and notation revisions with clear measure-level documentation, with original composition quality evaluated separately by educator rubric.",
      },
    },
  },

  // 11. SECONDARY DOMINANTS (G11 harmony) — keys [1, 0, 2, 0, 1]
  "aivo.music.11.secondary-dominants": {
    materials:
      "8-bar C-major secondary-dominant progression sheet, chord-spelling matrix, voice-leading arrow markers, and keyboard or DAW chord pad",
    stimulus:
      "Secondary Dominant Progression (Key of C Major, 4/4):\n• m. 1: C (I: C–E–G)\n• m. 2: A7 (V7/ii: A–C#–E–G)  ->  m. 3: Dm (ii: D–F–A)   [C# resolves up to D; G resolves down to F]\n• m. 4: D7 (V7/V: D–F#–A–C)  ->  m. 5: G (V: G–B–D)     [F# resolves up to G; C resolves down to B]\n• m. 6: E7 (V7/vi: E–G#–B–D) ->  m. 7: Am (vi: A–C–E)   [G# resolves up to A; D resolves down to C]\n• m. 8: G7 (V7: G–B–D–F)     ->  C (I: C–E–G)           [B resolves up to C; F resolves down to E]",
    teach:
      "A secondary dominant (V/x or V7/x) borrows the dominant chord of a diatonic chord other than tonic, creating energized half-step pull toward that temporary target. To build V7 of any diatonic major or minor triad, count up a perfect fifth from the target root and spell a dominant seventh chord (major third, perfect fifth, minor seventh). In C major, V7/ii is A7 (A–C#–E–G): its chromatic leading tone C# steps up to D while its seventh G steps down to F in D minor. Because a diminished triad (vii°) cannot act as a stable temporary tonic, tonal harmony tonicizes only major or minor chords (ii, iii, IV, V, vi).",
    guided: {
      prompt:
        "Inspect measures 4–5 of the C-major excerpt (D7 -> G). Which label and tendency-tone resolution describe this motion?",
      choices: [
        "II7 -> V, where chromatic F# steps downward to E and chordal seventh C leaps upward to G",
        "V7/V -> V, where raised leading tone F# steps up to G and chordal seventh C steps down to B",
        "V7/IV -> IV, where root D resolves downward to C and fifth A resolves upward to Bb",
      ],
      correct: 1,
      hint: "D sits a perfect fifth above G (V in C major); track the tritone inside D7 (F# and C) pulling inward to G and B.",
    },
    practice: {
      prompt:
        "In F major (Bb), a songwriter inserts V7/vi right before D minor (vi). Which chord spelling and resolution belong there?",
      choices: [
        "A7 (A–C#–E–G) resolving to Dm (D–F–A), with C# stepping up to D and G stepping down to F",
        "G7 (G–B–D–F) resolving to Dm (D–F–A), with B stepping up to C and F holding steady on F",
        "D7 (D–F#–A–C) resolving to Dm (D–F–A), with F# cancelling straight back down to F-natural",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each secondary-dominant label and key with its exact chord spelling and target triad.",
      pairs: [
        [
          "V7/V in G major",
          "A7 (A–C#–E–G) resolving to D major (V)",
        ],
        [
          "V7/IV in C major",
          "C7 (C–E–G–Bb) resolving to F major (IV)",
        ],
        [
          "V7/vi in C major",
          "E7 (E–G#–B–D) resolving to A minor (vi)",
        ],
        [
          "V7/IV in Bb major",
          "Bb7 (Bb–D–F–Ab) resolving to Eb major (IV)",
        ],
      ],
    },
    check: {
      prompt:
        "Why does standard tonal harmony build secondary dominants for ii, IV, V, and vi in a major key, yet exclude V7/vii°?",
      choices: [
        "The leading-tone triad sits outside the standard pitch range of brass and string sections",
        "Counting a fifth above scale degree 7 yields a chord containing zero accidental alterations",
        "A diminished triad (vii°) contains an unstable tritone and cannot serve as a temporary tonic",
      ],
      correct: 2,
    },
    reteach:
      "Read the slash in V7/vi aloud as 'the dominant seventh OF six.' Start on the right side of the slash: in C major, vi is A minor. Ask: 'What is the dominant seventh chord in the key of A?' Count five letters up from A (A–B–C–D–E) and build E dominant seventh: E–G#–B–D. Check its inner magnetic tritone: G# steps up a half step to A, and D steps down to C, snapping directly into A minor (A–C–E). That exact two-step test works in any key.",
    transfer: {
      setting: "when arranging a gospel-pop chorus",
      prompt:
        "An arranger charts a chorus in G major moving G (I) -> G7 (?) -> C (IV) -> A7 (?) -> D7 (V7) -> G (I). How should the lead sheet label G7 and A7?",
      choices: [
        "G7 is V7/IV (adding F-natural pulling down to E in C) and A7 is V7/V (adding C# pulling up to D)",
        "G7 is I7 tonic rest needing no resolution and A7 is a borrowed chord imported from parallel G minor",
        "G7 is V7/V preparing D7 directly and A7 is V7/vi preparing E minor before returning home to G",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Analyze a six-bar progression in C major: C -> E7 -> Am -> D7 -> G7 -> C. Which harmonic reading explains both secondary dominants accurately?",
      choices: [
        "E7 acts as III7 drifting freely to Am, while D7 acts as II7 forcing a lasting key shift to D major",
        "E7 is V7/vi (G# -> A, D -> C) tonicizing Am, and D7 is V7/V (F# -> G, C -> B) chaining into G7 and C",
        "Both E7 and D7 are diatonic C-major sevenths requiring zero accidental changes or voice resolutions",
      ],
      correct: 1,
      rubric: {
        what: "analyzing, spelling, and resolving secondary dominants accurately with proper tendency-tone voice leading",
        notYet:
          "Misidentifies the target chord of a secondary dominant or omits the defining chromatic leading tone or seventh resolution.",
        partly:
          "Recognizes common V7/V progressions accurately but makes spelling or voice-leading errors on V7/ii, V7/IV, or V7/vi.",
        yes: "Correctly labels, spells, and resolves secondary dominants across keys using accurate tritone tendency-tone motion, with keyboard or ensemble realization verified separately by educator observation.",
      },
    },
  },

  // 12. STYLE COMPOSITION (G11 composition) — keys [2, 1, 0, 1, 2]
  "aivo.music.11.style-composition": {
    materials:
      "three-style convention matrix (Classical Minuet, 12-Bar Blues, Bossa Nova), blank manuscript or DAW template, and style-rubric checklist",
    stimulus:
      "Studied Style-Convention Matrix:\n• Classical Minuet (late 18th-c. Vienna): 3/4 meter; balanced 4+4 periodic phrases; rounded binary form (||: A :||: B A' :||); clear diatonic functional harmony (I–IV–V7–I) with half cadence at m. 4 and tonicization of V at the double bar.\n• 12-Bar Blues (African American vernacular & jazz tradition): 4/4 swung eighth-note feel; three 4-bar phrases (AAB call-and-response); dominant-seventh harmonic cycle (bars 1–4 I7, bars 5–6 IV7, bars 7–8 I7, bars 9–12 V7–IV7–I7–V7 turnaround); pentatonic/blues inflections (b3, #4/b5, b7).\n• Bossa Nova (late 1950s Rio de Janeiro, Brazil): 2/4 or cut-time 4/4; syncopated two-bar clave-derived guitar/piano comping over gentle root–fifth quarter-note bass; major-7th, minor-9th, and passing-diminished jazz harmonies (Imaj7 – #i°7 – ii7 – V7b9); understated lyrical melody.",
    teach:
      "Writing convincingly in a studied musical style means applying its organizing harmonic, rhythmic, and formal grammar rather than borrowing one surface cliché. Each tradition builds musical flow differently: a Classical minuet balances poised 3/4 phrases in rounded binary form; a 12-bar blues shapes AAB call-and-response over a twelve-bar dominant-seventh cycle; and Brazilian bossa nova floats understated melodies and jazz-extended chords over syncopated two-bar comping and soft root-fifth bass. Honoring each tradition's cultural roots while using its structural tools builds real compositional range.",
    guided: {
      prompt:
        "Using the Style-Convention Matrix, which compositional plan accurately models a late-eighteenth-century Classical minuet?",
      choices: [
        "Twelve bars in swung 4/4 cycling over I7, IV7, and V7 harmonies with bent flatted-fifth blue notes at cadences",
        "Syncopated two-bar bossa guitar comping in 2/4 supporting unresolved minor-ninth chords with zero formal repeats",
        "Moderate 3/4 rounded binary form with balanced 4-bar phrases, a m. 4 half cadence, and a brief shift to V",
      ],
      correct: 2,
      hint: "Check all three dimensions for Classical Minuet in the matrix: meter, phrase/form layout, and harmonic cadence plan.",
    },
    practice: {
      prompt:
        "A student writing a 12-bar blues in Bb puts Bb7 in bars 1–4, Eb7 in bars 5–6, and Bb7 in bars 7–8. Which chord sequence completes bars 9–12 in classic turnaround form?",
      choices: [
        "m. 9 Bbmaj7 | m. 10 Gm7 | m. 11 Cm7 | m. 12 Bbmaj7, replacing every dominant seventh",
        "m. 9 F7 (V7) | m. 10 Eb7 (IV7) | m. 11 Bb7 (I7) | m. 12 F7 (V7 turnaround to bar 1)",
        "m. 9 Ab7 (bVII7) | m. 10 Gb7 (bVI7) | m. 11 E7 (#IV7) | m. 12 D7 (III7 chromatic walk)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific compositional feature to the studied repertory whose organizing conventions it exemplifies.",
      pairs: [
        [
          "Syncopated two-bar guitar comping over root–fifth bass supporting Cmaj7 – C#°7 – Dm7 – G7(b9)",
          "Bossa Nova (Rio de Janeiro lineage)",
        ],
        [
          "Two-bar vocal call answered by two-bar riff across an AAB 12-bar dominant-seventh cycle",
          "12-Bar Blues (African American vernacular tradition)",
        ],
        [
          "Balanced 8-bar A section in 3/4 moving to V at the repeat bar, followed by B and tonic A'",
          "Classical Minuet (late 18th-c. Vienna)",
        ],
        [
          "Flatted third (b3) and flatted seventh (b7) melodic turns bent expressively over I7–IV7–V7",
          "12-Bar Blues (African American vernacular tradition)",
        ],
      ],
    },
    check: {
      prompt:
        "A peer writes a track labeled 'Bossa Nova' by slamming beats 2 and 4 with stadium rock drums and distorted power chords. Why does that draft miss style composition?",
      choices: [
        "It clashes with the syncopated comping groove, gentle dynamic palette, and jazz-extended harmony defining bossa nova",
        "Bossa nova pieces may only be written by hand on staff paper and never sequenced inside a digital audio workstation",
        "Authentic bossa nova must stay strictly in 3/4 time and exclude all seventh or ninth chord extensions",
      ],
      correct: 0,
    },
    reteach:
      "Think of a musical style as a spoken language with its own grammar and cadence—not just a costume thrown over the same generic tune. Before writing bar 1, list three core pillars of the style: its rhythmic engine (3/4 minuet lilt, swung 4/4 shuffle, or 2-bar syncopated bossa comping), its harmonic language (functional triads, I7–IV7–V7 blues, or maj7/diminished jazz voicings), and its form (4+4 rounded binary or AAB call-and-response). Checking your draft against all three pillars guarantees stylistic coherence.",
    transfer: {
      setting: "for a video-game historical soundtrack brief",
      prompt:
        "An indie game studio requests an original 16-bar ballroom cue in G major evoking late-1700s Vienna without copying any existing work. Which sketch fulfills the brief authentically?",
      choices: [
        "A 16-bar 4/4 synth arpeggio looping Am7 – Fmaj7 – Cmaj7 – Gsus4 over rapid electronic trap hi-hats",
        "A 3/4 rounded binary sketch with 8-bar halves, light accompaniment, m. 4 HC, and m. 8 V cadence",
        "A 12-bar swung G7–C7–D7 progression showcasing blues-scale saxophone licks over brushed snare drums",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors submit 'Bossa Nova Study in F Major.' Mateo writes 16 cut-time bars with lyrical flute, syncopated 2-bar piano comping, soft F–C alternating bass, and Fmaj7 – F#°7 – Gm7 – C7(b9) chords, citing Rio de Janeiro's 1950s lineage. Alex writes a heavy 3/4 march with loud block F–Bb–C triads and crash cymbals. Whose draft shows style mastery?",
      choices: [
        "Alex's draft, because loud downbeat accents and simple triads make the pulse easier for listeners to follow",
        "Both drafts equally, because each student wrote sixteen complete measures centered in the key of F major",
        "Mateo's draft, because its comping groove, bass motion, extended harmony, and timbre fit bossa nova conventions",
      ],
      correct: 2,
      rubric: {
        what: "composing an original short work that applies the harmonic, rhythmic, and formal conventions of a studied repertory",
        notYet:
          "Applies a style label without reflecting its meter, rhythmic groove, harmonic vocabulary, or phrase structure.",
        partly:
          "Captures one feature of the studied style (such as meter or chord symbols) while contradicting its rhythmic feel or formal structure.",
        yes: "Synthesizes a studied repertory's rhythmic, harmonic, timbral, and formal idioms coherently with accurate cultural attribution, with original musical craft evaluated separately by educator rubric.",
      },
    },
  },

  // 13. TRANSPOSING INSTRUMENTS (G11 notation) — keys [0, 1, 2, 0, 1]
  "aivo.music.11.transposing-instruments": {
    materials:
      "concert-to-written transposition chart (Bb Clarinet/Trumpet, Eb Alto Sax, Bb Tenor Sax), Circle of Fifths wheel, staff paper or notation software",
    stimulus:
      "Transposition Reference Table (Core Rule: An instrument's name tells you the CONCERT pitch heard when the player reads WRITTEN C):\n• Bb Trumpet / Bb Clarinet: Written C4 sounds Concert Bb3 (sounds a Major 2nd LOWER than written).\n  -> To notate a written part from Concert pitch: transpose UP a Major 2nd (+2 semitones, +1 letter name; add 2 sharps / remove 2 flats).\n• Eb Alto Saxophone: Written C5 sounds Concert Eb4 (sounds a Major 6th LOWER than written).\n  -> To notate a written part from Concert pitch: transpose UP a Major 6th (+9 semitones, +5 letter names; add 3 sharps / remove 3 flats).\n• Worked Concert Melody (F major, 1 flat Bb): F4 – G4 – A4 – Bb4 – C5\n  -> Written Bb Clarinet (G major, 1 sharp F#): G4 – A4 – B4 – C5 – D5\n  -> Written Eb Alto Sax (D major, 2 sharps F#, C#): D5 – E5 – F#5 – G5 – A5",
    teach:
      "Transposing parts let players across a wind family keep familiar fingerings even when instruments differ in physical size. One simple rule governs every part: an instrument's name tells you the concert pitch that sounds when the player reads written C. Because a Bb clarinet or trumpet sounds a major 2nd lower than written, you notate its written part a major 2nd higher (adding 2 sharps or removing 2 flats). Because an Eb alto saxophone sounds a major 6th lower than written, you write its part a major 6th higher (adding 3 sharps or removing 3 flats). Check both semitones and letter names so spellings stay accurate.",
    guided: {
      prompt:
        "A concert melody lies in Eb major (Bb, Eb, Ab) starting Eb4 – G4 – Bb4. What key signature and written pitches must you notate for Bb Trumpet?",
      choices: [
        "Written F major (1 flat: Bb), with written pitches F4 – A4 – C5 (up a major 2nd)",
        "Written Db major (5 flats), with written pitches Db4 – F4 – Ab4 (down a major 2nd)",
        "Written C major (0 sharps/flats), with written pitches C5 – E5 – G5 (up a major 6th)",
      ],
      correct: 0,
      hint: "Bb Trumpet sounds a major 2nd lower than written, so move every pitch UP a major 2nd and remove 2 flats from Eb major.",
    },
    practice: {
      prompt:
        "You extract an Eb Alto Saxophone part from a concert jazz melody in Bb major (Bb, Eb) starting Bb3 – D4 – F4. Which written key and notes sound in unison with piano?",
      choices: [
        "Written C major (0 sharps/flats): C4 – E4 – G4 (up a major 2nd from concert pitch)",
        "Written G major (1 sharp: F#): G4 – B4 – D5 (up a major 6th from concert pitch)",
        "Written Db major (5 flats): Db4 – F4 – Ab4 (up a minor 3rd from concert pitch)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each concert-pitch key and instrument to the written key signature required on the player's part.",
      pairs: [
        [
          "Concert F major melody -> Bb Clarinet written key",
          "Written G major (1 sharp: F#)",
        ],
        [
          "Concert F major melody -> Eb Alto Saxophone written key",
          "Written D major (2 sharps: F#, C#)",
        ],
        [
          "Concert Ab major (4 flats) -> Eb Alto Saxophone written key",
          "Written F major (1 flat: Bb)",
        ],
        [
          "Concert D major (2 sharps) -> Bb Trumpet written key",
          "Written E major (4 sharps: F#, C#, G#, D#)",
        ],
      ],
    },
    check: {
      prompt:
        "Reading a transposed full score back to concert pitch: Eb Alto Sax reads written C#5 and Bb Clarinet reads written E4. Which concert pitches actually sound?",
      choices: [
        "Alto Sax sounds Concert A#5 (up M6), and Bb Clarinet sounds Concert F#4 (up M2)",
        "Alto Sax sounds Concert G4 (down P4), and Bb Clarinet sounds Concert C4 (down M3)",
        "Alto Sax sounds Concert E4 (down M6), and Bb Clarinet sounds Concert D4 (down M2)",
      ],
      correct: 2,
    },
    reteach:
      "Lock in transposition direction with one quick check: Written-to-Concert moves DOWN, while Concert-to-Written moves UP for standard Bb and Eb winds. Always test yourself on C before touching a score. For Bb Clarinet, written C sounds concert Bb (down M2), so to sound concert F you write G (up M2). For Eb Alto Sax, written C5 sounds concert Eb4 (down M6, or 9 half steps), so to sound concert F4 you climb 9 half steps and 5 letter steps (F–G–A–B–C–D) to written D5.",
    transfer: {
      setting: "when arranging a brass-and-reed horn section",
      prompt:
        "A concert synth holds Concert C4 in a funk chart. You assign that unison concert C4 to Bb Trumpet, Eb Alto Sax, and Bb Tenor Sax (which sounds a major 9th—octave plus M2—lower than written). What written notes appear?",
      choices: [
        "Bb Trumpet reads D4, Eb Alto Sax reads A4, and Bb Tenor Sax reads D5",
        "Bb Trumpet reads Bb3, Eb Alto Sax reads Eb3, and Bb Tenor Sax reads Bb2",
        "Bb Trumpet reads D4, Eb Alto Sax reads A3, and Bb Tenor Sax reads D4",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Check Concert F major F4 – G4 – A4 – Bb4 – C5 from the stimulus. A student writes Eb4 – F4 – G4 – Ab4 – Bb4 for Bb Clarinet and D5 – E5 – F#5 – G5 – A5 for Eb Alto Sax. Which audit verdict spots the exact error?",
      choices: [
        "Both parts are accurate because clarinet moves down a major 2nd while alto sax moves up a major 6th",
        "Alto Sax is accurate (D major, up M6), but Clarinet went down instead of up M2 to G4 – A4 – B4 – C5 – D5",
        "Clarinet is accurate (Eb major), but Alto Sax must drop down a major 6th to Ab3 – Bb3 – C4 – Db4 – Eb4",
      ],
      correct: 1,
      rubric: {
        what: "accurately transposing concert-pitch lines and key signatures into written parts for Bb and Eb instruments",
        notYet:
          "Shifts pitches in the opposite direction (down instead of up) or assigns mismatched intervals and key signatures to Bb and Eb parts.",
        partly:
          "Transposes Bb major-2nd parts accurately but makes interval, accidental, or octave errors on Eb major-6th parts.",
        yes: "Consistently computes written pitches, accidentals, and key signatures for Bb and Eb instruments (and reverses written-to-concert accurately), with live ensemble verification conducted separately by educator observation.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 — 13 SKILLS
  // =========================================================================

  // 14. ADVANCED MELODIC PERFORMANCE (G12 pitch-melody) — keys [1, 2, 0, 1, 2]
  "aivo.music.12.advanced-melodic-performance": {
    materials:
      "16-bar multi-register solo score (C minor), pitch-contour and register-break chart, tonic drone app, and MIDI/MPE expression or acoustic-technique log",
    stimulus:
      "Extended Solo Excerpt — Lyrical Sonata Theme (Concert C minor, 4/4, Moderato cantabile, range G3 to F5):\n• mm. 1–4 (Low/Middle Register, G3–Eb4, mp): Warm resonant core; phrase reaches expressive peak on Ab4 (m. 3, beat 3) before easing to G4.\n• mm. 5–8 (Register Crossing, Eb4 -> C5, cresc.): Wide ascending sixth crosses the acoustic register break (vocal passaggio / clarinet clarion / string position shift); requires steady support and vowel/voicing continuity.\n• mm. 9–12 (High Register Climax, C5–F5, f -> mf): Sustained F5 over dominant G7 harmony; upper register tends sharp and shrill unless air speed, bow contact, or synth filter brightness is balanced intentionally.\n• mm. 13–16 (Descending Return, Bb4 -> C4, dim.): Stepwise descent re-enters lower register, requiring matched warmth so the closing cadence sounds like one unified melodic voice.",
    teach:
      "Carrying an extended solo across two octaves without breaking its musical line means uniting phrasing, tuning, and tone color across every register. Voices and acoustic instruments react differently at their extremes: low notes can turn hollow and flat, register breaks can expose sudden color seams, and high peaks tend bright and sharp without deliberate calibration. Performers on MIDI controllers or adaptive electronic instruments likewise shape filter tracking and expression curves so upper octaves sing smoothly. Anchoring peaks to harmonic drones and crossing breaks with steady support turns wide leaps into one seamless voice.",
    guided: {
      prompt:
        "Inspect measures 5–12 of the C-minor solo excerpt. Which plan keeps the Eb4–C5 register crossing and sustained F5 climax cohesive?",
      choices: [
        "Break phrasing cleanly before C5 and push maximum volume on F5 regardless of sharpening or bright timbre glare",
        "Keep steady air, bow, or controller support across Eb4–C5, then balance F5's pitch and warmth inside G7",
        "Transpose F5 down an octave whenever it appears so the melody stays safely inside one narrow middle register",
      ],
      correct: 1,
      hint: "Look at both the register-crossing and climax notes in the stimulus: continuity across the break and balanced tuning on F5 work together.",
    },
    practice: {
      prompt:
        "During measures 13–16 (descending Bb4 to C4 with diminuendo), a soloist relaxes tone support after leaving the high register, causing C4 to drop flat and hollow. Which rehearsal fix solves this?",
      choices: [
        "Play every descending pitch heavily at fortissimo so low notes never lose resonance or drop in loudness",
        "Insert a full two-beat silence before the final C4 to reset breath and split the phrase into two parts",
        "Hold firm core breath or bow-contact support through the taper so low C4 matches pitch and timbre",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each register challenge in an extended solo to the rehearsal fix that protects melodic unity.",
      pairs: [
        [
          "Abrupt timbre shift crossing a vocal passaggio, wind break, or string shift",
          "Rehearse slow legato slurs across both pivot notes matching steady tone",
        ],
        [
          "Sustained high climax note creeping sharp during a forte swell",
          "Practice the climax against a harmonic drone while relaxing voicing tension",
        ],
        [
          "Low-register phrase ending turning breathy and flat during diminuendo",
          "Keep firm core resonance and centered pitch focus as volume tapers",
        ],
        [
          "MIDI or adaptive-controller solo turning shrill above C5",
          "Shape key-tracked low-pass filter and CC11 curve across upper octaves",
        ],
      ],
    },
    check: {
      prompt:
        "Why does recognizing that F5 in measure 10 is the dissonant seventh of G7 resolving down to Eb5 directly improve high-register phrasing?",
      choices: [
        "Knowing harmonic role clarifies both exact pitch gravity and where phrase energy leans and resolves",
        "Harmonic analysis lets a soloist skip printed dynamic swells whenever accompaniment chords change",
        "High-register notes sit too far above the bass line for listeners to hear chord tension or release",
      ],
      correct: 0,
    },
    reteach:
      "Picture a two-octave melody as one unbroken silk ribbon rather than three separate strips glued together at the register breaks. Before rehearsing full tempo, isolate bridge measures like Eb4 -> C5 (mm. 5–6) slowly and check two things. First, verify against a drone that the pitch center stays rock solid without pinching sharp. Second, listen for tone color gliding seamlessly from warm low resonance into focused upper clarity. Carrying one phrase direction over every seam makes wide leaps feel natural.",
    transfer: {
      setting: "for a senior recital audition prep log",
      prompt:
        "You coach a flutist or wind-controller soloist preparing a 3-minute Debussy-inspired work spanning C4 to G6, where low openings vanish and high G6 entrances sound harsh. Which prep plan prioritizes melodic unity?",
      choices: [
        "Drill only the loud high G6 measures for endurance while leaving the quiet low opening completely untouched",
        "Pair low-register resonance drills with slow octave slurs into centered, unforced G6 attacks over a drone",
        "Move every phrase above C6 down an octave so the audition jury hears strictly comfortable middle-range tone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two seniors plan practice for the 16-bar C-minor solo. Priya drills smooth timbre across Eb4–C5, checks F5 against a G7 drone for balanced pitch and warmth, and sustains core support through the dim. descent to C4. Leo drills each four-bar block separately without linking register seams. Whose plan preserves melodic purpose?",
      choices: [
        "Leo's plan, because separating four-bar blocks into contrasting timbres makes each register sound independent",
        "Both plans equally, because memorizing fingerings alone ensures even tuning and phrasing across two octaves",
        "Priya's plan, because she bridges register seams, tunes peaks harmonically, and holds tone through tapers",
      ],
      correct: 2,
      rubric: {
        what: "planning and executing controlled intonation, timbre continuity, and coherent phrasing across extended melodic registers",
        notYet:
          "Treats low, middle, and high registers as disconnected zones without addressing intonation drift, break transitions, or phrase arc.",
        partly:
          "Plans solid phrasing in one comfortable register but omits specific intonation or timbre-matching strategies at register crossings or extremes.",
        yes: "Designs a unified cross-register plan integrating harmonic intonation checks, seamless break transitions, and phrase architecture, with live solo vocal, acoustic, or controller performance evaluated separately by educator observation.",
      },
    },
  },

  // 15. ANNOTATED EXPRESSIVE PLAN (G12 dynamics-expression) — keys [2, 0, 1, 2, 0]
  "aivo.music.12.annotated-expressive-plan": {
    materials:
      "48-bar ABA' recital score (Nocturne in E minor), layered color-coding markers (dynamics, tempo/rubato, articulation, timbre/breath), and digital cue sheet",
    stimulus:
      "Complete Annotated Expressive Plan — Nocturne in E minor (ABA' Form, 48 measures):\n• Section A (mm. 1–16, E minor): Overall dynamic arc p -> mf -> p; phrase breaths every 4 bars; measured rubato stretch (+6% beat width) on the Neapolitan F-major chord in m. 12, returning strictly a tempo at m. 13; pedal/sustain cleared cleanly on every bass root change.\n• Section B (mm. 17–32, G major -> B minor): Tempo push agitato (♩ = 68 -> 76 BPM); terraced build mp -> f -> single work-wide ff apex at m. 28; crisp marcato articulation contrasting Section A's singing legato.\n• Section A' (mm. 33–48, E minor): Theme returns hushed (pp) with muted/una corda timbre; secondary harmonic peak rises only to mf at m. 41; measured ritardando across mm. 46–48 fading into a held ppp tonic decay.",
    teach:
      "Turning a full recital piece into one cohesive performance starts with a score-wide expressive blueprint. A complete annotated score tracks five coordinated layers across every section: macro-dynamic pacing (saving headroom for one true climax), tempo and rubato shifts paired with explicit a tempo returns, articulation contrast, timbre or pedaling color, and breath, bow, or controller cue marks. Planning all 48 bars as a single arc ensures Sections A, B, and A' connect dramatically and gives both performer and educator clear criteria for verifying live execution.",
    guided: {
      prompt:
        "Review the Nocturne plan in the stimulus. Why does the performer cap Section A at mf and Section A' at mf (m. 41) instead of hitting ff in all three sections?",
      choices: [
        "Acoustic instruments and digital audio workstations cannot sustain fortissimo dynamics more than once per work",
        "Standard ABA' ternary form forbids any strong dynamic contrast inside the opening and closing tonic sections",
        "Saving dynamic headroom across the 48-bar arc ensures the lone m. 28 ff apex carries true structural weight",
      ],
      correct: 2,
      hint: "Compare peak dynamic levels across Section A, Section B (m. 28), and Section A' (m. 41) to see how headroom works.",
    },
    practice: {
      prompt:
        "In Section A, the performer marks a subtle rubato stretch on the Neapolitan F-major chord in measure 12. Which companion cue at measure 13 prevents lasting tempo drag?",
      choices: [
        "An explicit a tempo return to ♩ = 68 BPM so the steady pulse re-anchors right after the inflection",
        "A steady accelerando through measure 16 to pay back every fraction of a second stretched in m. 12",
        "Erasing the printed tempo mark from the opening measure so every following phrase floats freely",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each concrete score annotation into the expressive planning layer it documents.",
      pairs: [
        [
          "Reserve lone work-wide ff peak for m. 28; cap A at mf and A' at mf",
          "Macro-dynamic pacing",
        ],
        [
          "Push agitato from ♩ = 68 to 76 BPM in B; gradual rit. in mm. 46–48",
          "Tempo and rubato plan",
        ],
        [
          "Contrast singing legato slurs in A with crisp marcato detaché in B",
          "Articulation contrast",
        ],
        [
          "Engage una corda or darkened muted timbre at m. 33 pp return",
          "Timbre and color design",
        ],
      ],
    },
    check: {
      prompt:
        "A senior covers a recital score with vague margin notes like 'play nicely' and 'dramatic here.' Why does that weaken an annotated expressive plan?",
      choices: [
        "Annotated performance scores should never include pencil markings, color highlights, or phrase arrows",
        "Vague mood notes omit actionable levers (dynamic, tempo, articulation, or color) you can rehearse",
        "Performers should wait until concert night before deciding where breaths, dynamics, and tempo changes belong",
      ],
      correct: 1,
    },
    reteach:
      "Think of an annotated performance score like a director's lighting-and-camera script for a complete film. Writing 'exciting moment' in the margin tells nobody what to change; writing 'm. 17: 76 BPM agitato, marcato attack, build mp -> f -> ff climax at m. 28' sets a crystal-clear artistic map. Check that your annotations span bar 1 through the final release, stay clean at stand distance, and tie every expressive turn directly to musical form.",
    transfer: {
      setting: "for a capstone DAW and live-controller showcase",
      prompt:
        "A senior performing a 4-minute hybrid solo with an adaptive MIDI controller and live stems wants to submit a complete annotated expressive plan. Which deliverable meets Grade 12 rigor?",
      choices: [
        "Leave every stem volume flat and disable expression automation so computer playback stays completely uniform",
        "Write a short biographical artist statement without noting tempo shifts, filter changes, or section dynamics",
        "Provide a bar-numbered cue score mapping dynamics, filter/timbre curves, rubato lanes, and live switch triggers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two senior plans for the 48-bar Nocturne. Plan 1 maps Section A (p -> mf -> p, legato, m. 12 rubato + m. 13 a tempo, clean pedal), Section B (76 BPM agitato, marcato, lone ff at m. 28), and Section A' (pp muted return, mf at m. 41, closing rit. to ppp). Plan 2 marks only mm. 1–8 'play with feeling' and leaves mm. 9–48 blank. Which verdict applies?",
      choices: [
        "Plan 1 meets Grade 12 mastery by coordinating actionable choices across every expressive layer and section",
        "Plan 2 reflects deeper artistry because leaving mm. 9–48 unmarked encourages pure spontaneity on stage",
        "Both plans match in depth because printed pitches already decide every detail of rubato and tone color",
      ],
      correct: 0,
      rubric: {
        what: "creating a complete, score-wide annotated expressive plan coordinating dynamics, tempo, articulation, and timbre across an entire work",
        notYet:
          "Annotates only isolated bars or writes vague mood words without specifying actionable musical decisions across sections.",
        partly:
          "Documents clear dynamic or tempo choices in one section but omits macro-pacing, timbre contrast, or breath/cue logistics across the full work.",
        yes: "Produces a thorough, legible, structurally unified expressive score plan covering every section and layer, with live recital execution verified separately by educator observation.",
      },
    },
  },

  // 16. CHORALE HARMONIZATION (G12 harmony) — keys [0, 1, 2, 0, 1]
  "aivo.music.12.chorale-harmonization": {
    materials:
      "4-part SATB grand-staff worksheet (G major), voice-leading audit checklist (parallels, spacing, doubling, tendency tones), and keyboard/notation playback",
    stimulus:
      "Four-Part SATB Chorale Cadence Model (Key of G Major: 1 sharp F#, given Soprano melody B4 – C5 – B4 – A4 – G4):\n• Chord 1 [I — G]:     S = B4 | A = G4 | T = D4 | B = G2   (Root G doubled; smooth spacing)\n• Chord 2 [IV — C]:    S = C5 | A = G4 | T = E4 | B = C3   (Alto holds common tone G4; S +1, T +2)\n• Chord 3 [I6/4 — G/D]: S = B4 | A = G4 | T = D4 | B = D3   (Cadential 6/4 doubles bass D)\n• Chord 4 [V7 — D7]:   S = A4 | A = F#4 | T = C4 | B = D3  (Complete V7: leading tone F#4 in Alto, 7th C4 in Tenor)\n• Chord 5 [I — G]:     S = G4 | A = G4 | T = B3 | B = G2   (F#4 resolves UP to G4; C4 resolves DOWN to B3; zero parallel 5ths/8ves)",
    teach:
      "Harmonizing a melody in four-part chorale style (Soprano, Alto, Tenor, Bass) means crafting four independent, singable lines supporting clear harmony. Five core rules guard voice independence: avoid parallel perfect fifths and octaves between any pair of voices; keep Soprano–Alto and Alto–Tenor spacing within an octave with no voice crossings; double chord roots (or bass in a cadential I6/4) while never doubling leading tones or chordal sevenths; resolve leading tones up to tonic and chordal sevenths down by step; and favor contrary motion against the bass, especially on stepwise root shifts like IV to V.",
    guided: {
      prompt:
        "Inspect Chord 4 (V7: B=D3, T=C4, A=F#4, S=A4) moving to Chord 5 (I: B=G2, T=B3, A=G4, S=G4) in the model. How do V7's two tendency tones resolve?",
      choices: [
        "Leading tone F#4 steps up to G4 in Alto, and chordal seventh C4 steps down to B3 in Tenor",
        "Leading tone F#4 leaps down to D4 in Alto, and chordal seventh C4 steps up to D4 in Tenor",
        "Both leading tone F#4 and seventh C4 sustain unchanged as common tones into tonic G major",
      ],
      correct: 0,
      hint: "Trace Alto (F#4 -> ?) and Tenor (C4 -> ?) from Chord 4 into Chord 5 in the SATB table.",
    },
    practice: {
      prompt:
        "A draft harmonizes IV -> V in C major with all four voices moving up together: Bass F2->G2, Tenor C3->D3, Alto A3->B3, Soprano F4->G4. What error occurs and what fixes it?",
      choices: [
        "It creates an illegal minor third; drop Bass to E2 while keeping all three upper voices climbing upward",
        "It creates parallel 5ths (B–T) and 8ves (B–S); send upper voices down in contrary motion against Bass",
        "It leaves out G major's root; double leading tone B in Alto and Soprano to strengthen the cadence",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific SATB draft issue to the exact four-part voice-leading rule it breaks.",
      pairs: [
        [
          "In G major V (D–F#–A), both Alto and Tenor sing F# simultaneously",
          "Doubled leading tone",
        ],
        [
          "Alto sings G4 while Tenor sits down on E3 (a 10th apart)",
          "Upper-voice spacing wider than an octave",
        ],
        [
          "Bass and Tenor move together from C3–G3 upward to D3–A3",
          "Parallel perfect fifths",
        ],
        [
          "Tenor leaps up to B4 while Alto sits below on G4",
          "Voice crossing",
        ],
      ],
    },
    check: {
      prompt:
        "In Chord 3 (I6/4: B=D3, T=D4, A=G4, S=B4) of the G-major model, why is bass pitch D doubled rather than tonic G or third B?",
      choices: [
        "Because tonic pitch G cannot appear in any second-inversion triad without creating an augmented second",
        "Because doubling the lowest bass note is strictly mandatory on every root-position and inverted chord",
        "Because a cadential 6/4 embellishes V over scale degree 5, so doubling bass D anchors the dominant",
      ],
      correct: 2,
    },
    reteach:
      "Picture SATB writing as guiding four hikers along separate mountain ridges. If two hikers march side by side a fifth or octave apart, their independent trails collapse into one thick line. Run a crisp four-step audit on every chord pair: first, send upper voices downward whenever the bass steps upward (like IV -> V); second, scan all six voice pairs for parallel fifths or octaves; third, keep Soprano–Alto and Alto–Tenor inside one octave; fourth, never double the leading tone, and resolve leading tone UP and chordal seventh DOWN.",
    transfer: {
      setting: "when arranging a four-horn brass chorale intro",
      prompt:
        "You score a 4-part brass chorale in F major moving from V7 (C7: Trombone C3, Horn Bb3, Trumpet 2 E4, Trumpet 1 G4) to I (F). Which F-major voicing resolves every voice smoothly?",
      choices: [
        "Trombone F2, Horn A3, Trumpet 2 F4, Trumpet 1 F4 (7th Bb3 -> A3; leading tone E4 -> F4)",
        "Trombone F2, Horn C4, Trumpet 2 C4, Trumpet 1 A4 (7th Bb3 -> C4; leading tone E4 -> C4)",
        "Trombone F2, Horn F3, Trumpet 2 G4, Trumpet 1 C5 (parallel octaves while E4 skips up to G4)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Audit a G-major cadence moving from V7 (B=D3, T=F#3, A=C4, S=A4) to I (B=G2, T=G3, A=D4, S=G4). Which diagnostic catches the exact voice-leading flaw?",
      choices: [
        "Bass and Soprano form parallel octaves moving directly from D3–A4 into G2–G4 on the downbeat",
        "Leading tone F#3 resolves up to G3, but Alto's chordal 7th C4 went up to D4 instead of down to B3",
        "The final G-major triad breaks spacing limits because Soprano G4 and Alto D4 exceed an octave",
      ],
      correct: 1,
      rubric: {
        what: "harmonizing a melody in four-part SATB texture following functional progressions, doubling, spacing, and tendency-tone voice-leading rules",
        notYet:
          "Produces parallel fifths/octaves, doubled leading tones, wide upper-voice spacing gaps, or unresolved chordal sevenths.",
        partly:
          "Chooses functional chords and mostly smooth voice leading but leaves one tendency-tone resolution or doubling slip unresolved.",
        yes: "Constructs coherent, idiomatic four-part harmonizations free of parallel 5ths/8ves, spacing errors, and unresolved tendency tones, with keyboard or vocal realization verified separately by educator observation.",
      },
    },
  },

  // 17. CURATE LISTENING PROGRAM (G12 listening) — keys [1, 0, 2, 1, 2]
  "aivo.music.12.curate-listening-program": {
    materials:
      "annotated listening-program template (4 works, 20–25 min arc), licensing/attribution checklist, and thematic-comparison matrix",
    stimulus:
      "Annotated Listening Program Draft — Guiding Question: 'How Do Composers Turn Repeating Rhythmic Cycles into Narrative Momentum?' (Total Duration ~22 minutes):\n1. Traditional Ewe Gahu excerpt (West Africa, percussion ensemble, ~4:30) — Layered gankogui bell timeline and interlocking drum patterns sustain communal dance momentum.\n2. Maurice Ravel, Boléro (1928, excerpt, ~5:30) — Single unwavering two-bar snare ostinato builds orchestral intensity purely via timbral accumulation and crescendo.\n3. Steve Reich, Clapping Music (1972, ~5:00) — Unaccompanied acoustic phase-shifting of one 12-beat asymmetric pattern turns structural displacement into evolving groove.\n4. Esperanza Spalding, 'Cinnamon Tree' (2012, contemporary jazz/art-pop, ~5:00) — Odd-meter bass ostinato supports agile vocal storytelling and harmonic release.",
    teach:
      "Curating an annotated listening program turns playlist-building into musical scholarship: instead of clustering random favorites, you organize contrasting works around one clear musical question. Strong programs pair thematic unity with vivid variety across era, ensemble, cultural tradition, tempo, and mood so pieces illuminate one another. High-school program notes point listeners to concrete audible landmarks, pace energy smoothly between selections, and model ethical attribution and copyright hygiene by crediting creators accurately and honoring public-performance or streaming rights.",
    guided: {
      prompt:
        "Inspect the four-piece program draft in the stimulus. What makes this sequence stronger than grouping four songs simply because all four feature drums?",
      choices: [
        "All four pieces share the same composer, era, ensemble, and tempo so listeners stay in one mood",
        "Each work answers the question differently—bell timeline, timbre build, phasing, and odd-meter song",
        "The sequence omits dates and cultural attributions so listeners react strictly to sound without bias",
      ],
      correct: 1,
      hint: "Notice how every selection applies a different structural strategy to the exact same central musical question.",
    },
    practice: {
      prompt:
        "A senior curating a 20-minute program on 'Silence as Structural Tension' stacks four slow, whisper-quiet solo piano pieces in C minor back to back. Which curatorial revision improves the arc?",
      choices: [
        "Replace two piano works with contrasting mediums like orchestral grand pauses and vocal/electronic decay",
        "Insert two loud upbeat dance singles in the middle strictly to raise average volume and wake up listeners",
        "Keep all four quiet solo piano tracks unchanged and simply speed up digital playback on tracks two and four",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each curatorial choice to the Grade 12 program-design standard it fulfills.",
      pairs: [
        [
          "Framing a sequence around one testable question ('How do composers transform folk tunes?')",
          "Focused musical inquiry",
        ],
        [
          "Following a dense percussion track with an intimate string trio for timbral relief",
          "Pacing and contrast",
        ],
        [
          "Crediting performers, cultural lineages, release years, and verified streaming/public-domain rights",
          "Attribution and copyright ethics",
        ],
        [
          "Guiding listeners to exact timestamps where an ostinato phases or changes orchestration",
          "Evidence-based program notes",
        ],
      ],
    },
    check: {
      prompt:
        "You plan to publish your listening program online as a public podcast embedding 45-second clips from commercial recordings alongside commentary. What copyright rule governs that plan?",
      choices: [
        "Any audio excerpt under 60 seconds is automatically copyright-free worldwide for public online podcasts",
        "Shifting a recording's playback tempo by 5% cancels both the composition copyright and master copyright",
        "Tracks hold separate composition and master rights; use licensed embeds, CC/public-domain audio, or clearance",
      ],
      correct: 2,
    },
    reteach:
      "Picture curating a listening program like designing a four-room museum gallery. Write your central musical question boldly on the entrance wall—something verifiable about rhythm, harmony, timbre, or form. Next, pick four contrasting works that answer that question from different angles, and order them so texture and energy breathe across transitions. Finish with crisp wall placards crediting every artist and tradition honestly while naming one concrete moment to hear in each track.",
    transfer: {
      setting: "for a youth-orchestra pre-concert guide",
      prompt:
        "A regional youth orchestra asks you to curate three companion tracks introducing 'Water Imagery in Orchestral Music' ahead of Debussy's La Mer. Which curated trio best prepares audiences?",
      choices: [
        "Three chart pop songs that mention the word 'ocean' in their chorus without orchestral or structural parallels",
        "Smetana's Vltava (flowing river motif), Takemitsu's Toward the Sea (sparse flute/harp wash), and Boulanger's modal winds",
        "Three separate recordings of La Mer conducted at nearly identical tempos with no contrasting composers or commentary",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review the Rhythmic Cycles program in the stimulus. A classmate suggests replacing Steve Reich's Clapping Music with an uncredited electronic loop downloaded from an anonymous forum 'because it sounds cool.' Why should you reject that swap?",
      choices: [
        "Because every high-school listening program must feature at least one minimalist work composed in 1972",
        "Because Steve Reich's unaccompanied clapping reaches a higher loudness peak than an electronic drum loop",
        "An uncredited loop breaks attribution/licensing rules and lacks a verified link to the program question",
      ],
      correct: 2,
      rubric: {
        what: "curating a cohesive, contrasting, ethically attributed listening program with analytical program notes anchored to a guiding musical question",
        notYet:
          "Groups unrelated tracks or relies on surface title/mood similarities without analytical justification or accurate attribution.",
        partly:
          "Selects relevant pieces around a theme but includes limited timbral/historical contrast or writes surface-level biographical notes.",
        yes: "Builds a sharply focused, well-paced, culturally attributed listening sequence with verifiable, timestamped program notes and sound copyright hygiene, with live presentation evaluated separately by educator rubric.",
      },
    },
  },

  // 18. DEFEND WORK INTERPRETATION (G12 listening) — keys [2, 1, 0, 2, 1]
  "aivo.music.12.defend-work-interpretation": {
    materials:
      "dual-evidence analytical matrix (Score Evidence vs. Heard Performance Evidence), Franz Schubert Erlkönig score excerpt, and two comparative performance logs",
    stimulus:
      "Dual-Evidence Analytical Dossier — Franz Schubert, Erlkönig, Op. 1, D. 328 (1815, G minor, 4/4, Schnell, Voice + Piano):\n• Score Evidence: Unrelenting right-hand piano triplet octaves (G4) over a surging chromatic bass motif (G2–A2–Bb2–C3–D3–Eb3–C#3–D3); four distinct vocal zones—Narrator (mid-range G minor), Father (low grounding intervals), Child (climbing sequentially by half steps G4 -> Ab4 -> Bb4 against clashing minor seconds), Erlking (seductive major-mode arpeggios in Bb major and C major); sudden silence + stark unaccompanied recitative resolving via Neapolitan Ab -> G cadence on the final line ('In seinen Armen das Kind war tot').\n• Heard Performance Evidence:\n  - Recording A: Singer differentiates characters vividly (airy legato falsetto for Erlking, clipped strained timbre for Child); pianist subtly accelerates through the final climbing modulations before slamming to a dead halt at the recitative.\n  - Recording B: Singer holds a dark, unified baritone timbre across all roles; pianist locks onto an icy, unyielding mechanical triplet tempo until the abrupt final fermata.",
    teach:
      "Defending a strong interpretation of a musical work's meaning demands a dual-evidence claim another musician can check by reading the score and hearing recordings. Studying printed notes alone misses how timbre, pacing, and vocal or instrumental delivery reshape drama in real time; sharing personal feelings alone ('it sounded eerie') leaves no verifiable proof. In Schubert's Erlkönig, linking printed architecture—the Child's semitone climb over minor-second clashes and the Erlking's deceptive major arpeggios—with comparative heard evidence from Recordings A and B demonstrates how contrasting performances produce distinct dramatic readings.",
    guided: {
      prompt:
        "Using the Erlkönig dossier, which thesis integrates verifiable score structure with concrete heard performance evidence?",
      choices: [
        "Schubert's art song feels tense and unsettling because nineteenth-century German poetry frequently used dark forest folklore",
        "Recording A outperforms Recording B objectively because loud theatrical vocal contrast always beats restrained delivery",
        "Over Schubert's major/minor contrast, Rec. A's vocal shifts imply an outside threat while Rec. B's dark unity suggests hallucination",
      ],
      correct: 2,
      hint: "Choose the testable claim combining printed musical architecture from the score with audible contrasts between Recordings A and B.",
    },
    practice: {
      prompt:
        "A student argues: 'Halting the piano triplets right before the closing line dramatizes the arrival of death.' Which evidence pair defends that claim best?",
      choices: [
        "Noting that Schubert composed the piece at age eighteen in Vienna after reading Goethe's ballad aloud",
        "Cite the printed break into recitative and Neapolitan Ab–G cadence plus Recording A's resonant silence",
        "Explaining that piano parts in nineteenth-century German songs usually quiet down during closing stanzas",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each excerpt from a senior analytical essay as score evidence, heard performance evidence, or an unsupported assertion.",
      pairs: [
        [
          "The Child's cry rises sequentially by semitone (G4 -> Ab4 -> Bb4) over clashing minor seconds",
          "Score evidence",
        ],
        [
          "Recording B's pianist keeps an unyielding mechanical triplet pulse without accelerating",
          "Heard performance evidence",
        ],
        [
          "Every listener automatically feels identical childhood fear during this song",
          "Unsupported assertion",
        ],
        [
          "Recording A's vocalist shifts to an airy legato falsetto for the Erlking's major-key lines",
          "Heard performance evidence",
        ],
      ],
    },
    check: {
      prompt:
        "Why does comparing two contrasting recordings of the exact same score sharpen an interpretive argument?",
      choices: [
        "Holding notation fixed reveals how differing tempo, timbre, and balance choices reshape meaning",
        "Comparing two commercial recordings proves quickly which performer misread the composer's printed pitches",
        "Listening to multiple performances removes any need to check printed harmony, form, or text setting",
      ],
      correct: 0,
    },
    reteach:
      "Build an interpretive defense like a case backed by two separate witnesses. Witness 1 is the Score—exact pitches, harmonies, rhythms, cadences, and text layout printed on the page. Witness 2 is the Recording—exact timestamps documenting timbre, rubato, articulation, and balance. Every core paragraph pairs testimony from both witnesses with a 'therefore' claim about meaning. When a reader can check your bar number, press play at your timestamp, and verify both details, your case holds weight.",
    transfer: {
      setting: "for a senior musicology seminar paper",
      prompt:
        "You argue that the opening bassoon solo of Stravinsky's The Rite of Spring evokes stark, primeval awakening rather than gentle pastoral song. Which dual-evidence pairing makes your case testable?",
      choices: [
        "Retelling the 1913 Paris theater uproar without citing one pitch, meter, or audible timbre in the bassoon solo",
        "Suggesting the bassoonist sounded flat on your speaker because modern woodwinds rarely play solo openings",
        "Citing the score's extreme high C5 register and shifting irregular meters plus the pinched, non-vibrato recorded tone",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate two conclusions about Erlkönig. Conclusion X argues Recording B portrays fate as relentless momentum, citing the score's unbroken triplet ostinato and Neapolitan cadence plus Recording B's unbending tempo and dark baritone color. Conclusion Y simply calls Erlkönig 'Schubert's saddest song' with no bar or recording proof. Which evaluation fits?",
      choices: [
        "Conclusion Y persuades more strongly because plain emotional claims communicate meaning without technical terms",
        "Conclusion X meets Grade 12 standards by advancing a testable claim grounded in both score and heard evidence",
        "Neither conclusion holds because every musical score carries only one fixed meaning set by its composer",
      ],
      correct: 1,
      rubric: {
        what: "defending a testable interpretation of a work's meaning by synthesizing verifiable score evidence and comparative heard performance evidence",
        notYet:
          "Offers personal impressions or biographical trivia without citing verifiable score structures or concrete audible performance evidence.",
        partly:
          "Supports a musical claim using either score details or listening observations, but leaves one of the two evidence streams undeveloped.",
        yes: "Builds a nuanced, testable interpretive claim anchored explicitly in both printed score architecture and comparative heard recording evidence, with written or oral defense evaluated separately by educator rubric.",
      },
    },
  },

  // 19. ENGRAVE ARRANGEMENT (G12 notation) — keys [0, 2, 1, 0, 2]
  "aivo.music.12.engrave-arrangement": {
    materials:
      "notation-software arrangement file (MuseScore/Dorico/Sibelius/Finale), 48-bar full score + 5 extracted parts checklist, PDF print-proof sheet, and large-print accessibility specs",
    stimulus:
      "Engraving Pre-Flight Audit Sheet — 48-Bar Ensemble Arrangement (Full Score + 5 Parts: Flute, Bb Clarinet, Eb Alto Sax, Piano, Bass):\n• Layout & Staff Size: Individual parts set to clean 7–8 mm staff height (plus optional 10 mm large-print accessible edition); 4–6 systems per page; no awkward single-measure 'orphan' final system.\n• Multi-Measure Rests: Empty consecutive bars consolidated ([8], [12]), automatically split at rehearsal letters [A]–[E], key changes, meter changes, and double barlines.\n• Re-Entry Cues: After 12+ bars of rest, small-sized cue notes (labeled e.g. 'Flute cue' and transposed into the reading player's pitch!) appear 2 bars before the entrance.\n• Page Turns: Every page turn sits immediately after a rest or multi-measure rest—never mid-phrase during unbroken sixteenth notes.\n• Alignment & Consistency: Dynamics aligned cleanly below instrumental staves (above vocal staves), hairline slurs clear of accidentals/noteheads, courtesy key/time signatures at system ends, and identical rehearsal letters and bar numbers across full score and every part.",
    teach:
      "Clean music engraving turns solid writing into smooth sight-reading and efficient rehearsals, because cluttered parts waste ensemble time even when pitches are right. Publication-ready preparation separates the full conductor score from extracted individual parts and checks every page visually. Professional standards consolidate multi-measure rests while breaking them at rehearsal marks and key or meter shifts, place transposed small-note cues before re-entries after long rests, engineer page turns strictly at rests, clear symbol collisions, and keep bar numbers and rehearsal letters synced across all parts. Offering optional large-print parts ensures equitable visual access on the stand.",
    guided: {
      prompt:
        "Proofing the Bb Clarinet part in the stimulus, you find a 16-bar rest across mm. 17–32 with Rehearsal [C] and a key shift at m. 25. How must it be engraved?",
      choices: [
        "Split into [8] (mm. 17–24) and [8] (mm. 25–32) with [C], the m. 25 key change, and a transposed 2-bar cue in mm. 31–32",
        "Merge all sixteen bars into one single [16] block so Rehearsal [C] and the m. 25 key signature stay hidden until m. 33",
        "Print sixteen separate empty single bars unmerged so the clarinetist counts every individual barline across the page",
      ],
      correct: 0,
      hint: "Multi-measure rests must split at rehearsal letters and key changes, and long rests require a transposed re-entry cue.",
    },
    practice: {
      prompt:
        "An extracted Flute part spills one lonely bar (m. 48) onto Page 2 while Page 1 ends mid-slur inside fast eighth notes. Which layout fix solves both defects?",
      choices: [
        "Shrink the flute staff size down to 3 mm so all 48 measures pack onto the upper half of one page",
        "Cut measure 48 out of the Flute part so the remaining 47 bars fit cleanly onto Page 1 without refitting",
        "Adjust system breaks and spacing so 48 bars fit neatly on one page or Page 1 turns cleanly at a rest",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each engraving defect caught during proofing to the notation-software fix that resolves it.",
      pairs: [
        [
          "Dynamic 'f' collides with a low ledger line and slur curve",
          "Reposition dynamic clear of ledger lines and adjust slur direction",
        ],
        [
          "Eb Alto Sax cue of Flute's melody is accidentally left at concert pitch",
          "Transpose cue notes up a major 6th to match the saxophonist's key",
        ],
        [
          "Full score places Rehearsal [D] at m. 33, while Bass places [D] at m. 35",
          "Synchronize system rehearsal marks at m. 33 across score and parts",
        ],
        [
          "Choir soprano part prints dynamics underneath the staff over the lyrics",
          "Move vocal dynamics cleanly above the staff clear of text",
        ],
      ],
    },
    check: {
      prompt:
        "Why must small cue notes inserted into a Bb Clarinet part (showing an Oboe solo before re-entry) be transposed into Bb rather than kept at concert pitch?",
      choices: [
        "Notation software lacks the capability to display concert pitch and transposed pitch inside one project file",
        "So the clarinetist hears the cue's pitch relation cleanly in their own key (and can cover the solo if needed)",
        "Because re-entry cue notes are strictly visual rhythm markers that never match real pitches played onstage",
      ],
      correct: 1,
    },
    reteach:
      "Think of music engraving as user-interface design for players reading live under stage lights. Imagine opening your own extracted part cold: can your eyes grab Rehearsal [B] instantly? Does Page 1 end on a rest so you can turn cleanly without dropping notes? Do dynamics sit neatly under instrumental staves (and above vocal staves) with zero overlaps? Running a five-point pre-flight audit—Sync, Rest Splits, Transposed Cues, Safe Turns, and Collision Hygiene—stops rehearsal stalls before bar 1.",
    transfer: {
      setting: "for a freelance studio copyist handoff",
      prompt:
        "You prepare final engraving deliverables for a community orchestra, including a low-vision violinist reading on a 13-inch tablet and a conductor verifying chords. Which package shows studio-grade craft?",
      choices: [
        "Clean full score, 7–8 mm transposed PDF parts with rest-aligned turns and cues, plus a 10 mm large-print Violin I PDF",
        "One raw MusicXML export containing unformatted concert-pitch parts with zero rehearsal marks or multi-bar rest breaks",
        "Screenshots of the DAW piano roll pasted into slides with basic chord letters typed beneath every eighth measure",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect a peer's exported files: (1) Eb Alto Sax part was exported untransposed in Concert Pitch, (2) measure numbers appear only on page 1, and (3) Piano Page 1 turns mid-sixteenth run. Which audit summary nails all three flaws?",
      choices: [
        "Only the Piano turn matters because alto saxophonists routinely sight-transpose concert sheets in rehearsal",
        "All three points are minor visual styling tastes that cause zero disruption during live ensemble rehearsals",
        "Alto Sax will sound a M6 off unless transposed, missing bar numbers stall cues, and Piano needs a rest turn",
      ],
      correct: 2,
      rubric: {
        what: "engraving clean, synchronized, performance-ready full scores and extracted parts in notation software",
        notYet:
          "Exports cluttered or unformatted parts with colliding markings, broken rehearsal/measure sync, unsafe page turns, or untransposed parts.",
        partly:
          "Produces clean basic note entry and correct transpositions but overlooks multi-measure rest breaks, re-entry cues, or balanced page-turn layout.",
        yes: "Delivers collision-free, accurately transposed, synchronized scores and parts with clean multi-measure rests, cues, safe page turns, and accessible sizing options, with complete original arrangement reviewed separately by educator rubric.",
      },
    },
  },

  // 20. EVALUATE OWN INTONATION (G12 pitch-melody) — keys [1, 2, 0, 2, 1]
  "aivo.music.12.evaluate-own-intonation": {
    materials:
      "self-recording intonation log (cent deviations + timestamps), chromatic/strobe tuner reference (A4 = 440 Hz), harmonic tonic drone app, and acoustic/electronic pitch-adjustment guide",
    stimulus:
      "Self-Recording Intonation Diagnostic Log — Concert Bb Major Solo Passage (A4 = 440 Hz equal-temperament reference, checked against sustained Bb tonic drone):\n• m. 4, beat 1 — D5 (Major 3rd of Bb chord): Measured +18 cents sharp vs. equal temperament (~+32 cents sharp vs. pure just major 3rd, which sits ~−14 cents below ET). Audible rapid beating against Bb drone.\n• m. 7, beat 3 — F4 (Perfect 5th of Bb chord): Measured −2 cents vs. ET (virtually pure and beatless; just perfect 5th sits ~+2 cents above ET).\n• m. 11, beat 2 — A4 (Leading tone in F7 -> Bb): Measured −16 cents flat during a decrescendo, weakening upward pull to Bb4.\n• m. 15, beat 1 — High Bb5 (Octave tonic, ff): Measured +22 cents sharp as air pressure/bow force spikes.",
    teach:
      "Evaluating tuning in a self-recording turns vague impressions ('that bar felt shaky') into exact diagnostic data. Every semitone spans 100 cents, and pure harmonic intervals differ subtly from equal-tempered keyboards: a pure just major third (5:4) sits about 14 cents lower than equal temperament, a pure perfect fifth (3:2) sits about 2 cents higher, and a pure minor third (6:5) sits about 16 cents higher. Reviewing Take 1 means logging exact measure, harmonic role, and sharp/flat direction, isolating flagged notes against a tonic drone until beating calms, applying a physical or controller pitch fix, and verifying Take 2.",
    guided: {
      prompt:
        "Inspect m. 4, beat 1 (D5, major 3rd of Bb) in the log, measuring +18 cents sharp vs. ET. Why did D5 beat sharply against the Bb drone, and what repair locks it in tune?",
      choices: [
        "Raise D5 another +14 cents higher because pure major thirds always sit well sharp above equal temperament",
        "Lower D5 down past ET toward roughly −14 cents so the 5:4 major third rings calm and beatless against Bb",
        "Leave D5 at +18 cents sharp and tune the Bb tonic drone upward by a half step to clear the beating",
      ],
      correct: 1,
      hint: "Compare +18 cents against where a pure 5:4 major third naturally sits (−14 cents below equal temperament).",
    },
    practice: {
      prompt:
        "In m. 11, beat 2 of the log, leading tone A4 dropped −16 cents flat during a decrescendo before resolving to Bb4. What habit causes soft-note sag, and how should Take 2 repair it?",
      choices: [
        "Delete the decrescendo completely and play A4 fortissimo so air pressure keeps the note from sagging",
        "Lower resolution note Bb4 by −16 cents as well so the half-step interval stays proportionally intact",
        "Keep steady air speed, vocal resonance, or bow speed while tapering volume so A4 stays centered to Bb4",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each acoustic tuning benchmark or logged finding to its accurate cent offset or technical cause.",
      pairs: [
        [
          "Pure just Major 3rd (5:4 ratio) relative to equal temperament",
          "Approximately −14 cents (lower than ET)",
        ],
        [
          "Pure just Perfect 5th (3:2 ratio) relative to equal temperament",
          "Approximately +2 cents (nearly identical to ET)",
        ],
        [
          "Pure just Minor 3rd (6:5 ratio) relative to equal temperament",
          "Approximately +16 cents (higher than ET)",
        ],
        [
          "Octave tonic Bb5 measuring +22 cents sharp at fortissimo",
          "Excessive air pressure or tension pushing high pitch sharp",
        ],
      ],
    },
    check: {
      prompt:
        "Using A4 = 440 Hz as reference, which exact frequencies equal one octave below (A3), one octave above (A5), and a pure 3:2 perfect fifth above (E5)?",
      choices: [
        "A3 = 220 Hz, A5 = 880 Hz, and pure E5 = 660 Hz (440 × 3/2)",
        "A3 = 330 Hz, A5 = 660 Hz, and pure E5 = 550 Hz (440 × 5/4)",
        "A3 = 200 Hz, A5 = 800 Hz, and pure E5 = 600 Hz (440 + 160)",
      ],
      correct: 0,
    },
    reteach:
      "Treat self-recorded intonation work like tuning a lens in three steps: Measure, Isolate, Verify. First, review Take 1 and flag just the two or three notes that beat or sag, noting direction (sharp or flat) and chord job (root, 3rd, 5th, or leading tone). Second, play a tonic drone and hold each flagged pitch slowly while adjusting embouchure, finger position, breath, or pitch wheel until acoustic pulsing stills. Third, record Take 2 in full musical context and A/B check those exact bars.",
    transfer: {
      setting: "during an indie studio vocal-and-cello overdub",
      prompt:
        "Reviewing a dry vocal or cello stem over a sustained D-major chord in a DAW, you hear rapid beating on held F#4 (major 3rd), and a tuner reads +15 cents sharp. What is the cleanest fix before heavy digital pitch correction?",
      choices: [
        "Boost high-frequency EQ by +6 dB on F#4 so bright overtones mask the rapid acoustic beating",
        "Keep F#4 at +15 cents sharp and pan the vocal hard left so the clash separates in stereo headphones",
        "Re-track the phrase against a D drone relaxing F#4 down toward pure 5:4 resonance (−14c), then verify",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review all four spots in the Bb-major log (m. 4 D5 +18c, m. 7 F4 −2c, m. 11 A4 −16c, m. 15 Bb5 +22c). Which Take-2 priority plan demonstrates Grade 12 evaluation?",
      choices: [
        "Re-tune only m. 7 F4 because −2 cents is the top concern, leaving measures 4, 11, and 15 completely untouched",
        "Keep m. 7 F4 (beatless), lower m. 4 D5 toward pure 3rd, support m. 11 A4 up, relax m. 15 Bb5, and re-verify",
        "Push the tuning slide all the way in to raise every note across the entire excerpt uniformly by +20 cents",
      ],
      correct: 1,
      rubric: {
        what: "diagnosing sharp/flat cent deviations in self-recordings with acoustic awareness and verifying targeted intonation corrections",
        notYet:
          "Describes tuning generally as 'off' without identifying pitch direction, harmonic context, or a concrete repair strategy.",
        partly:
          "Identifies sharp or flat pitches accurately on a tuner log but omits harmonic context (3rd/5th/leading tone) or A/B verification.",
        yes: "Pinpoints exact pitch deviations, connects them to harmonic-ratio acoustics and technical causes, and executes verifiable Take-2 checks, with live vocal or instrumental intonation evaluated separately by educator observation.",
      },
    },
  },

  // 21. EXTENDED CHORD ANALYSIS (G12 harmony) — keys [2, 0, 1, 1, 0]
  "aivo.music.12.extended-chord-analysis": {
    materials:
      "8-bar C-major jazz-pop lead sheet with stacked chord voicings, chord-quality reference strip (maj9, m9, 13, 7b9, m7b5), and keyboard/DAW voicing analyzer",
    stimulus:
      "Extended & Borrowed Harmony Excerpt (Key of C Major, 4/4, Chord Voicings Bottom-to-Top):\n• m. 1: Cmaj9   (C–E–G–B–D)       -> Imaj9   (diatonic major 7th + major 9th)\n• m. 2: Am9     (A–C–E–G–B)       -> vi9     (diatonic minor 7th + major 9th)\n• m. 3: Fm7     (F–Ab–C–Eb)       -> iv7     (borrowed from parallel C natural minor — modal mixture)\n• m. 4: Bb9     (Bb–D–F–Ab–C)     -> bVII9   (borrowed 'backdoor' dominant from C minor)\n• m. 5: Dm9     (D–F–A–C–E)       -> ii9     (diatonic supertonic minor 9th)\n• m. 6: G13     (G–B–F–A–E)       -> V13     (dominant 7th + 9th A + 13th E; 5th D commonly omitted)\n• m. 7: Abmaj7  (Ab–C–Eb–G)       -> bVImaj7 (borrowed from parallel C minor — modal mixture)\n• m. 8: G7(b9)  (G–B–D–F–Ab)      -> V7(b9)  (dominant 7th with flat 9th Ab pulling down by semitone to G in Cmaj7)",
    teach:
      "Jazz, R&B, film, and pop harmonies extend basic triads upward in thirds—adding 7ths, 9ths, 11ths, and 13ths—while borrowing colorful chords from the parallel minor mode (modal mixture). Reading symbols starts with core triad-and-seventh quality: maj9 stacks major triad, major 7th, and major 9th (C–E–G–B–D); m9 stacks minor triad, minor 7th, and major 9th (D–F–A–C–E); dominant 13 pairs major triad, minor 7th, 9th, and 13th (often omitting the 5th while retaining guide tones 3rd and 7th). In C major, chords introducing Ab, Eb, or Bb—such as Fm7 (iv7), Bb9 (bVII9), and Abmaj7 (bVImaj7)—signal modal borrowing from parallel C minor.",
    guided: {
      prompt:
        "Inspect measures 3, 4, and 7 of the C-major progression (Fm7, Bb9, Abmaj7). Which harmonic device explains the Ab, Eb, and Bb pitches?",
      choices: [
        "All three harmonies are ordinary diatonic seventh chords native to the C-major scale",
        "All three harmonies act as secondary dominants resolving downward by fifth straight into C major",
        "All three use modal mixture—borrowing iv7, bVII9, and bVImaj7 from parallel C natural minor",
      ],
      correct: 2,
      hint: "Match the three flat pitches (Bb, Eb, Ab) against the key signature of parallel C natural minor.",
    },
    practice: {
      prompt:
        "A pop ballad in G major (F#) moves Gmaj7 -> Em9 -> Cm7 -> D7(b9) -> Gmaj7. How should Cm7 (C–Eb–G–Bb) and D7(b9) (D–F#–A–C–Eb) be labeled?",
      choices: [
        "Cm7 is iv7 (borrowed from G minor) and D7(b9) is V7(b9) (dominant 7th with borrowed flat-9th Eb)",
        "Cm7 is IVmaj7 (diatonic in G major) and D7(b9) is ii9 (supertonic minor ninth preparing E minor)",
        "Cm7 is V7/IV (tonicizing C major) and D7(b9) is a fully diminished tonic seventh chord on D",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each spelled chord voicing (bottom to top) to its exact jazz/pop symbol and quality.",
      pairs: [
        [
          "F – A – C – E – G",
          "Fmaj9 (major triad + major 7th + major 9th)",
        ],
        [
          "G – Bb – D – F – A",
          "Gm9 (minor triad + minor 7th + major 9th)",
        ],
        [
          "D – F – Ab – C",
          "Dm7(b5) (half-diminished seventh chord)",
        ],
        [
          "C – E – G – Bb – Db",
          "C7(b9) (dominant seventh with lowered ninth)",
        ],
      ],
    },
    check: {
      prompt:
        "In measure 6 (G13: G–B–F–A–E), why do pianists and arrangers often omit the fifth (D) while always keeping B (3rd), F (7th), and E (13th)?",
      choices: [
        "The fifth D creates an unstable tritone clash against the root G inside dominant voicings",
        "B and F define dominant quality and E adds the 13th, while the 5th is already acoustically reinforced",
        "Thirteenth chords legally exclude every triad tone below the seventh in jazz voice-leading charts",
      ],
      correct: 1,
    },
    reteach:
      "Read any extended or borrowed chord with a two-floor elevator check. On floor one (Root–3rd–5th–7th), check the 3rd and 7th guide tones to pin down quality (maj7, m7, dominant 7, or m7b5). Ride to floor two (9th = 2nd up an octave, 11th = 4th up, 13th = 6th up) to spot color tones or alterations like b9. Finally, scan for b3, b6, or b7 borrowed from parallel minor—like Fm7 (iv7) or Abmaj7 (bVImaj7) bringing bittersweet warmth inside C major.",
    transfer: {
      setting: "when charting an R&B bridge for studio keys",
      prompt:
        "In F major, a pre-chorus finishes with a warm backdoor cadence moving Bbm7 -> Eb9 -> Fmaj9. How should the session chart label Bbm7 and Eb9 in F major?",
      choices: [
        "Bbm7 is IVmaj7 and Eb9 is V9, both strictly diatonic within the F-major key signature",
        "Bbm7 is iv7 and Eb9 is bVII9—both borrowed from parallel F minor to glide smoothly up into Fmaj9",
        "Bbm7 is vii°7 and Eb9 is V7/V tonicizing the dominant C-major chord before the chorus drops",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Analyze four bars in F major: Fmaj9 (F–A–C–E–G) | Dm9 (D–F–A–C–E) | Dbmaj7 (Db–F–Ab–C) | C13 (C–E–Bb–D–A). Which full Roman-numeral label set is accurate?",
      choices: [
        "Imaj9 -> vi9 -> bVImaj7 (borrowed from parallel F minor) -> V13 (dominant 7th + 9th D + 13th A)",
        "I9 -> vi7 -> V7/vi (secondary dominant of Dm) -> Vmaj13 (major seventh dominant harmony)",
        "Imaj9 -> iv9 -> bVIImaj7 (borrowed from G minor) -> V7(b9) (dominant containing lowered ninth Db)",
      ],
      correct: 0,
      rubric: {
        what: "spelling, analyzing, and labeling seventh, ninth, thirteenth, and borrowed chords in jazz and pop progressions",
        notYet:
          "Confuses major/minor/dominant seventh qualities, miscounts upper extensions, or overlooks borrowed parallel-minor accidentals.",
        partly:
          "Identifies diatonic seventh and ninth chords accurately but mislabels modal-mixture chords or altered extensions like b9 and 13.",
        yes: "Accurately spells and labels seventh, extended, altered, and borrowed chords with functional Roman numerals and guide-tone clarity, with keyboard/guitar realization verified separately by educator observation.",
      },
    },
  },

  // 22. INTERPRET GRAPHIC SCORES (G12 notation) — keys [0, 1, 2, 0, 2]
  "aivo.music.12.interpret-graphic-scores": {
    materials:
      "graphic-score plate (Tidal Drift, 60-second proportional timeline), performer realization-key worksheet, visual timer bar, and acoustic or synth/adapted sound palette",
    stimulus:
      "Contemporary Graphic Score Excerpt & Legend — Tidal Drift (60-second proportional timeline, inspired by 20th/21st-century graphic-score lineages such as Cathy Berberian, Cornelius Cardew, and Pauline Oliveros):\n• Horizontal Axis: Proportional time (0:00 -> 0:20 -> 0:40 -> 1:00).\n• Vertical Axis: Relative pitch register (bottom margin = lowest comfortable range; top margin = highest comfortable range; no fixed staff lines).\n• Line Thickness: Dynamic intensity (hairline = pp, medium stroke = mf, heavy solid band = ff).\n• Visual Motifs: Wavy continuous ribbons = sustained sliding glissandi/vibrato; scattered solid dots = brief percussive/staccato attacks; open white rectangular box = intentional resonant silence.\n• Graphic Sequence: [0:00–0:20] hairline wavy ribbon rising gradually from bottom to middle -> [0:20–0:35] burst of heavy solid dots clustered near the top margin -> [0:35–0:45] open white box -> [0:45–1:00] medium wavy ribbon descending back to bottom and thinning to a hairline.",
    teach:
      "Graphic and nonstandard notation grew through twentieth- and twenty-first-century innovators—including Earle Brown, Cathy Berberian, Cornelius Cardew, George Crumb, and Pauline Oliveros—to capture fluid timbres, proportional time, and open collaboration beyond five-line staves. Reading a graphic score is never 'anything goes': disciplined performers design a clear, consistent realization legend mapping time, height, stroke weight, shapes, and silence to repeatable sonic actions. When your legend stays consistent across the full piece, any listener following the graphic plate can hear every visual contour accurately.",
    guided: {
      prompt:
        "Following the Tidal Drift legend, which realization accurately translates all four segments from 0:00 to 1:00?",
      choices: [
        "0:00–0:20 pp rising glide; 0:20–0:35 ff high staccato bursts; 0:35–0:45 silence; 0:45–1:00 mf falling glide fading to pp",
        "0:00–0:20 ff high percussive hits; 0:20–0:35 total silence; 0:35–0:45 steady mf chord; 0:45–1:00 loud rising staccato climb",
        "0:00–1:00 steady C-major scale played continuously at mezzo-forte without pausing at boxes or changing dynamics",
      ],
      correct: 0,
      hint: "Match each segment against the legend: wavy ribbons = sustained glides, solid dots = staccato hits, stroke weight = loudness, white box = silence.",
    },
    practice: {
      prompt:
        "In a contemporary rehearsal on a legend-free graphic score, one player treats jagged zigzags as loud percussive bursts at 0:10, then plays the exact same zigzag as soft glides at 0:45. Why does that weaken the realization?",
      choices: [
        "Contemporary graphic scores forbid performers from ever using soft dynamics near jagged ink shapes",
        "Changing a symbol's sonic meaning mid-piece breaks internal grammar so listeners cannot trace motifs",
        "Performers must convert every visual graphic symbol into strict 4/4 quarter notes before rehearsing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each visual dimension on a graphic score to the sonic parameter it governs in a structured realization key.",
      pairs: [
        [
          "Left-to-right distance along a 0:00–1:00 axis",
          "Proportional event timing and duration",
        ],
        [
          "Vertical height from bottom margin to top margin",
          "Relative pitch register (low to high)",
        ],
        [
          "Stroke thickness shifting from hairline to heavy band",
          "Dynamic level (pp to ff)",
        ],
        [
          "Wavy ribbons vs. solid dots vs. open white box",
          "Articulation, timbre, and intentional silence",
        ],
      ],
    },
    check: {
      prompt:
        "Why do contemporary graphic scores create equitable creative space for mixed ensembles uniting acoustic instruments, voices, synthesizers, and switch/AAC electronic controllers?",
      choices: [
        "Because graphic scores eliminate all timing cues so players never need to track a shared clock",
        "Because graphic scores require zero pre-rehearsal planning before walking onto a concert stage",
        "Mapping relative register, loudness, and texture lets acoustic and digital players share one score",
      ],
      correct: 2,
    },
    reteach:
      "Picture a graphic score as a topographic weather map where you serve as translator turning altitude, storm clusters, and clear skies into sound. Before sounding note one, draft a concise four-row Realization Key: Time, Height, Thickness, and Shapes. Test it with a partner watching the graphic page—if they point straight to 0:20 when loud high staccato dots erupt and freeze right at 0:35 during the open white silence box, your realization key works.",
    transfer: {
      setting: "for a contemporary gallery sound installation",
      prompt:
        "A museum invites your trio (cello, flute, and MIDI sampler) to realize abstract graphic cards showing intersecting circles, dashed arcs, and solid black triangles. What pre-rehearsal tool yields a cohesive realization?",
      choices: [
        "A shared legend defining circles (swells), arcs (plucks/clicks), and triangles (unison hits), plus a visual timer",
        "No shared plan at all, asking each performer to ignore the cards and improvise completely independently for ten minutes",
        "Swapping out the museum's graphic cards for traditional Mozart string quartet parts without notifying the curator",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors write realization keys for Tidal Drift. Simone defines low/mid/high pitch zones, sets hairline/medium/heavy strokes to pp/mf/ff, maps ribbons to glides, dots to crisp percussive hits, and holds silence from 0:35 to 0:45 on a shared visual clock. Marcus writes 'improvise eerie sounds freely for one minute.' Whose plan meets Grade 12 graphic-score standards?",
      choices: [
        "Marcus's plan, because defining explicit mappings limits the open spirit of experimental notation",
        "Both plans equally, because graphic shapes never imply any repeatable connection to resulting sound",
        "Simone's plan, because her consistent key translates every contour, dynamic, and silence audibly",
      ],
      correct: 2,
      rubric: {
        what: "defining and applying an explicit, internally consistent sonic realization key for graphic and nonstandard notation",
        notYet:
          "Treats graphic notation as arbitrary improvisation without establishing consistent links between visual axes, textures, and sound choices.",
        partly:
          "Maps one or two visual traits (such as pitch height or loudness) accurately but applies timing proportions or texture symbols inconsistently.",
        yes: "Establishes a clear, repeatable symbol-to-sound legend honoring proportional time, register, dynamics, timbre, and silence, with live performance realization evaluated separately by educator observation.",
      },
    },
  },

  // 23. MASTER COMPLEX RHYTHMS (G12 rhythm-meter) — keys [1, 0, 2, 2, 1]
  "aivo.music.12.master-complex-rhythms": {
    materials:
      "asymmetric-meter and polyrhythm grid chart (7/8, 5/8, 4:3, 3:2), programmable subdivision metronome, practice-strategy logbook, and percussion pad/switch trigger",
    stimulus:
      "Complex Rhythm Analysis & Practice Protocol:\n• Asymmetric 7/8 Meter (grouped 2+2+3): Constant eighth-note pulse grouped 1-2 | 1-2 | 1-2-3 (two short quarter-note macro-beats + one long dotted-quarter macro-beat).\n• 4-Against-3 Polyrhythm (LCM of 4 and 3 = 12 subdivision units: 1 2 3 4 5 6 7 8 9 10 11 12):\n  - 4-pulse layer strikes every 3 units -> slots 1, 4, 7, 10.\n  - 3-pulse layer strikes every 4 units -> slots 1, 5, 9.\n  - Combined composite rhythm hits slots 1 (Both) – 4 – 5 – 7 – 9 – 10.\n• 3-Against-2 Hemiola (LCM = 6 units): 3-layer hits 1, 3, 5; 2-layer hits 1, 4.\n• Structured Practice Protocol: (1) Lock onto the lowest common subdivision, (2) Strip pitches first to isolate rhythm cleanly on hands, pad, or DAW grid, (3) Chain across barlines at an unhurried, accurate tempo before stepping up gradually only after 3 clean consecutive cycles, (4) Log tempo checkpoints and sticky spots in a practice journal.",
    teach:
      "Mastering complex passages—asymmetric 7/8 and 5/8 meters, shifting mixed bars, or 4:3 and 3:2 polyrhythms—relies on subdivision math rather than blind repetition. In asymmetric meters, keep the smallest common unit (usually the eighth note) strictly equal while grouping macro-beats into short (2) and long (3) spans. For polyrhythms like 4 against 3, compute the Least Common Multiple (LCM(4, 3) = 12) so both layers share one grid: the 4-layer hits 1, 4, 7, 10 and the 3-layer hits 1, 5, 9. Documenting deliberate practice steps—stripping pitches first, chaining barlines, and raising tempo only after three clean reps—builds reliable mastery.",
    guided: {
      prompt:
        "Using the 12-unit LCM grid in the stimulus for a 4-against-3 polyrhythm, which slots hold the 4-pulse layer and 3-pulse layer?",
      choices: [
        "Both layers strike together on slots 1, 4, 7, and 10 because 4 divides evenly into the 12-unit cycle",
        "The 4-layer hits slots 1, 4, 7, 10 and the 3-layer hits slots 1, 5, 9, meeting together only on slot 1",
        "The 4-layer hits slots 1, 3, 5, 7, 9 and the 3-layer hits slots 2, 6, 10 across two separate bars",
      ],
      correct: 1,
      hint: "Space the 4-layer every 3 units (12 ÷ 4 = 3) and the 3-layer every 4 units (12 ÷ 3 = 4) starting from slot 1.",
    },
    practice: {
      prompt:
        "In a 7/8 passage grouped 2+2+3, a player clips the final 3-eighth beat down to two eighths, accidentally turning the bar into 3/4. Which documented drill fixes that error?",
      choices: [
        "Run a steady eighth-note click chanting 1-2 | 1-2 | 1-2-3 unhurriedly so all seven eighths stay equal",
        "Mute the metronome and tap only one macro-downbeat per measure so the inner eighths adjust freely",
        "Rewrite every 7/8 measure into 4/4 by adding one extra eighth rest right before every barline",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each rhythmic hurdle to the subdivision grid or practice-protocol step that solves it.",
      pairs: [
        [
          "Mapping a 3-against-2 hemiola onto one shared pulse grid",
          "6-unit grid (LCM = 6): 3-layer on 1, 3, 5 and 2-layer on 1, 4",
        ],
        [
          "Mapping a 5-against-4 polyrhythm onto one shared pulse grid",
          "20-unit grid (LCM = 20): 5-layer on 1, 5, 9, 13, 17 and 4-layer on 1, 6, 11, 16",
        ],
        [
          "Stumbling right across a barline shifting from 5/8 (3+2) into 7/8 (2+2+3)",
          "Backward chaining across the barline on a steady eighth click before adding notes",
        ],
        [
          "Losing rhythmic accuracy when tricky fingerings collide with syncopated triplets",
          "Strip pitches first to lock pure rhythm on hands, pad, or switch, then re-add notes",
        ],
      ],
    },
    check: {
      prompt:
        "Why does logging exact strategies and tempo milestones in a practice journal outperform simply running a tough passage top-to-bottom ten times?",
      choices: [
        "Running a full piece ten times nonstop guarantees flawless rhythm without needing subdivision math",
        "Practice logs exist solely to verify total hours logged rather than diagnosing specific tough spots",
        "Recording which tool (LCM grid, rhythm-only drill, barline chaining) fixed a bar builds a repeatable method",
      ],
      correct: 2,
    },
    reteach:
      "Picture a 4:3 polyrhythm as two runners circling a 12-post track starting together at Post 1. Runner A lands every 3 posts (1, 4, 7, 10—four equal strides), while Runner B lands every 4 posts (1, 5, 9—three equal strides). Seeing both runners on one 12-post loop clears all mystery: tap the combined rhythm (Both – A – B – A – B – A) calmly until it feels smooth, log the tempo where three reps stay spotless, and then bring pitches back.",
    transfer: {
      setting: "when programming an odd-meter DAW percussion track",
      prompt:
        "A producer programs a 5/8 synth ostinato grouped 3+2 (1-2-3 | 1-2) and layers a 3-against-2 pattern inside a 6/8 bridge. Which DAW grid setup verifies both accurately?",
      choices: [
        "Quantize both passages to quarter notes so all uneven eighth groupings snap into standard 4/4",
        "Switch off the piano-roll grid entirely and drag MIDI hits loosely until waveforms look symmetrical",
        "Use steady eighths in 5/8 (accents on 1 and 4) and a 6-unit grid in 6/8 (3-layer 1,3,5 vs. 2-layer 1,4)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors log practice for a passage shifting from 7/8 (2+2+3) into 4:3. Maya logs an eighth-note click on 7/8, a 12-unit LCM grid for 4:3 tapped rhythm-only before adding pitches, and barline chaining with three clean reps per BPM step. Ryan logs 'played passage at concert tempo twenty minutes straight.' Whose protocol meets Grade 12 standards?",
      choices: [
        "Ryan's protocol, because drilling straight at concert tempo builds instant reflex without extra logs",
        "Maya's protocol, because she unites subdivision math, rhythm-only isolation, barline chaining, and BPM checks",
        "Neither protocol, because advanced polyrhythms must be absorbed strictly by ear without counting subdivisions",
      ],
      correct: 1,
      rubric: {
        what: "analyzing complex asymmetric meters and polyrhythms mathematically and documenting a repeatable practice protocol",
        notYet:
          "Repeats challenging rhythmic passages unsystematically at full tempo or miscalculates beat groupings and polyrhythm alignments.",
        partly:
          "Identifies asymmetric groupings or LCM grids accurately but omits structured isolation, barline chaining, or progress documentation.",
        yes: "Applies exact subdivision/LCM analysis and documents a disciplined, verifiable practice sequence across tempos, with live rhythmic performance evaluated separately by educator observation.",
      },
    },
  },

  // 24. PORTFOLIO THREE WORKS (G12 composition) — keys [2, 1, 0, 0, 1]
  "aivo.music.12.portfolio-three-works": {
    materials:
      "three-work composition portfolio matrix, program-note rubric sheet, copyright/sample-clearance audit form, and full-score/audio export folder",
    stimulus:
      "Senior Composition Portfolio Plan (3 Contrasting Original Works + Program Notes):\n• Work 1 — Glass Harbor (2:45, Solo Piano or Harp): Impressionist modal/quartal harmony, lyrical 6/8 ternary form, intimate pp–mf palette -> highlights harmonic color and idiomatic solo writing.\n• Work 2 — Transit Grid (3:10, Woodwind Quintet): Asymmetric 5/8 and 7/8 interlocking ostinati, contrapuntal fugato development, crisp staccato/marcato drive -> highlights acoustic ensemble scoring and rhythmic counterpoint.\n• Work 3 — Signal to Noise (3:30, Hybrid DAW Electroacoustic Track + Live Cello or MIDI Controller): Original recorded field textures + CC0/cleared synth layers, spatial stereo panning, spectral build-and-decay architecture -> highlights audio engineering, sound design, and modern production workflow.\n• Rights & Attribution Log: Every melody, recording, and sample is 100% original or explicitly documented under Creative Commons Zero / verified license; collaborators credited by role.",
    teach:
      "Building a senior composition portfolio for conservatory review, music-tech programs, or capstone exhibition means curating three genuinely contrasting original works that showcase range across medium, form, harmony, and expression. Three near-identical beats in one key prove only one habit; pairing an acoustic solo miniature, a contrapuntal chamber score, and a hybrid DAW production shows command of both notation craft and modern sound design. Crisp program notes tell listeners what structural ideas to follow, while a clean rights audit verifies original authorship, legal sample clearance, and accurate collaborator credit.",
    guided: {
      prompt:
        "Inspect the three works in the Portfolio Plan. What structural evidence demonstrates strong curatorial contrast?",
      choices: [
        "All three works last exactly three minutes and score the exact same woodwind quintet in 4/4 meter",
        "Each work alters tempo slightly while recycling the same four-chord progression and synthesizer timbre",
        "The trio deliberately spans three contrasting mediums, harmonic-rhythmic vocabularies, and formal structures",
      ],
      correct: 2,
      hint: "Compare instrumentation, harmonic/rhythmic craft, and formal design across Glass Harbor, Transit Grid, and Signal to Noise.",
    },
    practice: {
      prompt:
        "For Work 2 (Transit Grid), a student writes: 'This piece is super cool and took me forever in notation software before deadline; hope you feel hyped!' Which revision meets Grade 12 program-note standards?",
      choices: [
        "Expand the paragraph to narrate every late-night software crash and deadline stress from the semester",
        "List title, quintet scoring, and duration, then guide listeners to how 5/8 and 7/8 motifs collide in fugato",
        "Replace the paragraph with a complete bar-by-bar inventory of every pitch letter and Roman numeral in the piece",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each portfolio artifact or audit item to the college-and-career readiness criterion it fulfills.",
      pairs: [
        [
          "Combining solo acoustic writing, chamber counterpoint, and DAW sound design",
          "Curatorial contrast and breadth",
        ],
        [
          "Drafting a concise listener guide naming form, scoring, and central musical question",
          "Effective program notes",
        ],
        [
          "Documenting original recordings, CC0 sample licenses, and credited collaborators",
          "Copyright and attribution hygiene",
        ],
        [
          "Exporting clean proofed PDF scores alongside balanced, clipping-free WAV/MP3 audio",
          "Professional presentation materials",
        ],
      ],
    },
    check: {
      prompt:
        "In Work 3 (Signal to Noise), a student wants to sample an uncleared 16-bar vocal chorus lifted directly from a commercial hit single for a regional composition contest. Why must that clip be replaced?",
      choices: [
        "Using an uncleared commercial master infringes copyright, undercuts originality, and risks disqualification",
        "High-school composition portfolios prohibit every type of synthesizer, vocal track, or electronic DAW production",
        "Sampling any commercial stereo vocal track automatically degrades audio loudness during WAV master export",
      ],
      correct: 0,
    },
    reteach:
      "Picture a three-work portfolio like an architect's best showcase binder: you would never fill all three tabs with three copies of the same cabin. Pick three works demonstrating distinct strengths—for instance, harmonic color in solo writing, rhythmic counterpoint in acoustic chamber music, and timbre/spatial mixing in hybrid DAW production. Accompany each piece with concise program notes highlighting what to listen for, and verify every melody, poem, and audio sample is original, public domain, or cleared.",
    transfer: {
      setting: "for a university music-technology application",
      prompt:
        "An applicant has selected two portfolio works: a 3-minute acoustic string trio and a 2-minute solo acoustic guitar jazz ballad. Which third original piece best completes portfolio contrast?",
      choices: [
        "A 3-minute hybrid electronic/percussion work with original synthesis, odd meter, and cleared audio",
        "A second 2-minute solo acoustic guitar ballad written in the exact same key, tempo, and ternary form",
        "An unedited acoustic cover recording of a famous classical violin sonata with zero original re-composition",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two senior portfolios. Portfolio A pairs Glass Harbor (modal solo), Transit Grid (5/8–7/8 quintet), and Signal to Noise (hybrid DAW with documented original/CC0 audio), with clean scores and focused program notes. Portfolio B submits three 90-second beats from one uncleared commercial loop pack labeled 'late-night vibes.' Which rubric judgment fits?",
      choices: [
        "Portfolio B excels because sticking tightly to one commercial beat style projects a uniform brand identity",
        "Portfolio A shows Grade 12 mastery through wide contrast, focused program notes, and clean rights hygiene",
        "Both portfolios earn identical credit because each contains three finished audio files with titles",
      ],
      correct: 1,
      rubric: {
        what: "curating three genuinely contrasting original works supported by clear analytical program notes and ethical copyright/attribution documentation",
        notYet:
          "Submits three near-identical sketches, omits clear program notes, or includes uncleared copyrighted materials without proper attribution.",
        partly:
          "Includes three original works with some contrast, but writes overly vague program notes or leaves scoring/audio presentation or credits incomplete.",
        yes: "Curates three distinctly contrasting original works across medium, form, and musical language with authoritative program notes and verified rights hygiene, with original compositional artistry evaluated separately by educator rubric.",
      },
    },
  },

  // 25. PREMIERE EXTENDED WORK (G12 composition) — keys [0, 2, 1, 1, 0]
  "aivo.music.12.premiere-extended-work": {
    materials:
      "8-week premiere production schedule, 3-movement chamber score & parts packet, rehearsal-plan log, stage plot/mic diagram, and text/rights clearance checklist",
    stimulus:
      "Extended-Work Premiere Production Schedule — Suite for Chamber Ensemble (3 Movements, ~7 minutes, 6 Performers, 8-Week Timeline):\n• Weeks 1–2 (Architecture & Feasibility): Finalize 3-movement form map, tonal plan, and player range/accessibility check before full orchestration.\n• Weeks 3–4 (Scoring & Part Engraving): Complete full score, verify all transpositions, engrave clean individual parts (safe page turns, cues, rehearsal letters), and distribute reference MIDI/click study audio.\n• Weeks 5–6 (Read-Through & Version Control): Lead full read-through, log balance/playability bottlenecks, issue clearly dated v2 revised parts (collecting old v1 pages so no player reads outdated music).\n• Week 7 (Sectional & Acoustic Rehearsals): Rehearse movement transitions, calibrate room acoustics or mic/monitor mix, confirm visual/multimodal cues for every entrance and tempo shift.\n• Week 8 (Dress Rehearsal & Premiere): Run full continuous timing check, proof accessible printed/digital program notes and stage plot, verify public-domain or licensed permissions for any set poetry/samples, and lead unified performance.",
    teach:
      "Guiding a multi-section piece from initial plan to live premiere merges compositional architecture with disciplined project management and ensemble leadership. Each stage shields the next: confirming player ranges and accessibility needs early prevents painful rewrites; delivering engraved, transposed parts with study audio weeks ahead builds technical confidence; labeling revised parts with clear version dates (v2) and retrieving v1 prevents rehearsal mix-ups; and rehearsing movement transitions, acoustic balance, stage plots, and text/sample rights turns concert night into confident music-making.",
    guided: {
      prompt:
        "Review Weeks 5–6 of the Premiere Schedule. Why are dating revised v2 parts and collecting outdated v1 copies critical composer-producer habits?",
      choices: [
        "They prevent mismatched bar counts, missing accidentals, and conflicting edits from derailing rehearsals",
        "They cut printing costs by allowing half the players to read v1 while the rest follow v2 on stage",
        "They prove to the audience that zero score adjustments were needed after the first ensemble reading",
      ],
      correct: 0,
      hint: "Think about what happens in Week 7 if one player holds v2 with two inserted bars while another still reads v1.",
    },
    practice: {
      prompt:
        "In Week 2, a senior planning an 8-minute choral-chamber premiere wants to set a living poet's copyrighted poem for Movement II. What step must happen before scoring and printing programs?",
      choices: [
        "Set the text quietly without listing the poet's name so copyright rules do not apply to school concerts",
        "Assume any published poem available in a public library automatically belongs to the public domain",
        "Get written rights-holder permission (or use verified public-domain/original text) with full credit",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each premiere production task to the timeline stage where it keeps an extended work on track.",
      pairs: [
        [
          "Verifying player ranges, adaptive-instrument needs, and 3-movement form plan",
          "Weeks 1–2: Architecture & Feasibility",
        ],
        [
          "Engraving transposed parts with cues, rehearsal letters, and safe page turns",
          "Weeks 3–4: Scoring & Part Engraving",
        ],
        [
          "Leading the first reading, logging playability fixes, and issuing dated v2 parts",
          "Weeks 5–6: Read-Through & Revision",
        ],
        [
          "Confirming stage plot, acoustic balance, continuous timing, and program credits",
          "Week 8: Dress Rehearsal & Premiere",
        ],
      ],
    },
    check: {
      prompt:
        "In Week 7, all three movements sound clean alone, yet the transition from Movement I's soft fade into Movement II's abrupt 7/8 attacca opening stalls. Which rehearsal move fixes it?",
      choices: [
        "Rehearse only Movement III for the rest of Week 7 because Movements I and II already sound strong separately",
        "Isolate the final 4 bars of Movement I across the attacca cue into 8 bars of Movement II with one shared prep beat",
        "Insert a two-minute spoken break between every movement even though the score calls for attacca flow",
      ],
      correct: 1,
    },
    reteach:
      "Think of premiering an extended composition like launching a spacecraft: writing the score builds the frame, engraving parts wires the controls, and rehearsals run pre-launch checks. Even brilliant writing falters if players receive messy parts two days before curtain or never rehearse transitions and room balance. Plan backward across eight weeks: lock feasibility first, distribute clean parts early, enforce dated version control, drill transitions and balance intentionally, and confirm all rights and program credits.",
    transfer: {
      setting: "when producing a live-to-film score premiere",
      prompt:
        "Your ensemble premieres your 6-minute chamber-and-synth score live alongside a student film, with a seated adaptive-controller player triggering live stems. Which Week 8 dress-rehearsal check ensures launch readiness?",
      choices: [
        "Wait until guests take their seats to test projector sync, monitor speaker levels, and controller cables",
        "Test click/streamer sync, check acoustic-synth balance from audience seats, confirm sightlines, and proof credits",
        "Cancel the dress rehearsal completely so the performance feels spontaneous and fresh for the film director",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two premiere workflows for a 3-movement work. Workflow A follows the 8-week timeline—checking ranges early, handing out proofed parts in Week 4, issuing dated v2 fixes after Week 5 reading, rehearsing transitions and balance in Week 7, and verifying text permissions. Workflow B finishes writing at midnight before concert day and emails unproofed concert-pitch PDFs two hours before curtain. Why does Workflow A achieve premiere readiness?",
      choices: [
        "Workflow A unites feasible scoring, clean parts, version control, transition rehearsal, and rights readiness",
        "Workflow B shows deeper artistry because sight-reading unproofed concert PDFs onstage tests player skill",
        "Both workflows deliver identical premieres because skilled ensembles correct transpositions live onstage",
      ],
      correct: 0,
      rubric: {
        what: "planning, scoring, revising, preparing parts, and managing rehearsal and premiere logistics for an extended original work",
        notYet:
          "Leaves scoring, part engraving, revision control, or rehearsal logistics unscheduled until the final moment, preventing coherent ensemble realization.",
        partly:
          "Completes a multi-section score and basic parts but overlooks version control, transition rehearsals, stage acoustics, or rights/program details.",
        yes: "Coordinates architecture, clean part preparation, dated read-through revisions, targeted rehearsals, stage logistics, and ethical rights attribution from sketch to premiere, with live performance leadership evaluated separately by educator observation.",
      },
    },
  },

  // 26. REVISE OWN EXPRESSION (G12 dynamics-expression) — keys [2, 0, 1, 2, 0]
  "aivo.music.12.revise-own-expression": {
    materials:
      "Take 1 vs. Take 2 self-recording comparison table, DAW waveform and loudness-meter readout, annotated 16-bar F-minor score, and A/B critique checklist",
    stimulus:
      "Take 1 vs. Take 2 Expressive Self-Audit — Solo Excerpt (Adagio cantabile, Concert F minor, 4/4, 16 measures):\n• Intended Expressive Plan: Open hushed (p, mm. 1–4), build gradually through mm. 5–10 to one unmistakable apex at m. 11 (f, tenuto on Db5), then taper with poised ritardando across mm. 14–16 to pp.\n• Take 1 Audio & Waveform Audit: DAW dynamic meter shows mm. 1–4 already sitting at mf (erasing soft headroom); m. 8 surges early to f so m. 11 registers flat rather than climactic; mm. 13–14 accelerate slightly instead of broadening, pinching the cadence.\n• Take 2 Targeted Revision Plan:\n  1. Anchor mm. 1–4 at genuine supported p (lower loudness floor / MIDI velocity baseline) to open clear dynamic headroom.\n  2. Hold m. 8 at restrained mf stepping-stone so m. 11 commands the sole peak dynamic and warmest sustained tenuto on Db5.\n  3. Subdivide steady eighth notes through m. 13 before launching a gradual ritardando across beats 2–4 of m. 15 into pp.\n• Take 2 Verification: Side-by-side A/B playback and waveform contour confirm distinct p -> mf -> f -> pp terrace, single peak at m. 11, and unhurried cadential release.",
    teach:
      "How a phrase feels while playing or singing often differs noticeably from what an audience actually hears, making critical self-recording review essential in Grade 12. Strong expressive revision operates like a clean experiment: compare your intended plan against objective audio evidence (and DAW waveform or loudness meters when helpful) to spot exact gaps—such as losing soft headroom, peaking three bars early, or rushing into a cadence. Adjust one to three concrete musical levers on Take 2, then A/B test identical timestamps to verify real artistic progress.",
    guided: {
      prompt:
        "Examine the Take 1 Audit in the stimulus. Why did measure 11 (f, tenuto on Db5) sound flat on Take 1 even though it was played loudly?",
      choices: [
        "Db5 is an unstable scale degree in F minor that should always stay hushed at pianissimo on every phrase",
        "Measure 11 arrived too late inside a 16-bar melody for listeners to recall the opening tempo or mood",
        "Starting mm. 1–4 at mf and peaking early at f in m. 8 spent dynamic headroom before m. 11 arrived",
      ],
      correct: 2,
      hint: "Compare Take 1's real dynamic curve (mf -> f at m. 8 -> f at m. 11) against the intended p -> mf -> f contour.",
    },
    practice: {
      prompt:
        "On Take 1, mm. 13–14 rushed slightly right before the closing ritardando, pinching the cadence. Which Take-2 fix repairs pacing cleanly?",
      choices: [
        "Subdivide steady eighth notes across m. 13 first, then ease gradually through m. 15 into the pp arrival",
        "Double the opening tempo across mm. 1–12 so measures 13–14 sound slower automatically by comparison",
        "Drop meter counting completely after m. 11 and hold every quarter note for random improvised durations",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Take 1 self-recording diagnosis with the targeted Take 2 adjustment that repairs it directly.",
      pairs: [
        [
          "Waveform sits flat and loud from m. 1 to m. 16 with tiny dynamic contrast",
          "Drop soft phrases to true supported p to restore clear p-to-f headroom",
        ],
        [
          "Early crescendo at m. 8 steals drama from the main m. 11 climax",
          "Cap m. 8 at restrained mf and reserve peak weight for m. 11",
        ],
        [
          "Closing ritardando feels abrupt after rushing the lead-in measure",
          "Anchor steady subdivision through m. 13 before tapering across m. 15",
        ],
        [
          "Staccato and legato passages sound nearly identical in playback",
          "Sharpen staccato separation and deepen slurred legato, then A/B verify",
        ],
      ],
    },
    check: {
      prompt:
        "Why is A/B listening between Take 1 and Take 2 at identical timestamps far more reliable than judging Take 2 purely from memory right after recording?",
      choices: [
        "Immediate recall right after playing is always sharper than comparing recorded audio clips directly",
        "Side-by-side A/B checks bypass perception bias and show objectively whether dynamics and pacing improved",
        "Toggling between two tracks automatically repairs pitch and timing errors inside a DAW project",
      ],
      correct: 1,
    },
    reteach:
      "Because your ears sit inches from your own voice or instrument, tiny dynamic nudges feel dramatic to you even when a microphone barely picks them up. Treat Take 1 as honest mirror data rather than a grade on talent. Lay your intended score plan beside three verified Take-1 findings ('m. 1 too loud, m. 8 peaked early, m. 13 rushed'), exaggerate those fixes slightly on Take 2, and toggle straight back and forth until the intended shape jumps clearly out of the speakers.",
    transfer: {
      setting: "during a showcase-track mix and tracking check",
      prompt:
        "On playback, your recorded solo guitar or synth bridge meant to swell from intimate whisper into a bold chorus drop looks flat on the loudness meter. Which fix addresses the musical source?",
      choices: [
        "Keep the flat take untouched and apply a heavy brickwall limiter across the bus to squash all peaks",
        "Cut the bridge out of the arrangement completely so the song jumps straight from verse to outro",
        "Drop the opening touch/velocity to true whisper, build energy across bars 5–8, re-track, and A/B verify",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review the F-minor Take 1 vs. Take 2 Self-Audit in the stimulus. Which written reflection demonstrates authentic Grade 12 expressive revision?",
      choices: [
        "Take 1 lacked headroom (mf start, early m. 8 f, rushed m. 13); Take 2 fixed p start, m. 8 cap, and m. 13 pulse—verified via A/B",
        "Take 1 felt mildly underwhelming overall, so I recorded Take 2 ten minutes later aiming for more emotion and assumed the phrasing improved",
        "Because Take 1 contained zero missed notes or wrong rhythms, no dynamic or pacing edits were needed on Take 2 at all",
      ],
      correct: 0,
      rubric: {
        what: "evaluating recorded expressive outcomes against interpretive intent, applying targeted revisions, and verifying improvement through A/B comparison",
        notYet:
          "Judges a self-recording vaguely ('good' or 'bad') without citing specific dynamic, pacing, or articulation evidence or planning concrete Take-2 adjustments.",
        partly:
          "Identifies one audible gap between intention and recording accurately but revises unsystematically or skips verifiable A/B comparison.",
        yes: "Uses concrete self-recorded audio/waveform evidence to pinpoint expressive gaps, executes targeted dynamic/pacing/articulation revisions, and verifies growth via A/B comparison, with live performance artistry evaluated separately by educator observation.",
      },
    },
  },
};
