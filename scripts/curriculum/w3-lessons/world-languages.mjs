/**
 * Wave 3 lesson sources — World Languages (Spanish), Grades 6–8
 * (k12w2-world-languages-k-8, Lingua).
 *
 * Covers all 45 Grade 6, Grade 7, and Grade 8 skills in the Wave 3 manifest
 * for shard `world-languages`. Lessons feature middle-school Spanish language
 * comprehension, expression recognition, script literacy, and intercultural
 * inquiry grounded in specific Spanish-speaking communities. All scored checks
 * are comprehension and expression recognition checks only, never claiming
 * certified proficiency ratings, and honoring voice, AAC, sign, keyboard,
 * word tiles, and switch scan equally without timed pressure.
 */
export const lessons = {
  // =========================================================================
  // GRADE 6 (15 skills)
  // =========================================================================

  "aivo.world-languages.6.audio-main-details": {
    materials:
      "captioned Spanish audio scripts, two-column briefing cards (Purpose / Action Details), color highlighters, and AAC topic boards",
    stimulus:
      "School Voicemail Transcript (Escuela Secundaria Benito Juárez, Puebla, Mexico): 'Buenas tardes, familia Morales. Habla la profesora Delgado del club de robótica. Mañana jueves la reunión cambia de salón: nos vemos en el laboratorio 204 a las cuatro y media de la tarde. Por favor, traigan su cuaderno de diseños y una botella de agua. Gracias y hasta mañana.'",
    teach:
      "When you listen to a Spanish announcement or voicemail, your job is not to translate every word from memory — it is to deliver a clear briefing someone can act on. First, identify the main reason for the message by listening for who is calling and what changed ('la profesora Delgado del club de robótica' and 'la reunión cambia de salón'). Next, pull two concrete action details such as time, place, or items to bring ('laboratorio 204', 'a las cuatro y media', 'cuaderno de diseños'). Pairing Spanish time and location anchors with captions or replay lets you confirm every detail calmly.",
    guided: {
      prompt:
        "Review Profesora Delgado's voicemail transcript about the robotics club. What is the main purpose of this message?",
      choices: [
        "To tell the Morales family tomorrow's robotics club meeting moved rooms",
        "To let the Morales family know the robotics competition moved to next Friday",
        "To ask robotics students to return borrowed tablets to the main school library",
      ],
      correct: 0,
      hint: "Look at the sentence right after Profesora Delgado introduces herself: 'Mañana jueves la reunión cambia de salón.'",
    },
    practice: {
      prompt:
        "According to the same voicemail from Puebla, which pair of details does a student need in order to show up prepared tomorrow?",
      choices: [
        "Meet in Room 108 on Friday morning with a calculator",
        "Go to Lab 204 at 4:30 p.m. with a design notebook and water",
        "Wait by the front gate at 2:00 p.m. with a sports uniform",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish phrase from a community announcement to the type of briefing detail it provides.",
      pairs: [
        ["en el laboratorio 204", "Location detail"],
        ["a las cuatro y media de la tarde", "Time detail"],
        ["traigan su cuaderno de diseños", "Item to bring"],
        ["la reunión cambia de salón", "Main reason for the call"],
      ],
    },
    check: {
      prompt:
        "You hear a bilingual library announcement in San Antonio: 'Atención, visitantes. La sala de cómputo cierra en veinte minutos, a las seis en punto. Guarden sus documentos en una memoria USB.' Which briefing captures the main purpose and an action detail?",
      choices: [
        "The library is opening a new computer workshop for students on Tuesday afternoon at 6:00 p.m.",
        "Visitors may borrow free USB drives from the front desk throughout the entire weekend hours",
        "The computer room closes at 6:00 p.m., so visitors must save their work on a USB drive",
      ],
      correct: 2,
    },
    reteach:
      "Think of a Spanish audio briefing as a three-box sticky note: Box 1 = Why did they call? Box 2 = When and where? Box 3 = What must we bring or do? Replay the audio or read the transcript once just to fill Box 1 using the main verb ('cambia', 'cierra', 'empieza'). Then replay a second time to catch numbers and nouns for Boxes 2 and 3 — words like 'jueves', 'cuatro y media', 'laboratorio 204', and 'cuaderno'. Checking one box per pass keeps spoken Spanish manageable.",
    transfer: {
      setting: "at a train station",
      prompt:
        "Over a loudspeaker at Atocha Station in Madrid, you hear: 'Pasajeros del tren a Sevilla de las 10:15, el embarque se realiza ahora por la vía 7. Tengan su billete listo.' What briefing should you share with your travel group?",
      choices: [
        "Our 10:15 train to Seville is boarding at Track 7, so we need our tickets ready",
        "The 10:15 train to Seville has been delayed by seven hours due to rain",
        "Passengers must buy a new breakfast voucher at Platform 10 before boarding",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A soccer coach in San José, Costa Rica leaves this voicemail: 'Hola equipo. Por la lluvia, el entrenamiento de hoy pasa al gimnasio cubierto a las cinco. Necesitan zapatos deportivos limpios y su camiseta azul.' Which message gives a teammate the accurate purpose and two needed details?",
      choices: [
        "Practice is moved outdoors to the park at four, so bring sunglasses and sunscreen",
        "Rain moved practice into the indoor gym at five, so bring clean gym shoes and the blue jersey",
        "The coach canceled tonight's game and asked everyone to wash their uniforms at home",
      ],
      correct: 1,
      rubric: {
        what: "extracted the main purpose and two actionable details from a short Spanish announcement or voicemail",
        notYet:
          "Repeats an isolated Spanish noun without stating why the message was sent or which schedule and supply details matter.",
        partly:
          "Identifies either the main reason for the message or one schedule detail, then locates the second detail after replaying the clip.",
        yes: "States the main purpose of the Spanish message and selects two accurate action details via voice, typing, AAC, tiles, or selection.",
      },
    },
  },

  "aivo.world-languages.6.blog-post-comparison": {
    materials:
      "side-by-side daily schedule tables, Spanish comparison connectors chart (también, mientras que, en cambio, pero), and digital blog-post frames",
    stimulus:
      "Student Blog Snippet — Mateo in Córdoba, Argentina: 'En mi escuela, las clases empiezan a las siete y media de la mañana y terminan a la una de la tarde. Almuerzo en casa con mi abuela a las dos. Por la tarde hago la tarea y juego al básquet en el club del barrio. Los viernes ceno tarde, a las nueve y media.'",
    teach:
      "A strong Spanish comparison blog post does more than list your own schedule — it connects your routine directly to a detail from another student's account. Use similarity connectors like 'también' (also) and 'igual que' (just like) when routines match, and contrast connectors like 'pero' (but), 'en cambio' (on the other hand), and 'mientras que' (whereas) when they differ. Notice how Mateo in Córdoba finishes school at 1:00 p.m. and eats lunch at home at 2:00 p.m., which creates a clear anchor for comparing school hours, lunch locations, and afternoon activities.",
    guided: {
      prompt:
        "Read Mateo's blog snippet from Córdoba. Which Spanish sentence best compares your routine to Mateo's using a specific detail from his post?",
      choices: [
        "Me gustan mucho los gatos grises y siempre llevo un cuaderno azul nuevo en mi mochila escolar.",
        "Mateo vive en Argentina y Córdoba es una ciudad muy grande con museos históricos y parques.",
        "Mateo almuerza en casa a las dos, pero yo almuerzo en la cafetería escolar a las doce.",
      ],
      correct: 2,
      hint: "Look for a sentence that cites one exact detail from Mateo's day and links it with a contrast word like 'pero'.",
    },
    practice: {
      prompt:
        "You want to show one similarity between your afternoon and Mateo's afternoon in your blog post. Which Spanish sentence uses a comparison connector accurately?",
      choices: [
        "Igual que Mateo, hago la tarea por la tarde antes de practicar deportes.",
        "Mateo come a las dos, entonces mi mochila es verde y grande.",
        "A diferencia de Mateo, mi escuela tiene doce ventanas en el pasillo.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Spanish connector phrase into whether it highlights a similarity or a difference between two daily routines.",
      pairs: [
        ["Al igual que Mateo, hago la tarea", "Shows a similarity"],
        ["Yo también juego deportes", "Shows a similarity"],
        ["En cambio, en mi casa cenamos temprano", "Shows a difference"],
        ["Mientras que Mateo almuerza en casa, yo como en la escuela", "Shows a difference"],
      ],
    },
    check: {
      prompt:
        "A classmate drafts this blog comparison: 'Mateo empieza sus clases a las siete y media. Yo empiezo a las ocho y cuarto. Mateo cena a las nueve y media. Yo ceno a las seis.' Which revision improves the flow by linking the routines clearly?",
      choices: [
        "Remove all exact clock times from the blog post so the comparison stays short and simple",
        "Connect the paired times with contrast words such as 'mientras que' and 'en cambio'",
        "Replace Mateo's schedule details with general facts about Argentina's major cities",
      ],
      correct: 1,
    },
    reteach:
      "Build a blog comparison sentence in three modular slots using tiles, keyboard, or AAC cards: [Peer's detail] + [Bridge word] + [Your detail]. For example: [Mateo termina las clases a la una] + [mientras que] + [yo salgo de la escuela a las tres]. Putting Mateo's fact right beside your matching category (start time with start time, dinner with dinner) keeps the comparison clear instead of listing unrelated facts.",
    transfer: {
      setting: "on a class exchange forum",
      prompt:
        "Lucía in Valencia, Spain posts: 'Voy a la escuela caminando con mi hermana y meriendo fruta a las cinco.' Which reply adds a grounded comparison to the exchange forum?",
      choices: [
        "Valencia está cerca del mar Mediterráneo y hace bastante calor durante los meses de julio y agosto en verano.",
        "Mi clase favorita en sexto grado es ciencias porque hacemos experimentos interesantes con el microscopio cada lunes.",
        "Lucía camina a la escuela; en cambio, yo tomo el autobús, pero también como fruta por la tarde.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are finishing a short blog post comparing your weekdays to Mateo's account from Córdoba. Which closing paragraph pairs a similarity and a difference using concrete details from his text?",
      choices: [
        "Igual que Mateo, hago tarea por la tarde; en cambio, él almuerza en casa a las dos y yo como en la escuela al mediodía.",
        "Mateo vive en la ciudad de Córdoba en Argentina y tiene una rutina interesante todos los días de la semana escolar con sus amigos.",
        "Por la mañana desayuno cereales con fruta, estudio matemáticas y ciencias, y luego juego videojuegos en mi habitación hasta cenar.",
      ],
      correct: 0,
      rubric: {
        what: "compared personal daily routines with a target-culture peer's blog account using accurate Spanish connectors and cited details",
        notYet:
          "Lists personal daily activities without referencing a specific detail from the peer's Spanish blog post.",
        partly:
          "Mentions one detail from the peer's routine and one personal detail, then adds a matching similarity or contrast connector with a prompt.",
        yes: "Pairs personal routine details directly with cited details from the peer's account using accurate Spanish similarity and contrast connectors.",
      },
    },
  },

  "aivo.world-languages.6.compare-idioms-proverbs": {
    materials:
      "bilingual proverb comparison cards, literal-vs-figurative sketch strips, and regional cultural notes from Mexico, Colombia, and Spain",
    stimulus:
      "Proverb Pair — Spanish (widely used across Mexico, Spain, and Latin America): 'En boca cerrada no entran moscas' (Literally: Flies do not enter a closed mouth) | English parallel: 'Silence is golden' / 'Think before you speak.' Second pair — Spanish: 'Camarón que se duerme se lo lleva la corriente' (Literally: The shrimp that falls asleep is carried away by the current) | English parallel: 'You snooze, you lose.'",
    teach:
      "Idioms and proverbs ('dichos' and 'refranes') rarely mean their word-for-word literal translation. Instead, they package everyday wisdom in vivid images drawn from local life — like a river current sweeping away a sleepy shrimp, or flies buzzing near an open mouth. Comparing a Spanish refrán with an English saying helps you look at two layers: first, what practical advice both sayings share in real situations, and second, what imagery each language uses to express that cultural value, such as alertness, patience, or cooperation.",
    guided: {
      prompt:
        "Look at 'Camarón que se duerme se lo lleva la corriente.' A friend forgets to sign up for the school art trip before the spots fill up. What advice does this refrán communicate here?",
      choices: [
        "Always pack seafood when traveling near a river",
        "Stay alert and act in time so you do not miss an opportunity",
        "Take an afternoon nap before choosing school electives",
      ],
      correct: 1,
      hint: "Focus on the figurative meaning behind a shrimp falling asleep in moving water, rather than literal marine biology.",
    },
    practice: {
      prompt:
        "In many Spanish-speaking communities, elders say 'Poco a poco se anda lejos' (Little by little, one walks far). Which English proverb offers the closest parallel advice?",
      choices: [
        "Don't cry over spilled milk",
        "Birds of a feather flock together",
        "Slow and steady wins the race",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish refrán to the real-life advice it expresses.",
      pairs: [
        ["En boca cerrada no entran moscas", "Stay quiet so you avoid saying something regrettable"],
        ["Poco a poco se anda lejos", "Steady small steps lead to big progress"],
        ["Más vale prevenir que lamentar", "Preparing ahead is better than regretting later"],
        ["Quien mucho abarca, poco aprieta", "Trying to do too many things at once lowers quality"],
      ],
    },
    check: {
      prompt:
        "Compare 'En boca cerrada no entran moscas' with 'Think before you speak.' What is one accurate cultural comparison between the two sayings?",
      choices: [
        "Both warn against careless speech, while the Spanish saying uses a vivid everyday image",
        "The Spanish saying encourages speaking loudly in crowds, while the English saying advises silence",
        "Only the English saying is about careful speech; the Spanish saying is strictly a kitchen rule",
      ],
      correct: 0,
    },
    reteach:
      "Whenever a Spanish saying sounds strange word for word, run the Literal-to-Lesson two-step. Step 1: Sketch the literal image — for 'Más vale tarde que nunca', picture arriving late versus never arriving; for 'En boca cerrada no entran moscas', picture someone talking too much and catching trouble like a fly. Step 2: Ask, 'When would an aunt, coach, or neighbor say this?' That real-life situation reveals the shared advice across languages.",
    transfer: {
      setting: "during a family heritage project",
      prompt:
        "Your partner interviews a grandmother from Bogotá who quotes 'Al mal tiempo, buena cara' (To bad weather, a good face) when explaining how her neighborhood handled a rainy harvest. Which comparison fits her meaning?",
      choices: [
        "It tells farmers to check regional weather forecasts before planting seasonal crops",
        "It parallels 'Keep your chin up,' valuing resilience and a steady attitude during setbacks",
        "It warns neighbors never to step outdoors without wearing waterproof coats and boots",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare the Spanish idiom 'Echar una mano' (to lend a hand) and the proverb 'Dos cabezas piensan mejor que una' (two heads think better than one). Which explanation accurately contrasts the situations and shared value they reveal?",
      choices: [
        "Both sayings describe physical stretching exercises used for warming up together before gym class",
        "The first means giving away winter gloves to neighbors, while the second means studying silently alone",
        "Both value teamwork: the first offers practical help while the second praises shared problem-solving",
      ],
      correct: 2,
      rubric: {
        what: "explained the situational meaning of Spanish and English sayings and compared the advice and imagery each conveys",
        notYet:
          "Translates a Spanish idiom word for word without connecting its image to a practical real-life situation.",
        partly:
          "Identifies the figurative meaning of one saying accurately, then links it to an English parallel when given a prompt.",
        yes: "Explains the real-life advice of both sayings accurately and compares how each language's imagery reflects shared or distinct values.",
      },
    },
  },

  "aivo.world-languages.6.connected-paragraph-transitions": {
    materials:
      "color-coded Spanish transition word tiles (primero, después, también, sin embargo, finalmente), paragraph draft strips, and accessible word-bank boards",
    stimulus:
      "Draft Student Paragraph (No Transitions): 'Me llamo Sofía y tengo doce años. Estudio en la escuela secundaria. Mi clase favorita es arte. Me gusta tocar la guitarra en mi tiempo libre. No tengo mucho tiempo los martes porque practico natación. Los fines de semana descanso con mi familia.'",
    teach:
      "Lists of short Spanish sentences are easy to write, yet they can sound choppy when every sentence stands alone. Transition words ('conectores') tell your reader how one idea leads into the next: use 'primero', 'después', and 'finalmente' for order; 'además' and 'también' to add another school or free-time detail; 'porque' to give a reason; and 'sin embargo' or 'pero' to signal a shift or contrast. Adding just three well-placed transitions turns Sofía's six loose sentences into one smooth, connected middle-school paragraph.",
    guided: {
      prompt:
        "Look at Sofía's draft sentences: 'Me gusta tocar la guitarra en mi tiempo libre. _____, no tengo mucho tiempo los martes porque practico natación.' Which Spanish transition clearly signals the contrast?",
      choices: [
        "Sin embargo",
        "Primero",
        "Por ejemplo",
      ],
      correct: 0,
      hint: "Sofía is shifting from something she enjoys to a schedule limit on Tuesdays — pick a contrast connector meaning 'however.'",
    },
    practice: {
      prompt:
        "Sofía wants to add her favorite class right after introducing her school: 'Estudio en la escuela secundaria y mi clase favorita es arte. _____, participo en el club de fotografía.' Which connector best adds this second school detail?",
      choices: [
        "Pero",
        "Además",
        "Antes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Spanish transition word into the job it performs inside a paragraph about school and free time.",
      pairs: [
        ["primero / después", "Shows time sequence"],
        ["además / también", "Adds a related detail"],
        ["sin embargo / pero", "Introduces a contrast"],
        ["por eso / porque", "Connects cause and effect"],
      ],
    },
    check: {
      prompt:
        "Read this student draft: 'Me encanta leer cómics. Después, me gusta escuchar música. Finalmente, no me gustan los exámenes largos.' What makes the transition words confusing here?",
      choices: [
        "The paragraph mixes Spanish school nouns with English hobby names instead of keeping one language",
        "The draft omits the writer's grade level and lists only two personal free-time preferences",
        "Sequence words ('después', 'finalmente') replace addition ('también') and contrast ('pero')",
      ],
      correct: 2,
    },
    reteach:
      "Think of Spanish transitions like road signs between two ideas. Read the sentence before the blank and the sentence after the blank. Are the two sentences going in the same direction (two hobbies)? Place an Add sign: 'también' or 'además'. Are they turning in a new direction (a hobby vs. a busy day)? Place a Turn sign: 'pero' or 'sin embargo'. Are they happening step by step? Place a Sequence sign: 'primero', 'luego', 'finalmente'.",
    transfer: {
      setting: "writing a pen-pal introduction",
      prompt:
        "You are writing a short Spanish bio for a pen pal in Quito, Ecuador: 'Soy Diego y vivo en Chicago. En la escuela estudio ciencias y música. _____ juego al ajedrez los jueves, _____ los sábados prefiero andar en bicicleta con mis primos.' Which pair of transitions fits smoothly?",
      choices: [
        "También ... pero",
        "Porque ... primero",
        "Finalmente ... además",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which revised version of a middle-school Spanish paragraph connects self, school, and free-time details with accurate transitions?",
      choices: [
        "Me llamo Elena y estudio historia en sexto grado. Primero participo en el coro escolar. Sin embargo dibujo retratos en mi tiempo libre. Finalmente tengo práctica de voleibol los miércoles.",
        "Me llamo Elena y estudio historia en sexto grado; además, canto en el coro. En mi tiempo libre dibujo, pero los miércoles descanso porque tengo voleibol.",
        "Soy Elena y voy a la escuela secundaria en sexto grado. Me gusta historia. Me gusta el coro. Me gusta dibujar retratos. Practico voleibol los miércoles por la tarde con mi equipo.",
      ],
      correct: 1,
      rubric: {
        what: "connected ideas about self, school, and free time in Spanish using transitions that match sequence, addition, contrast, or reason",
        notYet:
          "Places Spanish sentences side by side without connectors or inserts a transition that conflicts with the link between ideas.",
        partly:
          "Uses one accurate addition or sequence connector, then adjusts a contrast or cause connector when checking sentence meaning.",
        yes: "Selects and applies Spanish transitions accurately across school and free-time sentences so shifts between ideas read smoothly.",
      },
    },
  },

  "aivo.world-languages.6.daily-life-comparison-talk": {
    materials:
      "two-slide visual comparison boards, Spanish cue cards (Por la mañana..., Mientras que...), and multimodal sharing options (voice, AAC, sign, or captioned slides)",
    stimulus:
      "Presentation Visual — Two Daily Timelines: Slide A (Camila, Medellín, Colombia): 6:30 a.m. desayuno con arepa y fruta → 7:15 a.m. clases en el colegio → 2:00 p.m. almuerzo en familia → 4:30 p.m. taller de música. | Slide B (Presenter's Day): 7:15 a.m. desayuno con avena → 8:15 a.m. clases → 12:10 p.m. almuerzo en la escuela → 4:00 p.m. práctica de arte.",
    teach:
      "When you share a short Spanish presentation comparing your day with a peer's day — whether spoken aloud, delivered with an AAC device, signed with captions, or presented via recorded slides — structure helps your audience follow both timelines. Start by introducing who you are comparing ('Hoy comparo mi rutina con la rutina de Camila en Medellín'). Then pair one similarity ('Las dos tenemos una actividad creativa por la tarde') with one concrete difference backed by an example from her timeline ('Camila desayuna arepa a las seis y media; en cambio, yo desayuno avena a las siete y cuarto').",
    guided: {
      prompt:
        "Using the two timelines on the presentation board, which opening line gives the audience the clearest Spanish framing before sharing details?",
      choices: [
        "Las arepas son comidas redondas de maíz muy populares en muchos países de América Latina.",
        "Hoy voy a repasar los números del uno al treinta y los siete días de la semana escolar.",
        "Hoy presento mi rutina diaria y la comparo con el día escolar de Camila en Medellín.",
      ],
      correct: 2,
      hint: "Choose the line that names both routines being compared and identifies Camila's city.",
    },
    practice: {
      prompt:
        "During the presentation, you want to highlight one concrete difference from Slide A and Slide B. Which Spanish statement uses an accurate example from Camila's timeline?",
      choices: [
        "Camila almuerza en casa a las dos, mientras que yo almuerzo en la escuela a las doce y diez.",
        "Camila y yo empezamos las clases de la mañana exactamente a las nueve con el mismo horario escolar.",
        "Camila nunca desayuna antes de salir hacia el colegio y siempre cena avena a las cuatro de la tarde.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Spanish presentation card into the section of a daily-life comparison talk where it belongs.",
      pairs: [
        ["Hoy comparo mi día con el de Camila en Medellín.", "Opening introduction"],
        ["Al igual que Camila, tengo una clase creativa por la tarde.", "Shared similarity"],
        ["Camila empieza a las siete y cuarto; en cambio, yo empiezo a las ocho y cuarto.", "Specific difference"],
        ["Gracias por escuchar nuestra comparación de rutinas.", "Polite closing"],
      ],
    },
    check: {
      prompt:
        "A presenter shares four sentences about their own day and ends by saying only 'Camila es de Colombia.' What is missing to make this a true side-by-side comparison?",
      choices: [
        "A detailed list of Colombian mountain heights, major rivers, and regional exports",
        "Paired examples from Camila's schedule linked to the presenter's day with connectors",
        "Reading the presenter's four sentences twice without pointing to the visual timeline",
      ],
      correct: 1,
    },
    reteach:
      "Use a four-card storyboard to rehearse at your own pace with voice, AAC, captions, or cue cards. Card 1 names both people ('Mi rutina y la rutina de Camila'). Card 2 points to one green match on the chart ('También...' / 'Al igual que...'). Card 3 points to one blue contrast with a specific example ('Camila..., pero yo...'). Card 4 closes politely ('Gracias por su atención'). Pointing to each timeline bar keeps listeners synced with your Spanish.",
    transfer: {
      setting: "at a school cultural showcase",
      prompt:
        "At an evening showcase, you present alongside a visual of Tomás's day in Oaxaca, Mexico (walk to school at 7:45 a.m., eat tlayudas or soup at 2:30 p.m., soccer at 5:00 p.m.). Which brief bilingual slide script demonstrates a clear similarity and difference?",
      choices: [
        "Oaxaca tiene edificios históricos de piedra verde, museos fascinantes y mercados coloridos en el centro de la ciudad.",
        "Yo juego deportes por la tarde, estudio español los lunes y miércoles, y me gusta leer novelas en mi casa.",
        "Igual que Tomás, hago deporte a las cinco; pero él almuerza a las dos y media y yo al mediodía.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which rehearsed Spanish mini-talk best presents two daily routines side by side using Camila's Medellín timeline?",
      choices: [
        "Buenas tardes. Comparo mi rutina con Camila en Medellín. Igual que ella, tengo arte por la tarde; en cambio, ella desayuna arepa a las 6:30 y yo avena a las 7:15. Gracias.",
        "Buenas tardes. Hoy les cuento mi rutina diaria: desayuno avena a las siete y cuarto, mi escuela abre a las ocho y cuarto, almuerzo en la cafetería y practico arte a las cuatro. Gracias.",
        "Buenas tardes. Medellín es una ciudad verde entre montañas en Colombia donde hay festivales de flores, parques públicos, arepas calientes y muchos colegios secundarios muy grandes. Gracias.",
      ],
      correct: 0,
      rubric: {
        what: "presented a structured Spanish comparison of personal daily life and a target-culture peer's routine with at least one similarity and one cited difference",
        notYet:
          "Shares only personal routine details or general geographic facts without comparing specific parts of both daily schedules.",
        partly:
          "States either a similarity or a difference between the two routines, then adds the second comparison with cue-card support.",
        yes: "Delivers a clear side-by-side routine comparison (via voice, AAC, sign, or captioned recording) citing concrete examples from the peer's schedule.",
      },
    },
  },

  "aivo.world-languages.6.follow-recipe-instructions": {
    materials:
      "numbered picture-step cards for agua fresca and papel picado, Spanish action-verb strip (lava, corta, mezcla, dobla, recorta), and replayable audio clips",
    stimulus:
      "Audio Cooking Guide — Agua de Sandía (Watermelon Agua Fresca, popular in Mexican mercados and family meals): 'Paso uno: lava bien las manos y la sandía. Paso dos: corta la sandía en cubos pequeños con ayuda de un adulto. Paso tres: pon los cubos, dos tazas de agua fría y jugo de limón en la licuadora. Paso cuatro: mezcla los ingredientes hasta que quede suave y sirve con hielo.'",
    teach:
      "Following multi-step spoken instructions in Spanish works best when you anchor each step to two clues: the sequence marker ('paso uno', 'primero', 'luego', 'por último') and the command verb ('lava' = wash, 'corta' = cut, 'pon' = put, 'mezcla' = blend/mix, 'sirve' = serve). Keeping picture cards lined up in front of you lets you point to or tap the exact visual step as you hear each Spanish verb, confirming you have not skipped an action.",
    guided: {
      prompt:
        "Listen to the agua de sandía audio guide. According to Paso tres, which ingredients go into the blender ('la licuadora')?",
      choices: [
        "Whole uncut watermelon slices, warm milk, and brown sugar",
        "Watermelon cubes, two cups of cold water, and lime juice",
        "Crushed ice cubes, cinnamon sticks, and sweet vanilla tea",
      ],
      correct: 1,
      hint: "Find 'Paso tres: pon...' in the transcript and match the three nouns right before 'en la licuadora.'",
    },
    practice: {
      prompt:
        "Your picture card shows someone blending the mixture until smooth and pouring it over ice. Which spoken Spanish step matches that card?",
      choices: [
        "Paso uno: lava bien las manos y la sandía entera antes de empezar",
        "Paso dos: corta la sandía en cubos pequeños sobre la tabla limpia",
        "Paso cuatro: mezcla los ingredientes hasta que quede suave y sirve con hielo",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish command verb heard in recipe or craft directions to its action.",
      pairs: [
        ["lava", "Wash clean with water"],
        ["corta", "Cut into smaller pieces"],
        ["dobla", "Fold the paper evenly"],
        ["mezcla", "Stir or blend together"],
      ],
    },
    check: {
      prompt:
        "During a spoken craft guide for making papel picado banners (a folk-art tradition from Puebla, Mexico), you hear: 'Primero dobla el papel de seda por la mitad. Luego recorta triángulos pequeños en el borde doblado. Por último, abre el papel con cuidado.' What happens if a learner skips 'dobla el papel por la mitad'?",
      choices: [
        "The cutout shapes will not repeat symmetrically across both sides when opened",
        "The scissors will turn the tissue paper into a heavier cardboard sheet",
        "The final step of opening the banner will add extra colors to the edges",
      ],
      correct: 0,
    },
    reteach:
      "Pause the Spanish audio after every single step marker ('Paso uno', 'Paso dos'). Ask two quick questions before pressing play again: 'What is the action verb?' and 'Which picture shows that tool or ingredient?' For instance, 'corta' pairs with the cutting-board card, 'mezcla' pairs with the spoon or blender card, and 'dobla' pairs with the folded-paper card. Checking one verb-picture pair at a time prevents steps from blurring together.",
    transfer: {
      setting: "in a community art workshop",
      prompt:
        "A teaching artist from Antigua, Guatemala explains a mini-kite ('barrilete') frame in Spanish: 'Primero cruza dos palitos en forma de equis. Después ata el centro con hilo fuerte. Finalmente pega el papel de colores encima.' Which action comes second?",
      choices: [
        "Glue colored tissue paper smoothly across the crossed sticks",
        "Tie the center of the crossed sticks securely with strong string",
        "Paint bright geometric patterns along the finished kite tail",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Listen to this spoken snack direction for Mexican 'pico de gallo': 'Uno: lava los tomates y el cilantro. Dos: pica el tomate, la cebolla y el cilantro. Tres: mezcla la salsa en un tazón con jugo de limón y una pizca de sal.' Which picture sequence confirms every spoken step in order?",
      choices: [
        "Mixing salt and lime in a bowl → rinsing hands with cold water → slicing whole tomatoes in half on a plate",
        "Chopping fresh onions on a board → pouring lime water over uncut cilantro → warming the bowl inside an oven",
        "Rinsing tomatoes and cilantro → dicing tomato, onion, and cilantro → tossing them in a bowl with lime and salt",
      ],
      correct: 2,
      rubric: {
        what: "followed multi-step spoken Spanish recipe or craft instructions in sequence using command verbs and visual checks",
        notYet:
          "Matches only an isolated ingredient word without sequencing the spoken Spanish command verbs in order.",
        partly:
          "Identifies the first and last spoken actions correctly, then sorts the middle step after replaying the audio with picture cards.",
        yes: "Sequences all spoken Spanish recipe or craft steps accurately by linking sequence markers, command verbs, and visual supports.",
      },
    },
  },

  "aivo.world-languages.6.follow-written-recipe": {
    materials:
      "printed Spanish recipe and origami instruction cards, ingredient checklists, and step-check tokens",
    stimulus:
      "Printed Recipe Card — Pan con Tomate (Pa amb tomàquet / Pan con tomate, a classic Catalan and Spanish snack): 'Ingredientes: 2 rebanadas de pan tostado, 1 tomate maduro, aceite de oliva, una pizca de sal. Preparación: 1. Tuesta el pan hasta que esté crujiente. 2. Corta el tomate por la mitad. 3. Frota el tomate directamente sobre el pan caliente. 4. Agrega unas gotas de aceite de oliva y un poco de sal.'",
    teach:
      "Written Spanish recipes and project sheets always split into two useful zones: the supplies list ('Ingredientes' or 'Materiales') and the numbered actions ('Preparación' or 'Instrucciones'). Before doing Step 1, scan the supplies list so you know every item and quantity ('2 rebanadas de pan', '1 tomate maduro'). Then read each numbered step for its key verb — 'tuesta' (toast), 'corta' (cut), 'frota' (rub), 'agrega' (add) — and check off each line as you verify it was completed in order.",
    guided: {
      prompt:
        "Check Step 3 on the printed Pan con Tomate card: 'Frota el tomate directamente sobre el pan caliente.' What does this step direct you to do?",
      choices: [
        "Rub the cut tomato directly onto the warm toasted bread",
        "Boil the whole tomato inside a pot of olive oil",
        "Slice the toasted bread into tiny squares before toasting",
      ],
      correct: 0,
      hint: "Read Steps 1 and 2 right before Step 3: the bread is warm and toasted, and the tomato has just been halved.",
    },
    practice: {
      prompt:
        "According to the Pan con Tomate card, which two ingredients are added in the final step?",
      choices: [
        "Butter and chopped garlic cloves",
        "A few drops of olive oil and a little salt",
        "Two cold slices of white cheese and pepper",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each numbered instruction from the Spanish Pan con Tomate card to its exact position in the process.",
      pairs: [
        ["Tuesta el pan hasta que esté crujiente.", "Step 1"],
        ["Corta el tomate por la mitad.", "Step 2"],
        ["Frota el tomate sobre el pan caliente.", "Step 3"],
        ["Agrega aceite de oliva y un poco de sal.", "Step 4"],
      ],
    },
    check: {
      prompt:
        "A classmate follows a written Spanish origami guide: '1. Coloca el papel cuadrado sobre la mesa. 2. Dobla una esquina hacia la esquina opuesta para formar un triángulo. 3. Marca bien el pliegue con los dedos.' Their paper still forms a rectangle instead of a triangle. Which printed phrase should they recheck?",
      choices: [
        "coloca el papel cuadrado sobre la mesa",
        "marca bien el pliegue con los dedos",
        "dobla una esquina hacia la esquina opuesta",
      ],
      correct: 2,
    },
    reteach:
      "When reading written Spanish directions, put a check token next to each number only after confirming BOTH the verb and the object. On a printed model guide, underline the action word in blue ('tuesta', 'corta', 'dobla', 'pega') and the item word in green ('el pan', 'el tomate', 'una esquina'). Checking blue-plus-green on every numbered line guarantees your finished model or dish matches the exact written order.",
    transfer: {
      setting: "at a school maker table",
      prompt:
        "A bilingual science-fair instruction sheet reads: 'Materiales: cartulina azul, regla, tijeras, pegamento. Pasos: 1. Mide un rectángulo de 20 cm por 10 cm en la cartulina. 2. Recorta el rectángulo con cuidado. 3. Dobla los extremos 2 cm hacia adentro para formar una base.' What must you do right before cutting?",
      choices: [
        "Measure a 20 cm by 10 cm rectangle on the blue cardstock",
        "Fold both ends inward by 2 cm to stand up the base",
        "Glue the ruler directly onto the back of the cardstock",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this printed recipe card for Colombian 'limonada de coco' (non-cooked classroom model): '1. Exprime tres limones frescos. 2. Vierte el jugo, una taza de leche de coco y dos cucharadas de azúcar en la jarra. 3. Revuelve bien con una cuchara larga. 4. Añade hielo antes de servir.' Which checklist confirms the written directions were followed accurately?",
      choices: [
        "Stirring ice and two spoons of sugar together first, pouring cold water over them, and slicing whole unpeeled limes into the pitcher",
        "Squeezing three limes, pouring juice, coconut milk, and sugar in the pitcher, stirring well, and adding ice",
        "Warming coconut milk with three spoons of salt on a stove, adding crushed ice first, and serving the drink without lime juice",
      ],
      correct: 1,
      rubric: {
        what: "followed printed Spanish directions step by step and verified accurate order and ingredients",
        notYet:
          "Skips or reverses printed steps or misidentifies key ingredients listed in the Spanish instructions.",
        partly:
          "Completes most numbered steps accurately and repairs one misread verb or quantity after rechecking the printed card.",
        yes: "Demonstrates understanding of every printed Spanish step in sequence, matching quantities, verbs, and check-off order.",
      },
    },
  },

  "aivo.world-languages.6.observe-daily-practices": {
    materials:
      "captioned photo/video observation logs from Spanish-speaking cities, two-column Notice/Compare charts, and culturally attributed caption cards",
    stimulus:
      "Observation Clip Notes — Evening Stroll & Market Day in Seville, Spain: Photo 1 shows families and teens walking together along a shaded plaza at 8:30 p.m. ('el paseo de la tarde') stopping at a neighborhood bakery and chatting with neighbors. Photo 2 shows a shopper carrying a woven mesh tote bag ('bolsa de tela') to buy fresh fruit by weight from a local market stall ('la frutería') instead of a large drive-up supermarket.",
    teach:
      "Cultural observation starts with looking closely at concrete daily actions before jumping to big assumptions. When watching a clip or studying photos from Seville, Mexico City, or Lima, describe exactly what people do — such as walking in a neighborhood plaza in the evening ('el paseo') or buying daily produce at a specialty shop ('la frutería') with reusable bags. Then note two specific ways those practices differ from a routine you know, treating both routines as sensible adaptations to neighborhood design, climate, and community life.",
    guided: {
      prompt:
        "Look closely at the two Seville daily-life observation notes. Which pair accurately names two observed everyday practices from the source?",
      choices: [
        "Driving an hour out to a suburban warehouse store and eating breakfast inside a parked car",
        "Skiing down steep alpine snow slopes and planting indoor rice fields during December holidays",
        "Taking an evening plaza stroll and buying fresh fruit at a local stall with a cloth bag",
      ],
      correct: 2,
      hint: "Check both Photo 1 and Photo 2 in the stimulus and match the exact actions described there.",
    },
    practice: {
      prompt:
        "In Photo 1 from Seville, families walk together in the shaded plaza at 8:30 p.m. Which comparison accurately and respectfully contrasts that observed practice with a routine where families eat dinner at 6:00 p.m. and stay home afterward?",
      choices: [
        "In this Seville clip, evening socializing happens outdoors later, whereas my family dines at six and stays indoors",
        "People in Seville never spend evenings inside their homes because apartment living rooms are too warm for families",
        "Eating dinner strictly at six o'clock indoors is the standard routine followed by families in every neighborhood worldwide",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each student observation statement into whether it is a grounded cultural observation from a source or an unsupported generalization.",
      pairs: [
        ["Shoppers in the Seville clip weigh fruit at a corner frutería.", "Grounded observation"],
        ["Teens and grandparents walk together in the plaza at 8:30 p.m.", "Grounded observation"],
        ["Everyone in Spain buys the exact same fruit every morning.", "Unsupported generalization"],
        ["No one in Latin America ever visits a grocery store.", "Unsupported generalization"],
      ],
    },
    check: {
      prompt:
        "You watch a short video of students in Quito, Ecuador wearing matching school uniforms ('uniforme escolar') and greeting their teacher with 'Buenos días, profesora' before taking seats. Which note shows a careful two-practice comparison?",
      choices: [
        "The Quito classroom looks unfamiliar because all the desks face forward and students carry notebooks into class",
        "Students in this Quito clip wear uniforms and greet their teacher together, while we pick clothes and enter quietly",
        "Every secondary school across Ecuador requires identical blue sweaters and forbids informal conversations before class",
      ],
      correct: 1,
    },
    reteach:
      "Use the See-Compare-Respect checklist when studying authentic daily-life clips. First, See: write two visible actions anchored to the specific place shown ('In this Seville clip, shoppers buy fruit at a frutería'). Second, Compare: link each action to a parallel habit in your own routine ('My family buys weekly groceries at a larger supermarket'). Third, Respect: avoid 'always' or 'everyone' and describe differences neutrally as different ways communities organize daily life.",
    transfer: {
      setting: "watching a documentary clip",
      prompt:
        "A documentary clip from Oaxaca, Mexico shows neighbors sweeping the sidewalk outside their front door at sunrise and purchasing warm corn tortillas wrapped in a cloth towel ('servilleta de tela') at the corner tortillería. Which comparison accurately notes two differing practices?",
      choices: [
        "In the Oaxaca clip, residents decorate front walkways for a morning parade and pick up loaves of sourdough bread from a grocery warehouse",
        "Families throughout Mexico never purchase groceries at supermarkets because neighborhood shops only sell cloth towels and handmade brooms",
        "In the Oaxaca clip, residents sweep walkways at sunrise and buy cloth-wrapped tortillas daily, whereas we sweep weekends and buy packaged tortillas",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After viewing a short video of lunch break at a middle school in Buenos Aires, Argentina — where students bring home-packed sandwiches or buy empanadas at the school 'kiosco' and play courtyard games during 'el recreo' — which response best notes two practices that differ from a hot-tray cafeteria routine?",
      choices: [
        "In this Buenos Aires clip, students buy empanadas at a kiosco and spend recreo in a courtyard, whereas we eat hot trays inside a cafeteria",
        "Students in Buenos Aires follow the exact same hot-tray cafeteria seating rules and indoor recess schedule as every middle school elsewhere",
        "Argentine students buy empanadas exclusively because indoor school lunchrooms and hot lunches are prohibited throughout South America",
      ],
      correct: 0,
      rubric: {
        what: "identified two concrete daily-life practices from an authentic Spanish-speaking community source and compared them respectfully with a familiar routine",
        notYet:
          "Makes a broad stereotype or names only one surface detail without comparing two observed practices to a familiar routine.",
        partly:
          "Notes one observed practice from the source and compares it neutrally, then identifies a second practice upon re-viewing.",
        yes: "Describes two concrete practices shown in the culturally attributed source and compares both respectfully with a familiar routine.",
      },
    },
  },

  "aivo.world-languages.6.product-practice-link": {
    materials:
      "cultural artifact photo cards (molinillo, bombilla y mate, cajón peruano, pelota vasca cesta), product-to-practice graphic organizers, and community origin maps",
    stimulus:
      "Cultural Artifact Profile — El Molinillo (Central & Southern Mexico): A hand-carved wooden whisk with loose decorative rings around its shaft. How it is used: During family breakfasts or evening gatherings (especially in Puebla, Oaxaca, and Mexico City), people place the molinillo into a clay jug of warm spiced hot chocolate and rub the handle briskly between both palms to whip up thick foam ('espuma') before pouring.",
    teach:
      "In world-language cultural inquiry, a 'product' is a tangible item people make or use — a food, garment, instrument, or tool — while a 'practice' is the social activity where people use that item. Studying a product alone only tells you what it looks like; tracing it to its practice shows its real role in community life. For example, a Mexican 'molinillo' is not just a carved wooden stick — it is the tool families spin between their palms to froth hot chocolate during shared meals and winter gatherings.",
    guided: {
      prompt:
        "Read the profile of 'el molinillo' from Mexico. What practice does this carved wooden product belong to, and what role does it play?",
      choices: [
        "Weaving colorful cotton blankets on a foot loom by separating dyed threads carefully",
        "Frothed hot chocolate preparation by spinning the carved whisk between both palms",
        "Keeping steady rhythm in street parades by tapping wooden rings against a large drum",
      ],
      correct: 1,
      hint: "Check the 'How it is used' sentence to connect the wooden tool to the drink and the palm-rubbing motion.",
    },
    practice: {
      prompt:
        "In Argentina and Uruguay, people use a hollowed gourd ('el mate') and a filtered metal straw ('la bombilla') filled with steeped yerba mate leaves. Which explanation accurately links this product to its cultural practice?",
      choices: [
        "Each guest fills a private ceramic mug and drinks silently in separate corners of the house",
        "Bakers use the filtered metal straw to sift sugar and measure flour for birthday pastries",
        "Friends or relatives pass one shared mate around a circle while one host refills hot water",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each culturally attributed Spanish-speaking product to the practice where people use it.",
      pairs: [
        ["el molinillo (Mexico)", "Frothing hot chocolate during family gatherings"],
        ["la bombilla y el mate (Argentina/Uruguay)", "Sharing steeped herbal tea in a social circle"],
        ["el cajón peruano (Afro-Peruvian tradition, Peru)", "Playing seated box-drum rhythms for marinera and festejo music"],
        ["el guayabera (Caribbean & Yucatán)", "Wearing a breathable pleated shirt at warm-weather celebrations"],
      ],
    },
    check: {
      prompt:
        "A classmate investigates 'el cajón peruano' (a wooden percussion box developed in Afro-Peruvian communities in coastal Peru) and writes only: 'It is a brown wooden box with a hole in the back.' What is needed to complete the product-practice link?",
      choices: [
        "Explain how musicians sit on the box and strike the front panel to drive Afro-Peruvian dance rhythms",
        "Calculate the shipping cost of sending a heavy wooden instrument crate across the Pacific Ocean",
        "Measure the wooden box in centimeters and compare its dimensions with a standard classroom desk",
      ],
      correct: 0,
    },
    reteach:
      "Connect every cultural product to its practice using three quick questions: What is it called? Where is it used? What does it do in that activity? Try it with 'el molcajete' (a carved volcanic-stone mortar and pestle from Mesoamerican and Mexican kitchens): cooks grind roasted tomatoes, chilies, and garlic inside the stone bowl to build textured salsas for family meals. Naming both the item and the live activity turns an object into a cultural story.",
    transfer: {
      setting: "curating a museum display",
      prompt:
        "You are writing a label for a 'cesta' (curved woven wicker basket strapped to a player's wrist) from the Basque sport 'jai alai' / 'pelota vasca' played in northern Spain and parts of Mexico. Which label accurately links the product to its practice?",
      choices: [
        "Carried by orchard workers to gather fresh green apples along steep mountain paths in autumn",
        "Strapped to a player's wrist to catch and sling a hard ball against a court wall in matches",
        "Hung above dining tables to hold warm loaves of crusty bread during winter community meals",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An exhibit card features a 'huipil' — a handwoven, embroidered tunic worn across Indigenous Maya communities in Guatemala and southern Mexico. Which explanation best traces this garment to its cultural practice and role?",
      choices: [
        "A waterproof vinyl poncho worn during rainy season swimming lessons and boat trips across mountain lakes in Central America",
        "A standardized cotton uniform shirt distributed at regional airports to visitors arriving for historical guided walking tours",
        "A tunic woven on a backstrap loom with regional motifs, worn daily and in ceremonies to express Maya community heritage",
      ],
      correct: 2,
      rubric: {
        what: "connected a culturally attributed Spanish-speaking product to its community practice and explained what the object does there",
        notYet:
          "Describes only the physical appearance of the product without naming the activity or role it serves in the community.",
        partly:
          "Names the community activity where the product appears, then clarifies what specific function the object performs after a cue.",
        yes: "Accurately traces the named product to its attributed cultural practice and explains how people use it within that activity.",
      },
    },
  },

  "aivo.world-languages.6.schedule-freetime-interview": {
    materials:
      "Spanish question-word reference wheels (¿Qué?, ¿Cuándo?, ¿A qué hora?, ¿Dónde?, ¿Con quién?, ¿Por qué?), partner interview grids, and AAC/switch question banks",
    stimulus:
      "Classmate Schedule Card — Andrés (6th Grade): 8:00 Matemáticas | 9:00 Ciencias | 10:00 Español | 12:00 Almuerzo | 1:00 Arte | 3:30 Club de ajedrez (martes y jueves) | Fines de semana: montar en bicicleta en el parque con su hermano.",
    teach:
      "A strong Spanish interview uses varied question words instead of repeating '¿Te gusta...?' five times. Mix '¿A qué hora...?' (at what time), '¿Qué clase...?' (which class), '¿Cuándo...?' (when), '¿Dónde...?' (where), and '¿Con quién...?' (with whom) to gather complete details about a classmate's school day and free time. Just as important: real conversation includes clarification! If you think you misheard a time or day, politely double-check with '¿Perdón, dijiste martes o miércoles?' or '¿Puedes repetir la hora, por favor?' using voice, AAC, sign, or typed chat.",
    guided: {
      prompt:
        "You want to find out when Andrés goes to chess club on his schedule card. Which Spanish question asks specifically for the days or time?",
      choices: [
        "¿Cuándo vas al club de ajedrez?",
        "¿De qué color es tu mochila escolar?",
        "¿Cuántos libros hay en la biblioteca?",
      ],
      correct: 0,
      hint: "Look for the Spanish question word that asks 'When...?' ('¿Cuándo...?').",
    },
    practice: {
      prompt:
        "You already asked Andrés '¿Qué clase tienes a las nueve?' and '¿Cuándo tienes ajedrez?' Which next question adds a brand-new question word about his weekend free time?",
      choices: [
        "¿Cuándo tienes el club de ajedrez otra vez esta semana?",
        "¿Con quién montas en bicicleta los fines de semana?",
        "¿Qué clase de ciencias tienes a las nueve hoy martes?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish interview question to the type of schedule or free-time detail it gathers.",
      pairs: [
        ["¿A qué hora empieza tu clase de arte?", "Exact clock time"],
        ["¿Dónde practicas deportes después de la escuela?", "Location"],
        ["¿Con quién almuerzas los lunes?", "Companion"],
        ["¿Por qué te gusta la clase de ciencias?", "Reason"],
      ],
    },
    check: {
      prompt:
        "During the interview, Andrés says his chess club meets on 'martes y jueves', but the classroom is noisy and you think you heard 'lunes'. Which Spanish follow-up politely checks the detail you might have misheard?",
      choices: [
        "Tu horario escolar no tiene sentido; mejor cambia de club ahora.",
        "Adiós Andrés, gracias por responder dos preguntas en la clase hoy.",
        "Disculpa, ¿dijiste martes y jueves o lunes? Quiero anotarlo bien.",
      ],
      correct: 2,
    },
    reteach:
      "Keep five distinct Spanish question-starters on a strip in front of you: 1. ¿A qué hora...? (Time) 2. ¿Qué...? (What/Which) 3. ¿Cuándo...? (When) 4. ¿Dónde...? (Where) 5. ¿Con quién...? (With whom). Check off each starter as you ask it via speech, AAC tiles, or keyboard. Add a sixth card at the bottom — '¿Perdón, puedes repetir?' — so verifying a tricky detail always feels natural and respectful.",
    transfer: {
      setting: "during a school club fair",
      prompt:
        "You are interviewing a Spanish-speaking 7th-grade club captain about the school garden club. You know the club meets on Wednesdays, and now you need the exact room and time. Which pair of varied Spanish questions gets both details?",
      choices: [
        "¿Dónde se reúne el club y a qué hora empieza los miércoles?",
        "¿Te gusta venir los miércoles y te gusta plantar en el jardín?",
        "¿Cómo te llamas tú y cuál es tu clase favorita del miércoles?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which five-question interview set best explores a classmate's school schedule and free time while including a natural way to verify a detail?",
      choices: [
        "¿Te gusta matemáticas los lunes? ¿Te gusta ciencias los martes? ¿Te gusta arte los miércoles? ¿Te gusta música los jueves? ¿Te gusta historia los viernes? (Plus: Gracias.)",
        "¿A qué hora empiezas? ¿Qué clase prefieres? ¿Cuándo haces tarea? ¿Dónde pasas tu tiempo libre? ¿Con quién practicas? (Plus: Perdón, ¿dijiste tres o cuatro?)",
        "¿Qué día de la semana es hoy? ¿Qué tiempo hace afuera? ¿Cuál es tu número favorito? ¿Dónde queda la cafetería? ¿Cuánto cuesta este lápiz? (Plus: ¿Cómo se deletrea tu apellido?)",
      ],
      correct: 1,
      rubric: {
        what: "constructed varied Spanish interview questions about school schedule and free time and included a polite detail-verification check",
        notYet:
          "Repeats the same single question frame or asks off-topic questions without checking misunderstood details.",
        partly:
          "Uses three varied Spanish question words for schedule and free time, then adds a polite clarification check with a prompt.",
        yes: "Uses five varied Spanish question frames covering school and free time and confirms uncertain details politely via voice, AAC, typing, or tiles.",
      },
    },
  },

  "aivo.world-languages.6.shopping-roleplay": {
    materials:
      "Spanish market price tags (pesos/dólares/euros), polite shopping phrase cards (¿Cuánto cuesta...?, Quisiera..., Muchas gracias), and paper-storefront props",
    stimulus:
      "Market Stall Dialogue — Mercado de Artesanías, Oaxaca, Mexico: Vendedora: '¡Buenas tardes! ¿En qué le puedo ayudar?' | Cliente: 'Buenas tardes. ¿Cuánto cuesta este cuaderno pintado a mano?' | Vendedora: 'Cuesta ochenta pesos.' | Cliente: 'Perfecto, me llevo uno azul, por favor. Aquí tiene.' | Vendedora: 'Muchas gracias. Aquí tiene su cambio.' | Cliente: 'Gracias a usted, que tenga buena tarde.'",
    teach:
      "A respectful shopping exchange in a Spanish-speaking market or bookstore follows four clear beats: greet the seller ('Buenas tardes'), ask the price ('¿Cuánto cuesta esto?' for one item or '¿Cuánto cuestan estos?' for plural items), state what you want to buy ('Quisiera...' or 'Me llevo uno azul, por favor'), and close the purchase warmly ('Aquí tiene', 'Muchas gracias', 'Que tenga buen día'). Notice how the shopper in Oaxaca uses polite 'usted' forms ('usted', 'que tenga') to show courtesy to an adult vendor.",
    guided: {
      prompt:
        "You are looking at two painted bookmarks ('dos marcapáginas') at a book stall in Bogotá and want to ask how much they cost together. Which Spanish question is accurate?",
      choices: [
        "¿Dónde vive el vendedor de esta librería del centro?",
        "¿A qué hora cierra el parque central los domingos?",
        "¿Cuánto cuestan estos dos marcapáginas, por favor?",
      ],
      correct: 2,
      hint: "For more than one item, use the plural verb 'cuestan' right after '¿Cuánto...?'.",
    },
    practice: {
      prompt:
        "In the Oaxaca market dialogue, the shopper decides to buy one blue handmade notebook. Which Spanish phrase communicates that purchase decision politely?",
      choices: [
        "Perfecto, me llevo uno azul, por favor.",
        "Oye, dame ese cuaderno azul ahora mismo.",
        "No entiendo qué es un cuaderno en la mesa.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish shopping line to its stage in a polite purchase role-play.",
      pairs: [
        ["Buenas tardes, ¿en qué le puedo ayudar?", "Opening greeting"],
        ["¿Cuánto cuesta la camiseta verde?", "Asking the price"],
        ["Quisiera llevar la camiseta verde, por favor.", "Stating the choice"],
        ["Muchas gracias, que tenga buen día.", "Closing the purchase politely"],
      ],
    },
    check: {
      prompt:
        "A student is buying fresh mangoes at a fruit stand in San Juan, Puerto Rico. They hear the price 'cuatro dólares', decide they only want two mangoes, and want to finish the transaction. Which sequence keeps the exchange polite and clear?",
      choices: [
        "Put two fresh mangoes into a paper bag and walk away from the fruit stand without thanking the seller",
        "Say 'Quisiera dos mangos, por favor,' hand payment with 'Aquí tiene,' and close with 'Muchas gracias'",
        "Repeat '¿Cuánto cuesta?' five more times without ever stating how many mangoes they plan to purchase",
      ],
      correct: 1,
    },
    reteach:
      "Picture a four-step receipt strip for any Spanish shopping role-play — accessible by speaking, pointing to AAC tiles, or typing on a screen. Step 1 Greet: 'Hola / Buenas tardes.' Step 2 Price: '¿Cuánto cuesta [item]?' Step 3 Decide: 'Me llevo [item], por favor' or 'Solo estoy mirando, gracias.' Step 4 Close: 'Aquí tiene. Muchas gracias, hasta luego.' Checking all four lines guarantees you handle both buying and polite goodbyes.",
    transfer: {
      setting: "at a neighborhood panadería",
      prompt:
        "At a Mexican bakery ('panadería') in Chicago's Pilsen neighborhood, you ask about sweet rolls ('conchas') and hear they are two dollars each. You want three chocolate conchas and want to finish your order politely. Which Spanish response fits?",
      choices: [
        "Disculpe, ¿dónde está la estación de tren más cercana y a qué hora abre el parque del barrio?",
        "No quiero llevar pan hoy porque las conchas de chocolate son libros largos para mi clase de arte.",
        "Quisiera tres conchas de chocolate, por favor. Aquí tiene seis dólares. ¡Muchas gracias!",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete mini-dialogue shows a customer asking a price, stating a clear purchase choice, and closing politely in Spanish?",
      choices: [
        "Cliente: 'Buenas tardes. ¿Cuánto cuesta esta mochila?' Vendedora: 'Quince dólares.' Cliente: 'Me llevo la roja, por favor. Aquí tiene; muchas gracias.'",
        "Cliente: 'Buenas tardes, necesito una mochila roja nueva.' Vendedora: 'Tenemos roja y azul aquí.' Cliente: 'Quince dólares es un número interesante, adiós.'",
        "Cliente: 'Hola, ¿qué clase tienes hoy por la tarde?' Vendedora: 'Tengo matemáticas a las dos.' Cliente: 'Excelente, me llevo dos manzanas verdes sin pagar.'",
      ],
      correct: 0,
      rubric: {
        what: "completed a polite Spanish shopping exchange by asking prices, stating a purchase choice, and closing the transaction",
        notYet:
          "Names an item without asking its price, stating a clear choice, or using polite opening and closing language.",
        partly:
          "Asks the price and names a desired item accurately, then adds a polite closing expression when reminded.",
        yes: "Uses accurate Spanish questions and polite expressions to check prices, state what to buy, and close the purchase smoothly.",
      },
    },
  },

  "aivo.world-languages.6.social-post-details": {
    materials:
      "printed Spanish social-post cards, two-color highlighters (yellow for main message, green for key details), and main-idea organizer frames",
    stimulus:
      "Community Social Post — @BiciClubBogota (Ciclovía de Bogotá, Colombia): '¡Este domingo vuelve la Ciclovía de 7:00 a.m. a 2:00 p.m.! Más de 120 kilómetros de calles quedan cerrados para bicicletas, patines y caminantes. Trae casco, protector solar y agua. Punto de encuentro juvenil: Parque Simón Bolívar a las 8:30 a.m. #BogotáEnBici'",
    teach:
      "Short Spanish social posts and community bulletins pack a lot of information into four or five lines. To separate the main message from supporting details, first ask: 'What is the one headline event this post is announcing?' Here, it is Sunday's Ciclovía — Bogotá's famous car-free street event for cyclists and walkers. Next, sort the supporting details that serve that headline: hours (7:00 a.m.–2:00 p.m.), route length (120+ km), gear to bring (helmet, sunscreen, water), and youth meetup spot (Parque Simón Bolívar at 8:30 a.m.).",
    guided: {
      prompt:
        "Read the @BiciClubBogota post about Bogotá's Ciclovía. What is the main message of the post?",
      choices: [
        "A downtown sports shop is selling discounted roller skates to students on Monday mornings",
        "Bogotá's car-free Sunday Ciclovía returns this weekend for cyclists, skaters, and walkers",
        "Parque Simón Bolívar is closed to pedestrians for road repaving until next spring season",
      ],
      correct: 1,
      hint: "Focus on the opening sentence and hashtag rather than a single supply item.",
    },
    practice: {
      prompt:
        "Which detail from the @BiciClubBogota post tells a middle-school student where and when to meet the youth group?",
      choices: [
        "At the main bicycle shop at 7:00 a.m.",
        "Along 120 kilometers of highway at 2:00 p.m.",
        "At Parque Simón Bolívar at 8:30 a.m.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each line from the Ciclovía post into whether it states the main message or a supporting detail.",
      pairs: [
        ["Este domingo vuelve la Ciclovía para bicicletas y caminantes.", "Main message"],
        ["Más de 120 kilómetros de calles quedan cerrados.", "Supporting detail"],
        ["Trae casco, protector solar y agua.", "Supporting detail"],
        ["Punto de encuentro juvenil: Parque Simón Bolívar a las 8:30 a.m.", "Supporting detail"],
      ],
    },
    check: {
      prompt:
        "A classmate summarizes the Ciclovía post by saying: 'The post is mostly about wearing sunscreen.' Why is that an incomplete summary of the main message?",
      choices: [
        "Sunscreen is one helpful gear detail, not the central event being announced",
        "The Spanish phrase 'protector solar' actually means bicycle helmet",
        "Social posts in Spanish never include any main ideas in the first sentence",
      ],
      correct: 0,
    },
    reteach:
      "Try the Umbrella Test on any short Spanish post or article. Draw an umbrella at the top for the main message, and raindrop lines underneath for supporting details. Ask: 'Does every detail fit under this umbrella?' 'Ciclovía returns Sunday' covers the hours, 120 km of car-free streets, helmet/water list, and park meetup. 'Bring sunscreen' is just one raindrop — it cannot cover the whole post.",
    transfer: {
      setting: "reading a library bulletin",
      prompt:
        "A bilingual community post from East Los Angeles reads: '¡Noche de Cine Comunitario este viernes! Película animada con subtítulos en español e inglés en el patio de la biblioteca a las 7:00 p.m. Entrada gratuita; trae una manta o silla plegable.' Which option separates the main message from a supporting detail accurately?",
      choices: [
        "Main message: folding chairs and blankets are on sale outside; Detail: animated movies use Spanish and English subtitles at seven",
        "Main message: free bilingual movie night is Friday at the library patio; Detail: bring a blanket or chair for 7:00 p.m.",
        "Main message: the library closes its patio doors every Friday evening; Detail: Spanish picture books are shelved on the second floor",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short Spanish news blurb from Costa Rica: 'Estudiantes de Guanacaste plantaron 300 árboles nativos cerca del río Tempisque el sábado pasado. El proyecto protege el agua potable y crea sombra para aves locales. El próximo mes invitan a más familias a participar.' Which summary accurately identifies the main idea and two key details?",
      choices: [
        "Main idea: local birds nest strictly along Costa Rican rivers; Details: Saturday brought heavy rain and families watched nature films indoors",
        "Main idea: students painted colorful river signs at school; Details: 300 science books were donated and water samples were tested on Friday",
        "Main idea: Guanacaste students planted native trees near the Tempisque River; Details: 300 trees protect water and shade birds, with families invited next month",
      ],
      correct: 2,
      rubric: {
        what: "separated the main message of a short authentic Spanish post or article from its supporting key details",
        notYet:
          "Mistakes one narrow detail (such as a single supply item or time) for the central message of the Spanish text.",
        partly:
          "Identifies the overall topic of the Spanish post and cites one accurate detail, then selects a second supporting detail after re-reading.",
        yes: "Distinguishes the main message from supporting details in authentic Spanish posts and explains how the details reinforce the main point.",
      },
    },
  },

  "aivo.world-languages.6.sustain-writing-direction": {
    materials:
      "lined Spanish composition guides, punctuation & diacritic reference strip (¿ ?, ¡ !, ñ, á é í ó ú), and keyboard/AAC Spanish accent guides",
    stimulus:
      "Model Spanish Passage Layout (Left-to-Right, Clear Spacing & Spanish Marks):\n'¡Hola desde Mérida! Mi escuela está cerca de una plaza con árboles grandes. Cada mañana leo en español y escribo notas ordenadas en mi cuaderno.\n¿Cómo es tu escuela? En mi clase dejamos espacios claros entre palabras y usamos tildes en palabras como también, música y año.'",
    teach:
      "Writing a longer Spanish passage clearly means sustaining consistent left-to-right flow, even letter sizing, clear word spacing, and visible paragraph breaks from the first sentence to the last. Spanish also relies on specific orthographic signals that help a reader track where a sentence begins and shifts: opening inverted marks ('¿' and '¡') right at the start of questions and exclamations, plus written accents ('á, é, í, ó, ú') and 'ñ' placed cleanly above letters. Whether you write on lined paper, type with an international keyboard, or assemble word tiles, steady layout keeps longer passages easy to read.",
    guided: {
      prompt:
        "Inspect the two-paragraph model passage from Mérida. Which formatting feature helps a reader immediately spot where the question begins in the second paragraph?",
      choices: [
        "A paragraph break paired with the opening inverted mark '¿' before 'Cómo'",
        "Writing the entire second paragraph backward from the right margin to the left",
        "Removing every space between Spanish words so the whole question fits on one line",
      ],
      correct: 0,
      hint: "Look at the very first symbol of the second paragraph in the stimulus.",
    },
    practice: {
      prompt:
        "Compare these three handwritten/typed layouts of a two-sentence Spanish passage. Which version sustains consistent spacing, line flow, and Spanish punctuation?",
      choices: [
        "megustalamúsicaenmiescuela¿tútocasalguninstrumento",
        "Me gusta la música en mi escuela. ¿Tú tocas algún instrumento?",
        "Me gusta la   MÚSICA\nen mi\nescuela? ¿Tú tocas algún instrumento",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish layout or script habit to how it helps a reader follow a longer passage.",
      pairs: [
        ["Consistent left-to-right line alignment", "Keeps eyes tracking smoothly from line to line"],
        ["Even spaces between words", "Shows clearly where one Spanish word ends and the next begins"],
        ["Opening ¿ and ¡ marks", "Signals a question or exclamation before the reader reaches the end"],
        ["Blank line or indent between paragraphs", "Separates one topic section from the next"],
      ],
    },
    check: {
      prompt:
        "A student writes a neat first paragraph in Spanish, then squeezes the second paragraph vertically up the right margin with cramped letters and no spaces between sentences. What is the best revision strategy?",
      choices: [
        "Erase the opening Spanish punctuation marks and shorten all words so both paragraphs squeeze inside one narrow box",
        "Switch to oversized capital letters across every line of the second paragraph and run all sentences together",
        "Continue onto the next lined page keeping the same left margin, even letter size, and clear spacing",
      ],
      correct: 2,
    },
    reteach:
      "Before finalizing any multi-sentence Spanish draft (handwritten, typed, or tiled), run the Four-Line Layout Scan: 1. Margin check — does every line start cleanly on the left? 2. Space check — is there a uniform finger-width or single-space gap between words? 3. Mark check — do '¿' and '¡' open their sentences, and do 'ñ' and accent marks sit clearly above their letters? 4. Break check — can a reader spot where Paragraph 1 ends and Paragraph 2 begins?",
    transfer: {
      setting: "preparing a bilingual newsletter",
      prompt:
        "You are laying out a two-paragraph Spanish blurb for your school's family newsletter about a winter concert. Which layout choice makes the printed passage clearest for families?",
      choices: [
        "Keep uniform sizing, left-to-right flow, clear spacing, Spanish marks '¿/¡', and a clean gap between paragraphs",
        "Mix five different font sizes inside the opening sentence and omit accent marks so the flyer looks shorter",
        "Combine the headline, date, and both Spanish paragraphs into one dense unbroken block with zero periods",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which two-paragraph Spanish passage maintains consistent writing direction, spacing, paragraph separation, and Spanish script conventions throughout?",
      choices: [
        "¡Bienvenidosalmuseo!Hoyvisitamoslasaladecéramicaytomamosnotasdelosdiseñosantiguos.¿Quépiezatellamómáslaatención?EnmicuadernodibujéunavasijadeOaxacayescribísuaño.",
        "¡Bienvenidos al museo! Hoy visitamos la sala de cerámica y tomamos notas sobre diseños antiguos.\n\n¿Qué pieza te gustó más? En mi cuaderno dibujé una vasija de Oaxaca y anoté su año.",
        "Bienvenidos al museo!   Hoy\n          visitamos la sala de cerámica y tomamos notas sobre diseños antiguos.\nQue pieza te gusto mas? En mi cuaderno   dibuje una vasija de Oaxaca y anote su ano",
      ],
      correct: 1,
      rubric: {
        what: "sustained consistent left-to-right alignment, spacing, paragraph breaks, and Spanish punctuation/diacritics across a multi-sentence passage",
        notYet:
          "Runs words or sentences together, shifts direction or margins mid-passage, or drops opening Spanish marks and spacing.",
        partly:
          "Keeps steady spacing and alignment in the first paragraph, then corrects crowding or missing marks in the second paragraph on review.",
        yes: "Maintains uniform sizing, spacing, left-to-right flow, clear paragraph boundaries, and Spanish marks across the entire passage.",
      },
    },
  },

  "aivo.world-languages.6.use-language-community": {
    materials:
      "real-world Spanish menu and event flyer excerpts, community-use reflection logs (Where I used Spanish / What I learned / What I did next), and bilingual report frames",
    stimulus:
      "Community Menu Excerpt — Taquería La Palma (Neighborhood Restaurant): 'Especiales del Miércoles: Tacos de nopales (sin carne) — $3.00 | Quesadilla de flor de calabaza — $4.50 | Agua de jamaica (té frío de flor de hibisco) — $2.50 | Nota: Todos los platos pueden servirse sin lácteos si lo solicita.'",
    teach:
      "Spanish is not just a classroom worksheet — it is a living tool used on restaurant menus, museum audio guides, library flyers, and pen-pal messages. Applying your Spanish outside a lesson means using real clues to solve a practical question (like finding a meat-free dish or checking event hours) and then reporting back clearly: where you encountered Spanish, which exact Spanish words helped you, and what real decision or action you took with that information.",
    guided: {
      prompt:
        "You and a vegetarian friend check the Taquería La Palma menu in your neighborhood. Which Spanish clue helps you order a meat-free dish and explain what you chose?",
      choices: [
        "'Especiales del Miércoles' confirms that every dish on the menu is served free on Wednesdays",
        "'Agua de jamaica' describes a warm beef broth soup served with toasted corn tortilla strips",
        "'Tacos de nopales (sin carne)' shows the cactus tacos contain no meat, so we can order them",
      ],
      correct: 2,
      hint: "Look inside the parentheses right next to 'Tacos de nopales' ('sin carne' = without meat).",
    },
    practice: {
      prompt:
        "In a report back to class about using Spanish at Taquería La Palma, which statement best shows both the Spanish evidence you read and how you used it?",
      choices: [
        "I read 'sin lácteos si lo solicita' on the menu, asked politely for no cheese on my cousin's quesadilla, and confirmed the total.",
        "I visited a neighborhood restaurant on Wednesday afternoon with my family and really enjoyed the guitar music playing by the patio.",
        "Local Spanish restaurant menus usually display bright photographs of hibiscus flowers, warm tortillas, and tall cold drinks on every page.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real-world Spanish community clue to the practical action it supports.",
      pairs: [
        ["Entrada gratuita para menores de 14 años (museum sign)", "Confirm that middle-school students enter without paying admission"],
        ["Sin lácteos si lo solicita (restaurant menu)", "Request a dairy-free preparation for a friend with an allergy"],
        ["Abierto de martes a domingo, 10:00–18:00 (library door)", "Plan to visit on Saturday afternoon instead of Monday"],
        ["Responde antes del viernes (pen-pal email)", "Send your reply message before Friday arrives"],
      ],
    },
    check: {
      prompt:
        "A student reports on a pen-pal message from Lima, Peru: 'My pen pal wrote in Spanish and it was cool.' How can they strengthen their report to show real community application?",
      choices: [
        "Make the report longer by copying a full English encyclopedia paragraph about Peru's coastal climate and population",
        "Cite a specific Spanish question the pen pal asked, explain what it meant, and share the reply sent back",
        "Remove the pen pal's city name and summarize only the font style used inside the digital messaging app",
      ],
      correct: 1,
    },
    reteach:
      "Structure any community-use report around three clear prompts — spoken, typed, signed, or selected on AAC cards: 1. Setting: Where did I see or hear Spanish (menu, flyer, library, pen pal)? 2. Clue: Which specific Spanish words did I understand? 3. Action: What did those words help me decide, order, attend, or answer? Linking Setting → Clue → Action proves your Spanish worked in real life.",
    transfer: {
      setting: "at a bilingual community fair",
      prompt:
        "At a weekend health and arts fair, a Spanish booth banner says: 'Taller gratuito de cerámica — 2:00 p.m. en la Carpa B. Cupo limitado: anótate en la mesa de entrada.' What practical action and report-back detail match this sign?",
      choices: [
        "Walk to a craft store across town to buy extra clay because the fair booth charges twenty dollars for materials",
        "Wait quietly inside Tent A until 4:00 p.m. because the sign confirms open seating with no registration list needed",
        "Sign up at the entrance for the free 2:00 p.m. Tent B workshop, then report how 'cupo limitado' saved your spot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classmate uses a Spanish transit sign at a botanical garden ('Recorrido guiado en español: 11:30 a.m., salida junto a la fuente') and reports back to class. Which report best shows how the real Spanish message helped?",
      choices: [
        "I read 'Recorrido guiado en español: 11:30 a.m., salida junto a la fuente,' met my grandmother by the fountain at 11:25, and joined the tour.",
        "I walked through the neighborhood botanical garden on Sunday morning with my grandmother and saw tall green palms and bright yellow roses.",
        "Near the main garden entrance there was a large wooden information board displaying several Spanish words and a painted map of the walkways.",
      ],
      correct: 0,
      rubric: {
        what: "applied Spanish comprehension in a real community or exchange setting and reported the specific clue and resulting action",
        notYet:
          "Mentions visiting a place or seeing Spanish text without explaining what the message meant or how it guided an action.",
        partly:
          "Translates a useful phrase from a community menu, sign, or message, then explains the action taken after a follow-up prompt.",
        yes: "Cites a specific Spanish clue from a real-world or exchange context and clearly reports what information it unlocked and what action followed.",
      },
    },
  },

  "aivo.world-languages.6.use-script-dictionary": {
    materials:
      "Spanish-English pocket dictionaries, alphabet ordering strips highlighting 'n → ñ → o', guide-word practice cards, and infinitive/base-form lookup charts",
    stimulus:
      "Spanish Dictionary Page Header — Guide Words: 'nube — otoño'\nAlphabet Order Strip: ... l, m, n, ñ, o, p ...\nSample Entries: 'nube (f.) cloud' | 'nuevo (adj.) new' | 'ñandú (m.) rhea (South American bird)' | 'ñame (m.) yam' | 'octubre (m.) October' | 'otoño (m.) autumn'\nLookup Rule Box: Look up verbs by their infinitive (-ar/-er/-ir: 'comíamos' → 'comer') and adjectives by masculine singular ('altas' → 'alto').",
    teach:
      "Using a Spanish dictionary or glossary smoothly depends on two ordering rules. First, Spanish alphabetization treats 'ñ' as its own distinct letter coming right AFTER 'n' and BEFORE 'o' — so 'ñame' appears after 'nube' and 'nuevo', and 'mañana' appears after 'mano' (because 'ñ' follows 'n'). Second, dictionaries list words by their base entry form: to check 'escribimos', look up the infinitive 'escribir'; to check 'divertidas', look up 'divertido'. Guide words at the top of each page tell you immediately whether your target word falls on that page.",
    guided: {
      prompt:
        "Check the Spanish dictionary guide words 'nube — otoño' and the alphabet rule 'n → ñ → o'. Which word appears on this dictionary page?",
      choices: [
        "naranja",
        "ñandú",
        "papel",
      ],
      correct: 1,
      hint: "'naranja' comes before 'nube' (na < nu), and 'papel' comes after 'otoño' (p > o); remember where 'ñ' sits.",
    },
    practice: {
      prompt:
        "You read the sentence 'Las mochilas rojas están en el salón' and want to look up 'rojas' in a Spanish glossary. Which base form should you search for?",
      choices: [
        "rojasmente",
        "rojar",
        "rojo",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each unfamiliar Spanish word from a text to the dictionary lookup strategy that finds it accurately.",
      pairs: [
        ["comemos (we eat)", "Strip the ending and look up the infinitive 'comer'"],
        ["pequeñas (small, fem. pl.)", "Look up the masculine singular base form 'pequeño'"],
        ["niño vs. ninguno", "Order 'niño' after 'ninguno' because 'ñ' follows 'n'"],
        ["lluvia (rain) in a modern RAE dictionary", "Look under 'l' between 'li' and 'lo'"],
      ],
    },
    check: {
      prompt:
        "A student tries to sort four Spanish vocabulary cards in official Spanish alphabetical order: 'mano', 'mañana', 'mapa', 'mar'. Which sequence follows the Spanish ordering system?",
      choices: [
        "mano, mañana, mapa, mar",
        "mañana, mano, mapa, mar",
        "mano, mapa, mar, mañana",
      ],
      correct: 0,
    },
    reteach:
      "Think of Spanish dictionary lookup as a two-key trick. Key 1 is the Alphabet Rule: remember the extra step 'n, ñ, o' — every 'ñ' word files AFTER all the 'n' words at the same position (so 'cana' comes before 'caña', and 'nube' comes before 'ñame'). Note too that modern Spanish dictionaries file 'ch' inside 'c' and 'll' inside 'l', though older print books may give them separate sections. Key 2 is the Base-Form Rule: trade verb endings for '-ar/-er/-ir' and feminine/plural adjectives for '-o' before scanning guide words.",
    transfer: {
      setting: "using a bilingual science glossary",
      prompt:
        "In a bilingual ecology glossary, you encounter the phrase 'las plantas crecen en montañas húmedas' and need the definitions of 'crecen' and 'húmedas'. Which pair of headwords should you look up?",
      choices: [
        "creciendo and húmedos",
        "crecer and húmedo",
        "crecimos and humedad",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A dictionary page carries the guide words 'cama — cañón'. Which word belongs on that page AND is listed in the proper Spanish base entry form?",
      choices: [
        "caminamos (a conjugated past/present form rather than an infinitive)",
        "carta (starts with car-, which files alphabetically after cañ-)",
        "cana (base form falling between cama and cañón because n precedes ñ)",
      ],
      correct: 2,
      rubric: {
        what: "located Spanish words accurately in a dictionary or glossary using Spanish alphabetical order (including ñ) and base headword rules",
        notYet:
          "Treats ñ as identical to n or searches for conjugated verbs and plural adjectives without converting to base headwords.",
        partly:
          "Uses guide words accurately for regular letters and converts one word to its base form or orders ñ correctly after a reminder.",
        yes: "Applies Spanish alphabetical order (including n → ñ → o), guide words, and infinitive/singular base forms consistently to locate entries.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 (15 skills)
  // =========================================================================

  "aivo.world-languages.7.analyze-formality-systems": {
    materials:
      "English-Spanish comparison matrices (grammatical gender & tú/usted/vos register), color-coded noun/adjective agreement strips, and audience-register scenario cards",
    stimulus:
      "Language Systems Matrix — Address & Grammatical Gender:\n1. Address Register: English uses 'you' for everyone ('Could you help me?'). Spanish changes BOTH the pronoun and verb ending: informal '¿Puedes tú ayudarme?' (to a classmate) vs. formal '¿Puede usted ayudarme?' (to an adult, elder, or stranger), plus regional 'vos' ('¿Podés vos ayudarme?') in Argentina, Uruguay, and parts of Central America.\n2. Grammatical Gender: English 'the bright museum / the bright plaza' keeps 'the' and 'bright' fixed. Spanish aligns article, noun, and adjective: 'el museo luminoso' (masc.) vs. 'la plaza luminosa' (fem.).",
    teach:
      "Comparing how English and Spanish encode formality and grammatical gender reveals patterns you can predict rather than memorize randomly. In English, formality shows up mainly in titles ('Dr. Vega') or polite modals ('Could you...'), while 'you' and the verb stay the same. In Spanish, choosing 'usted' instead of 'tú' shifts the verb conjugation itself ('¿Cómo está usted?' vs. '¿Cómo estás tú?') and possessive words ('su libro' vs. 'tu libro'). Similarly, Spanish classifies every noun as grammatically masculine or feminine — a grammar category, not biological sex — so articles and adjectives adjust to match ('el cuaderno nuevo' vs. 'la mochila nueva').",
    guided: {
      prompt:
        "Examine the Language Systems Matrix. When a Spanish speaker shifts from addressing a peer ('tú') to addressing a school principal ('usted'), what changes in Spanish grammar?",
      choices: [
        "Both the pronoun and verb ending shift to formal third-person singular forms",
        "The noun turns plural even when the speaker is addressing one single adult",
        "All descriptive adjectives disappear so the sentence includes only a title",
      ],
      correct: 0,
      hint: "Compare '¿Puedes tú ayudarme?' with '¿Puede usted ayudarme?' on the chart.",
    },
    practice: {
      prompt:
        "Notice how English says 'the old bridge' and 'the old street' without changing 'the' or 'old'. In Spanish, 'puente' is masculine ('el puente') and 'calle' is feminine ('la calle'). Which pair follows Spanish grammatical gender agreement accurately?",
      choices: [
        "el puente antigua / la calle antiguo",
        "el puente antiguo / la calle antigua",
        "la puente antiguo / el calle antigua",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish example to the grammatical or formality pattern it illustrates.",
      pairs: [
        ["¿Tiene usted un momento, señor?", "Formal usted address with third-person singular verb"],
        ["¿Tienes tú tiempo después de clase?", "Informal tú address with a classmate"],
        ["¿Podés pasarme el cuaderno? (Buenos Aires)", "Regional vos address used in Argentina and Uruguay"],
        ["las bibliotecas modernas (fem. pl.)", "Article and adjective matching noun gender and number"],
      ],
    },
    check: {
      prompt:
        "A student asks why 'la mesa' (the table) is feminine in Spanish even though a table is an object, not a person. Which explanation accurately reflects how Spanish grammatical gender works?",
      choices: [
        "Only wooden furniture crafted by women receives the feminine article 'la' in Spanish sentences",
        "English likewise requires separate articles for 'the' before feminine objects like tables and lamps",
        "Grammatical gender is a noun-grouping pattern guiding articles and adjectives, not physical traits",
      ],
      correct: 2,
    },
    reteach:
      "Think of Spanish agreement and formality like matched team uniforms. For gender, check the captain noun first: if the noun is 'la canción' (feminine singular), its teammates wear feminine singular gear — 'la canción favorita'. For formality, check who you are addressing: with a friend, put the verb in the '-s' informal form ('¿Hablas español?'); with an adult neighbor or elder, drop that '-s' into the respectful 'usted' form ('¿Habla usted español?').",
    transfer: {
      setting: "interviewing a community elder",
      prompt:
        "You are drafting an interview question for Señora Rojas, a retired architect visiting your middle school. Which Spanish phrasing adjusts BOTH the possessive and verb to formal 'usted' register?",
      choices: [
        "Señora Rojas, ¿cuál fue su edificio favorito cuando usted diseñaba planos?",
        "Señora Rojas, ¿cuál fue tu edificio favorito cuando tú diseñabas planos?",
        "Señora Rojas, ¿tienes tú tus planos viejas aquí hoy?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which grammatical analysis accurately contrasts how English and Spanish mark formality and noun agreement across everyday sentences?",
      choices: [
        "English changes verb endings and articles when addressing elders, whereas Spanish uses identical verb endings and fixed articles for every listener",
        "Spanish shifts verb endings for tú/usted and aligns articles and adjectives to noun gender, while English keeps 'you', 'the', and adjectives fixed",
        "Both English and Spanish drop articles and possessive words completely whenever students speak respectfully to an adult teacher or neighbor",
      ],
      correct: 1,
      rubric: {
        what: "analyzed how Spanish formality (tú/usted/vos) and grammatical gender agreement operate differently from English",
        notYet:
          "Assumes Spanish follows English fixed 'you' and fixed adjective rules or mistakes grammatical gender for literal traits.",
        partly:
          "Identifies either the tú/usted verb shift or noun-adjective gender agreement accurately, then explains the second pattern with a cue.",
        yes: "Explains accurately how Spanish marks register shifts on pronouns/verbs and noun gender on articles/adjectives compared with English.",
      },
    },
  },

  "aivo.world-languages.7.compare-regional-holiday": {
    materials:
      "two-region cultural comparison cards (Oaxaca, Mexico & Sumpango, Guatemala; San Juan, Puerto Rico & Madrid, Spain), Venn diagrams, and attributed photo notes",
    stimulus:
      "Regional Holiday Comparison — Early November Remembrance (Nov. 1–2):\n• Oaxaca, Mexico (Día de Muertos): Families build home altars ('ofrendas') decorated with marigold flowers ('cempasúchil'), candles, photos, pan de muerto, and favorite foods, and hold candlelit evening vigils at cemeteries.\n• Sumpango & Santiago Sacatepéquez, Guatemala (Día de Todos los Santos): Communities spend months crafting towering circular tissue-paper kites ('barriletes gigantes') flown over hills near cemeteries to carry messages to departed loved ones, alongside sharing 'fiambre', a cold multi-ingredient salad.",
    teach:
      "Spanish-speaking communities span more than twenty nations, so even when two regions mark the exact same calendar occasion, local traditions often look distinct. Comparing November 1–2 remembrance in Oaxaca, Mexico and Sumpango, Guatemala shows both shared meaning and regional creativity: in both places, families honor deceased relatives with vibrant community art and special foods rather than silence alone. Yet Oaxaca centers on cempasúchil ofrendas and pan de muerto, while Sumpango raises giant hand-pasted kites ('barriletes gigantes') and prepares fiambre.",
    guided: {
      prompt:
        "Based on the two attributed accounts from Oaxaca and Sumpango, what core purpose stays the same across both regional celebrations?",
      choices: [
        "Both communities hold winter snow-sculpting contests outside mountain lodges each November",
        "Both regions mark the first week of the school calendar by planting orchard trees together",
        "Both communities gather with visual art and traditional foods to honor departed loved ones",
      ],
      correct: 2,
      hint: "Look for the shared family purpose connecting Oaxaca's ofrendas and Sumpango's barriletes gigantes.",
    },
    practice: {
      prompt:
        "Which regional contrast is supported directly by the Oaxaca and Sumpango source notes?",
      choices: [
        "Oaxaca families build marigold ofrendas with pan de muerto, whereas Sumpango flies giant barriletes and serves fiambre",
        "Sumpango celebrates in mid-July with harbor fireworks, whereas Oaxaca marks the holiday in February with snow lanterns",
        "Oaxaca families avoid bright flowers on home altars, whereas Sumpango communities ban traditional salads near cemeteries",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each holiday tradition detail into whether it belongs to Oaxaca (Mexico), Sumpango (Guatemala), or both regions.",
      pairs: [
        ["Marigold-covered home ofrendas and pan de muerto", "Oaxaca, Mexico"],
        ["Giant tissue-paper kites (barriletes gigantes) and fiambre", "Sumpango, Guatemala"],
        ["Honoring deceased family members in early November", "Shared across both regions"],
        ["Community gatherings near local cemeteries", "Shared across both regions"],
      ],
    },
    check: {
      prompt:
        "Now compare December holiday music in two other Spanish-speaking regions: in Puerto Rico, friends organize surprise neighborhood musical visits called 'parrandas' with cuatro guitars and güiros; in Spain, families gather on January 5 for 'Cabalgata de Reyes' parades and slice sweet 'roscón de Reyes' bread. Which statement avoids stereotyping?",
      choices: [
        "Every Spanish-speaking nation celebrates winter holidays identically with parrandas because they share the same language",
        "Puerto Rico and Spain both celebrate with music and gatherings, while customs like parrandas and roscón de Reyes vary",
        "Spain holds no public winter music parades and Puerto Rico never celebrates January holidays with family foods",
      ],
      correct: 1,
    },
    reteach:
      "When contrasting one holiday across two Spanish-speaking regions, organize your notes into a three-part frame: 1. Shared Anchor (What occasion and purpose connect both places?) 2. Region A Detail (Name the city/country + one specific practice or food). 3. Region B Detail (Name the second city/country + its contrasting practice or food). Always attach each tradition to its named community rather than saying 'all Spanish speakers.'",
    transfer: {
      setting: "planning a school heritage exhibit",
      prompt:
        "Your group is designing a display board comparing New Year's Eve ('Nochevieja') in Madrid, Spain (eating twelve grapes at midnight — 'las doce uvas' — in Puerta del Sol) and Quito, Ecuador (displaying and burning handmade papier-mâché figures — 'años viejos' — representing the departing year). Which caption accurately contrasts the two customs?",
      choices: [
        "Madrid and Quito celebrate New Year's Eve during two different autumn months using identical clay sculptures and grape garlands",
        "Residents in Quito eat twelve bowls of lentil soup at noon while Madrid families fly giant tissue-paper kites across Puerta del Sol",
        "Both cities mark the new year together, while Madrid eats twelve grapes at midnight and Quito features symbolic años viejos figures",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which summary best compares how Día de los Reyes (January 6) is marked in Mexico City (cutting 'rosca de Reyes' where finding a tiny figurine means hosting tamales on Día de la Candelaria, Feb. 2) and Puerto Rico (children filling shoeboxes with grass for the kings' camels on the eve of January 6)?",
      choices: [
        "Both celebrate Día de los Reyes on Jan. 6, while Mexico shares rosca de Reyes tied to Feb. 2 tamales and Puerto Rico leaves grass-filled boxes for camels",
        "Mexico City celebrates January 6 strictly inside school auditoriums with shoebox crafts, while Puerto Rico does not observe Three Kings Day at all",
        "Both Mexico City and Puerto Rico bake identical sweet breads filled with fresh grass and serve them strictly at midnight on New Year's Eve",
      ],
      correct: 0,
      rubric: {
        what: "compared how one holiday or milestone is celebrated across two attributed Spanish-speaking regions, naming both shared elements and regional differences",
        notYet:
          "Treats all Spanish-speaking regions as having one uniform custom or lists details for only a single region.",
        partly:
          "Describes one practice from each region accurately, then identifies what stays consistent between them when prompted.",
        yes: "Accurately contrasts concrete practices from two attributed Spanish-speaking regions while identifying the shared purpose of the occasion.",
      },
    },
  },

  "aivo.world-languages.7.compare-two-texts": {
    materials:
      "paired authentic Spanish short texts on matched topics, two-color synthesis grids (Text A Only / Both Texts / Text B Only), and bilingual evidence strips",
    stimulus:
      "Text A — Museum Brochure (Museo del Oro, Bogotá, Colombia): 'El Museo del Oro exhibe más de 34,000 piezas de oro y tumbaga creadas por culturas indígenas como los muiscas y quimbayas. Abre de martes a sábado de 9:00 a 18:00 y los domingos con entrada gratis.'\nText B — Student Travel Journal (Valeria, 7th Grade): 'Hoy visité el Museo del Oro en Bogotá con mi clase de historia. Lo que más me sorprendió fue la Balsa Muisca, una escultura pequeña que muestra una ceremonia en la laguna de Guatavita. Además, la audioguía en español explicó cómo trabajaban el metal los artesanos.'",
    teach:
      "When you read two short Spanish texts about the same topic, each source usually contributes information the other leaves out. An official brochure (Text A) often provides logistics and scale — such as hours, free Sunday admission, and over 34,000 pieces. A personal journal (Text B) adds lived detail and specific exhibits — such as Valeria's impression of the Balsa Muisca and the Spanish audio guide. Sorting facts into 'Both Texts', 'Text A Only', and 'Text B Only' lets you pinpoint exactly what one text adds to another.",
    guided: {
      prompt:
        "Compare Text A (the brochure) and Text B (Valeria's journal) about the Museo del Oro. Which detail can you learn ONLY from Text B?",
      choices: [
        "The museum opens at 9:00 a.m. from Tuesday through Saturday with free entry on Sundays",
        "The Balsa Muisca sculpture depicts a Guatavita ceremony explained by a Spanish audio guide",
        "The museum sits in Bogotá, Colombia and exhibits ancient goldwork by Indigenous artisans",
      ],
      correct: 1,
      hint: "Scan Text A to see what is NOT mentioned there — hours and Bogotá appear in Text A, while one specific exhibit and tool appear only in Valeria's journal.",
    },
    practice: {
      prompt:
        "Which piece of practical planning information appears ONLY in Text A (the museum brochure)?",
      choices: [
        "Seventh-grade students visit the museum with their history teacher",
        "The museum offers a Spanish audio guide about ancient metalworking",
        "Entry is free on Sundays and the museum displays over 34,000 pieces",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each fact about the Museo del Oro into whether it comes from Text A only, Text B only, or both texts.",
      pairs: [
        ["The museum is in Bogotá and showcases Muisca goldwork.", "Both texts"],
        ["Entry is free on Sundays and open Tuesday–Saturday 9:00–18:00.", "Text A only"],
        ["The Spanish audio guide describes how artisans worked metal.", "Text B only"],
        ["The collection includes over 34,000 pieces of gold and tumbaga.", "Text A only"],
      ],
    },
    check: {
      prompt:
        "Read two brief Spanish notices about a neighborhood bike path in Guadalajara:\nNotice 1: 'La nueva ciclovía de la Avenida Vallarta mide 8 kilómetros y conecta tres parques.'\nNotice 2: 'Gracias a la nueva ciclovía de Avenida Vallarta, ahora llego a mi secundaria en quince minutos sin tráfico y hay estacionamiento para bicicletas en la entrada.'\nWhat new detail does Notice 2 add beyond Notice 1?",
      choices: [
        "It adds a 15-minute school commute time and bicycle parking at the entrance",
        "It states that the Avenida Vallarta bike path measures 8 kilometers and links three parks",
        "It warns that Avenida Vallarta stays closed to middle-school cyclists on weekday mornings",
      ],
      correct: 0,
    },
    reteach:
      "Use a three-column check sheet when comparing two Spanish texts on the same topic. First, underline any matching noun or city that appears in BOTH texts (like 'Museo del Oro' and 'Bogotá') — those go in the middle column. Next, circle numbers, hours, or prices in Text A that never show up in Text B. Finally, circle personal observations, examples, or extra features in Text B that never show up in Text A. Every circled item proves what one text adds to the other.",
    transfer: {
      setting: "planning a class field trip",
      prompt:
        "You read two Spanish blurbs about the Jardín Botánico de Medellín. Blurb 1 lists daily hours (9:00–16:30) and the Orquideorama wooden canopy. Blurb 2 (a visitor review) mentions shaded picnic benches near the turtle pond and recommends bringing a reusable water bottle. Why should a trip planner consult BOTH texts?",
      choices: [
        "Because Blurb 2 repeats the exact opening hours and Orquideorama architecture description word for word",
        "Because Blurb 1 gives hours and a landmark, while Blurb 2 adds picnic seating and water-bottle tips",
        "Because neither blurb confirms that the botanical garden is located inside the city of Medellín",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare these two Spanish texts about school robotics:\nText 1 (Flyer): 'Club de Robótica: martes y jueves de 15:30 a 17:00 en el taller 3. No necesitas experiencia previa.'\nText 2 (Student Quote): 'En el Club de Robótica construimos sensores de riego automático para el huerto escolar y trabajamos en equipos de cuatro.'\nWhich statement best synthesizes what Text 2 adds to Text 1?",
      choices: [
        "Text 2 specifies the exact workshop room number and confirms that beginners without prior coding experience may join on Tuesdays",
        "Text 2 proves that the robotics club meets exclusively during July summer break instead of Tuesday and Thursday afternoons",
        "Text 1 gives schedule, room, and beginner access, while Text 2 adds what members build (garden sensors) and team size (four)",
      ],
      correct: 2,
      rubric: {
        what: "compared two short authentic Spanish texts on the same topic and identified concrete information added exclusively by one text",
        notYet:
          "Summarizes only one Spanish text or lists facts shared by both texts without pointing out unique additions.",
        partly:
          "Identifies the shared topic of both texts and notes one detail from Text A, then locates Text B's unique addition with a prompt.",
        yes: "Distinguishes shared facts from text-specific contributions across two Spanish sources and explains what one text adds to the other.",
      },
    },
  },

  "aivo.world-languages.7.conversation-topic-purpose": {
    materials:
      "overheard Spanish dialogue transcripts with audio playback, Speaker/Topic/Purpose analysis cards, and register-clue highlighters",
    stimulus:
      "Overheard Conversation (School Hallway, Monterrey, Mexico):\nSpeaker 1: 'Disculpa, profesora Ríos, ¿tiene un minuto? Ayer no pude entregar el proyecto de geografía porque tuve consulta médica.'\nSpeaker 2: 'Claro, Diego, no te preocupes. Tráeme el mapa mañana antes de la segunda hora para revisarlo contigo.'\nSpeaker 1: 'Muchas gracias, profesora. Mañana a primera hora se lo entrego.'",
    teach:
      "Even if you catch only part of an overheard Spanish conversation, three clues tell you who is talking, what the topic is, and why they are speaking. First, listen for forms of address and pronouns ('profesora Ríos' + 'usted' vs. first name + 'tú' = student speaking with a teacher). Second, catch topic nouns ('proyecto de geografía', 'mapa'). Third, listen for action requests and resolutions ('no pude entregar', 'tráeme el mapa mañana') — those reveal the conversation's purpose: arranging a late turn-in.",
    guided: {
      prompt:
        "Analyze the overheard dialogue between Diego and Profesora Ríos. Who are the speakers and what is the purpose of their conversation?",
      choices: [
        "A student and teacher setting a late turn-in time for a geography map",
        "Two cousins debating which downtown theater to visit after soccer practice",
        "A clinic doctor and a librarian ordering new geography textbooks for fall",
      ],
      correct: 0,
      hint: "Use the address clues ('profesora Ríos', 'Diego') and the action ('entregar el proyecto... mañana').",
    },
    practice: {
      prompt:
        "Which pair of Spanish clues from the dialogue proves Speaker 1 is addressing an adult teacher rather than a classmate?",
      choices: [
        "The past time word 'Ayer' and the project noun 'el mapa'",
        "The title 'profesora Ríos' and the formal verb '¿tiene?'",
        "The reply 'Claro' and the schedule phrase 'la segunda hora'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each overheard Spanish snippet to the most likely speaker relationship and purpose.",
      pairs: [
        ["'¿Me presta la tarjeta de la biblioteca, por favor?' / 'Sí, aquí tiene.'", "Librarian and visitor checking out a book"],
        ["'Oye, ¿a qué hora pasa el autobús 14?' / 'En diez minutos, amiga.'", "Two friends checking transit timing"],
        ["'Buenas tardes, doctor, me duele la garganta.' / 'Vamos a revisarla.'", "Patient and doctor discussing a symptom"],
        ["'¿Cuánto cuesta el kilo de fresas, señora?' / 'Cuarenta pesos.'", "Shopper and market vendor checking a price"],
      ],
    },
    check: {
      prompt:
        "You overhear this brief Spanish exchange on a city bus in Lima: 'Perdone, señor, ¿esta ruta pasa cerca del Parque Kennedy?' / 'Sí, bájese en la tercera parada después del semáforo.' What are the topic and purpose?",
      choices: [
        "Two city mechanics scheduling repairs for a broken traffic signal near a downtown school",
        "A museum tour guide selling afternoon bus passes and city maps to visiting history teachers",
        "A bus passenger asking for the exact stop to get off near Parque Kennedy",
      ],
      correct: 2,
    },
    reteach:
      "When decoding an overheard Spanish conversation, run the Who-What-Why triangle. Corner 1 (Who?): spot titles ('señora', 'profesor', 'doctor', 'amiga') and 'tú' vs. 'usted'. Corner 2 (What?): grab two concrete nouns ('proyecto', 'autobús', 'mesa'). Corner 3 (Why?): match the request verb ('¿puedo...?', '¿dónde está...?', '¿cuánto cuesta...?', 'tráeme...'). Connecting all three corners reveals the purpose even when some words are unfamiliar.",
    transfer: {
      setting: "at a neighborhood café",
      prompt:
        "At a café table in San Juan, you overhear: 'Buenas tardes, ¿tienen jugo de parcha natural?' / 'Sí, claro, ¿lo quiere con hielo o sin hielo?' / 'Con poco hielo, por favor, y un sándwich de aguacate.' Who is speaking and why?",
      choices: [
        "A customer and server placing a drink and lunch order",
        "Two chefs comparing recipes for baking chocolate cake at home",
        "A parent and student reviewing homework before dinner",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Listen to this overheard exchange at a community rec center: 'Hola, entrenador Vargas, ¿mi hermana puede inscribirse en el taller de ajedrez?' / 'Sí, Sofía, dile que traiga el permiso firmado este viernes a las cuatro.' Which summary accurately identifies speakers, topic, and purpose?",
      choices: [
        "Two chess teammates arguing loudly over who won last Friday's championship round at the community center",
        "Sofía asking Coach Vargas how her sister can join chess club, learning to bring a signed slip Friday at 4:00",
        "A school teacher phoning Sofía's parents to cancel Friday afternoon sports practice due to rainstorms",
      ],
      correct: 1,
      rubric: {
        what: "identified the speakers, everyday topic, and communicative purpose of an overheard Spanish conversation using address and request clues",
        notYet:
          "Guesses a setting unrelated to the Spanish address forms or key request nouns in the conversation.",
        partly:
          "Identifies either the speakers or the general topic accurately, then determines the specific purpose after rechecking the request verb.",
        yes: "Uses Spanish titles, register cues, topic nouns, and request verbs to state accurately who is talking, what they are discussing, and why.",
      },
    },
  },

  "aivo.world-languages.7.crossclass-target-sources": {
    materials:
      "short authentic Spanish ecology and history fact sheets, bilingual glossary cards, and cross-class evidence transfer organizers",
    stimulus:
      "Spanish Science Source — Parque Nacional Galápagos (Ecuador): 'Las iguanas marinas de las islas Galápagos son los únicos lagartos del mundo que nadan en el océano para alimentarse de algas marinas. Después de nadar en el agua fría, descansan sobre las rocas negras volcánicas para recuperar el calor del sol. El cambio de temperatura del océano durante el fenómeno de El Niño reduce las algas disponibles.'",
    teach:
      "World language becomes especially powerful when you use Spanish sources to answer research questions in science, history, or geography class. Reading an Ecuadorian park bulletin in Spanish lets you pull verified facts directly from a local source — here, how Galápagos marine iguanas feed on ocean algae, warm up on black volcanic rocks, and face food shortages during El Niño warming. Bringing two cited details from a Spanish source into your science report strengthens your evidence with perspectives from the region itself.",
    guided: {
      prompt:
        "Your 7th-grade science class is studying animal adaptations. Based on the Spanish Galápagos park excerpt, which two concrete findings can you contribute to class discussion?",
      choices: [
        "Marine iguanas build wooden nests inside tall highland pine trees and hibernate all winter long",
        "Marine iguanas dwell exclusively along freshwater rivers across coastal northern Europe every spring",
        "Marine iguanas swim to eat marine algae and warm up afterward on black volcanic rocks",
      ],
      correct: 2,
      hint: "Look closely at the verbs 'nadan... para alimentarse de algas marinas' and 'descansan sobre las rocas negras volcánicas para recuperar el calor.'",
    },
    practice: {
      prompt:
        "In the same Spanish science excerpt, what environmental factor reduces the algae that Galápagos marine iguanas depend on?",
      choices: [
        "Ocean temperature changes during the El Niño weather pattern",
        "Heavy snowfall blocking the black volcanic coastline in July",
        "Excess freshwater flowing down from coral reefs into the desert",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish phrase from a cross-curricular science or history text to the school subject evidence it supports.",
      pairs: [
        ["se alimentan de algas marinas (Galápagos note)", "Ecology: food-web dependency"],
        ["rocas negras volcánicas para recuperar el calor", "Biology: behavioral thermoregulation"],
        ["los incas construyeron terrazas agrícolas en los Andes", "World History: Andean mountain engineering"],
        ["el sistema de canales chinampas en el Valle de México", "Social Studies: Mexica sustainable farming"],
      ],
    },
    check: {
      prompt:
        "For a world-history unit on Mesoamerica, you read a Spanish museum note from Mexico City: 'Las chinampas de Xochimilco eran islas artificiales fértiles construidas con lodo del lago y raíces de ahuejote; permitían varias cosechas al año.' Which contribution brings two accurate details from this Spanish source to history class?",
      choices: [
        "A Mexico City museum note describes Xochimilco as a modern paved airport surrounded by concrete shipping docks",
        "A Mexico City museum note explains chinampas were lake-mud and tree-root islands yielding several harvests a year",
        "Spanish museum notes focus exclusively on modern subway routes and never describe how earlier societies farmed",
      ],
      correct: 1,
    },
    reteach:
      "To pull usable evidence from a Spanish cross-class source without getting overwhelmed, follow the Cognate + Core-Fact step. First, match familiar academic cognates ('algas marinas', 'volcánicas', 'temperatura', 'agrícolas', 'artificiales'). Second, look up just two high-value action words ('alimentarse' = feed, 'recuperar' = regain, 'permitían' = allowed). Third, write or share two bulleted takeaways naming the Spanish source so classmates know where the local evidence came from.",
    transfer: {
      setting: "in a 7th-grade earth science lab",
      prompt:
        "During a water-cycle unit, you consult a Spanish forestry bulletin from Costa Rica: 'El bosque nuboso de Monteverde atrapa la humedad de las nubes en las hojas de los árboles y libera agua lentamente hacia los ríos locales durante la estación seca.' What evidence can you share with your lab group?",
      choices: [
        "A Costa Rican bulletin states that Monteverde's thick canopy blocks all rainfall from ever entering regional rivers",
        "A forestry map reports that Monteverde trees survive strictly inside sandy deserts without absorbing cloud moisture",
        "A Costa Rican bulletin notes Monteverde's leaves capture cloud moisture and release water into rivers during dry months",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For an interdisciplinary unit on renewable energy, you read a Spanish news note from Chile: 'En el desierto de Atacama, uno de los lugares más soleados del planeta, nuevas plantas solares generan electricidad limpia para miles de hogares y ayudan a reducir las emisiones de carbono.' Which class contribution accurately shares two details from the Spanish source?",
      choices: [
        "A Chilean report notes Atacama is among Earth's sunniest deserts, where solar plants power homes cleanly and cut carbon",
        "A Chilean tourism brochure explains that Atacama experiences daily ocean hurricanes that spin underwater power turbines",
        "Spanish science bulletins from northern Chile focus exclusively on winter ski resorts rather than solar electricity grids",
      ],
      correct: 0,
      rubric: {
        what: "extracted and shared two accurate details from an authentic Spanish source to inform an inquiry in another school subject",
        notYet:
          "Repeats a general topic word without contributing verified details from the Spanish source to the cross-class question.",
        partly:
          "Contributes one accurate fact from the Spanish source and locates a second supporting detail after checking key cognates.",
        yes: "Synthesizes two accurate, attributed findings from a Spanish source and connects them clearly to a science, history, or geography question.",
      },
    },
  },

  "aivo.world-languages.7.cultural-topic-presentation": {
    materials:
      "researched cultural-topic note cards, labeled photographs (alebrijes of Oaxaca, tilework of Puebla, Andean textiles of Cusco), and multimodal presentation templates (voice, AAC, sign, captioned slides)",
    stimulus:
      "Research Source Note — Talavera Pottery (Puebla & Tlaxcala, Mexico): 'La cerámica de Talavera combina técnicas traídas de España y tradiciones alfareras indígenas de México desde el siglo XVI. Cada pieza se moldea a mano, se pinta con pigmentos minerales — especialmente azul cobalto — y se hornea dos veces. En 2019 la UNESCO reconoció este proceso artesanal como patrimonio cultural.'\nSlide Visual: Close-up photo of a hand-painted cobalt-blue and white ceramic tile plate.",
    teach:
      "Presenting a researched cultural topic in your own Spanish words goes beyond reciting memorized flashcards. Select one clear finding from your source, restate it using Spanish words you genuinely own, and point directly to the visual feature that illustrates it. For example, instead of reading an encyclopedia line verbatim, you can point to the cobalt-blue tile on your slide and share (by voice, AAC, sign, or captioned video): 'En esta foto vemos cerámica de Talavera de Puebla. Los artistas pintan cada plato a mano con azul cobalto y mezclan tradiciones de México y España.'",
    guided: {
      prompt:
        "Looking at the Talavera research note and photo of the cobalt-blue plate, which Spanish presentation line best puts one finding into your own words while linking to the visual?",
      choices: [
        "Puebla es un nombre geográfico corto que tiene exactamente seis letras en el alfabeto español moderno.",
        "En esta foto de Talavera de Puebla, pintan a mano con azul cobalto uniendo técnicas mexicanas y españolas.",
        "A mi familia le gusta comer ensaladas de verano en platos de papel reciclado durante los días de campo.",
      ],
      correct: 1,
      hint: "Choose the option that refers directly to the photo ('En esta imagen...'), names the craft's place, and paraphrases a real finding from the note.",
    },
    practice: {
      prompt:
        "Why is paraphrasing your cultural finding in simpler Spanish words you understand better than memorizing an unfamiliar encyclopedia paragraph word for word?",
      choices: [
        "Because memorizing long unfamiliar words guarantees you never need labeled slides or visual examples",
        "Because writing shorter sentences automatically removes the name of the cultural region and craft",
        "Because using understood Spanish lets you point out visual details and answer follow-up questions",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each presentation move into whether it strengthens an original visual cultural talk or weakens it.",
      pairs: [
        ["Pointing to the cobalt-blue border while saying 'Usan pigmento azul a mano'", "Strengthens the presentation"],
        ["Crediting Puebla and Tlaxcala as the craft's home communities", "Strengthens the presentation"],
        ["Reading complex copied text rapidly without explaining the photo", "Weakens the presentation"],
        ["Displaying an unlabeled image that has no connection to the topic", "Weakens the presentation"],
      ],
    },
    check: {
      prompt:
        "A student researches 'alebrijes' (brightly painted wooden folk-art sculptures carved from copal wood in Oaxaca, Mexico) and displays a close-up photo of a winged jaguar. Which original Spanish sentence connects the visual cleanly to their research?",
      choices: [
        "Aquí ven un alebrije de Oaxaca tallado en copal que combina animales reales e imaginarios.",
        "En el centro de Oaxaca circulan muchos autobuses amarillos y hay varias zapaterías modernas.",
        "Esta fotografía muestra a un perro gris durmiendo tranquilamente sobre una silla de madera.",
      ],
      correct: 0,
    },
    reteach:
      "Build a three-beat Spanish visual talk using any communication mode that works best for you (spoken voice, AAC sequence, sign with captions, or recorded slides). Beat 1 — Point & Name: 'En esta foto vemos [product] de [place].' Beat 2 — Own-Words Finding: 'Los artistas hacen esto con [material/method] porque [detail].' Beat 3 — Why It Matters: 'Esta tradición es importante en [community].' Anchoring each sentence to one part of your photo keeps your explanation authentic and clear.",
    transfer: {
      setting: "presenting at a sister-school webinar",
      prompt:
        "During an online showcase with a partner class, you display a photo of handwoven Quechua textiles from Chinchero near Cusco, Peru dyed with cochineal insects and local plants. Which own-words Spanish explanation pairs directly with the photo?",
      choices: [
        "El Perú está situado en la costa occidental de América del Sur y tiene cordilleras muy altas llamadas los Andes.",
        "En este tejido de Chinchero, Perú, usan tintes naturales de plantas e insectos para crear colores y símbolos.",
        "A mí me gusta comprar camisetas grises sencillas y pantalones cómodos en el centro comercial los sábados.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You researched 'el fileteado porteño' — an ornamental painted sign-art tradition from Buenos Aires, Argentina featuring symmetrical scrolls, bright shadows, and traditional phrases — and show a photo of a shop sign. Which brief Spanish presentation puts a researched finding in your own words and ties it to the visual?",
      choices: [
        "Buenos Aires es una capital famosa en América del Sur con estadios grandes, teatros antiguos y avenidas anchas.",
        "El fileteado porteño es una expresión cultural muy larga que aparece escrita al final del glosario de arte.",
        "Miren las curvas y sombras de este letrero de Buenos Aires: el fileteado porteño es arte pintado a mano para tiendas.",
      ],
      correct: 2,
      rubric: {
        what: "presented a researched cultural finding in original middle-school Spanish anchored directly to a visual detail",
        notYet:
          "Recites unrelated facts or copies opaque wording without connecting a finding to the displayed visual.",
        partly:
          "States one accurate cultural fact in own words, then ties it explicitly to a visible feature in the image after a prompt.",
        yes: "Explains an attributed cultural finding clearly in original Spanish (via voice, AAC, sign, or captioned media) while directing attention to a matching visual detail.",
      },
    },
  },

  "aivo.world-languages.7.descriptive-place-paragraph": {
    materials:
      "Spanish sentence-starter bank (Al entrar..., Cerca de..., En el centro..., Por la tarde..., Allí se escucha...), sensory detail charts, and place-photo cards",
    stimulus:
      "Repetitive Draft — La Plaza de Armas en Cusco, Peru:\n'La plaza es grande. La plaza tiene jardines verdes. La plaza tiene arcos de piedra antiguos. La plaza tiene mucha música por la tarde. La plaza es un lugar muy animado.'",
    teach:
      "Describing a vivid place or event in Spanish becomes much more engaging when you vary your sentence starters instead of beginning every line with 'La plaza...' or 'Hay...'. Open different sentences with location markers ('En el centro...', 'Alrededor de la fuente...'), time cues ('Al atardecer...', 'Por la mañana...'), and sensory observations ('Se escucha música de quena...', 'El aire huele a pan caliente...'). Varying openings guides your reader's eyes and ears through the scene smoothly.",
    guided: {
      prompt:
        "Look at the repetitive Cusco draft where all five sentences begin with 'La plaza...'. Which Spanish revision varies the openings while keeping the same rich sensory details?",
      choices: [
        "En el centro de Cusco, la plaza brilla con jardines verdes. Alrededor hay arcos de piedra y por la tarde suena música viva.",
        "La plaza es grande y la plaza tiene jardines verdes y la plaza tiene arcos antiguos de piedra y la plaza tiene música por la tarde.",
        "Cusco es grande. Cusco tiene jardines verdes. Cusco tiene arcos de piedra antiguos. Cusco tiene música tradicional por la tarde.",
      ],
      correct: 0,
      hint: "Look for a paragraph where each sentence opens with a different Spanish phrase (location, surrounding feature, time/sound).",
    },
    practice: {
      prompt:
        "You are describing a neighborhood street market ('tianguis') in Guadalajara and already started Sentence 1 with 'Por la mañana, el mercado abre sus puestos coloridos.' Which opener best starts Sentence 2 with a fresh sensory angle?",
      choices: [
        "Por la mañana, el mercado vende frutas frescas de temporada y verduras verdes.",
        "Entre los pasillos flotan aromas de mango fresco, cilantro y tortillas calientes.",
        "Por la mañana, el mercado tiene muchos pasillos largos con puestos de madera.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Spanish descriptive sentence starter into the lens it uses to open a sentence.",
      pairs: [
        ["Al fondo del patio hay una fuente antigua", "Spatial location opener"],
        ["Al caer la tarde las luces se encienden", "Time-of-day opener"],
        ["Desde la esquina se escucha música tradicional", "Auditory sensory opener"],
        ["Lo que más llama la atención es el mural colorido", "Focal-highlight opener"],
      ],
    },
    check: {
      prompt:
        "Read this student paragraph describing a school science fair:\n'Hay veinte mesas en el gimnasio. Hay carteles de volcanes y plantas. Hay estudiantes explicando experimentos. Hay familias haciendo preguntas.'\nWhich revision strategy fixes the repeated 'Hay...' openings best?",
      choices: [
        "Delete every place noun and descriptive detail so all four sentences consist of a single Spanish verb",
        "Replace 'Hay' with 'También hay' at the beginning of all four sentences to add one transition word",
        "Swap openings to varied spatial and action frames like 'Sobre cada mesa...' and 'Mientras explican...'",
      ],
      correct: 2,
    },
    reteach:
      "When revising a descriptive Spanish paragraph, highlight the first two words of every sentence in yellow. If the same starter appears twice in a row ('Es...', 'Es...' or 'Hay...', 'Hay...'), swap one starter using our Camera-Angle Menu: Wide Shot ('En el corazón del barrio...'), Zoom In ('Junto a la puerta azul...'), Sound/Smell ('Se oyen risas y guitarras...'), or Time Shift ('Cuando llega la noche...'). Four different camera angles create an instant movie in Spanish.",
    transfer: {
      setting: "writing a travel postcard",
      prompt:
        "You are writing a short Spanish description of Old San Juan, Puerto Rico (blue cobblestone streets, pastel houses, ocean breeze, music in the evening). Which three-sentence draft avoids repeated openings?",
      choices: [
        "En el Viejo San Juan brillan los adoquines azules. Junto a las aceras destacan casas pastel, y desde la muralla llega la brisa del mar.",
        "El Viejo San Juan tiene calles de adoquines azules. El Viejo San Juan tiene casas pintadas de pastel. El Viejo San Juan tiene brisa del mar.",
        "Hay calles de adoquines azules en San Juan. Hay casas de colores turquesa en San Juan. Hay mucha brisa fresca del mar en San Juan.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which descriptive Spanish paragraph about a community harvest festival best uses varied sentence starters and concrete sensory details?",
      choices: [
        "El festival es en el parque central en octubre. El festival tiene hileras de faroles. El festival tiene una banda comunitaria y elotes asados. El festival tiene energía vecinal.",
        "Al entrar al parque, faroles iluminan las mesas. Desde el escenario suena una banda, y el aroma de elotes asados llena el aire fresco de octubre.",
        "Hay muchos faroles iluminando el parque central. Hay una banda comunitaria tocando en el escenario. Hay elotes asados con canela en las mesas. Hay mucha energía vecinal en octubre.",
      ],
      correct: 1,
      rubric: {
        what: "composed or selected a descriptive Spanish paragraph about a place or event using varied sentence starters and sensory details",
        notYet:
          "Repeats the same sentence opener (such as 'Hay...' or 'El lugar es...') across consecutive sentences.",
        partly:
          "Varies at least one sentence starter and includes concrete details, then replaces remaining repeated openers upon review.",
        yes: "Uses distinct Spanish spatial, temporal, and sensory sentence starters smoothly to build a vivid scene.",
      },
    },
  },

  "aivo.world-languages.7.distinguish-script-variants": {
    materials:
      "authentic Spanish signage photos (Seville ceramic street tiles, chalkboard café menus, cursive greeting cards, bold poster lettering) and print-to-stylized matching strips",
    stimulus:
      "Authentic Spanish Script Variants Comparison:\n• Standard Print: 'Panadería El Mañana — ¡Café recién hecho!'\n• Decorative Ceramic Tile Capitals (Puebla/Seville style): 'PANADERIA EL MAÑANA' (tall narrow serifs, wave-shaped tilde over N, small raised diamond accent)\n• Connected Cursive Chalkboard Menu: 'Menú del día: Sopa de lentejas y flan casero' (looped ascenders on l/d/h, curved cursive r, slanted acute accent on ú and í)",
    teach:
      "Real Spanish outside textbooks rarely appears in one plain computer font. Street plaques in Seville, bakery banners in Mexico City, and chalkboard menus in Buenos Aires use decorative capitals, serif tiles, and connected cursive lettering. You can decode any stylized variant by looking for invariant letter bones: the tilde wave over 'ñ', the accent mark over 'á/é/í/ó/ú', opening inverted marks '¿/¡', and stable letter cores like the crossbar of 't', the descender of 'g/p/q', and surrounding context words.",
    guided: {
      prompt:
        "On a handwritten chalkboard menu outside a neighborhood café, cursive loops make 'Menú del día' look unfamiliar at first glance. Which visual clues let you match it reliably to standard print?",
      choices: [
        "Ignoring all diacritic marks above letters and guessing any familiar English café word",
        "Measuring the wooden height and decorative chalk border around the chalkboard frame",
        "Spotting accents over 'ú' and 'í', the anchor word 'del', and the café menu setting",
      ],
      correct: 2,
      hint: "Look at the marks hovering above the vowels and the everyday three-letter word in the middle.",
    },
    practice: {
      prompt:
        "A historic ceramic street plaque in Seville reads in ornate all-caps serif script: 'CALLE DE LOS NARANJOS'. Which everyday printed form matches this stylized sign?",
      choices: [
        "Calle de los Naranjos",
        "Casa de los Pájaros",
        "Cale de los Naranjas",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each authentic Spanish script variant feature to the visual clue that keeps the letters recognizable.",
      pairs: [
        ["Curved wave floating above an ornate N on a tile plaque", "Identifies the Spanish letter 'ñ'"],
        ["Slanted mark above a cursive vowel in 'café' or 'menú'", "Identifies the written stress accent (tilde)"],
        ["Small upside-down hook opening a poster slogan", "Identifies inverted '¡' or '¿' punctuation"],
        ["Connected strokes linking 'c-a-s-e-r-o' on a menu board", "Identifies cursive joins between familiar base letters"],
      ],
    },
    check: {
      prompt:
        "A decorative bakery banner uses stylized script where capital 'I' looks slightly curved and capital 'N' has a bold wave above it in 'NIÑOS Y FAMILIAS'. A reader mistakes 'NIÑOS' for 'NINOS'. Which visual detail corrects the match?",
      choices: [
        "Spanish bakery banners never place accent marks or tildes over uppercase display letters",
        "The wave above the second N marks 'Ñ', matching standard print 'niños' (children)",
        "The final letter S on a stylized banner automatically turns every nearby N into an M",
      ],
      correct: 1,
    },
    reteach:
      "When a stylized Spanish sign or cursive card slows you down, use the Skeleton Scan. Ignore fancy curls and tails for a moment, and hunt for three reliable anchors: 1. Diacritics above letters (a wave = 'ñ', a slant = 'á/é/í/ó/ú'). 2. Tall sticks and deep tails ('b, d, f, h, l, t' rise high; 'g, j, p, q, y' drop low). 3. Familiar anchor words ('de', 'la', 'el', 'con', 'y'). Matching the skeleton lets you convert decorative script straight back to plain print.",
    transfer: {
      setting: "navigating a historic plaza",
      prompt:
        "While exploring a plaza in Granada, Spain, you spot an ornate bronze plaque in stylized cursive reading 'Museo de Artes y Costumbres Populares — Entrada por el Patio'. Which everyday print reading matches the plaque accurately?",
      choices: [
        "Mercado de Árboles y Comidas Populares — Salida por el Parque",
        "Música de Arpas y Canciones Populares — Estadio por el Paso",
        "Museo de Artes y Costumbres Populares — Entrada por el Patio",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A hand-lettered festival poster in Valparaíso, Chile blends bold display letters with cursive flourishes: '¡Feria del Libro Usado! Sábado y Domingo — Plaza Aníbal Pinto'. Which strategy best confirms you matched the stylized script to standard Spanish print accurately?",
      choices: [
        "Use invariant clues — opening '¡', accents on 'Sábado' and 'Aníbal', tall strokes, and days of the week",
        "Translate only the single largest capital letter on the poster and skip the cursive schedule underneath",
        "Assume decorative festival lettering uses a separate alphabet unrelated to standard printed Spanish letters",
      ],
      correct: 0,
      rubric: {
        what: "matched stylized, serif, or cursive Spanish script variants on authentic materials to standard printed forms using recognizable letter and diacritic features",
        notYet:
          "Misreads key words in stylized or cursive Spanish signs without checking diacritics, letter shapes, or context clues.",
        partly:
          "Matches familiar nouns on a stylized sign accurately, then resolves a cursive or diacritic letter after checking its base shape.",
        yes: "Accurately distinguishes print, cursive, and display Spanish variants by using diacritics, letter skeletons, and authentic context.",
      },
    },
  },

  "aivo.world-languages.7.explain-practice-perspective": {
    materials:
      "participant interview quotes from Spanish-speaking families, Practice → Perspective graphic charts, and intercultural reflection prompts",
    stimulus:
      "Participant Account — 'La Sobremesa' (Doña Carmen, Valencia, Spain & echoed across many Latin American households): 'En mi familia, nadie se levanta corriendo al terminar el plato principal. Nos quedamos sentados en la sobremesa tomando té o fruta y conversando media hora o más. Para nosotros, comer no es solo llenar el estómago; es el momento del día en que abuelos, padres y nietos se escuchan sin pantallas.'",
    teach:
      "Every cultural practice grows out of a perspective — a value, belief, or priority held by the people who live it. Rather than guessing why people follow a custom, middle-school intercultural learners check participant accounts directly. In Doña Carmen's explanation of 'la sobremesa' (lingering at the table to talk after eating), the visible practice is staying seated after the plates are cleared, and the underlying perspective she voices is that shared meals protect unhurried family connection across generations.",
    guided: {
      prompt:
        "Read Doña Carmen's account of 'la sobremesa.' Which explanation accurately links the mealtime practice to the value she describes?",
      choices: [
        "Families stay seated after eating because dining chairs are fastened permanently along wooden walls",
        "Families linger without screens because meals protect generational listening and family connection",
        "Families remain seated after dinner strictly to inspect whether every plate was rinsed evenly",
      ],
      correct: 1,
      hint: "Look at Doña Carmen's final sentence: 'comer no es solo llenar el estómago; es el momento del día en que... se escuchan sin pantallas.'",
    },
    practice: {
      prompt:
        "In a participant interview from Oaxaca, Mexico, a host explains why she greets arriving guests with 'Mi casa es su casa' and offers water or fruit immediately: 'Recibir bien a quien visita muestra respeto y crea confianza desde el primer minuto.' Which perspective backs this hospitality practice?",
      choices: [
        "Hosts are legally transferring permanent ownership of their house to every arriving visitor",
        "Hosts offer fresh fruit only when arriving guests hand over a signed dinner invitation card",
        "Immediate warm welcome reflects community values of respect and building mutual trust",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each attributed Spanish-speaking everyday practice to the participant-stated perspective behind it.",
      pairs: [
        ["Remaining seated for conversation during 'la sobremesa'", "Valuing unhurried family dialogue over rushing away"],
        ["Saying '¡Buen provecho!' when passing diners in Mexico or Colombia", "Expressing warm community goodwill toward neighbors sharing a meal"],
        ["Using 'usted' and titles ('Don / Doña') with community elders", "Honoring life experience and showing verbal respect"],
        ["Greeting everyone individually upon entering a small shop ('Buenos días')", "Recognizing human dignity before making a transaction"],
      ],
    },
    check: {
      prompt:
        "A student watches a clip of teens in Bogotá greeting an older shopkeeper with 'Buenos días, Don Luis' before asking for bread, and guesses: 'Maybe they are afraid of him.' How should the student check that guess?",
      choices: [
        "Check a local participant account showing 'Don' plus a greeting signals respect and neighborly warmth",
        "Keep the initial assumption because outside observations are always clearer than listening to locals",
        "Conclude that speaking casually with neighborhood bakers is prohibited by law across Colombia",
      ],
      correct: 0,
    },
    reteach:
      "Use the Iceberg Check to connect cultural actions to perspectives. Above the waterline is the Practice (what you see or hear: saying '¡Buen provecho!', lingering in 'la sobremesa', using 'usted'). Below the waterline is the Perspective (why participants say they do it: warmth, family time, respect for elders). Always test your below-the-waterline idea against an actual quote from someone in that community instead of inventing a reason from the outside.",
    transfer: {
      setting: "visiting a bilingual host family",
      prompt:
        "Before eating lunch with a host family from Santo Domingo, Dominican Republic, everyone waits until the grandmother sits down and says '¡Buen provecho!' Your host brother explains: 'Esperamos a abuela porque ella cuidó a toda la familia y empezamos juntos.' What value drives this etiquette rule?",
      choices: [
        "Waiting ensures that every bowl of hot soup cools down evenly before anyone lifts a spoon",
        "Waiting honors the grandmother's role and treats starting the meal together as family unity",
        "No family member is permitted to enter the dining room without checking a printed seating chart",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In an interview from Buenos Aires, a high-school student explains greeting relatives and close friends with a brief single cheek kiss ('un beso en la mejilla'): 'Para nosotros, saludar de cerca muestra cercanía y afecto; no saludar a cada persona al llegar parecería frío.' Which response best explains the perspective behind the practice using the participant's account?",
      choices: [
        "The student prefers cheek greetings strictly because formal handshakes and waves are completely unknown throughout Argentina",
        "Every person across South America uses the exact same physical greeting with strangers regardless of personal comfort",
        "In this Buenos Aires account, close individual greetings show warmth and connection, while skipping them can feel distant",
      ],
      correct: 2,
      rubric: {
        what: "connected an attributed Spanish-speaking cultural practice to the underlying value or belief supported by a participant's account",
        notYet:
          "Invents an unsupported assumption about a cultural practice instead of citing the perspective expressed by participants.",
        partly:
          "Describes the visible practice accurately and names a general value, then links it explicitly to the participant's words when prompted.",
        yes: "Explains clearly how a specific community practice reflects the value or belief voiced in a participant account without overgeneralizing.",
      },
    },
  },

  "aivo.world-languages.7.give-simple-directions": {
    materials:
      "labeled Spanish town grid maps (plaza, biblioteca, farmacia, estación, museo), directional arrow tiles (sigue derecho, dobla a la derecha/izquierda, enfrente de, al lado de), and AAC location boards",
    stimulus:
      "Town Map Layout — Barrio San Miguel:\n• Starting Point: La Estación de Autobús (South end of Avenida Central).\n• Go north 2 blocks ('sigue derecho dos cuadras') along Avenida Central → reach La Plaza Central.\n• Turn right ('dobla a la derecha') on Calle del Sol → 1 block east is La Biblioteca Municipal (on the left, across from 'enfrente de' la Panadería).\n• Turn left ('dobla a la izquierda') from Plaza Central on Calle Luna → 1 block west is El Museo de Historia (next to 'al lado de' la Farmacia).",
    teach:
      "Giving and following directions in Spanish relies on pairing clear landmark anchors with exact command verbs and position phrases. Master four core movement phrases — 'sigue derecho' (go straight), 'dobla a la derecha' (turn right), 'dobla a la izquierda' (turn left), and 'camina dos cuadras' (walk two blocks) — plus location anchors like 'enfrente de' (across from), 'al lado de' (next to), and 'en la esquina' (on the corner). Always confirm the starting point first ('Desde la estación...') so your partner stays oriented on the map.",
    guided: {
      prompt:
        "Use the Barrio San Miguel map starting from La Estación de Autobús. Which Spanish directions guide a partner to La Biblioteca Municipal?",
      choices: [
        "Sigue derecho dos cuadras por Avenida Central, dobla a la derecha en Calle del Sol; está enfrente de la panadería.",
        "Dobla a la izquierda saliendo de la estación hacia el río y cruza cuatro puentes grandes hasta ver una tienda verde.",
        "Camina tres cuadras al oeste por la Calle Luna pasando la plaza hasta llegar exactamente al lado de la farmacia azul.",
      ],
      correct: 0,
      hint: "Trace the route north 2 blocks from the bus station to Plaza Central, then check which way Calle del Sol heads.",
    },
    practice: {
      prompt:
        "Your partner stands at La Plaza Central and asks politely: 'Perdón, ¿dónde está el Museo de Historia?' Using the Barrio San Miguel map, which Spanish reply guides them accurately?",
      choices: [
        "Sigue derecho tres cuadras hacia el sur por Avenida Central hasta la estación vieja.",
        "Dobla a la izquierda en Calle Luna y camina una cuadra; está al lado de la farmacia.",
        "Dobla a la derecha por la Calle del Sol una cuadra; está dentro de la panadería grande.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish direction or location phrase to its map meaning.",
      pairs: [
        ["sigue derecho dos cuadras", "Go straight ahead for two blocks"],
        ["dobla a la izquierda", "Turn left at the street"],
        ["enfrente de la panadería", "Directly across the street from the bakery"],
        ["al lado de la farmacia", "Right next door to the pharmacy"],
      ],
    },
    check: {
      prompt:
        "A classmate wants to guide a visitor to the bakery on the Barrio San Miguel map and says only: 'Está cerca.' Why is that direction incomplete, and how should they improve it?",
      choices: [
        "Translate the Spanish noun 'panadería' into three other European languages without naming any town streets",
        "Ask the visitor to check the position of the afternoon sun instead of tracing blocks along the neighborhood map",
        "Add a start point, turn, and landmark: 'Desde la plaza, dobla a la derecha en Calle del Sol; enfrente de la biblioteca'",
      ],
      correct: 2,
    },
    reteach:
      "Put your finger or token right on the map's Start dot before speaking, typing, or tapping AAC direction tiles. Follow the 3-Step GPS routine: 1. Start + Straight ('Desde la estación, sigue derecho dos cuadras'). 2. Turn + Street ('Dobla a la derecha en la Calle del Sol'). 3. Landmark Check ('Está enfrente de la panadería'). Ending with a visible landmark lets your partner double-check they arrived at the right doorway.",
    transfer: {
      setting: "helping a visitor at school",
      prompt:
        "A Spanish-speaking parent enters the main lobby of your middle school and asks: 'Disculpe, ¿cómo llego al auditorio?' The auditorium is straight down the main hallway, then left at the science lab, right across from the music room. Which Spanish response guides them clearly?",
      choices: [
        "Siga derecho por el pasillo, doble a la izquierda en ciencias; el auditorio está enfrente de música.",
        "Nuestro auditorio escolar es amplio y tiene doscientas sillas azules cómodas para conciertos y juntas.",
        "Salga por la puerta principal, doble a la derecha en la avenida y camine cinco cuadras hasta el parque.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a neighborhood map of Mérida, a visitor stands at Parque de Santa Lucía and asks: '¿Dónde queda la librería?' The bookstore is one block straight north on Calle 60, then right on Calle 55, right next to the café. Which Spanish exchange asks for and gives complete, accurate directions?",
      choices: [
        "Visitante: 'Disculpe, ¿qué hora marca el reloj del parque?' / Guía: 'La librería del barrio vende novelas, mapas antiguos y cuadernos interesantes todos los días.'",
        "Visitante: 'Disculpe, ¿dónde queda la librería?' / Guía: 'Siga una cuadra por Calle 60 y doble a la derecha en Calle 55; está al lado del café.'",
        "Visitante: 'Disculpe, ¿cuánto cuesta entrar a la librería hoy?' / Guía: 'Camine tres cuadras hacia el sur por la avenida hasta llegar a la estación central de trenes.'",
      ],
      correct: 1,
      rubric: {
        what: "asked for and gave clear Spanish town directions from a stated starting point using accurate turn commands and landmark prepositions",
        notYet:
          "Gives a vague location word or mixes up left/right turns without anchoring directions to a starting point or landmark.",
        partly:
          "Provides the correct street or turn direction, then adds a clear starting point or final landmark check with a cue.",
        yes: "Uses practiced Spanish direction verbs and landmark prepositions accurately to guide a partner from start to destination.",
      },
    },
  },

  "aivo.world-languages.7.infer-video-words": {
    materials:
      "captioned Spanish video clip scripts, Cognate + Visual Clue graphic frames, and vocabulary hypothesis logs",
    stimulus:
      "Video Scene Transcript — 'Un Día en el Acuario de Veracruz' (Mexico): Visual shows a marine biologist wearing goggles, holding a clipboard beside a bright coral tank where sea turtles glide past. Audio: 'Hoy revisamos el hábitat de las tortugas marinas. Primero medimos la temperatura del agua y limpiamos el cristal con un cepillo suave para no molestar a los animales. ¡Qué ecosistema tan fascinante!'",
    teach:
      "When you watch a short Spanish video on a familiar topic, new words do not have to stop comprehension. Combine two live clues at the same time: auditory cognates (words that sound like English relatives, such as 'hábitat', 'temperatura', and 'ecosistema') and visual scene action (what the speaker touches, points to, or does). Even if 'cepillo' and 'cristal' are brand new to you, watching the biologist gently wipe the glass wall of the turtle tank lets you infer their meanings accurately.",
    guided: {
      prompt:
        "In the Veracruz aquarium video, the biologist wipes the glass tank wall while saying 'limpiamos el cristal con un cepillo suave.' Using the visual scene plus sound clues, what do 'cristal' and 'cepillo' most likely mean here?",
      choices: [
        "A sealed cardboard box and a metal lifeguard whistle",
        "A rubber swimming fin and a portable loud megaphone",
        "The glass wall of the tank and a soft cleaning brush",
      ],
      correct: 2,
      hint: "Picture the biologist gently cleaning the transparent tank wall — 'cristal' resembles English 'crystal/glass,' and the tool wipes smoothly without disturbing turtles.",
    },
    practice: {
      prompt:
        "Which pair of Spanish words from the Veracruz aquarium clip are helpful audio cognates whose sound closely matches their English science meanings?",
      choices: [
        "hábitat and temperatura",
        "cepillo and limpiamos",
        "primero and molestar",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each unfamiliar Spanish word heard in a captioned cooking or nature video to the clue type that unlocks its meaning.",
      pairs: [
        ["'ecosistema' (narrator over coral reef footage)", "Audio cognate + habitat visual"],
        ["'delantal' (chef tying fabric around waist before cooking)", "Visual action clue in the scene"],
        ["'reciclar' (student dropping bottles into a green bin)", "Cognate sound + recycling-bin visual"],
        ["'sartén' (cook cracking an egg onto a hot flat pan)", "Object-in-use visual clue"],
      ],
    },
    check: {
      prompt:
        "In a Spanish video about cycling safety in Madrid, a teen clicks a strap under their chin while saying: 'Siempre abróchate el casco antes de salir.' A listener guesses 'casco' means 'bicycle tire' because they did not watch the scene. Which clue corrects the inference?",
      choices: [
        "The Spanish adverb 'siempre' translates directly as rubber bicycle tire in street videos",
        "Seeing the teen click a chin strap on headgear shows 'casco' means helmet, not tire",
        "Neighborhood cycling safety clips recorded in Madrid never mention protective riding gear",
      ],
      correct: 1,
    },
    reteach:
      "Whenever an unfamiliar word pops up in a Spanish video, pause and run the Ear-and-Eye Check. Ear check: say the word softly or read the caption — does it resemble an English word ('temperatura', 'reciclar', 'instrumento')? Eye check: freeze the video frame — what object is the speaker holding, pointing to, or acting on? Test your guess back in the sentence: if 'soft brush' fits cleaning glass without disturbing turtles, your inference holds up.",
    transfer: {
      setting: "watching a Spanish sports clip",
      prompt:
        "In a youth volleyball video from Lima, Peru, a player leaps at the net and blocks the ball while the announcer says: '¡Excelente bloqueo cerca de la red! El equipo celebra el punto.' Using cognates and scene action, what do 'bloqueo' and 'red' mean?",
      choices: [
        "A red team jersey and a digital court scoreboard",
        "A timeout whistle and a cold sideline water jug",
        "A defensive block right at the volleyball net",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a short Spanish video from a Costa Rican wildlife rescue center, a vet places a bandage on a toucan's wing and says: 'Con mucha paciencia aplicamos una venda limpia en el ala herida para proteger al tucán.' Which inference accurately combines cognate and scene clues?",
      choices: [
        "'Paciencia' and 'proteger' are cognates, while watching the vet wrap the wing confirms 'venda' (bandage) and 'ala' (wing)",
        "'Venda' must mean wooden birdcage because the wildlife rescue video takes place outdoors beside tall tropical forest trees",
        "'Ala' must mean ceramic water dish because rescued toucans drink rainwater and eat sliced fruit in Costa Rican centers",
      ],
      correct: 0,
      rubric: {
        what: "inferred meanings of unfamiliar spoken Spanish words in a video by combining audio cognates with visual scene context",
        notYet:
          "Guesses a word meaning from a surface sound alone without checking what is happening visually in the video scene.",
        partly:
          "Identifies one cognate accurately, then infers a non-cognate word after pausing to inspect the speaker's visual action.",
        yes: "Combines cognate recognition and visual scene cues systematically to infer accurate meanings for unfamiliar words in Spanish video clips.",
      },
    },
  },

  "aivo.world-languages.7.infer-word-families": {
    materials:
      "leveled Spanish fiction excerpts, Spanish root-and-family webs (pan → panadero/panadería; libro → librería/libreta; mar → marino/marinero), and context-check cards",
    stimulus:
      "Leveled Fiction Excerpt — 'El Misterio del Faro' (Coastal Chile): 'Al amanecer, la joven marinera caminó por el muelle hacia la panadería del puerto. El panadero le entregó una bolsa tibia y le dijo: —Cuidado hoy, el mar está agitado y la marea sube temprano. Ella anotó el horario en su libreta azul antes de revisar el faro.'",
    teach:
      "Spanish words travel in tight-knit families built from shared roots ('familias de palabras'). When you know one everyday root — like 'pan' (bread), 'mar' (sea), or 'libro' (book) — you can unlock unfamiliar cousins in a story by spotting the root plus common Spanish suffixes: '-ero/-era' often names a person/occupation ('panadero' = baker, 'marinera' = sailor), '-ería' names a shop ('panadería' = bakery), and '-eta' or '-ito' signals a smaller version ('libreta' = small notebook). Always test your word-family inference against the surrounding sentence to be sure it fits the plot.",
    guided: {
      prompt:
        "In 'El Misterio del Faro', you know the root 'pan' (bread) and read that the 'panadero' handed over a warm bag inside the 'panadería'. What do those two related words mean in context?",
      choices: [
        "A fisherman and a boat dock",
        "A baker and a bakery",
        "A librarian and a public park",
      ],
      correct: 1,
      hint: "Keep the root 'pan' (bread) and pair '-ero' (person who makes/sells it) with '-ería' (the shop).",
    },
    practice: {
      prompt:
        "In the same story excerpt, the narrator writes: 'Ella anotó el horario en su libreta azul.' Linking 'libreta' to the familiar root 'libro' (book) and the verb 'anotó' (jotted down), what is a 'libreta'?",
      choices: [
        "A heavy lighthouse lantern",
        "A woven raincoat for stormy weather",
        "A small notebook for jotting notes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each unfamiliar Spanish story word into the base word family that unlocks its meaning.",
      pairs: [
        ["marinera / marea (sailor / tide)", "mar (sea) family"],
        ["panadero / panadería (baker / bakery)", "pan (bread) family"],
        ["florista / florería (florist / flower shop)", "flor (flower) family"],
        ["zapatero / zapatería (shoemaker / shoe shop)", "zapato (shoe) family"],
      ],
    },
    check: {
      prompt:
        "In a leveled Spanish mystery set in Seville, a character says: 'El relojero arregló el reloj antiguo de la torre antes del mediodía.' How does word-family analysis confirm who 'el relojero' is?",
      choices: [
        "The root 'reloj' (clock) plus '-ero' (maker) and 'arregló' (repaired) confirm clockmaker",
        "The suffix '-ero' automatically transforms any Spanish noun into a wooden musical instrument",
        "Because 'torre' means stone tower in Spanish, 'relojero' must refer to a brick courtyard wall",
      ],
      correct: 0,
    },
    reteach:
      "When you hit an unfamiliar word in Spanish fiction, slice it into Root + Ending and test it in the sentence. Example: 'soleado' in 'Fue una mañana soleada en la playa.' Slice off '-eado' → you see 'sol' (sun)! Test 'sunny morning at the beach' in the sentence — it makes total sense. Watch out for false friends like 'librería' (bookstore, NOT free library, which is 'biblioteca') by double-checking whether the sentence describes buying or borrowing.",
    transfer: {
      setting: "reading a Spanish graphic novel",
      prompt:
        "In a Spanish adventure comic, a character climbs a cliff and shouts: '¡Necesitamos una mochila más ligera para continuar la caminata por las montañas!' Connecting 'caminata' to the familiar verb 'caminar' (to walk) and the mountain cliff setting, what is 'la caminata'?",
      choices: [
        "A winter canoe race across a frozen river",
        "A long walk or hike along the mountain trail",
        "A painted street mural inside a subway station",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this sentence from a leveled Spanish story set in Antigua, Guatemala: 'En la cafetería familiar, la cocinera preparó una comida deliciosa con verduras recién cortadas del huerto.' Which word-family breakdown accurately explains BOTH 'cocinera' and 'cafetería'?",
      choices: [
        "'Cocinera' comes from the root 'coche' (car/driver) and 'cafetería' comes from the street root 'calle' (wide avenue)",
        "'Cocinera' means tall arched dining window and 'cafetería' refers to a metal watering hose used beside a garden",
        "'Cocinera' links to 'cocina/cocinar' (kitchen/cook) + '-era' (chef), and 'cafetería' links to 'café' + '-ería' (café)",
      ],
      correct: 2,
      rubric: {
        what: "inferred meanings of unfamiliar Spanish words in leveled fiction by identifying base word families, suffixes, and sentence context",
        notYet:
          "Guesses unrelated meanings for unfamiliar story words without spotting known roots or testing fit in the sentence.",
        partly:
          "Spots the root word inside one unfamiliar term and confirms its meaning in context after checking a suffix clue.",
        yes: "Breaks down Spanish word families (roots and suffixes) and verifies inferred meanings directly against story context.",
      },
    },
  },

  "aivo.world-languages.7.record-town-video": {
    materials:
      "4-frame Spanish video storyboard templates, school/town photo cards, bilingual caption strips, and accessible recording options (voice, AAC audio, sign + captions)",
    stimulus:
      "Welcome Video Storyboard — Partner Class Exchange (To Students in Querétaro, Mexico):\n• Clip 1 (Opening): '¡Bienvenidos a nuestra escuela y nuestro barrio en Portland! Me llamo Jordan.'\n• Clip 2 (School Landmark): 'Aquí está nuestra biblioteca luminosa donde leemos libros y trabajamos en proyectos de ciencias.'\n• Clip 3 (Town Highlight): 'Cerca de la escuela hay un parque con árboles altos y un mercado los sábados por la mañana.'\n• Clip 4 (Closing Invitation): '¡Esperamos ver su video sobre Querétaro pronto! Hasta luego.'",
    teach:
      "Recording a short Spanish welcome tour for a target-language audience means thinking about what a visitor from another city truly wants to see and understand. Organize your video into four concise scenes — an inviting greeting, one school highlight, one neighborhood spot, and a warm sign-off — pairing clear visual framing with matching Spanish captions and audio (whether spoken, generated through AAC, or signed with on-screen Spanish text). Describing what people actually DO in each place ('donde leemos...', 'donde jugamos...') makes your town come alive.",
    guided: {
      prompt:
        "Review the four-clip storyboard for the partner class in Querétaro. What makes Clip 2 and Clip 3 helpful for an outside Spanish-speaking audience?",
      choices: [
        "They match school and town visuals with Spanish lines showing what people do there",
        "They recite postal zip codes and bus numbers without showing photos or daily activities",
        "They repeat the student's first name ten times while filming an empty classroom wall",
      ],
      correct: 0,
      hint: "Look at how each clip names a concrete spot ('biblioteca', 'parque y mercado') and explains what happens there.",
    },
    practice: {
      prompt:
        "You want to film a clip introducing your middle school's cafeteria and courtyard to a Spanish-speaking exchange partner. Which Spanish narration line matches the visual clearly?",
      choices: [
        "La cafetería escolar es un lápiz rojo muy largo que cuesta tres dólares en la papelería.",
        "Aquí almorzamos con amigos y, cuando hace buen tiempo, salimos al patio a conversar.",
        "Mi ciudad entera tiene diez millones de sillas grises pero ninguna escuela secundaria.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each video storyboard line to its purpose in a Spanish welcome tour.",
      pairs: [
        ["¡Hola desde nuestra comunidad en Austin!", "Audience-friendly welcome greeting"],
        ["En este taller de arte pintamos murales en equipo.", "School-space highlight"],
        ["El sábado las familias visitan la plaza cerca del río.", "Neighborhood landmark feature"],
        ["¿Qué lugar nos recomiendan visitar en su ciudad?", "Interactive closing invitation"],
      ],
    },
    check: {
      prompt:
        "Before sharing their welcome video with a partner school in Montevideo, Uruguay, a student notices their audio is muffled and there are no subtitles, while the camera moves rapidly across a hallway. Which two revisions best improve audience comprehension?",
      choices: [
        "Cut the opening greeting completely and dim every classroom light while walking down the hall",
        "Switch the entire narration into English school slang and delete all Spanish landmark labels",
        "Hold steady shots on landmarks and add matching Spanish captions with clear narration or AAC",
      ],
      correct: 2,
    },
    reteach:
      "Plan a stress-free Spanish welcome video with our 4-Shot Card Deck: Card 1 Greeting ('¡Bienvenidos a [city/school]!'), Card 2 Inside School ('Aquí está [place], donde [activity]'), Card 3 Around Town ('En mi barrio recomiendo [place] porque [reason]'), Card 4 Friendly Goodbye ('¡Gracias por ver nuestro tour!'). You can record live voice, voice-over slides, AAC audio, or sign language with bold Spanish captions — every modality communicates clearly when shots and words match.",
    transfer: {
      setting: "welcoming a new transfer student",
      prompt:
        "A Spanish-speaking 7th grader is moving to your town next month, and your class records a brief orientation clip. Which Spanish script gives the newcomer practical, welcoming details about the school?",
      choices: [
        "¡Bienvenida! Esta es la oficina donde recoges tu horario, y junto al patio está el gimnasio. ¡Qué gusto conocerte!",
        "Nuestra secundaria tiene un techo gris bastante alto y diecisiete puertas metálicas que se cierran los domingos.",
        "Ayer por la tarde llovió muchísimo en el centro y mi bicicleta verde necesita aire nuevo en las dos llantas.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which four-line Spanish script best introduces a town and school to a Spanish-speaking partner class with audience awareness and concrete landmarks?",
      choices: [
        "Hola a todos. Hoy filmamos nuestra escuela secundaria, el estacionamiento vacío, una calle cualquiera y un parque cerrado. Muchas gracias por vernos y adiós hasta el lunes.",
        "¡Bienvenidos a nuestra escuela en Tucson! Aquí cultivamos tomates en el jardín escolar, y a dos cuadras está la biblioteca con clubes los jueves. ¡Cuéntennos sobre su ciudad!",
        "En Tucson hace mucho calor en julio, enero siempre tiene treinta y un días exactos en el calendario, y el próximo lunes tenemos un examen largo de matemáticas en el salón doce.",
      ],
      correct: 1,
      rubric: {
        what: "planned or produced a clear Spanish welcome video script introducing a school or town with visual anchors and audience-aware closing",
        notYet:
          "Lists disconnected nouns or lacks clear orientation to help an outside Spanish-speaking audience picture the school or town.",
        partly:
          "Introduces one school or town spot in Spanish, then adds a welcoming opening, activity detail, or audience closing after review.",
        yes: "Creates an inviting, structured Spanish tour (via voice, AAC, sign, or captioned slides) linking concrete school and town landmarks to matching visuals.",
      },
    },
  },

  "aivo.world-languages.7.self-correct-spelling": {
    materials:
      "Spanish orthography self-check bookmarks (silent h, qu/c, b/v, ñ vs. n, accent pairs tú/tu, sí/si, esta/está), color editing pencils, and draft revision cards",
    stimulus:
      "Student Draft with Four High-Frequency Spanish Spelling Slips:\n'Oye amigo, ¿tienes tu cuaderno? Ayer fui a la casa de mi abuela y comimos sopa de papa muy rica. Tambien escrivi una carta en espanol para mi tia porque me gusta mucho ablar con ella.'\nSelf-Check Reference Patterns: silent 'h' in 'hablar' | 'b' in '-bir' verbs ('escribir → escribí') | 'ñ' in 'español' | written accents on 'también', 'escribí', 'tía'.",
    teach:
      "Good Spanish writers catch their own spelling and accent slips by checking predictable script patterns rather than guessing. Focus on five high-value Spanish checks during revision: 1. Silent 'h' ('hablar', 'hola', 'hacer', 'ahora'). 2. 'qu' before e/i ('que', 'quiero', 'pequeño') vs. 'c' before a/o/u ('casa', 'comer'). 3. 'ñ' whenever you hear the /ɲ/ sound ('español', 'año', 'mañana'). 4. Verb and -bir/-aba spelling ('escribí', 'estaba'). 5. Written accents that mark stress or separate twin words ('tú' = you vs. 'tu' = your; 'sí' = yes vs. 'si' = if; 'papá' = dad vs. 'papa' = potato).",
    guided: {
      prompt:
        "Inspect the student draft in the stimulus: 'Tambien escrivi una carta en espanol... ablar con ella.' Which revision corrects ALL FOUR highlighted Spanish script patterns accurately?",
      choices: [
        "Tanbien escrivi una carta en espaniol... ablar con ella",
        "También escribý una carta en ezpañol... habrar con ella",
        "También escribí una carta en español... hablar con ella",
      ],
      correct: 2,
      hint: "Check the four pattern reminders in the stimulus: accent on 'también', '-bí' in 'escribí', 'ñ' in 'español', and silent 'h' in 'hablar.'",
    },
    practice: {
      prompt:
        "A student writes: 'Mi papa cocina arroz con pollo los domingos, y si, me encanta!' Which self-correction fixes the two accent marks that change word meaning here?",
      choices: [
        "Change 'papa' to 'papá' (dad, not potato) and 'si' to 'sí' (yes, not if)",
        "Change 'pollo' to 'poyo' and 'arroz' to 'aros'",
        "Remove the exclamation mark and change 'los domingos' to 'el domingo'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each common Spanish draft slip to the script pattern rule that corrects it.",
      pairs: [
        ["'ablar' → 'hablar' / 'acer' → 'hacer'", "Restore silent initial 'h'"],
        ["'qiero' → 'quiero' / 'peceño' → 'pequeño'", "Use 'qu' before 'e' or 'i' for the /k/ sound"],
        ["'espanol' → 'español' / 'manana' → 'mañana'", "Use 'ñ' instead of plain 'n'"],
        ["'tu eres mi amigo' → 'tú eres mi amigo'", "Add diacritic accent to distinguish 'tú' (you) from 'tu' (your)"],
      ],
    },
    check: {
      prompt:
        "In a draft paragraph about school, a writer spots: 'El lunes tengo clase de muzica y quiero aprender a tokar la gitarra.' Using Spanish spelling patterns ('s/c', 'c' before 'a', 'gu' before 'i'), which correction is accurate?",
      choices: [
        "El lunes tengo clase de muzika y kiero aprender a tokar la jitarra.",
        "El lunes tengo clase de música y quiero aprender a tocar la guitarra.",
        "El lunes tengo clase de musika y quiero aprender a toquar la guitarra.",
      ],
      correct: 1,
    },
    reteach:
      "Never try to catch every Spanish spelling detail in one chaotic pass — run a quick three-stop self-edit pass instead. Stop 1 (Sound Letters): scan for silent 'h' ('hola, hoy, hablar, hacer') and hard-k/g pairs ('que/qui', 'gue/gui' like 'guitarra'). Stop 2 (Tilde 'ñ'): read aloud or listen via read-aloud to spot 'año', 'español', 'niño', 'mañana'. Stop 3 (Accent Twins): verify 'tú/tu', 'él/el', 'sí/si', 'está/esta', and past-tense endings ('comí, hablé, escribí').",
    transfer: {
      setting: "editing a bilingual class poster",
      prompt:
        "Before printing a Spanish Earth Day poster, you proofread this line: '¡Ola estudiantes! Este sabado bamos a plantar arboles en el parqe.' Which edited version corrects all five spelling and accent errors?",
      choices: [
        "¡Hóla estudiantes! Este sábádo bamos a plantar árboles en el parke.",
        "¡Ola estudiantes! Este sábado vamos a plantar arboles en el parque.",
        "¡Hola estudiantes! Este sábado vamos a plantar árboles en el parque.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Proofread this Spanish journal sentence: 'Ayer visite a mi tia en su kasa, pero tu no pudiste venir porque estavas enfermo.' Which self-corrected version fixes every Spanish orthography and accent pattern cleanly?",
      choices: [
        "Ayer visité a mi tía en su casa, pero tú no pudiste venir porque estabas enfermo.",
        "Ayer visíte a mi tia en su qasa, pero tu no pudiste venir porque estavas enfermo.",
        "Hayer visité a mi tía en su casa, pero tú no pudiste benir porque estabas emfermo.",
      ],
      correct: 0,
      rubric: {
        what: "self-corrected high-frequency Spanish spelling, ñ, silent h, qu/gu, and meaning-changing accent errors in a draft using known script patterns",
        notYet:
          "Leaves multiple pattern errors (such as missing ñ, silent h, or meaning-changing accents) uncorrected in a Spanish draft.",
        partly:
          "Corrects two or three high-frequency spelling patterns independently and repairs remaining accent marks with a pattern checklist.",
        yes: "Applies Spanish orthography and accent rules accurately to detect and fix spelling errors across a draft.",
      },
    },
  },

  "aivo.world-languages.7.weekend-plans-conversation": {
    materials:
      "Spanish weekend-planning conversation maps (¿Qué planes tienes...?, ¿Te gustaría...?, Prefiero..., ¿Qué tal si...?), modular sentence-building tiles, and AAC planning strips",
    stimulus:
      "Partner Planning Exchange (San Antonio Middle School):\nLeo: 'Hola, Maya. ¿Qué planes tienes para este sábado?'\nMaya: 'Por la mañana ayudo a mi papá en el jardín, pero por la tarde estoy libre. ¿Y tú?'\nLeo: 'Pensaba ir al museo de ciencias a las dos. ¿Te gustaría venir conmigo?'\nMaya: 'Me encantaría, pero el museo cierra temprano los sábados. ¿Qué tal si vamos al parque a patinar y luego comemos helado?'",
    teach:
      "Sustaining a real Spanish conversation about weekend plans means moving beyond memorized 'Hola, ¿cómo estás?' chunks and building flexible sentences of your own. Combine familiar building blocks — time frames ('por la tarde', 'el domingo'), preferences ('prefiero...', 'me gustaría...'), and problem-solving counter-offers ('¿Qué tal si...?', 'Podemos ir a...') — so you can react smoothly when your partner has a conflict or proposes a different activity, using voice, AAC, sign, or typed dialogue.",
    guided: {
      prompt:
        "Look at Maya's final line in the planning exchange. How does she sustain the conversation when she spots a problem with Leo's museum idea?",
      choices: [
        "She ends the planning chat abruptly without giving any reason or proposing another day",
        "She values Leo's idea, explains the closing time, and suggests a clear backup with '¿Qué tal si...?'",
        "She repeats memorized greetings like 'Hola, ¿cómo estás?' three times to restart the chat",
      ],
      correct: 1,
      hint: "Read Maya's three parts in order: 'Me encantaría, pero...' → conflict → '¿Qué tal si vamos...?'",
    },
    practice: {
      prompt:
        "Your partner says: 'El domingo quiero ver una película de terror, pero no sé si te gustan.' You prefer comedy films and want to suggest going at 3:00 p.m. Which original Spanish reply keeps the planning conversation moving?",
      choices: [
        "El domingo es el séptimo día de la semana escolar que llega justo después del sábado por la noche.",
        "Yo nunca veo películas en el cine ni en la televisión, así que prefiero terminar nuestra charla hoy.",
        "Prefiero las comedias; ¿qué tal si vemos una comedia a las tres y luego caminamos al parque?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish conversational move to its role in sustaining a weekend-planning exchange.",
      pairs: [
        ["¿Qué vas a hacer este fin de semana?", "Opening the planning topic"],
        ["El sábado por la mañana tengo práctica, pero a las tres puedo.", "Sharing availability with a condition"],
        ["Buena idea, aunque prefiero montar en bicicleta si no llueve.", "Building on a partner's suggestion with a new idea"],
        ["¡Trato hecho! Nos vemos a las tres frente a la biblioteca.", "Confirming the shared plan"],
      ],
    },
    check: {
      prompt:
        "During a planning chat, your partner suggests: '¿Vamos a la piscina el sábado a las diez?' You have a dentist appointment at ten, so you are free starting at one. Which Spanish response creates a clear original sentence that handles the schedule shift?",
      choices: [
        "A las diez tengo dentista, pero estoy libre a la una; ¿podemos ir por la tarde?",
        "Sí, la piscina del barrio tiene agua azul fría y el número diez siempre es par.",
        "Me llamo Carlos, tengo trece años y vivo cerca de la escuela con mi hermano.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Spanish planning conversation as passing a volleyball back and forth — never let the ball drop with a one-word 'Sí' or 'No'! Use the React + Add formula on your voice, keyboard, or AAC board: 1. React ('¡Qué buena idea!' / 'Me gustaría, pero...'). 2. Add one new detail of your own — a time ('a las cuatro'), a backup option ('si llueve, vamos al cine'), or a follow-up question ('¿A qué hora te conviene?'). React + Add keeps real back-and-forth dialogue alive.",
    transfer: {
      setting: "coordinating a study group",
      prompt:
        "A Spanish-speaking classmate messages: '¿Podemos reunirnos el viernes para preparar el cartel de historia?' You have band rehearsal Friday afternoon, so you want to propose Saturday morning at the public library. Which Spanish reply sustains the plan smoothly?",
      choices: [
        "Nuestro cartel de historia necesita cartulina verde, tijeras nuevas y tres marcadores oscuros.",
        "El viernes tengo ensayo de banda; ¿te conviene el sábado a las diez en la biblioteca pública?",
        "Hola compañero, estoy muy bien gracias, ¿y tú qué tal? Hasta el lunes en nuestra clase.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your partner says: 'Este domingo planeo ir al mercado comunitario con mis primos; ¿quieres venir o prefieres hacer otra cosa?' Which Spanish reply best sustains the conversation by responding directly and adding an original idea?",
      choices: [
        "Hola amigo, sí, domingo es un día bueno. Mucho gusto, gracias, hasta pronto, nos vemos luego en la escuela.",
        "El mercado comunitario del barrio vende frutas frescas, verduras de temporada, flores amarillas y pan caliente cada semana.",
        "¡Qué buena idea! Puedo ir al mercado a las once, y después podríamos tomar aguas frescas y jugar bádminton en el parque.",
      ],
      correct: 2,
      rubric: {
        what: "sustained a Spanish weekend-planning conversation by building original sentences to react, negotiate timing, and propose new ideas",
        notYet:
          "Replies only with isolated memorized chunks or one-word yes/no answers that stall the planning dialogue.",
        partly:
          "Responds accurately to a partner's invitation in Spanish, then adds a new time or alternative suggestion when prompted.",
        yes: "Builds original Spanish sentences (via voice, AAC, sign, or typing) that respond to a partner's idea, adjust for constraints, and advance the weekend plan.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 (15 skills)
  // =========================================================================

  "aivo.world-languages.8.adjust-cultural-register": {
    materials:
      "casual-vs-formal Spanish register shift cards, respectful greeting & request reference charts (¿Me pasas...? vs. ¿Podría usted...?), and cultural-context scenario strips",
    stimulus:
      "Register Shift Model — Making a Request in Two Settings:\n• Setting A (Casual — Classmate in School Hallway): '¡Hola, Tomás! ¿Me prestas tu regla un momento? Te la devuelvo ahorita. ¡Gracias, amigo!'\n• Setting B (Formal — Visiting Museum Curator, Dra. Salazar, in Madrid): 'Buenas tardes, Doctora Salazar. Disculpe la molestia, ¿podría usted explicarnos cómo restauraron este mapa antiguo? Le agradecemos mucho su tiempo.'",
    teach:
      "Interacting smoothly across Spanish-speaking settings requires adjusting your register — the blend of greeting, pronoun, request phrasing, and body language that matches the situation. With a close classmate, casual 'tú' forms ('¡Hola!', '¿Me prestas...?') and relaxed gestures fit naturally. When speaking with a school principal, visiting elder, or museum curator, shifting to 'usted', polite titles ('Buenas tardes, Doctora...'), softening phrases ('Disculpe', 'Con permiso', '¿Podría...?'), and calm respectful posture (honoring every learner's sensory and communication preferences, including AAC or sign) shows genuine intercultural awareness.",
    guided: {
      prompt:
        "Compare Setting A and Setting B in the Register Shift Model. Which three shifts mark Setting B as formal Spanish register?",
      choices: [
        "Using 'Buenas tardes' with a title, shifting to 'usted' plus '¿podría...?', and thanking formally",
        "Raising vocal volume, dropping every Spanish verb, and greeting the curator with casual nicknames",
        "Replacing Spanish nouns with English abbreviations and skipping the opening and closing lines",
      ],
      correct: 0,
      hint: "Look closely at how the greeting, verb form ('¿podría usted...?'), and thank-you line change from Setting A to Setting B.",
    },
    practice: {
      prompt:
        "You need to ask an older neighbor, Señor Herrera, to repeat the address of a community music hall. Which Spanish request shifts appropriately into formal register?",
      choices: [
        "Oye Herrera, repite ahora mismo la dirección exacta de ese auditorio de música.",
        "Disculpe, Señor Herrera, ¿podría repetir la dirección del auditorio, por favor?",
        "Hola tú, dime rápido dónde queda ese auditorio nuevo de música en el barrio.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Spanish greeting or request into whether it fits a casual peer setting or a formal adult/community setting.",
      pairs: [
        ["¿Qué tal, Ana? ¿Me pasas el marcador?", "Casual peer register"],
        ["¡Nos vemos luego en la cancha!", "Casual peer register"],
        ["Buenos días, Licenciado Vega; con permiso, ¿puedo pasar?", "Formal respectful register"],
        ["Muchas gracias por recibirnos, Señora directora.", "Formal respectful register"],
      ],
    },
    check: {
      prompt:
        "At a neighborhood clinic in San Antonio, an eighth grader walks up to the adult receptionist and says: 'Oye, dame mi cita.' How should the student adjust both greeting and request to fit the setting respectfully?",
      choices: [
        "Keep the same command form, add two exclamation points, and address the receptionist as '¡amigo!'",
        "Wait silently beside the front desk window without greeting anyone until a doctor walks outside",
        "Open with 'Buenas tardes, disculpe' and ask with 'usted': '¿Podría confirmar mi cita, por favor?'",
      ],
      correct: 2,
    },
    reteach:
      "Think of cultural register like switching gears on a bicycle when the road changes. Gear 1 (Peer/Casual): '¡Hola!', 'tú', direct friendly requests ('¿Me ayudas con esto?'). Gear 2 (Formal/Public): 'Buenos días / Buenas tardes', title ('Profesor / Señora / Doctor'), 'usted', and a polite cushion ('Disculpe', '¿Podría usted...?', 'Con permiso'). You can shift gears seamlessly whether speaking aloud, selecting AAC phrases, signing with captions, or writing a message.",
    transfer: {
      setting: "at a city council youth forum",
      prompt:
        "During a bilingual neighborhood forum in East Los Angeles, you first chat with a friend ('¿Trajiste tus notas?') and then address Councilwoman Méndez at the microphone to ask about park lighting. Which shift matches the public forum setting?",
      choices: [
        "Buenas noches, Concejala Méndez; ¿podría compartir cuándo instalarán luces nuevas en el parque?",
        "¡Qué onda, Méndez! Oye, dinos de una vez cuándo piensas poner luces nuevas en nuestro parque.",
        "Hola tú, ¿tienes por casualidad luces nuevas para instalar en el parque hoy o mañana mismo?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student moves from asking a teammate for extra sheet music to asking a guest orchestra conductor from Bogotá, Maestro Patiño, for permission to record a rehearsal clip. Which pair shows an accurate register adjustment?",
      choices: [
        "Teammate: 'Buenas tardes, Excelencia, con permiso.' / Conductor: 'Oye tú, Patiño, déjame grabar esto ahora mismo con mi cámara.'",
        "Teammate: '¿Me prestas la partitura?' / Conductor: 'Buenas tardes, Maestro Patiño; disculpe, ¿podríamos grabar un minuto del ensayo?'",
        "Teammate: 'Disculpe, compañero, ¿dónde está su partitura?' / Conductor: 'Hola amigo, ¿dónde está tu música y podemos grabarte tú?'",
      ],
      correct: 1,
      rubric: {
        what: "adjusted Spanish greetings, pronouns, polite request forms, and respectful cues accurately when shifting from casual to formal settings",
        notYet:
          "Uses casual peer slang or blunt commands in formal adult settings without adjusting greeting, title, or usted verbs.",
        partly:
          "Adds a formal title or greeting accurately, then adjusts the pronoun and verb from tú to usted after a reminder.",
        yes: "Consistently aligns greetings, titles, tú/usted verb forms, and courteous phrasing to both casual and formal cultural settings.",
      },
    },
  },

  "aivo.world-languages.8.distinguish-time-frames": {
    materials:
      "three-zone timeline mats (Pasado / Presente / Futuro), captioned Spanish audio snippets, and verb-ending + time-expression anchor strips",
    stimulus:
      "Spoken Audio Monologue — Luciana (8th Grade, Lima, Peru): 'El verano pasado visité a mis primos en Arequipa y subimos a un mirador espectacular. Ahora en mayo estudio mucho para la feria de robótica y practico guitarra cada tarde. El próximo mes voy a viajar con el coro escolar a un festival en Cusco.'",
    teach:
      "Placing spoken Spanish accurately on a timeline works best when you pair TWO signals at the same time: time expressions and verb forms. Past time pairs cues like 'ayer', 'el verano pasado', or 'hace dos años' with past endings such as '-é/-í/-ó/-imos' ('visité', 'subimos'). Present time pairs 'ahora', 'hoy', or 'cada tarde' with present forms ('estudio', 'practico'). Future time pairs 'mañana', 'el próximo mes', or 'el año que viene' with 'voy a + infinitive' ('voy a viajar') or future endings ('viajaré').",
    guided: {
      prompt:
        "Listen to Luciana's monologue from Lima. Which event belongs in the PAST column on her timeline?",
      choices: [
        "Traveling to Cusco next month for a regional choir festival",
        "Practicing acoustic guitar every afternoon during May classes",
        "Visiting cousins in Arequipa and climbing a scenic overlook",
      ],
      correct: 2,
      hint: "Find the sentence introduced by 'El verano pasado' with the past verbs 'visité' and 'subimos.'",
    },
    practice: {
      prompt:
        "In Luciana's monologue, which pair of Spanish clues confirms that the Cusco choir trip has NOT happened yet?",
      choices: [
        "'El próximo mes' paired with 'voy a viajar'",
        "'Ahora en mayo' paired with 'practico guitarra'",
        "'El verano pasado' paired with 'subimos juntos'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each spoken Spanish sentence about plans and memories onto its correct time frame.",
      pairs: [
        ["Hace dos semanas fuimos al planetario con la clase.", "Past memory"],
        ["Hoy preparamos los carteles en el laboratorio.", "Present activity"],
        ["El sábado que viene vamos a plantar árboles en el parque.", "Future plan"],
        ["Mañana presentaré mi proyecto ante el grupo.", "Future plan"],
      ],
    },
    check: {
      prompt:
        "You hear someone say in Spanish: 'Antes vivíamos cerca del mar, pero ahora vivimos en la ciudad y pronto adoptaremos un perro.' How do the three clauses map onto the timeline?",
      choices: [
        "All three clauses describe upcoming family plans scheduled for next summer near the coast and downtown",
        "Sea life is past ('vivíamos'), city life is present ('vivimos'), and adopting a dog is future ('adoptaremos')",
        "Adopting a dog already happened years ago, while moving near the sea will take place next weekend",
      ],
      correct: 1,
    },
    reteach:
      "When listening to spoken Spanish memories and plans, tap three spots on your desk or timeline mat: Left = Past, Center = Present, Right = Future. Catch the time word first ('ayer / el año pasado' → Left; 'hoy / ahora' → Center; 'mañana / próximo / pronto' → Right), then confirm with the verb ending ('hablé / fui' = Past; 'hablo / voy' = Present; 'voy a hablar / hablaré' = Future). Double-checking both cues keeps time frames rock solid.",
    transfer: {
      setting: "listening to a sports interview",
      prompt:
        "In a post-match podcast clip from Buenos Aires, a youth track runner says: 'El año pasado entrené en pista cubierta, hoy corro los 400 metros al aire libre y en octubre participaré en el torneo regional.' What belongs in the Present and Future slots?",
      choices: [
        "Present: training indoors on a winter track last year; Future: running 400 meters outdoors today",
        "Present: competing at the regional tournament in October; Future: training indoors last year",
        "Present: running 400 meters outdoors today; Future: entering the October regional tournament",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Listen to this spoken update from an exchange partner in Valencia: 'Ayer probé horchata fresca en el mercado, esta tarde termino mi dibujo de arquitectura y el domingo voy a recorrer el parque en bici.' Which timeline places all three actions accurately?",
      choices: [
        "Past: tried horchata at the market; Present: finishing a drawing today; Future: biking the park Sunday",
        "Past: biking through the park on Sunday; Present: tasting horchata yesterday; Future: finishing a drawing",
        "Past: finishing an architecture drawing; Present: touring Valencia last summer; Future: drinking horchata",
      ],
      correct: 0,
      rubric: {
        what: "distinguished past, present, and future time frames in spoken Spanish sentences using time markers and verb forms",
        notYet:
          "Places spoken events in an unmatched time zone or overlooks time expressions and past/future verb forms.",
        partly:
          "Correctly places two time frames on the timeline, then resolves the third frame after replaying for the verb ending.",
        yes: "Accurately separates past memories, present actions, and future plans in spoken Spanish by citing matching time markers and verb forms.",
      },
    },
  },

  "aivo.world-languages.8.document-community-connections": {
    materials:
      "community exchange log templates (Date & Partner / What Partner Shared / Specific Spanish Language Learned / What I Adjusted Next), permission checklists, and digital portfolio cards",
    stimulus:
      "Sample Community Exchange Log — Maya (8th Grade, Digital Pen-Pal Exchange with Escuela Secundaria 12, Guadalajara, Mexico):\n• Date & Format: Oct. 14, moderated video-message exchange.\n• What My Partner (Emilio) Contributed: Shared a short clip of his school's rainwater garden and used the regional expression '¡Qué padre!' plus the phrase 'aprovechar el agua de lluvia' (make use of rainwater).\n• What I Did Differently Afterward: In my next reply, I added captions to my garden tour, used 'aprovechar' accurately in a sentence about composting, and asked two follow-up questions about dry-season watering.",
    teach:
      "Connecting with Spanish-speaking communities through interviews, local cultural events, or moderated digital exchanges becomes meaningful learning when you document it thoughtfully. A solid middle-school exchange record captures three concrete pieces: credit for what your community partner contributed (never just your own summary), specific Spanish phrases or cultural insights you gained, and one clear adjustment you made in your next communication or project based on what you learned.",
    guided: {
      prompt:
        "Inspect Maya's Community Exchange Log with Emilio from Guadalajara. Which section shows that the exchange actually changed how Maya communicated afterward?",
      choices: [
        "Listing the calendar date Oct. 14 and naming the digital video platform at the top of the page",
        "Noting she added captions, used 'aprovechar' in her reply, and asked dry-season follow-up questions",
        "Recording only the school building number and street intersection where Emilio's class meets",
      ],
      correct: 1,
      hint: "Check the third bullet ('What I Did Differently Afterward') to see the concrete actions Maya took.",
    },
    practice: {
      prompt:
        "A student attends a bilingual author Q&A at their local public library and writes only: 'I went on Tuesday and it was nice.' What two additions turn this into useful documentation of a community connection?",
      choices: [
        "Adding Tuesday's local weather forecast, the bus fare paid, and the color of the library's reading carpet",
        "Copying two chapters of the visiting author's novel word for word into the portfolio without any personal reflection",
        "Noting one Spanish phrase or idea the author shared and explaining one way you applied it in your work",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each entry line in a community-exchange portfolio to the documentation category it fulfills.",
      pairs: [
        ["Partner Sofia from Quito explained how her neighborhood recycles glass.", "Partner's contribution"],
        ["Learned the phrase 'punto limpio' for a community recycling center.", "Language or cultural takeaway"],
        ["Revised my Spanish poster to label our school bin using clear local terms.", "Action adjusted afterward"],
        ["Confirmed family permission and used first names only in the shared class board.", "Privacy and respectful exchange practice"],
      ],
    },
    check: {
      prompt:
        "While documenting an interview with a Spanish-speaking chef at a local Salvadoran pupusería, why should your log explicitly credit what the chef explained alongside your own reflection?",
      choices: [
        "Crediting the partner honors their expertise and separates community knowledge from your follow-up",
        "Crediting the partner allows middle-schoolers to skip recording any new Spanish vocabulary learned",
        "Community exchange portfolios should omit the partner's input so the file remains purely personal",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-Box Exchange Record whenever you interview a neighbor, visit a bilingual event, or message a partner class (via writing, voice memo, AAC log, or slide deck): Box 1 — Partner Credit: Who shared, from which community, and what did they contribute? Box 2 — Spanish Anchor: Write 1–2 exact Spanish phrases or practices you heard. Box 3 — My Next Step: State one specific thing you changed, asked, or created afterward because of that exchange.",
    transfer: {
      setting: "after a bilingual neighborhood interview",
      prompt:
        "You interview Don Mateo, a volunteer coordinator at a bilingual bike co-op in Chicago, who explains bike repair terms ('la cadena', 'los frenos', 'inflar la llanta') and recommends asking riders what distance they commute before adjusting seat height. Which portfolio entry documents this exchange thoroughly?",
      choices: [
        "Visited a neighborhood bike shop on Saturday morning with classmates; bicycles have chains, brakes, handlebars, and two inflated rubber tires.",
        "Don Mateo (Chicago co-op) taught 'la cadena' and seat-fit tips; afterward I made a bilingual bike-rack card and practiced asking commute distance.",
        "Commuting by bicycle is very popular across Chicago parks during summer, and neighborhood shops sell bells, locks, helmets, and reflective vests.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which reflection best documents a moderated digital pen-pal exchange with students in San José, Costa Rica by capturing partner input, specific Spanish language, and a concrete adjustment afterward?",
      choices: [
        "Our eighth-grade Spanish class sent digital messages to a partner school in Costa Rica during October, and every student enjoyed viewing the bright photographs during sixth period.",
        "Costa Rica sits in Central America, uses Spanish as its official language, and protects tropical rainforests famous for hummingbirds, sloths, waterfalls, and diverse native plants.",
        "Valeria in San José shared pollinator-garden photos and taught 'colibrí' and 'sembrar'; next, I checked verb endings, used 'sembrar' for our herbs, and added photo labels.",
      ],
      correct: 2,
      rubric: {
        what: "documented a Spanish community or digital exchange by crediting the partner's contribution, citing specific language or insight, and recording a concrete follow-up adjustment",
        notYet:
          "Notes only attendance or vague impressions without recording what the partner contributed or what changed afterward.",
        partly:
          "Records what the community partner shared accurately, then adds a concrete follow-up action or language adjustment when prompted.",
        yes: "Produces a thorough, respectful exchange record that credits the partner, captures specific Spanish terms or perspectives, and details a concrete next-step adjustment.",
      },
    },
  },

  "aivo.world-languages.8.explain-script-history": {
    materials:
      "Spanish alphabet history timeline cards (Roman Latin → Medieval Scribal 'ñ' → 1754 RAE '¿/¡' → Modern Transparent Vowel Orthography), manuscript facsimile images, and sound-encoding charts",
    stimulus:
      "History of the Spanish Writing System — Three Milestones:\n1. Roman Spread & Adaptation: The Latin alphabet arrived in the Iberian Peninsula with the Roman Empire (~200 BCE) and later spread across the Americas beginning in the 15th–16th centuries, where Spanish also absorbed Indigenous words (like 'chocolate', 'tomate', 'cacao' from Nahuatl and 'papa', 'cóndor' from Quechua) written in Latin letters.\n2. Birth of 'ñ' (Medieval Monasteries): Scribes saving costly parchment wrote 'nn' in words like Latin 'annus' (year) by shrinking the second 'n' into a tiny wave (tilde) above the first 'n' → 'año'.\n3. Inverted Marks '¿' and '¡' (1754): The Real Academia Española introduced opening inverted punctuation so readers aloud could recognize question or exclamation intonation from the very first word.",
    teach:
      "The Spanish alphabet is not an arbitrary set of symbols — its features carry centuries of history and practical design. Derived from the Roman Latin script and carried across Spain and Latin America, Spanish encodes spoken sounds remarkably transparently: its five vowels (a, e, i, o, u) each keep one steady core sound, and written accent marks ('tildes') pinpoint irregular stress or separate homophones ('si/sí'). Even signature marks like 'ñ' (born as a medieval scribe's shortcut for double 'nn') and '¿/¡' (added in 1754 to guide reading intonation) solved real communication problems.",
    guided: {
      prompt:
        "Using Milestone 2 from the history card, how did the Spanish letter 'ñ' originate and what sound shift did it come to represent?",
      choices: [
        "Medieval scribes shrank a second 'n' over 'n' ('annus' → 'año') to save parchment and encode /ɲ/",
        "Nineteenth-century Madrid printers accidentally tilted a dash above random unstressed vowels",
        "Ancient Greek geographers introduced the wave symbol strictly to label ocean currents on maps",
      ],
      correct: 0,
      hint: "Look closely at Milestone 2 showing Latin 'annus' becoming Spanish 'año' to save parchment.",
    },
    practice: {
      prompt:
        "Why did the Real Academia Española introduce opening inverted marks ('¿' and '¡') in 1754?",
      choices: [
        "To make printed Spanish newspaper columns stretch across twice as many narrow lines per page",
        "To cue question or exclamation intonation from the first word since word order often matches statements",
        "To replace standard periods and commas at the end of every declarative Spanish paragraph",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each feature of the Spanish writing system to the historical development or sound-encoding function behind it.",
      pairs: [
        ["Letter 'ñ' in 'año' and 'español'", "Evolved from medieval scribal abbreviation of double 'nn'"],
        ["Opening '¿' and '¡' marks", "Standardized in 1754 to cue sentence intonation early"],
        ["Consistent 5-vowel letters (a, e, i, o, u)", "Encode steady vowel sounds transparently compared with English"],
        ["Words like 'tomate' (Nahuatl) and 'cóndor' (Quechua)", "Indigenous American vocabulary adapted into Spanish Latin spelling"],
      ],
    },
    check: {
      prompt:
        "How does Spanish orthography encode spoken stress so a reader knows how to pronounce an unfamiliar word like 'música' or 'canción' accurately?",
      choices: [
        "Readers must memorize every single word individually because Spanish spelling provides zero stress cues",
        "Writers insert bold uppercase letters inside the middle of words whenever a syllable sounds louder",
        "Predictable default stress rules cover most words, while a written acute accent marks exceptions",
      ],
      correct: 2,
    },
    reteach:
      "Connect Spanish script history to sound encoding with three quick anchor examples: 1. Parchment Shortcut → 'nn' stacked into 'ñ' ('annus' → 'año'), giving Spanish a single symbol for the /ɲ/ sound. 2. Reading-Aloud Aid → 1754 inverted '¿' and '¡' let you spot a question like '¿Viene tu hermana?' before reading 'Viene tu hermana.' 3. Sound Map → unlike English where 'a' makes many sounds (cat, cake, car, call), Spanish vowels stay steady and accents mark stressed exceptions.",
    transfer: {
      setting: "designing a language museum panel",
      prompt:
        "You are curating a middle-school museum panel explaining why Spanish spelling changed slightly in 1994/2010 when the Real Academia Española and partner academies across Latin America unified dictionary sorting for 'ch' and 'll' under 'c' and 'l'. Which caption accurately explains script change over time?",
      choices: [
        "Writing systems adapt by shared agreement — from medieval 'ñ' and 1754 '¿/¡' to modern sorting updates",
        "Spanish spelling and dictionary rules have stayed completely frozen since Roman times without revision",
        "Modern alphabetization updates erased the spoken sounds of 'ch' and 'll' from everyday Spanish speech",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which explanation best links ONE historical feature of the Spanish writing system to how the script encodes sound or meaning today?",
      choices: [
        "Spanish adopted the Latin alphabet strictly because modern graphite pencils and printing presses were invented in Madrid in 1950",
        "Spanish adapted Roman Latin script over time — turning medieval 'nn' into 'ñ' for /ɲ/ ('año') and adding '¿/¡' in 1754 to cue intonation",
        "Written accents and inverted marks in Spanish serve purely as decorative page borders with no connection to spoken stress or meaning",
      ],
      correct: 1,
      rubric: {
        what: "explained how a feature of the Spanish writing system developed historically and how the script encodes sounds or meanings",
        notYet:
          "Describes letters only by appearance without connecting a script feature to its historical origin or sound/meaning function.",
        partly:
          "Names one historical origin (such as Roman Latin or medieval ñ) accurately, then links it to sound or intonation encoding after a cue.",
        yes: "Uses concrete examples to connect Spanish script history (Latin spread, ñ, ¿/¡, Indigenous loanwords, or accent stress rules) to how the script encodes sound and meaning.",
      },
    },
  },

  "aivo.world-languages.8.geography-history-shapes": {
    materials:
      "regional physical maps (Andes, Andalusia, Mesoamerica, Caribbean), dated historical source cards, and Geography + History → Cultural Practice flowcharts",
    stimulus:
      "Map + Dated Source Pair — Andean 'Chuño' & Agricultural Terraces (Highlands of Peru & Bolivia):\n• Map Data: Altiplano plateau sits at 3,600–4,100 meters elevation with intense daytime sun and freezing nighttime frosts during June–July.\n• Dated Historical Account (16th-century chronicler & archaeological record): For over 1,500 years — long before Spanish arrival in 1532 — Aymara and Quechua communities carved stone 'andenes' (mountain terraces) and developed 'chuño' by repeatedly freezing potatoes overnight outdoors and drying them under high-altitude sun so food stored safely for years against drought.",
    teach:
      "Cultural foods, architecture, and daily practices never appear out of thin air — they grow at the intersection of geography (climate, elevation, waterways, native crops) and history (trade routes, Indigenous innovation, cultural exchange). Pairing a physical map with a dated source lets you trace those roots directly. On the Andean Altiplano, freezing nights and fierce high-altitude sun shaped how Quechua and Aymara farmers engineered freeze-dried 'chuño' centuries before 1532 so mountain towns stayed resilient through dry seasons.",
    guided: {
      prompt:
        "Use BOTH the Altiplano map data and the historical note to explain how place and time shaped Andean 'chuño'.",
      choices: [
        "Warm tropical shoreline tides helped highland Andean potatoes ripen underwater within ten minutes",
        "European sailing vessels imported electric freezers to Peru in 1532 to dry tropical citrus fruit",
        "Freezing highland nights and bright sun let Aymara and Quechua farmers freeze-dry potatoes for years",
      ],
      correct: 2,
      hint: "Combine the map's elevation/frost-sun cycle with the historical fact of 1,500+ years of Indigenous Andean food preservation.",
    },
    practice: {
      prompt:
        "Now look at historic patios in Córdoba and Seville, southern Spain (Andalusia): hot dry summers regularly exceed 38°C, and from 711 to 1492 Al-Andalus architects blended Roman, Islamic, and Iberian engineering. How did geography and history shape shaded tiled courtyards with central fountains?",
      choices: [
        "Hot dry summers plus Al-Andalus water engineering produced tiled courtyards and fountains that cool homes",
        "Heavy winter blizzards across Seville forced historic architects to cover every neighborhood street in iron roofs",
        "Decorative tiled fountains were invented exclusively in southern Spain after electric air conditioning arrived in 1985",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each culturally attributed product or practice to the geographic and historical forces that shaped it.",
      pairs: [
        ["Andean 'chuño' and stone 'andenes' (Peru/Bolivia)", "High-elevation frost-sun cycle + pre-1532 Indigenous Quechua/Aymara engineering"],
        ["Shaded fountain patios and 'azulejos' (Andalusia, Spain)", "Hot dry Mediterranean summers + Al-Andalus Islamic-Iberian architecture"],
        ["Corn 'nixtamalización' for masa tortillas (Mexico/Central America)", "Native Mesoamerican maize + ancient lime-soaking nutrition chemistry"],
        ["'Mofongo' and coastal fish dishes (Puerto Rico)", "Tropical plantains/seafood + Taíno, West African, and Spanish culinary fusion"],
      ],
    },
    check: {
      prompt:
        "A student explains Mexican mole poblano (a rich sauce uniting native chilies, cacao, and squash seeds with cinnamon, cloves, and sesame brought via Spanish and Pacific Manila Galleon trade) by saying only: 'People in Puebla just happened to like spicy chocolate.' What geographic and historical analysis is missing?",
      choices: [
        "Counting the exact number of carved wooden spoons hung inside a traditional restaurant kitchen in Puebla",
        "Tracing how native Mesoamerican crops met Asian and Mediterranean spices along colonial trade routes",
        "Arguing that native cacao beans and chilies originally grew along snow-covered European mountain ridges",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you analyze why a cultural product or practice exists, run the Map + Timeline Lens. Ask Lens 1 (Map/Geography): What local climate, soil, altitude, sea, or native plants are here? Ask Lens 2 (Timeline/History): Which communities lived here, traded here, or passed down technologies across centuries? Combining one map fact + one dated historical fact gives you an authentic, respectful explanation instead of guesswork.",
    transfer: {
      setting: "in an interdisciplinary history seminar",
      prompt:
        "You study the 'pampas' grasslands of Argentina and Uruguay (vast flat pastures) paired with 16th-century Spanish cattle introduction and 19th-century gaucho ranching culture. Which statement accurately traces geography and history into traditional Argentine 'asado' and leatherwork?",
      choices: [
        "Steep frozen volcanic islands prevented grazing herds and pasture agriculture from reaching Argentina's plains",
        "Communal open-fire asado began in 2010 after urban grocery chains stopped carrying fresh regional vegetables",
        "Vast pampas pastures plus introduced cattle and gaucho ranching shaped communal asado meals and leathercraft",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A map shows Puerto Rico as a tropical Caribbean island along historic Atlantic trade routes, and a historical timeline notes Taíno root-crop farming, West African culinary traditions brought through enslaved people's resilience, and Spanish colonial crops. Which analysis accurately links geography and history to Puerto Rican 'mofongo' (mashed fried green plantains with garlic in a wooden 'pilón')?",
      choices: [
        "Tropical climate grew abundant plantains, while West African mashing traditions, Taíno mortars, and Spanish garlic shaped mofongo",
        "Puerto Rico's cool subarctic winters forced farmers to cultivate green plantains strictly inside heated glass greenhouses built in 1995",
        "Mofongo arrived fully prepared on nineteenth-century Norwegian cargo ships with no connection to Caribbean crops or regional history",
      ],
      correct: 0,
      rubric: {
        what: "analyzed how specific geographic conditions and dated historical developments combined to shape an attributed Spanish-speaking cultural product or practice",
        notYet:
          "Describes a product as random preference without linking it to either geographic conditions or historical context.",
        partly:
          "Cites either a geographic resource or a historical event accurately, then integrates the second factor after consulting the map or timeline.",
        yes: "Synthesizes specific map evidence and dated historical context to explain clearly how place and time shaped a cultural product or practice.",
      },
    },
  },

  "aivo.world-languages.8.narrate-past-story": {
    materials:
      "past-event storyboarding cards, Spanish time-sequence markers (El sábado pasado, Primero, De repente, Mientras tanto, Al final), and multimodal narration supports (voice, AAC, sign, captioned audio)",
    stimulus:
      "Past-Event Storyboard — 'La Lluvia en el Festival de Cometas' (Barrilete Park Outing):\n1. Setting/Start: 'El domingo pasado fui al parque con mi primo Mateo para volar cometas.'\n2. Sequence: 'Primero armamos la cola de papel y el viento sopló muy bien.'\n3. Turning Point: 'De repente aparecieron nubes grises y empezó a llover fuerte.'\n4. Resolution: 'Corrimos bajo el quiosco, compartimos chocolate caliente y al final salió un arcoíris enorme.'",
    teach:
      "Telling a clear story about a past event in Spanish — whether spoken aloud, delivered via AAC sequence, signed with captions, or recorded — depends on linking sentences with time expressions so listeners can follow what happened first, what shifted unexpectedly, and how it ended. Open with a clear past anchor ('El domingo pasado fui...'), step through actions with 'primero' and 'luego', signal a surprise with 'de repente' (suddenly) or 'entonces' (then), and close with 'al final' (in the end).",
    guided: {
      prompt:
        "Look at Frame 3 of the kite-festival storyboard. Which Spanish time expression signals the sudden turning point when the weather changed?",
      choices: [
        "Todos los días",
        "De repente",
        "El año próximo",
      ],
      correct: 1,
      hint: "Look at the opening two words of Frame 3 right before 'aparecieron nubes grises.'",
    },
    practice: {
      prompt:
        "You are telling a short Spanish story about losing your locker key yesterday and finding it in your backpack pocket. Which sequence of connected past sentences keeps the timeline clear for listeners?",
      choices: [
        "Mañana voy a buscar mi llave perdida en la cafetería escolar. Siempre como manzanas rojas en el patio, y mi mochila nueva es azul.",
        "Ayer en la mañana llave casillero salón ciencias oficina mochila bolsillo pequeño encontré busqué primero después final.",
        "Ayer perdí mi llave del casillero. Primero busqué en ciencias, luego pregunté en la oficina, y al final la hallé en mi mochila.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish narrative time expression to the story beat it marks in a past-event talk.",
      pairs: [
        ["El fin de semana pasado fuimos al parque", "Sets the past time anchor"],
        ["Primero armamos la cometa y luego corrimos", "Orders the initial sequence of actions"],
        ["De repente aparecieron nubes oscuras", "Signals an unexpected turning point"],
        ["Al final salió un arcoíris enorme", "Marks the resolution of the story"],
      ],
    },
    check: {
      prompt:
        "A presenter narrates a past trip to a museum like this: 'El museo tiene fósiles. Fuimos en autobús. Almorzamos tacos. Compramos boletos.' Why is it hard for listeners to follow the story, and how should the presenter revise it?",
      choices: [
        "Order the past events chronologically with markers: 'Primero compramos boletos, luego vimos fósiles y al final almorzamos'",
        "Repeat the present-tense opener 'El museo tiene fósiles antiguos' three times at the start, middle, and end of the talk",
        "Remove every conjugated past-tense verb from the speech and list only isolated nouns like 'autobús', 'boletos', and 'tacos'",
      ],
      correct: 0,
    },
    reteach:
      "Rehearse your Spanish past-event talk on a four-finger story arc (spoken, typed into AAC, or signed with visual cue cards): Finger 1 = When & Who ('El sábado pasado fui con...'). Finger 2 = What started ('Primero... y después...'). Finger 3 = What changed ('De repente...'). Finger 4 = How it wrapped up ('Al final...'). Checking all four fingers guarantees your verbs stay in past time and your audience never loses track of the sequence.",
    transfer: {
      setting: "sharing a field-trip recap",
      prompt:
        "Your class returned from a bilingual theater performance of a folk tale, and you share a brief Spanish recap for the school morning announcements. Which connected past-tense narration communicates the sequence cleanly?",
      choices: [
        "El teatro municipal está ubicado en el centro de nuestra ciudad, tiene luces rojas brillantes sobre el escenario y cuenta con muchas sillas cómodas.",
        "El jueves pasado fuimos a una obra bilingüe. Primero conocimos a los actores; luego disfrutamos el cuento con música, y al final hicimos preguntas.",
        "Mañana vamos al teatro municipal con el grupo, ayer comemos palomitas dulces en el pasillo, y todos los martes siempre me gusta leer cuentos cortos.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which connected Spanish mini-talk best narrates a memorable past community volunteer day using clear past verbs and time markers?",
      choices: [
        "El parque comunitario del barrio es muy amplio y bonito, sus árboles altos tienen hojas verdes durante toda la primavera y muchas familias pasean allí.",
        "El sábado pasado hubo parque, árboles grandes, lluvia ligera, botellas de plástico, flores nativas, fruta fresca y muchos amigos del vecindario juntos.",
        "El sábado pasado limpiamos el parque. Primero recogimos botellas; luego plantamos flores nativas; de repente lloviznó, pero al final celebramos con fruta.",
      ],
      correct: 2,
      rubric: {
        what: "narrated a past event in connected Spanish sentences using clear past-time markers and chronological sequence",
        notYet:
          "Lists disconnected nouns or jumps randomly across tenses without marking when key past events occurred.",
        partly:
          "Uses past-time verbs for two events accurately, then adds clear sequence markers (primero, de repente, al final) with cue-card support.",
        yes: "Delivers a cohesive past-event story (via voice, AAC, sign, or captioned recording) linking chronological events smoothly with Spanish time expressions.",
      },
    },
  },

  "aivo.world-languages.8.narrative-time-frames": {
    materials:
      "annotated Spanish short-narrative excerpts, three-color highlighters (blue = past, green = present, amber = future), and story-timeline organizers",
    stimulus:
      "Short Narrative Excerpt — 'La Bicicleta del Abuelo' (Montevideo, Uruguay):\n'Hace diez años, mi abuelo restauró una bicicleta verde en su taller y recorrió toda la rambla junto al río. Hoy esa misma bicicleta cuelga en nuestro garaje mientras yo aprendo a ajustar los frenos con su ayuda. El próximo domingo la estrenaremos juntos en el paseo familiar por el parque.'",
    teach:
      "Even a three-sentence Spanish narrative can weave past background, present action, and future anticipation together. To mark each timeline shift accurately while reading, scan for paired clues: past time markers and verbs ('Hace diez años... restauró... recorrió'), present anchors ('Hoy... cuelga... mientras yo aprendo'), and future signals ('El próximo domingo... estrenaremos'). Mapping each scene relative to the story's 'now' prevents confusion when a narrator flashes back or looks ahead.",
    guided: {
      prompt:
        "Read 'La Bicicleta del Abuelo' from Montevideo. Which scene takes place in the PRESENT time frame of the narrative?",
      choices: [
        "The bike hangs in the garage while the narrator learns to adjust the brakes",
        "The grandfather rode the restored green bike along the riverfront ten years ago",
        "The narrator and grandfather will ride the bike together at Sunday's park outing",
      ],
      correct: 0,
      hint: "Look for the sentence anchored by 'Hoy' with present-tense verbs 'cuelga' and 'aprendo.'",
    },
    practice: {
      prompt:
        "In the third sentence of 'La Bicicleta del Abuelo', which two Spanish cues signal a shift into the FUTURE time frame?",
      choices: [
        "'Hace diez años' and the past verb 'restauró'",
        "'El próximo domingo' and future 'estrenaremos'",
        "'En su taller' and the phrase 'junto al río'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Spanish narrative excerpt line into whether it places a scene before, during, or after the narrator's present moment.",
      pairs: [
        ["Cuando era niña, mi tía vivía cerca de la estación.", "Before the present (past background)"],
        ["En aquel momento sonó la campana y todos salieron.", "Before the present (past event)"],
        ["Ahora escribo estas notas desde la ventana de mi cuarto.", "During the present (current moment)"],
        ["Dentro de dos semanas enviaremos la carta a nuestros primos.", "After the present (future event)"],
      ],
    },
    check: {
      prompt:
        "Read this short Spanish diary entry: 'Anoche terminé de leer la novela histórica que me recomendó Elena. Ahora preparo mi resumen para el club de lectura, y mañana intercambiaré el libro con Samir.' Where does the shift from past to present occur?",
      choices: [
        "Between the time cue 'mañana' and the future verb 'intercambiaré' at the end",
        "Right before 'Anoche terminé de leer la novela histórica' in the first line",
        "At 'Ahora preparo', moving from last night's 'terminé' to current 'preparo'",
      ],
      correct: 2,
    },
    reteach:
      "When reading a multi-time-frame Spanish story, grab three highlighters or digital tags: Blue for Past, Green for Present, Amber for Future. Before translating long sentences, underline ONLY the time phrase and main verb of each clause: 'Hace diez años / restauró' (Blue), 'Hoy / cuelga / aprendo' (Green), 'El próximo domingo / estrenaremos' (Amber). Seeing the color switches makes every timeline jump jump right off the page.",
    transfer: {
      setting: "reading a Spanish youth magazine",
      prompt:
        "A profile of a teen muralist in Pilsen, Chicago reads: 'En 2023 Sofía pintó su primer mural comunitario sobre una pared de ladrillo. Actualmente coordina talleres de dibujo para estudiantes de sexto grado, y el verano que viene diseñará una obra dedicada a las mariposas monarca.' Which timeline accurately orders the article's three frames?",
      choices: [
        "Past (2023): painted brick mural → Present: leads 6th-grade workshops → Future: will design monarch mural",
        "Past: will design a monarch mural → Present: painted a brick wall in 2023 → Future: closes drawing workshops",
        "All three sentences describe completed events from 2023 before Sofia began teaching neighborhood sixth graders",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this Spanish story excerpt: 'El mes pasado nuestra banda escolar grabó una canción tradicional de cumbia. Hoy editamos el audio en el salón de música mientras los profesores escuchan el borrador. El viernes próximo compartiremos la grabación con las familias en el auditorio.' Which explanation accurately marks BOTH timeline shifts?",
      choices: [
        "The entire excerpt stays in future time because the school families will attend the concert next Friday night",
        "The text shifts from past ('grabó') to present ('Hoy editamos') and then to future ('El viernes próximo compartiremos')",
        "The narrative opens in present rehearsal, flashes backward to Friday's concert, and concludes during last month",
      ],
      correct: 1,
      rubric: {
        what: "identified past, present, and future time frames and marked timeline shifts accurately in a short Spanish narrative text",
        notYet:
          "Treats all events in a multi-frame Spanish text as happening at the same time without noticing verb or time-word shifts.",
        partly:
          "Identifies one timeline shift accurately using a time expression, then confirms the remaining shift by checking verb endings.",
        yes: "Accurately maps past, present, and future scenes in a Spanish narrative by citing both time expressions and verb-tense cues.",
      },
    },
  },

  "aivo.world-languages.8.opinion-paragraph-reasons": {
    materials:
      "Spanish opinion-paragraph frames (En mi opinión / Creo que, En primer lugar, Además, En conclusión), reason-linking strips, and rubric self-check cards",
    stimulus:
      "Model Spanish Opinion Paragraph — 'Un Huerto Escolar en Nuestra Secundaria':\n'En mi opinión, nuestra escuela debe crear un huerto comunitario este año. En primer lugar, cultivar verduras y hierbas nos ayuda a aplicar lo que aprendemos en ciencias sobre el suelo y el agua. Además, trabajar juntos al aire libre reduce el estrés y fortalece la colaboración entre grados. En conclusión, un huerto escolar beneficiaría tanto nuestro aprendizaje como el bienestar de toda la comunidad.'",
    teach:
      "A persuasive middle-school Spanish opinion paragraph follows a clear four-part spine so your reader knows exactly where you stand and why. Start with a clear position statement ('En mi opinión...' or 'Creo que...'). Next, introduce Reason 1 with 'En primer lugar...' or 'Primero... porque...'. Follow with a DISTINCT Reason 2 using 'Además...' or 'En segundo lugar...' instead of repeating Reason 1 in different words. Finally, close with a synthesis line ('En conclusión...' or 'Por estas razones...') that leaves your reader with the core takeaway.",
    guided: {
      prompt:
        "Examine the model opinion paragraph about a school garden. Which structural choice makes its two supporting reasons effective?",
      choices: [
        "Both supporting sentences repeat the exact same claim about watering vegetable soil twice in a row",
        "The paragraph hides the writer's actual opinion about a school garden until the very final phrase",
        "Reason 1 links the garden to science learning, while Reason 2 adds distinct wellness and teamwork benefits",
      ],
      correct: 2,
      hint: "Compare the sentence starting with 'En primer lugar' and the sentence starting with 'Además.'",
    },
    practice: {
      prompt:
        "You state the Spanish position: 'Creo que nuestra biblioteca debe abrir los sábados por la mañana.' You already wrote Reason 1: 'En primer lugar, muchos estudiantes necesitan un lugar tranquilo para hacer proyectos.' Which sentence adds a distinct second reason and transition?",
      choices: [
        "Además, las familias ocupadas entre semana podrían visitarla juntas para leer y asistir a talleres.",
        "En primer lugar, el silencio de la biblioteca ayuda a concentrarse muy bien al hacer proyectos largos.",
        "Nuestra biblioteca pública tiene puertas altas de vidrio transparente y una alfombra azul en la entrada.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish opinion-paragraph sentence to the structural component it fulfills.",
      pairs: [
        ["En mi opinión, el otoño es la mejor estación del año.", "Stated position"],
        ["Primero, las temperaturas frescas permiten caminar y practicar deportes cómodamente.", "Supporting reason 1"],
        ["Además, en octubre nuestra comunidad celebra festivales culturales al aire libre.", "Supporting reason 2"],
        ["Por estas razones, el otoño ofrece el mejor equilibrio de clima y convivencia.", "Closing takeaway sentence"],
      ],
    },
    check: {
      prompt:
        "Read this student draft: 'Creo que el ajedrez es un excelente club escolar. Primero, mejora la concentración. Además, te ayuda a concentrarte mucho mejor. Adiós.' What two revisions will bring this draft up to Grade 8 quality?",
      choices: [
        "Remove the opening opinion statement and trim every remaining sentence down to three short Spanish words",
        "Replace the repeated second reason with a new point (like teamwork) and swap 'Adiós' for 'En conclusión...'",
        "Translate 'ajedrez' into three other world languages and erase both Spanish transition markers completely",
      ],
      correct: 1,
    },
    reteach:
      "Build any Spanish opinion paragraph on a four-rung ladder — whether typing, handwriting, or arranging sentence tiles: Rung 1 Claim: 'En mi opinión / Pienso que [position].' Rung 2 Reason A: 'En primer lugar, [distinct reason 1].' Rung 3 Reason B: 'Además, [distinct reason 2 — check it is NOT a twin of Reason A!].' Rung 4 Closing: 'Por eso / En conclusión, [main point to keep].' Climbing all four rungs produces a persuasive, connected paragraph.",
    transfer: {
      setting: "writing a school newspaper letter",
      prompt:
        "For the bilingual student newspaper, you argue that middle-school lunches should include more regional Latin American dishes. You stated your position and cited cultural learning as Reason 1, plus fresh nutritious ingredients as Reason 2. Which closing Spanish sentence best reinforces your takeaway?",
      choices: [
        "Ayer al mediodía comí un sándwich sencillo de queso en casa con mi hermano menor después de caminar.",
        "Muchos ingredientes frescos de temporada crecen en granjas rurales y mercados locales alrededor del mundo.",
        "En conclusión, ofrecer platos regionales nutriría mejor a los alumnos y celebraría nuestra diversidad.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete Spanish opinion paragraph includes a clear stated position, two distinct supporting reasons linked by transitions, and a purposeful closing sentence?",
      choices: [
        "Creo que debemos añadir más estacionamientos de bicicletas. Primero, pedalear reduce el tráfico escolar. Además, fomenta hábitos saludables cada mañana. Por eso, apoyar el ciclismo beneficia nuestro ambiente y salud.",
        "Me gustan mucho las bicicletas rojas y azules. Las bicicletas tienen dos ruedas, frenos seguros y manubrio. Mi vecino tiene una bicicleta nueva en su garaje y pasea los domingos por el parque. Fin.",
        "En mi opinión, las bicicletas escolares son buenas porque son muy buenas para todos, y además porque a los estudiantes les gustan mucho las bicicletas bonitas en la entrada de la escuela todos los días.",
      ],
      correct: 0,
      rubric: {
        what: "structured a Spanish opinion paragraph with a clear stated position, two distinct supporting reasons with transitions, and a closing synthesis sentence",
        notYet:
          "States an opinion without two distinct reasons or stops abruptly without a closing takeaway sentence.",
        partly:
          "States a position and two reasons accurately, then strengthens a repeated reason or adds a concluding Spanish sentence upon review.",
        yes: "Builds a coherent Spanish opinion paragraph linking a clear claim, two distinct transitioned reasons, and an effective concluding line.",
      },
    },
  },

  "aivo.world-languages.8.opinion-talk-reasons": {
    materials:
      "3-card Spanish opinion-talk cues (Postura / Dos Razones / Cierre Memorable), audience-delivery checklists, and multimodal sharing options (voice, AAC, sign, captioned video)",
    stimulus:
      "Short Opinion Talk Script — 'La Mejor Aplicación Educativa para Aprender Idiomas':\n• Recommendation: 'Hoy recomiendo usar un cuaderno digital de audio con tarjetas ilustradas para estudiar español.'\n• Reason 1: 'Mi primera razón es que permite escuchar la pronunciación pausada y repetir sin prisa.'\n• Reason 2: 'Mi segunda razón es que puedes guardar palabras de tu propia vida diaria, no solo listas generales.'\n• Memorable Closing: 'Si quieren practicar español a su propio ritmo cada semana, prueben crear sus propias tarjetas con audio.'",
    teach:
      "Delivering a short Spanish opinion talk — whether recommending the best season, a helpful study app, or a favorite local park — works differently from silent reading because listeners rely on clear spoken signposts. Open by naming your recommendation cleanly ('Hoy recomiendo...'), signpost both supporting reasons clearly ('Mi primera razón es...', 'Mi segunda razón es...'), and wrap up with a memorable closing line inviting your audience to remember or try your choice. Voice, AAC audio, sign with captions, and paced slide narration all shine with clear signposts.",
    guided: {
      prompt:
        "Examine the short Spanish opinion talk recommending illustrated audio flashcards. Why is the closing line effective for an audience?",
      choices: [
        "It shifts abruptly to an unrelated story about repairing flat bicycle tires after school",
        "It echoes the recommendation and gives listeners a practical idea to try at their own pace",
        "It breaks off in the middle of a sentence without restating what study tool the speaker prefers",
      ],
      correct: 1,
      hint: "Read the 'Memorable Closing' bullet and notice how it connects back to the opening recommendation.",
    },
    practice: {
      prompt:
        "You are giving a brief Spanish opinion talk recommending spring ('la primavera') as the best season. After saying 'Recomiendo la primavera como la mejor estación,' which pair of signposted reasons supports your choice clearly?",
      choices: [
        "La primavera es una palabra de nueve letras que aparece justo después del invierno frío en los calendarios escolares de todos los países.",
        "Me gusta dormir bastante tarde los domingos por la mañana y ayer leí una novela emocionante sobre exploradores del espacio exterior.",
        "Primero, el clima templado permite actividades en el parque sin calor extremo; segundo, los jardines florecen con más luz vespertina.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish talk cue card into its exact stage in a short opinion presentation.",
      pairs: [
        ["Hoy quiero recomendar el podcast juvenil 'Radio Ciencia en Español'.", "Opening recommendation"],
        ["Mi primera razón es que los episodios duran solo diez minutos y usan vocabulario claro.", "First supporting reason"],
        ["Mi segunda razón es que incluyen transcripciones escritas para seguir cada palabra.", "Second supporting reason"],
        ["Para descubrir ciencia y practicar español a la vez, escuchen un episodio esta semana.", "Memorable closing line"],
      ],
    },
    check: {
      prompt:
        "During rehearsal, a speaker recommends a drawing app in Spanish, gives two solid reasons, and then stops abruptly by saying 'Ya terminé.' Which closing line turns that abrupt stop into a memorable Spanish ending?",
      choices: [
        "'En resumen, si buscan una app accesible y creativa para sus proyectos, esta es la mejor opción; gracias.'",
        "'Ahora voy a leer en voz alta todas las letras del alfabeto español desde la letra A hasta la letra Z.'",
        "'La verdad no recuerdo exactamente cuál aplicación digital escogí al principio de mi charla de hoy.'",
      ],
      correct: 0,
    },
    reteach:
      "Practice your opinion talk on a four-card stand so your eyes stay relaxed and your message stays crisp in speech, AAC, or sign: Card 1 Pick ('Recomiendo [choice]'). Card 2 Reason 1 ('Primero, porque...'). Card 3 Reason 2 ('Además / Segundo, porque...'). Card 4 Takeaway ('Por eso, recuerden que [choice] ofrece...'). Saying or selecting each signpost lets your audience count both reasons effortlessly.",
    transfer: {
      setting: "at a student tech showcase",
      prompt:
        "At a bilingual club showcase, you recommend an offline bilingual dictionary app for middle-school readers. Which brief Spanish talk connects your pick, two distinct reasons, and a memorable closing line?",
      choices: [
        "Mi teléfono tiene la batería completamente cargada hoy martes por la tarde, y ayer descargué tres juegos nuevos y un reloj con alarma digital para usar después de cenar.",
        "Recomiendo este diccionario bilingüe sin conexión. Primero, funciona sin internet; segundo, da ejemplos en frases completas. Ténganlo a mano para leer en español con confianza.",
        "Los diccionarios impresos de nuestra biblioteca tienen cientos de páginas blancas, letras pequeñas y definiciones largas ordenadas desde la primera página hasta la última.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which short Spanish opinion talk best recommends a favorite community spot (a neighborhood botanical conservatory) with two clear reasons and a closing line listeners will remember?",
      choices: [
        "El invernadero comunitario está cerca de la avenida principal de nuestro barrio. Tiene muchas plantas verdes, ventanas de vidrio grandes y un camino de piedra. Me gusta el invernadero. Gracias por venir hoy.",
        "Yo prefiero la estación del verano sobre el invierno porque hay vacaciones largas en julio, podemos nadar en la piscina pública y comer sandía fría con nuestros primos durante las tardes calurosas de agosto.",
        "Recomiendo el invernadero del barrio. Primero, es gratis para estudiantes y tiene letreros bilingües. Segundo, sus bancos tranquilos son ideales para leer. Cuando busquen inspiración cerca, visítenlo.",
      ],
      correct: 2,
      rubric: {
        what: "delivered or constructed a short Spanish opinion talk with a clear recommendation, two distinct signposted reasons, and a memorable closing line",
        notYet:
          "Names a preference without linking two distinct reasons or drops off without a clear closing takeaway.",
        partly:
          "States a recommendation and two reasons clearly in Spanish, then refines the closing line to reinforce the main point.",
        yes: "Presents a focused Spanish opinion talk (via voice, AAC, sign, or captioned recording) linking a clear pick, two distinct signposted reasons, and an engaging closing line.",
      },
    },
  },

  "aivo.world-languages.8.past-event-narrative": {
    materials:
      "Spanish past-tense verb reference cards (regular preterite -é/-í/-ó/-amos/-ieron, high-frequency irregulars fui/tuve/hice/vi, and background imperfect era/estaba/hacía), draft-checking highlighters",
    stimulus:
      "Model Past-Event Narrative — 'El Concierto en la Plaza de Puebla':\n'El viernes pasado asistí con mi familia a un concierto gratuito en la plaza central. La noche estaba fresca y muchas familias conversaban cerca de la fuente. A las siete subió al escenario una orquesta juvenil y tocó música tradicional de marimba. Nosotros aplaudimos con entusiasmo, tomamos fotos y después comimos esquites calientes antes de regresar a casa.'",
    teach:
      "Writing a strong Spanish paragraph about a past event means keeping your verbs consistently in past time instead of slipping accidentally back into the present tense mid-story. Use preterite forms ('asistí', 'subió', 'tocó', 'aplaudimos', 'comimos') for completed plot actions that move the sequence forward, and imperfect forms ('estaba fresca', 'conversaban') to paint the background scene. Checking every verb ending as you revise keeps the entire paragraph anchored cleanly in past time.",
    guided: {
      prompt:
        "Read the Puebla concert narrative. Which pair of verbs from the paragraph uses preterite past forms to mark completed actions that move the story forward?",
      choices: [
        "'subió' (went onstage) and 'aplaudimos' (we applauded)",
        "'estaba' (was cool) and 'conversaban' (were chatting)",
        "'asisto' (I attend) and 'comemos' (we eat)",
      ],
      correct: 0,
      hint: "Look for the verbs showing single completed actions at 7:00 p.m. and right afterward, rather than ongoing background description.",
    },
    practice: {
      prompt:
        "A classmate drafts a past-event paragraph about yesterday's science museum visit: 'Ayer visité el museo de ciencias con mi equipo. Primero miramos el planetario, luego hago un experimento de imanes y al final regresamos a la escuela.' Which verb slipped out of past time and needs correction?",
      choices: [
        "Change 'visité' (past: I visited) to 'visito' (present)",
        "Change 'hago' (present: I do) to 'hice' (past: I did)",
        "Change 'regresamos' (past) to 'regresaremos' (future)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish past-tense verb phrase to its role in a written past-event narrative.",
      pairs: [
        ["El sábado fui al mercado con mi tío.", "Completed action (irregular preterite)"],
        ["Compramos mangos y preparamos agua fresca.", "Sequence of completed actions (regular preterite)"],
        ["Hacía sol y la plaza estaba llena de música.", "Background setting description (imperfect)"],
        ["De pronto empezó a llover y corrimos al portal.", "Sudden interrupting action (preterite)"],
      ],
    },
    check: {
      prompt:
        "Complete this past-tense narrative sentence cleanly: 'El verano pasado mi familia y yo _____ (viajar) a Oaxaca, _____ (visitar) Monte Albán y _____ (probar) tlayudas por primera vez.' Which set keeps all three verbs accurately in nosotros preterite past time?",
      choices: [
        "viajo / visito / pruebo",
        "viajarán / visitarán / probarán",
        "viajamos / visitamos / probamos",
      ],
      correct: 2,
    },
    reteach:
      "Do a Verb-Check Scan before finishing any Spanish past-event paragraph. Circle EVERY verb in your draft and ask: 'Did this already finish, or was it setting the background?' For 'I' completed actions, look for '-é' (hablé, caminé) or '-í' (comí, escribí) plus key irregulars ('fui, hice, tuve, vi'). For 'he/she/it' completed actions, look for '-ó' or '-ió' ('empezó, subió'). Fixing even one sneaky present-tense verb ('hago' → 'hice') keeps the whole narrative clear.",
    transfer: {
      setting: "writing a bilingual yearbook caption",
      prompt:
        "You are writing a past-tense Spanish paragraph for the school yearbook about last month's multicultural food fair. Which draft keeps every action consistently in accurate past time?",
      choices: [
        "El mes pasado celebramos la feria en el gimnasio. Había banderas de papel; varios alumnos explicaron recetas, probamos arepas y recogimos las mesas.",
        "El mes pasado celebramos la feria en el gimnasio. El salón está decorado con banderas; los alumnos explican recetas, probamos arepas y mañana recogemos las mesas.",
        "El mes pasado celebrar la feria cultural en el gimnasio, decorar el salón con banderas, explicar las recetas familiares y comer empanadas con los estudiantes.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Proofread and select the Spanish narrative paragraph about a past neighborhood soccer match that accurately sustains past-time verb forms and clear sequence throughout.",
      choices: [
        "El sábado pasado jugué un partido amistoso con mis vecinos. La tarde está soleada y la gente anima desde las bancas. Mi hermana mete un gol decisivo y caminamos por jugo fresco.",
        "El sábado pasado jugué fútbol con mis vecinos. La tarde estaba soleada y la gente animaba. En el segundo tiempo mi hermana anotó un gol, celebramos y fuimos por jugo fresco.",
        "El sábado pasado jugaré un partido amistoso con mis vecinos en la cancha. Hará sol, mi hermana anotará un gol decisivo en el segundo tiempo y luego celebraremos tomando jugo fresco.",
      ],
      correct: 1,
      rubric: {
        what: "wrote or selected a cohesive Spanish past-event narrative sustaining accurate past-tense verb forms and clear action shifts",
        notYet:
          "Slips repeatedly into present tense or unconjugated infinitives inside a past-event Spanish paragraph.",
        partly:
          "Uses past-tense verbs accurately in most sentences and corrects one tense slip after running a verb-ending check.",
        yes: "Maintains accurate Spanish preterite and imperfect past forms consistently across a connected multi-sentence narrative.",
      },
    },
  },

  "aivo.world-languages.8.read-handwritten-script": {
    materials:
      "authentic handwritten Spanish chalkboard menus, market price cards, cursive family notes, and common Spanish abbreviation reference cards (c/u, lun. a sáb., h, aprox.)",
    stimulus:
      "Handwritten Neighborhood Bakery Chalkboard & Note (San Juan / Mexico City style):\n• Chalkboard Menu (cursive script): 'Especial de hoy — Empanadas caseras: $2.50 c/u (de queso, espinaca o pollo). Pan recién horneado a las 16:30 h. Cerrado dom.'\n• Handwritten Sticky Note on Kitchen Counter: 'Hijo: Dejé la sopa en la estufa y el pan en la bolsa azul. Vuelvo a las 6:15 p.m. — Mamá'",
    teach:
      "Reading authentic handwritten and chalkboard Spanish unlocks practical everyday details — prices, closing days, pickup times, and family messages. Handwritten Spanish frequently mixes connected cursive strokes with compact real-world abbreviations: 'c/u' ('cada uno' = each), 'lun. a sáb.' (Monday to Saturday), 'dom.' (Sunday), 'h' or 24-hour clock times ('16:30 h' = 4:30 p.m.), and personal shorthand. Anchor yourself first on numbers, currency symbols, dates, and familiar nouns, then use context to decode looped cursive words accurately.",
    guided: {
      prompt:
        "Decode the handwritten bakery chalkboard in the stimulus: 'Empanadas caseras: $2.50 c/u... Pan recién horneado a las 16:30 h. Cerrado dom.' Which practical details are accurate?",
      choices: [
        "Homemade empanadas cost $2.50 for a box of ten, bread is baked at 6:30 a.m., and the shop opens every Sunday",
        "Homemade empanadas are sold exclusively on Sunday afternoons for sixteen dollars and thirty cents per dozen",
        "Homemade empanadas cost $2.50 each ('c/u'), fresh bread is at 4:30 p.m. ('16:30 h'), and it is closed Sundays",
      ],
      correct: 2,
      hint: "Decode the three practical abbreviations: 'c/u' = cada uno (each), '16:30 h' = 4:30 p.m., and 'dom.' = domingo.",
    },
    practice: {
      prompt:
        "Check the handwritten sticky note left on the kitchen counter: 'Dejé la sopa en la estufa y el pan en la bolsa azul. Vuelvo a las 6:15 p.m.' Where is the bread, and when will Mom return?",
      choices: [
        "The bread is in the blue bag and Mom will return at 6:15 p.m.",
        "The bread is on the stove and Mom left at 6:15 a.m.",
        "The soup is in a blue backpack and Mom is at the library all week",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each common handwritten Spanish sign or note abbreviation to its practical meaning.",
      pairs: [
        ["$3.00 c/u", "Three dollars each (cada uno)"],
        ["Abierto lun. a vie., 9:00–17:00 h", "Open Monday through Friday, 9:00 a.m. to 5:00 p.m."],
        ["Av. Juárez #42, Piso 2", "Juárez Avenue #42, 2nd Floor"],
        ["Favor de tocar el timbre", "Please ring the bell"],
      ],
    },
    check: {
      prompt:
        "A handwritten florist sign in Bogotá reads: 'Ramos frescos — $15.000 pesos. ¡Pregunta por flores de temporada! Tel. 555-0194.' A student misreads 'Ramos' because the cursive capital 'R' looks fancy. How can context confirm the practical message?",
      choices: [
        "Assume 'Ramos' must mean hot roast coffee because handwritten signs rarely match the storefront outside",
        "Pair the florist shop and 'flores de temporada' with the price to confirm 'Ramos' means fresh bouquets",
        "Skip every cursive word on the sign completely and record only the local telephone number digits",
      ],
      correct: 1,
    },
    reteach:
      "When reading a handwritten Spanish note, chalkboard, or market tag, do not get stuck on a single fancy loop. Run the Practical Detail Pass: 1. Grab the concrete anchors — numbers, prices ($ / €), 24-hour clock times (subtract 12 after 12:59, so 16:30 h = 4:30 p.m.), and days ('lun., mar., mié., jue., vie., sáb., dom.'). 2. Check abbreviations ('c/u' = each, 'tel.' = phone, 'av.' = avenue). 3. Match cursive verbs and nouns to the physical setting (kitchen, bakery, market, doorway).",
    transfer: {
      setting: "at an outdoor farmers market",
      prompt:
        "A handwritten cardboard price tag tucked into a basket of avocados at a neighborhood market reads: 'Aguacate Hass maduro — 3 x $5.00 (o $2.00 c/u). ¡Listos para hoy!' Which buying decision matches the handwritten sign accurately?",
      choices: [
        "Each single Hass avocado costs five dollars today and will need another full week to ripen on the counter",
        "Three firm unripe avocados cost two dollars in total and must be stored untouched until next Monday morning",
        "Three ripe avocados cost $5.00 total (saving $1.00 over $2.00 each) and are ready to eat today",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this handwritten doorway note at a community clinic in Madrid: 'Aviso: Hoy miércoles la consulta cierra a las 14:00 h por reunión médica. Reabrimos mañana jue. a las 8:30 h. Urgencias: Centro Salud Norte, C/ Mayor 18.' Which summary extracts all practical details accurately?",
      choices: [
        "Wednesday the clinic closes at 2:00 p.m. for a meeting, reopens Thursday at 8:30 a.m., and urgent care is at Calle Mayor 18",
        "The clinic remains open until 8:30 p.m. on Wednesday evening and relocated permanently to a new neighborhood south of Madrid",
        "Medical appointments cost fourteen euros every Thursday morning and require calling Calle Mayor 18 before 2:00 a.m. in advance",
      ],
      correct: 0,
      rubric: {
        what: "extracted accurate practical details (prices, hours, locations, abbreviations) from authentic handwritten or stylized Spanish signs and notes",
        notYet:
          "Misinterprets handwritten abbreviations, 24-hour times, or core cursive nouns without using context to verify the practical message.",
        partly:
          "Decodes prices or main nouns accurately from a handwritten sign, then resolves an abbreviation or 24-hour time with a quick check.",
        yes: "Accurately reads handwritten and stylized Spanish signs, menus, and notes by combining letter recognition, common abbreviations, and setting context.",
      },
    },
  },

  "aivo.world-languages.8.set-proficiency-goal": {
    materials:
      "Spanish work-sample portfolio folders, learning-strategy evaluation charts, and checkable personal goal templates (My Evidence / Chosen Strategy / How I Will Check Progress)",
    stimulus:
      "Student Work-Sample Portfolio Snapshot — Devon (8th Grade Spanish):\n• Recent Listening Check: Understood main topics in two short podcasts when captions were toggled on, but missed several past-tense verb endings without replay.\n• Recent Writing Sample: Used strong transition words and clear vocabulary, yet missed written accents on past-tense verbs ('visite', 'comi').\n• Strategy Trial Notes: Highlighting verb endings during a 2-minute replay helped Devon catch 4 out of 5 past verbs; cramming 40 isolated flashcards the night before did not transfer into reading.",
    teach:
      "Becoming an independent Spanish learner means looking honestly at your own work samples to discover which study strategies actually help you grow — and then setting a specific, checkable personal communication goal. Rather than vague wishes like 'be better at Spanish' (and without relying on any formal outside test label), connect three pieces: 1. Evidence from your work (what is strong + what needs focus), 2. A proven strategy that fits your learning style (captioned audio replay, color-coding verb endings, AAC/word-tile sentence building, or bilingual journaling), and 3. A concrete way to check your progress after two weeks.",
    guided: {
      prompt:
        "Review Devon's portfolio snapshot. Based on Devon's own strategy trial notes, which study method and personal goal fit the evidence best?",
      choices: [
        "Cramming 100 isolated vocabulary flashcards once a month without listening to any real sentences",
        "Using two-pass captioned replays and a past-accent checklist across three clips and drafts in two weeks",
        "Stopping all Spanish audio listening completely because captions were helpful during one past check",
      ],
      correct: 1,
      hint: "Look closely at what actually worked in Devon's Strategy Trial Notes versus what did not transfer.",
    },
    practice: {
      prompt:
        "Compare these three personal Spanish learning goals written by 8th graders. Which one is specific, realistic, and clearly checkable from class work?",
      choices: [
        "I want to memorize every Spanish word in an entire dictionary by Friday afternoon without taking notes or reviewing drafts.",
        "I plan to think positively about Spanish more often during lunch period and hope my paragraphs feel smoother later this year.",
        "Over three weeks, I will draft five weekend-plan sentences weekly using connectors and check if a partner understands each one.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish learning challenge spotted in student work to the targeted practice strategy that directly addresses it.",
      pairs: [
        ["Missing past-tense accents like 'hablé' and 'comí' in drafts", "Run a dedicated final pass highlighting preterite verb endings before turning in work"],
        ["Losing track of spoken Spanish audio after the first sentence", "Listen once for main topic with captions, then replay once to log two key details"],
        ["Relying only on memorized greetings during partner chats", "Keep a 4-starter sentence-builder card (or AAC core board) to add one original follow-up question"],
        ["Forgetting newly read Spanish vocabulary from stories", "Group new words into root families (mar/marinera/marea) with one personal example sentence"],
      ],
    },
    check: {
      prompt:
        "A student tries recording short voice or AAC reflections in Spanish twice a week and notices that reviewing their own transcript helps them fix gender agreement ('la plaza luminosa'). What does evaluating this strategy show?",
      choices: [
        "Reviewing transcripts gives concrete feedback that strengthens accuracy, so it belongs in their plan",
        "Self-reviewing personal transcripts wastes study time because learners should never edit their own work",
        "Completing one helpful study week automatically qualifies a student for an official outside certificate",
      ],
      correct: 0,
    },
    reteach:
      "Build a checkable Spanish growth plan with our Evidence → Method → Check card: 1. Evidence: Open two recent pieces of your own work and spot one strength plus one target area (for example, strong reading comprehension, need steadier 'tú/usted' shifts). 2. Method: Choose ONE practice habit you actually enjoy and can sustain (captioned video clips, root-family cards, sentence-tile rehearsals, or pen-pal drafts). 3. Check: Decide in advance how you will verify progress in two weeks (such as comparing your Day 1 draft against your Day 14 draft).",
    transfer: {
      setting: "preparing for a student-led conference",
      prompt:
        "For an 8th-grade family conference, you share your Spanish portfolio showing strong comprehension of short articles but hesitancy when shifting between casual 'tú' and formal 'usted' requests. Which plan clearly shows strategy evaluation and a checkable personal goal?",
      choices: [
        "Tell families that Spanish formality stays identical across every setting and skip practicing adult requests completely",
        "Note color-coded tú/usted role-play cards beat silent cramming, and set a two-week goal to draft six request pairs",
        "Promise families to memorize an entire bilingual pocket dictionary cover to cover before the end of the evening",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Looking at work samples showing accurate vocabulary but repetitive sentence starters in Spanish paragraphs, which personal learning plan best evaluates a strategy and defines how to check progress?",
      choices: [
        "Evidence: my paragraphs use several Spanish nouns; Strategy: stop writing paragraphs and read comic covers only; Check: count how many posters hang on the classroom wall.",
        "Evidence: writing takes effort; Strategy: draft paragraphs without planning or highlighting openers; Check: hope future paragraphs sound slightly different by semester's end.",
        "Evidence: two drafts repeated 'Hay' four times; Strategy: use a four-angle starter bank since highlighting worked; Check: verify four distinct openers in my next three drafts.",
      ],
      correct: 2,
      rubric: {
        what: "evaluated personal Spanish learning strategies using work-sample evidence and set a specific, checkable personal communication goal",
        notYet:
          "Sets a vague or uncheckable goal without examining personal work samples or evaluating which practice method works best.",
        partly:
          "Identifies a target area from work samples and names a helpful study method, then adds a concrete way to verify progress after a cue.",
        yes: "Uses specific work-sample evidence to evaluate study strategies and formulates a realistic, checkable personal Spanish learning goal.",
      },
    },
  },

  "aivo.world-languages.8.summarize-article-points": {
    materials:
      "short authentic Spanish youth-news articles, Main-Point + Strongest-Details organizer strips, and own-words recap checklists",
    stimulus:
      "Short Spanish Article — 'Bibliotecas Ambulantes en Barrios de Medellín' (Adapted Youth News):\n'Desde hace cinco años, un grupo de jóvenes voluntarios recorre parques y plazas de Medellín con bicicletas adaptadas que cargan más de doscientos libros ilustrados y novelas juveniles. Cada sábado instalan alfombras bajo los árboles para que niñas, niños y adolescentes lean en grupo o lleven un libro prestado a casa sin costo. Según los organizadores, el proyecto busca acercar la lectura a barrios que quedan lejos de las bibliotecas centrales y fomentar clubes vecinales de escritura.'",
    teach:
      "Summarizing a straightforward Spanish article means building a compact recap in your own words — capturing the central point plus its strongest supporting details while leaving out minor filler. Start by identifying Who + What + Where ('Youth volunteers in Medellín run free bicycle libraries in neighborhood parks'). Next, select the two or three highest-value supporting facts (over 200 books carried on adapted bikes, Saturday group reading and free borrowing, goal of reaching neighborhoods far from central libraries). Avoid copying one isolated detail or changing the article's real meaning.",
    guided: {
      prompt:
        "Read the youth-news article about Medellín's bicycle libraries. Which compact recap puts the main point and strongest details into clear own words?",
      choices: [
        "Youth volunteers in Medellín bring adapted bike libraries with 200+ books to parks on Saturdays for free reading and borrowing.",
        "Medellín teenagers repair broken bicycle chains under shady park trees and charge visiting families to rent woven carpets every Monday.",
        "A five-year-old student rode an adapted bicycle across central Colombia delivering two writing notebooks to neighborhood public schools.",
      ],
      correct: 0,
      hint: "Verify that the summary includes the core program (youth bike libraries in Medellín), what happens on Saturdays (free reading/borrowing), and why (reaching distant neighborhoods).",
    },
    practice: {
      prompt:
        "Why is the sentence 'Volunteers set out rugs under trees' NOT an adequate summary of the Medellín article on its own?",
      choices: [
        "Because outdoor rugs and park trees are never mentioned anywhere inside the Spanish news article",
        "Because it names one narrow detail while omitting the core point (free bike libraries expanding reading access)",
        "Because accurate summaries of Spanish youth articles must always be longer than the original printed text",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each note from a Spanish environmental article into whether it belongs in a compact summary or is a minor detail to leave out.",
      pairs: [
        ["Coastal schools in Costa Rica restore mangroves to protect shorelines from erosion.", "Core main point (include)"],
        ["Students collect native seeds and track seedling growth with local biologists.", "Strongest supporting detail (include)"],
        ["One student wore bright orange sneakers during the photo shoot.", "Minor detail (leave out)"],
        ["The bus parked beside a blue fence near the entrance gate.", "Minor detail (leave out)"],
      ],
    },
    check: {
      prompt:
        "Read this short Spanish article from Spain: 'En Valencia, varias escuelas secundarias han instalado techos verdes con plantas mediterráneas resistentes a la sequía. Estos jardines reducen la temperatura de las aulas durante el verano y sirven como laboratorios vivos para estudiar insectos polinizadores.' Which option accurately recaps the main points without distorting them?",
      choices: [
        "Middle schools across Valencia canceled all summer classes because drought-resistant vines grew indoors across hallways.",
        "Pollinating insects constructed green rooftop gardens across southern Spain to store drinking water during dry winters.",
        "Valencia middle schools built drought-tolerant green roofs that cool classrooms and serve as living pollinator labs.",
      ],
      correct: 2,
    },
    reteach:
      "Use the 3-Sentence Filter to compress any straightforward Spanish article cleanly: Sentence 1 (Main Point) = Who is doing what, and where? Sentence 2 (How/Key Details) = Pick the two strongest concrete facts or examples. Sentence 3 (Purpose/Impact) = Why does it matter according to the text? Test your recap by asking: 'Could a classmate who never read the Spanish article understand the whole point from my three lines?'",
    transfer: {
      setting: "briefing a social-studies group",
      prompt:
        "You read a short Spanish news piece from Mexico City: 'Un taller comunitario en Coyoacán enseña a adolescentes a reparar aparatos electrónicos viejos como radios y teclados. El objetivo es reducir la basura electrónica y desarrollar habilidades técnicas útiles para el futuro.' Which compact recap briefs your group accurately?",
      choices: [
        "A Coyoacán workshop teaches teens to fix old radios and keyboards, cutting e-waste while building technical skills.",
        "Adolescents in Coyoacán discard broken computer keyboards every Saturday to clear storage rooms for local radio stations.",
        "Damaged household electronics cannot be repaired anywhere in Mexico City without purchasing industrial factory machines.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this authentic-style Spanish article from Peru: 'En Cusco, jóvenes guías bilingües ofrecen recorridos a pie en quechua y español para estudiantes locales y visitantes. Durante el paseo explican el significado de los muros incas y comparten historias de los barrios tradicionales. Los participantes afirman que el proyecto fortalece el orgullo por las lenguas originarias.' Which compact summary captures the main point and strongest details in own words?",
      choices: [
        "Visiting students in Cusco reconstruct stone Inca walls each afternoon after completing their written Spanish homework assignments.",
        "Bilingual youth guides in Cusco lead Quechua-Spanish walks sharing Inca history and neighborhood stories to strengthen language pride.",
        "A historical museum in central Cusco closed all walking tours outdoors so bilingual guides could study foreign city maps indoors.",
      ],
      correct: 1,
      rubric: {
        what: "summarized the main point and strongest supporting details of a straightforward Spanish article concisely in own words",
        notYet:
          "Pulls one minor detail out of context or alters the core facts reported in the Spanish article.",
        partly:
          "States the general topic of the Spanish article accurately, then trims minor filler and adds the strongest supporting detail on review.",
        yes: "Produces a compact, accurate own-words recap capturing the Spanish article's central message, strongest details, and purpose.",
      },
    },
  },

  "aivo.world-languages.8.summarize-podcast-segment": {
    materials:
      "captioned Spanish podcast/video transcripts, 3-box Listening Recap organizers (Opening Topic / Key Sequence of Points / Closing Takeaway), and replay/pause audio controls",
    stimulus:
      "Podcast Segment Transcript — 'Planeta Joven' (Episode: 'Música con Instrumentos Reciclados', Paraguay & Latin America):\n'Bienvenidos a Planeta Joven. Hoy hablamos de la Orquesta de Instrumentos Reciclados de Cateura, en Paraguay. Primero, el lutier Favio Chávez y familias de la comunidad construyeron violines, violonchelos y flautas usando latas de aceite, madera recuperada y tenedores. Segundo, los jóvenes aprendieron a ensayar en equipo y transformaron desechos locales en conciertos comunitarios. Finalmente, su música viajó a escenarios internacionales para recordar que la creatividad y la educación abren oportunidades reales.'",
    teach:
      "Giving a listener the main points of a Spanish podcast or video segment requires keeping the speaker's core ideas in logical order rather than jumbling random phrases together. Listen for structural signposts hosts naturally use — 'Hoy hablamos de...' (topic intro), 'Primero...' / 'Segundo...' (ordered key points), and 'Finalmente...' (closing message). Using pause, replay, or captions to jot one short anchor note per signpost lets you deliver a crisp, accurate recap someone who missed the clip can follow immediately.",
    guided: {
      prompt:
        "Listen to the 'Planeta Joven' segment about Paraguay's Recycled Orchestra of Cateura. Which recap keeps the host's three main points in accurate order?",
      choices: [
        "First the youth orchestra performed overseas, next members discarded wooden instruments in Cateura, and finally the luthier moved his studio to Spain.",
        "The podcast compares retail prices of metal forks, oil cans, and salvaged pine boards sold across grocery shops and hardware markets in Paraguay.",
        "First, residents built instruments from recovered items; next, youth rehearsed for local concerts; finally, global tours showed how creativity opens doors.",
      ],
      correct: 2,
      hint: "Follow the host's three sequence markers in the transcript: 'Primero...', 'Segundo...', and 'Finalmente...'",
    },
    practice: {
      prompt:
        "What is the closing takeaway the host shares at the end of the 'Planeta Joven' podcast segment?",
      choices: [
        "Creativity and education can turn local challenges into real opportunities",
        "Recycled tin cans always sound louder than wooden grand pianos",
        "Youth musicians should only rehearse alone without community support",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each spoken signpost heard in a Spanish podcast or video clip to how it helps you organize a summary.",
      pairs: [
        ["'Hoy conversamos sobre...'", "Signals the main subject of the segment"],
        ["'En primer lugar...' / 'Primero...'", "Marks the first key point in sequence"],
        ["'Otro dato clave es...' / 'Segundo...'", "Introduces the next core idea to include"],
        ["'Para cerrar, recordemos que...'", "Flags the host's concluding takeaway"],
      ],
    },
    check: {
      prompt:
        "A classmate listens to a 90-second Spanish video clip explaining how Mexico's monarch butterfly sanctuaries work (1. butterflies migrate thousands of kilometers south in autumn, 2. they cluster on oyamel fir trees in Michoacán mountains for warmth, 3. local communities guide visitors quietly to protect the forest). Their recap mentions only 'The trees are tall.' What should they fix?",
      choices: [
        "Swap 'tall' for 'very green' and stop the summary after four words so listeners stay curious about Michoacán",
        "Present the three core points in order: autumn migration, Michoacán oyamel shelter, and quiet community-guided tours",
        "Add dramatic details about migrating ocean whales that never appeared anywhere inside the Spanish video segment",
      ],
      correct: 1,
    },
    reteach:
      "When recapping a Spanish podcast or video segment, divide your listening into three calm passes (or follow along with captions). Pass 1: Catch the headline after 'Hoy hablamos de...'. Pass 2: Mark the middle beats whenever you hear 'primero', 'luego', 'segundo', or 'además'. Pass 3: Catch the takeaway at 'finalmente' or 'en resumen'. Reading back those three ordered lines gives any listener a clear, dependable recap via voice, AAC, typing, or sign.",
    transfer: {
      setting: "updating an absent classmate",
      prompt:
        "Your partner missed a short Spanish science video from Chile on dark-sky astronomy: (1) High dry air in northern Chile creates exceptionally clear night skies; (2) Scientists and students observe distant galaxies at observatories like Cerro Tololo; (3) Nearby towns use shielded downward streetlights to protect dark skies. Which ordered recap best briefs your partner?",
      choices: [
        "First, northern Chilean towns shut off all household electricity permanently; second, students camped outdoors; third, heavy coastal rain closed telescopes.",
        "The video focused on winter storms blocking telescopes across southern Chilean cities while explaining how tourists buy handheld flashlights at observatories.",
        "First, dry high air yields clear skies; second, Cerro Tololo researchers study galaxies; third, nearby towns shield streetlights to limit light pollution.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Listen to this Spanish youth-podcast clip from Puerto Rico: 'En este episodio exploramos las bahías bioluminiscentes de Vieques. Primero, millones de microorganismos llamados dinoflagelados brillan con luz azul cuando el agua se mueve de noche. Luego, los guías explican que usar bloqueador químico o motores fuertes daña el equilibrio del agua. Por último, los visitantes recorren la bahía en kayaks silenciosos para admirar el fenómeno sin alterarlo.' Which summary gives a listener the clip's main points in order?",
      choices: [
        "First, Vieques dinoflagellates glow blue in moving night water; next, guides warn chemicals and motors harm the bay; finally, visitors use quiet kayaks.",
        "First, local kayakers paint wooden boats bright blue; next, tourists race motorboats across the bay at noon; finally, Vieques closes its beaches for winter.",
        "First, the podcast introduces an island lighthouse; next, hosts share a coastal dinner recipe; finally, guides explain how afternoon tides push coral shells ashore.",
      ],
      correct: 0,
      rubric: {
        what: "summarized the main points of a short Spanish podcast or video segment accurately and in logical order",
        notYet:
          "Repeats an isolated word or scrambles the segment's sequence so a listener misses the core points.",
        partly:
          "Identifies the topic and one key idea from the clip accurately, then sequences the remaining main points after replaying with captions.",
        yes: "Delivers a concise, ordered recap of a Spanish audio/video segment capturing its opening subject, key middle points, and closing takeaway.",
      },
    },
  },

  "aivo.world-languages.8.travel-roleplay-sentences": {
    materials:
      "Spanish travel-booking role-play kits (train/bus tickets, museum passes, café menus), complete-sentence question & confirmation frames, and AAC/switch travel communication boards",
    stimulus:
      "Train Ticket Counter Role-Play — Estación de Chamartín (Madrid → Toledo, Spain):\n• Viajero: 'Buenos días. Quisiera comprar dos billetes de ida y vuelta para Toledo en el tren de las diez y media, por favor.'\n• Agente: 'Con mucho gusto. El tren sale de la vía 4 a las 10:30 y regresa a las 18:15. Son veintiocho euros en total.'\n• Viajero: 'Perfecto. ¿Los asientos están incluidos y puedo pagar con tarjeta?'\n• Agente: 'Sí, asientos 12A y 12B en el coche 3, y aceptamos tarjeta. Aquí tiene sus billetes.'\n• Viajero: 'Déjeme confirmar: vía 4, coche 3, regreso a las 18:15. ¡Muchas gracias!'",
    teach:
      "Handling a travel role-play in Spanish — buying a train or museum ticket, or ordering a full meal — goes beyond pointing and naming one word. Using complete sentences ('Quisiera comprar dos billetes de ida y vuelta...', '¿A qué hora sale el autobús?', '¿El menú incluye bebida?') gets you exact answers and prevents costly mix-ups. Always close a booking or order by confirming the key details back ('Entonces salimos por la vía 4 a las 10:30, ¿verdad?') via speech, AAC, sign, or typed screen so you know exactly what you will receive.",
    guided: {
      prompt:
        "Look at the Madrid-to-Toledo ticket dialogue. Which complete Spanish sentence does the traveler use to verify both seat assignment and payment method?",
      choices: [
        "¿Dónde vive el conductor del tren rojo?",
        "¿Los asientos están incluidos y puedo pagar con tarjeta?",
        "Toledo es una ciudad histórica con puentes de piedra.",
      ],
      correct: 1,
      hint: "Find the traveler's second turn right after the agent announces the 28-euro total.",
    },
    practice: {
      prompt:
        "At a family restaurant in Quito, Ecuador, you want to order vegetable locro soup without cheese and ask whether the lunch set ('el almuerzo del día') includes fresh juice. Which complete Spanish response handles both parts politely?",
      choices: [
        "Buenas tardes. Sopa locro verduras sin queso ahora, jugo natural incluido hoy, almuerzo del día mesa dos.",
        "Buenas tardes. Disculpe, ¿cuánto cuesta un boleto de autobús de ida y vuelta hacia el museo central hoy?",
        "Buenas tardes. Quisiera pedir sopa locro de verduras sin queso, por favor; ¿el almuerzo incluye jugo natural?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each complete Spanish travel sentence to its communicative job in a ticket or meal role-play.",
      pairs: [
        ["Quisiera dos boletos de ida y vuelta para Oaxaca.", "Requesting the ticket type and destination"],
        ["¿Desde qué andén sale el autobús de las once?", "Asking for departure logistics"],
        ["¿Este plato contiene nueces porque tengo alergia?", "Checking meal ingredients for safety"],
        ["Solo para confirmar: salida a las 11:00 desde el andén 6, ¿correcto?", "Verifying final booking details"],
      ],
    },
    check: {
      prompt:
        "A traveler buying a museum ticket in Mexico City asks: '¿Incluye la audioguía en español?' and hears 'Sí, con su boleto de estudiante cuesta cuarenta pesos y recoge la audioguía en el mostrador izquierdo.' Which complete Spanish follow-up confirms what they will receive and closes politely?",
      choices: [
        "Excelente, llevo un boleto de estudiante por cuarenta pesos y recojo la audioguía a la izquierda. ¡Gracias!",
        "Audioguía en español mostrador izquierdo cuarenta pesos boleto de estudiante museo abierto hoy martes.",
        "No entiendo cómo funcionan los museos grandes en esta avenida, así que me voy ahora mismo sin boleto.",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-Sentence Travel Shield whenever ordering food or booking tickets in Spanish (spoken, AAC-selected, typed, or tiled): Sentence 1 Ask/Order Completely: 'Quisiera [item/ticket] para [destination/time], por favor.' Sentence 2 Check One Detail: '¿Incluye [seat/drink/return]?' or '¿A qué hora sale / cuánto es el total?' Sentence 3 Echo & Confirm: 'Entonces [detail 1] y [detail 2], ¿correcto? Muchas gracias.' Confirming back catches any misunderstanding before you leave the counter.",
    transfer: {
      setting: "booking a ferry excursion",
      prompt:
        "At a ferry booth in Fajardo, Puerto Rico, you need three round-trip tickets to Culebra for the 9:00 a.m. departure, want to check when the return boat leaves, and want to verify the total price. Which complete Spanish turn covers all three needs?",
      choices: [
        "Buenos días. Tres barcos Culebra nueve de la mañana ida y vuelta dinero total ferry puerto hoy, por favor.",
        "Buenos días. Quisiera tres boletos de ida y vuelta a Culebra a las nueve; ¿cuándo regresa y cuál es el total?",
        "Buenos días. Me encanta nadar en las playas cálidas del océano Atlántico durante todas mis vacaciones escolares.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which complete Spanish travel dialogue demonstrates asking and answering in full sentences to order a meal, check an allergy or side detail, and confirm the final order politely?",
      choices: [
        "Cliente: 'Buenas tardes. Arroz frijoles plátano hoy.' / Mesero: 'Sí, menú del día listo en diez minutos.' / Cliente: 'Ensalada agua sin mariscos plato gracias adiós.'",
        "Cliente: 'Buenas tardes, ¿desde qué vía sale el tren rápido a Sevilla?' / Mesero: 'Aquí tiene nuestra carta de postres.' / Cliente: 'Perfecto, entonces quiero tres boletos de tren.'",
        "Cliente: 'Quisiera arroz con frijoles y plátano; ¿viene sin mariscos?' / Mesero: 'Sí, sin mariscos y con ensalada.' / Cliente: 'Confirmo ese plato y un vaso de agua. ¡Gracias!'",
      ],
      correct: 2,
      rubric: {
        what: "completed a Spanish travel role-play (ticket booking or meal order) using complete sentences to request, ask clarifying questions, and confirm received details",
        notYet:
          "Relies only on single-word fragments without forming complete Spanish questions or confirming booking/order details.",
        partly:
          "Uses a complete Spanish sentence to place an order or ticket request, then adds a follow-up question or confirmation check when prompted.",
        yes: "Uses clear, polite complete Spanish sentences (via voice, AAC, sign, or typing) to arrange a ticket or meal, check practical details, and verify final confirmation.",
      },
    },
  },
};
