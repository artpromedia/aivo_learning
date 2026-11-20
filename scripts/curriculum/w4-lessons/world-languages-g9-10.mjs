/**
 * Wave 4 bespoke skill-lesson source for shard `world-languages-g9-10`
 * (30 Grades 9–10 World Languages — Spanish skills: 15 Grade 9 + 15 Grade 10).
 *
 * Compiled by `scripts/curriculum/k12-9-wave4-lesson-packs.mjs` into:
 *   - `world-languages-g9-lessons-fall-2026.ts` (15 Grade 9 skills)
 *   - `world-languages-g10-lessons-fall-2026.ts` (15 Grade 10 skills)
 *
 * Construct honesty (R12): All scored digital checks measure Spanish
 * comprehension, pragmatics, and expression recognition only. They never imply
 * certified language proficiency ratings and honor voice, AAC, sign, typing,
 * word tiles, and switch scan equally without timed pressure.
 */

export const lessons = {
  // =========================================================================
  // GRADE 9 (15 skills)
  // =========================================================================

  "aivo.world-languages.9.cite-crosscurricular-sources": {
    materials:
      "bilingual research-source cards, Spanish citation frames (Según..., De acuerdo con..., El informe de... señala que...), highlighters, and AAC/digital note organizers",
    stimulus:
      "Ficha de consulta (Instituto de Ecología de Xalapa, Veracruz, México — Boletín de Bosques de Niebla, marzo 2025, p. 14): 'Los bosques mesófilos de montaña cubren menos del 1 % del territorio mexicano, pero albergan cerca del 10 % de las especies de plantas del país. La captación de neblina por el follaje aporta hasta una cuarta parte del agua que abastece a las cuencas locales durante la temporada seca.'",
    teach:
      "Reading Spanish sources for biology, history, or environmental science adds regional data you might not find in English textbooks alone. To integrate a Spanish finding responsibly into another class, separate two tasks: first, extract the exact claim and numerical detail without exaggerating it ('menos del 1 % del territorio', 'cerca del 10 % de las especies de plantas'); second, attach an explicit attribution naming the organization, publication, date, and page number. Spanish attribution frames such as 'Según el Boletín de Bosques de Niebla (2025, p. 14)...' or 'De acuerdo con el Instituto de Ecología de Xalapa...' let any reader trace your evidence directly back to the original document.",
    guided: {
      prompt:
        "You are writing a ninth-grade biology brief on watershed ecology using the Xalapa cloud-forest bulletin above. Which entry accurately brings a finding from the Spanish source into your notes with traceable attribution?",
      choices: [
        "Cloud-forest foliage captures mist that supplies up to a quarter of dry-season watershed water (Instituto de Ecología de Xalapa, Boletín de Bosques de Niebla, marzo 2025, p. 14).",
        "Mexican cloud forests cover ten percent of the nation and produce nearly all municipal rainfall year-round (Internet environmental summary, Veracruz).",
        "Mountain fog is the primary water supply across every forest biome in Latin America according to biology websites reviewed this semester.",
      ],
      correct: 0,
      hint: "Check both the exact fraction mentioned for dry-season mist capture ('una cuarta parte') and whether the institution, title, date, and page appear.",
    },
    practice: {
      prompt:
        "A classmate wants to verify your Spanish evidence about plant diversity in Veracruz before adding it to a shared Earth-science slide deck. Which Spanish citation sentence reports the bulletin's data faithfully and identifies where it came from?",
      choices: [
        "En México casi todos los bosques son mesófilos y tienen cien especies de árboles, como dicen muchos blogs ecológicos.",
        "Según el Instituto de Ecología de Xalapa (marzo 2025, p. 14), estos bosques cubren menos del 1 % del país pero reúnen cerca del 10 % de sus especies vegetales.",
        "De acuerdo con un libro escolar de geografía sin fecha, los bosques de niebla de Xalapa protegen solamente el 1 % de las plantas mexicanas.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each excerpt from a bilingual research log to the citation or verification element it supplies.",
      pairs: [
        ["Instituto de Ecología de Xalapa", "Issuing institution or author"],
        ["Boletín de Bosques de Niebla, marzo 2025, p. 14", "Publication title, date, and page"],
        ["albergan cerca del 10 % de las especies de plantas", "Specific claim extracted from the source"],
        ["Según el informe publicado en marzo de 2025", "Attribution frame linking claim to source"],
      ],
    },
    check: {
      prompt:
        "For a world-history report on Andean engineering, you consult a Spanish museum guide: 'Museo Inka del Cusco (2024, p. 9): Los andenes agrícolas regulaban la temperatura del suelo y evitaban la erosión en pendientes pronunciadas.' Which draft footnote preserves both accuracy and traceability?",
      choices: [
        "Inca terraces prevented all earthquakes and kept mountain cities warm every winter (history class discussion notes).",
        "Andean farmers invented stone walls solely for decorative gardens in southern Peru (Cusco travel brochure, undated).",
        "Terraces moderated soil temperature and curbed erosion on steep slopes (Museo Inka del Cusco, 2024, p. 9).",
      ],
      correct: 2,
    },
    reteach:
      "Treat every Spanish cross-curricular fact like a tagged lab specimen with two labels stuck together: Label A holds the exact fact in plain words (keep qualifiers like 'menos del 1 %' or 'hasta una cuarta parte' intact), and Label B holds the trail back to the source (who published it, document title, year, and page or section). When you copy only Label A into a science or history essay, your reader cannot check your evidence; when you pair both labels using 'Según...' or a parenthetical citation, your Spanish research strengthens work across every subject.",
    transfer: {
      setting: "in a civics climate panel",
      prompt:
        "Your civics group researches urban heat islands and reads a Spanish municipal report: 'Ayuntamiento de Sevilla, Plan de Sombras Urbanas, 2024, sección 3: La instalación de toldos textiles y arbolado redujo la temperatura superficial en plazas céntricas hasta 4 °C durante julio.' Which speaking card cites the source cleanly for the panel?",
      choices: [
        "According to Seville's Plan de Sombras Urbanas (2024, section 3), shade canopies and trees lowered plaza surface temperatures by up to 4 °C in July.",
        "Spanish cities solved summer heat permanently by banning pavement in every central plaza, based on an online article I skimmed earlier.",
        "Seville lowered indoor building temperatures by fourteen degrees in winter, according to a European weather forum posted last week.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For an astronomy poster, you read an article from Chile: 'Observatorio Alma, Atacama, Guía Educativa 2025, p. 6: La altitud de 5,000 metros y la baja humedad del llano de Chajnantor permiten captar ondas milimétricas con mínima interferencia atmosférica.' Which summary best integrates and attributes this Spanish source?",
      choices: [
        "Astronomers built telescopes in Chile mostly because mountain roads were inexpensive to pave (South American science webpage).",
        "At 5,000 meters, Chajnantor's dry air reduces atmospheric interference for millimeter-wave astronomy (Observatorio Alma, Guía Educativa 2025, p. 6).",
        "The Atacama desert has fifty telescopes that block rainfall across northern Chile every month (Atacama poster, no page listed).",
      ],
      correct: 1,
      rubric: {
        what: "extracted a verifiable finding from a Spanish cross-curricular source and attached a complete, accurate citation",
        notYet:
          "Summarizes a broad topic loosely or alters key qualifiers while omitting the Spanish publication name, date, or page reference.",
        partly:
          "Transfers an accurate fact from the Spanish text into another subject but leaves out either the issuing body or the specific publication locator.",
        yes: "Accurately preserves qualifiers from the Spanish source and supplies full traceable attribution via typing, voice, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.correct-stereotypes-evidence": {
    materials:
      "paired claim-and-evidence graphic organizers, attributed Spanish community profiles, Spanish hedging frames (en realidad, aunque algunos..., los datos muestran que...), and AAC sentence strips",
    stimulus:
      "Tres testimonios breves de estudiantes de secundaria en México (Revista Juvenil Voces, 2025): 1) Nidia (Monterrey, Nuevo León): 'En mi ciudad hace mucho calor en verano; los fines de semana vamos al Parque Fundidora y comemos carne asada.' 2) Mateo (San Cristóbal de las Casas, Chiapas): 'Aquí las mañanas son frías y con neblina; mi familia habla tsotsil y español, y desayunamos atole caliente.' 3) Valeria (Mérida, Yucatán): 'Vivimos cerca de cenotes y la costa; en casa preparamos cochinita pibil y celebramos con trova yucateca.'",
    teach:
      "Sweeping claims about a country or language community—such as 'Everyone in Mexico lives in a hot desert and eats the exact same food'—collapse millions of lives into one rigid image. In Grade 9 Spanish inquiry, you test stereotypes against attributed accounts from specific places and people. Notice how the three testimonies from Monterrey, San Cristóbal de las Casas, and Mérida show distinct climates, languages (including Indigenous languages like tsotsil alongside Spanish), and regional cuisines. Effective Spanish counter-statements replace absolutes ('todos', 'siempre') with grounded scope words ('en algunas regiones', 'mientras que en Chiapas', 'según testimonios de...') backed by specific evidence.",
    guided: {
      prompt:
        "Someone claims: 'México entero tiene clima desértico y la gente solo habla español.' Based on the three student accounts from Voces (2025), which response challenges that sweeping claim with direct textual evidence?",
      choices: [
        "Mexico is a large country in North America with many tourists who visit beaches and historic plazas each summer.",
        "Mateo in San Cristóbal de las Casas describes cold, misty mornings and notes that his family speaks both Tsotsil and Spanish.",
        "Nidia in Monterrey likes spending weekends outdoors at Parque Fundidora, which proves every Mexican city stays warm all year.",
      ],
      correct: 1,
      hint: "Look for a choice that directly counters both parts of the stereotype (climate and language) using a specific named student's testimony.",
    },
    practice: {
      prompt:
        "Which Spanish sentence uses appropriate scope language and evidence from the three testimonies to revise the claim 'En cada estado de México se come siempre la misma comida tradicional'?",
      choices: [
        "Todas las familias mexicanas prefieren el atole caliente porque el clima nacional es frío durante el año entero.",
        "Ningún joven mexicano come comida tradicional hoy en día porque todos compran solamente comida rápida en centros comerciales.",
        "En realidad, la gastronomía varía por región: por ejemplo, en Monterrey se acostumbra la carne asada, mientras que en Mérida se prepara cochinita pibil.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish statement into whether it makes an unsupported sweeping claim or offers an evidence-based cultural nuance.",
      pairs: [
        ["En toda América Latina la gente baila tango los domingos", "Unsupported sweeping claim"],
        ["Todos los españoles duermen la siesta cada tarde sin excepción", "Unsupported sweeping claim"],
        ["Según encuestas urbanas en Madrid, muchos empleados no hacen siesta entre semana", "Evidence-based nuance"],
        ["En Chiapas conviven el español y lenguas originarias como el tsotsil", "Evidence-based nuance"],
      ],
    },
    check: {
      prompt:
        "A peer repeats a cliché: 'En España nadie trabaja por la tarde porque todos duermen dos horas de siesta.' You check a 2024 Spanish labor survey from Barcelona and Bilbao showing 68 % of urban workers never take weekday naps due to compact office shifts. Which counter-statement handles the evidence best?",
      choices: [
        "Urban labor data from Barcelona and Bilbao show 68 % of surveyed workers skip weekday naps, so the stereotype ignores modern work schedules.",
        "Siestas have never existed anywhere in Spain, and anyone who mentions afternoon rest is inventing Spanish history completely.",
        "Barcelona and Bilbao are coastal cities with busy transit systems, so Spanish cuisine differs slightly between north and south.",
      ],
      correct: 0,
    },
    reteach:
      "Use a three-step filter whenever you hear a sweeping claim about a Spanish-speaking community: Step 1 — Spot the absolute word ('todos', 'nadie', 'siempre', 'el país entero'). Step 2 — Check at least two attributed local sources from different cities, age groups, or backgrounds. Step 3 — Rewrite the claim using honest boundary phrases such as 'En ciertas zonas...', 'Aunque algunas familias...', or 'Según testimonios de [ciudad]...'. That moves your writing from stereotype to informed intercultural analysis.",
    transfer: {
      setting: "on a student exchange Q&A board",
      prompt:
        "A student posting before a virtual exchange with Bogotá, Colombia asks: '¿De verdad hace calor tropical en toda Colombia el año entero?' Using attributed geography notes showing Bogotá sits at 2,640 meters with cool average temperatures around 14 °C while Cartagena on the Caribbean coast averages 28 °C, which reply is most accurate?",
      choices: [
        "Sí, toda Colombia tiene playas cálidas porque está cerca del ecuador y nunca se necesita abrigo en ninguna ciudad.",
        "No en todas partes: Cartagena tiene clima cálido costero cerca de 28 °C, pero Bogotá está a 2,640 metros y suele mantenerse fresca alrededor de 14 °C.",
        "En Colombia nadie revisa el pronóstico del clima porque todas las regiones andinas tienen nieve permanente durante el año.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A poster draft reads: 'Los jóvenes hispanohablantes en Estados Unidos solo escuchan música tradicional antigua en casa.' You have interview notes from three bilingual teens in Chicago's Pilsen neighborhood: Sofía produces indie rock podcasts in Spanish, Diego mixes reguetón and cumbia on synthesizers, and Elena plays classical cello while enjoying her grandfather's boleros. Which revision corrects the draft with evidence?",
      choices: [
        "Spanish-speaking teens in Chicago never listen to older music genres because every student exclusively prefers digital synthesizer playlists.",
        "Chicago's Pilsen neighborhood has many historic murals and bookstores that welcome visitors from across the Midwest every weekend.",
        "Interviews with three bilingual teens in Chicago show wide tastes—ranging from indie rock podcasts and electronic cumbia to classical cello and boleros.",
      ],
      correct: 2,
      rubric: {
        what: "evaluated a sweeping stereotype about a Spanish-speaking community and revised it with attributed, specific counter-evidence",
        notYet:
          "Repeats an absolute generalization or replaces one stereotype with an opposite sweeping claim unsupported by the accounts.",
        partly:
          "Points out that the generalization is too broad but cites only vague opinion rather than specific details from the attributed accounts.",
        yes: "Replaces absolute wording with nuanced scope phrases backed by specific community accounts via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.film-scene-storyline": {
    materials:
      "captioned short-film dialogue scripts, three-column scene-tracker sheets (Before / Turning Point / After), emotion-clue cards, and AAC communication boards",
    stimulus:
      "Guion breve — Cortometraje 'El último autobús' (Escena 4, estación de Valparaíso, Chile): [Camila mira el reloj con nerviosismo mientras su hermano mayor, Tomás, carga una caja de acuarelas.] CAMILA: 'Te dije que saliéramos a las cinco. Si pierdo la entrevista en la escuela de arte, tendré que esperar otro año.' TOMÁS (bajando la voz): 'Perdón, Cami. Me retrasé porque pasé por el taller de la abuela a recoger tu portafolio original; olvidaste la carpeta azul en la mesa.' [Camila se detiene, abre la caja y suspira con alivio.] CAMILA: '¿De verdad volviste por ella? Sin esos bocetos no habría podido mostrar mi trabajo. Ven, todavía podemos tomar el trolebús de la avenida.'",
    teach:
      "Following a Spanish film scene requires tracking both plot events and emotional shifts between characters. Notice how a short scene often hinges on one line of new information that changes a character's attitude or plan. At the start of 'El último autobús', Camila sounds frustrated ('Te dije que saliéramos a las cinco') because she fears missing her art-school interview. When Tomás reveals why he was late—he went back to their grandmother's workshop for her forgotten portfolio ('pasé por el taller de la abuela a recoger tu portafolio original')—stage cues ('se detiene', 'suspira con alivio') and her new verb choice ('todavía podemos tomar el trolebús') show both reconciliation and a revised route.",
    guided: {
      prompt:
        "Read Scene 4 of 'El último autobús' carefully. What reveals the relationship between Camila and Tomás and causes Camila's tone to shift mid-scene?",
      choices: [
        "They are competing art students, and Camila becomes angrier when she learns Tomás hid her sketchbook box.",
        "Tomás is a bus driver in Valparaíso who refuses to wait while Camila searches for her misplaced transit pass.",
        "They are siblings, and Camila's frustration turns to relief once she learns Tomás delayed them to rescue her forgotten portfolio.",
      ],
      correct: 2,
      hint: "Check the stage direction ('su hermano mayor') and notice what Camila says immediately after opening the box.",
    },
    practice: {
      prompt:
        "Why does Camila decide to head toward the avenue trolleybus instead of staying upset at the station?",
      choices: [
        "Having her original sketches gives her what she needs for the interview, and the trolleybus still offers a chance to arrive.",
        "She decides to cancel her art-school interview entirely and spend the afternoon painting at her grandmother's workshop.",
        "Tomás offers to drive her in a borrowed car after telling her the avenue trolleybus stopped running at five.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish cue from the film script to what it tells a viewer about events, emotions, or character shifts.",
      pairs: [
        ["mira el reloj con nerviosismo", "Initial anxiety about running late"],
        ["olvidaste la carpeta azul en la mesa", "New fact that explains Tomás's delay"],
        ["suspira con alivio", "Emotional shift from frustration to gratitude"],
        ["todavía podemos tomar el trolebús", "Updated action plan after resolving tension"],
      ],
    },
    check: {
      prompt:
        "In a subsequent scene, a school band scene in Oaxaca shows: [Mateo guarda su trompeta en silencio.] SOFÍA: '¿No vas a audicionar?' MATEO: 'Ayer se rompió la válvula y suena desafinada.' SOFÍA: 'Toma la mía; yo toco en el segundo turno.' [Mateo sonríe y se acerca al escenario.] What changes Mateo's decision?",
      choices: [
        "The audition judges announce a two-hour delay so Mateo has enough time to buy a brand-new trumpet downtown.",
        "Sofía lends him her working trumpet because her own audition slot comes later, restoring his confidence to audition.",
        "Sofía offers to sing a duet with Mateo so neither student needs to bring an instrument onto the stage.",
      ],
      correct: 1,
    },
    reteach:
      "When you watch or read a Spanish film scene, pause at three checkpoints instead of worrying about every word: (1) Opening tension — What does each character want or feel first? Look at facial cues, stage directions, and complaint verbs ('Te dije...', 'Si pierdo...'). (2) Pivot line — What secret, offer, or obstacle appears in the middle? (3) Closing shift — How do body language and the next plan change? Tracking those three beats lets you understand both the storyline and the human relationship underneath it.",
    transfer: {
      setting: "in a Spanish cinema club",
      prompt:
        "Your cinema club watches a captioned clip from Madrid: [Inés rechaza una invitación al cine con su amiga Lucía.] LUCÍA: 'Llevas tres semanas evitando al grupo; pensé que estabas molesta conmigo.' INÉS: 'Para nada, Lucía. Mi abuelo estuvo hospitalizado y he estado ayudando en la panadería familiar después de clase.' LUCÍA: 'Haberlo dicho antes; mañana paso a ayudarte a empacar el pan.' What misunderstanding is cleared up?",
      choices: [
        "Inés actually disliked the movie Lucía picked and preferred going to a different theater across Madrid.",
        "Lucía mistakenly thought Inés had moved away to another city without telling anyone in the friend group.",
        "Lucía thought Inés was upset with her, when Inés was actually busy helping at her family bakery during her grandfather's recovery.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Watch this captioned dialogue set in San Juan, Puerto Rico: [Héctor mira una carta doblada y evita mirar a su entrenadora, Doña Marisol.] MARISOL: 'No viniste a la práctica de natación hoy; ¿piensas dejar el equipo?' HÉCTOR: 'Me aceptaron en el taller de ingeniería naval los martes y jueves a la misma hora.' MARISOL (asintiendo): 'Es una gran oportunidad. Si entrenas en el grupo de las seis de la mañana, puedes mantener las dos cosas.' [Héctor endereza los hombros y anota el horario.] Which summary traces the scene accurately?",
      choices: [
        "Coach Marisol fears Héctor is quitting, learns he has an engineering schedule conflict, and proposes a morning swim slot that lets him keep both commitments.",
        "Héctor argues with Coach Marisol because he dislikes morning practices and chooses to leave the swim team immediately after reading the letter.",
        "Coach Marisol cancels Tuesday and Thursday practices for the whole team so every swimmer can attend the naval engineering workshop together.",
      ],
      correct: 0,
      rubric: {
        what: "tracked initial tension, relationship dynamics, turning point, and resulting plan change in a Spanish film scene",
        notYet:
          "Names a character or setting detail from the scene without explaining why the conflict arose or what caused the plan to change.",
        partly:
          "Identifies the initial conflict or character relationship accurately, then needs a cue to connect the pivot line to the updated action.",
        yes: "Explains the characters' feelings, the turning-point information, and the resulting plan change via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.formal-email-register": {
    materials:
      "Spanish formal vs. informal register matrices (usted vs. tú), email anatomy cards (Asunto / Saludo / Cuerpo / Despedida), and digital message templates",
    stimulus:
      "Situación de escritura: Necesitas escribir un correo electrónico a la Dra. Beatriz Navarro, directora del Archivo Histórico de Guanajuato, México, para solicitar permiso de consultar fotografías antiguas para un proyecto escolar el próximo viernes a las 15:00.",
    teach:
      "Writing a formal email in Spanish requires aligning every component—subject line, greeting, verb forms, request phrasing, and closing—to the 'usted' register. Unlike casual texts to classmates ('Hola profe, pásame las fotos'), a message to an unfamiliar professional uses an informative subject line ('Solicitud de cita para consulta de archivo'), a respectful salutation ('Estimada Dra. Navarro:'), formal third-person singular verb forms ('le escribo', 'agradecería que me indicara', '¿podría confirmar...?'), and a courteous sign-off ('Atentamente,' or 'Un cordial saludo,') followed by your full name and affiliation. Notice also that Spanish formal salutations end with a colon (:), not a comma.",
    guided: {
      prompt:
        "You are starting the email to Dra. Beatriz Navarro at the Archivo Histórico de Guanajuato. Which subject line and opening greeting match Spanish formal conventions?",
      choices: [
        "Asunto: Solicitud de cita para consulta escolar — Estimada Dra. Navarro:",
        "Asunto: ¡Hola! Fotos rápidas — ¿Qué onda, Beatriz?,",
        "Asunto: Proyecto del viernes — Querida amiga Navarro:",
      ],
      correct: 0,
      hint: "Look for a concise topic-focused subject line, a professional title with 'Estimada', and a colon after the salutation.",
    },
    practice: {
      prompt:
        "Which body sentence uses consistent 'usted' verb forms and polite conditional phrasing to ask Dra. Navarro whether a Friday 3:00 p.m. visit is possible?",
      choices: [
        "Oye, dime si puedes abrirme el archivo este viernes a las tres porque necesito terminar mi tarea.",
        "Te escribo para pedirte que me guardes las fotos antiguas y me contestes hoy mismo si tienes tiempo.",
        "Le escribo para solicitar permiso de consultar las fotografías históricas; ¿podría confirmarme si el viernes a las 15:00 sería posible?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish email phrase into whether it belongs in a formal 'usted' email or an informal message to a close peer.",
      pairs: [
        ["Estimado Sr. Morales:", "Formal 'usted' email"],
        ["Agradecería mucho su confirmación.", "Formal 'usted' email"],
        ["¿Qué tal? ¿Nos vemos luego?", "Informal peer message"],
        ["Un abrazo grande, nos escribimos.", "Informal peer message"],
      ],
    },
    check: {
      prompt:
        "A student drafts this closing for an email to a museum curator in Madrid: 'Muchas gracias por su ayuda, le envío un saludo. ¡Chao, profe! — Elena.' Which correction fixes the register mismatch?",
      choices: [
        "Change 'su ayuda' to 'tu ayuda' so the whole closing sounds warmer and less distant.",
        "Replace '¡Chao, profe!' with 'Atentamente,' followed by Elena's full name and school name.",
        "Delete the thank-you sentence and end the email directly after the museum visit date.",
      ],
      correct: 1,
    },
    reteach:
      "Check a formal Spanish email with a four-point scan from top to bottom: (1) Asunto — clear purpose in 4–7 words; (2) Saludo — 'Estimado/a + Título + Apellido:' with a colon; (3) Pronombres y verbos — stay strictly in 'usted' ('le escribo', 'su tiempo', '¿podría...?') without slipping into 'tú' ('te', 'puedes'); (4) Despedida — 'Atentamente,' or 'Cordialmente,' plus your full name. Keeping all four parts aligned shows respect and makes it easy for the recipient to answer your request.",
    transfer: {
      setting: "when requesting an internship shadow",
      prompt:
        "You want to email Ing. Rodrigo Salgado, a civil engineer in San Antonio, to ask about shadowing his team for one afternoon during career week. Which draft maintains formal Spanish register from greeting to closing?",
      choices: [
        "Hola Rodrigo, ¿cómo estás? Quiero ir a tu oficina una tarde para ver qué haces en el trabajo. Saludos, Marco.",
        "Estimado Ing. Salgado, me urge que me contestes pronto sobre tu oficina y tus proyectos. ¡Nos vemos!, Marco Ruiz.",
        "Estimado Ing. Salgado: Le escribo como estudiante de noveno grado para consultar si sería posible observar una tarde de trabajo de su equipo. Atentamente, Marco Ruiz.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review this student draft requesting a bilingual volunteer orientation from Sra. Patricia Vela, coordinator of a public library in Tucson: 'Asunto: Voluntariado juvenil. Estimada Sra. Vela: Le escribo para pedir información sobre el programa de voluntarios bilingües. ¿Me podrías mandar el formulario esta semana? Atentamente, Nadia Gómez.' Which single edit resolves the grammar and register slip?",
      choices: [
        "Change '¿Me podrías mandar' to '¿Podría enviarme' so the request stays consistently in formal 'usted' register.",
        "Change 'Estimada Sra. Vela:' to 'Hola Patricia:' so the greeting matches the informal verb in the body.",
        "Replace 'Atentamente,' with 'Besos y abrazos,' so the library coordinator recognizes a friendly student tone.",
      ],
      correct: 0,
      rubric: {
        what: "recognized and applied formal Spanish email structure, consistent 'usted' register, and courteous closings",
        notYet:
          "Mixes informal 'tú' greetings or casual closings into a message addressed to an unfamiliar professional recipient.",
        partly:
          "Uses a formal greeting and closing correctly but slips into informal 'tú' verb or pronoun forms inside the request sentence.",
        yes: "Aligns subject line, colon-terminated formal greeting, consistent 'usted' request verbs, and formal sign-off via typing, voice, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.interpret-infographics": {
    materials:
      "Spanish infographic cards with color-coded legends, bilingual comparison frames (más que, menos que, el doble de, puntos porcentuales), and scratch calculators or tally boards",
    stimulus:
      "Infografía — Encuesta de Movilidad Juvenil (Bogotá, Colombia; muestra: 400 estudiantes de secundaria): ¿Cómo llegas habitualmente a tu colegio? • Transporte público (TransMilenio o bus): 45 % (180 estudiantes) • Bicicleta por ciclorruta: 25 % (100 estudiantes) • A pie (caminando): 20 % (80 estudiantes) • Automóvil particular: 10 % (40 estudiantes).",
    teach:
      "Interpreting a Spanish infographic blends language reading with quantitative comparison. First, decode the title, sample size ('muestra: 400 estudiantes'), and every category label ('transporte público', 'bicicleta', 'a pie', 'automóvil particular') so you know what each bar or percentage measures. Next, pay close attention to Spanish comparison structures: 'más... que' (more than), 'el doble de' (twice as many as), and 'puntos porcentuales de diferencia' (percentage-point difference). Checking both the percentage and the student count prevents misreading the chart—for instance, in Bogotá's survey, public transit (45 %) leads cycling (25 %) by 20 percentage points, or 80 students.",
    guided: {
      prompt:
        "Study the Bogotá youth mobility infographic (400 students surveyed). How does the share of students commuting by public transit compare with the share commuting by bicycle?",
      choices: [
        "Public transit is 20 students higher than cycling because 45 minus 25 equals 20 total commuters.",
        "Public transit is 20 percentage points higher than cycling, representing 80 more students.",
        "Cycling and walking combined account for twice as many students as public transit in the survey.",
      ],
      correct: 1,
      hint: "Compare both the percentages (45 % vs. 25 %) and the headcounts (180 vs. 100 estudiantes).",
    },
    practice: {
      prompt:
        "According to the same Bogotá infographic, which Spanish comparison statement matches the data accurately?",
      choices: [
        "El número de estudiantes que llega a pie (80) es exactamente el doble del grupo que viaja en automóvil particular (40).",
        "Más de la mitad de los estudiantes encuestados viaja todos los días en automóvil particular o en bicicleta.",
        "El grupo que camina a la escuela supera por diez estudiantes al grupo que utiliza el transporte público.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish quantitative comparison phrase to the exact relationship it expresses in a data chart.",
      pairs: [
        ["supera por 20 puntos porcentuales", "One share is 20 percentage points larger than another"],
        ["equivale al doble de", "One category count is two times another count"],
        ["la categoría menos frecuente", "The smallest bar or lowest percentage on the chart"],
        ["suman el mismo porcentaje que", "Two categories combined equal a third category's share"],
      ],
    },
    check: {
      prompt:
        "Read this Spanish reading-preference chart from a teen library in Valparaíso, Chile (200 lectores): Novelas gráficas 38 %, Ciencia ficción 27 %, Biografías 20 %, Poesía 15 %. Which conclusion is supported by the chart?",
      choices: [
        "Poetry is read by more teens than science fiction because 15 % is listed last on the legend.",
        "Biographies and poetry together represent half of all surveyed teen readers in Valparaíso.",
        "Graphic novels lead biographies by 18 percentage points, which equals 36 more teen readers.",
      ],
      correct: 2,
    },
    reteach:
      "When a Spanish infographic feels dense, read it in three calm layers: Layer 1 — Translate the frame (title, total sample size, and units: '%', 'estudiantes', 'horas'). Layer 2 — Circle the two categories named in the question and write their numbers side by side. Layer 3 — Match the Spanish comparison clue ('el doble', 'la mitad', 'supera por...', 'menos que') to your arithmetic check. Verifying whether a difference is in percentage points or raw counts keeps your comparison sharp.",
    transfer: {
      setting: "on a student council club display",
      prompt:
        "A high-school activities infographic in Monterrey, Mexico shows enrollment across 300 students: Robótica 96, Coro 78, Teatro 72, Ajedrez 54. Which Spanish caption reports a verified comparison for the bulletin board?",
      choices: [
        "Robótica tiene 42 estudiantes más que Ajedrez, mientras que Coro supera a Teatro por 6 integrantes.",
        "Teatro tiene más integrantes que Coro y reúne exactamente la mitad de todos los estudiantes inscritos.",
        "Ajedrez cuenta con el doble de participantes que Robótica gracias al nuevo torneo escolar.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An environmental infographic from a high school in San José, Costa Rica (250 estudiantes) reports reusable water-bottle habits: Siempre usa botella reutilizable 62 % (155), A veces 26 % (65), Nunca 12 % (30). Which comparison answers how much larger the 'Siempre' group is than the 'A veces' group?",
      choices: [
        "The 'Siempre' group is 36 students larger than the 'A veces' group, leaving 30 % who never bring a bottle.",
        "The 'Siempre' group leads the 'A veces' group by 36 percentage points, or 90 more students.",
        "The 'A veces' and 'Nunca' groups combined outnumber the 'Siempre' group by 24 percentage points.",
      ],
      correct: 1,
      rubric: {
        what: "decoded Spanish infographic labels and calculated an accurate quantitative comparison between categories",
        notYet:
          "Confuses percentage points with raw counts or selects a category label that does not match the Spanish legend.",
        partly:
          "Identifies which Spanish category has the larger share but miscalculates the exact difference between the two groups.",
        yes: "Reads Spanish labels accurately and verifies both the direction and size of the comparison via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.loanword-conventions": {
    materials:
      "Spanish orthographic guide cards (adapted loanwords vs. italicized unadapted borrowings, prosthetic e-, accent rules), bilingual news clippings, and spelling-comparison strips",
    stimulus:
      "Guía de redacción — Periódico escolar de Guadalajara, México: 'En español, muchos préstamos adaptados siguen las reglas ortográficas del idioma: fútbol, béisbol, escáner, estándar, eslogan y bulevar. Cuando un extranjerismo se mantiene sin adaptar en su grafía original —como software, jazz o ballet—, se recomienda escribirlo en cursiva. En cambio, los nombres propios de personas (como Heather O'Connor o Kenji Takahashi) conservan su ortografía original, mientras que algunos topónimos tradicionales tienen forma española establecida (Nueva York, Londres, Múnich).'",
    teach:
      "Every writing system has conventions for folding borrowed words and foreign names into its own rules. In Spanish, adapted loanwords ('préstamos adaptados') take Spanish spelling and accent marks so readers can pronounce them directly: 'football' becomes 'fútbol', 'scanner' becomes 'escáner', and English words starting with 's' + consonant gain an initial 'e' ('eslogan', 'estándar', 'estrés'). When a term remains unadapted ('extranjerismo crudo' like 'software' or 'jazz'), style guides mark it in italics. Personal names keep their bearer's original spelling, while well-known world cities often have established Spanish exonyms ('Nueva York', 'Filadelfia', 'Londres').",
    guided: {
      prompt:
        "According to the Guadalajara school-paper style guide, why do Spanish adapted words like 'estándar' and 'eslogan' begin with 'e-' while 'escáner' carries a written accent mark?",
      choices: [
        "Spanish newspapers add 'e-' to every English word alphabetically so loanwords sort together in school glossaries.",
        "Spanish style guides require writers to translate every foreign brand name into Latin roots before printing.",
        "Spanish avoids word-initial 's' + consonant clusters by adding 'e-', and applies standard accent rules so stress falls on the intended syllable.",
      ],
      correct: 2,
      hint: "Look at how Spanish handles 's' + consonant openings ('eslogan', 'estándar') and how tildes signal spoken stress ('escáner', 'fútbol').",
    },
    practice: {
      prompt:
        "You are editing a Spanish sports brief about a visiting coach named Chloe McAllister from London who leads a baseball workshop. Which sentence applies Spanish spelling conventions accurately?",
      choices: [
        "La entrenadora Cloe Macalister de London dirigirá un taller de baseball esta tarde.",
        "La entrenadora Chloe McAllister, procedente de Londres, dirigirá un taller de béisbol esta tarde.",
        "La entrenadora Chloe McAllister, procedente de Londres, dirigirá un taller de beisboles sin tilde.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish text item to the orthographic convention that governs how it is written.",
      pairs: [
        ["fútbol / escáner / estándar", "Adapted loanword using Spanish spelling and accent rules"],
        ["software / ballet (en cursiva)", "Unadapted foreign borrowing marked in italics"],
        ["Nueva York / Londres / Múnich", "Established Spanish place-name form (exonym)"],
        ["Kaitlyn O'Connor / Hiroto Sato", "Personal name preserving the bearer's original spelling"],
      ],
    },
    check: {
      prompt:
        "A classmate wants to adapt the borrowed word 'smoking' (tuxedo) and 'leader' into standard Spanish spelling for a formal theater review, following the same patterns as 'eslogan' and 'escáner'. Which pair follows Spanish adaptation conventions?",
      choices: [
        "esmoquin y líder",
        "smóking y leáder",
        "esmóking y lidér",
      ],
      correct: 0,
    },
    reteach:
      "Sort any borrowed word or foreign name into one of four pockets before typing or writing it in Spanish: Pocket 1 — Adapted common loanwords ('béisbol', 'estrés', 'líder', 'escanear'): spell with Spanish letters and normal tilde rules, adding initial 'e-' before 's'+consonant. Pocket 2 — Unadapted borrowings ('software', 'jazz'): keep original spelling and italicize. Pocket 3 — People's names: respect the exact spelling the person uses. Pocket 4 — Famous places with traditional Spanish names ('Londres', 'Nueva York'): use the established Spanish form in Spanish prose.",
    transfer: {
      setting: "for a bilingual tech newsletter",
      prompt:
        "Your school tech newsletter in El Paso introduces a visiting robotics mentor, Liam Gallagher from Philadelphia, who will demonstrate open-source coding tools and 3D scanning standards. Which Spanish lead follows all script conventions cleanly?",
      choices: [
        "El mentor Liam Gallagher de Philadelphia explicará el estándar del skaner 3D y el softuer abierto.",
        "El mentor Liam Gallagher, de Filadelfia, explicará el estándar del escáner 3D y el software libre (con 'software' en cursiva).",
        "El mentor Laim Galager, de Filadelfia, explicará el standard del scanner 3D sin reglas de acentuación.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student writes this Spanish music review: 'El festival de jazz en New York incluyó un taller sobre el stress escénico impartido por la pianista Mei-Ling Chen.' Which revision applies Spanish conventions for borrowings, place names, and personal names consistently?",
      choices: [
        "Respell 'Mei-Ling Chen' as 'Meilin Chen' and replace 'jazz' with 'yas' while keeping 'New York' unchanged.",
        "Keep 'New York' and 'stress' in plain text because Spanish punctuation ignores accent marks on borrowed nouns.",
        "Italicize 'jazz', use the Spanish exonym 'Nueva York', adapt 'stress' to 'estrés', and preserve 'Mei-Ling Chen' exactly as spelled.",
      ],
      correct: 2,
      rubric: {
        what: "applied Spanish orthographic conventions for adapted loanwords, unadapted borrowings, place names, and personal names",
        notYet:
          "Respells personal names inconsistently or leaves adapted Spanish loanwords without prosthetic 'e-' or required accent marks.",
        partly:
          "Applies either the adapted loanword spelling or the place-name convention accurately, then adjusts the remaining item with a cue.",
        yes: "Distinguishes adapted loanwords, italicized borrowings, Spanish place forms, and unchanged personal names via typing, voice, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.multiparagraph-narratives": {
    materials:
      "three-panel Spanish time-frame storyboards (Pasado / Presente / Futuro), preterite-imperfect-present-future anchor strips, and digital paragraph frames",
    stimulus:
      "Borrador de narrativa personal (Andrés, estudiante de 9.º grado en San Antonio): Párrafo 1 (Pasado): 'El verano pasado viajé a Oaxaca con mi tía. Todas las mañanas escuchábamos música en la plaza mientras desayunábamos chocolate caliente, y una tarde aprendí a tejer un tapete pequeño en Teotitlán del Valle.' Párrafo 2 (Presente): 'Hoy guardo ese tapete sobre mi escritorio y practico patrones geométricos en mi clase de arte.' Párrafo 3 (Futuro): 'El próximo año voy a diseñar un proyecto escolar sobre tintes naturales y presentaré mis muestras en la feria cultural.'",
    teach:
      "A compelling Grade 9 Spanish narrative moves smoothly across past, present, and future time frames so readers can follow how an earlier experience shapes today and inspires tomorrow. Each paragraph signals its time frame through two coordinated tools: time expressions ('el verano pasado', 'hoy', 'el próximo año') and matching verb tenses. Inside the past paragraph, imperfect verbs ('escuchábamos', 'desayunábamos') paint ongoing scenes while preterite verbs ('viajé', 'aprendí') mark completed turning points. Then present verbs ('guardo', 'practico') anchor current reflection, and 'ir a + infinitivo' or future tense ('voy a diseñar', 'presentaré') project concrete next steps.",
    guided: {
      prompt:
        "Look at how Andrés shifts time frames across his three paragraphs. Which transition best links Paragraph 1's completed memory in Oaxaca to Paragraph 2's present-day routine?",
      choices: [
        "El verano pasado compré boletos de avión y ayer comí pan dulce en la estación.",
        "Gracias a aquella experiencia en el taller, hoy aplico esos mismos patrones en mi clase de arte.",
        "Mañana estudiaré matemáticas en la biblioteca porque tendré un examen el lunes.",
      ],
      correct: 1,
      hint: "Choose the sentence that points back to the past workshop ('aquella experiencia') and bridges cleanly into a present-tense habit ('hoy aplico').",
    },
    practice: {
      prompt:
        "In Paragraph 1, why does Andrés write 'escuchábamos música... mientras desayunábamos' alongside 'una tarde aprendí a tejer'?",
      choices: [
        "The imperfect forms describe habitual morning background while the preterite marks one specific completed milestone.",
        "The imperfect forms show plans for next summer while the preterite describes what Andrés does every morning now.",
        "Both verbs mean future intentions, so Spanish writers alternate endings solely to avoid repeating similar vowels.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Spanish narrative sentence into the time frame it establishes within a multi-paragraph story.",
      pairs: [
        ["Mientras llovía en la plaza, conocí a una ceramista local.", "Past frame (imperfect background + preterite event)"],
        ["Actualmente conservo sus consejos en mi cuaderno de bocetos.", "Present frame (ongoing habit or reflection)"],
        ["El próximo semestre voy a organizar un taller comunitario.", "Future frame (planned next step)"],
        ["Desde entonces, cada semana practico nuevas combinaciones de color.", "Present frame (ongoing habit or reflection)"],
      ],
    },
    check: {
      prompt:
        "Read a peer's Paragraph 3 draft meant to describe next year's goals: 'El próximo otoño viajé a Quito con el coro escolar y cantaba en dos conciertos.' Which revision aligns the verbs with the future time marker?",
      choices: [
        "Keep 'viajé' and change 'El próximo otoño' to 'Ahora mismo' so the paragraph describes a current rehearsal.",
        "Change the verbs to 'voy a viajar a Quito con el coro escolar y cantaré en dos conciertos.'",
        "Remove the time marker completely so readers cannot tell whether the concert already happened.",
      ],
      correct: 1,
    },
    reteach:
      "Color-code your Spanish narrative into three lanes before revising: Blue = Past ('el año pasado', preterite actions + imperfect scenery); Green = Present ('hoy', 'actualmente', present tense); Gold = Future ('el próximo año', 'voy a + infinitivo' or future '-é/-emos'). Check each paragraph's opening time word against its verb endings. Whenever the time word says Gold ('el próximo mes') but a verb sits in Blue ('fui'), switch the verb to match the lane so your reader never loses the timeline.",
    transfer: {
      setting: "for a scholarship personal essay",
      prompt:
        "You are drafting a three-paragraph Spanish essay for a youth science camp in Costa Rica. Paragraph 1 tells how you restored a school garden last spring (past), and Paragraph 2 explains how you monitor soil moisture weekly now (present). Which Paragraph 3 opening closes the arc in a clear future time frame?",
      choices: [
        "La primavera pasada plantamos doce especies nativas y medíamos la lluvia todas las tardes.",
        "Actualmente reviso el sensor de humedad los martes con mi compañera de laboratorio.",
        "Durante el campamento del próximo verano voy a comparar datos de compostaje y compartiré una guía con mi escuela.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three student drafts of a mini-narrative about learning photography. Which draft transitions cleanly from past background/event to present reflection and future intention?",
      choices: [
        "Cuando era niño miraba las fotos viejas de mi abuelo hasta que me prestó su cámara; hoy edito retratos para el anuario y el año que viene estudiaré fotoperiodismo.",
        "Cuando era niño miraré las fotos de mi abuelo y ayer edito retratos escolares mientras el próximo mes compré una lente nueva.",
        "Hoy miro las fotos viejas, hoy tomo fotos en el parque y hoy voy al gimnasio antes de cenar con mi familia.",
      ],
      correct: 0,
      rubric: {
        what: "connected past, present, and future time frames with matching Spanish verb tenses and temporal markers across paragraphs",
        notYet:
          "Stays locked in a single tense or pairs future and past time adverbs with mismatched verb conjugations.",
        partly:
          "Shifts accurately between two time frames (such as past and present) but leaves the third time frame inconsistent or unlinked.",
        yes: "Coordinates temporal markers with accurate preterite/imperfect, present, and future forms across paragraphs via typing, voice, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.narrate-plans-paragraphs": {
    materials:
      "two-part Spanish talk outline cards (Experiencia pasada -> Plan futuro), sequence connectors (Al principio, Después, Por eso ahora, El próximo mes), and AAC/visual cue boards",
    stimulus:
      "Guion de presentación breve (Sofía, club ambiental de Montevideo, Uruguay — compartible por voz, señas, CAA o texto): Parte 1 (Experiencia): 'En octubre pasado participé en una limpieza costera en la rambla de Montevideo. Al principio pensábamos que recogeríamos poca basura, pero en dos horas llenamos catorce bolsas con plásticos pequeños. Esa mañana comprendí cuánto afecta el viento a la playa.' Parte 2 (Plan futuro): 'Por eso, el próximo trimestre voy a proponer una campaña de reducción de envases en la cafetería escolar y organizaré una segunda jornada con estudiantes de décimo grado.'",
    teach:
      "When you organize a Spanish talk connecting a past experience to a future plan—whether delivered by voice, AAC, sign, keyboard, or cue cards—listeners follow you best when the two sections form a clear cause-and-effect bridge. Part 1 narrates the memory in connected sentences using sequence markers ('en octubre pasado', 'al principio', 'pero en dos horas') and past tenses. Then a bridge phrase such as 'Por eso...' (Therefore), 'A partir de esa experiencia...' (From that experience), or 'Gracias a lo que aprendí...' leads smoothly into Part 2's future goals ('voy a proponer', 'organizaré').",
    guided: {
      prompt:
        "Review Sofía's two-part talk outline from Montevideo. Which phrase creates the logical bridge that shows how her October beach cleanup leads directly into next term's cafeteria campaign?",
      choices: [
        "'En octubre pasado participé' — because naming the month automatically explains next semester's school rules.",
        "'Llenamos catorce bolsas' — because counting plastic bags introduces the cafeteria staff by name.",
        "'Por eso, el próximo trimestre voy a proponer' — because 'por eso' links what she realized at the beach to her upcoming action plan.",
      ],
      correct: 2,
      hint: "Look for the Spanish cause-and-effect connector right at the seam between Parte 1 and Parte 2.",
    },
    practice: {
      prompt:
        "A student is preparing a two-part Spanish talk about tutoring younger readers last semester and launching a bilingual book swap next month. Which closing sentence fits Part 2 cleanly?",
      choices: [
        "El semestre pasado leía cuentos cortos cada jueves y descubrí que a los niños les encantaban los cómics.",
        "A partir de esa experiencia, el mes que viene voy a coordinar un intercambio mensual de libros bilingües en la biblioteca.",
        "La biblioteca municipal cierra a las seis y tiene tres mesas grandes cerca de la ventana principal.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish spoken-outline phrase to its structural role in a past-to-future talk.",
      pairs: [
        ["El invierno pasado asistí a un taller de carpintería escolar", "Opens Part 1 with a specific past anchor"],
        ["Al principio me costaba medir bien, pero luego mejoré mucho", "Develops the past experience with connected detail"],
        ["Gracias a ese aprendizaje, ahora quiero diseñar nuevos muebles", "Bridges the memory to the upcoming plan"],
        ["El próximo verano construiré bancos para el patio escolar.", "States a concrete future action in Part 2"],
      ],
    },
    check: {
      prompt:
        "During peer rehearsal, Luis presents four disconnected lines: 'Fui a un museo en Lima. Me gustó mucho el arte textil. Voy a estudiar biología. Mi primo vive en Arequipa.' How can Luis reorganize his talk so the past experience motivates his future plan?",
      choices: [
        "Add five more cities in Peru to Part 1 and list extra geographic landmarks so the opening sounds longer for listeners.",
        "Drop all past-tense verbs completely and read an itemized list of science subjects he plans to take next academic year.",
        "Link the Lima textile exhibit directly to a related future plan—such as creating a weaving display—using 'Por eso...'.",
      ],
      correct: 2,
    },
    reteach:
      "Build your Spanish talk on two sturdy cards laid side by side: Card 1 ('Lo que viví') holds three connected past sentences telling when it happened, what surprised you, and what you learned. Card 2 ('Lo que haré después') begins with a bridge phrase ('Por eso...', 'Con esa idea...') followed by two concrete future steps using 'voy a + infinitivo' or future endings. Whether you speak aloud, trigger AAC phrases, sign, or present typed slides, that two-card bridge keeps your audience tracking your story effortlessly.",
    transfer: {
      setting: "at a youth leadership showcase",
      prompt:
        "You are preparing a Spanish showcase talk (via speech, AAC, or captioned slides) about mentoring a robotics rookie team last fall and expanding workshops next year. Which two-part sequence maintains tight cohesion?",
      choices: [
        "Part 1: Last fall I mentored three new builders and saw how visual wiring diagrams reduced confusion. Bridge & Part 2: Por eso, el próximo otoño voy a crear guías ilustradas bilingües para el club entero.",
        "Part 1: Last fall our school cafeteria added fresh fruit bowls on Fridays for lunchtime students. Bridge & Part 2: Mañana jugaré tenis con mi vecino después de terminar historia y preparar la cena.",
        "Part 1: Robotics kits have forty aluminum bolts, two electric motors, and plastic storage bins. Bridge & Part 2: El año pasado visité a mis abuelos en Guadalajara durante dos semanas de julio.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student is choosing between three Spanish talk scripts connecting a summer hospital volunteering experience in Miami to a future health-careers plan. Which script shows connected paragraph structure and an explicit past-to-future transition?",
      choices: [
        "Trabajé en la clínica en julio y conocí a varias enfermeras locales; también me gusta el fútbol y compraré zapatos deportivos nuevos el sábado.",
        "En julio ayudé en recepción en una clínica de Miami y vi cuánto ayudaba hablar español; por eso, el año próximo tomaré terminología médica y buscaré una pasantía.",
        "El hospital comunitario tiene cuatro pisos amplios y una cafetería moderna donde los médicos usan batas blancas y revisan expedientes digitales cada tarde.",
      ],
      correct: 1,
      rubric: {
        what: "organized a connected Spanish past experience and linked it causally to a concrete future plan",
        notYet:
          "Lists isolated Spanish clauses without linking the past memory to a related future goal or shifting clearly into future phrasing.",
        partly:
          "Presents both a past memory and a future intention in Spanish, then adds a clear causal bridge word after a prompt.",
        yes: "Organizes connected past details and bridges logically into concrete future plans via voice, AAC, sign, typing, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.narrative-main-details": {
    materials:
      "short Spanish article strips, numbered event-map timelines (Primero / Luego / Sin embargo / Finalmente), highlighter pens, and AAC sequence tiles",
    stimulus:
      "Crónica breve (Diario Estudiantil de Cuenca, Ecuador): 'El sábado, el grupo de teatro juvenil de Cuenca preparaba su función al aire libre en la Plaza de San Sebastián. Primero, los estudiantes instalaron las luces y revisaron el sonido a las cuatro de la tarde. A las cinco y media empezó una llovizna inesperada que amenazó con cancelar la obra. Sin embargo, el dueño de un centro cultural vecino ofreció su patio techado a dos cuadras de distancia. Entre todos trasladaron los bancos y el vestuario en veinte minutos, y la función comenzó con la sala llena a las seis y media.'",
    teach:
      "Making an event map from a short Spanish narrative starts with separating the central idea from individual plot steps. Ask first: '¿Cuál es el hecho principal?' Here, the main idea is that a youth theater group saved its outdoor performance from rain by relocating to a nearby covered courtyard. Next, trace Spanish time and contrast signals—'primero', 'a las cinco y media', 'sin embargo', 'entre todos', 'y la función comenzó'—to place every supporting event in exact chronological order rather than guessing from sentence position alone.",
    guided: {
      prompt:
        "Read the Cuenca youth-theater article carefully. Which statement best expresses the main idea of the narrative?",
      choices: [
        "When unexpected drizzle threatened an outdoor play in Cuenca, students moved the show to a neighbor's covered courtyard and performed to a full crowd.",
        "A cultural center owner in Cuenca built a brand-new theater stage after heavy storms destroyed the Plaza de San Sebastián.",
        "Students in Cuenca decided to postpone their outdoor play until Sunday afternoon because the sound system failed at four o'clock.",
      ],
      correct: 0,
      hint: "Capture the overall problem and outcome in one sentence rather than naming only a single minor detail.",
    },
    practice: {
      prompt:
        "Using the Spanish time and transition cues in the Cuenca article, what happened immediately BEFORE the students carried benches and costumes down the street?",
      choices: [
        "The audience applauded at 6:30 p.m. after the final curtain call.",
        "The students finished checking the microphones and stage lights at 4:00 p.m.",
        "The owner of a nearby cultural center offered his covered courtyard two blocks away.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Place each event from the Cuenca chronicle in chronological order by matching it to its position on the event map.",
      pairs: [
        ["Los estudiantes instalaron luces y revisaron el sonido (16:00)", "Step 1 — Initial setup"],
        ["Empezó una llovizna inesperada en la plaza (17:30)", "Step 2 — Complication"],
        ["Un centro cultural vecino ofreció su patio techado", "Step 3 — Solution offered"],
        ["Trasladaron bancos y comenzaron la obra con sala llena (18:30)", "Step 4 — Resolution"],
      ],
    },
    check: {
      prompt:
        "Read this short Spanish article excerpt from Bilbao, Spain: 'Antes de abrir el huerto comunitario en mayo, los vecinos analizaron la tierra del solar vacío en febrero. Después, en marzo, construyeron doce bancales de madera reciclada.' Which event occurred first chronologically?",
      choices: [
        "Neighbors opened the community garden to the public in May.",
        "Neighbors built twelve wooden raised beds in March.",
        "Neighbors analyzed the soil of the empty lot in February.",
      ],
      correct: 2,
    },
    reteach:
      "Beware of sentences that open with 'Antes de...' (Before...) or 'Después de...' (After...)—they sometimes mention the later event first in the sentence! To build a foolproof Spanish event map, circle every clock time, month, and sequence connector ('primero', 'luego', 'antes de', 'sin embargo', 'finalmente'). Number the actions by when they actually occurred in time, then write one top headline summarizing what the whole sequence achieved.",
    transfer: {
      setting: "reading a Spanish sports recap",
      prompt:
        "Read this basketball recap from Buenos Aires: 'Tras perder por diez puntos en el primer cuarto, el equipo juvenil ajustó su defensa en el descanso. En el tercer cuarto recuperaron seis balones seguidos y finalmente ganaron 64 a 59 gracias a dos triples en el último minuto.' What is the correct event sequence?",
      choices: [
        "Two three-pointers -> halftime defensive adjustment -> trailing by ten -> six steals",
        "Trailing by ten in Q1 -> halftime defensive adjustment -> six steals in Q3 -> winning 64–59 with late three-pointers",
        "Six steals in Q1 -> winning 64–59 -> halftime adjustment -> trailing by ten points",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short account from Antigua, Guatemala: 'Al inicio de la semana, el taller de bicicletas escolares descubrió que faltaban repuestos de frenos para la rodada del sábado. Aunque la tienda local estaba cerrada el miércoles, dos exalumnos donaron piezas nuevas el jueves por la tarde. Así, el viernes los mecánicos dejaron listas quince bicicletas y el grupo completó la ruta sin contratiempos.' Which summary gives the accurate main idea and chronological order?",
      choices: [
        "The workshop canceled Saturday's ride because the local bike shop closed on Wednesday and alumni arrived too late to help repair any frames.",
        "Students rode fifteen repaired bikes on Thursday afternoon before discovering missing brake parts in the workshop on Friday morning.",
        "After a brake-part shortage early in the week, Thursday alumni donations let mechanics repair fifteen bikes Friday for Saturday's ride.",
      ],
      correct: 2,
      rubric: {
        what: "identified the central idea and placed supporting events in exact chronological sequence from a short Spanish narrative",
        notYet:
          "Copies the sentence order blindly without tracking 'antes de', days of the week, or the central problem-and-resolution arc.",
        partly:
          "States the main idea accurately or sequences two events correctly, then repairs a flipped date/connector after rereading.",
        yes: "Extracts the main idea and maps every supporting event in true chronological order via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.news-clip-details": {
    materials:
      "captioned Spanish radio/TV news transcripts, two-box Lead vs. Supporting Details mats, highlighter strips, and replay controls",
    stimulus:
      "Transcripción de cápsula informativa (Radio Juvenil de Santo Domingo, República Dominicana): 'Buenas tardes. Hoy inauguraron la primera red gratuita de préstamos de instrumentos musicales en tres bibliotecas públicas de Santo Domingo. El programa, impulsado por la Fundación Armonía junto con el Ayuntamiento, ofrece guitarras, violines, flautas y güiras a estudiantes de entre doce y dieciocho años por un plazo de treinta días renovables. Además, los sábados por la mañana profesores voluntarios ofrecerán sesiones básicas de afinación y cuidado.'",
    teach:
      "Broadcast news clips in Spanish follow an inverted-pyramid structure: the lead sentence ('titular' or 'entrada') announces the main news event right up front, while the following sentences unpack supporting details—who sponsors it, who qualifies, what resources are included, and when extras happen. In the Santo Domingo radio clip, the lead is the launch of a free musical-instrument lending network at three public libraries. Distinguishing that big headline from specific details (ages 12–18, 30-day renewable loans, Saturday tuning workshops) helps you brief a classmate clearly without burying the main news under minor facts.",
    guided: {
      prompt:
        "Listen to or read the Santo Domingo radio news transcript. Which sentence captures the news lead (main idea) rather than a single supporting detail?",
      choices: [
        "Volunteer teachers will show students how to tune and care for instruments on Saturday mornings.",
        "Students ages twelve to eighteen may renew their instrument loans after thirty days.",
        "Three public libraries in Santo Domingo launched the city's first free musical-instrument lending network.",
      ],
      correct: 2,
      hint: "Look at the opening announcement right after 'Buenas tardes'—it states what big development just happened.",
    },
    practice: {
      prompt:
        "Which pair of supporting details from the Santo Domingo report clarifies how a high-school student can participate?",
      choices: [
        "Teens aged 12–18 can borrow instruments like guitars, violins, flutes, or güiras for 30 renewable days, with free Saturday tuning sessions.",
        "Only conservatory seniors over age eighteen may rent instruments by paying a thirty-dollar monthly deposit on Sundays.",
        "Libraries are selling discounted violins and guitars to local schools every weekday afternoon through the end of the month.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each piece of information from the Santo Domingo broadcast into whether it is the main news lead or a supporting detail.",
      pairs: [
        ["Inauguraron la primera red gratuita de préstamo de instrumentos en tres bibliotecas", "Main news lead"],
        ["Estudiantes de entre doce y dieciocho años pueden participar", "Supporting detail (eligibility)"],
        ["El préstamo dura treinta días renovables", "Supporting detail (loan terms)"],
        ["Profesores voluntarios darán sesiones de afinación los sábados", "Supporting detail (added service)"],
      ],
    },
    check: {
      prompt:
        "Read this short Spanish news clip from Medellín, Colombia: 'El Metro de Medellín amplió este lunes sus biciestaciones gratuitas cerca de cuatro paradas universitarias. Cada estación cuenta ahora con cincuenta espacios techados, cámaras de vigilancia y bombas de aire públicas.' Which statement separates the lead from a clarifying detail accurately?",
      choices: [
        "Lead: Free air pumps broke down on Monday. Detail: Four universities canceled morning classes.",
        "Lead: Metro de Medellín expanded free bike stations near four university stops. Detail: Each adds 50 covered spaces, cameras, and air pumps.",
        "Lead: Fifty students bought new bicycles on Monday. Detail: The subway raised ticket fares near university campuses.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Spanish news clip like a newspaper front page: the Headline (Lead) answers 'What big thing just happened?' in one crisp line—usually inside the first sentence. The Sub-bullets (Supporting Details) answer 'Who? How many? How long? When?'. Replay the clip or reread the captions once to grab only the Headline, then play it a second time to collect two exact Sub-bullets. Keeping Headline and Sub-bullets in separate boxes prevents mixing minor logistics with the core news.",
    transfer: {
      setting: "summarizing a local bilingual broadcast",
      prompt:
        "On a bilingual community newscast in Chicago, a reporter announces: 'El Centro Cultural de Pilsen abrirá este sábado una clínica gratuita de reparación de bicicletas y computadoras portátiles. Técnicos locales y estudiantes de ingeniería atenderán sin cita previa de diez de la mañana a tres de la tarde en la calle 18.' Which briefing cleanly pairs the lead with two useful details for a classmate?",
      choices: [
        "Lead: Engineering students will host a neighborhood graduation on 18th Street. Details: Appointments cost ten dollars and run until Friday evening.",
        "Lead: Pilsen Cultural Center opens a free bike and laptop repair clinic Saturday. Details: Local techs and students serve walk-ins 10–3 on 18th St.",
        "Lead: Local technicians are selling refurbished laptops on Saturday morning. Details: Only registered high-school seniors may enter after 3 p.m.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A Spanish podcast interview from Valencia, Spain begins: 'Este verano el jardín botánico municipal ofrecerá recorridos nocturnos guiados sobre polinizadores urbanos. Las visitas durarán noventa minutos cada viernes de julio, incluirán linternas de luz ámbar para no molestar a los insectos y serán gratuitas con registro en línea.' Which report gives the main lead and two accurate supporting details?",
      choices: [
        "Lead: Urban insects closed Valencia's botanical garden for ninety days. Details: Visitors must bring bright white spotlights every Monday morning.",
        "Lead: Students in Valencia built amber flashlights for biology exams. Details: Guided tours cost ninety euros and happen only in December.",
        "Lead: Valencia's botanical garden will host free guided night tours on urban pollinators this summer. Details: Tours run 90 minutes on July Fridays with online registration and amber flashlights.",
      ],
      correct: 2,
      rubric: {
        what: "distinguished the central news lead from specific supporting details in a Spanish broadcast or interview clip",
        notYet:
          "Treats a narrow schedule or equipment detail as the overall story headline or misstates numbers from the broadcast.",
        partly:
          "Identifies the main news lead accurately, then locates the second supporting detail upon replaying or re-scanning the transcript.",
        yes: "Separates the news lead cleanly from two accurate supporting details via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.past-events-conversation": {
    materials:
      "partner past-tense interview strips (¿Adónde fuiste?, ¿Qué pasó después?, ¿Cómo estaba...?), preterite/imperfect contrast cards, and AAC/chat dialogue boards",
    stimulus:
      "Conversación entre compañeros (en clase de español en Austin): DIEGO: '¿Qué hiciste el fin de semana pasado, Paula?' PAULA: 'El sábado fui con mis primos a una feria artesanal en San Marcos. Hacía bastante sol y había música en vivo en la plaza.' DIEGO: '¡Qué bien! ¿Compraste algo interesante o probaste alguna comida típica?' PAULA: 'Compré una pulsera tejida a mano y probamos elotes asados, pero justo cuando regresábamos al coche empezó a llover fuerte.'",
    teach:
      "Building a lively past-tense conversation in Spanish takes more than answering with one verb—it means listening to your partner's detail and asking a tailored follow-up question in past time frames. Notice how Diego picks up on Paula's mention of an artisan fair ('una feria artesanal') by asking specific preterite follow-ups ('¿Compraste algo...? ¿Probaste...?'). And notice how Paula mixes past tenses naturally: imperfect ('hacía sol', 'había música', 'regresábamos') sets the atmosphere and ongoing action, while preterite ('fui', 'compré', 'empezó a llover') advances the timeline.",
    guided: {
      prompt:
        "Read Diego and Paula's weekend dialogue. Based on Paula's final line ('justo cuando regresábamos al coche empezó a llover fuerte'), which follow-up question builds directly on her new detail in the past tense?",
      choices: [
        "¿Se te mojaron mucho las bolsas o lograron llegar al coche antes de la tormenta?",
        "¿A qué hora empieza la clase de química los martes por la mañana?",
        "¿Vas a comprar un cuaderno azul en la papelería el próximo viernes?",
      ],
      correct: 0,
      hint: "Pick the question that reacts directly to the sudden rain while staying in past time frames.",
    },
    practice: {
      prompt:
        "Your partner tells you in Spanish: 'El domingo pasado visité el museo de ciencias naturales con mi hermano y vimos un esqueleto gigante de ballena.' Which reply shows active listening and asks a connected past-tense follow-up?",
      choices: [
        "A mí me gusta comer pasta todos los miércoles con mis amigos en la cafetería.",
        "¡Qué impresionante! ¿Cuánto tiempo estuvieron en el museo y qué otra sala les gustó más?",
        "¿Cuántos días tiene el mes de febrero en un año bisiesto normal?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish conversational turn about a past trip to its grammatical and interactive role.",
      pairs: [
        ["¿Adónde fuiste durante las vacaciones de primavera?", "Opens the conversation with a past-tense prompt"],
        ["El pueblo era tranquilo y tenía calles empedradas.", "Sets background scenery with imperfect verbs"],
        ["Perdimos el autobús y tuvimos que caminar veinte minutos.", "Reports a completed turning point with preterite verbs"],
        ["¿Y cómo lograron regresar al hotel después de eso?", "Follows up on a specific partner detail"],
      ],
    },
    check: {
      prompt:
        "A partner asks: '¿Cómo te fue en el torneo de ajedrez el sábado?' You want to explain both the setting (many players were nervous) and the completed outcome (you won two matches). Which Spanish answer handles the preterite/imperfect contrast accurately?",
      choices: [
        "Muchos jugadores estaban nerviosos al principio, pero me concentré y gané dos partidas.",
        "Muchos jugadores estuvieron nerviosos mañana, pero me concentro y ganaré dos partidas.",
        "Muchos jugadores eran ganando dos partidas mientras el torneo empiece el sábado.",
      ],
      correct: 0,
    },
    reteach:
      "Keep a past-event conversation flowing with the Echo + Next Question routine (usable via voice, AAC, sign, or chat): First, echo one detail your partner just shared ('¡Qué buena feria!', '¡Qué susto con la lluvia!'). Second, ask one preterite question ('¿Qué hiciste después?', '¿Quién fue contigo?', '¿Qué te gustó más?') or one imperfect background question ('¿Había mucha gente?', '¿Cómo estaba el clima?'). Matching your verb to past time frames builds a shared timeline turn by turn.",
    transfer: {
      setting: "catching up after a school break",
      prompt:
        "After spring break, your Spanish partner messages: 'La semana pasada ayudé a mi tío a pintar el mural de su cafetería en El Paso. Al final nos faltó pintura azul.' Which reply keeps the past-events timeline moving naturally?",
      choices: [
        "El Paso está en Texas y tiene montañas muy visibles desde la carretera principal.",
        "Voy a estudiar geometría esta noche porque mañana tenemos prueba corta.",
        "¡Qué gran proyecto! ¿Dónde consiguieron más pintura azul y cuándo lograron terminarlo?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this short exchange about a weekend hike: MATEO: 'El sábado subimos al mirador del parque nacional. Al principio el sendero estaba despejado, pero a mediodía bajó una neblina espesa.' Which response by Mateo's partner asks a grammatically accurate past-tense follow-up anchored to Mateo's timeline?",
      choices: [
        "¿Siempre subes a las montañas todos los domingos o prefieres nadar en la piscina?",
        "¿Pudieron ver el valle desde arriba antes de la neblina o tuvieron que bajar temprano?",
        "¿Qué película vas a ver el próximo fin de semana con tus compañeros de clase?",
      ],
      correct: 1,
      rubric: {
        what: "sustained a Spanish past-events exchange by distinguishing preterite/imperfect meanings and asking detail-linked follow-up questions",
        notYet:
          "Switches off topic or into unrelated present/future verbs instead of responding to the partner's past-event detail.",
        partly:
          "Stays on the partner's topic in Spanish but uses a general question without tying it to the specific event or past tense.",
        yes: "Selects or constructs accurate preterite/imperfect replies and detail-specific past follow-ups via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.pitch-with-questions": {
    materials:
      "Spanish pitch structure cards (Problema / Solución / Beneficio / Preguntas), polite Q&A frames (Buena pregunta..., Para aclarar...), and AAC/slide cue boards",
    stimulus:
      "Propuesta estudiantil (Feria de Innovación Escolar, Guadalajara): 'Presentamos EcoMochila Solar, una funda ligera con panel solar flexible diseñada para estudiantes que viajan lejos en transporte público. Con solo una hora de luz natural, recarga un teléfono o lector electrónico sin depender de enchufes. Además, está fabricada con lona reciclada resistente a la lluvia y cuesta menos que una batería externa tradicional.'",
    teach:
      "A clear Spanish pitch persuades an audience in three focused parts—who faces a real need, how your product or event solves it, and why it offers practical value—and then prepares you to clarify logistics when listeners ask questions. Notice how the EcoMochila Solar pitch names the user ('estudiantes que viajan lejos'), gives concrete proof ('una hora de luz natural', 'lona reciclada'), and contrasts cost. During Q&A—whether answered by voice, AAC, sign, typing, or slides—effective Spanish clarifying frames like 'Buena pregunta; para aclarar...', 'En caso de lluvia...', or 'El precio incluiría...' address the exact question instead of repeating the opening slogan word for word.",
    guided: {
      prompt:
        "After the EcoMochila Solar pitch, an audience member asks: '¿Qué pasa si está nublado varios días seguidos?' Which Spanish response clarifies the product directly rather than dodging the question?",
      choices: [
        "EcoMochila Solar es muy moderna y está hecha con lona bonita de varios colores juveniles.",
        "Buena pregunta: incluye una batería interna pequeña que almacena energía previa y también se puede cargar por cable USB en días nublados.",
        "No usamos paneles solares en invierno porque los estudiantes nunca utilizan lectores electrónicos cuando llueve.",
      ],
      correct: 1,
      hint: "Look for a response that acknowledges the listener's cloudy-weather concern and adds one specific backup feature.",
    },
    practice: {
      prompt:
        "A second listener asks about the EcoMochila Solar pitch: '¿Cuánto pesa la funda si ya llevamos libros pesados?' Which answer clarifies the detail constructively?",
      choices: [
        "Los libros de historia pesan mucho más que las revistas, así que todos los estudiantes prefieren leer en casa.",
        "Es un producto escolar excelente diseñado especialmente para jóvenes que viajan todos los días en autobús.",
        "Para aclarar ese punto, el panel es flexible y toda la funda pesa solo 220 gramos, menos que un cuaderno grande.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish sentence from a student event pitch and Q&A to its communicative function.",
      pairs: [
        ["Muchos estudiantes buscan un espacio tranquilo para practicar conversación.", "Identifies the audience need"],
        ["Proponemos un Café Bilingüe los jueves con juegos de mesa y tutores.", "Presents the core solution"],
        ["Buena pregunta: no hace falta experiencia previa ni inscripción paga.", "Clarifies an audience concern in Q&A"],
        ["Para precisar el horario, las sesiones durarían cuarenta y cinco minutos.", "Provides specific logistical detail in Q&A"],
      ],
    },
    check: {
      prompt:
        "You pitch a school clothing-swap event ('Intercambio de Ropa Sostenible') in Spanish. A classmate asks: '¿Puedo participar si no tengo ropa en buen estado para traer?' Which clarifying answer keeps the event welcoming and clear?",
      choices: [
        "Claro que sí: quienes no traigan prendas pueden colaborar organizando tallas durante media hora y recibir dos vales de intercambio.",
        "El evento se llama Intercambio de Ropa Sostenible y se realizará el próximo viernes en el gimnasio escolar.",
        "No respondemos preguntas sobre voluntarios porque las reglas completas aparecen solamente después de terminar el evento.",
      ],
      correct: 0,
    },
    reteach:
      "Strong Spanish Q&A after a pitch follows a simple 2-step rhythm: Step 1 — Validate and anchor ('Buena pregunta...', 'Para aclarar ese detalle...'). Step 2 — Give one fresh, concrete fact (a number, a backup plan, a schedule, or an access option) that directly solves what the listener asked. Repeating your opening hook without answering the specific question leaves audiences unsure; adding one clear logistical detail builds immediate trust.",
    transfer: {
      setting: "at a community grant showcase",
      prompt:
        "You pitch a bilingual audiobook corner for your neighborhood library in San Antonio. A community board member asks: '¿Cómo accederán al audio los estudiantes que prefieren subtítulos o dispositivos de comunicación asistiva?' Which Spanish reply answers clearly?",
      choices: [
        "Nuestro rincón tendrá más de cincuenta novelas juveniles escogidas por el club de lectura durante el otoño.",
        "Los audiolibros son una forma estupenda de fomentar el interés por la lectura en español durante las vacaciones.",
        "Para garantizar el acceso, cada estación incluirá texto sincronizado en pantalla, auriculares y compatibilidad con lectores de pantalla y conmutadores.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your team pitches a Spanish homework-help app ('Puente de Tareas') that pairs 9th graders with 11th-grade peer tutors. An audience member asks two questions: '¿Tiene algún costo?' and '¿Qué pasa si un estudiante prefiere escribir por chat en vez de hablar por video?' Which Spanish response clarifies both questions directly?",
      choices: [
        "Es totalmente gratuita para estudiantes del distrito, y cada sesión ofrece chat escrito, pizarra compartida o video opcional según la preferencia de cada persona.",
        "Puente de Tareas fue diseñada por tres estudiantes de noveno grado que querían mejorar sus calificaciones de ciencias y matemáticas.",
        "El costo depende de cuántos ejercicios entregues cada semana, y todas las tutorías exigen cámara y micrófono encendidos obligatoriamente.",
      ],
      correct: 0,
      rubric: {
        what: "presented a clear value proposition in Spanish and directly clarified audience follow-up questions with concrete details",
        notYet:
          "Repeats the general slogan of the pitch without supplying new concrete information that answers the audience's question.",
        partly:
          "Addresses one part of an audience question clearly in Spanish, then clarifies the second logistical question with a prompt.",
        yes: "Delivers a clear pitch benefit and answers specific audience questions directly via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.products-practices-perspectives": {
    materials:
      "3P cultural triangle charts (Producto / Práctica / Perspectiva), attributed Spanish community profiles, and bilingual reflection cards",
    stimulus:
      "Perfil comunitario — La sobremesa en hogares de Sevilla, España (entrevista escolar con la familia Ortiz, 2025): Producto cultural: la mesa familiar compartida con café, infusiones o fruta después del almuerzo dominical. Práctica: aunque terminen de comer, los abuelos, padres y adolescentes permanecen conversando sin prisa durante una hora o más antes de levantarse. Perspectiva expresada por Carmen Ortiz (abuela): 'Para nuestra familia, comer no es solo llenar el estómago; quedarse en la mesa demuestra que escuchar a los demás importa más que correr hacia la siguiente tarea.'",
    teach:
      "Intercultural analysis in Grade 9 Spanish uses the 3P framework—Products (tangible or intangible things a community creates or gathers around), Practices (what people do with them), and Perspectives (the values or meanings participants express). Crucially, never invent a universal 'mindset' for an entire nation; ground every perspective in what specific participants say. In the Ortiz family interview from Seville, the shared post-lunch coffee table (Product) anchors the lingering conversation called 'la sobremesa' (Practice), which Carmen Ortiz links to valuing unhurried intergenerational listening (Perspective).",
    guided: {
      prompt:
        "Using the Ortiz family interview from Seville, which option correctly maps the Product, Practice, and attributed Perspective as connected elements?",
      choices: [
        "Product: a wall clock in the dining room; Practice: finishing lunch in ten minutes; Perspective: every European family prioritizes quiet solitary meals.",
        "Product: the Sunday table with coffee or fruit; Practice: lingering to talk after lunch ('la sobremesa'); Perspective: Carmen Ortiz values unhurried conversation.",
        "Product: printed restaurant menus in Madrid; Practice: ordering dessert before soup; Perspective: Spanish families only gather together on national holidays.",
      ],
      correct: 1,
      hint: "Keep all three P's anchored directly to what the Ortiz family describes in the Seville interview.",
    },
    practice: {
      prompt:
        "Now examine a second attributed community example from Oaxaca, Mexico: artisans in San Martín Tilcajete carve copal wood figures ('alebrijes' — Product), collaborate across family workshops where some carve and others paint intricate natural-pigment patterns (Practice), and artisan Rosalía Méndez explains that each piece honors family memory and careful stewardship of local copal trees (Perspective). Which Spanish statement links all three P's accurately?",
      choices: [
        "Los alebrijes de madera de copal se venden únicamente en aeropuertos internacionales porque las familias artesanas ya abandonaron los talleres comunitarios de Oaxaca.",
        "La perspectiva local consiste en tallar la madera con máquinas industriales para producir figuras exactamente idénticas en fábricas grandes durante el verano.",
        "En San Martín Tilcajete, las figuras de copal (producto) se hacen en talleres familiares (práctica), reflejando memoria familiar y cuidado del entorno según Rosalía Méndez (perspectiva).",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each cultural detail from an attributed profile of 'la ronda del mate' in Montevideo, Uruguay as a Product, a Practice, or a Perspective.",
      pairs: [
        ["El mate de calabaza y la bombilla metálica", "Product (object)"],
        ["Pasar el mismo mate en círculo entre amigos sin revolver la bombilla", "Practice (shared action)"],
        ["Un estudiante explica que compartir el mate simboliza confianza e igualdad", "Perspective (participant value)"],
        ["El termo con agua caliente a temperatura justa", "Product (object)"],
      ],
    },
    check: {
      prompt:
        "A student writes a 3P slide about 'las fallas' in Valencia, Spain, listing 'Product: giant satirical papier-mâché monuments; Practice: neighborhood associations ('casales') build and parade them before burning them on March 19.' Which Perspective statement is properly attributed and culturally respectful?",
      choices: [
        "According to local fallero artisans interviewed in Valencia, burning the monuments symbolizes renewal, community humor, and letting go of the past year.",
        "Every person in Spain believes fire is the only way to celebrate spring and refuses to preserve visual artwork anywhere in the country.",
        "Neighborhood associations spend months building wooden frames purely because storage warehouses in Valencia lack space for art.",
      ],
      correct: 0,
    },
    reteach:
      "Picture the 3P model as a triangle with arrows connecting all three corners: Top corner = Product (What can you hold, see, hear, or eat?). Bottom-left corner = Practice (How do community members make, share, or use it together?). Bottom-right corner = Perspective (Why does a named participant say it matters?). Always phrase the Perspective with an attribution cue—'Según [nombre]...', 'Para los participantes de [lugar]...'—so you honor community voices rather than stereotyping.",
    transfer: {
      setting: "curating a heritage museum label",
      prompt:
        "You are writing a bilingual museum card about 'los cajones peruanos' (wooden percussion boxes developed by Afro-Peruvian communities in coastal Peru). Local percussionist Martín Campos shares that playing the cajón in neighborhood 'peñas' keeps Afro-Peruvian rhythm and resilience alive across generations. Which museum caption connects Product, Practice, and Perspective?",
      choices: [
        "El cajón de madera (producto) se toca colectivamente en peñas costeras (práctica), manteniendo vivos el ritmo y la memoria afroperuana según Martín Campos (perspectiva).",
        "El cajón es una caja rectangular de madera que mide cuarenta y cinco centímetros de alto y se fabrica en talleres costeros desde hace muchos años.",
        "En las peñas de Lima siempre se sirven platos marinos tradicionales mientras los visitantes escuchan guitarra acústica y canciones criollas durante la velada.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A classmate researches 'las posadas' in a parish community in Puebla, Mexico: Product = paper lanterns ('faroles') and star-shaped piñatas; Practice = neighbors walk house to house singing call-and-response verses before sharing warm 'ponche'; Participant interview (Doña Teresa): 'Abrir la puerta a los vecinos cada diciembre nos recuerda la importancia de la hospitalidad compartida.' Which presentation summary connects all three elements faithfully?",
      choices: [
        "In Puebla, every resident must buy identical store-made piñatas because singing outdoors is required by city law every December.",
        "In this Puebla neighborhood, lanterns and piñatas (products) support nightly processional songs and shared ponche (practice), expressing hospitality as Doña Teresa describes (perspective).",
        "Warm fruit ponche is served in winter across Puebla because local markets sell cinnamon, tejocotes, and guavas in December.",
      ],
      correct: 1,
      rubric: {
        what: "connected a community's product, practice, and participant-attributed perspective in Spanish without essentializing",
        notYet:
          "Describes only a physical object or asserts a sweeping national stereotype instead of linking a community practice to an attributed perspective.",
        partly:
          "Pairs the product and practice accurately from the community profile, then connects them to the participant's stated value after a cue.",
        yes: "Integrates product, practice, and attributed participant perspective accurately via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.realtime-note-taking": {
    materials:
      "structured Spanish Cornell-style listening sheets, high-frequency Spanish note abbreviations chart (ej., pág., info., aprox., c/, s/, ->), captions/replay controls, and digital or AAC keyword pads",
    stimulus:
      "Audio de clase de historia ambiental (con subtítulos y pausa disponible — Profesora Ríos, Bogotá): 'Hoy examinaremos tres causas de la pérdida de humedales en la sabana de Bogotá desde 1950: primero, el crecimiento urbano sin planificación; segundo, el desvío de arroyos para uso agrícola; y tercero, la acumulación de residuos sólidos. Sin embargo, desde 2015, brigadas escolares y vecinos han recuperado quince hectáreas mediante siembra de juncos nativos y senderos educativos.'",
    teach:
      "Taking functional notes in Spanish during a live explanation or captioned audio clip does not mean transcribing every word verbatim. Instead, you capture structural anchors—key nouns, infinitive verbs, dates, quantities, and cause-effect arrows—while preserving meaning-changing Spanish letters like 'ñ' and critical accents (such as 'año', 'río', 'sabana'). Standard Spanish shorthand symbols ('ej.' = ejemplo, '->' = produce/lleva a, 'c/' = con, '3 causas:') let you record every core point calmly using pen, keyboard, word tiles, or AAC keywords, and then verify details with captions or replay.",
    guided: {
      prompt:
        "While listening to Profesora Ríos's talk on Bogotá wetlands (with pause/captions available), which set of Spanish keyword notes captures the main structure without trying to transcribe full sentences?",
      choices: [
        "Hoy examinaremos tres palabras muy interesantes de la profesora Ríos sobre la historia de un parque bonito de Bogotá y sus caminos.",
        "En 1950 la profesora Ríos plantó quince árboles nativos en la sabana y publicó un manual completo sobre arquitectura de ríos urbanos.",
        "Humedales Bogotá (1950): 3 causas pérdida (crec. urbano, desvío arroyos, residuos); desde 2015: escuelas + vecinos -> +15 ha (juncos).",
      ],
      correct: 2,
      hint: "Look for concise Spanish keywords, dates, numbers, and arrows that preserve all three causes plus the 2015 recovery detail.",
    },
    practice: {
      prompt:
        "You notice a classmate copying every article and preposition word for word while listening to a Spanish science talk, causing them to miss the second half of the explanation. Which note-taking adjustment helps them capture the complete talk cleanly?",
      choices: [
        "Use structured Spanish keyword headings, numbers, and arrows ('Causas:', '-> Resultados:'), keeping key nouns, dates, and accents.",
        "Stop writing in Spanish completely during the talk and wait until next week to reconstruct the science concepts from memory alone.",
        "Copy only the speaker's opening greeting in neat lettering while leaving out dates, percentages, and cause-effect relationships.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each full Spanish lecture phrase to its clearest compact keyword note.",
      pairs: [
        ["desde mil novecientos cincuenta hasta la actualidad", "1950 -> hoy"],
        ["por ejemplo, la siembra de juncos nativos", "ej.: siembra juncos nativos"],
        ["recuperación de quince hectáreas con ayuda vecinal", "recup. 15 ha c/ vecinos"],
        ["sin embargo, todavía faltan fondos municipales", "pero faltan fondos munic."],
      ],
    },
    check: {
      prompt:
        "Read this short biology clip from Salamanca, Spain: 'Las abejas silvestres polinizan aproximadamente el 75 % de los cultivos frutales locales; para protegerlas, los agricultores dejan franjas de flores autóctonas sin pesticidas.' Which Spanish note captures every essential fact accurately?",
      choices: [
        "Abejas domest. = 25 % frutas; agricultores quitan flores silvestres cada primavera.",
        "Abejas silvestres -> polinizan aprox. 75 % cultivos frutales; protección: franjas flores autóctonas s/ pesticidas.",
        "En Salamanca los agricultores venden miel orgánica a setenta y cinco escuelas locales.",
      ],
      correct: 1,
    },
    reteach:
      "Use the 3-Anchor Spanish Note Grid whenever you listen to an explanation or read along with captions: Column 1 = Topic + Date/Number ('Humedales, 1950 / 2015 / 15 ha'); Column 2 = Key Nouns + Verbs without filler words ('desvío arroyos', 'siembra juncos'); Column 3 = Connections using arrows ('->' for result, '+' for combined factors, 's/' for 'sin'). Leaving out filler words like 'hoy examinaremos' gives your hand or keyboard space to capture every accurate Spanish term cleanly.",
    transfer: {
      setting: "during a museum audio guide",
      prompt:
        "At a mural exhibit in Mexico City, the Spanish audio guide states: 'Entre 1922 y 1928, los muralistas pintaron muros públicos usando la técnica al fresco —pigmentos minerales sobre cal húmeda— para acercar la historia nacional a toda la población.' Which notebook entry preserves all four key points concisely?",
      choices: [
        "1922–1928: muralistas -> muros públicos; al fresco (pigmentos minerales + cal húmeda); fin: acercar historia al público.",
        "El museo tiene muros altos pintados en 1982 con pintura acrílica comercial destinada exclusivamente a coleccionistas privados.",
        "Entre los murales hay muchos colores brillantes y los visitantes recorren dos galerías principales cerca de la entrada.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to or read this Spanish geography briefing from Lima, Peru: 'En la costa desértica de Lima, los atrapanieblas —mallas verticales instaladas en las lomas— recogen entre 200 y 400 litros de agua diarios por panel durante el invierno para regar huertos comunitarios.' Which set of target-script notes is both concise and completely faithful?",
      choices: [
        "Lima costa: lomas reciben 4,000 litros diarios de lluvia veraniega que abastecen lagos naturales cercanos.",
        "En invierno muchas familias visitan las playas de Lima para caminar por el malecón y observar el océano.",
        "Lima (desierto): atrapanieblas (mallas en lomas) -> 200–400 L/día por panel en invierno -> riego de huertos.",
      ],
      correct: 2,
      rubric: {
        what: "captured essential concepts, quantities, and relationships in concise, legible Spanish keyword notes",
        notYet:
          "Attempts to copy opening filler words verbatim while omitting core Spanish terms, numbers, or cause-effect links.",
        partly:
          "Records key Spanish topic words accurately but drops a key number, date, or linking arrow until reviewing the transcript.",
        yes: "Organizes key Spanish nouns, quantities, abbreviations, and logical arrows accurately via handwriting, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.9.solve-everyday-problem": {
    materials:
      "Spanish problem-solving dialogue cards (identifying the issue, verifying facts, proposing a fix), lost-and-found/schedule scenario strips, and AAC communication frames",
    stimulus:
      "Mensajes entre compañeros del club de debate (preparatoria en Los Ángeles): CARLOS: 'Oye, Elena, llegué al salón 210 a las 3:30 para el ensayo, pero está cerrado con llave y no encuentro la carpeta verde con nuestras tarjetas.' ELENA: '¡Qué confusión! El profesor Ramírez movió el ensayo a la biblioteca porque hoy reparan el proyector del 210. Y la carpeta verde la guardé yo ayer en mi casillero para imprimir dos copias más.' CARLOS: '¡Qué alivio! ¿Nos vemos frente a la biblioteca en diez minutos para revisar las tarjetas?' ELENA: 'Perfecto, te espero junto a la mesa de revistas.'",
    teach:
      "Solving an everyday mix-up in Spanish—like a missing binder, a room change, or a miscommunication over meeting times—works through three cooperative turns: (1) State the specific problem calmly with concrete details ('llegué al salón 210', 'no encuentro la carpeta verde'); (2) Check what each person knows ('el profesor movió el ensayo', 'la guardé yo en mi casillero'); and (3) Confirm a clear next step ('¿Nos vemos frente a la biblioteca...?'). Clear Spanish verification questions—'¿Dónde la dejaste?', '¿A qué hora te conviene?', '¿Te parece si...?'—turn confusion into an agreed plan without blame.",
    guided: {
      prompt:
        "Review Carlos and Elena's messages about the debate rehearsal mix-up. Which two pieces of information from Elena solve both parts of Carlos's problem?",
      choices: [
        "Rehearsal moved to the library because Room 210's projector is under repair, and Elena kept the green folder in her locker to make copies.",
        "Profesor Ramírez canceled debate practice for the entire month, and the green folder was left on the school bus.",
        "Room 210 opens at 4:30 p.m., and Carlos needs to rewrite every debate card from scratch before tomorrow.",
      ],
      correct: 0,
      hint: "Look closely at Elena's first reply—it answers both why the room is locked and where the green folder is.",
    },
    practice: {
      prompt:
        "Imagine you and a partner are preparing a science display in Spanish, and you realize the poster board is missing at school. Which Spanish question starts a constructive fact-check with your partner?",
      choices: [
        "Nunca traes nada a tiempo y ahora nuestro cartel va a quedar completamente arruinado.",
        "No encuentro la cartulina en el aula de ciencias; ¿la dejaste en tu casillero o todavía está en el taller de arte?",
        "La cartulina cuesta tres dólares en la papelería del centro y viene en colores azul, blanco y verde.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish troubleshooting utterance to its stage in resolving an everyday mix-up.",
      pairs: [
        ["Llegué a la parada norte, pero aquí no pasa el autobús 14.", "States the specific problem"],
        ["¿Revisaste si hoy hay desvío por obras en la avenida?", "Checks shared information"],
        ["¿Te parece si caminamos a la estación central y nos encontramos allí?", "Proposes a practical fix"],
        ["De acuerdo, te aviso por mensaje en cuanto llegue a la entrada.", "Confirms the agreed plan"],
      ],
    },
    check: {
      prompt:
        "At a school music rehearsal in San Juan, your partner messages: 'Traje las partituras de guitarra, pero me equivoqué y agarré las del concierto de otoño en vez de las nuevas.' Which Spanish reply moves straight to a practical solution?",
      choices: [
        "El concierto de otoño fue en octubre y asistieron muchos familiares al auditorio principal.",
        "Qué mala suerte que trajeras la carpeta equivocada; supongo que hoy no podremos ensayar nada.",
        "No pasa nada: tengo el archivo PDF en mi tableta; ¿puedes acercarte cinco minutos antes para imprimir dos copias en la oficina?",
      ],
      correct: 2,
    },
    reteach:
      "When a Spanish mix-up happens—a lost item, double-booked time, or wrong room—follow the 3-Step Fix Loop: (1) Describe what you see ('No encuentro...', 'El horario dice...'); (2) Ask a checking question ('¿Sabes si...?', '¿La guardaste en...?'); (3) Offer and confirm one clear workaround ('¿Qué tal si...?', 'Nos vemos en...'). Practicing those three sentence starters via speech, chat, AAC, or tiles makes everyday problem-solving calm and clear.",
    transfer: {
      setting: "at a community volunteer shift",
      prompt:
        "You arrive at a neighborhood food pantry in Tucson for a 9:00 a.m. shift, but your volunteer partner texts: 'A mí me apuntaron para el turno de las 11:00; ¿crees que hubo un error en la lista?' Which Spanish reply verifies the schedule and proposes a workable solution?",
      choices: [
        "Los bancos de alimentos ayudan a muchas familias locales con verduras frescas durante el año entero.",
        "Voy a revisar la hoja con la coordinadora ahora mismo; si puedes venir a las 10:00, cubrimos juntos la hora pico y te aviso en cuanto me confirme.",
        "El horario siempre cambia sin avisar, así que mejor regresamos a casa y preguntamos la próxima semana.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this everyday mix-up in Madrid: SOFÍA: 'Dejé mi carné de la biblioteca en la mesa de estudio del segundo piso y ya bajé a la entrada, pero mi tren sale en quince minutos.' MATEO (aún en el segundo piso): 'Acabo de verlo junto a la lámpara verde.' Which closing exchange by Sofía resolves the situation clearly and courteously?",
      choices: [
        "¡Muchísimas gracias, Mateo! ¿Podrías dejarlo en el mostrador a mi nombre o dármelo mañana antes de clase?",
        "La lámpara verde del segundo piso ilumina muy bien los libros de historia moderna junto a la ventana.",
        "Qué raro que se quedara allí, porque ayer fui al gimnasio municipal con mis primas después de estudiar.",
      ],
      correct: 0,
      rubric: {
        what: "resolved a practical schedule or lost-item mix-up in Spanish through fact-checking questions and a confirmed workaround",
        notYet:
          "Makes an off-topic comment or stops at complaining about the mix-up without checking facts or proposing a fix.",
        partly:
          "Identifies the cause of the mix-up accurately in Spanish, then adds a concrete next step when prompted.",
        yes: "Checks shared details and confirms a practical, courteous fix in Spanish via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  // =========================================================================
  // GRADE 10 (15 skills)
  // =========================================================================

  "aivo.world-languages.10.community-project-contribution": {
    materials:
      "bilingual community-event role sheets (Rol / Entregable / Fecha / Destinatarios), Spanish collaboration phrases (Me encargo de..., ¿Podría confirmar si...?), and accessible design checklists",
    stimulus:
      "Convocatoria de voluntariado juvenil — Feria Comunitaria de Salud y Lectura (Barrio de Washington Heights, Nueva York): 'Buscamos estudiantes de 10.º grado para tareas concretas y acotadas durante el evento del sábado 18 de octubre: (A) Diseñar carteles bilingües de señalización con tipografía legible para las mesas de vacunación y biblioteca móvil; (B) Apoyar en la mesa de bienvenida entregando horarios impresos y señalando rutas accesibles; (C) Revisar un folleto de tres pasos sobre cómo obtener tarjeta de biblioteca, verificando claridad en español antes de imprimirlo.'",
    teach:
      "Contributing meaningfully to a Spanish-speaking community event starts with scoping a realistic, concrete role with the organizers and delivering a usable product—not promising vague help or overstepping your training. Notice how the Washington Heights organizer lists bounded tasks: creating legible directional signage, distributing schedules at a welcome desk, or checking plain-language library instructions. Using clear Spanish agreement frames—'Me encargo de preparar...', '¿Le parece bien si envío el borrador el miércoles para su revisión?', and 'Puedo colaborar por voz, texto o tablero visual'—sets honest boundaries and ensures the community actually gets something ready to use.",
    guided: {
      prompt:
        "You want to contribute to the Washington Heights community fair using your Spanish and graphic-design strengths without overcommitting. Which offer defines a bounded role and concrete deliverable?",
      choices: [
        "Me encargo de diseñar cuatro carteles bilingües de señalización en letra grande y enviar el borrador el miércoles para que el comité los apruebe.",
        "Me ofrezco a dirigir toda la clínica médica y traducir diagnósticos clínicos especializados durante ocho horas sin supervisión.",
        "Estaré cerca de la plaza el sábado por la tarde por si acaso a alguien se le ocurre alguna tarea general de último momento.",
      ],
      correct: 0,
      hint: "Look for a bounded task from the organizer's list paired with a clear deliverable and a review check-in.",
    },
    practice: {
      prompt:
        "Why is offering to review the three-step library card brochure with a committee check-in more responsible than offering to interpret private medical consultations at the same fair?",
      choices: [
        "Because public libraries in New York rarely print bilingual brochures in English or Spanish for neighborhood families to read.",
        "Because reviewing plain-language library flyers fits a student's training, whereas medical interpreting requires certified staff.",
        "Because volunteering at a community welcome table takes fewer weekend hours than sitting beside a mobile neighborhood library van.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish coordination message from a community project to the teamwork function it fulfills.",
      pairs: [
        ["Me gustaría encargarme del folleto bilingüe de horarios.", "Claims a defined, realistic role"],
        ["¿Qué tamaño de letra y qué datos obligatorios debe incluir?", "Clarifies deliverable criteria with organizers"],
        ["Le comparto la versión preliminar hoy para recibir sus correcciones.", "Submits work for community verification"],
        ["Aquí tiene los cincuenta folletos impresos y el archivo digital editable.", "Delivers a usable final artifact"],
      ],
    },
    check: {
      prompt:
        "A neighborhood youth center in Miami asks your Spanish class to help with an intergenerational storytelling afternoon. A classmate writes: 'Podemos ayudar con el evento si nos dicen qué hacer.' How should you sharpen that reply into a concrete Spanish commitment?",
      choices: [
        "Withdraw the offer to participate and suggest that the neighborhood center visit your high school instead next spring.",
        "Promise to raise money, cater refreshments, and film the entire neighborhood storytelling festival independently by morning.",
        "Offer a bounded role—such as drafting large-print bilingual conversation cards and sharing a draft early for staff approval.",
      ],
      correct: 2,
    },
    reteach:
      "Frame every target-language community contribution around three concrete anchors: (1) Scope — pick one specific job within your skills (signage, tutoring vocabulary practice, event guide, or hospitality desk); (2) Deliverable — state clearly what usable item or service members will have in hand; (3) Verification — ask the community organizer to review your Spanish phrasing before final printing or posting. Respecting scope and review builds lasting community trust.",
    transfer: {
      setting: "supporting a bilingual book drive",
      prompt:
        "A community center in Pilsen, Chicago is organizing a bilingual children's book drive and needs help labeling donation bins by age group and writing a one-page family flyer. Which Spanish message establishes your role and next step clearly?",
      choices: [
        "Puedo crear las etiquetas por edad y el volante de una página; se los envío el jueves para confirmar fechas antes de imprimir.",
        "Me encantan los libros infantiles en español y espero que mucha gente done novelas antiguas al centro durante el año entero.",
        "Voy a cambiar las categorías del centro comunitario sin consultar y llevaré el volante impreso el mismo sábado del evento.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your Spanish class partners with a senior center in San Antonio to create bilingual phone-safety tip cards. Which action plan best demonstrates agreeing on a bounded role and delivering a usable product?",
      choices: [
        "Write technical cybersecurity manuals in English only without checking whether residents understand the terms or layout.",
        "Confirm three safety tips with staff, draft large-print bilingual cards, apply feedback, and deliver printed and digital copies.",
        "Ask the senior center coordinators to design and translate every card themselves so students attend only the refreshment hour.",
      ],
      correct: 1,
      rubric: {
        what: "negotiated a realistic, bounded Spanish community role and delivered a reviewed, usable artifact",
        notYet:
          "Offers vague availability or volunteers for high-stakes professional duties outside student scope without specifying a deliverable.",
        partly:
          "Identifies a helpful Spanish community task but omits either organizer verification or a concrete delivery plan.",
        yes: "Defines a bounded scope, confirms organizer needs, and plans a verified usable deliverable via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.detect-speaker-attitude": {
    materials:
      "captioned Spanish audio scripts with prosody annotations (tono, énfasis, pausa), attitude-evidence charts (Clue 1: Delivery / Clue 2: Word Choice), and AAC stance cards",
    stimulus:
      "Diálogo grabado (podcast estudiantil de Rosario, Argentina — con subtítulos y notas de entonación): LUCAS: '¿Viste el nuevo horario del gimnasio escolar? Ahora abre a las seis y media de la mañana y cierra a las cuatro.' MARTINA (con pausa breve y tono descendente irónico): '¡Ah, sí, qué genialidad! Justo cuando salimos de laboratorio a las cuatro y cuarto ya estará cerrado con candado. Dudo mucho que la mayoría de los cursos pueda aprovecharlo así.'",
    teach:
      "In Grade 10 Spanish listening, a single literal phrase like '¡Qué genialidad!' (What a brilliant idea!) can mean the exact opposite of its dictionary definition. To verify a speaker's true attitude—approval, skepticism, relief, or irony—always cross-check two independent clues: (1) Delivery cues such as pauses, sighing, emphasis, or flattened falling pitch; and (2) Surrounding lexical and grammatical clues such as contrast facts ('justo cuando salimos... ya estará cerrado') or explicit doubt verbs triggering subjunctive ('Dudo mucho que... pueda'). Checking both clues protects you from misreading sarcasm or polite hesitation.",
    guided: {
      prompt:
        "Examine Martina's response in the Rosario podcast transcript. Which pair of clues confirms that Martina is skeptical and ironic rather than genuinely thrilled?",
      choices: [
        "She uses an exclamation point around '¡qué genialidad!' and mentions the science lab by name.",
        "Her paused, falling ironic tone pairs with her pointing out the 4:15 lock-out conflict and saying 'Dudo mucho que... pueda aprovecharlo.'",
        "Lucas says the gym opens at 6:30 a.m., which automatically means every high-school student dislikes morning exercise.",
      ],
      correct: 1,
      hint: "Combine how Martina delivers the line (intonation note) with the concrete objection and doubt phrase that follow it.",
    },
    practice: {
      prompt:
        "Listen to or read this captioned radio interview from Madrid: PERIODISTA: '¿Cree que el nuevo carril bici reducirá los atascos este mes?' VECINA (sonriendo, con voz firme y ascendente): 'Bueno, al principio tenía mis dudas, no lo niego; pero desde que lo inauguraron, mi hija llega al instituto sin peligro y hoy mismo vi el doble de ciclistas. Mereció totalmente la pena.' What is the neighbor's current stance, and which two clues prove it?",
      choices: [
        "Strong disapproval, proved by her saying 'al principio tenía mis dudas' and mentioning morning traffic jams.",
        "Total indifference, proved by her refusing to mention how her daughter commutes to school each morning.",
        "Genuine approval, proved by her firm upbeat voice plus her closing evidence ('llega sin peligro', 'mereció totalmente la pena').",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish phrase plus context cue into whether it signals genuine approval or polite skepticism/doubt.",
      pairs: [
        ["'No me convence por completo, la verdad' (pausa larga y voz baja)", "Signals skepticism or doubt"],
        ["'Bueno... ya veremos si alcanza el presupuesto' (suspiro breve)", "Signals skepticism or doubt"],
        ["'¡Por fin escucharon nuestra propuesta!' (énfasis cálido y firme)", "Signals genuine approval"],
        ["'Me parece un acierto rotundo porque beneficia al barrio entero' (tono entusiasta)", "Signals genuine approval"],
      ],
    },
    check: {
      prompt:
        "In a captioned interview from Lima, Peru, a student discusses a proposed school phone locker policy: 'Entiendo por qué proponen guardar los celulares, pero honestamente no creo que poner candados en la entrada resuelva las distracciones si tampoco cambian la dinámica de clase.' What attitude does the speaker convey?",
      choices: [
        "Measured skepticism: acknowledges the goal ('Entiendo por qué...') but doubts the solution ('no creo que... resuelva').",
        "Unconditional support: enthusiastically endorses buying entrance lockers for every floor right away.",
        "Hostile anger: rejects every school rule and refuses to recognize any reason behind the proposal.",
      ],
      correct: 0,
    },
    reteach:
      "Never judge a Spanish speaker's attitude from one isolated adjective! Use the Two-Clue Cross-Check: Clue 1 — Check delivery (pause, sigh, ironic stress, warm emphasis, or hesitation words like 'bueno...', 'pues...'). Clue 2 — Check the surrounding evidence and stance verbs ('dudo que...', 'no creo que...', 'me preocupa que...' vs. 'me alegra que...', 'merece la pena'). When Clue 1 and Clue 2 point in the same direction, your interpretation stands on solid proof.",
    transfer: {
      setting: "evaluating a city council clip",
      prompt:
        "You watch a captioned neighborhood meeting clip from San Antonio where a resident responds to a new bus route: (hablando despacio, frunciendo el ceño) 'Nos prometieron frecuencias cada diez minutos, ¿verdad? Sin embargo, el mapa nuevo quita la parada frente a la clínica comunitaria. Habría que pensarlo dos veces antes de aprobarlo.' How should you log the speaker's stance?",
      choices: [
        "Enthusiastic endorsement, because the speaker repeats the ten-minute frequency promise printed in the city transit brochure.",
        "Concerned opposition, shown by slow hesitant delivery, citing the removed clinic stop, and urging reconsideration ('pensarlo dos veces').",
        "Playful joking, because the speaker asks '¿verdad?' as a humorous icebreaker before voting to approve the new route.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Analyze this captioned clip from a Mexican youth tech review: CONDUCTOR (riendo brevemente con tono seco): 'Claro, la aplicación te cobra una suscripción mensual solo para cambiar el color del fondo; una inversión indispensable, ¿no? En serio, mejor quédense con la versión gratuita.' Which interpretation checks the speaker's stance accurately against two clues?",
      choices: [
        "Sincere recommendation, because the host laughs warmly and praises the paid background color as 'una inversión indispensable' for users.",
        "Neutral reporting, because the host avoids expressing any personal view about which version of the application viewers ought to choose.",
        "Sarcastic dismissal, confirmed by his dry ironic laugh paired with mocking the paid color fee and advising viewers to keep the free app.",
      ],
      correct: 2,
      rubric: {
        what: "verified a Spanish speaker's attitude or irony by cross-checking both delivery cues and surrounding lexical/grammatical evidence",
        notYet:
          "Takes an ironic Spanish exclamation literally without checking the speaker's tone cues or the contradicting clause that follows.",
        partly:
          "Identifies the speaker's true stance accurately but supports the conclusion with only one clue rather than both delivery and wording.",
        yes: "Cross-checks delivery cues and explicit Spanish wording/subjunctive stance markers via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.edit-script-errors": {
    materials:
      "Spanish orthographic editing checklists (tildes diacríticas, acentuación verbal, ñ vs. n, b/v homophones, ¿¡ punctuation), peer-feedback sentence frames, and color-coded proofread strips",
    stimulus:
      "Borrador de compañero para la revista escolar (Bogotá, Colombia): 'El ano pasado mi hermana hablo con el director para preguntar si podia abrir un club de fotografia. Tu sabes que el tiene muchas ideas, pero mas importante es que nadie tubo dudas sobre su proyecto. Que buena noticia fue para todos!'",
    teach:
      "Editing a peer's Spanish draft goes far beyond circling red marks—you explain clearly HOW each spelling, diacritic, or punctuation error alters the reader's intended meaning. Look at the draft above: omitting the tilde on 'año' produces 'ano' (a completely different word); dropping the accent on 'habló' flips past third-person 'she spoke' into present first-person 'I speak' ('hablo'); 'él' (he) needs a diacritic tilde to distinguish it from the article 'el' (the); 'tubo' (pipe) is a homophone confusion for 'tuvo' (had, from 'tener'); and Spanish exclamations require an opening inverted mark '¡' plus 'Qué' with an accent.",
    guided: {
      prompt:
        "You are giving peer feedback on the sentence 'El ano pasado mi hermana hablo con el director.' Which explanation clearly tells your classmate why BOTH diacritic fixes matter for meaning?",
      choices: [
        "Add accents randomly to every noun in the sentence so the paragraph looks more formal for the school magazine.",
        "Keep 'hablo' without an accent because Spanish past-tense verbs only take accent marks in plural forms.",
        "Replace 'ano' with 'año' so the word means 'year', and change 'hablo' to 'habló' so the verb means 'she spoke' (past) rather than 'I speak' (present).",
      ],
      correct: 2,
      hint: "Focus on how both the 'ñ' and the final-syllable accent on 'habló' directly change what the words mean.",
    },
    practice: {
      prompt:
        "In the same peer draft, the writer typed: 'nadie tubo dudas sobre su proyecto.' Which peer-edit note diagnoses and explains this script error accurately?",
      choices: [
        "Change 'tubo' to 'tuvo' (preterite of 'tener', to have), because 'tubo' with 'b' is the noun meaning a tube or pipe.",
        "Change 'tubo' to 'túbo' with an accent mark because every preterite verb in Spanish requires a written tilde.",
        "Leave 'tubo' unchanged because 'b' and 'v' are interchangeable in formal Spanish magazine writing.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish script correction to the exact meaning distinction it preserves for a reader.",
      pairs: [
        ["sí (en lugar de 'si')", "Distinguishes 'yes' from conditional 'if'"],
        ["él (en lugar de 'el')", "Distinguishes pronoun 'he' from article 'the'"],
        ["¡Qué buena noticia! (en lugar de 'Que buena noticia!')", "Marks an exclamation properly with opening '¡' and stressed 'Qué'"],
        ["a ver (en lugar de 'haber')", "Distinguishes 'let's see' from the auxiliary verb 'to have/exist'"],
      ],
    },
    check: {
      prompt:
        "A classmate writes in a formal club summary: 'Mi amigo compro mas libros para tu biblioteca, pero el no sabe cuando llegaran.' Which set of four diacritic fixes restores accurate Spanish meaning and stress?",
      choices: [
        "compro (unchanged), más ('but'), tú ('your'), cúando (first-syllable accent).",
        "compró (past 'he bought'), más ('more'), él ('he'), cuándo/llegarán (question + future).",
        "compró (future 'will buy'), mas ('more'), el (unchanged), llegaran (present tense).",
      ],
      correct: 1,
    },
    reteach:
      "When explaining a Spanish script edit to a classmate, use the 3-Part Peer Coach Frame: (1) Point to the exact spot ('Aquí escribiste hablo / tubo / el'); (2) Show the meaning shift ('Sin tilde significa yo hablo en presente; con b significa un tubo metálico'); (3) Give the clean fix ('Con tilde en la o —habló— indica pasado de ella'). Explaining the 'why' turns proofreading into genuine Spanish mastery instead of guesswork.",
    transfer: {
      setting: "editing a bilingual theater program",
      prompt:
        "Before printing a Spanish theater program in Los Angeles, you spot this line: 'El publico canto cuando entro la actriz, y despues pregunto si habra otra funcion manana.' Which peer-edit note explains the essential fixes accurately?",
      choices: [
        "Delete 'cuando' and 'si' from the program line because conjunctions do not belong inside formal printed event summaries.",
        "Add accents only to 'actriz' and 'otra' because words ending in consonants or vowels always require marks in Spanish.",
        "Fix 'público' (audience), past verbs 'cantó/entró/preguntó', accents 'después/habrá/función', and 'ñ' in 'mañana'.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Wait—check your peer's draft sentence carefully: 'Si, te traje el te verde que pediste, pero todavia no se donde esta tu carpeta.' Which peer explanation correctly identifies why three specific words need diacritic tildes while two look-alike words must stay WITHOUT tildes?",
      choices: [
        "'Sí' (yes), 'té' (tea), 'sé' (know) plus 'todavía/dónde/está' need tildes, while 'te', 'el', and 'tu' stay unmarked.",
        "Every short one-syllable word in Spanish—including 'te', 'el', 'tu', and 'que'—requires a written accent mark in formal prose.",
        "Remove every accent mark from the draft because Spanish readers can always tell 'te' (tea) from 'te' (pronoun) by context.",
      ],
      correct: 0,
      rubric: {
        what: "diagnosed Spanish spelling, diacritic, homophone, and punctuation errors and explained how each fix alters meaning",
        notYet:
          "Adds accents arbitrarily or corrects a word without explaining how the mark or letter changes the intended Spanish message.",
        partly:
          "Identifies the needed Spanish script correction accurately, then articulates the exact meaning shift when prompted.",
        yes: "Locates diacritic, homophone, and punctuation errors and explains the meaning impact of each fix via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.interpret-digital-shorthand": {
    materials:
      "authentic Spanish texting shorthand reference tables (xq/pq, tmb, xfa, ntp, finde, q, d, salu2), chat-to-formal expansion sheets, and AAC/digital rewriting frames",
    stimulus:
      "Chat grupal de estudio (estudiantes de 10.º grado en Ciudad de México): DANI: 'Holaa, q onda! Xfa confirmen si nos vemos mañana x la tarde en la biblio xq tmb tengo q llevar las copias d historia.' VALE: 'Siii, ntp! Yo llego a las 4, tmb llevo la compu. El finde repasamos lo q falte, salu2!'",
    teach:
      "Informal Spanish digital chats compress high-frequency words using phonetic cues and abbreviations: 'x' stands for 'por' ('xq' = porque, 'xfa' = por favor, 'x la tarde' = por la tarde), consonants stand in for familiar words ('q' = que, 'd' = de, 'tmb' = también, 'ntp' = no te preocupes), numbers replace syllables ('salu2' = saludos), and nouns clip ('biblio' = biblioteca, 'compu' = computadora, 'finde' = fin de semana). Knowing these conventions lets you read peer messages smoothly AND expand them into clear standard Spanish for teachers, family members, or readers outside the group chat.",
    guided: {
      prompt:
        "You need to share Dani's message from the Mexico City study chat with a parent who does not read texting shorthand. Which expansion translates Dani's message accurately into standard Spanish?",
      choices: [
        "Hola, por favor confirmen si nos vemos mañana por la tarde en la biblioteca, porque también tengo que llevar las copias de historia.",
        "Hola, cancelamos la reunión de mañana por la tarde en la biblioteca porque nadie encontró las copias de historia.",
        "Hola, confirmen por teléfono si el profesor de historia vendrá a la biblioteca durante el próximo fin de semana.",
      ],
      correct: 0,
      hint: "Expand 'xfa' (por favor), 'x la tarde' (por la tarde), 'biblio' (biblioteca), 'xq' (porque), 'tmb' (también), and 'd' (de).",
    },
    practice: {
      prompt:
        "Now expand Vale's reply ('Siii, ntp! Yo llego a las 4, tmb llevo la compu. El finde repasamos lo q falte, salu2!') for a classmate's parent who wants to know the study plan.",
      choices: [
        "No puedo llegar a las cuatro porque mi computadora no funciona; nos vemos el lunes con dos saludos.",
        "No traigan computadoras a la biblioteca porque vamos a terminar el proyecto entero hoy antes de las cuatro.",
        "Sí, no te preocupes. Yo llego a las cuatro y también llevo la computadora. El fin de semana repasamos lo que falte. Saludos.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each common Spanish digital shorthand token to its full standard Spanish equivalent.",
      pairs: [
        ["xq / pq", "porque / por qué"],
        ["xfa / pf", "por favor"],
        ["ntp", "no te preocupes"],
        ["tmb / tb", "también"],
      ],
    },
    check: {
      prompt:
        "In a club chat in Madrid, a student posts: 'Alguien sabe dnde kda el aula d música? Voy tarde x el metro, grx!' Which standard Spanish rewrite preserves every detail accurately?",
      choices: [
        "¿Alguien sabe cuándo cierra el metro cerca de la escuela de música? Hoy no podré asistir, perdón.",
        "¿Alguien sabe dónde queda el aula de música? Voy tarde por el metro, gracias.",
        "¿Alguien sabe qué instrumento tocaremos hoy en el aula de música? Llegué temprano en metro, gracias.",
      ],
      correct: 1,
    },
    reteach:
      "Decode Spanish digital shorthand with three sound-based tricks: (1) Multiplication sign 'x' sounds like 'por' ('xq' = porque, 'xfa' = por favor, 'x el metro' = por el metro); (2) Missing vowels keep the skeleton consonants ('tmb' = también, 'dnde' = dónde, 'grx' = gracias, 'ntp' = no te preocupes); (3) Clipped words and numbers ('finde' = fin de semana, 'salu2' = saludos). When writing for someone outside the chat—a teacher, coach, or parent—always restore full spelling, tildes, and opening punctuation ('¿', '¡').",
    transfer: {
      setting: "relaying a club update to an advisor",
      prompt:
        "Your robotics captain in Guadalajara texts the team chat: 'Chicos, el profe dijo q la práctica d hoy pasa al lab 3 xq arreglan la luz del salón 12. Avisen a todos xfa, mil grx!' You must email this update to your faculty advisor. Which expanded Spanish message fits an email to a teacher?",
      choices: [
        "Profe, la práctica d hoy pasa al lab 3 xq arreglan la luz del salón 12, xfa avise a todos, salu2!",
        "Estimado profesor: El equipo canceló la práctica del laboratorio 3 debido a un problema con las computadoras del salón 12.",
        "Estimado profesor: Le informo que la práctica de hoy se trasladó al laboratorio 3 porque están reparando la iluminación del salón 12. Muchas gracias.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A bilingual volunteer in Miami receives this peer text about a Saturday mural shift: 'Oye, d acuerdo c/ la hora! Llevo brochas y agua xq hará calor; si llegas antes, guárdame sitio xfa. Nos vemos el finde, a2!' Which full standard Spanish expansion is accurate for the adult project coordinator?",
      choices: [
        "De acuerdo con la hora. Llevo brochas y agua porque hará calor; si llegas antes, guárdame un sitio, por favor. Nos vemos el fin de semana. Adiós.",
        "No estoy de acuerdo con la hora porque hace frío; llevaré dos botellas de pintura solamente el lunes. Adiós.",
        "Voy a guardar dos sitios en el mural aunque no pueda llevar brochas ni agua este sábado. Saludos.",
      ],
      correct: 0,
      rubric: {
        what: "decoded authentic Spanish texting shorthand accurately and expanded it into clear, audience-appropriate standard Spanish",
        notYet:
          "Misreads phonetic abbreviations like 'xq', 'ntp', or 'salu2' or leaves informal shorthand unexpanded for a formal reader.",
        partly:
          "Decodes most shorthand tokens accurately in Spanish, then restores missing standard punctuation and tildes after a review cue.",
        yes: "Expands Spanish abbreviations and digital conventions into accurate, well-punctuated standard Spanish via typing, voice, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.media-cultural-values": {
    materials:
      "Spanish ad/program analysis grids (Visual Choice / Verbal Choice / Target Value / Attribution), authentic media summaries, and AAC claim-evidence cards",
    stimulus:
      "Descripción de campaña publicitaria televisiva (emisión nacional en Colombia durante la temporada escolar, 2025 — marca de cuadernos y útiles): Escena 1: Tres generaciones (abuelo, madre y adolescente) forran cuadernos juntos en la mesa del comedor mientras suena un bambuco suave. Escena 2: El abuelo escribe la fecha en la primera página con letra cuidada y dice: 'Lo que aprendes con calma te acompaña toda la vida.' Eslogan final: 'Hecho en casa, pensado para tu futuro.'",
    teach:
      "Analyzing Spanish-language media—commercials, public-service spots, or youth series—means linking concrete creative choices to the cultural values producers expect their intended audience to care about, without claiming every viewer thinks identically. In the Colombian back-to-school ad above, the makers deliberately pair intergenerational teamwork (grandfather, mother, teen covering notebooks together) with a calm traditional musical backdrop ('bambuco') and a slogan linking home roots to future readiness. Pointing directly to those audiovisual details supports a grounded interpretation rather than an unsupported guess.",
    guided: {
      prompt:
        "Based on the Colombian notebook ad description, which interpretation is best supported by specific creative choices in the commercial?",
      choices: [
        "The ad expects viewers to focus primarily on low warehouse discounts and solo overnight shopping before school opens.",
        "Showing three generations prepping notebooks with 'Hecho en casa, pensado para tu futuro' appeals to family support in education.",
        "The commercial proves that every student across Colombia listens strictly to traditional bambuco recordings while studying.",
      ],
      correct: 1,
      hint: "Tie the value claim directly to both the visual scene (three generations at the table) and the spoken line/slogan.",
    },
    practice: {
      prompt:
        "Now analyze a public-service transit spot aired in Madrid, Spain: rapid split-screen shots show an office worker, a grandmother with a rolling shopping cart ('carrito de compra'), and two teens with skateboards all sharing the same low-floor electric bus, ending with 'Moverse sin humos es cuidarnos entre todos.' Which media choice best supports the interpretation that the campaign emphasizes shared civic stewardship?",
      choices: [
        "Pairing diverse daily riders across ages with the collective slogan 'cuidarnos entre todos' frames clean transit as a shared neighborhood responsibility.",
        "Featuring skateboards proves the city plans to replace all bus lanes with outdoor skateparks next autumn.",
        "Showing an office worker implies public buses in Madrid are intended strictly for corporate commuters.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific Spanish media production choice to the audience value it most directly signals.",
      pairs: [
        ["Mostrar abuelos y nietos cocinando juntos antes de una fiesta local", "Intergenerational continuity and hospitality"],
        ["Destacar el sello 'Agricultura local de proximidad' y nombres de granjas", "Trust in regional producers and sustainability"],
        ["Usar humor cotidiano sobre cortes de internet durante reuniones familiares", "Relatable shared experience and warmth"],
        ["Incluir subtítulos claros, lengua de señas y rampas visibles en el anuncio municipal", "Public commitment to community accessibility"],
      ],
    },
    check: {
      prompt:
        "A student analyzes a Mexican banking ad showing a small neighborhood bakery expanding with solar ovens after receiving a community loan, with the tagline 'Crecer sin perder tu barrio.' Which critique strengthens the student's analysis?",
      choices: [
        "Claim that every Mexican viewer owns a neighborhood bakery and rejects modern kitchen equipment outright.",
        "Ignore the tagline completely and focus strictly on counting how many loaves of bread sit on each shelf.",
        "Link the solar-oven bakery visual to the tagline to show the ad balances modern growth with neighborhood roots.",
      ],
      correct: 2,
    },
    reteach:
      "Support every cultural-media interpretation with the 2-Piece Evidence Bridge: 'The makers chose [specific visual, sound, or Spanish phrase], which signals they expect viewers in [specific community/context] to value [named value].' Always anchor your claim to an observable choice in the ad or show, and say 'the makers appeal to...' rather than 'every person in that country believes...'. That keeps your analysis sharp, evidence-based, and fair.",
    transfer: {
      setting: "in a media-literacy seminar",
      prompt:
        "A Spanish youth streaming series filmed in Buenos Aires opens every episode not in a classroom, but at a neighborhood 'club de barrio' where teens debate community murals, repair donated sports gear, and share mate after school. What supported claim can you contribute to the seminar?",
      choices: [
        "Setting recurring debates and mate in a 'club de barrio' signals creators expect viewers to see local clubs as civic hubs.",
        "Opening episodes at a sports club proves secondary schools in Buenos Aires do not offer afternoon classes or arts programs.",
        "Showing mate on screen confirms the streaming service was funded by a tea exporter rather than telling a youth story.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Examine a bilingual grocery campaign aired in El Paso, Texas: an animated map traces green chiles from nearby Mesilla Valley farms directly to a family kitchen where teens and parents switch comfortably between Spanish and English while reading grandma's handwritten recipe card. Tagline: 'De nuestra tierra a tu mesa, en tus propias palabras.' Which analysis best supports an interpretation of the ad's choices?",
      choices: [
        "The animated valley map suggests local shoppers prefer imported frozen produce over regional farms near El Paso.",
        "Pairing local farm sourcing, grandma's recipe, and natural bilingual talk appeals to regional pride and heritage.",
        "Using two languages in one commercial indicates the production staff forgot to finish translating the final script.",
      ],
      correct: 1,
      rubric: {
        what: "connected specific visual and verbal choices in Spanish-language media to attributed cultural values without stereotyping",
        notYet:
          "Makes a broad stereotype about an entire country or summarizes the plot without linking creative choices to target values.",
        partly:
          "Identifies a plausible value reflected in the media piece, then cites the specific Spanish phrase or visual choice after a prompt.",
        yes: "Supports a nuanced interpretation with explicit visual and verbal media evidence via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.negotiate-group-plan": {
    materials:
      "Spanish negotiation phrase strips (¿Qué tal si...?, Podríamos..., Preferiría..., En lugar de..., Si ajustamos...), budget/schedule worksheets, and AAC proposal boards",
    stimulus:
      "Planificación del club de cine en español (Guadalajara — presupuesto máximo: 1,200 pesos para 20 estudiantes = 60 pesos por persona): PROPUESTA DE MATEO: 'Propongo rentar la sala privada y comprar combos de palomitas y agua fresca a 75 pesos por estudiante.' OBSERVACIÓN DE CAMILA: 'Con 20 estudiantes, 75 pesos suman 1,500 pesos; nos pasamos por 300 pesos y además tres compañeros salen de entrenamiento a las cinco, no a las cuatro.'",
    teach:
      "Negotiating a group plan in Spanish—whether balancing a budget, menu, or schedule—relies on polite conditional phrasing and concrete counteroffers that solve your teammate's constraint rather than dismissing it. When Camila flags two real constraints (1,500 pesos exceeds the 1,200-peso budget by 300 pesos, and three teammates cannot arrive until 5:00 p.m.), an effective counteroffer acknowledges both facts ('Tienes razón con el presupuesto y el horario...') and proposes a revised plan using Spanish negotiation frames: '¿Qué tal si...?', 'Podríamos proyectar la película en el auditorio a las 5:15...', and 'Así solo gastaríamos 45 pesos por persona (900 pesos en total).' ",
    guided: {
      prompt:
        "Review Mateo's original proposal and Camila's budget and schedule constraints. Which Spanish counteroffer revises the plan so it satisfies BOTH the 1,200-peso cap and the 5:00 p.m. arrival time?",
      choices: [
        "Insistimos en empezar a las cuatro en la sala privada y pedimos a los tres atletas que no asistan al club de cine.",
        "Gastamos los 1,500 pesos esta semana y prometemos no comprar refrigerios durante el resto del año escolar.",
        "¿Qué tal si proyectamos la película en el auditorio escolar a las 5:15 con palomitas y aguas frescas caseras a 45 pesos por persona (900 pesos en total)?",
      ],
      correct: 2,
      hint: "Verify both the math (45 × 20 = 900 <= 1,200 pesos) and the start time (after 5:00 p.m.).",
    },
    practice: {
      prompt:
        "Your Spanish class is planning a shared lunch menu for a visiting sister-school group. One teammate proposes beef empanadas for everyone, but two visitors are vegetarian and one avoids gluten. Which Spanish counterproposal negotiates inclusively?",
      choices: [
        "Comprendo las preferencias, así que cancelamos el almuerzo compartido y cada persona trae su propia comida aparte.",
        "Me gusta la idea de las empanadas; ¿podríamos ofrecer mitad de carne, mitad de espinaca con queso y añadir arepas de maíz con vegetales asados para quienes evitan el gluten?",
        "Las empanadas de carne son las más tradicionales, así que deberíamos pedir solamente esa opción para no complicar el pedido.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish negotiation phrase to its collaborative move during a group planning discussion.",
      pairs: [
        ["Entiendo que el presupuesto del grupo es ajustado este mes.", "Acknowledges a partner's constraint respectfully"],
        ["¿Qué tal si cambiamos la fecha al sábado por la mañana?", "Introduces a concrete counteroffer"],
        ["En lugar de alquilar equipo, podríamos pedirlo prestado a la escuela.", "Proposes a cost-saving trade-off"],
        ["Si todos están de acuerdo, quedamos entonces en esa opción.", "Checks consensus before finalizing"],
      ],
    },
    check: {
      prompt:
        "Three students in San Juan negotiate a weekend study outing: Luis wants to meet Saturday at 9:00 a.m. downtown; Ana works until noon on Saturday; Diego lives far from downtown and prefers Sunday afternoon near the library. Which Spanish compromise resolves everyone's constraints?",
      choices: [
        "¿Les parece si nos reunimos el domingo a las dos de la tarde en la biblioteca pública, donde Ana ya descansó del trabajo y Diego llega sin problema?",
        "Mantenemos el sábado a las nueve en el centro para que Luis no tenga que ajustar su horario de la mañana.",
        "Decidimos no estudiar juntos porque tres horarios distintos nunca pueden coincidir en una misma semana.",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-Move Spanish Compromise Formula when a group plan hits a snag (works equally well by speech, chat, AAC, or tiles): Move 1 — Validate the obstacle ('Tienes razón en que...', 'Entiendo tu punto sobre...'). Move 2 — Swap one variable with conditional politeness ('¿Qué tal si...?', 'Podríamos... en lugar de...'). Move 3 — Verify the fix ('Así cumplimos con el presupuesto / horario; ¿te funciona?'). Testing the numbers or clock times out loud ensures your counteroffer truly works for everyone.",
    transfer: {
      setting: "planning a cultural festival booth",
      prompt:
        "Your club in El Paso has $180 for a cultural festival booth. Option 1 (hiring a live trio for $150 + snacks $60 = $210) exceeds the budget by $30. Which Spanish counteroffer keeps the booth lively while staying within $180?",
      choices: [
        "Contratamos al trío por $150 y quitamos el cartel informativo, aunque el total sigue siendo $210 con refrigerios.",
        "¿Qué tal si usamos una lista musical comunitaria sin costo y destinamos $65 a decoración, $55 a aguas frescas y $50 a pan dulce ($170 en total, dejando $10 de margen)?",
        "Gastamos los $180 únicamente en globos decorativos y pedimos a los visitantes que traigan su propia comida y música.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 10th-grade Spanish group in Madrid has a 240-euro budget for 12 students (20 euros each) on a museum outing. Elena suggests a 14-euro private guided tour + 6-euro commuter train + 5-euro snack (= 25 euros/person, or 300 euros total). Which revised Spanish proposal resolves the 60-euro overrun while keeping the museum trip intact?",
      choices: [
        "Reducimos el grupo a ocho estudiantes por sorteo para pagar 25 euros por persona sin modificar el resto del plan ni la visita.",
        "Eliminamos el tren de cercanías para ahorrar 72 euros y caminamos tres horas desde las afueras con mochilas hasta el museo.",
        "Buena idea, Elena, pero 300 euros pasan el límite: ¿usamos entrada escolar de 8 € + audioguía gratis + 6 € tren + 5 € merienda (228 €)?",
      ],
      correct: 2,
      rubric: {
        what: "revised a group plan in Spanish using polite conditional counteroffers that satisfied concrete budget, dietary, or schedule constraints",
        notYet:
          "Repeats the initial proposal unchanged or drops group members instead of revising the plan around stated constraints.",
        partly:
          "Acknowledges a teammate's obstacle in Spanish and suggests an adjustment, then checks the budget or time math after a cue.",
        yes: "Acknowledges constraints politely and proposes a verified, workable Spanish compromise via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.notes-news-report": {
    materials:
      "captioned Spanish radio/lecture excerpts with pause-and-replay timestamps, partner verification tables (Mis notas / Notas de mi pareja / Verificación en el audio), and AAC/digital note sheets",
    stimulus:
      "Extracto de noticiero radial (Radio Metropolitana, Santiago de Chile — 0:00–0:40): [0:05] 'La red de bibliotecas escolares de Santiago anunció hoy la entrega de 1,400 lectores electrónicos solares a doce liceos públicos... perdón, a catorce liceos públicos de la zona sur.' [0:22] 'La distribución comenzará el martes 12 de agosto y cada dispositivo incluirá ochenta obras literarias latinoamericanas sin necesidad de conexión continua a internet.'",
    teach:
      "Taking reliable notes from an authentic Spanish news broadcast or lecture does not end on the first pass—it includes catching speaker self-corrections and resolving discrepancies with a partner by replaying the exact segment. Notice at timestamp 0:12 the Chilean announcer says 'doce liceos públicos... perdón, a catorce liceos públicos.' If your notes say '12' and your partner's say '14', neither of you should guess or argue from memory: mark the disputed item, replay the 0:05–0:20 segment (or re-check captions), and update the shared note sheet with verified facts.",
    guided: {
      prompt:
        "After listening to the Santiago radio excerpt, your notes say '12 liceos públicos, martes 12 de agosto' while your partner's notes say '14 liceos públicos, 80 obras'. What should you and your partner verify when you replay 0:05–0:22?",
      choices: [
        "Keep 12 because the announcer said 'doce' first and the first number in a Spanish broadcast is always official.",
        "Confirm that the speaker self-corrected from 12 to 14 public high schools ('perdón, a catorce'), while keeping both Tuesday August 12 and 80 works.",
        "Average the two counts to 13 public high schools so both partners' notebooks match equally.",
      ],
      correct: 1,
      hint: "Look closely at the Spanish self-correction cue 'perdón, a catorce' inside the first timestamp block.",
    },
    practice: {
      prompt:
        "Which note entry accurately captures all four key facts from the verified Santiago broadcast without distorting any detail?",
      choices: [
        "1,400 lectores solares -> 14 liceos zona sur (Santiago); inicio: martes 12 ago.; 80 obras latinoamericanas sin internet continuo.",
        "140 tabletas con internet obligatorio -> 12 liceos zona norte; inicio: jueves 12 sept.; 18 libros escolares.",
        "1,400 libros impresos vendidos -> 14 librerías privadas; inicio: agosto; requieren conexión wifi constante.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish partner-checking phrase to its function while comparing listening notes against a recording.",
      pairs: [
        ["Yo anoté martes 12 de agosto, pero tú pusiste jueves 12; revisemos el segundo 22.", "Flags a specific discrepancy with a timestamp"],
        ["Escuchemos otra vez la parte donde dijo 'perdón, a...'.", "Targets a speaker self-correction on replay"],
        ["Coincidimos en 1,400 dispositivos y 80 obras sin conexión.", "Confirms verified shared facts"],
        ["Listo, corrijo '12' por '14 liceos' en mi ficha final.", "Updates notes based on audio evidence"],
      ],
    },
    check: {
      prompt:
        "Listen to or read this lecture excerpt from Costa Rica: 'El parque nacional registró 320 especies de aves el año pasado —corrijo, 340 tras incluir el conteo nocturno de búhos— y abrirá un mirador accesible con rampa en noviembre.' Your partner wrote '320 especies, mirador en octubre.' Which replay check fixes both discrepancies accurately?",
      choices: [
        "Confirm 320 bird species and October opening, since nighttime owl counts are excluded from park totals.",
        "Confirm the lecturer corrected the total to 340 bird species ('corrijo, 340') and stated the accessible overlook opens in November.",
        "Delete all numbers from the notes and write only 'parque nacional en Costa Rica tiene aves.'",
      ],
      correct: 1,
    },
    reteach:
      "Partner note-checking in Spanish runs cleanly in three steps: Step 1 — Capture key anchors (Who, What, Numbers, Dates) on Pass 1, starring any blurred spot. Step 2 — Put your sheet beside your partner's sheet and circle ONLY the items that differ (for example, '12 vs. 14' or 'octubre vs. noviembre'). Step 3 — Replay just that ten-second clip or re-read those exact captions, listening specifically for Spanish repair cues like 'perdón', 'corrijo', 'es decir', or 'mejor dicho'. Verification turns quick notes into trustworthy evidence.",
    transfer: {
      setting: "preparing a Spanish civics brief",
      prompt:
        "You and a partner listen to a Spanish city-budget podcast from Tucson: 'El programa juvenil de árboles urbanos plantará 650 mezquites y paloverdes en siete barrios —ocho barrios, contando la ampliación reciente de South Park— entre octubre y marzo.' Your notes say '650 árboles, 7 barrios'; your partner's say '650 árboles, 8 barrios, octubre–marzo.' What is the best verification move?",
      choices: [
        "Keep 7 neighborhoods without replaying the podcast because adding one extra zone makes the summary notes too crowded.",
        "Estimate 750 trees across 9 neighborhoods to cover any potential park expansion that city staff might announce later.",
        "Replay that line to confirm the update to 8 neighborhoods ('ocho barrios, contando la ampliación') and add 'octubre–marzo'.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review this Spanish science news clip from Medellín, Colombia: [0:08] 'Estudiantes universitarios instalaron dieciocho sensores de calidad del aire en estaciones del metro... disculpen, veintiocho sensores contando los diez nuevos del cable aéreo.' [0:26] 'Los datos se actualizan cada quince minutos en una aplicación pública gratuita.' Partner A wrote: '18 sensores, cada 50 minutos, app paga.' Partner B wrote: '28 sensores, cada 15 minutos, app gratuita.' After replaying the recording, which reconciled summary is completely accurate?",
      choices: [
        "28 air-quality sensors (including 10 on the cable car), updating every 15 minutes in a free public app.",
        "18 air-quality sensors on metro trains only, updating every 50 minutes in a paid subscription app.",
        "38 air-quality sensors installed by high-school students, updating once per day on radio broadcasts.",
      ],
      correct: 0,
      rubric: {
        what: "captured key facts from a Spanish news or lecture clip, identified partner discrepancies, and verified self-corrections against the recording",
        notYet:
          "Records an initial misheard number or guesses between partner sheets without checking Spanish self-correction cues on replay.",
        partly:
          "Captures the core topic and most facts accurately, then corrects one missed self-correction or number after replaying the clip.",
        yes: "Identifies discrepancies, catches Spanish self-correction cues, and reconciles accurate final notes via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.organized-topic-essay": {
    materials:
      "Spanish four-paragraph essay blueprint (Tesis / Evidencia 1 / Evidencia 2 / Conclusión), academic discourse markers chart (En primer lugar, Además, Sin embargo, En conclusión), and digital drafting templates",
    stimulus:
      "Pregunta de ensayo (Clase de Español 10.º grado): ¿Deberían las ciudades crear más calles peatonales en sus centros históricos? Tesis propuesta: 'Ampliar las calles peatonales en los centros históricos beneficia a la comunidad porque mejora la seguridad vial y fortalece el comercio local.' Evidencias disponibles: (1) Estudio municipal de Pontevedra, España: tras peatonalizar el centro, los accidentes de tránsito graves en esa zona bajaron drásticamente y aumentaron los desplazamientos a pie de estudiantes y mayores. (2) Informe comercial de Ciudad de México sobre la calle Madero: el flujo constante de peatones incrementó las visitas a librerías, cafeterías y tiendas pequeñas.",
    teach:
      "An organized Grade 10 Spanish essay connects an arguable thesis across distinct paragraphs rather than dumping unrelated facts onto one page. Start with an introduction stating your clear thesis ('beneficia... porque mejora la seguridad vial y fortalece el comercio local'). Dedicate Body Paragraph 1 to Evidence 1 using an opening marker ('En primer lugar...') and explicitly tie the Pontevedra safety outcome back to the thesis. Dedicate Body Paragraph 2 to Evidence 2 with an additive connector ('Además...', 'Por otro lado...'), and close with a conclusion ('En conclusión...') that synthesizes both threads—even acknowledging a practical caveat like accessible transit drop-off zones—without introducing brand-new unrelated topics.",
    guided: {
      prompt:
        "You have drafted the thesis about pedestrian streets above. Which topic sentence and evidence pairing launches Body Paragraph 1 coherently?",
      choices: [
        "En primer lugar, mi restaurante favorito sirve empanadas horneadas los sábados cerca de la estación central con música suave.",
        "En primer lugar, muchas ciudades europeas conservan fachadas antiguas con balcones de hierro y plazas pintadas de tonos claros.",
        "En primer lugar, peatonalizar mejora la seguridad vial: en Pontevedra, España, los accidentes graves bajaron y más personas caminan.",
      ],
      correct: 2,
      hint: "Match Body Paragraph 1 directly to the first claim in the thesis ('seguridad vial') and anchor it with the Pontevedra evidence.",
    },
    practice: {
      prompt:
        "After finishing Body Paragraph 1 on pedestrian safety in Pontevedra, which opening sentence transitions smoothly into Body Paragraph 2 on local businesses using the Mexico City evidence?",
      choices: [
        "En conclusión, el clima soleado del centro de México contrasta bastante con el clima lluvioso del norte costero de España.",
        "Además, las calles peatonales impulsan el comercio: en la calle Madero de Ciudad de México crecieron las visitas a tiendas locales.",
        "Por el contrario, los automóviles antiguos consumen más gasolina que los autobuses eléctricos nuevos en carreteras regionales.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish academic transition phrase to the structural job it performs inside an organized essay.",
      pairs: [
        ["En primer lugar, conviene examinar la seguridad vial.", "Introduces the first body argument"],
        ["Además, los datos comerciales locales confirman el impacto.", "Adds a second supporting line of evidence"],
        ["Sin embargo, es necesario prever accesos para movilidad reducida.", "Acknowledges a practical caveat or nuance"],
        ["En conclusión, ambos ejemplos respaldan la tesis central.", "Synthesizes the evidence back to the thesis"],
      ],
    },
    check: {
      prompt:
        "Read this student conclusion draft for the pedestrian-streets essay: 'En conclusión, también me gustaría hablar de los trenes de alta velocidad y del precio de los boletos de avión en Europa.' Why should the student revise this conclusion?",
      choices: [
        "It opens with the transition phrase 'En conclusión', which Spanish academic essays avoid inside final paragraphs.",
        "It is slightly too brief; adding three more sentences about European airfare would balance the essay's length.",
        "It introduces unrelated topics (trains and airfare) instead of synthesizing the safety and local-business evidence.",
      ],
      correct: 2,
    },
    reteach:
      "Check any Spanish topic essay using the Spine Test: write your thesis on the top line with its two reasons underlined (Reason A + Reason B). Draw a straight arrow from Reason A down to Body Paragraph 1 (Evidence 1 + Spanish explanation) and from Reason B down to Body Paragraph 2 (Evidence 2 + Spanish explanation). Finally, draw both arrows together into the Conclusion ('En resumen...', 'En conclusión...'). If a sentence does not connect to an arrow, trim or reframe it so every paragraph reinforces the same core claim.",
    transfer: {
      setting: "writing for a bilingual youth op-ed",
      prompt:
        "You are organizing a Spanish op-ed arguing that high schools should expand bilingual peer-tutoring labs (Thesis: improves academic confidence and strengthens school community). Evidence 1: survey data from an Austin high school showing rising homework completion. Evidence 2: interviews with bilingual seniors who gained leadership skills. Which closing paragraph synthesizes both points cleanly?",
      choices: [
        "En conclusión, los resultados de tareas en Austin y el liderazgo de los tutores muestran que estos laboratorios fortalecen aprendizaje y comunidad.",
        "En conclusión, el equipo de fútbol escolar necesita uniformes nuevos y horarios ampliados en el gimnasio cubierto durante el invierno.",
        "En primer lugar, los estudiantes de décimo grado cursan seis materias distintas cada semestre y necesitan mochilas escolares resistentes.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate three outlines for a Spanish essay answering '¿Cómo benefician los huertos escolares urbanos a los adolescentes?' Which outline unites an intro thesis, two connected evidence paragraphs, and a cohesive conclusion?",
      choices: [
        "Intro: Me gustan las verduras frescas de temporada. Cuerpo 1: Lista de diez recetas rápidas de ensaladas. Cuerpo 2: Historia de la agricultura antigua en Egipto. Conclusión: Comprar semillas cuesta poco dinero.",
        "Intro: Tesis sobre ciencia práctica y comunidad. Cuerpo 1 (En primer lugar): botánica en un liceo de Quito. Cuerpo 2 (Además): cosechas compartidas en Chicago. Conclusión: ambos datos respaldan los huertos.",
        "Intro: ¿Qué es un huerto comunitario? Cuerpo 1: Muchas ciudades tienen parques públicos con fuentes amplias. Cuerpo 2: Sin embargo, llueve bastante en abril. Conclusión: Por eso visito jardines en vacaciones.",
      ],
      correct: 1,
      rubric: {
        what: "structured a cohesive Spanish essay linking an arguable thesis across two evidence-backed body paragraphs and a synthesizing conclusion",
        notYet:
          "Lists loosely related facts or introduces off-topic ideas in the conclusion without connecting evidence to a central Spanish thesis.",
        partly:
          "Connects one body evidence paragraph clearly to the thesis in Spanish, then adds transitions or tightens the conclusion after feedback.",
        yes: "Organizes thesis, two linked evidence paragraphs with discourse markers, and a cohesive conclusion via typing, voice, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.profile-bilingual-professional": {
    materials:
      "Spanish-English career interview transcripts, workday language-map charts (Tarea / Idioma usado / Impacto profesional), and career-connection reflection cards",
    stimulus:
      "Perfil profesional (Feria de Carreras Bilingües, San Antonio, Texas): Ing. Marisol Herrera, ingeniera de sistemas de agua potable. 'Por la mañana reviso modelos hidráulicos y redacto informes regulatorios en inglés para la junta estatal. Al mediodía recorro barrios del lado oeste y explico las obras de tuberías en español a residentes mayores y dueños de negocios pequeños, respondiendo sus preguntas sin intermediarios. Por la tarde coordino por videollamada en español con proveedores de bombas en Monterrey y luego presento el presupuesto final bilingüe al equipo municipal.'",
    teach:
      "Profiling a bilingual professional reveals how multilingualism functions concretely across a real workday—not just as a vague resume buzzword, but as an operational advantage at specific moments. In Ing. Marisol Herrera's schedule, English anchors state regulatory reports, while Spanish directly enables resident trust during neighborhood outreach in West Side San Antonio AND seamless technical coordination with equipment suppliers in Monterrey. Tracing exactly WHEN and WHY a professional switches languages lets you connect Spanish learning to concrete careers in engineering, healthcare, law, journalism, science, or education.",
    guided: {
      prompt:
        "Trace Ing. Marisol Herrera's workday in the San Antonio career profile. At which two specific points does speaking Spanish directly help her accomplish core engineering responsibilities?",
      choices: [
        "When explaining water-pipe construction directly to older residents and small-business owners, and when coordinating pump specs with suppliers in Monterrey.",
        "When writing state regulatory filings exclusively in English and when installing kitchen appliances at home after work.",
        "Only during informal lunch breaks, because civil engineering projects never involve Spanish-speaking residents or cross-border vendors.",
      ],
      correct: 0,
      hint: "Look closely at her midday neighborhood walkthrough and her afternoon supplier video call.",
    },
    practice: {
      prompt:
        "A classmate wants to write a Spanish interview question to learn how a bilingual emergency nurse in Phoenix uses both languages during a shift. Which question elicits concrete workday evidence rather than a yes/no answer?",
      choices: [
        "¿Le gusta trabajar en un hospital universitario grande durante los cinco días laborales de la semana?",
        "¿Cuántos minutos dura normalmente su descanso para almorzar cuando tiene turno los martes por la tarde?",
        "¿En qué momentos concretos de su turno cambia al español para orientar a pacientes o confirmar indicaciones?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each workday moment from a bilingual professional's profile to the career benefit multilingualism provides.",
      pairs: [
        ["Explicar en español un plano de obras a vecinos afectados", "Builds direct public trust without miscommunication"],
        ["Negociar especificaciones técnicas con fabricantes en Monterrey", "Expands cross-border supply and project coordination"],
        ["Redactar comunicados comunitarios precisos en español e inglés", "Ensures equitable information access for all families"],
        ["Entrevistar testigos hispanohablantes en su idioma para un reportaje", "Captures accurate primary perspectives in journalism"],
      ],
    },
    check: {
      prompt:
        "Read this excerpt from an interview with Dr. Javier Cordero, a marine biologist in Miami: 'Cuando estudiamos corales en el Caribe, redacto artículos académicos en inglés con universidades de Florida, pero dirijo talleres de conservación en español con pescadores locales en Puerto Rico y República Dominicana para diseñar zonas protegidas viables.' What conclusion is best supported by his workday?",
      choices: [
        "Switching between English research publications and Spanish collaboration with local fishers bridges scientific data with community conservation action.",
        "Marine biologists only use Spanish when reading tourist brochures and rely strictly on English during coastal fieldwork.",
        "Fishers in Puerto Rico and the Dominican Republic refuse to discuss coral protection with visiting scientists.",
      ],
      correct: 0,
    },
    reteach:
      "Map any bilingual career profile onto a simple three-column Workday Timeline: Column 1 = Time/Task ('Mediodía: visita al barrio'); Column 2 = Language Used ('Español con residentes / Inglés en informe estatal'); Column 3 = Practical Outcome ('Resuelve dudas directo y evita malentendidos'). Seeing how language choice changes the outcome at each hour turns an abstract career label into a clear picture of multilingual value.",
    transfer: {
      setting: "preparing a career-fair display board",
      prompt:
        "You interview Lic. Andrea Paredes, a bilingual housing-rights paralegal in Los Angeles. She explains that she drafts court briefs in English in the morning, interviews Spanish-speaking tenants at midday to document lease problems accurately, and co-hosts evening Spanish-English legal-aid webinars. Which Spanish caption summarizes her profile accurately?",
      choices: [
        "Andrea Paredes trabaja solamente por las mañanas redactando documentos en inglés sin contacto con inquilinos locales.",
        "Andrea Paredes alterna entre inglés para escritos judiciales y español para entrevistar inquilinos y dirigir talleres comunitarios, ampliando el acceso a orientación legal.",
        "Andrea Paredes decidió dejar el trabajo legal porque las familias bilingües prefieren leer contratos exclusivamente en línea.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three student reflections profiling bilingual software product manager Diego Morales in Austin, who runs user-accessibility tests with Spanish-speaking parents on a school-portal app and writes technical tickets in English for developers. Which reflection traces both languages accurately through his work?",
      choices: [
        "Diego Morales habla español únicamente con su familia en casa porque los portales escolares digitales nunca se prueban con madres ni padres hispanohablantes.",
        "Diego Morales usa ambos idiomas sin ninguna diferencia práctica porque el código informático traduce cada pantalla y mensaje de error automáticamente.",
        "Al probar la app en español con familias y redactar requisitos en inglés para desarrolladores, Diego detecta barreras reales que el equipo habría omitido.",
      ],
      correct: 2,
      rubric: {
        what: "traced how a bilingual professional switches between Spanish and English at concrete workday moments and explained the practical career impact",
        notYet:
          "States generically that knowing two languages is helpful without linking specific workday tasks in the profile to language switching.",
        partly:
          "Identifies one task done in Spanish from the career profile, then links both languages to concrete workplace outcomes with a cue.",
        yes: "Maps specific English and Spanish tasks across a workday and explains their concrete professional impact via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.purpose-audience-analysis": {
    materials:
      "authentic Spanish genre samples (editorial, community flyer, app review), two-clue Purpose/Audience charts (Pronoun & Register / Action Call & Evidence), and highlighters",
    stimulus:
      "Texto auténtico — Volante municipal (Ayuntamiento de Mérida, Yucatán, México): '¿Tienes entre 14 y 18 años y te apasiona el cine? ¡Inscríbete gratis antes del 30 de noviembre al Taller Juvenil de Documental Barrial! No necesitas cámara propia: el centro cultural presta equipo y ofrece sesiones adaptadas con subtítulos. Escanea el código QR y reserva tu lugar hoy mismo.'",
    teach:
      "Determining the purpose and intended audience of an authentic Spanish text relies on concrete textual evidence, not guessing from the topic alone. Examine three high-leverage clues: (1) Direct address and register ('¿Tienes entre 14 y 18 años?', informal 'tú' command '¡Inscríbete!' -> targeting teens directly); (2) Action cues and persuasion moves ('gratis', 'No necesitas cámara propia', 'reserva tu lugar hoy mismo' -> motivating immediate sign-up by lowering barriers); and (3) Genre features (short energetic questions, deadline, QR code -> recruitment flyer rather than a neutral news report or formal policy editorial).",
    guided: {
      prompt:
        "Analyze the Mérida cultural center flyer above. Which pair of textual features best proves who the text tries to reach and what it wants them to do?",
      choices: [
        "It uses formal 'usted' commands and academic footnotes to urge museum directors in Yucatán to purchase documentary cameras.",
        "It lists detailed city budget figures to inform retired historians about municipal film archives located across Yucatán.",
        "It addresses teens aged 14–18 in 'tú' ('¡Inscríbete!') and lowers barriers ('gratis', loaned gear) to prompt QR sign-up.",
      ],
      correct: 2,
      hint: "Look at the exact age bracket, the informal verb forms ('tienes', 'inscríbete', 'escanea'), and the final call to action.",
    },
    practice: {
      prompt:
        "Now read an excerpt from a newspaper editorial in Bogotá: 'Estimados lectores y miembros del Concejo Distrital: Resulta urgente destinar fondos estables al mantenimiento de las ciclorrutas del sur. Según cifras oficiales de movilidad, tres de cada diez ciclistas reportan tramos sin iluminación adecuada. Exigimos una partida clara en el presupuesto anual.' Who is the primary audience and what is the author's purpose?",
      choices: [
        "Primary audience: local civic readers and city council members; Purpose: to persuade decision-makers to fund southern bike-lane repairs using mobility data.",
        "Primary audience: young children learning to ride bicycles; Purpose: to entertain them with a fictional adventure story.",
        "Primary audience: bicycle store owners in Spain; Purpose: to advertise discounted helmets for summer vacations.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish textual feature to what it reveals about a text's purpose or intended audience.",
      pairs: [
        ["'Estimados padres y tutores: les recordamos entregar la autorización escolar.'", "Formal 'ustedes' notice directed to families/guardians"],
        ["'Lo probé tres semanas: la batería dura mucho, pero el menú confunde'", "Consumer review helping potential buyers evaluate trade-offs"],
        ["'¡Aprovecha el 2x1 solo este jueves trayendo tu credencial estudiantil!'", "Promotional ad targeting students to visit soon"],
        ["'Proponemos que el comité municipal publique datos abiertos cada trimestre'", "Civic editorial advocating a policy action"],
      ],
    },
    check: {
      prompt:
        "Read this excerpt from a Spanish podcast review on a teen blog: 'Si buscas episodios breves de diez minutos para practicar escucha en el autobús, «Crónicas de Bolsillo» te encantará; eso sí, si prefieres debates largos de una hora, quizá se te quede corto.' What are the text's purpose and intended audience?",
      choices: [
        "To order school bus drivers to play podcasts over loudspeakers every morning across the city.",
        "To recruit audio engineers for a full-time broadcasting job at a national radio studio.",
        "To help teen or commuter listeners decide whether a short-format podcast fits their listening preferences.",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing any authentic Spanish text—flyer, ad, editorial, or review—run the 3-Clue Reader Scan: Clue 1 (Who is addressed?): Look at pronouns and titles ('¿Tienes...?', 'Estimados vecinos', 'Si buscas...'). Clue 2 (What verb mood dominates?): Commands ('¡Inscríbete!', 'Ven') recruit action; modals ('debemos', 'resulta urgente') advocate policy; balanced pros/cons ('encanta, pero...') guide consumer choices. Clue 3 (What proof appears?): Prices/perks signal ads, official stats signal editorials, personal testing signals reviews.",
    transfer: {
      setting: "sorting bilingual community mailings",
      prompt:
        "A bilingual clinic in Chicago sends out a pamphlet starting: 'Cuidar su presión arterial empieza con pasos sencillos. Si usted o un familiar mayor toma medicamentos diarios, traiga su lista a nuestra consulta gratuita de revisión cada martes.' How do the text's features reveal its audience and purpose?",
      choices: [
        "Informal teen slang and sports terms show the pamphlet aims to recruit middle-school volunteers for a school track meet.",
        "Respectful 'usted' and daily-medication cues target adults and elders to bring medication lists to free Tuesday checkups.",
        "Technical surgical diagrams indicate the pamphlet is written solely for hospital cardiologists comparing clinic equipment.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this Spanish community notice from Valparaíso, Chile that mixes two styles—an upbeat headline ('¡Revive tu bici en el puerto!') followed by detailed technical safety guidelines ('Se solicita a los talleres participantes cumplir con la norma de reciclaje de aceites y firmar el acta municipal'). Which analysis best accounts for BOTH features?",
      choices: [
        "It targets local bike-repair shops—pairing an upbeat event title with formal municipal rules ('Se solicita...').",
        "It functions strictly as a private diary entry because the writer placed an exclamation mark in the opening headline.",
        "It advertises discounted new motorcycles to weekend tourists visiting waterfront restaurants around Valparaíso.",
      ],
      correct: 0,
      rubric: {
        what: "identified the intended audience and communicative purpose of authentic Spanish texts using explicit register, verb, and genre clues",
        notYet:
          "Guesses audience or purpose loosely from one isolated noun without citing Spanish register, pronouns, or calls to action.",
        partly:
          "Names either the audience or the purpose accurately from the Spanish text, then cites a supporting textual feature with a cue.",
        yes: "Supports a precise audience-and-purpose claim with concrete Spanish register and genre evidence via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.regional-diversity-explain": {
    materials:
      "regional Spanish variation maps (pronoun forms tú/vos/vosotros/ustedes, everyday lexical pairs, culinary & custom notes), attributed source cards, and comparison organizers",
    stimulus:
      "Notas comparativas atribuidas (español en dos comunidades): 1) Buenos Aires, Argentina (revista juvenil porteña): '¿Vos venís en colectivo al partido? Después comemos unas empanadas con palta y tomamos mate en la plaza.' 2) Madrid, España (guía estudiantil madrileña): '¿Venís vosotros en autobús al parque? Luego compartimos unas tapas con aguacate y nos vemos a las ocho en punto.' 3) San Juan, Puerto Rico (foro estudiantil boricua): '¿Ustedes vienen en guagua a la plaza? Más tarde comemos mofongo y compramos piraguas cerca del malecón.'",
    teach:
      "Spanish is a pluricentric world language spoken across more than twenty countries and vibrant U.S. communities, with rich regional diversity in vocabulary, grammar, foods, and customs—and no single regional variety is 'more correct' than another. Compare the three attributed snapshots above: a city bus is 'colectivo' in Buenos Aires, 'autobús' in Madrid, and 'guagua' in Puerto Rico (and Cuba/Canary Islands); avocado is 'palta' in Argentina, Chile, and Peru, yet 'aguacate' in Mexico, Spain, and the Caribbean. Grammatically, Buenos Aires uses 'vos' ('vos venís') for singular informal 'you', Madrid distinguishes informal plural 'vosotros' ('vosotros venís'), and Latin American communities use 'ustedes' for all plural 'you'.",
    guided: {
      prompt:
        "Examine the three attributed community excerpts from Buenos Aires, Madrid, and San Juan. Which explanation maps their linguistic and cultural variation accurately?",
      choices: [
        "All three share Spanish while using regional bus terms (colectivo/autobús/guagua), pronouns (vos/vosotros/ustedes), and local foods.",
        "Speakers in Buenos Aires and San Juan are making grammar mistakes because only Madrid's vocabulary appears in Spanish dictionaries.",
        "Madrid and Buenos Aires follow identical meal customs and avocado names, while Puerto Rico omits Spanish subject pronouns completely.",
      ],
      correct: 0,
      hint: "Compare the bus nouns, pronoun forms, and regional snacks across all three attributed locales without ranking one above another.",
    },
    practice: {
      prompt:
        "A student reading a novel set in Santiago, Chile sees 'compré choclo, porotos y palta en la feria' and wants to explain those three ingredients to a peer familiar with Mexican Spanish vocabulary. Which regional mapping is accurate?",
      choices: [
        "In Mexican Spanish those exact foods are commonly called 'manzana, leche y pan dulce.'",
        "In Mexican Spanish those same ingredients are commonly called 'elote (maíz), frijoles y aguacate.'",
        "Those three words exist only in English and are never understood anywhere in South America.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each regional Spanish expression or grammar feature to the specific community context where it is widely used.",
      pairs: [
        ["'¿Vos sabés dónde para el colectivo?'", "Río de la Plata (Argentina / Uruguay) voseo and transit term"],
        ["'¿Queréis ver el ordenador nuevo en clase?'", "Peninsular Spain informal plural 'vosotros' and 'ordenador'"],
        ["'Tomamos la guagua hacia el Viejo San Juan'", "Puerto Rico / Caribbean transit vocabulary"],
        ["'¿Ustedes quieren agua de horchata o elote en la plaza?'", "Mexico plural 'ustedes' and regional food terms"],
      ],
    },
    check: {
      prompt:
        "During an intercultural discussion, a classmate asks: 'If someone in Montevideo says «vos tenés» and someone in Bogotá says «usted tiene» even with close friends, does that mean they cannot understand each other?' Which response explains regional pragmatics accurately?",
      choices: [
        "No—both are standard regional varieties of Spanish; speakers readily understand each other while recognizing that pronoun choice reflects local customs of closeness and respect.",
        "Yes—speakers from Uruguay and Colombia must switch to English because 'vos' and 'usted' come from unrelated language families.",
        "Only older adults use 'usted' in Colombia, and 'vos' is restricted strictly to written poetry from two centuries ago.",
      ],
      correct: 0,
    },
    reteach:
      "Think of regional Spanish diversity like English differences across Austin, London, and Sydney ('truck / lorry', 'chips / fries', regional greetings)—everyone shares one core language enriched by local history, Indigenous loanwords ('aguacate' from Nahuatl, 'palta' and 'choclo' from Quechua), and local customs. Whenever you compare two Spanish-speaking communities, name BOTH cities or regions explicitly and pair a specific language difference with a specific food or custom difference.",
    transfer: {
      setting: "hosting a pan-Hispanic exchange call",
      prompt:
        "Your Spanish class hosts a joint video call with teens in Quito, Ecuador and Seville, Spain. The Quito students mention wearing a 'chompa' in cool Andean evenings and eating 'locro de papa', while the Seville students mention putting on a 'chaqueta' and sharing 'gazpacho' in summer heat. Which summary maps their variation respectfully?",
      choices: [
        "Both groups should replace their local clothing and food words with English translations so nobody gets confused during the call.",
        "Quito and Seville share identical climates and summer soups, differing only in how local teenagers spell the word 'papa' in class.",
        "Both share Spanish while reflecting climate and region: 'chompa' and warm 'locro de papa' in Quito vs. 'chaqueta' and chilled 'gazpacho' in Seville.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student prepares a comparison slide on Spanish regional diversity contrasting Monterrey, Mexico and Buenos Aires, Argentina. Which slide text demonstrates accurate, locally attributed knowledge of dialect, food, and custom?",
      choices: [
        "In both Monterrey and Buenos Aires, speakers use 'vosotros' for plural 'you' and eat identical coastal breakfasts every morning.",
        "Monterrey uses 'tú/ustedes', 'camión', and weekend 'carne asada', whereas Buenos Aires uses 'vos/ustedes', 'colectivo', and shared 'mate'.",
        "Monterrey uses 'guagua' and 'mofongo' every Friday evening, whereas Buenos Aires relies on 'ordenador' and 'tapas' across neighborhoods.",
      ],
      correct: 1,
      rubric: {
        what: "explained regional Spanish diversity across specific named communities through dialect, pronoun, food, and custom examples",
        notYet:
          "Treats one regional Spanish variety as uniquely correct or assigns vocabulary and customs to unrelated communities.",
        partly:
          "Maps one lexical or cultural difference accurately between two regions, then pairs a second concrete example after a cue.",
        yes: "Explains dialectal, grammatical, and cultural variation accurately across named communities via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.spontaneous-familiar-conversation": {
    materials:
      "Spanish circumlocution anchor cards (Es algo que sirve para..., Se parece a..., Es el lugar donde..., ¿Me explico?), active follow-up prompts, and AAC/sign/keyboard topic boards",
    stimulus:
      "Intercambio espontáneo en clase (tema familiar: reparar una bicicleta — adaptable a voz, señas, CAA o chat): MARCOS: 'Ayer se me pinchó la llanta camino al colegio y tuve que usar... ay, olvidé cómo se dice esa herramienta metálica con la que metes aire en la rueda.' SOFÍA: '¿Te refieres a la bomba de aire? ¿La llevabas en tu mochila?' MARCOS: '¡Sí, exacto, la bomba de aire! No la tenía conmigo, así que caminé al taller de la esquina. ¿Alguna vez te pasó algo parecido yendo a clase?'",
    teach:
      "Keeping an unscripted Spanish conversation going—whether by voice, AAC, sign, keyboard, or word tiles—does not require knowing every vocabulary noun in advance. When a word slips your mind, use circumlocution ('rodeo explicativo'): describe what the item does ('es una herramienta que sirve para meter aire'), what it looks like ('se parece a...'), or where you find it ('es el lugar donde...'). Then pair that with two conversational habits: check mutual understanding ('¿Me explico?', '¿Sabes a qué me refiero?') and pass the ball back with an open follow-up question ('¿Alguna vez te pasó...?') so the exchange stays collaborative and natural.",
    guided: {
      prompt:
        "You are talking in Spanish about cooking with your grandmother and forget the Spanish word 'colador' (strainer). Which circumlocution keeps the conversation moving clearly without switching to English or stopping?",
      choices: [
        "Olvidé la palabra exacta, así que prefiero cambiar completamente de tema y hablar sobre el clima de mañana.",
        "Es un utensilio de cocina con agujeros pequeños que sirve para escurrir el agua de la pasta; ¿sabes cuál digo?",
        "No conozco el diccionario entero de cocina, así que terminamos la conversación aquí hasta que revise mis apuntes.",
      ],
      correct: 1,
      hint: "Choose the description that states the object's function and visual feature, then checks comprehension with your partner.",
    },
    practice: {
      prompt:
        "During an unscripted Spanish exchange about weekend hobbies, your partner says: 'Me encanta ir a ese lugar grande al aire libre donde muchos vecinos venden frutas, ropa usada y libros antiguos los domingos... ¿cómo se llama?' Which reply supports your partner and sustains the exchange?",
      choices: [
        "Ah, no te entendí nada porque no usaste la palabra exacta del vocabulario del capítulo tres.",
        "Creo que eso se llama escuela secundaria, pero ya no tengo tiempo para seguir conversando hoy.",
        "¿Te refieres a un mercadillo o tianguis? ¡Qué bien! ¿Qué libro encontraste la última vez que fuiste?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish communication strategy to its role in sustaining a spontaneous conversation.",
      pairs: [
        ["Es una prenda que te pones cuando llueve para no mojarte.", "Describes a forgotten noun by function (circumlocution)"],
        ["¿Me explico bien o quieres que dé otro ejemplo?", "Checks that the partner understood"],
        ["¿A qué te refieres exactamente con 'ese aparato gris'?", "Requests clarification politely from a partner"],
        ["¡Qué curioso! ¿Y cómo empezaste a practicar ese deporte?", "Sustains the exchange with an open follow-up"],
      ],
    },
    check: {
      prompt:
        "In a Spanish partner chat about favorite school lunches, you forget the word 'servilleta' (napkin) and want to explain why you got up from the table. Which line uses clear circumlocution plus a comprehension check?",
      choices: [
        "Me levanté a buscar un papel suave que usamos para limpiarnos las manos después de comer; ¿me entiendes?",
        "Me levanté a buscar una cosa rara muy importante de la cafetería, pero no puedo describir para qué sirve.",
        "Me levanté porque la cafetería tiene mesas redondas pintadas de color gris claro cerca de la puerta.",
      ],
      correct: 0,
    },
    reteach:
      "When you hit a vocabulary blank mid-conversation in Spanish, never freeze—pull one of four circumlocution frames (from memory, AAC icons, or cue strips): (1) Function: 'Es algo que sirve para + infinitivo'; (2) Category: 'Es un tipo de comida / herramienta / lugar que...'; (3) Comparison: 'Se parece a... pero más grande/pequeño'; (4) Comprehension check: '¿Sabes a qué me refiero?'. Once your partner supplies the word, echo it warmly ('¡Exacto!') and ask one follow-up question to keep the dialogue flowing comfortably.",
    transfer: {
      setting: "chatting with an exchange peer",
      prompt:
        "On a friendly Spanish video or text exchange with a peer in San José, Costa Rica, you want to mention borrowing a portable phone charger ('cargador portátil') for a field trip, but you forget the phrase. Which turn communicates your meaning and invites your partner into the conversation?",
      choices: [
        "Llevé una cosa pequeña para el viaje, bueno, da igual. ¿Qué hora es en Costa Rica ahora mismo?",
        "Llevé esa batería pequeña de bolsillo que sirve para darle energía al celular cuando no hay enchufe; ¿cómo le dicen allá en Costa Rica?",
        "No traje ningún aparato electrónico al viaje porque olvidé el nombre correcto de la batería en español.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review this spontaneous Spanish dialogue about music practice: ELENA: 'Ayer probé un instrumento pequeño de cuatro cuerdas que parece una guitarra miniatura y suena muy alegre —¿sabes cuál digo?' TOMÁS: '¡Claro, el ukelele o el cuatro puertorriqueño!' Which next turn by Elena keeps the conversation going naturally?",
      choices: [
        "Sí, nuestra lista de vocabulario musical tiene veinte instrumentos distintos que debemos memorizar antes del viernes.",
        "Gracias por decirme el nombre del instrumento; ya no tengo ninguna otra pregunta sobre clases de música esta tarde.",
        "¡Exacto, el ukelele! Aprendí una canción sencilla aunque al principio costaba; ¿tú tocas algún instrumento musical?",
      ],
      correct: 2,
      rubric: {
        what: "sustained a spontaneous Spanish conversation using circumlocution around unknown words, comprehension checks, and open follow-up questions",
        notYet:
          "Abandons the topic or ends the exchange abruptly when encountering an unknown Spanish word instead of describing around it.",
        partly:
          "Describes a forgotten concept understandably in Spanish, then adds a comprehension check or follow-up question after a cue.",
        yes: "Uses clear Spanish circumlocution, checks partner comprehension, and asks connected follow-ups via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.structured-topic-presentation": {
    materials:
      "Spanish presentation signpost cards (Pregunta inicial / Evidencia verificable / Ejemplo / Cierre), accessible slide templates, and AAC/caption delivery checklists",
    stimulus:
      "Esquema de presentación cultural (10.º grado — tema: Preservación de lenguas originarias en programas radiales juveniles de Oaxaca y Guatemala; entregable por voz, CAA, señas o diapositivas subtituladas): Apertura: '¿Cómo ayudan las radios comunitarias juveniles a mantener vivas las lenguas indígenas junto al español?' Evidencia verificable: 'Según un informe de la Red de Radios Comunitarias de Oaxaca (2024), veintidós estaciones locales producen segmentos semanales hechos por adolescentes en zapoteco, mixteco y español, incluyendo entrevistas con abuelos y música contemporánea.' Cierre: 'En resumen, combinar formatos juveniles actuales con la voz de las personas mayores demuestra que el multilingüismo comunitario tiene futuro.'",
    teach:
      "Delivering a structured Spanish presentation on a social or cultural question—whether presented aloud, through AAC speech output, in sign with Spanish captions, or via narrated slides—guides listeners smoothly along three signposted stages: (1) Frame a clear opening question and core claim ('Hoy responderé cómo...'); (2) Support your claim with checkable, attributed evidence ('Según el informe de...', 'Un ejemplo concreto es...'); and (3) Close with a crisp synthesis ('En resumen...', 'Para concluir...') that answers your opening question directly. Explicit Spanish signposts let every audience member track your logic effortlessly.",
    guided: {
      prompt:
        "Examine the Oaxaca and Guatemala youth-radio presentation outline above. Why does the middle section strengthen the talk more effectively than a list of personal opinions?",
      choices: [
        "It hides the issuing organization so listeners must search for Oaxaca radio stations independently after the talk.",
        "It grounds the claim in checkable 2024 evidence—22 stations running teen Zapotec, Mixtec, and Spanish segments.",
        "It shifts away from youth radio halfway through to list census population counts across southern Mexican states.",
      ],
      correct: 1,
      hint: "Look for what makes listeners able to verify the claim and see how it answers the guiding question.",
    },
    practice: {
      prompt:
        "You are transitioning from your opening question ('¿Mejoran los programas públicos de préstamo de bicicletas la movilidad estudiantil?') to your first evidence slide about Ecobici in Mexico City. Which Spanish signpost guides listeners cleanly into the evidence?",
      choices: [
        "En resumen, muchas bicicletas públicas son de color rojo brillante y tienen dos ruedas estándar con canasta metálica.",
        "Ahora voy a leer diez cifras sueltas en pantalla sin mencionar de qué ciudad, agencia o año provienen esos datos.",
        "Para responder, veamos un dato comprobable: el reporte de Ecobici en Ciudad de México mostró un alza del 18 % en uso juvenil.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish presentation signpost to the stage of a structured talk where it belongs.",
      pairs: [
        ["Hoy quiero explorar una pregunta clave sobre nuestra ciudad.", "Opening — frames the guiding question"],
        ["Según los datos publicados por el observatorio local en 2024.", "Evidence — introduces verifiable support"],
        ["Para ilustrar este punto, veamos el caso concreto de Oaxaca.", "Evidence — zooms into a grounded example"],
        ["En conclusión, esta evidencia confirma nuestra respuesta central.", "Close — ties evidence back to the central answer"],
      ],
    },
    check: {
      prompt:
        "During rehearsal, a student's Spanish talk opens with '¿Por qué importan los archivos comunitarios de fotografía?', shares two verified examples from El Paso and Lima, and ends abruptly with 'Bueno, ya terminé, eso es el final.' Which closing line turns that abrupt stop into a strong structured close?",
      choices: [
        "Y ahora quiero añadir una pregunta diferente sobre gastronomía marina y puertos pesqueros en el norte de Perú.",
        "En resumen, los archivos de El Paso y Lima muestran que las fotos barriales preservan historias que los libros omiten.",
        "Como ya se acabó mi lista de diapositivas preparadas, paso el micrófono sin retomar la pregunta del inicio.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a structured Spanish presentation as a 3-Stop Guided Tour: Stop 1 (Pregunta y rumbo) — tell listeners the exact question you are answering in one sentence. Stop 2 (Prueba verificable) — name one real source, place, or number ('Según...', 'En el barrio de...') and explain how it answers Stop 1. Stop 3 (Cierre redondo) — start with 'En resumen...' and mirror the opening question with your supported takeaway. Clear verbal or visual signposts keep listeners engaged across any presentation modality.",
    transfer: {
      setting: "at a bilingual civic forum",
      prompt:
        "You are presenting in Spanish (via speech, AAC, or captioned slides) at a youth civic forum on the question '¿De qué manera los murales comunitarios transforman espacios abandonados?' You have verified data from Medellín's Comuna 13 cultural collectives and a local youth mural initiative in Los Angeles. Which three-part sequence is strongest?",
      choices: [
        "Start by naming paint brands -> recite five unrelated city names from memory -> close by saying murals use bright blue paint.",
        "Start with the final conclusion -> omit all attributed community examples -> close by asking listeners to invent a question.",
        "Frame the guiding question -> cite Comuna 13 and Los Angeles youth mural data -> close with 'En resumen...' answering the question.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three Spanish presentation scripts answering '¿Cómo apoyan las bibliotecas públicas el acceso digital en comunidades bilingües?' Which script unites a clear opening question, checkable evidence, explicit transitions, and a purposeful close?",
      choices: [
        "Las bibliotecas tienen muchos libros impresos y mesas silenciosas para estudiar. A mí me gusta leer novelas de misterio los viernes por la tarde. Eso sería lo principal por hoy.",
        "Apertura: ¿Cómo reducen la brecha digital? Evidencia: el informe 2025 de San Antonio reportó wifi gratuito y talleres en español para 3,000 familias. Cierre: En conclusión, son un puente comprobable.",
        "¿Alguna vez han visitado una biblioteca pública nueva? Ayer llovió mucho en mi ciudad y olvidé mi paraguas en el autobús escolar, así que decidí estudiar en casa con mis apuntes.",
      ],
      correct: 1,
      rubric: {
        what: "structured a Spanish presentation around a guiding social or cultural question with verifiable evidence, clear signposts, and a synthesizing close",
        notYet:
          "Shares disconnected facts or ends abruptly without answering the opening question or citing checkable evidence.",
        partly:
          "Frames the question and presents a relevant cultural detail in Spanish, then adds clear source attribution or a closing synthesis after a cue.",
        yes: "Guides an audience cleanly from guiding question to checkable evidence and synthesized close via voice, AAC, sign, typing, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.track-story-plot": {
    materials:
      "Spanish short-story narrative excerpts, Motive -> Turning Point -> Consequence chain maps, preterite/imperfect plot highlighters, and AAC character cards",
    stimulus:
      "Fragmento de cuento breve — 'Las llaves del invernadero' (ambientado en Mendoza, Argentina): 'Durante meses, Clara cuidaba en secreto las semillas de tomate criollo que le había dejado su abuelo en el invernadero escolar, porque temía que la comisión de remodelación derribara el viejo techo de vidrio sin salvar los semilleros. Un jueves, al ver los planos nuevos pegados en el pasillo, Clara dudó entre llevarse las macetas a escondidas o hablar con la directora. Finalmente, en lugar de ocultarlas, llevó tres cuadernos de registro botánico a la reunión escolar y mostró que aquellas variedades resistían la sequía mejor que las comerciales. Al ver los datos, la directora detuvo la demolición del ala oeste y propuso integrar el invernadero al proyecto científico.'",
    teach:
      "Tracking a longer Spanish narrative means connecting WHY a character acts (their motive—often framed in imperfect tense with verbs like 'temía', 'cuidaba', 'quería') to the exact moment they make a pivotal decision (the turning point—usually marked in preterite: 'llevó', 'mostró', 'detuvo'). In 'Las llaves del invernadero', Clara's fear of losing her grandfather's heirloom seeds initially drives her to hide them, yet her decision to share her botanical logbooks instead of sneaking them out triggers the turning point that saves the west wing. Tracing motive -> choice -> plot turn shows how characters reshape a story.",
    guided: {
      prompt:
        "Read 'Las llaves del invernadero' closely. What was Clara's underlying motive, and which decision creates the story's turning point?",
      choices: [
        "Clara wanted to win a regional gardening contest, so she secretly threw away the remodeling plans posted in the hallway.",
        "Clara disliked sharing science equipment with classmates, so she locked the greenhouse doors and skipped the school meeting.",
        "Wanting to protect her grandfather's seeds, Clara showed drought-resistance notebooks instead of hiding pots, saving the wing.",
      ],
      correct: 2,
      hint: "Connect the imperfect motive ('temía que derribara... sin salvar los semilleros') to the preterite pivot ('en lugar de ocultarlas, llevó tres cuadernos...').",
    },
    practice: {
      prompt:
        "Why did the principal halt the demolition of the west wing at the end of the Mendoza excerpt?",
      choices: [
        "Clara's botanical logs showed the heirloom varieties resisted drought better than commercial seeds, proving scientific value.",
        "The local construction crew ran short of glass panels and canceled every school remodeling contract scheduled across Mendoza.",
        "Clara's grandfather phoned the school board during the session and threatened to reclaim the donated greenhouse tools.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish story detail from 'Las llaves del invernadero' to its narrative element on the plot chain.",
      pairs: [
        ["Temía que derribaran el techo sin salvar las semillas de su abuelo", "Character motive (background driver)"],
        ["Vio los planos de remodelación pegados en el pasillo", "Inciting pressure forcing a decision"],
        ["En lugar de ocultar las macetas, presentó sus cuadernos de registro", "Pivotal turning point (character choice)"],
        ["La directora detuvo la demolición e integró el invernadero", "Plot consequence / resolution"],
      ],
    },
    check: {
      prompt:
        "Read this short narrative turn set in Granada, Spain: 'Mateo nunca dejaba que nadie escuchara sus canciones porque creía que su letra era demasiado personal. Sin embargo, cuando su hermana menor se puso triste tras mudarse de barrio, Mateo le cantó una pieza sobre las calles de su infancia. Esa noche ella grabó el audio con su permiso y lo envió a la radio juvenil del instituto, donde tres músicos lo invitaron a formar un grupo.' Which character motive triggers the turning point?",
      choices: [
        "Mateo's ambition to get famous on radio led him to mail recordings to every station in Granada.",
        "Mateo's care for his homesick younger sister overcame his fear of sharing his lyrics, setting off the recording and band invitation.",
        "Mateo's sister wanted to embarrass him publicly because she disliked moving to a new neighborhood.",
      ],
      correct: 1,
    },
    reteach:
      "Build a 3-Box Plot Chain whenever you read a longer Spanish story: Box 1 (Motivo — Imperfecto: 'quería', 'temía', 'buscaba') = What does the character care about or fear? Box 2 (Decisión / Giro — Pretérito: 'decidió', 'confesó', 'presentó') = What unexpected action breaks the old pattern? Box 3 (Cambio posterior) = How does the situation or another character respond because of Box 2? Linking Box 1 -> Box 2 -> Box 3 reveals the story's spine.",
    transfer: {
      setting: "in a Spanish literature circle",
      prompt:
        "In a short story from Cusco, Peru, two characters make choices: Raúl silently quits the community chess club after losing one match, while Valeria stays to ask the retired champion how he read her endgame mistakes and later opens a beginner's table for younger students. Which choice turns the club's trajectory, and what motive drives it?",
      choices: [
        "Valeria's curiosity to understand her mistakes drives her to seek mentorship and then launch a beginner's table, expanding the club's reach.",
        "Raúl's decision to quit forces the retired champion to close the community chess club permanently.",
        "Neither character has a motive in the story because chess matches depend solely on luck rather than decisions.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short story excerpt set in San Juan, Puerto Rico: 'Julián siempre rechazaba leer en voz alta ante el grupo porque le preocupaba trabarse en los versos largos. Cuando el taller de poesía necesitó a alguien que proyectara subtítulos y coordinara el ritmo visual para una presentación accesible, Julián vio una forma de participar con seguridad. Al preparar cada verso en pantalla, memorizó las pausas y en la función final decidió recitar la última estrofa junto a su compañera ante un público entusiasmado.' Which summary connects Julián's motive to the final plot turn accurately?",
      choices: [
        "Julián skipped the final poetry showcase altogether because he disliked managing caption pacing and stage screens for classmates.",
        "Julián's classmate unexpectedly pushed him onto the stage without warning, causing him to forget the closing stanza of the poem.",
        "Fearing stumbles aloud, Julián ran captions to join safely—and learning the poem's rhythm gave him confidence to recite the finale.",
      ],
      correct: 2,
      rubric: {
        what: "traced how a character's underlying motive in a Spanish narrative drove a pivotal choice and reshaped subsequent plot events",
        notYet:
          "Retells isolated plot events without identifying the character's motive or showing which choice caused the story's turning point.",
        partly:
          "Identifies either the character's motive or the turning point accurately, then links cause and consequence after rereading.",
        yes: "Connects character motive, turning-point decision, and resulting plot shift accurately via voice, typing, AAC, sign, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.10.write-evaluative-review": {
    materials:
      "Spanish review blueprint cards (Descripción / Criterios positivos y matices / Recomendación con perfil), evaluative connectors (aunque, sin embargo, vale la pena, recomiendo... a quienes...), and digital drafting frames",
    stimulus:
      "Notas de reseña — Café-Librería 'La Brújula' (barrio de Chapinero, Bogotá): • Descripción: local luminoso con estanterías de novela gráfica, bebidas de café colombiano y mesas amplias con enchufes. • Puntos fuertes: atención amable, menú con opciones veganas y espacio tranquilo con buena iluminación para estudiar. • Matiz / punto débil: los sábados por la tarde se llena pronto y el wifi se vuelve lento después de las cuatro. • Veredicto: ideal para estudiar entre semana o leer sin prisa; menos cómodo si necesitas videollamadas el sábado.",
    teach:
      "A credible Spanish review of a film, restaurant, bookshop, or app goes far beyond 'Me gustó mucho' or 'Es aburrido.' High-school reviewers combine three balanced parts: (1) Concrete description telling readers what to expect; (2) Criterion-based evaluation weighing specific strengths alongside honest caveats using contrast connectors ('aunque...', 'sin embargo...', 'eso sí...'); and (3) A targeted recommendation specifying WHO would get the most out of it ('Lo recomiendo especialmente a quienes...', 'Vale la pena si buscas...'). That balance makes your review genuinely helpful to real decision-makers.",
    guided: {
      prompt:
        "Using the Chapinero bookshop-café notes above, which Spanish review paragraph describes, evaluates with criteria, and makes a targeted recommendation?",
      choices: [
        "La Brújula une librería y café con buen trato y mesas amplias; aunque el sábado el wifi es lento, la recomiendo para estudiar entre semana.",
        "Fui a La Brújula el martes con mi primo y pedí una bebida caliente; es un local muy bonito y le doy cinco estrellas sin añadir detalles.",
        "La Brújula me pareció pésima porque los sábados entra mucha gente, así que nadie debería visitar ninguna librería del barrio de Chapinero.",
      ],
      correct: 0,
      hint: "Check for all three elements: concrete description, balanced strength + caveat ('aunque...'), and who benefits most.",
    },
    practice: {
      prompt:
        "You are reviewing a Spanish language-learning flashcard app that offers clear native-speaker audio and customizable high-contrast fonts, yet locks offline mode behind a paid subscription. Which evaluative Spanish sentence balances strength and caveat fairly?",
      choices: [
        "La aplicación tiene botones azules, un logotipo minimalista y fue descargada por estudiantes de varios institutos durante este semestre.",
        "Destaca por su audio claro y tipografía de alto contraste; sin embargo, conviene saber que el modo sin conexión requiere suscripción.",
        "Nunca pruebes aplicaciones con planes de pago porque el audio claro no sirve absolutamente de nada para repasar vocabulario escolar.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish review sentence to the evaluative component it contributes.",
      pairs: [
        ["El documental de 75 minutos sigue a tres jóvenes músicas en Veracruz.", "Concrete description (what to expect)"],
        ["La fotografía y el sonido en vivo sobresalen por su cercanía.", "Positive criterion evaluation"],
        ["Eso sí, el ritmo del segundo acto resulta algo repetitivo.", "Balanced caveat / limitation"],
        ["Lo recomiendo a quienes disfrutan biografías musicales con enfoque comunitario.", "Targeted recommendation for a specific reader"],
      ],
    },
    check: {
      prompt:
        "A classmate's Spanish movie review reads: 'La película «Nubes de Sal» trata sobre un viaje en tren por el norte de Argentina. Me gustó bastante. Véanla todos.' Which revision adds evaluative criteria and a useful audience fit?",
      choices: [
        "Replace 'bastante' with 'muchísimo' and add three exclamation marks after 'Véanla todos' so the closing sounds livelier.",
        "Retell the entire ending of the film scene by scene so potential viewers already know every plot surprise beforehand.",
        "Add two criteria (realistic dialogue and Andean visuals vs. a slow start) and note it fits fans of character-driven dramas.",
      ],
      correct: 2,
    },
    reteach:
      "Draft any Spanish review with the 3-Step Buyer's Guide: Step 1 (¿Qué es?) — 1 concrete sentence orienting the reader. Step 2 (Lo mejor + pero...) — name two observable criteria that impressed you, then pair one honest caveat using 'aunque' or 'sin embargo'. Step 3 (¿Para quién?) — close with 'Vale la pena para quienes...' so readers immediately know whether the restaurant, film, or app matches their own needs.",
    transfer: {
      setting: "posting on a teen arts guide",
      prompt:
        "You visited an interactive science exhibit in Valencia, Spain: hands-on robotics stations and bilingual Spanish-English audio guides were outstanding, while ticket lines exceeded thirty minutes without online reservation. Which Spanish review gives fellow teens the most actionable recommendation?",
      choices: [
        "Las estaciones de robótica y audioguías bilingües valen la pena; eso sí, reserva en línea para evitar filas de media hora. Ideal para fans de ciencia.",
        "La exposición científica de Valencia está ubicada cerca de un parque urbano muy amplio y abre al público de martes a domingo durante el otoño.",
        "No vayan nunca a esta exposición científica porque esperar media hora en taquilla arruina por completo cualquier taller práctico de robótica.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three Spanish reviews of 'Tacos del Sol', a food truck in Tucson praised for fresh handmade corn tortillas and bright vegetarian cactus ('nopales') fillings, though seating is strictly outdoor standing tables with limited shade at noon. Which review delivers clear description, balanced criteria, and a targeted recommendation?",
      choices: [
        "Ofrece tortillas a mano y ricos nopales a buen precio; aunque solo tiene mesas altas al sol al mediodía, lo recomiendo al atardecer o para llevar.",
        "Tacos del Sol es un camión de comida conocido en Tucson donde preparan tacos todos los días y muchas personas caminan frente a la esquina.",
        "Le pongo cero estrellas a Tacos del Sol únicamente porque al mediodía hace calor afuera, sin mencionar ni el sabor de la comida ni el servicio.",
      ],
      correct: 0,
      rubric: {
        what: "crafted a balanced Spanish evaluative review combining concrete description, criterion-based strengths and caveats, and an audience-targeted recommendation",
        notYet:
          "Gives only a bare opinion ('me gustó' / 'no sirve') or summarizes facts without evaluative criteria or audience guidance.",
        partly:
          "Describes the experience and notes strengths in Spanish, then adds an honest caveat or specific target-reader recommendation with a cue.",
        yes: "Integrates concrete description, balanced criteria with contrast connectors, and a targeted recommendation via typing, voice, AAC, tiles, or selection.",
      },
    },
  },
};
