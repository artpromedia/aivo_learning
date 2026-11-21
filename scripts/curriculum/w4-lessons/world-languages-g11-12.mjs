/**
 * Wave 4 lesson sources — World Languages (Spanish), Grades 11–12
 * (k12w2-world-languages-9-12, Lingua).
 *
 * Covers all 30 Grade 11 (15) and Grade 12 (15) skills in the Wave 4 manifest
 * for shard `world-languages-g11-12`. Lessons feature college-and-career-ready
 * Spanish comprehension, expression recognition, discourse nuance, script
 * literacy, and intercultural inquiry grounded across Latin America, Spain,
 * and US Spanish-speaking communities.
 *
 * Construct Honesty (R12): All scored digital checks assess comprehension and
 * expression recognition only, never claim certified proficiency ratings, avoid
 * timed or speed-scored wording, and honor voice, AAC, sign, typing, word
 * tiles, and switch scan equally.
 */
export const lessons = {
  // =========================================================================
  // GRADE 11 (15 skills)
  // =========================================================================

  "aivo.world-languages.11.accent-register-differences": {
    materials:
      "captioned regional Spanish audio transcripts, phonetic and pronoun comparison chart (voseo, tuteo, usted, vosotros), highlighters, and AAC response boards",
    stimulus:
      "Paired Audio Transcripts — Topic: Expanding Protected Bike Lanes\n• Clip A (Radio Juvenil, Buenos Aires, Argentina — two university peers): '¿Viste la nueva ciclovía de la calle Corrientes? Vos sabés que antes tomaba el colectivo, pero ahora voy en bici. Mirá, es re práctica aunque llueva.' [Audio note: speaker pronounces 'll' and 'y' in 'calle' and 'llueva' with a soft 'sh' sound.]\n• Clip B (Boletín Municipal, Madrid, Spain — transit spokesperson to residents): 'Estimados vecinos, el ayuntamiento inaugurará diez kilómetros adicionales de carril bici este mes. Les invitamos a consultar el mapa en la plaza central antes de planificar sus desplazamientos.' [Audio note: speaker pronounces 'c' before 'i' and 'z' in 'vecinos', 'bici', and 'plaza' with an interdental 'th' sound.]",
    teach:
      "Following spoken Spanish at natural conversational pacing becomes far clearer when you separate what stays constant — the shared topic — from what shifts across regions and social settings. In Clip A from Buenos Aires, peer intimacy appears through Argentine voseo ('vos sabés', 'mirá'), informal intensifiers ('re práctica'), local vocabulary ('colectivo', 'ciclovía'), and Rioplatense pronunciation of 'll'/'y' as a soft 'sh'. In Clip B from Madrid, institutional formality appears through 'Estimados vecinos', 'Les invitamos', formal nouns ('desplazamientos'), Peninsular lexicon ('ayuntamiento', 'carril bici'), and Castilian pronunciation of 'c/z' as 'th'. Replaying with captions lets you log regional phonology and register choices side by side without treating either variety as less standard.",
    guided: {
      prompt:
        "Compare Clip A from Buenos Aires and Clip B from Madrid on urban cycling. Which pairing accurately identifies one regional pronunciation or vocabulary feature alongside the register difference between the two speakers?",
      choices: [
        "Clip A uses Rioplatense voseo ('vos sabés') and casual peer phrasing, whereas Clip B uses Castilian 'c/z' distinction and formal civic address ('Estimados vecinos').",
        "Clip A uses formal municipal titles ('Estimados vecinos') with Peninsular transit terms, whereas Clip B uses informal Argentine slang and casual peer imperatives.",
        "Clip A and Clip B both employ identical formal public-announcement syntax, differing only in whether the speakers support building cycling lanes downtown.",
      ],
      correct: 0,
      hint: "Check the pronoun and verb endings ('vos sabés', 'mirá') in Clip A against the formal opening ('Estimados vecinos') and audio note in Clip B.",
    },
    practice: {
      prompt:
        "Suppose a commuter from Monterrey, Mexico joins the same broadcast and says: 'Oigan, qué padre que por fin pusieron la ciclovía aquí, pero ojalá también arreglen el camión urbano.' What does the phrasing reveal about speaker variety and social register?",
      choices: [
        "Formal diplomatic Spanish characteristic of Andean parliamentary hearings, signaling strict distance between speakers",
        "Informal Mexican peer speech signaled by 'qué padre' and regional bus vocabulary ('camión urbano')",
        "Written legal Spanish from southern Spain marked by archaic verb conjugations and ceremonial greetings",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each excerpted Spanish audio cue to the linguistic variation category it illustrates.",
      pairs: [
        ["'Vos sabés' and 'Mirá' (Buenos Aires)", "Regional pronoun and verb form (voseo)"],
        ["'El ayuntamiento' vs. 'la alcaldía'", "Regional institutional vocabulary"],
        ["'Estimados vecinos, les invitamos a consultar el mapa'", "Formal public-address register"],
        ["Soft 'sh' on 'calle' vs. 'th' on 'plaza'", "Regional pronunciation pattern"],
      ],
    },
    check: {
      prompt:
        "You listen with captions to two clips about an upcoming neighborhood music festival. Speaker 1 (San Juan, Puerto Rico, chatting with a sibling) drops final '-s' sounds in 'estamos listos' and calls buses 'guaguas'. Speaker 2 (Bogotá, Colombia, speaking on a cultural news desk) enunciates every syllable carefully and addresses listeners with 'ustedes' and 'cordial saludo'. Which conclusion fits both clips accurately?",
      choices: [
        "Speaker 1 makes grammatical errors that obscure the festival schedule, whereas Speaker 2 speaks the only authentic version of Spanish.",
        "Speaker 1 is speaking a formal parliamentary register, whereas Speaker 2 is using regional Caribbean slang meant only for close friends.",
        "Both speakers share clear festival information while reflecting natural Caribbean vs. Andean phonological patterns and informal vs. broadcast registers.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two Spanish audio clips on the same topic, use a three-column listening grid while replaying with captions: Column 1 (Topic Anchor) lists shared facts such as transit routes or dates; Column 2 (Region Cues) notes pronunciation clues like Rioplatense 'll/y', Caribbean aspirated '-s', Castilian 'z/ci', or local words like 'guagua', 'camión', and 'colectivo'; Column 3 (Relationship/Register) tracks pronouns ('tú/vos' vs. 'usted/ustedes') and greeting tone. Separating region from formality keeps you from confusing an informal peer dialect with an error.",
    transfer: {
      setting: "International youth podcast",
      prompt:
        "On a bilingual youth podcast covering recycling, a host from Santiago, Chile asks a classmate '¿Cachái si abrieron el punto limpio?' while a guest engineer from Lima, Peru replies 'Efectivamente, les confirmo que la planta municipal ya recibe vidrio.' How should your listening log summarize the contrast?",
      choices: [
        "The Chilean host uses colloquial peer phrasing ('¿cachái?'), while the Peruvian engineer adopts a formal institutional register ('Efectivamente, les confirmo').",
        "The Chilean host delivers a formal legal ruling on municipal glass quotas, while the Peruvian engineer uses informal Chilean campus slang.",
        "Both speakers switch out of Spanish into Portuguese because the words 'punto limpio' and 'vidrio' do not occur in Andean Spanish.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two audio announcements explain a museum schedule change. Clip 1 (Sevilla, Spain, museum curator to visiting scholars): 'Buenas tardes, les rogamos disculpen el retraso; la sala gótica abrirá a las seis.' Clip 2 (CDMX, Mexico, docent texting a voice note to friends): '¡Qué onda! Al final nos abren la sala hasta las seis, así que cáiganle tranquilos.' Which analysis captures both regional and register features accurately?",
      choices: [
        "Both clips use identical informal greetings, and Clip 1 misuses 'les rogamos' where a casual exclamation belongs.",
        "Clip 1 pairs formal courteous phrasing ('les rogamos disculpen') with institutional distance, while Clip 2 uses informal Mexican peer expressions ('¡Qué onda!', 'cáiganle').",
        "Clip 1 relies on Argentine voseo and street slang, while Clip 2 addresses visiting museum scholars in formal diplomatic Spanish.",
      ],
      correct: 1,
      rubric: {
        what: "distinguished regional accent/lexical cues from formal versus informal register differences across two Spanish audio excerpts on a shared topic",
        notYet:
          "Treats regional pronunciation or vocabulary as a grammatical mistake or misses how the two speakers differ in formality.",
        partly:
          "Identifies either one regional feature or the formal/informal shift between the clips, then explains the second dimension after reviewing the captioned transcript.",
        yes: "Accurately distinguishes regional lexical or phonological variation from social register across both Spanish speakers using voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.11.adapt-register-tone": {
    materials:
      "parallel audience-shift cards (Peer / School Official), Spanish courtesy and subjunctive stems chart, and voice/AAC/keyboard scripting frames",
    stimulus:
      "Core Factual Update to Deliver Twice:\n• Event: Bilingual Robotics & Community Tech Showcase\n• Change: Moved from Thursday at 4:00 p.m. in the cafeteria to Friday at 5:30 p.m. in the auditorium due to electrical maintenance.\n• Action needed: Confirm attendance and table setup.\n\nModel Peer Script (to classmate Diego): 'Oye Diego, te aviso rápido que pasamos la muestra de robótica al viernes a las cinco y media en el auditorio por un arreglo eléctrico. ¿Me confirmas si puedes llevar tu mesa?'\nModel Institutional Script (to Principal Dra. Herrera): 'Buenas tardes, Dra. Herrera. Me comunico para informarle que, debido a trabajos de mantenimiento eléctrico, la muestra de robótica se trasladó al viernes a las 17:30 en el auditorio. Le agradecería mucho que nos confirmara su asistencia.'",
    teach:
      "Adapting a single Spanish message for two different audiences requires holding every core fact steady while transforming pronouns, verb structures, lexical precision, and tone. Notice how the peer version opens directly ('Oye Diego'), uses 'tú' forms ('¿Me confirmas...?'), and everyday phrasing ('un arreglo eléctrico'). For the principal, the same facts shift to 'usted' pronouns ('informarle', 'su asistencia'), formal connectors ('debido a'), precise vocabulary ('mantenimiento eléctrico', 'se trasladó'), and softened subjunctive courtesy ('Le agradecería mucho que nos confirmara'). Whether you deliver the update via voice, AAC, sign, or typed captioning, calibrating register signals social awareness and respect.",
    guided: {
      prompt:
        "Examine the two model scripts for the robotics showcase update. Which set of linguistic adjustments transformed the peer version into an appropriate message for Dra. Herrera without changing the facts?",
      choices: [
        "Removing the time, venue, and electrical-maintenance details completely so the principal reads only a brief generic greeting",
        "Keeping 'Oye' and 'tú' verbs while swapping Spanish terms like 'robótica' and 'auditorio' for informal English loanwords",
        "Shifting from 'tú' to 'usted', using formal phrasing ('debido a mantenimiento eléctrico'), and softening the request ('Le agradecería que nos confirmara')",
      ],
      correct: 2,
      hint: "Compare how the speaker addresses each listener ('Diego' vs. 'Dra. Herrera') and how the request to confirm is phrased in both scripts.",
    },
    practice: {
      prompt:
        "You must tell your school librarian, Señorita Morales, that the Spanish debate club accidentally left a projector cable in Study Room B and will pick it up Monday morning. Which spoken or AAC-delivered version fits that formal relationship best?",
      choices: [
        "Buenos días, Srta. Morales. Disculpe la molestia; ayer dejamos por error un cable de proyector en la sala B. ¿Sería posible recogerlo el lunes por la mañana?",
        "¡Qué tal, Morales! Dejamos tirado un cable en la sala B ayer, así que guárdalo bien porque el lunes caemos por él temprano.",
        "Hola amiga, el club de debate estuvo súper divertido ayer y por cierto nos gustaría comprar otro proyector nuevo el próximo semestre.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish opening or request formula to the audience relationship it best fits.",
      pairs: [
        ["'Estimado profesor Vargas, le escribo para solicitar una cita.'", "Formal academic or institutional recipient"],
        ["'¿Qué pasa, Sofía? Oye, cambiaron el horario del ensayo.'", "Close classmate or peer recipient"],
        ["'Le agradecería que tuviera a bien confirmar la nueva fecha.'", "Formal courtesy request to an official"],
        ["'Avísame por mensaje si alcanzas a llegar a las cinco.'", "Informal check-in with a teammate"],
      ],
    },
    check: {
      prompt:
        "A student is preparing to give the same snow-day reschedule update for a community tutoring session first to a close partner and then to the neighborhood center director. Which pair keeps every logistical detail intact while appropriately shifting register?",
      choices: [
        "Peer: 'Señor compañero, el centro cierra por motivos climáticos hoy.' / Director: 'Oye jefe, hoy no vamos porque cayó nieve, nos vemos el miércoles.'",
        "Peer: 'Oye, por la nieve movieron la tutoría al miércoles a las cuatro.' / Director: 'Buenas tardes, directora; debido a la nevada, la tutoría pasó al miércoles a las 16:00.'",
        "Peer: 'La tutoría se canceló durante el mes entero por la tormenta.' / Director: 'Buenas tardes, directora; confirmamos que la tutoría sigue hoy a las cuatro en punto.'",
      ],
      correct: 1,
    },
    reteach:
      "Think of register adaptation as keeping the suitcase (your exact dates, times, places, and action steps) identical while changing the outfit (how you greet, address, and request). For a peer, pair 'tú' or 'vos' verbs with direct openings ('Oye...', 'Te cuento que...') and warm closings ('¿Te parece?'). For an adult official or community director, switch three anchors right away: (1) formal title ('Buenos días, Prof. / Sra. ...'), (2) 'usted' pronouns and verbs ('le informo', 'su apoyo'), and (3) cushioned requests ('¿Sería tan amable de...?' or 'Le agradeceríamos que...').",
    transfer: {
      setting: "Bilingual clinic internship",
      prompt:
        "Your internship coordinator, Dr. Castellanos, needs to know that your Thursday bilingual intake shift will start thirty minutes late because of a required senior assembly, and you already arranged coverage. Which message maintains formal tone and complete accuracy?",
      choices: [
        "Oye Castellanos, el jueves llego media hora tarde porque tengo asamblea, pero no pasa nada porque ya le pedí el favor a Marta.",
        "Buenas tardes, doctor; quería contarle que la asamblea del jueves durará cuatro horas y probablemente no vuelva al consultorio esta semana.",
        "Buenas tardes, Dr. Castellanos. Le informo con anticipación que el jueves llegaré treinta minutos después por una asamblea obligatoria; ya coordiné con Marta para cubrir ese lapso.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your school choir's concert moved from the gym to the civic theater at 7:00 p.m., and guests still need free passes at the door. Which pair accurately delivers the exact same update to both a best friend and the district arts supervisor?",
      choices: [
        "Friend: 'Oye, el concierto pasó al teatro cívico a las siete; igual piden pase gratis en la entrada.' / Supervisor: 'Estimada supervisora, le comunico que el concierto se trasladó al teatro cívico a las 19:00 y se requerirán pases gratuitos en el acceso.'",
        "Friend: 'Estimado amigo, le comunico que el concierto de música clásica se suspendió.' / Supervisor: '¡Hola! Vente al teatro a las siete porque va a estar buenísimo, nomás agarra tu boleto ahí.'",
        "Friend: 'Nos vemos en el gimnasio a las siete con los boletos pagados.' / Supervisor: 'Estimada supervisora, agradecemos su apoyo durante el concierto que ya realizamos ayer por la noche.'",
      ],
      correct: 0,
      rubric: {
        what: "adapted one Spanish spoken/scripted update across a peer audience and a formal institutional audience while preserving identical factual details",
        notYet:
          "Keeps the same casual register for both listeners or alters key facts (time, venue, or required action) when switching audiences.",
        partly:
          "Adjusts greetings and pronouns for the formal audience accurately, while retaining one informal lexical choice or omitting one logistical detail.",
        yes: "Preserves all core logistical facts across both versions while aligning pronouns, lexical precision, and courtesy structures to each audience via voice, AAC, sign, or typing.",
      },
    },
  },

  "aivo.world-languages.11.analyze-cultural-art": {
    materials:
      "Spanish museum wall-label packet, visual/film/music analysis graphic organizer (Detail -> Effect -> Cultural Perspective), and bilingual arts glossary",
    stimulus:
      "Exhibition Note — Woodcut Print Series 'Raíces en el asfalto' (Marisol Méndez, Oaxaca, Mexico, 2024):\nDescripción de la obra: En un grabado de tinta negra sobre papel de algodón hecho a mano, tres tallos de maíz criollo brotan directamente entre las líneas rectas de un mapa urbano de rutas de autobús. Al fondo, manos tejidas con patrones zapotecos sostienen las paradas del transporte.\nComentario de la artista: 'No quise retratar el campo y la ciudad como enemigos. Al colocar la mazorca dentro del plano urbano, invito a reconocer que la memoria agrícola indígena sostiene la vida cotidiana de quienes hoy migran y trabajan en las capitales.'",
    teach:
      "Analyzing target-culture art, music, or film means tracing how a specific creative choice communicates a cultural perspective rather than merely describing what appears on the surface. In Marisol Méndez's Oaxacan woodcut, the visual contrast between rigid geometric bus lines and organic native corn ('maíz criollo'), combined with handmade cotton paper and Zapotec weaving motifs, embodies a deliberate viewpoint: rural Indigenous heritage is not erased by urban migration but actively sustains modern city life. Whether examining a camera angle in a Colombian documentary, traditional percussion in a Puerto Rican song, or symbolism in a Spanish painting, always anchor your interpretation in an observable creative choice.",
    guided: {
      prompt:
        "Looking at the exhibition note for 'Raíces en el asfalto', how does Marisol Méndez's artistic choice to grow native corn stalks directly through urban bus routes express her cultural perspective?",
      choices: [
        "It argues that public buses should be banned across Oaxaca so cities can return strictly to eighteenth-century farming villages.",
        "It visualizes Indigenous agricultural memory as an active foundation supporting urban migrant workers rather than an opposite force separated from modern cities.",
        "It celebrates industrial highway construction as more visually interesting than handmade cotton paper or traditional Zapotec textile patterns.",
      ],
      correct: 1,
      hint: "Re-read the artist's statement: 'No quise retratar el campo y la ciudad como enemigos...' and look at what the corn stalks do inside the transit map.",
    },
    practice: {
      prompt:
        "In a short Peruvian documentary about Lima's historic plazas, the director transitions from high-speed traffic shots to a lingering, quiet close-up of an elderly street musician tuning a charango while commuters pause to listen. Which analysis best links the director's cinematic choice to a cultural perspective?",
      choices: [
        "The abrupt close-up proves the filmmaker ran out of outdoor lighting and had to film a single musician by accident.",
        "The contrast between traffic footage and the charango implies that modern Peruvian cities no longer have any public transit.",
        "Slowing the camera on the charango highlights how Andean musical heritage creates pockets of shared community reflection amid metropolitan pace.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each specific artistic or musical choice from a Spanish-speaking cultural work to the perspective it communicates.",
      pairs: [
        ["Pairing traditional Puerto Rican panderetas with hip-hop verses", "Links Afro-Caribbean community memory with contemporary youth activism"],
        ["Framing a multigenerational kitchen table in warm golden light in a Mexican film", "Portrays family meals as a site of continuity and collective identity"],
        ["Painting factory workers larger than city skyscrapers in a public mural", "Centers everyday laborers as the primary builders of civic life"],
        ["Recording ambient rain and church bells beneath an Argentine tango solo", "Roots emotional nostalgia in the lived sensory texture of a neighborhood"],
      ],
    },
    check: {
      prompt:
        "A contemporary Spanish playwright in Madrid sets a classic seventeenth-century Golden Age verse play inside a modern late-night metro station, keeping the original poetic meter while dressing actors in commuters' coats. Which explanation best interprets that staging choice?",
      choices: [
        "Blending classical verse with a metro station suggests that centuries-old questions of honor, ambition, and civic belonging still resonate in everyday urban life.",
        "Using a modern metro backdrop shows that the theater company forgot the historical setting of Spain's Golden Age.",
        "Keeping seventeenth-century verse proves that contemporary Spanish audiences cannot understand prose dialogue about public transportation.",
      ],
      correct: 0,
    },
    reteach:
      "Use a three-step visual lens whenever interpreting a Spanish-language artwork, film scene, or song: Step 1 — Name one concrete craft detail you can point to (materials, color contrast, instrument blend, lighting, or lyric metaphor). Step 2 — Ask what tension or relationship that choice creates (for example, ancestral corn intersecting transit routes). Step 3 — State the creator's cultural perspective in plain terms ('Through X, the creator suggests that Y...'). Staying tied to specific craft evidence prevents sweeping stereotypes about a whole culture.",
    transfer: {
      setting: "Bilingual film festival panel",
      prompt:
        "During a student film Q&A on a Cuban short film set in Havana, an audience member asks why the director kept handwritten family letters on screen in Spanish even when the narrator spoke in English. Which response best explains the creative choice?",
      choices: [
        "The director probably forgot to translate the scanned letters before exporting the final cut for the festival screening.",
        "Showing the original Spanish handwriting preserves the intimate emotional voice of family correspondence across generations and borders.",
        "Spanish handwriting is strictly required by international film festivals whenever any character lives in the Caribbean.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Listen to this lyric note from a Colombian cumbia-fusion song ('Río Magdalena'): the composer opens with wooden gaita flutes recorded beside river currents, then layers metallic industrial rhythms during the chorus singing 'el río recuerda lo que el concreto olvida'. Which interpretation best links the musical choice to its cultural viewpoint?",
      choices: [
        "The metallic rhythms celebrate paving over Colombia's waterways because industrial percussion always overrides wooden flutes.",
        "The composer combined gaita flutes and industrial beats solely because no traditional drummers were available during recording.",
        "Contrasting natural river sounds and gaita flutes against metallic beats conveys concern that rapid development overlooks ecological and cultural memory tied to the river.",
      ],
      correct: 2,
      rubric: {
        what: "connected a specific visual, musical, or cinematic choice in a Spanish-speaking cultural work to the perspective expressed by its creator",
        notYet:
          "Describes a surface object or genre label without explaining what perspective or cultural tension the creator's choice communicates.",
        partly:
          "Names a clear artistic or musical detail and hints at mood, then connects that detail to a specific cultural viewpoint with prompting.",
        yes: "Cites a concrete craft detail from an artwork, film, or song and explains convincingly how it expresses a nuanced cultural perspective.",
      },
    },
  },

  "aivo.world-languages.11.calligraphy-typography-sample": {
    materials:
      "Spanish lettering specimen sheet (letra bastarda española, Mexican rótulo popular, modern editorial serif), calligraphy practice grid, and digital typography inspection cards",
    stimulus:
      "Spanish Script & Typography Study Specimens:\n• Specimen A — Letra bastarda española (18th-century Spanish calligraphic hand taught by Francisco Javier de Santiago Palomares): slight rightward slant, open oval counters, flowing ascenders, and clear detached tildes and curved virgulilla over 'ñ'.\n• Specimen B — Rótulo popular mexicano (hand-painted neighborhood storefront lettering, CDMX & Oaxaca): bold condensed display capitals with drop shadows, vivid contrast, and prominently integrated inverted punctuation ('¿ ¡') plus bold accent marks ('É', 'Ó', 'Á') so passersby read words accurately from across the street.\n• Student Poster Draft: Headline 'FERIA DE POESIA Y MUSICA — ¡ANO NUEVO CULTURAL!' (missing tildes on POESÍA/MÚSICA and missing virgulilla on AÑO, turning 'año' [year] into an unintended word).",
    teach:
      "Spanish uses the Latin alphabet, yet its script and typographic traditions carry distinctive visual and orthographic demands that directly govern meaning. From eighteenth-century 'letra bastarda española' manuals to vibrant hand-painted Mexican 'rótulos populares' and contemporary Spanish book design, skilled letterers treat diacritics — acute tildes ('á, é, í, ó, ú'), the 'ñ' virgulilla, the diéresis ('ü'), and paired inverted marks ('¿ ¡') — as structural parts of letter architecture rather than optional afterthoughts. Leaving the tilde off 'AÑO' or 'POESÍA' in a stylized poster headline does not just look unfinished; it alters pronunciation or creates an entirely different word. Studying a documented tradition means borrowing its expressive rhythm while preserving full Spanish legibility.",
    guided: {
      prompt:
        "Inspect the Student Poster Draft against Specimens A and B. What critical Spanish script-design issue must the designer fix before printing the stylized headline?",
      choices: [
        "Remove the inverted exclamation mark so the stylized headline matches English typography conventions.",
        "Restore the acute accents on 'POESÍA' and 'MÚSICA' and the virgulilla on 'AÑO' so the stylized lettering stays accurate and readable.",
        "Convert the entire poster into all-lowercase unspaced script because capitalized Spanish headlines never carry accent marks.",
      ],
      correct: 1,
      hint: "Check the spelling of 'POESIA', 'MUSICA', and 'ANO' in the draft — remember that uppercase letters in Spanish still require tildes and 'ñ'.",
    },
    practice: {
      prompt:
        "A student designs a Spanish theater playbill inspired by Mexican 'rótulo popular' signage. Which design decision best honors that lettering tradition while safeguarding readability?",
      choices: [
        "Using bold high-contrast block letters with clean drop shadows while sizing the 'ñ' virgulilla and '¿ ¡' marks clearly above and around the baseline",
        "Hiding all accent marks inside heavy decorative floral borders so viewers must guess which syllable carries stress",
        "Stretching letters horizontally until 'r', 'n', and 'ñ' fuse together into one solid decorative bar across the title",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish orthographic or typographic element to the functional role it plays in a styled script design.",
      pairs: [
        ["Curved virgulilla over 'ñ' in 'AÑO / SUEÑO'", "Distinguishes a distinct Spanish consonant and word meaning"],
        ["Opening '¿' and '¡' at sentence start", "Signals question or exclamation tone before the reader finishes the line"],
        ["Acute tildes on uppercase 'CRÓNICA / MÚSICA'", "Marks exact stressed syllable even in all-caps display headings"],
        ["Open oval counters in 'letra bastarda española'", "Preserves quick legibility across slanted handwritten strokes"],
      ],
    },
    check: {
      prompt:
        "In a graphic-design critique, a classmate argues that uppercase Spanish poster titles ('HISTORIA DEL TEATRO ESPANOL') do not need tildes or the 'ñ' wave because display fonts look cleaner without marks above tall capitals. Which evidence-based response reflects standard Spanish typography (RAE and Hispanic editorial practice)?",
      choices: [
        "Upper-case Spanish letters drop accents automatically in print design, leaving only handwritten essays responsible for diacritics.",
        "Only the letter 'ñ' survives in uppercase display fonts, while acute accents on vowels belong solely to dictionary pronunciation guides.",
        "Uppercase letters in Spanish follow the exact same accent and 'ñ' rules as lowercase letters, so skilled typographers design tight, legible diacritics into display capitals.",
      ],
      correct: 2,
    },
    reteach:
      "When reproducing a Spanish calligraphic or typographic style — whether slanted 'letra bastarda española', hand-painted 'rótulo' block letters, or clean editorial print — run a four-point Spanish Legibility Audit before finalizing: (1) Accent Check: does every stressed vowel and uppercase heading keep its acute tilde ('Á, É, Í, Ó, Ú')? (2) Distinct-Letter Check: are 'ñ' and 'ü' unmistakable from 'n' and 'u'? (3) Paired-Mark Check: do questions and exclamations open with '¿' and '¡'? (4) Spacing Check: do flourishes stay clear of neighboring diacritics? Style should amplify meaning, never erase it.",
    transfer: {
      setting: "Bilingual museum exhibit signage",
      prompt:
        "You are lettering a Spanish gallery title banner inspired by classical Spanish book printing for an exhibit called 'Páginas de Antigüedad y Sueños'. Which typographic adjustment keeps the classical flair readable from three meters away?",
      choices: [
        "Shrink the diéresis on 'Antigüedad' and delete the accent on 'Páginas' so every letter aligns to one flat horizontal line.",
        "Keep generous letter spacing and crisp weight on the acute accent ('á'), diéresis ('ü'), and virgulilla ('ñ') so none collide with tall ascenders.",
        "Stack all four words tightly with zero spacing between lines so ornamental swashes overlap the vowel marks.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student recreates a Spanish poetry broadside styled after 'letra bastarda española' for the verse '¿Quién guardará el último sueño de la ciudad?' and writes a brief design note. Which choice shows both faithful stylistic borrowing and accurate Spanish readability justification?",
      choices: [
        "Maintains a gentle rightward slant and open letter bowls while keeping crisp detached marks on '¿', 'Quién', 'guardará', 'último', and 'sueño' so readers parse stress and tone cleanly.",
        "Applies a uniform rightward slant and removes '¿' plus all vowel tildes so the sweeping calligraphic strokes flow uninterrupted across the page.",
        "Copies an unrelated gothic blackletter block font with compressed spacing that merges 'u', 'e', and 'ñ' into identical vertical strokes.",
      ],
      correct: 0,
      rubric: {
        what: "applied a documented Spanish lettering or typographic feature to a styled sample while preserving and explaining diacritic and structural readability",
        notYet:
          "Copies decorative flourishes while omitting required Spanish diacritics ('ñ', acute accents, 'ü', '¿ ¡') or losing basic letter legibility.",
        partly:
          "Reproduces one clear feature of a Spanish lettering tradition accurately, then repairs a missing accent or explains its readability benefit with guidance.",
        yes: "Integrates documented Spanish calligraphic or typographic characteristics cleanly while preserving all required diacritics and explaining how readability was maintained.",
      },
    },
  },

  "aivo.world-languages.11.cite-text-evidence": {
    materials:
      "numbered Spanish literary and press excerpts, claim-to-line evidence tracker, colored highlighters, and citation stems",
    stimulus:
      "Crónica urbana (Bogotá, Colombia) — 'El último taller de encuadernación de La Candelaria'\n(1) Cada mañana a las siete, don Ramiro levanta la reja metálica de un local que apenas mide tres metros de ancho.\n(2) Tres constructoras ya le han ofrecido comprar la esquina para levantar una cadena de cafeterías modernas.\n(3) 'No guardo papel viejo', susurra mientras alisa con el pulgar la costura de un diccionario de 1958; 'guardo las preguntas que nadie terminó de responder'.\n(4) En la pared cuelgan recibos amarillentos de estudiantes universitarios que alguna vez dejaron tesis y poemarios para coser a mano.\n(5) Aunque sus manos tiemblan al enhebrar la aguja curva, sonríe cuando una joven entra cargando una novela heredada de su abuela.",
    teach:
      "Strong literary and journalistic interpretation in Spanish depends on defending an inference with the exact line that carries its weight, not merely gesturing vaguely at the whole passage. Suppose you infer that don Ramiro values his workshop as a living archive of human curiosity rather than a real-estate asset. Line 1 tells us the shop's size and hours, and Line 2 introduces the buyout offers, but Line 3 ('guardo las preguntas que nadie terminó de responder') directly substantiates his philosophy toward books. Citing exact numbered lines or brief Spanish quotes shows readers precisely how your conclusion grows out of the author's wording.",
    guided: {
      prompt:
        "Read the Bogotá chronicle about don Ramiro's bookbinding shop. Which numbered line most directly supports the inference that don Ramiro views book restoration as preserving human inquiry rather than merely repairing physical objects?",
      choices: [
        "Line 3, where he murmurs that he does not keep old paper, but rather 'las preguntas que nadie terminó de responder'.",
        "Line 1, which notes that he raises the metal gate every morning at seven in a shop barely three meters wide.",
        "Line 2, which reports that three development companies offered to purchase the corner for modern coffee shops.",
      ],
      correct: 0,
      hint: "Look for the line containing don Ramiro's own spoken contrast between 'papel viejo' and what he truly preserves.",
    },
    practice: {
      prompt:
        "Which textual evidence from the same Bogotá excerpt best supports the claim that don Ramiro's craft continues to connect different generations despite his advancing age?",
      choices: [
        "Line 2's mention that commercial chains want to renovate the historic corner of La Candelaria.",
        "Line 1's measurement showing that his narrow downtown storefront opens consistently at seven in the morning.",
        "Line 5's detail that his hands tremble threading the needle yet he smiles when a young woman brings in her grandmother's novel.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each interpretive claim about the Bogotá chronicle to the specific line detail that anchors it.",
      pairs: [
        ["Economic redevelopment threatens the workshop's location.", "Line 2: three developers offered to buy the corner for coffee chains"],
        ["Past university scholars relied on the shop for academic work.", "Line 4: yellowed receipts from students who brought theses to be hand-sewn"],
        ["Physical aging makes fine manual work harder for the craftsman.", "Line 5: his hands tremble while threading the curved needle"],
        ["The workshop operates in a modest, compact street space.", "Line 1: a shop barely three meters wide behind a metal shutter"],
      ],
    },
    check: {
      prompt:
        "Read this press excerpt from Lima, Peru: '(1) En el mercado de Surquillo, los puestos de frutas amazónicas duplicaron sus ventas este año. (2) Sin embargo, doña Rosa advierte que las lluvias irregulares encarecieron el transporte fluvial desde Ucayali. (3) \"La gente pide más camu camu, pero a veces el camión llega con la mitad de cajas\", explica.' Which line best supports the conclusion that rising consumer demand does not automatically guarantee steady supply?",
      choices: [
        "Line 1, because doubling sales proves every vendor receives twice as many fruit shipments weekly.",
        "Line 3, where doña Rosa contrasts higher demand for camu camu with trucks arriving only half full.",
        "None of the lines, because the excerpt focuses strictly on tourist dining habits rather than agricultural logistics.",
      ],
      correct: 1,
    },
    reteach:
      "Treat textual citation in Spanish reading like a courtroom exhibit: never hand the judge an entire folder when one specific sentence proves the point. First, write your claim in one clear phrase ('Don Ramiro rejects treating books as disposable goods'). Second, scan the numbered lines and eliminate lines that only give background setting or facts unrelated to the claim. Third, quote the sharpest 5–12 Spanish words (or cite the exact line number) and explain in one connecting phrase how those exact words back up your reading.",
    transfer: {
      setting: "Spanish literature seminar",
      prompt:
        "In a short story from Sevilla, an emigrating student writes: '(1) Guardé dos abrigos en la maleta azul. (2) Mi madre metió en silencio un frasco de romero seco entre mis cuadernos de arquitectura. (3) El tren partió puntual hacia el norte.' A peer claims the mother expresses unspoken affection through a sensory reminder of home. Which citation defends that reading?",
      choices: [
        "Line 2, where the mother silently tucks a jar of dried rosemary between the narrator's architecture notebooks.",
        "Line 1, which mentions packing two winter coats inside a blue suitcase before leaving home.",
        "Line 3, which confirms that the northbound train departed precisely according to the printed timetable.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this Madrid newspaper excerpt on neighborhood libraries: '(1) La biblioteca pública del barrio amplió su horario hasta las nueve de la noche. (2) Entre las siete y las nueve, la mayoría de las mesas no las ocupan lectores de novelas, sino adultos que preparan oposiciones y jóvenes sin escritorio tranquilo en casa. (3) \"Aquí el silencio es un bien común\", resume la bibliotecaria.' Which claim-plus-evidence pair is best substantiated by the excerpt?",
      choices: [
        "Claim: Evening visitors come primarily to borrow mystery novels. Evidence: Line 1 notes the branch extended its evening closing time to nine.",
        "Claim: The librarian wants to shorten evening hours due to crowding. Evidence: Line 3 reports that she summarizes the branch's main policy.",
        "Claim: Extended hours meet a shared equity need for quiet study space. Evidence: Lines 2–3 show adults and youth without quiet home desks using tables while the librarian calls silence 'un bien común'.",
      ],
      correct: 2,
      rubric: {
        what: "supported an interpretive conclusion about a Spanish literary or press excerpt by citing the exact line or wording that substantiates it",
        notYet:
          "Offers a broad personal reaction or cites a background detail that does not directly prove the stated interpretation.",
        partly:
          "States a plausible interpretation of the Spanish text and narrows down the right paragraph, then pinpoints the decisive line with guidance.",
        yes: "Pairs a clear interpretive claim with the exact supporting Spanish line or quotation and explains how that wording backs the conclusion.",
      },
    },
  },

  "aivo.world-languages.11.compare-rhetorical-conventions": {
    materials:
      "side-by-side Spanish and English formal appeals, politeness strategy reference table, and cross-linguistic discourse cards",
    stimulus:
      "Paired Public Appeals — Community Riverfront Cleanup Invitation:\n• English Municipal Notice: 'Help Keep Cedar Creek Clean! Join Saturday's cleanup at 9:00 a.m. Bring sturdy gloves and water. Sign up online by Thursday so crews can assign zones.'\n• Spanish Civic Letter (Valparaíso, Chile): 'Estimados vecinos y vecinas de nuestra comunidad: Con el más cordial saludo nos dirigimos a ustedes a fin de invitarles a participar en la jornada de recuperación del estero este sábado a las 9:00 horas. Agradeceríamos enormemente que pudieran confirmar su valiosa presencia antes del jueves y asistir con guantes adecuados. Confiamos en que, unidos, lograremos proteger este espacio que nos pertenece a todos. Reciban un afectuoso saludo, Comité Vecinal.'",
    teach:
      "Formal public writing and speeches in English and Spanish often pursue the exact same civic goal while relying on distinct rhetorical and politeness conventions. Notice how the English municipal appeal prioritizes concision and immediate action: short imperatives ('Join', 'Bring', 'Sign up') signal efficiency and respect for the reader's time. The formal Spanish appeal from Valparaíso establishes shared social standing before making a request: it opens with inclusive relational framing ('Estimados vecinos y vecinas', 'Con el más cordial saludo'), cushions the action step with conditional-subjunctive courtesy ('Agradeceríamos enormemente que pudieran confirmar'), invokes collective stewardship ('este espacio que nos pertenece a todos'), and closes warmly ('Reciban un afectuoso saludo'). Recognizing these conventions prevents learners from misreading English brevity as rudeness or Spanish elaboration as evasiveness.",
    guided: {
      prompt:
        "Compare the English municipal notice and the Valparaíso civic letter side by side. How does each appeal show respect for its audience while requesting the same Saturday volunteer action?",
      choices: [
        "The English notice relies on ceremonial salutations and softened subjunctive requests, whereas the Spanish letter uses brisk commands without any greeting.",
        "Neither appeal respects its audience properly because both ask neighborhood volunteers to supply their own work gloves on a Saturday morning.",
        "The English notice signals respect through crisp imperatives, whereas the Spanish letter builds warmth via formal salutation, conditional courtesy, and solidarity.",
      ],
      correct: 2,
      hint: "Look at how each text opens and phrases the request to confirm attendance before Thursday.",
    },
    practice: {
      prompt:
        "You are translating a direct English scholarship reminder ('Submit your transcript by May 5. Late files will not be reviewed.') into a culturally appropriate formal Spanish notice for families in San Antonio. Which version applies Spanish formal politeness conventions accurately without losing the firm deadline?",
      choices: [
        "Entreguen sus expedientes académicos antes del 5 de mayo de inmediato porque jamás revisaremos documentos entregados fuera de tiempo.",
        "Estimadas familias: Les recordamos amablemente enviar el expediente antes del 5 de mayo; tras esa fecha no podremos evaluar solicitudes adicionales.",
        "Queridos amigos del vecindario, cuando tengan un tiempo libre durante el verano nos mandan sus calificaciones escolares por correo si gustan.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rhetorical convention to the communicative purpose it typically serves in formal Spanish or English public appeals.",
      pairs: [
        ["'Agradeceríamos que consideraran esta propuesta' (Spanish)", "Softens a formal request through conditional and subjunctive courtesy"],
        ["'Sign up online by Thursday.' (English)", "Signals efficiency through concise, action-first imperative phrasing"],
        ["'Estimadas autoridades y vecinos de la comuna' (Spanish)", "Establishes relational respect and audience inclusion before stating the ask"],
        ["'Reciba un cordial saludo, Atentamente' (Spanish)", "Closes formal correspondence by affirming ongoing goodwill"],
      ],
    },
    check: {
      prompt:
        "In a bilingual student council speech, a speaker opens the English section with 'We need better lighting by the bus stop—here are three budget steps' and opens the Spanish section with 'Agradecemos profundamente su presencia hoy; nos une el deseo de garantizar un regreso seguro para cada estudiante, y por ello proponemos tres medidas.' Why is this contrast rhetorically effective?",
      choices: [
        "It matches English expectations for upfront problem-solution framing while matching formal Spanish expectations for relational framing and shared purpose.",
        "It conceals the bus-stop lighting proposal from Spanish-speaking families so only English-speaking attendees evaluate the three budget steps.",
        "It follows a formal municipal rule requiring Spanish civic speeches to avoid budget topics until an English summary finishes.",
      ],
      correct: 0,
    },
    reteach:
      "When comparing rhetorical conventions across English and Spanish, avoid ranking one style as 'better' or 'more polite' overall — instead ask what value each convention signals. Formal English public appeals frequently emphasize directness, brevity, and individual action steps ('Do X by Y'). Formal Spanish public letters and speeches frequently emphasize interpersonal framing ('Estimados...'), softened obligation ('les rogamos / agradeceríamos que...'), shared solidarity ('juntos', 'nuestra comunidad'), and courteous farewells. Naming both the shared goal and the differing framing tools builds strong intercultural literacy.",
    transfer: {
      setting: "Bilingual museum fundraising letter",
      prompt:
        "A bilingual arts center asks you to adapt its concise English donor appeal ('Give $25 today to fund youth ceramics.') into formal Spanish for a regional newsletter. Which draft preserves the donation goal while reflecting Spanish formal appeal conventions?",
      choices: [
        "Envíen veinticinco dólares hoy mismo para pagar arcilla en el taller juvenil sin demora ni explicaciones adicionales.",
        "Nuestros talleres comunitarios de cerámica funcionan desde 1998 y cada martes nuestros instructores limpian los hornos eléctricos.",
        "Les invitamos cordialmente a sumarse con un aporte de veinticinco dólares para sostener nuestros talleres juveniles de cerámica.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two formal speeches asking a city council to expand library Wi-Fi. Speech A (English): 'Councilmembers, 400 students lack home broadband. Please fund three hotspots this quarter.' Speech B (Spanish): 'Honorables concejales: Valoramos su compromiso con la educación pública. Dado que cuatrocientos estudiantes carecen de conexión en casa, les solicitamos respetuosamente aprobar tres puntos de acceso este trimestre.' Which comparison explains both appeals accurately?",
      choices: [
        "Speech A omits the student broadband statistic to save time, whereas Speech B relies exclusively on emotional flattery without naming a specific funding request.",
        "Both cite 400 students and three hotspots, with Speech A using concise problem-request framing and Speech B adding honorifics, shared values, and formal courtesy.",
        "Speech B softens the request with courtesy phrases so heavily that councilmembers cannot determine how many hotspots or which quarter the speaker proposes.",
      ],
      correct: 1,
      rubric: {
        what: "compared rhetorical and politeness conventions across formal Spanish and English public appeals while recognizing how each preserves audience respect",
        notYet:
          "Judges one language's formal style as rude or overly wordy without identifying the specific politeness and framing conventions used by each.",
        partly:
          "Identifies one surface difference such as length or greeting formula, then explains how both texts sustain respect and clear requests when prompted.",
        yes: "Accurately compares how Spanish and English formal appeals use openings, request softening, solidarity cues, and concision to pursue the same public goal respectfully.",
      },
    },
  },

  "aivo.world-languages.11.creative-writing-piece": {
    materials:
      "Spanish figurative-language craft cards (metáfora, personificación, modismos regionales), literal-to-figurative revision strips, and writer's workshop rubric",
    stimulus:
      "Creative Revision Pair — Scene: Rainstorm Over Plaza de Armas, Guadalajara, Mexico\n• Literal Draft: 'Llovía mucho en la plaza. El sonido del agua en los techos era fuerte y la gente tenía miedo de llegar tarde en el tráfico difícil.'\n• Figurative & Idiomatic Revision: 'La lluvia tamborileaba sobre los portales como si quisiera cobrar una deuda antigua, mientras los conductores se metían de lleno en la boca del lobo del tráfico nocturno y los vendedores recogían sus lonas en un abrir y cerrar de ojos.'",
    teach:
      "In Spanish creative writing — whether a poem, short narrative, or dramatic scene — figurative imagery and authentic idioms transform a flat report into a vivid experience that carries emotional subtext. Notice how the literal draft merely records weather and traffic, whereas the revision uses personification ('La lluvia tamborileaba... como si quisiera cobrar una deuda antigua') to create urgent tension, paired with natural Spanish idioms ('meterse en la boca del lobo' for walking straight into trouble, and 'en un abrir y cerrar de ojos' for sudden motion). Effective figurative language is never word-for-word translation from English idioms; it draws on images and expressions that carry natural rhythm and resonance in Spanish.",
    guided: {
      prompt:
        "Compare the literal draft and the revised Guadalajara storm scene. How do the figurative and idiomatic choices in the revision change what the reader experiences?",
      choices: [
        "They shift the rain from a neutral weather report into a tense, insistent presence and convey commuters' risk and vendors' swift reaction visually.",
        "They change the story's setting from an evening storm in Guadalajara to a sunny morning walk in a rural mountain forest.",
        "They eliminate every concrete detail about traffic and market awnings so the reader cannot tell what happened in the plaza.",
      ],
      correct: 0,
      hint: "Look closely at what 'como si quisiera cobrar una deuda antigua' and 'en la boca del lobo' add beyond the bare facts of rain and traffic.",
    },
    practice: {
      prompt:
        "You are writing a Spanish short scene where a student realizes she cannot please both her demanding orchestra director and her family's Saturday bakery shift. Which line uses a natural Spanish idiom to convey being trapped between two tough choices?",
      choices: [
        "Elena caminó despacio hacia la panadería porque la música de violín tiene cuatro cuerdas muy distintas y exige práctica.",
        "Elena sentía los gatos y los perros lloviendo encima de su partitura durante el ensayo completo de la orquesta.",
        "Elena se sentía entre la espada y la pared: si faltaba al ensayo perdería su solo, pero su familia necesitaba apoyo.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each authentic Spanish figurative expression or idiom to the implied meaning it adds to a creative piece.",
      pairs: [
        ["'estar entre la espada y la pared'", "Facing a dilemma with pressure from both sides"],
        ["'dar en el clavo'", "Pinpointing an exact truth or hidden cause"],
        ["'tirar la toalla'", "Giving up after prolonged effort"],
        ["'el silencio pesaba como plomo'", "Creating tense, heavy emotional atmosphere"],
      ],
    },
    check: {
      prompt:
        "A student writes a Spanish poem about leaving their childhood coastal town and wants to revise the flat line 'Extraño mucho el mar por la noche' so it evokes sensory memory without naming the word 'extraño'. Which poetic line achieves that effect best?",
      choices: [
        "En mi cuarto de cemento todavía se escucha la sal golpeando una ventana que ya no da a la playa.",
        "El océano contiene agua salada y olas grandes que se mueven todos los días del año calendario.",
        "Mi departamento nuevo queda lejos de la costa y extraño bastante ir a nadar los fines de semana.",
      ],
      correct: 0,
    },
    reteach:
      "To upgrade a Spanish scene or poem from literal summary to evocative writing, try the Swap-One-Lens method: keep your basic plot intact, then select one key sentence and ask, 'What would this feel, sound, or weigh like if it were alive?' Turn 'el viento era frío' into personification ('el viento mordía las esquinas de la calle'), or replace a plain statement of hesitation with an authentic Spanish idiom such as 'andarse por las ramas' (beating around the bush) or 'quedarse helado' (freezing in shock). Always verify that an idiom is genuinely used in Spanish rather than translated literally from English.",
    transfer: {
      setting: "Bilingual literary magazine",
      prompt:
        "You are editing a dramatic dialogue in Spanish where a character avoids admitting they lost a borrowed heirloom compass until their sibling urges them to speak plainly. Which idiomatic Spanish line fits the sibling's prompt naturally?",
      choices: [
        "Deja de romper una pierna en la sala y cuéntame sobre el clima de mañana.",
        "Deja de andarte por las ramas y dime de una vez qué pasó con la brújula del abuelo.",
        "Por favor, camina alrededor del arbusto del patio mientras preparo una sopa caliente.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which short Spanish micro-scene best combines sensory imagery and a genuine Spanish idiom to shift meaning beyond literal narration?",
      choices: [
        "La biblioteca estaba abierta hasta las ocho. Marcos leyó un libro de historia durante dos horas y después regresó a su casa en autobús.",
        "Marcos rompió el hielo con un martillo metálico en la cocina mientras el libro de historia permanecía sobre la mesa de madera.",
        "Al abrir el cuaderno amarillento, el polvo flotó como memoria despierta y Marcos dio en el clavo: la firma al margen pertenecía a su bisabuela.",
      ],
      correct: 2,
      rubric: {
        what: "used authentic Spanish figurative imagery or idiomatic expressions to enrich mood and implied meaning in a creative piece",
        notYet:
          "Relies strictly on literal flat statements or translates English idioms word-for-word in ways that lose natural Spanish sense.",
        partly:
          "Includes one vivid image or authentic Spanish idiom, then sharpens how it connects to the scene's mood or character tension with feedback.",
        yes: "Integrates evocative Spanish imagery and authentic idiomatic language purposefully so the reader grasps mood and subtext beyond literal words.",
      },
    },
  },

  "aivo.world-languages.11.defend-researched-position": {
    materials:
      "Spanish research-claim cards, bilingual source-evidence strips, rebuttal transition stems, and voice/AAC/keyboard presentation frames",
    stimulus:
      "Research Brief — Urban Shade Equity in Monterrey, Mexico\n• Thesis Position: 'Es imprescindible que el municipio duplique el arbolado nativo en las paradas de transporte público de las colonias periféricas.'\n• Source A (Observatorio Ambiental de Nuevo León, 2025): Las paradas con copa arbórea nativa registran hasta 4.2 °C menos de temperatura superficial en julio que las paradas sin sombra.\n• Source B (Programa de Reforestación Urbana, 2024): Sustituir especies ornamentales por mezquite y encino nativos reduce el consumo de agua de riego en un 60 % tras los primeros dos años.\n• Audience Challenge: '¿No sería irresponsable plantar más árboles cuando la región enfrenta periodos de sequía y escasez de agua?'",
    teach:
      "Defending a researched position in Spanish during a presentation or Q&A means answering a skeptical challenge with targeted source evidence rather than repeating your opening opinion louder. When an audience member raises water scarcity in Monterrey, an effective speaker acknowledges the concern using a concessive connector ('Aunque la sequía es una preocupación legítima...'), pivots directly to the matching Spanish source ('según el Programa de Reforestación Urbana de 2024...'), and cites the concrete finding (native mesquite and oak cut irrigation demand by 60 % once established). Delivering that link via speech, AAC, sign, or captioned slides shows disciplined research command.",
    guided: {
      prompt:
        "Review the Monterrey urban shade brief and the audience challenge about drought. Which Spanish response best uses a researched source to answer the challenge directly?",
      choices: [
        "La verdad es que a todos nos gustan los parques verdes y no debemos preocuparnos tanto por la falta de lluvias.",
        "El Observatorio Ambiental indica que las paradas con árboles son más frescas, así que el agua de riego no importa.",
        "Aunque la sequía preocupa con razón, según el Programa de Reforestación Urbana (2024), plantar mezquite y encino nativos reduce el riego en un 60 % tras dos años.",
      ],
      correct: 2,
      hint: "Find which of the two sources specifically addresses water consumption during drought, not just shade temperature.",
    },
    practice: {
      prompt:
        "Suppose a second listener challenges the same presentation by asking: '¿Realmente hace una diferencia medible esperar bajo un árbol frente a una parada de metal?' Which source-backed Spanish rebuttal answers that specific question?",
      choices: [
        "La mayoría de los vecinos prefieren sentarse en bancas de piedra pintadas de color blanco durante el verano.",
        "De acuerdo con el Observatorio Ambiental de Nuevo León (2025), las paradas con copa nativa registran hasta 4.2 °C menos de temperatura superficial en julio.",
        "El Programa de Reforestación Urbana menciona que los árboles nativos sobreviven mejor sin fertilizantes importados.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each functional Spanish move in a researched defense to the persuasive step it performs.",
      pairs: [
        ["'Es imprescindible que el municipio duplique el arbolado'", "States the core policy thesis using subjunctive urgency"],
        ["'Aunque comprendo la inquietud sobre el presupuesto municipal'", "Acknowledges an audience objection respectfully"],
        ["'Según el informe del Observatorio Ambiental de 2025'", "Attributes empirical evidence to a named Spanish source"],
        ["'Por consiguiente, elegir especies nativas resuelve el riego'", "Connects the cited finding back to the defended position"],
      ],
    },
    check: {
      prompt:
        "A student defends expanding night-shift bus routes in Guadalajara using two Spanish sources: (1) Encuesta Metropolitana de Movilidad (2024) showing 38 % of hospital and food-service workers commute after 10:00 p.m., and (2) Secretaría de Transporte noting electric minibuses cost 35 % less per kilometer than full-size diesel buses. A critic objects: 'Muy poca gente viaja de noche.' Which Spanish defense matches the objection cleanly?",
      choices: [
        "Según la Secretaría de Transporte, los minibuses eléctricos producen menos ruido y cuestan un 35 % menos por kilómetro que los autobuses diésel.",
        "Mi vecino trabaja en un restaurante céntrico hasta la medianoche y comenta frecuentemente que una ruta nocturna resultaría mucho más cómoda.",
        "La Encuesta Metropolitana de Movilidad (2024) contradice esa idea: el 38 % del personal hospitalario y gastronómico viaja después de las diez.",
      ],
      correct: 2,
    },
    reteach:
      "When a listener challenges your Spanish presentation, pause calmly and run the three-part Source Shield: (1) Mirror the challenge briefly ('Es cierto que el costo/el agua importa...'); (2) Match the exact question to the right evidence card — never cite a temperature statistic to answer a water question; (3) Name the source explicitly ('De acuerdo con [Source], [key figure/fact]'). Practicing those three Spanish connectors via spoken voice, AAC buttons, sign, or typed speaker notes turns tough questions into your strongest moment.",
    transfer: {
      setting: "Model UN committee briefing",
      prompt:
        "At a bilingual environmental summit, you argue for subsidized solar cold-storage units for rural Peruvian farmers. A delegate objects that initial costs are unaffordable for small cooperatives. Your dossier includes a Ministerio de Agricultura report showing that cutting post-harvest spoilage by 45 % recovers equipment costs in 22 months. Which Spanish rebuttal answers the delegate directly?",
      choices: [
        "Aunque la inversión inicial exige apoyo, el Ministerio de Agricultura muestra que bajar un 45 % las pérdidas poscosecha recupera el costo en 22 meses.",
        "Los agricultores peruanos cultivan diversas variedades de papa andina reconocidas internacionalmente por su valor histórico y culinario en ferias globales.",
        "No corresponde discutir presupuestos en una cumbre ambiental porque las delegaciones solo deben comprometerse con metas climáticas a largo plazo.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You present a researched Spanish proposal for bilingual mental-health counselors in high schools and face the objection: 'Las familias pueden usar aplicaciones automáticas de traducción en lugar de contratar personal bilingüe.' Using your source (Colegio de Psicólogos Escolares, 2025: automated apps miss cultural idioms of distress in 41 % of intake interviews and lower family follow-through), which Spanish rebuttal defends your position rigorously?",
      choices: [
        "Las aplicaciones digitales resultan prácticas para traducir horarios escolares, menús de cafetería y calendarios deportivos durante el año académico entero.",
        "Aunque sirven para avisos breves, el Colegio de Psicólogos Escolares (2025) halló fallas en 41 % de expresiones emocionales y menor seguimiento familiar.",
        "Rechazo por principio emplear cualquier aplicación digital en la escuela porque los dispositivos móviles distraen al estudiantado durante las clases.",
      ],
      correct: 1,
      rubric: {
        what: "defended a researched Spanish position against a challenge by citing relevant, attributed target-language source evidence",
        notYet:
          "Repeats personal opinion or cites an unrelated fact without connecting a named Spanish source to the listener's specific challenge.",
        partly:
          "Acknowledges the objection and mentions a general research point, then links the exact Spanish source and figure after checking notes.",
        yes: "Acknowledges the challenge respectfully and counters it directly with an attributed Spanish source detail via voice, AAC, sign, or typed presentation.",
      },
    },
  },

  "aivo.world-languages.11.discuss-current-events": {
    materials:
      "Spanish current-events briefing cards, interpersonal turn-taking stems (concession, elaboration, polite challenge), and AAC/text partner boards",
    stimulus:
      "Current-Events Brief — El Diario Juvenil (Montevideo, Uruguay, 2025):\n'Tres liceos públicos de Canelones probaron un calendario con cuatro días de clases intensivas y viernes dedicados a talleres comunitarios de ciencias, música y apoyo personalizado. Al cabo de dos semestres, la asistencia aumentó un 12 % y las notas de matemáticas se mantuvieron estables; no obstante, varias familias señalaron dificultades para coordinar el cuidado de hermanos menores si los talleres del viernes eran opcionales.'\n\nPartner's Opening Turn (Sofía): 'Yo creo que este modelo es mala idea porque menos días de clase regular siempre hacen que bajen las calificaciones y complican a los padres que trabajan.'",
    teach:
      "Discussing current events with a partner in Spanish requires more than broadcasting two unrelated monologues — it requires listening to your partner's exact claim and building a connected response grounded in the news source. Notice that Sofía makes two separate claims: grades will drop, and working parents face childcare strain. A strong interpersonal Spanish turn uses nuanced transitions to separate what the source confirms from what it challenges: 'Tienes razón en que varias familias reportaron dificultades de cuidado los viernes; sin embargo, el artículo indica que las notas de matemáticas se mantuvieron estables y la asistencia subió un 12 %.' Responding turn-by-turn keeps dialogue collaborative and evidence-based.",
    guided: {
      prompt:
        "Read the Montevideo news brief and Sofía's opinion. Which connected Spanish response best engages both parts of Sofía's comment using accurate details from the article?",
      choices: [
        "Discrepo completamente contigo, Sofía, porque el artículo confirma que todas las familias quedaron encantadas sin enfrentar ninguna dificultad logística.",
        "Coincido en tu inquietud por las familias trabajadoras que menciona el texto, pero los datos muestran matemáticas estables y un 12 % más de asistencia.",
        "A mí me interesan mucho los talleres comunitarios de música y ciencias, así que ojalá nuestra escuela compre instrumentos y microscopios nuevos.",
      ],
      correct: 1,
      hint: "Check which part of Sofía's opinion matches the article ('dificultades para coordinar el cuidado') and which part the article contradicts ('se mantuvieron estables').",
    },
    practice: {
      prompt:
        "Your partner then asks: 'Entonces, ¿qué cambio propondrías para que el modelo no afecte a las familias?' Which Spanish reply stays anchored in the Montevideo report and extends the conversation naturally?",
      choices: [
        "Como el problema surgió con talleres opcionales, propondría ofrecer actividades gratuitas garantizadas la jornada entera del viernes, ¿qué opinas?",
        "Yo propondría eliminar las clases de matemáticas completamente porque los estudiantes ya completan suficientes horas académicas de lunes a jueves.",
        "No recuerdo bien qué ocurrió en los liceos de Uruguay, pero el sábado pasado asistí a un concierto comunitario en el parque con mis primos.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each interpersonal Spanish discussion starter to the conversational function it performs.",
      pairs: [
        ["'Entiendo tu inquietud, aunque el reportaje señala lo contrario'", "Acknowledges a partner's view before introducing contrasting evidence"],
        ["'Ese punto se refuerza con el dato del segundo párrafo'", "Adds source-based support to build on a partner's claim"],
        ["'¿Cómo interpretarías entonces la cifra de asistencia?'", "Invites the partner back into the exchange with a text-linked question"],
        ["'Si combinamos ambas ideas, podríamos concluir un acuerdo'", "Synthesizes both speakers' perspectives into a shared takeaway"],
      ],
    },
    check: {
      prompt:
        "You and a partner discuss a Spanish press report from Valencia, Spain explaining that restricting private cars around three high schools reduced morning traffic accidents by 40 %, though local shopkeepers worried about delivery hours. Your partner says: 'Prohibir autos cerca de la escuela destruye a los comercios del barrio.' Which Spanish turn responds constructively using the article?",
      choices: [
        "Los autos contaminan muchísimo el aire urbano y ningún comerciante debería opinar sobre las calles cercanas a las escuelas secundarias.",
        "Comprendo que teman por sus entregas, pero como los accidentes bajaron un 40 %, convendría fijar horarios de carga antes de la entrada escolar.",
        "Valencia cuenta con playas muy concurridas en el Mediterráneo y el uso diario de bicicletas urbanas ha crecido mucho en varias capitales.",
      ],
      correct: 1,
    },
    reteach:
      "Use the Link-Shift-Invite pattern whenever discussing a Spanish news article with a partner (by speech, AAC, sign, or typed chat): (1) Link to what your partner just said ('Coincido en que...', 'Entiendo por qué señalas...'); (2) Shift to a specific detail from the Spanish source using a connector ('sin embargo, el artículo destaca que...', 'además, según los datos...'); (3) Invite their next thought ('¿Crees que eso cambiaría si...?'). That three-part turn proves you listened to both your partner and the source.",
    transfer: {
      setting: "Bilingual student radio roundtable",
      prompt:
        "During a roundtable on a Spanish news piece from Quito, Ecuador about banning single-use plastic cups at stadium events (waste dropped 58 %, while reusable cup deposits initially confused visitors), a co-host argues: 'La gente se confunde con el depósito y por eso el programa fracasó.' Which Spanish reply counters respectfully with article evidence?",
      choices: [
        "Tienes razón, la confusión demuestra que ningún estadio latinoamericano debería intentar medidas ecológicas.",
        "A mí me encanta ir a partidos de fútbol en Quito porque el ambiente con la afición siempre es muy alegre.",
        "Reconozco que el depósito causó dudas al principio, pero hablar de fracaso ignora que los residuos bajaron un 58 %; bastaría con señalización más clara.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You and a partner read a Spanish report from El Paso, Texas stating that a bilingual evening coding program graduated 85 adults, 70 % of whom found tech-support roles, though 20 participants dropped out because of transit gaps. Your partner remarks: 'Si veinte personas abandonaron, el programa no está ayudando a la comunidad.' Which connected Spanish response best answers your partner with balanced source evidence?",
      choices: [
        "Esos veinte abandonos señalan una falla urgente en el transporte nocturno, pero 85 egresados y un 70 % con empleo demuestran impacto real; ¿y si sumaran pases de bus?",
        "El informe comunitario está equivocado porque aprender programación nocturna siempre garantiza empleo inmediato sin importar los horarios ni las rutas del transporte público.",
        "Prefiero cambiar de tema ahora y conversar sobre cómo funcionan las bibliotecas públicas en otras ciudades fronterizas durante las vacaciones escolares de verano.",
      ],
      correct: 0,
      rubric: {
        what: "responded to a partner's opinion on a Spanish current-events report in connected sentences supported by specific source details",
        notYet:
          "Agrees or disagrees in isolation without connecting back to either the partner's exact claim or evidence from the Spanish report.",
        partly:
          "References a detail from the Spanish current-events piece accurately, then links it explicitly to the partner's stated viewpoint with prompting.",
        yes: "Engages the partner's argument directly in connected Spanish sentences (via voice, AAC, sign, or typing), citing source evidence to support, qualify, or challenge it.",
      },
    },
  },

  "aivo.world-languages.11.fact-opinion-bias": {
    materials:
      "paired Spanish news and op-ed clippings, Fact / Opinion / Loaded-Framing sorting mat, and highlighter set",
    stimulus:
      "Paired Spanish Press Extracts — Automated Highway Tolls (Santiago, Chile):\n• Extract A (Sección Nacional): 'El Ministerio de Obras Públicas informó que el nuevo pórtico electrónico en la ruta sur registró 48.000 cruces diarios en marzo y redujo el tiempo promedio de espera en cabinas en cuatro minutos. Dos gremios de transportistas solicitaron revisar la tarifa nocturna.'\n• Extract B (Columna de Opinión): 'Este cobro abusivo y mal diseñado castiga sin piedad a quienes madrugan para sostener la ciudad, mientras sus defensores celebran en oficinas cómodas una medida fría e injusta.'",
    teach:
      "Authentic Spanish journalism includes straight news reporting, signed commentary, and persuasive advocacy — and critical readers test every sentence to separate verifiable facts from judgments and loaded framing. In Extract A, figures such as 48,000 daily crossings, a four-minute reduction in booth wait time, and a documented union request can be checked against public records. In Extract B, adjectives and metaphors like 'abusivo', 'castiga sin piedad', and 'oficinas cómodas' reveal both evaluative opinion and one-sided bias that mocks opposing stakeholders instead of weighing trade-offs. Detecting bias does not mean dismissing an opinion piece; it means noticing how word choice nudges the reader's emotions.",
    guided: {
      prompt:
        "Examine Extracts A and B from Santiago. Which feature in Extract B most clearly signals biased framing rather than a checkable factual claim?",
      choices: [
        "Mentioning that commuting drivers wake up early along southern highway corridors leading into metropolitan Santiago",
        "Referencing public transportation officials alongside everyday city workers within the same opinion column paragraph",
        "Using charged labels ('cobro abusivo', 'castiga sin piedad', 'oficinas cómodas') to mock supporters while omitting counter-data",
      ],
      correct: 2,
      hint: "Look for loaded adjectives and sweeping characterizations of motives in Extract B that cannot be verified with an objective measurement.",
    },
    practice: {
      prompt:
        "Which sentence from a Spanish press article about solar microgrids in Puerto Rico is a verifiable factual claim rather than an opinion or biased judgment?",
      choices: [
        "Según el registro comunitario de 2025, la microrred de Adjuntas abasteció a 32 comercios locales durante el apagón de agosto.",
        "La instalación de paneles comunitarios demuestra por fin la superioridad moral de las pequeñas plazas frente a las grandes empresas.",
        "Cualquier funcionario que dude de este brillante proyecto carece por completo de visión para el futuro energético de la isla.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish headline or sentence to its media-literacy category.",
      pairs: [
        ["'El ayuntamiento aprobó 2,4 millones de euros para tres bibliotecas.'", "Verifiable factual statement"],
        ["'La reforma educativa resulta insuficiente para las zonas rurales.'", "Reasoned evaluative opinion"],
        ["'Burocracia ciega impone otro capricho absurdo contra el pueblo.'", "Loaded language signaling strong bias"],
        ["'La nota cita solo a tres vendedores y omite a clientes y técnicos.'", "Bias through selective source omission"],
      ],
    },
    check: {
      prompt:
        "Read this Spanish blog snippet on electric scooters in Madrid: 'El mes pasado el municipio contabilizó 1.200 infracciones por estacionamiento indebido en aceras. Por eso resulta obvio que estos aparatos ridículos constituyen una plaga intolerable que arruina nuestras calles.' How should a careful reader classify the two sentences?",
      choices: [
        "Both sentences are purely objective municipal statistics because the first sentence cites an exact number.",
        "The first sentence presents a checkable municipal count, while the second shifts into biased opinion through loaded terms ('ridículos', 'plaga intolerable').",
        "The first sentence expresses emotional bias against Madrid residents, while the second provides neutral engineering data.",
      ],
      correct: 1,
    },
    reteach:
      "When evaluating a Spanish news or opinion text, test every sentence with two fast questions: (1) Verification Test — Could two independent reporters check a public record, count, or transcript to confirm this ('48.000 cruces', 'dos gremios solicitaron')? If yes, it is a factual claim. (2) Thermometer Test — Does the wording carry heated adjectives, sarcasm, or mind-reading about opponents' motives ('absurdo', 'sin piedad', 'capricho')? Also ask whose voices are missing. Even a column with real facts can steer readers unfairly through loaded adjectives or omitted perspectives.",
    transfer: {
      setting: "School newspaper editorial desk",
      prompt:
        "A student reporter submits this Spanish summary of a cafeteria composting pilot: 'La cafetería desvió 140 kilos de residuos orgánicos en octubre; sin embargo, un grupo obstinado de quejosos saboteó la meta por pura pereza.' Which editorial revision removes bias while keeping the verified fact?",
      choices: [
        "La cafetería desvió 140 kilos de residuos orgánicos en octubre, aunque la encuesta estudiantil señaló confusión sobre dónde separar envases mixtos.",
        "La cafetería desvió muchísima basura en octubre y nadie tuvo nunca ninguna dificultad con los contenedores nuevos.",
        "El brillante plan de composta fracasó por culpa de estudiantes indiferentes que se negaron a colaborar durante el almuerzo.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this Spanish press excerpt on a four-hour museum pass in Bogotá: '(1) El Museo del Oro amplió su entrada gratuita a todos los domingos y recibió 9.500 visitantes el primer fin de semana. (2) Algunos conservadores sugieren escalonar los turnos para cuidar la humedad de las salas. (3) Solo alguien egoísta podría oponerse a esta maravillosa iniciativa abierta a todos.' Which analysis evaluates all three sentences accurately?",
      choices: [
        "All three sentences report strictly neutral verifiable museum records without any evaluative judgment or emotionally loaded language.",
        "Sentence 1 reports an unverified rumor, Sentence 2 mounts biased attacks against museum curators, and Sentence 3 presents neutral statistics.",
        "Sentence 1 gives verifiable data, Sentence 2 states a reasoned concern, and Sentence 3 uses loaded words ('egoísta', 'maravillosa') to dismiss critics.",
      ],
      correct: 2,
      rubric: {
        what: "distinguished verifiable facts from opinions and detected biased wording or selective framing in authentic Spanish news and commentary",
        notYet:
          "Treats an author's loaded judgment as an established fact or labels every opinion piece entirely false without distinguishing its factual core.",
        partly:
          "Separates a clear statistic from an evaluative sentence, then identifies specific loaded Spanish wording signaling bias with prompting.",
        yes: "Distinguishes checkable Spanish facts, reasoned opinions, and emotionally loaded or one-sided framing accurately using textual wording as evidence.",
      },
    },
  },

  "aivo.world-languages.11.global-issue-media": {
    materials:
      "paired English and Spanish global-media dossiers, Missing-Angle Comparison Matrix, and world-region reference map",
    stimulus:
      "Global Issue Comparison — Lithium Extraction in the Andean Salt Flats\n• English Tech-Market Brief (Global Energy Digest): 'Battery manufacturers signed long-term lithium brine agreements in northern Chile and Argentina this quarter, stabilizing electric-vehicle supply chains and lowering projected pack prices by 11 % through 2028.'\n• Spanish Regional Report (Prensa Andina, Jujuy & Atacama): 'Mientras crece la exportación de litio hacia mercados internacionales, las comunidades atacameñas y kolla advierten sobre el descenso de las napas de agua dulce y el riesgo para los bofedales —humedales de altura esenciales para la ganadería de llamas y la agricultura familiar—. Líderes locales exigen monitoreo hidrológico independiente y consulta previa vinculante.'",
    teach:
      "Investigating a global issue solely through home-language media often restricts you to one geographic or economic lens. In this comparison, the English tech brief frames Andean lithium strictly around international battery supply chains and consumer vehicle prices. Reading the Spanish regional report from Jujuy and Atacama uncovers perspectives invisible in the English brief: Indigenous hydrological stewardship, fragile high-altitude wetlands ('bofedales'), pastoral livelihoods, and demands for binding prior consultation ('consulta previa vinculante'). Cross-referencing Spanish-language regional media equips you to present fuller, more accurate accounts of shared global challenges.",
    guided: {
      prompt:
        "Compare the English tech-market brief and the Spanish report from Prensa Andina. What critical angle does the Spanish regional source bring into view that the English outlet leaves out?",
      choices: [
        "Local Indigenous communities' concerns over freshwater depletion, high-altitude 'bofedales' wetlands, pastoral livelihoods, and binding consultation.",
        "Projected global electric-vehicle battery prices and quarterly export contracts signed by international automakers.",
        "Evidence that northern Chile and Argentina contain no lithium brine deposits suitable for modern energy storage.",
      ],
      correct: 0,
      hint: "Look at who speaks and what ecological or civic concerns appear in Prensa Andina that never appear in Global Energy Digest.",
    },
    practice: {
      prompt:
        "An English travel article praises Costa Rica's booming surf towns solely for affordable boutique rentals and fast airport shuttles. A Spanish local chronicle from Guanacaste interviews neighborhood water boards ('ASADAS') and service workers priced out of coastal housing. Which summary accurately presents the missing angle?",
      choices: [
        "The Spanish chronicle proves Guanacaste beaches have closed completely to international visitors because of airport construction.",
        "The Spanish chronicle adds local voices raising housing displacement and neighborhood water-grid strain absent from the tourist-focused English piece.",
        "Both outlets share the exact same perspective because both mention surf towns located along Costa Rica's Pacific coast.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each global issue to the distinct local perspective most likely surfaced by Spanish-language regional reporting.",
      pairs: [
        ["Global coffee-price spikes (Colombia)", "Smallholder growers' fertilizer costs and climate-driven harvest shifts in Huila"],
        ["Fast-fashion textile disposal (Chile)", "Municipal cleanup burdens and secondhand waste mounds in the Atacama Desert"],
        ["Pacific marine heatwaves (Ecuador)", "Artisanal fishers' shifting catch zones and conservation rules near Galápagos"],
        ["Cross-border remote work (Mexico)", "Neighborhood rent shifts and small-business adaptation in central CDMX colonias"],
      ],
    },
    check: {
      prompt:
        "You compare an English business brief on global cocoa shortages (focusing on European chocolate retail prices) with an Ecuadorian Spanish agricultural bulletin explaining how smallholder cooperatives in Esmeraldas are grafting disease-resistant native 'cacao nacional' trees while seeking direct fair-trade financing. How should your presentation frame the two reports?",
      choices: [
        "Discard the English business brief completely because retail consumer pricing has no connection to global agricultural trade.",
        "Claim both outlets agree that Ecuadorian growers prefer abandoning native cacao varieties for synthetic chocolate flavors.",
        "Contrast the English consumer-price lens with the Ecuadorian producer lens highlighting agricultural innovation and fair-financing needs.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing an English report and a Spanish-language report on the same global topic, ask three diagnostic questions: (1) Who is quoted? (executives and consumers, or local residents, scientists, and community boards?) (2) What scale of impact is measured? (global stock prices, or local water tables, rents, and harvests?) (3) What solutions are proposed? Presenting both lenses side by side shows your audience what disappears when a global story is told from only one vantage point.",
    transfer: {
      setting: "Global issues seminar",
      prompt:
        "An English climate summary highlights Spain's record solar-power output for European energy grids. A Spanish rural newspaper from Extremadura adds interviews with olive growers debating solar-farm leases versus preserving traditional orchards. Which takeaway best integrates the missing perspective?",
      choices: [
        "Spain's solar expansion is failing technically because Extremadura lacks enough annual sunlight to run rural grids.",
        "Alongside Europe's clean-energy gains, Spanish regional reporting surfaces rural land-use trade-offs between solar leases and traditional olive farming.",
        "Extremadura's olive farmers and European energy planners share identical priorities without any local debate over agricultural land.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You investigate global cruise tourism using an English financial note ('Caribbean cruise bookings rose 19 %, boosting port revenue') and a Spanish investigative feature from Cozumel, Mexico ('Biólogos marinos y lancheros locales documentan estrés en los arrecifes de coral y exigen un límite diario de embarcaciones para proteger tanto el ecosistema como el empleo pesquero a largo plazo'). Which briefing best presents the angle missing from the English outlet?",
      choices: [
        "Unlike the English port-revenue note, Cozumel's Spanish report highlights coral-reef stress and boatmen's call for ship caps to protect marine and fishing livelihoods.",
        "Cozumel's Spanish coverage confirms the 19 % cruise booking increase and urges local boatmen to expand deep-water concrete cruise piers across the island.",
        "The English financial brief focuses deeply on marine biologists' coral studies, whereas Cozumel's Spanish feature examines international airline ticket pricing.",
      ],
      correct: 0,
      rubric: {
        what: "identified and presented a concrete perspective surfaced by Spanish-language media that was omitted in a parallel home-language report on a global issue",
        notYet:
          "Summarizes only the shared headline topic without contrasting which stakeholders, impacts, or solutions appear exclusively in the Spanish source.",
        partly:
          "Notes that the Spanish report covers local impacts, then specifies the exact omitted stakeholders and concerns when reviewing the text.",
        yes: "Clearly contrasts the framing of both outlets and presents the specific community, ecological, or civic perspective documented in Spanish-language media.",
      },
    },
  },

  "aivo.world-languages.11.history-shapes-institutions": {
    materials:
      "dated Spanish constitutional and historical excerpts, Cause-to-Institution timeline map, and civic-budget comparison sheets",
    stimulus:
      "Historical Record to Present-Day Institution — Costa Rica:\n• Dated Historical Primary Record (Constitución Política de Costa Rica, 7 de noviembre de 1949, Artículo 12): 'Se proscribe el Ejército como institución permanente. Para la vigilancia y conservación del orden público, habrá las fuerzas de policía necesarias.' (Abolished after the 1948 civil war to prevent military coups and redirect state funds.)\n• Present-Day Institutional Rule (Presupuesto Nacional y Constitución vigente): Costa Rica maintains a constitutional mandate dedicating at least 8 % of GDP toward public education, alongside universal public health clinics (CCSS) and protected national-park conservation funding, without a national standing army.",
    teach:
      "Evaluating how historical events shape present-day institutions in Spanish-speaking societies requires linking a specific dated turning point directly to a current legal rule, civic structure, or public attitude — rather than offering vague cultural generalizations. In Costa Rica, the 1948 civil conflict led directly to Article 12 of the 1949 Constitution abolishing the permanent army, a constitutional choice that reshaped both national identity ('una república civilista') and long-term public investment in universities, healthcare, and environmental protection. Reading dated Spanish primary clauses alongside modern policies lets you trace real institutional continuity.",
    guided: {
      prompt:
        "Using the 1949 Costa Rican constitutional record and current institutional profile, how did the 1948–1949 historical turning point shape present-day governance?",
      choices: [
        "It led Costa Rica to expand compulsory military service while transferring public schools to private international foundations.",
        "By constitutionally abolishing a permanent army in 1949, Costa Rica reinforced civilian democracy and directed sustained public funding toward education, health, and conservation.",
        "It eliminated all municipal police services and prohibited Costa Rica from participating in any international environmental treaties.",
      ],
      correct: 1,
      hint: "Connect the exact clause of Article 12 ('Se proscribe el Ejército...') to how modern Costa Rican public budgets allocate resources.",
    },
    practice: {
      prompt:
        "Consider Spain's 1978 Constitution (Article 3), drafted after decades of centralized dictatorship that suppressed regional languages: it recognized Castilian as Spain's official language while establishing Catalan, Basque (euskera), and Galician as co-official languages in their autonomous communities. Which present-day institutional practice directly reflects that historical shift?",
      choices: [
        "Autonomous communities prohibited Castilian Spanish from appearing on national passports or rail timetables.",
        "Public schools in Catalonia, the Basque Country, and Galicia banned bilingual signage in municipal buildings.",
        "Regional governments issue official documents, operate public media, and run bilingual schooling in both Castilian and their co-official regional language.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each dated historical turning point in a Spanish-speaking society to the modern institutional feature it helped shape.",
      pairs: [
        ["Costa Rica's 1949 Constitution (Article 12)", "Absence of a standing army paired with strong constitutional education funding"],
        ["Spain's 1978 Constitutional Transition (Article 3)", "Co-official legal status for Catalan, Basque, and Galician alongside Castilian"],
        ["Mexico's 1917 Constitution (Article 27)", "Recognition of communal 'ejido' rural landholding alongside private property"],
        ["Uruguay's 1877 Varela Educational Reform", "Longstanding tradition of free, secular, universal public schooling"],
      ],
    },
    check: {
      prompt:
        "A dated 1917 record from Mexico's constitutional assembly establishes Article 3 guaranteeing 'educación pública, laica y gratuita' (public, secular, free education) after revolutionary demands to broaden rural literacy. A student claims this means private schools are illegal in Mexico today. Using the historical record carefully, what correction is needed?",
      choices: [
        "Article 3 established the state's duty to provide free, secular public schools and shaped Mexico's massive public-school system, without banning licensed private schools.",
        "Article 3 abolished public primary schools in favor of fee-based regional academies managed by foreign universities.",
        "Article 3 applies exclusively to university engineering programs and never influenced Mexican primary or secondary schooling.",
      ],
      correct: 0,
    },
    reteach:
      "When tracing history into a modern institution, build a clean three-link chain so you never overclaim: Link 1 — Date & Trigger (What historical conflict, transition, or movement occurred?); Link 2 — Documented Rule (What exact constitutional article, law, or reform was enacted?); Link 3 — Present-Day Effect (Which visible rule, public budget, or civic norm today grows out of Link 2?). Grounding your explanation in a dated record distinguishes rigorous historical inquiry from cultural stereotypes.",
    transfer: {
      setting: "Comparative civics exhibition",
      prompt:
        "At a history symposium, you examine Argentina's 1918 'Reforma Universitaria de Córdoba', in which students demanded university autonomy, shared faculty-student governance ('cogobierno'), and tuition-free access. Which present-day Argentine institutional practice traces directly to that 1918 movement?",
      choices: [
        "Argentine public universities eliminate student representatives from academic councils and charge high undergraduate tuition.",
        "Argentine public universities operate with institutional autonomy, elected student-faculty co-governance, and tuition-free undergraduate degree access.",
        "Argentine secondary schools require all graduates to study abroad in Córdoba before applying to local technical colleges.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this historical note on Colombia's 1991 Constitution: 'Tras un proceso constituyente plural que incluyó por primera vez a representantes indígenas y afrocolombianos, la Constitución de 1991 declaró a Colombia una nación pluriétnica y multicultural (Art. 7) y creó la acción de tutela para proteger derechos fundamentales.' Which statement accurately traces this 1991 change into a present-day institutional rule?",
      choices: [
        "The 1991 Constitution abolished Colombia's regional courts and replaced ethnic diversity protections with a single uniform cultural mandate across municipalities.",
        "The 1991 Constitution addressed maritime trade tariffs exclusively and kept citizen rights procedures completely unchanged from nineteenth-century statutes.",
        "Because the 1991 charter recognized multicultural rights and created the 'tutela', citizens can petition judges directly and Indigenous territories hold legal protection.",
      ],
      correct: 2,
      rubric: {
        what: "traced a documented historical event or legal record from a Spanish-speaking society into a specific present-day institutional rule or civic practice",
        notYet:
          "Makes a broad cultural generalization without citing a dated historical turning point or linking it to a specific present-day institutional structure.",
        partly:
          "Identifies the historical event accurately, then connects it explicitly to one concrete modern rule or public practice with guidance.",
        yes: "Uses a dated historical record to explain clearly and accurately why a specific contemporary institution or civic norm functions as it does today.",
      },
    },
  },

  "aivo.world-languages.11.interpret-debate-viewpoints": {
    materials:
      "captioned Spanish radio-debate transcripts, Two-Speaker Argument Map (Claim / Evidence / Concession), and listening highlighters",
    stimulus:
      "Radio Forum Excerpt — 'Voces de la Ciudad' (Barcelona, Spain) — Topic: Regulating Short-Term Tourist Apartments\n• Dra. Elena Navarro (Investigadora de vivienda urbana): 'Necesitamos un límite estricto a los pisos turísticos en los barrios céntricos. En los últimos cinco años, el alquiler mensual subió un 28 % y obligó a cientos de familias trabajadoras a marcharse; si perdemos a los residentes permanentes, desaparecen también las escuelas y los comercios cotidianos.'\n• Sr. Marcos Soler (Portavoz de pequeños hospedajes): 'Comprendo la preocupación por el precio de la vivienda, pero una prohibición total dañaría a pequeños propietarios y restaurantes locales que dependen del visitante fuera de temporada. En lugar de prohibir, propongo licencias zonificadas y un impuesto destinado a construir vivienda asequible.'",
    teach:
      "Interpreting a Spanish debate or documentary talk means mapping each speaker's complete logical stance — what claim they want the audience to accept, what reasoning or data supports it, and whether they concede any ground to the other side. In this Barcelona forum, Dra. Navarro urges strict caps on central tourist rentals, backing her claim with a 28 % five-year rent rise and the cascading loss of neighborhood schools and everyday shops. Sr. Soler concedes that housing affordability matters ('Comprendo la preocupación...'), rejects an outright ban to protect off-season local businesses, and offers a middle-ground proposal: zoned licenses plus an affordable-housing tax. Capturing both arguments fairly shows advanced interpretive listening.",
    guided: {
      prompt:
        "Review the Barcelona radio debate between Dra. Navarro and Sr. Soler. Which mapping accurately captures each speaker's core position and reasoning?",
      choices: [
        "Dra. Navarro wants to close all neighborhood restaurants to lower street noise, while Sr. Soler argues central rents dropped 28 % over five years.",
        "Dra. Navarro urges strict tourist-rental caps over a 28 % rent surge displacing families, while Sr. Soler favors zoned licenses and a housing tax over a total ban.",
        "Both speakers endorse an immediate citywide ban on tourist lodging, disagreeing solely over which quarter the municipal rule should take effect.",
      ],
      correct: 1,
      hint: "Track the specific policy each speaker proposes ('un límite estricto' vs. 'licencias zonificadas y un impuesto') and the reason each offers.",
    },
    practice: {
      prompt:
        "Which Spanish phrase in Sr. Soler's turn signals that he acknowledges part of Dra. Navarro's concern before pivoting to his counterproposal?",
      choices: [
        "'En los últimos cinco años, el alquiler mensual subió un 28 %'",
        "'si perdemos a los residentes permanentes, desaparecen también las escuelas'",
        "'Comprendo la preocupación por el precio de la vivienda, pero una prohibición total dañaría'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each argument element from a Spanish public debate to its structural role.",
      pairs: [
        ["'Necesitamos un límite estricto a los pisos turísticos'", "Speaker's central policy claim"],
        ["'El alquiler mensual subió un 28 % en cinco años.'", "Empirical evidence supporting the claim"],
        ["'Comprendo la preocupación por el precio de la vivienda'", "Concession acknowledging the opposing concern"],
        ["'En lugar de prohibir, propongo licencias zonificadas'", "Alternative compromise proposal"],
      ],
    },
    check: {
      prompt:
        "Listen with captions to a Lima, Peru university panel on AI translation tools in language classes. Speaker A (Prof. Paredes): 'Si permitimos traductores automáticos en borradores iniciales, el estudiante deja de practicar la construcción propia de cláusulas complejas.' Speaker B (Ing. Castro): 'Es cierto que copiar una traducción impide aprender, pero comparar errores de una máquina frente a un texto auténtico agudiza el criterio lingüístico.' What is the precise point of disagreement?",
      choices: [
        "Whether schools in Lima should abolish foreign-language classes entirely in favor of computer engineering courses",
        "Whether guided analysis of machine-translation errors helps build language judgment versus risking over-reliance during drafting",
        "Whether automatic translators can open Spanish PDF files on classroom tablets without internet access",
      ],
      correct: 1,
    },
    reteach:
      "When following a Spanish debate or documentary clip with two opposing viewpoints, draw a T-chart before hitting replay. On each side, fill three labeled boxes: (1) Wants the audience to accept... (listen for 'necesitamos', 'propongo', 'debemos'); (2) Because... (listen for 'ya que', 'porque', numbers, or consequences); (3) Grants the other side... (listen for 'aunque', 'comprendo', 'es cierto que'). Checking all three boxes guarantees you represent both viewpoints faithfully rather than reducing a debate to a one-line slogan.",
    transfer: {
      setting: "Civic town-hall livestream",
      prompt:
        "On a livestream from Sevilla, Spain debating pedestrianizing an historic avenue, a pediatrician argues that cutting car exhaust lowers childhood asthma visits at the local clinic, while a delivery-cooperative driver contends that without designated morning loading bays, neighborhood produce markets will face higher supply costs. Which summary maps both viewpoints faithfully?",
      choices: [
        "The pediatrician prioritizes pediatric respiratory health through car removal, while the driver warns of produce-supply costs unless morning loading bays are preserved.",
        "The pediatrician wants to close neighborhood produce markets permanently, while the driver denies that vehicle exhaust affects public air quality.",
        "Both speakers focus exclusively on historic stone-paving maintenance costs without mentioning health or store deliveries.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to this captioned Spanish documentary excerpt from Mexico City on extending late-night metro hours on weekends: Narrator interviews Lucía (concert-venue worker): 'Un servicio hasta las dos de la madrugada evitaría gastos impagables de taxi para quienes salimos tarde de trabajar.' Then Engineer Morales replies: 'El metro requiere esa franja nocturna para inspeccionar vías y frenos con seguridad; una red de autobuses nocturnos exprés cubriría el traslado sin sacrificar el mantenimiento.' Which outline captures both speakers' logic accurately?",
      choices: [
        "Lucía opposes late-night public transit because taxis cost less, whereas Engineer Morales wants the metro running twenty-four hours daily without brake checks.",
        "Both speakers agree the metro should close at nine every evening so concert venues finish earlier and reduce weekend electricity demand.",
        "Lucía urges 2:00 a.m. metro hours to spare late workers steep taxi fares, whereas Morales defends overnight rail maintenance and proposes express night buses.",
      ],
      correct: 2,
      rubric: {
        what: "mapped the central claims, supporting rationales, and points of concession or compromise across two speakers in a Spanish debate or talk",
        notYet:
          "Identifies only the general debate topic or confuses which speaker holds which position and supporting reason.",
        partly:
          "Summarizes one speaker's thesis and evidence accurately, then completes the opposing speaker's rationale or compromise proposal after replaying.",
        yes: "Accurately distinguishes each speaker's claim, supporting evidence, and any conceded point or alternative solution in a Spanish debate excerpt.",
      },
    },
  },

  "aivo.world-languages.11.interview-fluent-speaker": {
    materials:
      "bilingual interview prep guide, Spontaneous Follow-Up Question Bank, captioned interview excerpts, and voice/AAC/typing interview cue cards",
    stimulus:
      "Virtual Interview Transcript — Guest: Lucía Paredes, Owner of 'Fonda La Milpa' (Pilsen neighborhood, Chicago)\n• Student's Prepared Question #2: '¿Cuál es el plato más solicitado de su menú durante el invierno?'\n• Lucía's Unexpected Answer: 'Curiosamente, lo que más nos mantuvo a flote el invierno pasado no fue un plato famoso, sino el trueque semanal que organizamos con tres huertos comunitarios del barrio: nosotros compartíamos compost y cenas calientes para sus voluntarios, y ellos nos traían hierbas frescas y calabazas de invernadero.'\n• Student's Next Prepared Question on Sheet (#3): '¿De qué color pintaron las paredes del comedor cuando abrieron?'",
    teach:
      "Conducting a real interview with a fluent Spanish speaker — live, virtual, or via captioned AAC/text exchange — depends on treating your prepared question sheet as a launchpad rather than a locked rail track. When Lucía surprises you by revealing a weekly barter network ('trueque semanal') between her neighborhood restaurant and three community gardens, jumping mechanically to Prepared Question #3 about dining-room wall paint drops the richest story thread in the room. Strong interviewers latch onto an unexpected concrete detail ('el trueque semanal', 'tres huertos comunitarios') and ask an open-ended Spanish follow-up ('¿Cómo surgió ese intercambio y qué beneficios inesperados trajo al vecindario?') before returning to remaining planned topics.",
    guided: {
      prompt:
        "Read Lucía Paredes's unexpected answer about the community-garden barter network. Which spontaneous Spanish follow-up question best builds on what she just revealed?",
      choices: [
        "¿De qué color pintaron las paredes del comedor cuando inauguraron el local hace varios años?",
        "¿Venden refrescos embotellados con el almuerzo los martes y los jueves por la tarde?",
        "Qué interesante ese trueque semanal: ¿cómo coordinaron el intercambio con los tres huertos y planean continuarlo este año?",
      ],
      correct: 2,
      hint: "Pick the question that echoes a concrete detail from Lucía's answer ('trueque semanal', 'tres huertos') and invites her to elaborate.",
    },
    practice: {
      prompt:
        "During an interview with a Spanish-speaking marine biologist in La Paz, Baja California Sur, you ask about whale-shark tracking and he unexpectedly mentions that high-school fishers' daughters now analyze half the photo-ID database. Which follow-up question explores that surprise naturally?",
      choices: [
        "¿Qué las motivó a sumarse al análisis fotográfico y cómo ha cambiado su participación la relación con los pescadores locales?",
        "¿Cuántos metros mide en promedio un tiburón ballena adulto según los libros de texto escolares?",
        "Gracias por su respuesta; ahora pasemos a mi cuarta pregunta preparada sobre el clima en julio.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish interview follow-up stem to the conversational listening move it accomplishes.",
      pairs: [
        ["'Mencionó que empezaron con tres huertos; ¿cómo surgió esa idea?'", "Anchors the follow-up directly in an unexpected detail"],
        ["'¿Podría darme un ejemplo concreto de ese desafío?'", "Prompts the speaker to illustrate a broad claim"],
        ["'Si entendí bien, el intercambio redujo el desperdicio, ¿verdad?'", "Paraphrases to confirm comprehension before probing deeper"],
        ["'Volviendo un momento al tema del menú inicial'", "Bridges smoothly back to a planned question after exploring a detour"],
      ],
    },
    check: {
      prompt:
        "You interview a bilingual paramedic in Miami who unexpectedly says: 'A veces traduzco instrucciones médicas no solo del inglés al español, sino entre distintas palabras regionales para los mismos síntomas.' Which follow-up question demonstrates attentive listening?",
      choices: [
        "¿Qué marca y modelo de ambulancia conduce usted regularmente durante sus turnos nocturnos en el centro?",
        "¿Prefiere trabajar en el turno matutino del hospital o durante los fines de semana largos del mes?",
        "¿Podría compartir un caso donde aclarar una palabra regional de síntomas fue clave para un paciente?",
      ],
      correct: 2,
    },
    reteach:
      "When an interviewee gives an answer you did not anticipate, use the Echo-and-Open technique (spoken, signed, typed, or via AAC phrasing): (1) Echo one standout phrase from their answer ('Qué interesante lo del trueque semanal...'); (2) Ask an open '¿Cómo...?', '¿Por qué...?', or '¿Podría contarme un ejemplo de...?' question that cannot be answered with a bare 'sí' or 'no'; (3) Listen fully, then decide whether to ask one more probe or smoothly return to your script. Real interviews thrive on genuine curiosity anchored in what the speaker actually said.",
    transfer: {
      setting: "Bilingual oral-history project",
      prompt:
        "You are interviewing your neighbor, retired rail engineer Don Esteban from Monterrey, about his career. When you ask about daily routes, he unexpectedly mentions carrying a small Spanish-English pocket dictionary to help migrant families read station transfers. Which follow-up question best honors and extends his story?",
      choices: [
        "¿Cuántos vagones tenía en promedio el tren de carga que pasaba por la estación norte?",
        "Me conmueve ese detalle del diccionario de bolsillo; ¿recuerda alguna ocasión en que ayudar con un trasbordo marcó a una familia?",
        "Muy bien, ahora dígame en qué año se construyó el edificio principal de la estación ferroviaria.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a virtual Spanish interview with a graphic novelist from Buenos Aires about her creative routine, she says: 'En realidad, mis mejores diálogos nacen cuando viajo en subte y anoto cómo la gente cambia de tema justo antes de bajar en su estación.' Which spontaneous follow-up shows strong responsive interviewing?",
      choices: [
        "Qué enfoque tan original: ¿cómo convierte esos fragmentos del subte en un diálogo completo sin perder su ritmo?",
        "¿Qué marca de lápices de colores recomienda para estudiantes jóvenes que quieren dibujar paisajes rurales?",
        "Entiendo perfectamente; mi siguiente pregunta preparada es cuántas páginas tiene su novela gráfica más reciente.",
      ],
      correct: 0,
      rubric: {
        what: "formulated responsive, open-ended Spanish follow-up questions anchored in an interviewee's unexpected answer rather than sticking rigidly to a script",
        notYet:
          "Ignores the speaker's unexpected reveal and moves mechanically to an unrelated prepared question or asks a closed yes/no prompt.",
        partly:
          "Acknowledges the interviewee's unexpected point briefly, then turns it into a focused open-ended Spanish question with guidance.",
        yes: "Echoes a specific unexpected detail from the interviewee's response and asks a polite, open-ended Spanish follow-up via voice, AAC, sign, or typing.",
      },
    },
  },

  "aivo.world-languages.11.researched-report-citations": {
    materials:
      "Spanish source-text excerpts, Paraphrase vs. Patchwriting audit cards, in-text citation stems, and bibliographic reference templates",
    stimulus:
      "Target-Language Source Excerpt:\nRevista de Ecología del Caribe (San Juan, Puerto Rico, Vol. 18, 2024, Dra. Sofía Morales): 'Los manglares rojos costeros amortiguan hasta el 65 % de la energía del oleaje durante tormentas tropicales y funcionan como viveros naturales esenciales para peces y crustáceos comerciales.'\n\nThree Student Draft Lines for a Spanish Report:\n• Draft 1: Los manglares rojos costeros amortiguan hasta el 65 % de la energía del oleaje durante tormentas tropicales y funcionan como viveros naturales esenciales.\n• Draft 2: Según Morales (2024) en la Revista de Ecología del Caribe, los manglares rojos reducen hasta en un 65 % la fuerza de las olas ciclónicas y protegen el desarrollo temprano de especies marinas comerciales.\n• Draft 3: Un estudio demostró que todos los árboles de las playas del Caribe bloquean el 100 % de los huracanes y duplican el turismo hotelero.",
    teach:
      "Writing a credible researched report in Spanish requires two linked academic habits: paraphrasing findings accurately in your own phrasing rather than copying source wording, and giving readers a clear citation trail so they can verify every claim. Compare the three drafts above: Draft 1 copies Dra. Morales's sentence word-for-word with zero attribution (plagiarism). Draft 3 distorts both the percentage (65 % became 100 %) and adds claims about hotel tourism absent from the source. Draft 2 succeeds on every level — it restructures the sentence in authentic original Spanish ('reducen hasta en un 65 % la fuerza de las olas ciclónicas'), preserves exact factual fidelity, and embeds an unmistakable citation ('Según Morales (2024) en la Revista de Ecología del Caribe').",
    guided: {
      prompt:
        "Evaluate the three student drafts against Dra. Sofía Morales's 2024 article in Revista de Ecología del Caribe. Which draft both paraphrases accurately in original Spanish and gives readers a traceable citation?",
      choices: [
        "Draft 2, because it rephrases the wave-buffering and marine-nursery findings accurately in original Spanish while citing Morales (2024) and the journal.",
        "Draft 1, because copying the journal's exact phrasing ensures high-level technical vocabulary without needing an author citation.",
        "Draft 3, because rounding the statistic to 100 % and mentioning hotels makes the environmental argument sound more persuasive.",
      ],
      correct: 0,
      hint: "Check which draft changes sentence structure and wording without distorting the 65 % figure AND names the author, year, and publication.",
    },
    practice: {
      prompt:
        "You read a 2025 Spanish report by the Instituto de Hidrología de Quito stating: 'El retroceso de los glaciares del Antisana disminuyó el caudal de reserva en época seca en un 18 % desde 2005.' Which Spanish sentence paraphrases this finding accurately with clear attribution?",
      choices: [
        "El retroceso de los glaciares del Antisana disminuyó el caudal de reserva en época seca en un 18 % desde 2005 sin citar ningún estudio.",
        "Según el Instituto de Hidrología de Quito (2025), el deshielo del Antisana redujo un 18 % el agua de temporada seca en veinte años.",
        "Según un blog turístico de Ecuador, los glaciares del Antisana ya desaparecieron por completo y Quito cerró sus acueductos principales.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish research-writing practice to the academic integrity issue or strength it represents.",
      pairs: [
        ["Swapping two adjectives while keeping the source's exact clause order without credit", "Patchwriting (insufficient paraphrase and missing citation)"],
        ["Restating data in fresh Spanish syntax with '(Morales, 2024)' plus a reference entry", "Traceable paraphrase with complete attribution"],
        ["Quoting a vivid five-word phrase inside « » with author and page/year", "Properly attributed brief direct quotation"],
        ["Altering 'hasta el 65 %' into 'más del 80 %' to strengthen a thesis", "Factual distortion of source evidence"],
      ],
    },
    check: {
      prompt:
        "A student writes an accurate Spanish paraphrase of an article from Madrid's Boletín de Salud Pública (Dr. Javier Ruiz, 2024) about urban noise reduction, and adds '(Ruiz, 2024)' in the paragraph. What must appear at the end of the report so a reader can actually verify that source?",
      choices: [
        "A full reference entry listing author (Ruiz, J.), year (2024), article title, Boletín de Salud Pública, and URL or volume.",
        "A brief handwritten note stating 'Encontrado en internet durante la clase de español el martes pasado por la mañana.'",
        "A duplicate copy of the student's opening thesis statement translated word-for-word into English without journal details.",
      ],
      correct: 0,
    },
    reteach:
      "Use the Read-Close-Write-Verify routine to paraphrase Spanish research sources cleanly without copying: (1) Read the Spanish source sentence until you grasp the exact number, cause, and scope; (2) Close or cover the source while drafting the idea in your own Spanish syntax; (3) Reopen the source to verify that no numbers or limits were exaggerated and no multi-word strings were copied verbatim; (4) Attach a signal phrase ('Según...', 'De acuerdo con...') plus a matching bibliography entry so any reader can check the original Spanish document.",
    transfer: {
      setting: "Bilingual capstone research paper",
      prompt:
        "Your source is an article by Ana Belén Ortega in Diario Económico de Medellín (2025): 'El sistema de metrocable redujo en 42 minutos el trayecto diario promedio de los habitantes de la comuna 1 hacia el centro.' Which entry combines accurate original Spanish paraphrasing with traceable attribution?",
      choices: [
        "El sistema de metrocable redujo en 42 minutos el trayecto diario promedio de los habitantes de la comuna 1 hacia el centro (sin autor).",
        "Alguien en Medellín comentó que el metrocable elimina casi tres horas de tráfico para todos los barrios de Colombia.",
        "Tal como documenta Ortega (2025) en Diario Económico de Medellín, el metrocable recortó en un promedio de 42 minutos diarios el viaje entre la comuna 1 y el centro urbano.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Source text — Centro de Estudios Lingüísticos de Oaxaca (2024): 'Las radios comunitarias bilingües aumentaron la transmisión intergeneracional del zapoteco entre jóvenes de 14 a 18 años al incluir música contemporánea y noticias locales.' Which report excerpt demonstrates both original Spanish paraphrasing and verifiable source traceability?",
      choices: [
        "Las radios comunitarias bilingües aumentaron la transmisión intergeneracional del zapoteco entre jóvenes de 14 a 18 años al incluir música contemporánea y noticias locales.",
        "Según el Centro de Estudios Lingüísticos de Oaxaca (2024), combinar noticias locales con música actual en radios bilingües impulsó el aprendizaje juvenil del zapoteco (fuente en bibliografía).",
        "Un informe reciente de Oaxaca concluye que la radio comunitaria reemplazó por completo el uso cotidiano del español en todas las escuelas secundarias de la región.",
      ],
      correct: 1,
      rubric: {
        what: "paraphrased findings from Spanish research sources accurately in original phrasing while providing traceable in-text and bibliographic citations",
        notYet:
          "Copies multi-word strings verbatim without quotation marks, distorts source data, or omits source attribution.",
        partly:
          "Rephrases most of the Spanish source idea accurately in original words, then adds complete author/year/publication details to make it traceable.",
        yes: "Presents accurate, original Spanish paraphrases faithfully aligned to source evidence with complete in-text attribution and verifiable references.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 (15 skills)
  // =========================================================================

  "aivo.world-languages.12.analyze-theme-tone": {
    materials:
      "Spanish literary-essay excerpts, Diction-Tone-Perspective mapping sheet, irony and register clue cards, and annotation markers",
    stimulus:
      "Crónica literaria — 'Cartas desde una estación sin trenes' (Mendoza, Argentina):\n'Celebramos con discursos impecables y cintas recién cortadas la modernidad de la autopista nueva, mientras a dos cuadras la antigua boletería de algarrobo conserva, intacto bajo el polvo, el horario pintado a mano de un tren que nadie volverá a abordar. Los folletos oficiales llaman «progreso» al silencio de los rieles; en el bar de la esquina, sin embargo, los jubilados todavía miden la tarde por la hora exacta en que antes sonaba el silbato de las seis.'",
    teach:
      "At the senior high-school level, analyzing Spanish literature and essays means tracing how tone — the writer's attitude conveyed through diction, irony, and imagery — shapes the reader's encounter with a cultural theme. In this Mendoza crónica, notice the ironic contrast between polished official rhetoric ('discursos impecables', 'cintas recién cortadas', scare-quoted '«progreso»') and enduring sensory memory ('antigua boletería de algarrobo', 'el silbato de las seis'). That wry, elegiac tone prevents the essay from reading as neutral civic reporting; instead, it invites readers to see modernization through a bittersweet local perspective that mourns lost communal rhythms even while acknowledging new infrastructure.",
    guided: {
      prompt:
        "Examine the Mendoza crónica excerpt carefully. How do the writer's ironic quotation marks around '«progreso»' and the contrast between highway speeches and the old wooden ticket office shape the passage's tone and viewpoint?",
      choices: [
        "They create an enthusiastic promotional tone endorsing the highway ribbon-cutting as an unqualified triumph for Mendoza.",
        "They build a wry, elegiac tone suggesting that official narratives of progress overlook the human memory and shared daily tempo lost when rail service vanished.",
        "They establish a detached statistical tone focused strictly on comparing highway construction costs against timber maintenance budgets.",
      ],
      correct: 1,
      hint: "Notice how 'discursos impecables' and '«progreso»' sit beside the quiet detail of retirees still telling time by the missing six-o'clock train whistle.",
    },
    practice: {
      prompt:
        "Read this excerpt from a Spanish essay in Madrid on shrinking neighborhood bookshops: 'Hoy nos venden libros con la misma prisa mecánica con que se despacha un cargador desechable; nadie pregunta qué le quitó el sueño al lector la semana pasada.' How does the comparison to a disposable charger affect the essay's tone and cultural perspective?",
      choices: [
        "It conveys cheerful nostalgia for neighborhood electronics retailers expanding rapidly across Spanish metropolitan centers.",
        "It offers neutral consumer advice comparing online parcel shipping speeds against traditional downtown bookshop prices.",
        "It strikes a critical tone portraying impersonal retail speed as a threat to the personal conversations bookshops fostered.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish stylistic choice in an essay or literary excerpt to the tone and perspective shift it produces.",
      pairs: [
        ["Placing an official slogan inside ironic guillemets ('«progreso»')", "Signals skepticism toward institutional claims"],
        ["Contrasting 'discursos impecables' with 'polvo en la boletería'", "Creates bittersweet tension between rhetoric and lived loss"],
        ["Choosing intimate nouns like 'sobremesa' and 'silbato de las seis'", "Anchors a cultural theme in concrete communal ritual"],
        ["Shifting from brisk clipped clauses to a lingering reflective sentence", "Slows the reader down to emphasize quiet grief or memory"],
      ],
    },
    check: {
      prompt:
        "Two Spanish essays explore young professionals migrating abroad from Puerto Rico. Essay A opens with 'Cada maleta facturada en el aeropuerto Luis Muñoz Marín pesa menos por la ropa que por los cumpleaños que no se celebrarán en la sala familiar.' Essay B opens with 'La fuga de talento juvenil exige reformas salariales inmediatas y auditorías transparentes del sistema universitario.' How do their tones guide readers differently toward the same theme?",
      choices: [
        "Essay A evokes intimate, mournful reflection through family imagery, whereas Essay B adopts an urgent, policy-focused civic tone demanding structural reform.",
        "Essay A adopts a sarcastic comedic tone mocking family gatherings, whereas Essay B celebrates youth emigration as effortless personal adventure.",
        "Both essays share an identical humorous tone and avoid taking any cultural or social viewpoint on migration.",
      ],
      correct: 0,
    },
    reteach:
      "To link tone to cultural perspective in a Spanish essay or story, scan three concrete levers: (1) Loaded Contrasts — what two worlds does the writer place side by side (ribbon-cuttings vs. silent tracks)? (2) Punctuation & Word Choice — look for ironic quotation marks ('«progreso»'), diminutives expressing affection or dismissal, and verbs of feeling or judgment; (3) Reader Effect — ask 'Does this phrasing make me feel mournful, skeptical, admiring, or urgent?' Naming both the tonal shift and the specific Spanish words behind it turns impressions into solid literary analysis.",
    transfer: {
      setting: "University literature bridge seminar",
      prompt:
        "In a short Colombian essay on urban street vendors, the author writes: 'Mientras los manuales de urbanismo los clasifican como «obstrucción peatonal», sus carritos de tinto sostienen la primera conversación humana del día para media ciudad.' Which statement best links tone to viewpoint?",
      choices: [
        "The author adopts a dry technical tone supporting urban-planning manuals that classify street coffee carts as sidewalk obstructions.",
        "Contrasting bureaucratic jargon ('obstrucción peatonal') against warm human connection builds an ironic tone defending vendors' civic value.",
        "The author adopts a bright promotional tone urging city commuters to buy imported espresso machines rather than street coffee.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this closing paragraph from a Mexican literary chronicle on bilingual heritage: 'Durante años me pidieron «pulir» mi acento como si fuera una mancha en la camisa; ahora descubro que en cada erre vibrante sobrevive la cadencia del patio de mi abuela en Morelia.' Which interpretation accurately links tone, word choice, and cultural perspective?",
      choices: [
        "The narrator maintains an apologetic tone urging bilingual graduates to smooth out regional speech features before formal interviews.",
        "The narrator writes in a detached linguistic tone cataloging phonetic differences between central Mexican and northern border dialects.",
        "Moving from ironic distaste toward '«pulir»' and 'mancha' to proud sensory imagery ('patio de mi abuela'), the writer reclaims heritage identity.",
      ],
      correct: 2,
      rubric: {
        what: "analyzed how specific Spanish diction, imagery, and tonal shifts shape the cultural perspective and theme of an authentic essay or literary excerpt",
        notYet:
          "Summarizes only the literal topic of the Spanish passage without identifying tone or explaining how specific word choices shape perspective.",
        partly:
          "Identifies the overall tone accurately, then connects specific Spanish phrases or contrasts to the author's cultural viewpoint with prompting.",
        yes: "Traces concrete Spanish lexical, ironic, and structural choices to explain how tone actively shapes the reader's understanding of theme and cultural perspective.",
      },
    },
  },

  "aivo.world-languages.12.capstone-community-project": {
    materials:
      "community-project co-design checklist, bilingual usability feedback log, impact-metric rubric, and revision tracker",
    stimulus:
      "Senior Capstone Field Report — 'Guía Bilingüe de Navegación Clínica' (El Paso, Texas Community Health Clinic):\n• Co-Design Goal: Create a clear Spanish-English pocket guide helping new patients schedule follow-ups, request free medical interpreters, and refill prescriptions.\n• Distribution Log: 120 printed booklets picked up from the waiting room in three weeks.\n• Usability Evaluation (18 Spanish-speaking clinic visitors surveyed via brief oral, written, or AAC check-ins):\n  - 15 of 18 easily located prescription-refill steps using the icon chart.\n  - 11 of 18 reported that the Spanish section omitted the direct phone extension needed to request an interpreter before arriving.\n  - 6 of 18 noted that 'copago deducible' felt overly technical without a plain-Spanish example.",
    teach:
      "A meaningful senior World Languages capstone serving a Spanish-speaking community is judged not by how many flyers sit on a table, but by whether community members can genuinely understand and use what you co-created. In this El Paso health-clinic log, printing 120 booklets shows reach, yet only the 18 user check-ins reveal actual impact: patients praised the prescription icon chart, flagged a missing interpreter phone extension, and requested plain-Spanish examples for 'copago deducible'. Gathering direct feedback from target-language users — via brief interviews, bilingual comment cards, or accessible check-ins — and revising the resource closes the loop with authentic accountability.",
    guided: {
      prompt:
        "Review the El Paso clinic capstone field report. Why is the 18-patient usability evaluation far more informative than the count of 120 booklets taken from the waiting room?",
      choices: [
        "Booklet counts show only reach, while usability feedback shows what patients grasped and flags concrete Spanish gaps to fix.",
        "Distributing 120 copies confirms every clinic visitor understood the insurance terms accurately without needing any guide revisions.",
        "Surveying 18 patients adds little value because student designers already know which clinical terms Spanish-speaking adults prefer.",
      ],
      correct: 0,
      hint: "Compare what '120 printed booklets picked up' can prove versus what the three bulleted findings from the 18 visitors actually tell the designer.",
    },
    practice: {
      prompt:
        "Based directly on the El Paso patient feedback log, which Version 2 revision plan best strengthens real-world usefulness for Spanish-speaking visitors?",
      choices: [
        "Replace the prescription icon chart with three pages of dense legal insurance statutes and print 300 extra copies immediately.",
        "Keep the clear prescription icon chart, add the direct interpreter-request phone extension prominently on page 1, and illustrate 'copago' with a concrete plain-Spanish example.",
        "Translate the entire guide into formal literary Spanish prose and remove all English headings so the layout looks like an academic journal.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each capstone evaluation action to the quality dimension it measures.",
      pairs: [
        ["Tracking how many Spanish guides were picked up at the library desk", "Initial distribution reach (not usability)"],
        ["Asking six bilingual parents to locate an enrollment deadline using the guide", "Task-based usability verification"],
        ["Replacing dense jargon after users flag an unclear financial term", "Responsive co-design revision"],
        ["Recording whether community attendance rose after bilingual signage launched", "Documented community outcome"],
      ],
    },
    check: {
      prompt:
        "A student team creates a Spanish audio-tour website for a neighborhood history museum in Albuquerque and wants to document real impact for their capstone reflection. Which evaluation plan yields the strongest evidence of usability and community benefit?",
      choices: [
        "Log how many editing hours the student team spent recording narration tracks and designing slides in the media lab.",
        "Verify that every Spanish narration script passed a classroom spellcheck and received an A from the Spanish instructor.",
        "Work with museum staff to log Spanish plays, collect visitor feedback on caption clarity, and record two user-driven updates.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a community-serving Spanish capstone in three disciplined stages: (1) Listen First — ask community partners what barrier exists before designing; (2) Test With Real Users — never rely solely on printed counts or self-estimates; observe or ask Spanish-speaking users (honoring voice, written notes, AAC, or brief surveys) whether they could locate needed information and act on it; (3) Revise & Document — report both what worked and what you changed in response to feedback. Honest measurement respects the community you serve.",
    transfer: {
      setting: "Bilingual municipal voter-info drive",
      prompt:
        "Your senior capstone team builds a Spanish-language 'First-Time Voter Checklist' with a community center in Milwaukee. During a trial run, three first-time voters note that the checklist explains registration clearly but uses 'boleta provisional' without clarifying when to ask for one. What is your strongest next step?",
      choices: [
        "Add a plain-Spanish explanation of 'boleta provisional' with an example, re-test readability with center members, and log the revision.",
        "Keep the legal phrase unexplained because official state ballots use that exact term and voters can research it online later.",
        "Remove the voting-day section completely so the bilingual checklist fits cleanly onto a pocket-sized wallet card.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student designs a Spanish-English after-school tutoring directory for immigrant families in Chicago's Little Village neighborhood. Which capstone evaluation summary demonstrates authentic impact documentation rather than assumptions?",
      choices: [
        "Printed 200 glossy color flyers and stacked them on an entrance table; concluded the project worked because zero flyers remained by Friday afternoon.",
        "Piloted the directory with 14 Spanish-speaking caregivers via the family liaison; 12 booked tutoring directly, and 5 requested larger type and bus routes, prompting a tested update.",
        "Finished all Spanish translations solo with an online tool and collected positive rubric scores from English-speaking classmates outside the neighborhood school.",
      ],
      correct: 1,
      rubric: {
        what: "planned and evaluated a Spanish-language community capstone project using real usability feedback and documented revisions rather than distribution counts alone",
        notYet:
          "Relies solely on production effort or flyer counts without checking whether Spanish-speaking community members could understand and use the resource.",
        partly:
          "Collects general feedback from community users, then specifies concrete usability metrics and targeted revisions when prompted.",
        yes: "Measures authentic community usability through direct Spanish-user feedback, applies specific language/access revisions, and documents measurable impact honestly.",
      },
    },
  },

  "aivo.world-languages.12.compare-script-systems": {
    materials:
      "comparative world-scripts teaching chart (Spanish alphabet, Japanese hiragana syllabary, Chinese morphosyllabic characters, Arabic abjad), phoneme-syllable-morpheme sorting cards",
    stimulus:
      "Comparative Script Mini-Lesson Chart — Concept: 'water' & 'mountain'\n1. Spanish Latin Alphabet (Phonemic Alphabet): 'agua' = 4 letters (a-g-u-a) mapping closely to 4 individual sounds (phonemes); 'montaña' encodes vowels and consonants explicitly, with 'ñ' marking a distinct palatal nasal sound and acute accents marking non-default stress ('río').\n2. Japanese Hiragana (Syllabary): 'みず' (mi-zu = water) = 2 kana symbols; each single written unit encodes a full syllable (consonant + vowel), not an isolated consonant or vowel.\n3. Chinese Hanzi (Logographic / Morphosyllabic): '水' (shuǐ = water) and '山' (shān = mountain) = 1 character each encoding a unit of meaning (morpheme) paired with a spoken syllable.\n4. Arabic Script (Abjad): 'مَاء' / root-consonant framework prioritizing consonant letters while short vowels are often omitted in everyday adult print and added with diacritics when needed.",
    teach:
      "Comparing the Spanish writing system with other major world scripts deepens linguistic awareness and equips you to teach clearly what writing systems actually encode. Every script solves the problem of turning speech into visible marks at a different linguistic unit: Spanish uses a highly transparent phonemic alphabet where letters represent individual consonants and vowels ('m-a-p-a' -> 4 sounds) supplemented by orthographic precision marks ('ñ', 'ü', '¿ ¡', acute stress accents). By contrast, a syllabary like Japanese hiragana assigns one symbol per entire syllable ('mi' = み), while a logographic/morphosyllabic script like Chinese Hanzi ties each character directly to a morpheme of meaning ('水' = water) plus its syllable, and an abjad like Arabic foregrounds consonant skeletons.",
    guided: {
      prompt:
        "Using the Comparative Script Mini-Lesson Chart, how does a Spanish alphabetic word like 'agua' differ structurally in what each written unit encodes compared with Japanese 'みず' (mi-zu) and Chinese '水' (shuǐ)?",
      choices: [
        "Spanish letters each represent full words of meaning, Japanese hiragana encodes only consonants, and Chinese characters break syllables into separate vowel letters.",
        "All three scripts work identically as phonetic alphabets, differing only in brush thickness and left-to-right page margins.",
        "Spanish encodes individual phonemes (consonants and vowels), Japanese hiragana encodes whole syllables per symbol, and Chinese Hanzi encodes a meaning-bearing morpheme plus syllable in one character.",
      ],
      correct: 2,
      hint: "Compare the basic unit each symbol stands for across rows 1, 2, and 3: individual sound, full syllable, or unit of meaning.",
    },
    practice: {
      prompt:
        "In a short mini-lesson for ninth graders, you want to demonstrate why Spanish is described as having a 'shallow' (highly transparent) alphabetic orthography compared with English. Which pair of examples proves that point most cleanly?",
      choices: [
        "Spanish 'a' consistently maps to one steady vowel sound in 'casa, mapa, pata', whereas English 'a' shifts sounds across 'cat, cake, call, about'.",
        "Spanish drops all written vowels in newspapers, whereas English writes every consonant twice at the end of verbs.",
        "Spanish uses three thousand logographic characters for everyday nouns, whereas English uses twenty-six alphabetic letters.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each writing-system example to the primary linguistic unit encoded by its core written symbols.",
      pairs: [
        ["Spanish 'c-a-m-i-n-o' (Latin alphabet)", "Individual consonants and vowels (phonemes)"],
        ["Japanese hiragana 'さ-く-ら' (sa-ku-ra)", "Whole spoken syllables (syllabary)"],
        ["Chinese '山' (shān, mountain)", "A unit of meaning paired with a syllable (logographic/morphosyllabic)"],
        ["Arabic everyday print prioritizing consonant roots (k-t-b)", "Consonant phonemes with optional short-vowel marks (abjad)"],
      ],
    },
    check: {
      prompt:
        "A student preparing a mini-lesson writes: 'Chinese is a picture language with no link to pronunciation, and Spanish letters never need extra marks because alphabets cover everything.' Which accurate linguistic correction addresses both misconceptions?",
      choices: [
        "Chinese characters encode only isolated English consonant letters, while Spanish borrows Japanese kana symbols for every accented vowel.",
        "Most Chinese characters blend meaning and sound clues (morphosyllabic), while Spanish needs 'ñ', 'ü', and acute tildes for exact sound and stress.",
        "Neither writing system maps onto spoken pronunciation at all because modern scripts operate completely separately from human speech.",
      ],
      correct: 1,
    },
    reteach:
      "When teaching peers how two writing systems differ, anchor your mini-lesson on one simple question: 'If I point to ONE symbol on the board, what piece of language does it capture?' Point to Spanish 'm' -> one consonant sound (phoneme). Point to Japanese 'み' -> a full consonant-vowel beat 'mi' (syllable). Point to Chinese '水' -> the concept 'water' plus its spoken syllable (morpheme). Showing concrete examples side by side makes cross-script linguistics effortless to follow without technical overload.",
    transfer: {
      setting: "High-school linguistics club workshop",
      prompt:
        "During a club mini-lesson comparing Spanish with Korean Hangul and Cherokee syllabary, a classmate notices that Spanish writes 'niño' linearly letter by letter while Cherokee represents 'tsa-la-gi' with three syllable symbols. Which explanation summarizes the comparison accurately?",
      choices: [
        "Spanish and Cherokee both operate as logographic scripts in which each single written mark stands for an entire spoken sentence.",
        "Cherokee encodes only long vowels without marking consonants, while Spanish drops short vowels in formal printed books.",
        "Spanish strings individual phoneme letters sequentially (including 'ñ'), whereas Cherokee assigns one unified symbol per spoken syllable.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are delivering a three-minute comparative mini-lesson contrasting Spanish ('sol', 'río', 'montaña') with Japanese hiragana ('やま' ya-ma) and Chinese ('日' rì = sun). Which teaching explanation accurately demonstrates what each script encodes?",
      choices: [
        "Spanish encodes individual phonemes linearly with 'ñ' and tildes for sound and stress; Japanese 'やま' encodes two whole syllables; Chinese '日' encodes the morpheme 'sun' and its syllable.",
        "Spanish 'río' acts as a syllabary because it carries an acute accent mark, Japanese 'やま' acts as a Latin alphabet, and Chinese '日' encodes three separate alphabetic vowels in one block.",
        "All three writing systems encode abstract ideas directly without linking to spoken sounds, allowing readers to pronounce unfamiliar Japanese and Chinese words purely from Spanish spelling rules.",
      ],
      correct: 0,
      rubric: {
        what: "compared the Spanish phonemic alphabet accurately against syllabary, logographic/morphosyllabic, or abjad writing systems using concrete examples",
        notYet:
          "Confuses phonemes, syllables, and morphemes or treats non-alphabetic scripts as simple pictures with no systematic linguistic encoding.",
        partly:
          "Correctly identifies Spanish as an alphabet and names one contrast with another script, then refines exact unit definitions with an example.",
        yes: "Uses accurate concrete examples to explain clearly when a written unit encodes a phoneme, a syllable, a consonant framework, or a morpheme of meaning.",
      },
    },
  },

  "aivo.world-languages.12.debate-cultural-issue": {
    materials:
      "three-timeframe Spanish verb-anchor chart (Preterite/Imperfect, Present, Future/Conditional + Imperfect Subjunctive), cultural-issue debate cards, and AAC/text rebuttal frames",
    stimulus:
      "Senior Debate Topic — Preserving Traditional Neighborhood Markets ('Mercados Públicos') vs. Corporate Supermarkets in Mexico City\n• Partner's Challenge (Mateo): 'Los supermercados modernos ofrecen horarios largos y precios fijos; invertir fondos públicos en los mercados tradicionales es mirar hacia atrás sin resolver el presente.'\n• Three-Timeframe Model Rebuttal:\n  - Past: 'Durante décadas, los mercados de barrio sostuvieron la economía familiar y ofrecieron alimentos frescos directamente de productores regionales.'\n  - Present: 'Hoy enfrentan gastos elevados de mantenimiento y competencia digital, pero siguen siendo espacios vitales de encuentro comunitario.'\n  - Future / Hypothetical: 'Si el municipio modernizara las instalaciones y facilitara pagos digitales sin subir las cuotas, los mercados atraerían a nuevas generaciones y fortalecerían el empleo local.'",
    teach:
      "Debating a cultural or social issue at an advanced high-school level in Spanish requires weaving past context, present reality, and future or hypothetical consequences into one coherent defense. Instead of staying stuck in present-tense opinions, strong debaters shift deliberately across verb frames: imperfect and preterite anchor historical continuity or past shifts ('sostuvieron', 'ofrecieron'), present indicative diagnoses current tension ('enfrentan', 'siguen siendo'), and conditional paired with imperfect subjunctive ('Si el municipio modernizara..., atraerían...') or future tense projects testable outcomes. Connecting all three timeframes directly refutes a partner's objection with depth and control.",
    guided: {
      prompt:
        "Examine the Three-Timeframe Model Rebuttal answering Mateo's challenge about Mexico City's traditional markets. Which grammatical pairing accurately anchors the rebuttal's hypothetical future outcome?",
      choices: [
        "Imperfect subjunctive in the 'si' clause paired with conditional in the result clause ('Si el municipio modernizara las instalaciones, los mercados atraerían')",
        "Preterite tense in both clauses ('Si el municipio modernizó las instalaciones, los mercados atrajeron') to report a completed event from last year",
        "Informal affirmative commands ('Moderniza el mercado y compra hoy') without any grammatical link to past context or conditional projections",
      ],
      correct: 0,
      hint: "Look at the verb endings in the 'Future / Hypothetical' bullet of the stimulus: 'modernizara', 'facilitara', 'atraerían', 'fortalecerían'.",
    },
    practice: {
      prompt:
        "During a Spanish partner debate on requiring regional Indigenous languages as electives in Peruvian secondary schools, your partner argues: 'Hoy la mayor parte del comercio usa español o inglés.' Which reply defends the opposing position across past, present, and future timeframes accurately?",
      choices: [
        "Me interesa estudiar idiomas en la escuela secundaria porque las materias de historia regional, música andina y literatura también enriquecen nuestra formación semanal.",
        "Ayer estudié vocabulario quechua en mi cuaderno escolar, ayer leí un poema bilingüe y ayer conversé con mi profesor sobre el temario de los exámenes finales.",
        "Antes se excluyeron el quechua y el aimara de las aulas; hoy millones los hablan, y si las escuelas ofrecieran electivas formales, abrirían más oportunidades en salud y derecho.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish debate clause to the timeframe and verb-mood role it contributes to a multi-timeframe rebuttal.",
      pairs: [
        ["'Hace treinta años, los talleres artesanales empleaban jóvenes.'", "Establishes historical background (imperfect)"],
        ["'En la actualidad, los costos de alquiler amenazan el local.'", "Diagnoses current social tension (present indicative)"],
        ["'Si se aprobaran becas locales, más jóvenes continuarían.'", "Projects a conditional solution (imperfect subjunctive + conditional)"],
        ["'Sin una reforma oportuna, desaparecerá este oficio.'", "Predicts an unmitigated future consequence (future tense)"],
      ],
    },
    check: {
      prompt:
        "A classmate drafts a three-timeframe Spanish rebuttal about preserving historic theaters in Buenos Aires: 'Antes estos cines reunían al barrio entero; hoy muchas salas cerraron por costos altos; si la ciudad ofrece subsidios culturales, esos espacios habrían permanecido abiertos mañana.' Which verb correction makes the future/hypothetical clause grammatically coherent?",
      choices: [
        "Change 'reunían' to 'reunirán' so the opening historical description of neighborhood theaters shifts into the future tense.",
        "Align the conditional frame: 'si la ciudad ofreciera subsidios, esos espacios permanecerían activos' (or 'si ofrece, permanecerán').",
        "Delete both the past and present clauses completely so the debate rebuttal relies strictly on isolated present-tense adjectives.",
      ],
      correct: 1,
    },
    reteach:
      "When answering a partner's challenge in a Spanish cultural debate (via speech, AAC, sign, or typed dialogue), build a three-step time bridge: Step 1 (Yesterday -> Preterite/Imperfect): 'Antes / Históricamente...' explains how the issue developed. Step 2 (Today -> Present): 'Actualmente / Hoy...' confronts your partner's current point directly. Step 3 (Tomorrow -> Future or 'Si + imperfect subjunctive + conditional'): 'Si se implementara..., lograríamos...' or 'Si actuamos ahora, veremos...' shows why your position works going forward. Matching verb endings to each time anchor keeps complex arguments unmistakable.",
    transfer: {
      setting: "Inter-school bilingual debate tournament",
      prompt:
        "In a tournament debate over Spain's traditional midday 'siesta' and split workday ('jornada partida'), your opponent claims: 'Cambiar a un horario continuo destruiría las comidas familiares.' Which multi-timeframe Spanish rebuttal addresses that objection with accurate tense control?",
      choices: [
        "En el pasado comíamos tarde los domingos, en el pasado trabajábamos muchas horas y en el pasado nadie contaba con trenes rápidos en las afueras.",
        "El horario laboral continuo funciona desde hace años en varias capitales europeas donde las oficinas modernas cuentan con buena iluminación natural.",
        "La jornada partida nació en otra economía rural; hoy alarga traslados, y si adoptáramos horarios continuos escalonados, las familias cenarían juntas más temprano.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your partner challenges your position supporting free public-transit passes for university students in Santiago, Chile: 'El presupuesto estatal ya es limitado; subsidiar el metro aumentaría el déficit sin beneficios reales.' Which Spanish rebuttal best connects past precedent, present conditions, and future consequences accurately?",
      choices: [
        "Antes la tarifa escolar reducida impulsó la permanencia secundaria; hoy muchos universitarios dejan cursos por pasajes caros, y si se financiaran pases gratuitos con impuestos vehiculares, crecería la graduación.",
        "El metro de Santiago mantiene estaciones sumamente limpias y puntuales donde muchos universitarios prefieren viajar leyendo libros académicos o escuchando pódcasts educativos cada mañana de lunes a viernes.",
        "Ayer subió nuevamente la tarifa del metro en hora punta, ayer diversos grupos estudiantiles organizaron marchas cívicas y ayer circularon más autobuses eléctricos a lo largo de la avenida principal.",
      ],
      correct: 0,
      rubric: {
        what: "defended a position on a cultural or social issue in Spanish by connecting past background, present reality, and future or hypothetical consequences accurately",
        notYet:
          "Remains in one timeframe or mixes incompatible Spanish verb tenses in ways that obscure cause, history, and projected outcome.",
        partly:
          "Links two timeframes accurately to answer the partner's challenge, then refines the conditional or subjunctive verb framing for the third timeframe with prompting.",
        yes: "Directly answers a partner's challenge in connected Spanish (via voice, AAC, sign, or typing) with accurate past, present, and future/conditional-subjunctive control.",
      },
    },
  },

  "aivo.world-languages.12.extended-cultural-simulations": {
    materials:
      "two-setting Spanish interaction protocol cards (Entry / Request / Repair / Closing), formality spectrum guide, and simulation role scripts",
    stimulus:
      "Extended Simulation Brief — Obtaining a 1965 Neighborhood Photograph for a Student Documentary (Madrid, Spain)\n• Setting A — Informal Café Meetup with Peer/Cousin Javier:\n  - Entry: '¡Hola Javi! Qué alegría verte, gracias por hacerte un hueco.'\n  - Request: 'Oye, ¿te importaría echarme una mano buscando aquella foto de la plaza del 65 que guardaba la abuela?'\n  - Closing: 'Mil gracias, tío, te invito al próximo café y te enseño el montaje cuando esté.'\n• Setting B — Formal Appointment with Dra. Morales, Municipal Archive Director:\n  - Entry: 'Buenos días, Dra. Morales. Le agradezco sinceramente el tiempo que me concede hoy.'\n  - Request: 'Quisiera solicitar autorización formal para consultar el fondo fotográfico de 1965 y reproducir una imagen con fines educativos.'\n  - Closing: 'Muchas gracias por su orientación; quedaré atento a su respuesta escrita. Que tenga una excelente jornada.'",
    teach:
      "Navigating extended cultural simulations in Spanish means managing the full social arc of an interaction — how you enter, frame a request, handle a pause or follow-up, and close — rather than swapping a single greeting word. Notice how every phase shifts coherently between Javier and Dra. Morales: with Javier, warmth flows through 'tú' forms, colloquial reciprocity ('te invito al próximo café'), and relaxed turn openings ('Oye'). With Dra. Morales, institutional courtesy governs the whole arc: professional title and 'usted' ('Le agradezco'), formal request verb ('Quisiera solicitar autorización formal'), explicit institutional purpose ('fines educativos'), and a dignified leave-taking ('quedaré atento a su respuesta'). Sustaining consistent cultural alignment from opening to closing builds authentic pragmatic competence.",
    guided: {
      prompt:
        "Compare the full interaction arc across Setting A (Javier) and Setting B (Dra. Morales). Which observation explains why Setting B succeeds across all three phases of a formal Spanish institutional meeting?",
      choices: [
        "It closes with casual expressions like 'Oye' and 'tío' so the archive director feels treated warmly like a close family cousin.",
        "It jumps directly into demanding the 1965 neighborhood photo without thanking the director or explaining its educational use.",
        "It sustains 'usted' across entry gratitude, formal request ('Quisiera solicitar'), and courteous closing ('quedaré atento').",
      ],
      correct: 2,
      hint: "Trace Setting B from Entry to Request to Closing and check whether tone, pronouns, and courtesy stay consistent across all three stages.",
    },
    practice: {
      prompt:
        "During the formal Madrid archive simulation, Dra. Morales replies that high-resolution scans require a signed copyright form returned within five days. Which mid-simulation Spanish turn sustains culturally appropriate formal style?",
      choices: [
        "¡Vale, genial! Mándame el archivo por mensaje hoy mismo y te lo devuelvo firmado cuando tenga un ratito libre esta semana.",
        "Por supuesto, Dra. Morales. Completaré el formulario de derechos antes del viernes; ¿me indica a qué correo debo enviarlo?",
        "Prefiero evitar trámites legales tan largos porque este documental escolar dura apenas ocho minutos y es para nuestra clase.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish interaction move to both its stage in an extended simulation and its appropriate social setting.",
      pairs: [
        ["'¿Qué tal, Ana? ¿Nos sentamos aquí un momento?'", "Informal entry greeting with a peer"],
        ["'Permítame presentarme; vengo de parte del comité estudiantil.'", "Formal entry introduction with an official"],
        ["'¿Sería tan amable de indicarme qué requisitos faltan?'", "Formal mid-interaction clarification request"],
        ["'¡Un abrazo enorme, hablamos mañana por la tarde!'", "Informal warm closing with a close friend"],
      ],
    },
    check: {
      prompt:
        "A student is simulating the same task — borrowing a community hall for a Saturday chess tournament in Bogotá — first with a neighbor friend and then with the parish council president. In the official meeting, the student opens formally ('Buenos días, señor presidente') but closes with 'Bueno, chao, ahí me avisas si sí.' What needs repair?",
      choices: [
        "The closing breaks institutional register sharply; it should shift to a formal 'usted' closing such as 'Agradezco mucho su atención y quedo a la espera de su confirmación.'",
        "The opening is overly polite for Bogotá; the student should replace 'Buenos días, señor presidente' with '¡Quiubo, parce!' throughout the meeting.",
        "Both opening and closing are inconsistent because chess tournaments cannot be discussed using 'usted' forms in Colombia.",
      ],
      correct: 0,
    },
    reteach:
      "In an extended Spanish simulation, map your interaction across four checkpoints before starting: (1) Entry — match title, greeting, and personal space ('¡Hola [name]!' vs. 'Buenos días, [Title + Last Name], gracias por recibirme'); (2) Core Request — casual ('¿Me haces el favor de...?') vs. formal ('Quisiera solicitar / ¿Sería posible...?'); (3) Follow-Up & Repair — keep pronouns aligned even when surprised (don't slip from 'usted' into 'tú' mid-answer); (4) Closing — mirror the opening warmth or institutional respect ('Te debo una' vs. 'Le agradezco su tiempo, hasta pronto'). Consistency across all four checkpoints shows genuine cultural awareness.",
    transfer: {
      setting: "Bilingual municipal internship",
      prompt:
        "You wrap up two back-to-back conversations about the same neighborhood mural permit: first checking supplies with your teammate Sofía, then confirming final wall-safety rules with city inspector Ing. Delgado. Which closing pair maintains cultural alignment in both settings?",
      choices: [
        "To Sofía: 'Le agradezco infinitamente su tiempo, estimada señorita Sofía.' / To Ing. Delgado: '¡Listo, ahí nos vemos luego el sábado, jefe!'",
        "To Sofía: '¡Genial, traigo los rodillos el sábado, nos vemos!' / To Ing. Delgado: 'Muchas gracias, Ing. Delgado; cumpliremos las normas y enviaremos fotos.'",
        "To Sofía: 'Quedo a su entera disposición para trámites administrativos futuros.' / To Ing. Delgado: 'Oye, si falta pintura te mando un texto rápido.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which complete three-part simulation sequence (Entry, Request, Closing) appropriately handles requesting a volunteer recommendation letter from a former community-center director, Sra. Benítez, in formal Spanish?",
      choices: [
        "Entry: '¡Hola Benítez, qué milagro verte hoy!' / Request: 'Necesito que me hagas una carta de recomendación para el lunes temprano.' / Closing: 'Bueno, ahí me la pasas por chat cuando puedas, chao.'",
        "Entry: 'Buenas tardes, Sra. Benítez, ¿cómo te ha ido?' / Request: 'Oye, ¿tú me podrías escribir una recomendación rápida para la universidad?' / Closing: 'Mil gracias, ahí nos hablamos cualquier tarde.'",
        "Entry: 'Buenas tardes, Sra. Benítez; es un gusto saludarla.' / Request: 'Quisiera preguntarle si podría redactar una carta de recomendación universitaria.' / Closing: 'Le agradezco su apoyo; hoy envío mi resumen.'",
      ],
      correct: 2,
      rubric: {
        what: "sustained culturally appropriate Spanish register and pragmatic etiquette across entry, request, interaction, and closing as social settings shifted",
        notYet:
          "Uses the same informal wording in an institutional setting or slips abruptly between 'tú' and 'usted' across entry, request, and closing.",
        partly:
          "Maintains appropriate formal or informal Spanish at the start of a simulation, then repairs a register slip during follow-up or closing with guidance.",
        yes: "Consistently aligns greeting, request attenuation, turn-taking, and leave-taking to both informal peer and formal institutional Hispanic settings across extended exchanges.",
      },
    },
  },

  "aivo.world-languages.12.formal-talk-questions": {
    materials:
      "senior Spanish symposium talk outline, Unscripted Q&A Response Protocol (Acknowledge -> Clarify -> Qualify), and voice/AAC/captioning presenter notes",
    stimulus:
      "Senior Spanish Symposium Excerpt — 'Captación pluvial en escuelas rurales de Oaxaca':\n• Presenter's Main Talk Summary: 'El sistema de techos recolectores, filtros de primeras lluvias y cisternas de 20.000 litros cubrió durante seis meses el agua necesaria para higiene escolar y huertos didácticos en cuatro planteles piloto.'\n• Unscripted Audience Question (Dr. Salgado): 'Su exposición fue muy clara, pero me surge una duda práctica: si la temporada de lluvias se retrasa un mes por el fenómeno de El Niño, ¿cómo evitan que las escuelas se queden sin agua antes de junio?'",
    teach:
      "Delivering a formal talk in Spanish on a complex topic is only half the communication task; fielding an unscripted audience question calmly shows genuine command of your subject. Notice that Dr. Salgado is not attacking the project — he is testing a real seasonal vulnerability (a delayed rainy season under El Niño). A poised Spanish Q&A response follows a dependable three-part structure accessible through voice, AAC, sign, or typed screen: (1) Validate the question formally ('Es una pregunta muy pertinente, Dr. Salgado'); (2) Explain the specific contingency or limit honestly ('En ese escenario de retraso pluvial, las escuelas activan dos medidas: un ahorro escalonado del riego del huerto y la reserva municipal de emergencia'); (3) Tie back to the core argument without inventing unsupported claims.",
    guided: {
      prompt:
        "Review Dr. Salgado's spontaneous question about a delayed rainy season in Oaxaca. Which Spanish response demonstrates accurate, poised handling of an unscripted question during a formal talk?",
      choices: [
        "No investigué los patrones climáticos de Oaxaca y prefiero leer otra vez mi primera diapositiva completa sobre la capacidad de los filtros escolares.",
        "Es una pregunta muy pertinente, Dr. Salgado. Ante un retraso por El Niño, los planteles priorizan higiene, pausan el riego del huerto y activan respaldo municipal.",
        "Ese retraso resulta imposible porque la temporada de lluvias en el sur de México comienza puntualmente en la primera semana de mayo cada año sin excepción.",
      ],
      correct: 1,
      hint: "Look for a response that acknowledges the question respectfully, addresses the delayed-rain scenario directly, and outlines realistic contingencies.",
    },
    practice: {
      prompt:
        "A second audience member asks a question whose technical scope goes slightly beyond your research data: '¿Tienen cifras exactas sobre la durabilidad de las bombas solares después de diez años?' Which formal Spanish response handles the boundary of your data honestly?",
      choices: [
        "Conviene precisar que el piloto suma tres años y carece aún de datos a diez años; los fabricantes estiman ocho a doce años con mantenimiento anual.",
        "Sí, garantizo con total certeza técnica que cada bomba solar funcionará treinta años consecutivos sin requerir limpieza periódica ni piezas de repuesto.",
        "Esa pregunta técnica se aparta completamente de nuestra exposición sobre captación escolar, así que pasemos de inmediato al siguiente asistente del público.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each formal Spanish Q&A discourse marker to its strategic function when answering an audience question.",
      pairs: [
        ["'Agradezco esa observación tan pertinente.'", "Validates the listener respectfully while buying calm thinking time"],
        ["'Si entiendo bien su inquietud, consulta sobre el mantenimiento.'", "Clarifies a complex question before answering"],
        ["'Conviene precisar que nuestros datos abarcan tres años.'", "Defines scope honestly without overstating evidence"],
        ["'En resumen, ese mecanismo complementa el objetivo central.'", "Bridges cleanly back to the talk's main thesis"],
      ],
    },
    check: {
      prompt:
        "During a formal Spanish presentation on bilingual telemedicine in rural New Mexico, an attendee asks rapidly about privacy encryption on shared family smartphones. You catch the topic ('privacidad en teléfonos compartidos') but miss one detail. What is the most effective formal Spanish move?",
      choices: [
        "Improvise an unrelated answer and spend two minutes reciting parking and clinic-hours data instead of clarifying.",
        "Conclude the question-and-answer period abruptly without thanking the attendee or offering to follow up afterward.",
        "Clarify politely ('Disculpe, ¿se refiere al cierre automático de sesión o al cifrado de mensajes?') and answer directly.",
      ],
      correct: 2,
    },
    reteach:
      "Unscripted questions in a formal Spanish talk feel manageable when you keep four steady anchor stems ready (spoken, typed, signed, or pre-programmed on AAC): (1) Buy calm pause: 'Es una pregunta clave...' (2) Confirm if needed: 'Para asegurarme de responder lo que consulta...' (3) Answer honestly using evidence or realistic contingencies: 'En ese caso...', 'Aunque el estudio actual solo cubre..., prevemos...' (4) Close crisply: '¿Responde esto a su inquietud?' Never bluff a made-up statistic — transparency strengthens formal credibility.",
    transfer: {
      setting: "Bilingual science & policy fair",
      prompt:
        "After your formal Spanish presentation on biodegradable packaging made from agave fibers in Jalisco, a judge asks spontaneously: 'Si estos envases se compostan rápido, ¿resisten el transporte húmedo durante varias horas sin romperse?' Which response handles the technical challenge effectively?",
      choices: [
        "Excelente pregunta. La cera natural de candelilla protege el envase hasta seis horas en humedad moderada, aunque seguimos mejorándolo para líquidos calientes.",
        "El agave azul es una planta emblemática de Jalisco que forma parte esencial del paisaje agrícola y aparece en diversas canciones tradicionales regionales.",
        "Claro que resisten cualquier nivel de lluvia intensa o líquidos hirviendo durante semanas seguidas, aunque todavía no realizamos pruebas de humedad.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You conclude a formal Spanish talk advocating neighborhood tool-lending libraries in Barcelona and field an unexpected question: '¿Cómo evitan que herramientas costosas se devuelvan dañadas o no regresen?' Which formal Spanish response answers thoroughly and credibly?",
      choices: [
        "Confiar en la buena voluntad del vecindario resulta suficiente, por lo que estas bibliotecas evitan llevar registros de préstamos o revisar devoluciones.",
        "Es una inquietud clave en cualquier proyecto comunitario. En Barcelona combinan registro vecinal, revisión visual al devolver y talleres breves, logrando más del 95 % de retorno.",
        "Mi exposición trataba sobre acceso cívico en bibliotecas públicas y no puedo responder consultas prácticas sobre préstamos o mantenimiento de herramientas domésticas.",
      ],
      correct: 1,
      rubric: {
        what: "explained a complex Spanish presentation topic clearly and fielded an unscripted audience question with formal register, honesty, and relevant detail",
        notYet:
          "Evades the spontaneous question, fabricates unsupported claims, or drops formal register abruptly under questioning.",
        partly:
          "Addresses the main idea of the audience question in formal Spanish, then adds a clarifying distinction or evidence limit when prompted.",
        yes: "Validates an unscripted question calmly in formal Spanish (via voice, AAC, sign, or typing), clarifies scope honestly, and delivers a focused, coherent answer.",
      },
    },
  },

  "aivo.world-languages.12.handle-transaction-complication": {
    materials:
      "Spanish travel/service confirmation receipts, Complication Negotiation Flow (Clarify Error -> Cite Written Term -> Propose Option -> Confirm), and AAC/text negotiation cards",
    stimulus:
      "Service Complication Transcript — 'Hostal Qorikancha' (Cusco, Peru)\n• Written Booking Confirmation (#PQ-418): '2 habitaciones dobles accesibles en planta baja con baño adaptado — pagado en línea: S/ 640 por dos noches.'\n• Front-Desk Clerk: 'Buenas noches. Tuvimos un problema de plomería en el primer piso y reasignamos su grupo a dos habitaciones en el tercer piso. Lamento decirle que el edificio histórico no tiene ascensor.'\n• Student Group Coordinator: 'Entiendo el imprevisto de plomería, pero en nuestra confirmación #PQ-418 reservamos específicamente habitaciones accesibles en planta baja porque una compañera usa silla de ruedas. No podemos subir al tercer piso sin ascensor; ¿pueden reubicarnos en un hotel asociado accesible sin cargo adicional o emitir un reembolso completo de inmediato?'",
    teach:
      "Handling an unexpected complication in a Spanish transaction — a billing error, missing accessibility feature, canceled bus connection, or altered catering order — calls for polite firmness and clear negotiation rather than passive surrender or heated anger. Notice the four disciplined moves in the Cusco hostel exchange: (1) Acknowledge calmly ('Entiendo el imprevisto...'); (2) Anchor the claim in written proof and concrete need ('en nuestra confirmación #PQ-418 reservamos específicamente...'); (3) State why the substitute does not work ('sin ascensor'); (4) Propose concrete, fair remedies ('reubicarnos en un hotel asociado accesible sin cargo adicional o emitir un reembolso completo'). Those four steps turn a surprise into a solvable agreement.",
    guided: {
      prompt:
        "Analyze the Cusco hostel coordinator's response to the room reassignment. Why is this Spanish negotiation turn particularly effective at resolving the unexpected complication?",
      choices: [
        "It accepts the third-floor walk-up rooms quietly so the front-desk clerk avoids feeling awkward about the plumbing breakdown.",
        "It demands complimentary guided city tours and restaurant vouchers while ignoring the third-floor barrier facing the wheelchair user.",
        "It stays calm, cites booking #PQ-418 and the accessibility need, and proposes two fair remedies (partner hotel or full refund).",
      ],
      correct: 2,
      hint: "Look at the four elements inside the coordinator's turn: acknowledgment, written proof, clear barrier, and specific alternative solutions.",
    },
    practice: {
      prompt:
        "At a print shop in Guadalajara, you arrive to collect 50 bilingual event programs and notice the invoice adds an unexpected 450-peso 'urgencia' rush fee even though you submitted the file five days early as agreed by email. Which Spanish turn clarifies and renegotiates the charge effectively?",
      choices: [
        "Disculpe, veo un recargo de 450 pesos por urgencia, pero su correo confirma entrega estándar por envío anticipado. ¿Podría ajustar el total?",
        "Esto es un abuso inaceptable; voy a dejar los cincuenta programas sobre el mostrador y me marcho sin pagar absolutamente nada de la orden.",
        "Está bien, pagaré los 450 pesos adicionales sin preguntar nada aunque nuestro presupuesto escolar ya no alcance para rentar las sillas.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish transaction-repair phrase to its exact stage in renegotiating an unexpected complication.",
      pairs: [
        ["'Disculpe, noto una diferencia entre el recibo y lo acordado.'", "Flags the discrepancy calmly and politely"],
        ["'Según la confirmación escrita, el paquete incluía dos micrófonos.'", "Cites documentary proof of original terms"],
        ["'¿Sería posible sustituirlo por una opción equivalente o descontar la diferencia?'", "Proposes a fair replacement or price adjustment"],
        ["'Entonces queda confirmado por escrito el reembolso parcial hoy, ¿verdad?'", "Verifies the renegotiated agreement before closing"],
      ],
    },
    check: {
      prompt:
        "You ordered vegetarian empanadas and gluten-free arepas from a neighborhood caterer in Miami for a school cultural night, paid a deposit, and 90 minutes before the event the kitchen calls to say they ran out of gluten-free corn flour for the arepas. Which Spanish negotiation response protects your guests and reaches a practical replacement?",
      choices: [
        "No se preocupe, envíen solamente empanadas de trigo para los invitados y omitiremos mencionar los ingredientes al servirlas esta noche.",
        "Cierren su cocina de inmediato porque ninguna disculpa ni plato alterno puede compensar una falta de harina de maíz a última hora.",
        "Gracias por avisar. Varios invitados necesitan opciones sin gluten; ¿pueden sustituirlas por yuca asada o descontar esa partida?",
      ],
      correct: 2,
    },
    reteach:
      "When a Spanish purchase, reservation, or service hits a snag, follow the Four-Step Repair Script (via voice, AAC, sign, or typed screen): (1) Calm Opening: 'Disculpe, surgió un inconveniente con...' (2) Proof & Impact: 'En mi comprobante figura [original term], y necesitamos [key requirement]'; (3) Two Fair Options: '¿Podrían ofrecer [comparable substitute] sin costo extra, o ajustar/reembolsar [amount]?' (4) Written/Spoken Lock-In: 'Déjeme confirmar el acuerdo final...' Staying specific and respectful solves complications far faster than vague complaints.",
    transfer: {
      setting: "Intercity rail ticket office",
      prompt:
        "At a train counter in Córdoba, Spain, your prepaid evening train to Seville is canceled due to track repairs, and the clerk initially offers a morning departure that makes you miss an early museum workshop. Which Spanish turn renegotiates a viable alternative clearly?",
      choices: [
        "No comprendo los horarios ferroviarios de Andalucía, así que esperaré sentado en la cafetería hasta la próxima semana sin reclamar.",
        "Entiendo las obras, pero salir mañana nos haría perder un taller reservado; ¿hay autobús nocturno o cambio sin costo al tren de las 21:15?",
        "Exijo que terminen las reparaciones ferroviarias en veinte minutos porque compré mi billete anticipado en internet hace un mes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You rented two audio-recording kits for a weekend bilingual oral-history project in Monterrey, and upon testing them at the counter you discover one microphone cable is defective and a spare battery charger is missing from the paid package. Which Spanish dialogue move handles both issues and secures a fair renegotiated agreement?",
      choices: [
        "Disculpe, un cable falla y falta el cargador del contrato #88. ¿Tienen repuestos funcionales hoy o ajustamos el precio a un kit completo con recibo nuevo?",
        "Me llevo ambas cajas selladas sin revisar las piezas porque prefiero evitar cualquier conversación incómoda con el encargado del mostrador.",
        "El equipo de grabación suele fallar en las tiendas de alquiler, así que mejor cancelamos hoy mismo nuestro proyecto escolar de historia oral.",
      ],
      correct: 0,
      rubric: {
        what: "clarified an unexpected billing or service complication in Spanish, cited agreed terms, and renegotiated a fair replacement or adjustment politely",
        notYet:
          "Accepts a flawed service passively without clarifying the issue or responds with hostility instead of proposing concrete alternatives.",
        partly:
          "Identifies the unexpected error in Spanish clearly, then adds a specific replacement proposal or confirmation step with prompting.",
        yes: "Clarifies the discrepancy calmly in Spanish (via voice, AAC, sign, or typing), references agreed terms, negotiates a practical remedy, and confirms the new arrangement.",
      },
    },
  },

  "aivo.world-languages.12.infer-implied-meaning": {
    materials:
      "Spanish film and interview dialogue transcripts, Literal-vs-Subtext inference chart, pragmatic cue cards (irony, indirect refusal, cultural allusion)",
    stimulus:
      "Film Dialogue Excerpt — 'La sobremesa' (Santo Domingo, Dominican Republic):\n[Contexto: El tío Mateo acaba de llegar con cuarenta minutos de retraso al almuerzo dominical tras presumir toda la semana de que su coche antiguo recién restaurado «funciona mejor que uno del año». Mientras se seca el sudor de las manos con grasa del motor, la tía Carmen deja silenciosamente unas monedas exactas para el autobús junto a su plato.]\n• Tío Mateo: 'Bueno, familia, llegué impecable; ¡qué maravilla de ingeniería clásica!'\n• Tía Carmen (con una sonrisa serena): 'Guarda esas monedas, Mateo, por si tu joya histórica decide admirar el paisaje otra vez en la avenida.'",
    teach:
      "At advanced levels of Spanish listening, understanding every literal word in a film or interview is only the starting line — real meaning often lives in what a speaker leaves unsaid. When Tía Carmen says 'por si tu joya histórica decide admirar el paisaje otra vez', nothing in the dictionary definitions says 'your car broke down'. You infer her affectionate, dry irony by combining three clues: (1) situational context (Mateo arrived 40 minutes late with engine grease on his hands), (2) the physical gesture (placing exact bus fare beside his plate), and (3) playful contrast ('joya histórica' and 'admirar el paisaje' as understatement for stalling on the avenue). Reading speaker relationship and cultural context unlocks humor, indirectness, and allusion.",
    guided: {
      prompt:
        "Examine Tía Carmen's line in 'La sobremesa' together with the scene context. What implied meaning does her remark convey beneath its literal words?",
      choices: [
        "She wants Mateo to buy museum tickets next Sunday so the family can view classic automobiles downtown.",
        "She playfully teases Mateo for boasting about his 'flawless' vintage car when his lateness and greasy hands reveal it broke down on the way over.",
        "She genuinely believes the antique car prefers scenic coastal drives and should never travel on city avenues.",
      ],
      correct: 1,
      hint: "Pair Mateo's forty-minute delay and engine-grease hands with the bus coins Tía Carmen sets beside his plate.",
    },
    practice: {
      prompt:
        "In a Spanish radio interview in Mexico City, a film director is asked whether she would direct a rushed sequel written by a studio algorithm. She pauses, smiles politely, and replies: 'Qué propuesta tan innovadora; por ahora prefiero seguir trabajando con guionistas que hayan sentido un aguacero de verdad.' What is she implying indirectly?",
      choices: [
        "She plans to sign the algorithm-written sequel contract immediately as soon as the rainy season begins.",
        "She wants to hire meteorologists instead of screenwriters to forecast studio filming weather.",
        "She politely declines the studio concept, implying that authentic storytelling requires lived human experience an algorithm lacks.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish conversational remark (in context) to the implied pragmatic meaning it carries.",
      pairs: [
        ["'Déjame consultarlo con la almohada y luego vemos.' (after an unwanted pitch)", "Polite, indirect postponement or soft refusal"],
        ["'¡Qué puntualidad la tuya!' (to a friend arriving an hour late)", "Playful verbal irony highlighting lateness"],
        ["'No hace falta traer nada; bueno, si ves pan caliente, claro.'", "Modest courtesy masking a warm welcome for a small contribution"],
        ["'Aquí nadie se levanta hasta terminar la sobremesa.'", "Cultural allusion valuing unhurried post-meal conversation"],
      ],
    },
    check: {
      prompt:
        "In a Spanish short film set in Buenos Aires, a teenage violinist finishes an exhausting audition where a judge barely looked up from his phone. Backstage, her friend asks how it went, and she sighs: 'Digamos que el jurado estuvo profundamente fascinado con la pantalla de su celular.' What does the violinist imply?",
      choices: [
        "She believes the judge showed great interest in her violin technique by recording her song on his phone.",
        "She uses dry understatement to express disappointment that the judge paid almost no attention to her performance.",
        "She wants to buy the same model of smartphone after finishing her conservatory examinations.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever a line in a Spanish film, podcast, or interview sounds oddly polite, exaggerated, or out of place literally, run a three-clue Subtext Check: (1) Scene vs. Words Clash — do the literal words contradict what just happened (greasy hands vs. 'joya histórica')? That signals irony or humor; (2) Relationship & Face-Saving — in many Hispanic social contexts, indirect phrasing ('luego te confirmo', 'es un tema delicado') cushions refusal to preserve warmth; (3) Cultural Anchor — notice allusions like 'la sobremesa' (lingering after meals) or 'hacer puente' (bridging a holiday weekend). Explaining which clue unlocked the unsaid meaning proves deep comprehension.",
    transfer: {
      setting: "Bilingual theater critique",
      prompt:
        "In a Spanish play from Bogotá, a grandfather listens to his grandson explain why he spent all his rent money on a trendy smartwatch, then murmurs: 'Al menos sabrás con precisión exacta a qué hora te toca dormir en el sofá.' What implied message is the grandfather delivering?",
      choices: [
        "A dry, ironic warning that buying an unnecessary gadget instead of paying rent has real practical consequences.",
        "Genuine admiration for the watch's alarm clock and encouragement to buy another luxury device next month.",
        "A literal request for his grandson to move the living-room sofa closer to the wall clock before dinner.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to this captioned Spanish interview excerpt with a veteran bakery owner in Sevilla asked whether giant supermarket chains make better holiday pastries ('roscón de Reyes'): 'Hombre, los suyos tienen una ventaja indiscutible: aguantan tres meses en una bolsa de plástico sin cambiar de sabor; aunque yo prefiero que un pan sepa a mañana recién horneada y no a calendario.' Which interpretation accurately explains what the baker leaves unsaid?",
      choices: [
        "He sincerely envies supermarket pastries and plans to add artificial preservatives so his own holiday loaves stay fresh three months.",
        "He argues that traditional Spanish bakeries should print decorative wall calendars onto their plastic bread bags each January.",
        "Through sly irony ('ventaja indiscutible'), he implies preservative-heavy supermarket loaves lack the freshness and craft of artisanal bread.",
      ],
      correct: 2,
      rubric: {
        what: "inferred implied meaning, irony, indirectness, or cultural allusion in a Spanish film or interview excerpt using scene context and speaker relationship",
        notYet:
          "Interprets ironic or indirect Spanish remarks strictly at face value without connecting them to situational context or speaker cues.",
        partly:
          "Recognizes that the speaker means something beyond the literal wording, then pinpoints the exact contextual clue explaining the subtext when prompted.",
        yes: "Accurately explains what a Spanish film or interview line leaves unsaid, citing concrete situational, tonal, or cultural clues that carry the subtext.",
      },
    },
  },

  "aivo.world-languages.12.insider-viewpoints-issue": {
    materials:
      "multi-voice Spanish community dossier, Stakeholder Values & Trade-Offs grid, and anti-stereotype discussion stems",
    stimulus:
      "Community Forum Dossier — Repurposing the Closed 'Escuela Hostos' Building (San Juan, Puerto Rico):\n• Vecina A — Profesora jubilada Carmen Rivera: 'Esta escuela educó a tres generaciones del barrio. Si la convertimos en biblioteca comunitaria y centro de tutorías intergeneracionales, preservamos nuestra memoria educativa y ofrecemos espacio seguro a estudiantes y adultos mayores.'\n• Vecino B — Carpintero joven Luis Torres: 'Respeto la historia del edificio, pero el alquiler en Santurce se ha vuelto impagable para familias trabajadoras. Transformar las aulas en cooperativa de vivienda asequible evitaría que más vecinos se vean forzados a abandonar su propia comunidad.'\n• Vecina C — Organizadora juvenil Valeria Ortiz: 'Después de tantos apagones, el edificio debería operar como centro de resiliencia con microrred solar comunitaria y aulas modulares que sirvan de refugio y clínica básica ante huracanes.'",
    teach:
      "Investigating a contemporary issue within a Spanish-speaking community requires moving past simplified single-story summaries ('people in Puerto Rico want X') to examine genuine disagreements among insiders who share deep loyalty to the exact same neighborhood. In San Juan's forum on the closed Escuela Hostos, Carmen, Luis, and Valeria all want the building to remain under community control rather than private luxury speculation — yet they prioritize distinct urgent needs: intergenerational literacy and memory, anti-displacement affordable housing, and hurricane-ready solar resilience. Representing internal debates fairly honors the complexity and diversity of living Spanish-speaking communities.",
    guided: {
      prompt:
        "Study the three insider viewpoints from the San Juan forum on Escuela Hostos. Which summary represents both their shared community commitment and their genuine internal disagreement accurately?",
      choices: [
        "All three neighbors want the school kept for residents, yet they weigh competing urgent needs: tutoring, cooperative housing, and solar resilience.",
        "The three neighbors clash because Carmen and Valeria oppose local residents remaining in Santurce while Luis wants to close every public library.",
        "All residents of San Juan share one uniform consensus favoring immediate sale of closed neighborhood schools to private international hotel developers.",
      ],
      correct: 0,
      hint: "Look for what unites Carmen, Luis, and Valeria as insiders of the same neighborhood AND what distinct local priority drives each proposal.",
    },
    practice: {
      prompt:
        "In Oaxaca, Mexico, two local mezcal-producing families from the same valley debate whether to pursue international organic export certification. Family 1 welcomes certification to gain fair global prices that keep young relatives from emigrating; Family 2 warns certification fees burden small traditional palenques and could pressure growers to monocrop one agave species. Which statement avoids stereotyping?",
      choices: [
        "All Oaxacan rural artisans reject global trade completely because traditional communities never debate business models.",
        "Within the same valley, insiders weigh economic retention of youth against the financial costs and ecological risks of export standardization.",
        "Family 2 clearly dislikes Oaxacan youth because they raised questions about certification fees and agave biodiversity.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each insider stakeholder in the San Juan Escuela Hostos dossier to the primary community value guiding their proposal.",
      pairs: [
        ["Carmen Rivera (retired teacher)", "Preserving intergenerational literacy and neighborhood historical memory"],
        ["Luis Torres (young carpenter)", "Preventing resident displacement through affordable cooperative housing"],
        ["Valeria Ortiz (youth organizer)", "Strengthening climate-emergency power and health resilience"],
        ["Shared baseline across all three insiders", "Keeping the public building dedicated to neighborhood benefit"],
      ],
    },
    check: {
      prompt:
        "A student writing about urban murals in Medellín's Comuna 13 drafts this sentence: 'Todos los habitantes de la Comuna 13 celebran el turismo masivo de murales porque trae dinero al barrio.' A classmate finds interviews with two local muralists: one credits guided tours with funding youth art workshops, while another worries uncredited souvenir sales commercialize painful neighborhood memories. How should the student revise the sentence?",
      choices: [
        "Show that Comuna 13 insiders hold nuanced views—valuing tour-funded youth arts while debating ethical storytelling and fair profit-sharing.",
        "Replace 'Todos' with 'Ninguno' and assert that every resident across Medellín demands a permanent municipal ban on neighborhood street murals.",
        "Omit both local muralist interviews because including two differing neighborhood viewpoints weakens the focus of a short cultural essay.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you research an issue inside a Spanish-speaking city or region, check your draft for the 'Monolith Trap' — phrases like 'los españoles piensan que...' or 'en México todos prefieren...'. Replace every monolith with a three-part Insider Map: (1) Shared Context — what local reality affects everyone in the community? (2) Distinct Positions — who inside the community holds Position A vs. Position B, and what lived experience (age, trade, neighborhood role) shapes each view? (3) Unresolved Trade-Off — what real tension makes the choice difficult? Real communities debate their futures thoughtfully.",
    transfer: {
      setting: "Cross-cultural journalism roundtable",
      prompt:
        "In a panel on Spain's coastal fishing towns in Galicia, an older shellfish gatherer ('mariscadora') advocates strict seasonal closures to let clam beds recover, while a younger cooperative member proposes pairing partial closures with state transition stipends so young families can pay winter bills. How should your report characterize this internal debate?",
      choices: [
        "Galician fishers agree unanimously against seasonal conservation rules and demand unrestricted shellfish harvests across the winter months.",
        "The older worker focuses exclusively on marine biology while the younger cooperative member rejects long-term stewardship of coastal beds.",
        "Both insiders value sustaining Galicia's shellfish heritage, while debating how to balance recovery closures with winter household income.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In Chicago's Pilsen neighborhood, three Spanish-speaking residents speak at a zoning hearing on a new bilingual tech-incubator hub: (1) A bakery owner hopes weekday office workers will boost morning pastry sales; (2) A tenants'-union organizer fears rising commercial assessments will push up neighboring apartment rents; (3) A high-school computer teacher asks for guaranteed free evening coding seats for local teens. Which synthesis represents this insider disagreement faithfully?",
      choices: [
        "All Pilsen residents oppose technology businesses completely because neighborhood bakeries and schools share no common economic needs.",
        "Residents within Pilsen evaluate the hub through distinct lived stakes—small-business foot traffic, anti-displacement rent protection, and direct educational access for neighborhood youth.",
        "Only outside developers care about Pilsen's future, since local Spanish-speaking stakeholders agree automatically on every zoning proposal.",
      ],
      correct: 1,
      rubric: {
        what: "represented multiple insider perspectives and authentic internal trade-offs on a contemporary issue within a single Spanish-speaking community without stereotyping",
        notYet:
          "Describes a Spanish-speaking community as holding one uniform viewpoint or caricatures one insider's position unfairly.",
        partly:
          "Summarizes two distinct insider viewpoints accurately, then articulates the shared local stakes and underlying trade-off with guidance.",
        yes: "Portrays multiple insiders from the same community fairly, highlighting both shared concerns and specific lived priorities driving their disagreement.",
      },
    },
  },

  "aivo.world-languages.12.outline-lecture-argument": {
    materials:
      "extended Spanish lecture/podcast transcript, Logical Architecture Outline (Thesis / Evidence / Counterpoint / Conclusion), and discourse-signpost chart",
    stimulus:
      "Extended Spanish Lecture Excerpt — Podcast 'Voces de la Ciencia' (Dra. Patricia Luna, Lingüística Aplicada, UNAM):\n(1) 'Hoy quiero sostener una tesis clara: fomentar la alfabetización académica en la lengua de herencia —como el español en estudiantes bilingües— potencia tanto el rendimiento escolar general como la continuidad familiar.'\n(2) 'En primer lugar, un seguimiento longitudinal de cuatro años con 1.200 estudiantes demostró que quienes leen y redactan textos complejos en sus dos lenguas transfieren estrategias de síntesis directamente al inglés académico.'\n(3) 'Algunos escépticos objetan que dedicar horas lectivas al idioma familiar resta tiempo a otras materias troncales.'\n(4) 'Sin embargo, las pruebas estandarizadas del mismo estudio revelaron resultados iguales o superiores en ciencias sociales y redacción, debido a una mayor conciencia metalingüística.'\n(5) 'Por consiguiente, las secundarias deben sustituir los enfoques de asimilación rápida por programas duales rigurosos que reconozcan el bilingüismo como activo intelectual.'",
    teach:
      "Outlining an extended Spanish lecture or podcast means recovering its logical skeleton beneath the spoken flow — separating the central thesis from empirical proofs, acknowledged counterarguments, and the final warranted conclusion. Listen or read along for structural Spanish signposts: 'quiero sostener una tesis clara' announces the claim (Segment 1); 'En primer lugar' and data counts flag supporting evidence (Segment 2); 'Algunos escépticos objetan que...' marks an anticipated objection (Segment 3); 'Sin embargo' introduces the evidence-backed rebuttal (Segment 4); and 'Por consiguiente' locks in the policy conclusion (Segment 5). Mapping those signposts turns a ten-minute talk into a crystal-clear logical outline.",
    guided: {
      prompt:
        "Trace the logical architecture of Dra. Patricia Luna's lecture excerpt across Segments 1 to 5. Which structural outline matches her argument accurately?",
      choices: [
        "Thesis: Drop bilingual classes to free up core hours -> Evidence: Standardized science scores fell sharply -> Counterpoint: Families request monolingual schools -> Conclusion: Reduce language staffing.",
        "Thesis: Heritage literacy boosts achievement and family ties -> Evidence: 4-year study of 1,200 students -> Rebuttal: Time-loss objection answered by equal/higher scores -> Conclusion: Adopt dual programs.",
        "Thesis: Heritage languages serve only informal family storytelling -> Evidence: Brief grandparent interviews -> Counterpoint: Academic synthesis fails in Spanish -> Conclusion: Keep Spanish outside school.",
      ],
      correct: 1,
      hint: "Follow the signposts sequentially: 'tesis clara' (1), 'En primer lugar' (2), 'Algunos escépticos objetan' (3), 'Sin embargo' (4), and 'Por consiguiente' (5).",
    },
    practice: {
      prompt:
        "In Segment 4 of Dra. Luna's talk, what exact logical role does the phrase 'Sin embargo, las pruebas estandarizadas del mismo estudio revelaron...' perform?",
      choices: [
        "It directly refutes the skeptics' time-loss objection from Segment 3 using empirical study results.",
        "It abandons her opening thesis and concedes that heritage-language instruction lowers test scores.",
        "It introduces an unrelated personal anecdote about studying abroad in Mexico City.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish lecture signpost phrase to the argument-outline section it signals.",
      pairs: [
        ["'El propósito central de esta charla es demostrar la tesis'", "Main thesis statement"],
        ["'Los datos recopilados durante cuatro años evidencian ganancias'", "Empirical supporting evidence"],
        ["'Cabe reconocer una crítica frecuente planteada por escépticos'", "Acknowledged counterargument"],
        ["'Por consiguiente, resulta indispensable ampliar programas duales'", "Warranted concluding recommendation"],
      ],
    },
    check: {
      prompt:
        "You outline a Spanish university podcast from Santiago, Chile arguing for kelp-forest restoration along the Pacific coast: (A) Coastal kelp captures carbon and shelters artisanal fisheries; (B) Overharvesting for industrial alginates shrank kelp beds by 30 % in two regions; (C) Critics argue seasonal bans hurt harvesters immediately; (D) Cooperative rotational zones raised both kelp biomass and fisher income over three years; (E) Therefore, regional regulators should scale rotational co-management. Which item serves as the rebuttal evidence answering the critics?",
      choices: [
        "Item (B), explaining how industrial overharvesting reduced kelp beds by 30 % across two coastal regions",
        "Item (C), stating critics' warning that seasonal harvesting bans reduce fisher earnings right away",
        "Item (D), showing rotational cooperative zones raised both kelp biomass and fisher income in three years",
      ],
      correct: 2,
    },
    reteach:
      "When outlining a long Spanish podcast or lecture (with captions and pause/replay), divide your notebook into four stacked boxes before pressing play: Box 1 CLAIM ('¿Qué quiere probar?' — watch for 'sostengo', 'tesis'); Box 2 EVIDENCE ('¿Qué datos o ejemplos da?' — watch for 'en primer lugar', 'un estudio', 'además'); Box 3 COUNTERPOINT + ANSWER ('¿Qué objeción anticipa y cómo responde?' — watch for 'algunos dicen... sin embargo'); Box 4 CONCLUSION ('¿Qué propone al final?' — watch for 'por consiguiente', 'en suma'). Filling those four boxes recovers the speaker's exact logic without writing down every word.",
    transfer: {
      setting: "College-prep Spanish lecture notes",
      prompt:
        "A guest historian from Madrid lectures on early Spanish women printers of the 1600s: she states her thesis that widows managed vital publishing houses despite legal hurdles, cites notarized Madrid colophons bearing women's names, counters the assumption that they were passive figureheads by pointing to their surviving type-foundry contracts, and concludes that archival catalogs must index female printers explicitly. Which outline captures the talk's logic cleanly?",
      choices: [
        "Thesis: Early female printers were unverified legends -> Evidence: No signed colophons survived -> Conclusion: Restrict archival indexes strictly to male masters.",
        "Thesis: 17th-century Spanish widows actively directed major presses -> Evidence: Signed colophons and foundry contracts -> Conclusion: Index women printers in catalogs.",
        "Thesis: Cast-metal type foundries began exclusively in Madrid -> Evidence: Modern online library scans -> Conclusion: Replace printed historical catalogs with podcasts.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Listen with captions to this Spanish podcast excerpt from Bogotá on urban wetlands ('humedales'): 'Defiendo que restaurar los humedales urbanos es la inversión más eficaz contra las inundaciones en Bogotá. Primero, mediciones hidráulicas indican que el humedal Juan Amarillo retiene millones de litros durante lluvias extremas. Aunque algunos constructores argumentan que esos terrenos deberían urbanizarse para aliviar el déficit habitacional, los costos de reparar barrios inundados triplican en diez años el valor de la conservación. En suma, proteger y conectar los humedales ahorra recursos públicos y protege vidas.' Which structured outline accurately recovers the argument's logic?",
      choices: [
        "Claim: Developers should pave Juan Amarillo to ease housing shortages -> Evidence: Conservation costs tripled in ten years -> Conclusion: Drain urban lagoons before rainy seasons.",
        "Claim: Bogotá rarely experiences extreme rainstorms -> Evidence: Hydraulic sensors failed during winter storms -> Counterpoint: None -> Conclusion: Expand suburban highways near rivers.",
        "Claim: Restoring wetlands is Bogotá's best flood defense -> Evidence: Juan Amarillo storm retention -> Rebuttal: 10-year flood repairs triple conservation cost -> Conclusion: Protect wetlands.",
      ],
      correct: 2,
      rubric: {
        what: "outlined the logical progression of an extended Spanish lecture or podcast by identifying its thesis, supporting evidence, addressed counterpoint, and conclusion",
        notYet:
          "Lists scattered vocabulary details from the talk without distinguishing the main claim, evidence, counterargument, and concluding takeaway.",
        partly:
          "Identifies the speaker's central claim and conclusion accurately, then sorts the supporting evidence and counterargument rebuttal with guidance.",
        yes: "Produces a clear, accurate logical outline of an extended Spanish talk capturing thesis, attributed evidence, answered objection, and warranted conclusion.",
      },
    },
  },

  "aivo.world-languages.12.perform-creative-work": {
    materials:
      "annotated Spanish dramatic monologue & poem scripts, Multimodal Delivery Cue Board (pacing, pause, emphasis, facial/visual/AAC caption timing), and performance rubric",
    stimulus:
      "Annotated Spanish Monologue — 'El último anuncio de la estación' (Original Student Showcase Script):\n(1) 'Durante veinte años anuncié por este micrófono salidas hacia ciudades que solo conocía en mapas doblados.' [Ritmo parejo y sereno — rutina cotidiana]\n(2) '«Pasajeros del expreso del norte, vía cuatro»; repetía cada tarde como un reloj fiel.' [Tono contenido, casi mecánico]\n(3) '[Pausa deliberada de dos segundos; el intérprete levanta la mirada / cambia la tarjeta visual de escena]'\n(4) 'Pero esta noche apago el interruptor del altavoz porque, por primera vez, el boleto sobre el mostrador lleva mi propio nombre.' [Énfasis cálido y firme en «mi propio nombre» — giro de libertad y decisión]",
    teach:
      "Performing an original or adapted creative work in Spanish — a poem, monologue, or digital story — means turning punctuation, emotional turns, and cultural imagery into intentional delivery choices that help an audience feel the shift in mood or perspective. Whether performed through spoken voice, expressive sign language, timed AAC speech output with caption emphasis, or narrated digital storytelling, artistic delivery does not depend on speed or a single accent. Notice how the monologue above builds an even, routine cadence across Lines 1–2, inserts a deliberate stillness at Line 3, and lifts emphasis onto 'mi propio nombre' at Line 4 so the audience unmistakably experiences the speaker's turning point.",
    guided: {
      prompt:
        "Inspect the performance annotations on 'El último anuncio de la estación'. Why is the deliberate pause at Line 3 followed by warmer emphasis on 'mi propio nombre' at Line 4 an effective delivery choice?",
      choices: [
        "It marks the emotional turn from routine duty to personal agency so audiences catch the shift via voice, sign, AAC, or captions.",
        "It pads quiet stage time so the performer can read Lines 1 and 2 rapidly before the auditorium spotlights begin to fade.",
        "It smooths away the contrast between loudspeaker duties and the personal ticket so the full monologue keeps one even tone.",
      ],
      correct: 0,
      hint: "Compare the mood note beside Lines 1–2 ('rutina cotidiana') with the note beside Line 4 ('giro de libertad y decisión') and see what Line 3 bridges.",
    },
    practice: {
      prompt:
        "A student is performing a bilingual digital story based on a Spanish poem that shifts halfway from nostalgic grief ('la casa vacía guarda ecos') to resilient hope ('pero en el patio ya brota el limonero'). Which multimodal delivery pairing best highlights that shift without relying solely on volume?",
      choices: [
        "Read every stanza in one flat monotone cadence while holding a single static black title slide across the whole recording.",
        "Layer loud dance percussion beneath the opening stanza of grief so listeners focus on steady beats over the Spanish lyrics.",
        "Use calm pacing and muted slides for grief, pause cleanly before 'pero', and brighten cadence or visuals on 'ya brota el limonero'.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each deliberate creative-performance choice in Spanish to the interpretive effect it communicates to an audience.",
      pairs: [
        ["Inserting a brief stillness before the conjunction 'Pero'", "Signals a decisive turn in mood or perspective"],
        ["Articulating quoted dialogue differently from narrator lines", "Helps the audience track speaker shift clearly"],
        ["Emphasizing an accented keyword ('jamás', 'volverá') cleanly", "Centers the emotional weight of a poetic line"],
        ["Syncing visual/caption cue or AAC pause with a stanza break", "Makes narrative rhythm accessible across performance modalities"],
      ],
    },
    check: {
      prompt:
        "During rehearsal for a Spanish poetry showcase, a peer using an AAC speech device and synchronized slides wants the audience to catch the humorous ironic twist in the final line of a satirical sonnet. Which rehearsal adjustment best elevates expressive delivery?",
      choices: [
        "Remove the punctuation pause before the punchline so the AAC device runs all fourteen lines into one unbroken stream.",
        "Insert a short beat before the closing twist, pair a subtle visual cue on the slide, and verify accurate Spanish word pronunciation settings on the final key phrase.",
        "Switch the sonnet into an unlabeled English summary slide because expressive timing is impossible with AAC or digital storytelling.",
      ],
      correct: 1,
    },
    reteach:
      "Before performing any Spanish poem, monologue, or digital story (via voice, sign, AAC, or multimedia narration), mark just three performance cues directly on your script: (1) Mood 1 (Opening atmosphere — steady, playful, tense, or reflective?); (2) The Pivot Mark (Draw a slash `//` where perspective or emotion turns, often near 'pero', 'sin embargo', or a time jump, and hold a calm beat there); (3) Anchor Words (Underline 2–3 high-meaning Spanish words to highlight clearly through inflection, sign intensity, or caption emphasis). Intentional contrast makes a short creative performance unforgettable.",
    transfer: {
      setting: "Community cultural showcase night",
      prompt:
        "You adapt a short Spanish folktale from Oaxaca for a live youth showcase with two contrasting characters: a boastful coyote and a calm, clever rabbit. How should your delivery differentiate the two perspectives clearly for the audience?",
      choices: [
        "Use lively, sweeping gestures or bold rhythm for the boastful coyote, then shift to calm pauses and crisp clarity for the rabbit.",
        "Deliver both animal characters with identical flat pacing while looking strictly downward to keep stage movement minimal.",
        "Skip all spoken or signed character dialogue and recite only the publication history of the Oaxaca folktale collection.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review this closing couplet from an original Spanish dramatic monologue about returning to a childhood neighborhood: 'Busqué la tienda azul donde comprábamos pan de dulce; [Pausa] ahora hay cristal y acero, pero el olor a canela todavía dobla la esquina.' Which performance plan uses delivery choices purposefully to shape the scene?",
      choices: [
        "Deliver the entire couplet in one unbroken brisk rush without pausing at the semicolon or highlighting any sensory contrast.",
        "Open wistfully on 'tienda azul', pause at the semicolon for 'cristal y acero', and warm delivery on 'el olor a canela' to land memory.",
        "Use a mocking comedic delivery on 'pan de dulce' and drop tone abruptly before 'esquina' so the closing image trails off flatly.",
      ],
      correct: 1,
      rubric: {
        what: "applied intentional pacing, pause, emphasis, and multimodal framing choices to communicate mood and perspective shifts in a Spanish creative performance",
        notYet:
          "Delivers every line with uniform flat pacing without marking emotional turns, speaker shifts, or key imagery.",
        partly:
          "Varies pacing or emphasis in one section of the Spanish piece, then refines the transition pause at the main mood shift after rehearsal feedback.",
        yes: "Uses deliberate pacing, clear pauses, accurate Spanish phrasing, and expressive cues (via voice, sign, AAC, or digital storytelling) to make mood and perspective shifts unmistakable.",
      },
    },
  },

  "aivo.world-languages.12.plan-lifelong-use": {
    materials:
      "post-graduation Spanish Maintenance Blueprint, Input-Interaction-Community matrix, and regional/digital Spanish resource directory",
    stimulus:
      "Post-Graduation Spanish Maintenance Plans — Comparing Two Senior Profiles:\n• Vague Wish Plan (Draft A): 'Después de graduarme quiero mantener mi español fluido. Algún día viajaré a Sudamérica y trataré de hablar español cuando pueda.'\n• Concrete Sustainable Plan (Draft B — Senior entering nursing school in Phoenix, Arizona):\n  - Weekly Input (Media): Listen to two episodes of Radio Ambulante or Salud al Día during bus commutes with Spanish transcripts when needed.\n  - Weekly Interaction (Community/Work): Volunteer two hours every Saturday at the neighborhood bilingual intake desk using spoken Spanish and medical-term flashcards (or AAC/chat support).\n  - Personal Interest Anchor: Follow two Latin American culinary and hiking creators on social media and post one brief Spanish comment weekly.\n  - Quarterly Check-In: Review workplace bilingual vocabulary log and add 15 authentic patient-care phrases.",
    teach:
      "Language growth does not stop at high-school graduation, yet it fades quickly when left to vague good intentions like 'I'll travel someday.' A realistic lifelong Spanish plan aligns three practical pillars with your actual post-graduation life: (1) Sustainable Input — Spanish podcasts, news, sports, music, or books tied to hobbies you already enjoy; (2) Active Interaction — regular low-barrier use with local Spanish-speaking communities, campus conversation tables, bilingual workplaces, or online pen-pals/AAC/chat groups; and (3) Concrete Cadence — specific weekly anchors tied to your real schedule and location. Designing around your genuine interests turns Spanish maintenance from homework into daily life.",
    guided: {
      prompt:
        "Compare Draft A and Draft B for maintaining Spanish after high school. Why is Draft B far more likely to sustain long-term language use?",
      choices: [
        "Draft B guarantees certified native fluency within two weeks without requiring regular listening practice or community contact.",
        "Draft B depends on relocating permanently to South America immediately after graduation to preserve Spanish vocabulary.",
        "Draft B builds specific weekly Spanish listening, local volunteering, and interest-driven media into the graduate's real Phoenix routine.",
      ],
      correct: 2,
      hint: "Compare Draft A's open-ended wish ('algún día') against Draft B's concrete weekly habits tied to Phoenix, commutes, and nursing.",
    },
    practice: {
      prompt:
        "A graduating senior is moving to a small rural town with few local Spanish events to study mechanical engineering online. Which lifelong Spanish plan fits their real setting and interests best?",
      choices: [
        "Give up Spanish until retirement because meaningful practice is impossible outside major coastal metropolitan areas.",
        "Subscribe to Spanish-language engineering podcasts and repair channels, join a weekly virtual language-exchange conversation group, and maintain a bilingual technical glossary.",
        "Re-read the exact same Grade 9 textbook chapter once every December without interacting with contemporary Spanish media or speakers.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each post-graduation Spanish habit to the lifelong-learning pillar it strengthens.",
      pairs: [
        ["Listening to 'Radio Ambulante' during morning commutes", "Regular authentic comprehension input"],
        ["Volunteering weekly at a bilingual community food pantry", "Real-world community interaction"],
        ["Joining a university 'mesa de conversación' or bilingual Discord server", "Sustained peer conversation practice"],
        ["Building a job-specific Spanish phrase deck for healthcare or hospitality", "Career-aligned vocabulary growth"],
      ],
    },
    check: {
      prompt:
        "A senior writes a post-graduation Spanish plan consisting solely of: 'Voy a ver series en español con subtítulos en inglés tres horas diarias durante las vacaciones de verano.' What crucial adjustment makes this plan sustainable and balanced year-round?",
      choices: [
        "Set a realistic year-round weekly cadence, shift toward Spanish captions, and add active interaction like partner messaging or volunteering.",
        "Expand summer television viewing to eight hours daily and drop all Spanish listening or reading once college classes begin in September.",
        "Replace Spanish television series with wordless instrumental playlists so the schedule requires zero reading or comprehension effort.",
      ],
      correct: 0,
    },
    reteach:
      "Build your personal post-graduation Spanish plan with the 3-Fit Test: (1) Place Fit — what exists where you will actually live (local libraries, bilingual volunteer clinics, campus clubs, or virtual exchanges if your area is small)? (2) Interest Fit — what do you already love doing in English (soccer, gaming, cooking, coding, nursing, literature) that you can follow partly in Spanish? (3) Balance Fit — pair one receptive habit (podcast, newsletter, audiobook) with one expressive/interactive habit (conversation table, bilingual coworker chats, community volunteering, typed/AAC exchange). Realistic small habits beat giant abandoned promises every time.",
    transfer: {
      setting: "Senior transition portfolio review",
      prompt:
        "A senior heading into a culinary apprenticeship in San Diego wants a concrete Spanish plan that honors both workplace goals and accessible self-paced habits. Which blueprint best meets the 3-Fit Test?",
      choices: [
        "Promise to memorize an entire 900-page Spanish-English dictionary before the apprenticeship begins without speaking to anyone.",
        "Wait five years until opening a restaurant and then hire an outside translator for every Spanish recipe or supplier invoice.",
        "Read one Mexican or Peruvian culinary blog weekly, practice kitchen-prep phrases daily with willing Spanish-speaking coworkers, and attend one monthly neighborhood food festival.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which post-graduation Spanish maintenance plan demonstrates realistic scheduling, balanced input and interaction, and authentic alignment with the graduate's location and interests?",
      choices: [
        "Future Austin graphic designer: read two Spanish design newsletters weekly, join a biweekly library conversation circle (voice, notes, or AAC), and co-create bilingual nonprofit flyers.",
        "Future Austin graphic designer: hope to visit Madrid sometime within the next decade while keeping old high-school Spanish grammar worksheets stored neatly inside a bedroom binder.",
        "Future Austin graphic designer: switch every desktop design app into classical Latin overnight without reading Spanish media, chatting with peers, or connecting with local organizations.",
      ],
      correct: 0,
      rubric: {
        what: "designed a concrete, sustainable post-graduation plan for ongoing Spanish use tailored to personal interests, location, and balanced input/interaction",
        notYet:
          "Offers only vague wishes ('travel someday') without concrete routines, realistic pacing, or connection to actual post-graduation settings.",
        partly:
          "Names one enjoyable Spanish media habit or local option, then adds a balanced interactive habit and realistic weekly cadence with guidance.",
        yes: "Constructs a practical, self-sustaining Spanish maintenance plan aligning realistic weekly input, community or peer interaction, and career/personal interests.",
      },
    },
  },

  "aivo.world-languages.12.polish-extended-piece": {
    materials:
      "three-pass Spanish editorial checklist (Accuracy / Cohesion / Register), subjunctive & transition reference sheet, and annotated senior essay drafts",
    stimulus:
      "Senior Spanish Opinion Draft — '¿Debe incluirse un proyecto cívico en el último año escolar?'\n• Paragraph 1 (Excerpt): 'En mi opinión, es fundamental que todas las escuelas secundarias ofrecen un proyecto de servicio comunitario bien estructurado antes de la graduación.'\n• Transition into Paragraph 2: '[Sin conector] Varios estudiantes tienen empleos vespertinos o cuidan a hermanos pequeños; por eso el programa debe permitir horarios flexibles durante la jornada escolar.'\n• Closing Sentence (addressed to the District School Board): 'En definitiva, este plan está súper chido para todos los chavos y les va a encantar a los profes si le echan ganas.'",
    teach:
      "Polishing an extended Spanish essay or report requires three distinct revision passes rather than a single spellcheck: (1) Grammatical Accuracy — catch subtle high-school errors such as indicative 'ofrecen' after an impersonal value trigger ('es fundamental que...'), which mandates present subjunctive 'ofrezcan'; (2) Discourse Cohesion — repair abrupt logical jumps between paragraphs with purposeful connectors ('No obstante', 'Conviene considerar, sin embargo, que...'); and (3) Audience-Appropriate Register — eliminate informal slang ('súper chido', 'chavos', 'profes', 'echan ganas') that clashes sharply with a formal proposal to a district school board. Running all three passes transforms a promising rough draft into persuasive academic Spanish.",
    guided: {
      prompt:
        "Audit the three flagged issues in the senior Spanish civic-project draft. Which revision set resolves accuracy, cohesion, and register together?",
      choices: [
        "Keep 'ofrecen' in indicative mood, drop Paragraph 2 to avoid writing a transition, and keep 'súper chido' to sound enthusiastic to board members.",
        "Swap 'escuelas' for 'colegio' without changing verb mood, add 'Primero' before Paragraph 2, and capitalize 'CHIDOS' to signal formal emphasis.",
        "Change 'ofrecen' to 'ofrezcan', open Paragraph 2 with 'No obstante, conviene reconocer que', and rewrite the closing in formal civic Spanish.",
      ],
      correct: 2,
      hint: "Check all three layers: subjunctive after 'es fundamental que', a contrast connector introducing working students' constraints, and formal vocabulary for the school board.",
    },
    practice: {
      prompt:
        "You are editing a formal Spanish literary-analysis essay and notice this sentence: 'Aunque la autora nació en Montevideo, por lo tanto sus cuentos exploran la memoria portuaria y ella fue para trabajar en una editorial.' Which revision fixes both the logical connector clash and the 'por/para' usage cleanly?",
      choices: [
        "Replace 'Aunque' with 'Porque' while keeping 'por lo tanto' beside it so the sentence stacks two cause connectors consecutively.",
        "Remove the clashing 'por lo tanto' and clarify syntax: 'Nacida en Montevideo, la autora explora la memoria portuaria y viajó para trabajar en una editorial.'",
        "Change 'sus cuentos' to singular 'su cuento' and substitute informal slang 'chambear' for 'trabajar' to give the academic essay variety.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each editorial revision made to an extended Spanish essay to the revision pass it addresses.",
      pairs: [
        ["Fixing 'Dudo que el plan funciona' to 'Dudo que el plan funcione'", "Grammatical accuracy (subjunctive mood)"],
        ["Adding 'Por el contrario' between a pro-claim and a counterexample", "Discourse cohesion across paragraphs"],
        ["Replacing 'está padrísimo' with 'representa una alternativa viable'", "Audience-appropriate formal register"],
        ["Correcting 'la problema público' to 'el problema público'", "Grammatical accuracy (noun gender agreement)"],
      ],
    },
    check: {
      prompt:
        "Read this body paragraph from a formal Spanish proposal to a city transit board: 'El carril exclusivo reduciría el tiempo de viaje en dieciocho minutos. Los comerciantes necesitan zonas de descarga cercanas. La gente no va a andar batallando con cajas pesadas.' Which single revision improves cohesion and register simultaneously?",
      choices: [
        "El carril exclusivo reduciría el tiempo de viaje en dieciocho minutos. Los comerciantes necesitan zonas cercanas. ¡Nadie quiere batallar con cajas pesadas!",
        "El carril exclusivo reduciría el viaje dieciocho minutos; y además; y luego; los comerciantes llevan cajas pesadas todos los días.",
        "El carril exclusivo reduciría el tiempo de viaje en dieciocho minutos; sin embargo, será indispensable habilitar zonas de carga cercanas para evitar dificultades logísticas a los comerciantes.",
      ],
      correct: 2,
    },
    reteach:
      "Treat editing an extended Spanish text like inspecting a building in three separate walk-throughs: Pass 1 (Grammar Frame) — scan every 'que' trigger ('es importante que', 'dudo que', 'para que') for subjunctive verbs, check gender/number agreement on irregular nouns ('el problema', 'el sistema', 'la mano'), and verify 'ser/estar' and 'por/para'. Pass 2 (Idea Bridges) — read only the last sentence of each paragraph and the first sentence of the next; if the reader feels a jolt, add 'No obstante', 'Asimismo', or 'En consecuencia'. Pass 3 (Reader Mirror) — highlight any slang, contractions, or casual fillers that do not match the intended recipient and elevate them cleanly.",
    transfer: {
      setting: "Bilingual scholarship personal essay",
      prompt:
        "You polish a senior Spanish scholarship essay addressed to a university foundation and spot this passage: 'Quiero que el comité comprende mi vocación por la enfermería. Trabajé en la clínica comunitaria el verano entero. Bueno, en fin, me late muchísimo ayudar a la comunidad.' Which polished revision passes all three checks?",
      choices: [
        "Espero que el comité comprenda mi vocación por la enfermería; además, mi experiencia en la clínica comunitaria reafirmó mi compromiso con las familias locales.",
        "Quiero que el comité comprende mi vocación por la enfermería; bueno, trabajé en la clínica el verano entero y la verdad me late un montón ayudar.",
        "El comité comprendió mi vocación por la enfermería; por lo tanto, decidí dejar de colaborar en la clínica comunitaria durante el verano pasado.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect this draft excerpt from a formal Spanish policy report on school library funding: 'Es urgente que el distrito asigna fondos para libros bilingües. Muchos estudiantes de primer año leen con mayor soltura en español. O sea, no es justo dejarlos tirados sin lecturas buenas.' Which edited version repairs the grammar error, adds smooth cohesion, and aligns register for district leaders?",
      choices: [
        "Es urgente que el distrito asigna fondos para libros bilingües, o sea, muchos estudiantes leen mejor en español y no resulta justo dejarlos tirados sin lecturas.",
        "Es urgente que el distrito asigne fondos para acervos bilingües, dado que muchos estudiantes de primer año leen mejor en español y necesitan textos académicos sólidos.",
        "El distrito asignó suficientes libros bilingües el ciclo escolar pasado; sin embargo, a los estudiantes de primer año ya no les interesa consultar lecturas en la biblioteca.",
      ],
      correct: 1,
      rubric: {
        what: "edited an extended Spanish draft systematically for grammatical accuracy (subjunctive/agreement), cohesive transitions, and audience-appropriate register",
        notYet:
          "Fixes only isolated typos while leaving subjunctive errors, abrupt paragraph jumps, or informal slang unedited in a formal text.",
        partly:
          "Repairs clear grammatical or register mismatches accurately, then strengthens cross-paragraph cohesion with an appropriate Spanish connector when prompted.",
        yes: "Applies accurate grammar repairs, smooth logical connectors, and consistent audience-aligned register across an extended Spanish text.",
      },
    },
  },

  "aivo.world-languages.12.publication-ready-text": {
    materials:
      "Spanish pre-press proofreading checklist (RAE orthography, uppercase tildes, guillemets/punctuation, layout hierarchy), paired formal & creative print proofs",
    stimulus:
      "Pre-Publication Proofing Sheet — High-School Bilingual Literary & Civic Journal ('Horizonte')\n• Piece A (Formal Editorial Notice — Draft Proof):\n  Headline: 'CONVOCATORIA PUBLICA: CRONICA Y ENSAYO — NOVIEMBRE 14, 2026'\n  Body: '¿Te gustaría publicar un ensayo en nuestra edicion anual?. Envia tu texto antes del viernes a las 17:00 h. El comite evaluara originalidad y claridad.'\n• Piece B (Creative Visual Poem — 'Lluvia en el zócalo' — Draft Proof):\n  Centered calligraphic display font drops the diéresis in 'paragüero' ('paraguero'), omits opening '¡' before 'Qué música en los techos!', and places pale yellow text over a light cream background.",
    teach:
      "Preparing publication-ready Spanish text across formal and creative formats requires combining strict orthographic fidelity with thoughtful visual design suited to each genre. In Piece A (formal editorial notice), publication standards require acute accents on uppercase headings ('PÚBLICA', 'CRÓNICA'), standard Spanish date order ('14 de noviembre de 2026'), eliminating the incorrect period after a closing question mark ('¿... anual?' never '?.'), and restoring every body accent ('edición', 'Envía', 'comité', 'evaluará'). In Piece B (creative visual poem), expressive layout may use centered verse and decorative fonts, yet publication readiness still demands intact Spanish diacritics ('paragüero', '¡Qué...!') and accessible color contrast so readers can savor the craft.",
    guided: {
      prompt:
        "Proofread Piece A (Formal Editorial Notice) on the pre-publication sheet. Which correction set prepares Piece A cleanly for formal Spanish print publication?",
      choices: [
        "Restore uppercase accents ('PÚBLICA', 'CRÓNICA'), format the date as '14 de noviembre de 2026', remove the period after '?', and add missing accents ('edición', 'Envía', 'comité', 'evaluará').",
        "Remove the opening '¿' so the punctuation matches English newsletters, keep 'NOVIEMBRE 14, 2026', and leave all uppercase headings unaccented.",
        "Convert the formal notice into centered neon cursive script and remove the submission deadline so the page looks more artistic.",
      ],
      correct: 0,
      hint: "Audit every single line of Piece A: all-caps headline accents, Spanish date formatting, double punctuation '?.', and four missing accents in the body.",
    },
    practice: {
      prompt:
        "Now inspect Piece B (the creative visual poem 'Lluvia en el zócalo'). Which set of revisions preserves creative visual artistry while making the poem genuinely publication-ready in Spanish?",
      choices: [
        "Convert the poem into a numbered business memorandum with bulleted dates and delete the imagery of umbrellas and rooftops.",
        "Preserve the low-contrast yellow-on-cream color palette and drop '¡' and 'ü' so the display font looks minimalist.",
        "Restore 'ü' in 'paragüero' and opening '¡' before 'Qué', and switch to dark ink on cream while keeping expressive spacing.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish pre-publication rule to the concrete proofreading catch it resolves.",
      pairs: [
        ["Spanish uppercase letters retain full orthographic accents", "Fixing 'CRONICA PUBLICA' to 'CRÓNICA PÚBLICA'"],
        ["Closing '?' or '!' never takes an extra period afterward", "Fixing '¿Publicarás este año?.' to '¿Publicarás este año?'"],
        ["Spanish dates follow 'day + de + lowercase month + de + year'", "Fixing 'Noviembre 14, 2026' to '14 de noviembre de 2026'"],
        ["Diéresis ('ü') is mandatory when 'u' is pronounced in 'gue/gui'", "Fixing 'paraguero / bilingue' to 'paragüero / bilingüe'"],
      ],
    },
    check: {
      prompt:
        "While finalizing two Spanish pages for a school anthology — a formal contributor biography and an experimental concrete poem — a co-editor notices that the formal bio capitalizes Spanish days and months ('Lunes, Octubre') and uses English-style closing punctuation inside guillemets ('«la memoria viva.»'). Which RAE-aligned Spanish publication edits fix both issues?",
      choices: [
        "Lowercase days and months ('lunes', 'octubre') unless starting a sentence, and place the closing period outside the guillemets ('«la memoria viva».').",
        "Capitalize every noun in the biography and remove all quotation marks from both formal and creative texts.",
        "Keep 'Lunes, Octubre' capitalized because formal Spanish titles capitalize calendar words, and add a second period inside the quote.",
      ],
      correct: 0,
    },
    reteach:
      "Run the Two-Genre Spanish Pre-Press Check before publishing any formal or creative text: (1) Orthographic Sweep — check all-caps titles for tildes ('ÍNDICE', 'ÉTICA'), verify 'ñ' and 'ü' ('bilingüe', 'antigüedad'), lowercase Spanish months/days/nationalities ('octubre', 'jueves', 'colombiano'), and remove stray periods after '?' or '!'; (2) Genre Layout Fit — formal notices need crisp hierarchy, aligned margins, and standard date format ('14 de noviembre de 2026'), whereas creative poetry/broadsides can use expressive spacing and display typography as long as diacritics stay attached and contrast remains legible.",
    transfer: {
      setting: "Bilingual digital zine launch",
      prompt:
        "Before publishing a digital zine featuring both a formal Spanish museum press release and a lyric poem, you spot these two issues: the press release says 'Inauguración: Mayo 3, 2027 en la Galería Bilingue' and the poem's decorative font clips the accent off 'corazón' at the top edge of the banner. Which final pre-press fix handles both?",
      choices: [
        "Leave 'Mayo 3' unchanged to appeal to international readers and shrink the poem's font to 6-point text so accents disappear evenly.",
        "Revise the release to '3 de mayo de 2027 en la Galería Bilingüe' and adjust banner padding/line-height so the acute accent on 'corazón' renders cleanly.",
        "Convert the press release into rhyming stanzas and remove the accent from 'corazón' so the title sits flush against the top frame.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pair of final Spanish proofs meets publication-ready standards across both a formal civic announcement and a creative literary broadside?",
      choices: [
        "Formal: 'AVISO PUBLICO: REUNION EL MARZO 8, 2027. ¿Asistiras?.' / Creative: 'Que facil suena el viento en la antiguedad del rio' (light gray text on white).",
        "Formal: 'aviso publico reunion 8 de Marzo' / Creative: '¡QUÉ FÁCIL SUENA EL VIENTO!' (all caps with missing accents on remaining lines and overlapping borders).",
        "Formal: 'AVISO PÚBLICO: REUNIÓN EL 8 DE MARZO DE 2027. ¿Asistirá nuestra comunidad?' / Creative: '¡Qué suave respira la antigüedad del río!' (clean margins, intact diacritics '¡, é, ü, í', and legible contrast).",
      ],
      correct: 2,
      rubric: {
        what: "prepared publication-ready Spanish texts across formal and creative formats with accurate orthography, punctuation, diacritics, and purpose-fit layout",
        notYet:
          "Leaves missing uppercase accents, English calendar/punctuation conventions, or unreadable stylized fonts uncorrected in final proofs.",
        partly:
          "Corrects most body-text accents accurately, then repairs uppercase diacritics, Spanish date/punctuation formatting, or contrast issues on a second check.",
        yes: "Delivers clean, publication-ready formal and creative Spanish proofs with accurate RAE orthography, intact diacritics, proper punctuation, and accessible genre-appropriate layout.",
      },
    },
  },

  "aivo.world-languages.12.synthesize-multiple-sources": {
    materials:
      "three-source Spanish research dossier, Convergence-vs-Divergence Synthesis Matrix, and academic conclusion stems",
    stimulus:
      "Three-Source Spanish Research Dossier — Research Question: '¿Cómo está transformando el teletrabajo a los pueblos rurales de España?'\n• Source 1 (Instituto Nacional de Estadística, Informe Rural 2025): La instalación de fibra óptica alcanzó el 86 % de los municipios pequeños en Soria y Teruel, acompañada de un aumento del 18 % en nuevos residentes empadronados que trabajan a distancia.\n• Source 2 (Asociación de Maestros Rurales, Boletín 2025): Gracias a la llegada de familias teletrabajadoras, tres escuelas rurales que afrontaban cierre por baja matrícula lograron abrir nuevas aulas y contratar profesorado adicional.\n• Source 3 (Cooperativa de Vivienda Rural, Informe 2025): En los pueblos más atractivos para teletrabajadores con salarios urbanos, el alquiler de viviendas rehabilitadas subió un 34 % en dos años, dificultando que jóvenes agricultores y ganaderos locales se emancipen en su propio municipio.",
    teach:
      "Synthesizing multiple authentic Spanish sources goes far beyond summarizing Source 1, then Source 2, then Source 3 in separate boxes — it means putting the sources into conversation to answer one research question with nuance. Across this Spanish rural-telework dossier, Sources 1 and 2 converge on clear revitalization gains: broadband reached 86 %, remote-worker registration rose 18 %, and three threatened village schools reopened classrooms. Yet Source 3 introduces an essential divergence and economic tension: urban-level remote salaries pushed local rents up 34 %, pricing out young rural agricultural workers. A mature synthesis weighs both agreement and divergence to reach a balanced, evidence-backed conclusion.",
    guided: {
      prompt:
        "Synthesize Sources 1, 2, and 3 to answer the research question about remote work in rural Spain. Which conclusion accurately captures both where the sources agree and where their findings diverge?",
      choices: [
        "All three Spanish sources conclude that remote work failed to expand fiber internet or attract new households to Soria and Teruel.",
        "Sources 1 and 2 show broadband (86 %) and remote families reviving schools, while Source 3 flags a 34 % rent spike squeezing local youth.",
        "Source 3 directly refutes Sources 1 and 2, proving that village primary schools closed right after fiber-optic lines were installed.",
      ],
      correct: 1,
      hint: "Pair the positive demographic and school evidence in Sources 1–2 against the housing-affordability warning in Source 3.",
    },
    practice: {
      prompt:
        "Which Spanish synthesis sentence smoothly integrates two sources from the dossier in a single analytical claim rather than listing summaries separately?",
      choices: [
        "Mientras el Informe Rural y los maestros muestran escuelas revitalizadas, la Cooperativa advierte un alza del 34 % en rentas locales.",
        "La Fuente 1 describe la instalación de fibra óptica rural. La Fuente 2 describe maestros. La Fuente 3 describe alquileres y agricultores.",
        "Todos los informes coinciden en que encarecer los alquileres rurales un 34 % constituye la vía ideal para financiar escuelas en Teruel.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish synthesis connector to the analytical relationship it builds across multiple sources.",
      pairs: [
        ["'Tanto la Fuente 1 como la Fuente 2 coinciden en el dato'", "Highlights convergence / corroboration between two sources"],
        ["'En contraste con ese panorama, el tercer informe advierte riesgos'", "Introduces divergence or an unaddressed trade-off"],
        ["'Al cruzar los datos demográficos con los precios de vivienda'", "Integrates separate datasets into one holistic reading"],
        ["'En conjunto, las fuentes permiten concluir un balance matizado'", "Formulates a qualified, balanced synthesis conclusion"],
      ],
    },
    check: {
      prompt:
        "You synthesize three Spanish sources answering '¿Son eficaces los autobuses eléctricos en ciudades andinas de gran altitud?': Source A (Universidad de Quito) reports a 62 % drop in local street-level particulate pollution; Source B (Operadora de Transporte de La Paz) confirms quiet operation and lower brake wear on steep hills via regenerative braking; Source C (Consorcio Energético Andino) warns battery range drops 22 % on steep winter climbs without mid-route fast chargers. Which synthesis statement handles all three sources accurately?",
      choices: [
        "All three sources urge Quito and La Paz to drop electric buses because regenerative braking damages steep paved Andean avenues.",
        "Sources A and B show strong air-quality and hillside-braking gains, while Source C flags a 22 % cold-climb range drop needing chargers.",
        "Source A and Source C contradict one another directly over whether street-level particulate emissions exist in high-altitude cities.",
      ],
      correct: 1,
    },
    reteach:
      "Use the Converge-Diverge-Conclude frame whenever synthesizing three or more Spanish research sources: (1) Converge — ask 'Which two sources back up the same pattern?' and link them with 'Tanto [A] como [B] confirman...'; (2) Diverge — ask 'Which source adds a complication, limit, or contrasting local impact?' and introduce it with 'No obstante / En contraste, [C] advierte...'; (3) Conclude — write one nuanced answer to the research question that accounts for every source without erasing inconvenient evidence. True synthesis shows why real-world questions rarely have one-sided answers.",
    transfer: {
      setting: "Senior interdisciplinary capstone defense",
      prompt:
        "Three Spanish sources examine youth sports academies in Rosario, Argentina: (1) Ministry of Health data shows 74 % higher weekly physical activity among club youth; (2) A neighborhood sociologist documents strong cross-class mentorship ties; (3) A teachers' union brief notes that late-evening tournament travel correlates with higher Friday fatigue unless clubs coordinate study hours. Which synthesis answers how clubs affect youth well-being?",
      choices: [
        "The teachers' union proves neighborhood clubs harm youth health and urges schools to replace evening athletics with extra written exams.",
        "Only the Ministry of Health dataset carries valid evidence because national statistics outweigh sociological interviews and educator observations.",
        "Health and sociological sources agree on strong fitness and mentorship gains, while educators warn clubs must coordinate evening schedules.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Synthesize three Spanish sources on bilingual dual-immersion elementary schools in Los Angeles: Source 1 (Distrito Escolar, 2025) reports dual-immersion fifth graders outscore monolingual peers by 9 points in reading comprehension; Source 2 (Encuesta de Familias, 2025) finds 88 % of heritage-Spanish parents feel more included in school governance; Source 3 (Sindicato de Docentes Bilingües, 2025) documents a shortage of credentialed bilingual special-education teachers causing uneven waitlists across neighborhoods. Which research conclusion best synthesizes all three sources?",
      choices: [
        "District and family sources converge on reading gains (+9 points) and caregiver inclusion (88 %), yet union data exposes a bilingual special-education staffing shortage limiting equity.",
        "All three sources recommend freezing dual-immersion enrollment across Los Angeles because heritage-Spanish parents report feeling left out of local school governance meetings.",
        "Source 1 examines fifth-grade reading, Source 2 polls caregiver attitudes, and Source 3 counts staffing gaps, so readers cannot draw any unified conclusion across them.",
      ],
      correct: 0,
      rubric: {
        what: "synthesized multiple authentic Spanish sources to answer one research question while explicitly weighing both corroborating evidence and points of divergence",
        notYet:
          "Summarizes each Spanish source separately or cherry-picks one side while ignoring contradictory or qualifying evidence.",
        partly:
          "Combines findings from two agreeing Spanish sources accurately, then integrates the diverging source into a qualified conclusion when prompted.",
        yes: "Weaves multiple Spanish sources into a cohesive, nuanced research conclusion that clearly identifies convergence, divergence, and evidence-backed implications.",
      },
    },
  },
};
