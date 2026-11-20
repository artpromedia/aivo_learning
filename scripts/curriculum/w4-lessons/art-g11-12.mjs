/**
 * Wave 4 bespoke skill-lesson source for shard `art-g11-12` (31 Grades 11–12
 * NCAS Visual Arts skills: 16 Grade 11 + 15 Grade 12).
 *
 * Compiled by `scripts/curriculum/k12-9-wave4-lesson-packs.mjs` into:
 *   - `creative-arts-g11-lessons-fall-2026.ts` (16 Grade 11 skills)
 *   - `creative-arts-g12-lessons-fall-2026.ts` (15 Grade 12 skills)
 */

export const lessons = {
  // =========================================================================
  // GRADE 11 (16 skills)
  // =========================================================================

  "aivo.art.11.analyze-with-sources": {
    materials:
      "reproductions of historical artworks, printed primary-source dossier packet (archival letters, period reviews, exhibition checklists), dual-column evidence-versus-claim organizer, and archival citation style sheet",
    stimulus:
      "Archival Dossier — Jacob Lawrence, The Migration Series (1940–1941, sixty tempera panels on gessoed hardboard). Source A (1940 Library Research Log): Notes compiled by Lawrence at the 135th Street Branch of the New York Public Library tracking census shifts, railroad fares, and southern agricultural crises. Source B (1941 Downtown Gallery Exhibition Notice): Announces the debut of all sixty numbered panels with paired narrative captions authored by the artist. Source C (1941 Period Press Review): Praises the unified flat color planes while noting that several white critics initially treated the series as folk illustration rather than modernist history painting.",
    teach:
      "Art-historical analysis gains rigor when a writer anchors claims in primary sources created during the artwork's own moment—such as studio correspondence, exhibition checklists, contract ledgers, artist notebooks, and contemporaneous reviews. Yet primary sources are testimony from specific viewpoints, not neutral transcripts of absolute truth. A strong contextual essay explicitly separates what a document records (a patron's payment terms, a critic's 1941 phrasing, or an artist's research notes) from the writer's own interpretive argument built by corroborating text against visual evidence inside the artwork. Attributing every quotation or paraphrase accurately also honors scholarly ethics and lets readers verify how your conclusion follows from the archive.",
    guided: {
      prompt:
        "Using the archival dossier on Jacob Lawrence's Migration Series, which sentence cleanly separates primary-source testimony from your own art-historical interpretation?",
      choices: [
        "The 1941 gallery notice confirms Lawrence paired all sixty numbered panels with his own captions, suggesting he designed image and text to operate as one continuous documentary sequence.",
        "Every 1941 newspaper critic immediately understood that Lawrence's flat tempera planes rejected folk traditions in favor of pure abstract geometry.",
        "Because Lawrence took notes at the 135th Street Library, his sixty panels prove beyond dispute how every southern migrant felt during the relocation.",
      ],
      correct: 0,
      hint: "Look for the statement that cites what a dated source directly records first, then signals an analytical inference drawn from that fact.",
    },
    practice: {
      prompt:
        "While researching an eighteenth-century court portrait, a student reads a patron's heated letter demanding the painter enlarge a gold brocade cloak and soften the sitter's jaw. How should the essay integrate this letter alongside direct observation of the canvas?",
      choices: [
        "Treat the patron's letter as conclusive proof that the painter lacked technical skill to render lifelike anatomy without outside direction.",
        "Quote the patron's specific request as evidence of commissioning pressure, then inspect the brushwork and proportions to evaluate how far the painter complied.",
        "Omit the letter from the analysis because private business disputes distract from purely formal readings of composition and pigment.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each excerpt from an eleventh-grade art history draft as either primary-source testimony or the writer's contextual interpretation.",
      pairs: [
        [
          "An 1886 exhibition catalog entry listing the painting under the title Study in Wet Asphalt at 400 francs",
          "Primary-source testimony",
        ],
        [
          "The argument that the painter's low-angle street crop dramatized urban alienation for bourgeois gallerygoers",
          "Contextual interpretation",
        ],
        [
          "A studio ledger page recording three purchases of synthetic ultramarine and lead white in October 1885",
          "Primary-source testimony",
        ],
        [
          "The claim that contrasting contemporary reviews expose a generational split over visible palette-knife brushwork",
          "Contextual interpretation",
        ],
      ],
    },
    check: {
      prompt:
        "Two 1933 newspaper reviews of the same public mural disagree sharply: one condemns its factory imagery as political propaganda, while another praises its celebration of industrial craft. What does cross-checking both reviews allow an analyst to establish?",
      choices: [
        "Which single reviewer possessed the objectively correct aesthetic judgment about the mural's lasting quality.",
        "That written press accounts from the 1930s are too contradictory to cite inside a serious visual analysis.",
        "How competing civic audiences projected opposing political expectations onto the same painted imagery at its unveiling.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a primary source as a witness giving testimony in a historical inquiry, and think of yourself as the historian weighing that testimony beside physical visual evidence on the canvas. If a 1924 studio diary states that a sculptor abandoned bronze for salvaged sheet iron due to foundry costs, that entry is the witness's stated fact—not the end of your essay. Your interpretation emerges when you inspect the welded seams and thin cantilevered planes of the actual sculpture to argue how that economic constraint reshaped her formal language. Keeping clear signal phrases such as 'the 1924 diary records' versus 'this juxtaposition indicates' keeps source testimony and personal reasoning transparent.",
    transfer: {
      setting: "for a museum wall-label research internship",
      prompt:
        "A regional museum asks you to draft a 180-word gallery label for a 1968 silkscreen protest poster using a printshop invoice, an organizer's oral history transcript, and the poster itself. Which drafting plan produces the most credible public scholarship?",
      choices: [
        "Cite the invoice for print run and paper stock, attribute the organizer's recollections as retrospective testimony, and tie both to the poster's bold two-color layout.",
        "Blend the organizer's memory and your own visual reading into one unattributed paragraph so museum visitors are not slowed down by dates or sources.",
        "Rely solely on the printshop invoice for the wall label because financial records are more factual than either oral histories or visual design choices.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two juniors submit contextual analyses of a 1913 modernist sculpture. Devon quotes a hostile newspaper column word for word, notes the columnist's conservative affiliation, and pairs it with the sculpture's fractured brass planes to explain why viewers resisted its silhouette. Priya paraphrases three modern textbook summaries without naming any period documents and declares the artist a misunderstood rebel. Whose essay demonstrates stronger primary-source methodology?",
      choices: [
        "Priya's essay, because modern textbook summaries have already reconciled conflicting historical opinions into one consensus.",
        "Devon's essay, because it anchors a situated claim in attributed period evidence and verifies it against observable sculptural form.",
        "Both essays equally, because citing specific period documents matters less than expressing sympathy for an experimental artist.",
      ],
      correct: 1,
      rubric: {
        what: "writing a contextual visual analysis that distinguishes attributed primary-source testimony from personal interpretation",
        notYet:
          "Summarizes general biographical background or repeats secondary commentary without citing dated primary sources or connecting textual evidence to visual features.",
        partly:
          "Includes at least one relevant primary source alongside visual description, though source claims and personal interpretation occasionally blur without clear attribution.",
        yes:
          "Integrates corroborated primary sources with precise visual evidence, clearly distinguishing what each period document records from the writer's argued contextual interpretation.",
      },
    },
  },

  "aivo.art.11.audit-own-habits": {
    materials:
      "two-week studio process log, session timestamp cards, work-in-progress smartphone photos, habit-audit diagnostic matrix, and sketchbook reflection sheets",
    teach:
      "Sustained studio growth depends as much on how you structure working sessions as on raw technical skill. Every artist develops recurring routines—some productive, such as spending ten minutes testing value thumbnails before touching final paper, and others quietly obstructive, such as rendering microscopic details in one corner before mapping large proportions or leaving brushes unwashed until pigment crusts the ferrule. Auditing your own studio habits means reviewing concrete process evidence across several sessions, naming one routine that measurably strengthens your output and one that stalls progress, and designing a specific, testable adjustment to replace the bottleneck.",
    guided: {
      prompt:
        "After reviewing two weeks of studio process photos, Maya notices her charcoal portraits stay lively during initial block-in sketches, yet become stiff whenever she starts shading eyes and eyelashes before checking the overall skull proportions. Which habit adjustment addresses the root hindrance directly?",
      choices: [
        "Switch permanently from vine charcoal to colored pencil so facial details look sharper from the first mark.",
        "Skip portrait work for the semester and focus strictly on non-objective geometric studies instead.",
        "Require a checked full-head proportion and shadow-shape map before allowing any localized detail rendering.",
      ],
      correct: 2,
      hint: "Target the exact decision point where her strong early gesture turns rigid rather than abandoning the medium or subject.",
    },
    practice: {
      prompt:
        "During a habit audit, a ceramicist identifies two patterns: keeping a moistened damp-box lets leather-hard slabs join cleanly without cracking, whereas improvising glaze combinations directly on finished bisque bowls produces muddy drips. What makes this audit genuinely actionable?",
      choices: [
        "It pairs an evidence-backed strength worth preserving with a specific workflow breakdown that can be changed through pre-glaze testing.",
        "It replaces the artist's entire studio setup simultaneously so every familiar technique feels unpredictable and fresh.",
        "It focuses exclusively on personal willpower rather than altering concrete studio checkpoints or material preparation steps.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each hindering studio habit logged by eleventh-grade artists to the targeted routine adjustment most likely to resolve it.",
      pairs: [
        [
          "Overworking highlights until watercolor paper pills and loses luminosity",
          "Reserve white areas with pencil mapping and pause after two washes to dry fully",
        ],
        [
          "Waiting until the final class before critique to notice crooked perspective",
          "Schedule a five-minute mid-session mirror check or inverted viewing step",
        ],
        [
          "Losing fifteen minutes each period searching for dried-out acrylic mixes",
          "Store mixed palette colors in a misted stay-wet box with labeled recipe notes",
        ],
        [
          "Getting stuck staring at a blank full-size canvas at the start of projects",
          "Generate six rapid two-inch compositional thumbnails before priming final support",
        ],
      ],
    },
    check: {
      prompt:
        "Two weeks after replacing a hindering habit—jumping straight into final digital ink lines without rough gesture layers—how should an artist evaluate whether the revised workflow actually helped?",
      choices: [
        "Judge success solely by whether the new routine felt comfortable on the very first afternoon.",
        "Compare finished poses, revision counts, and structural clarity in pieces made before and after adopting the rough gesture stage.",
        "Count how many hours were spent watching online software tutorials instead of examining completed drawings.",
      ],
      correct: 1,
    },
    reteach:
      "Changing a studio habit works best when you treat your workflow like an experiment rather than a personality flaw. Instead of telling yourself vague slogans like 'be more disciplined' or 'manage studio time better,' inspect dated photographs of your works in progress and pinpoint the repeatable moment where energy or visual clarity drops. Keep the routines that already support strong decisions—like mixing a value string first or stepping six feet back every twenty minutes—and swap just one obstructive trigger for a concrete physical cue, such as placing a viewfinder or checklist card right beside your palette.",
    transfer: {
      setting: "during an independent summer printmaking residency",
      prompt:
        "Working unsupervised in a shared printshop, you notice that ink coverage turns uneven whenever you pull editions late in the afternoon without checking roller tackiness, while your morning plate-wiping checklist yields crisp proofs. How should you restructure your studio week?",
      choices: [
        "Abandon edition printing entirely and produce only single monoprints so ink consistency stops mattering.",
        "Work straight through afternoon fatigue without pauses so the entire edition finishes on a single afternoon.",
        "Keep the morning preparation checklist and add a mandatory proof-inspection checkpoint before any afternoon press run.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a mid-term studio conference, two students present habit audits. Elena names a helpful practice (stepping back six feet every twenty minutes to check value structure), pinpoints a hindering pattern (blending oil edges prematurely before setting temperature shifts), and shares three sequential studies showing crisper planes after switching to flat bristle brushes for the first hour. Marcus writes that his helpful habit is loving art and his hindering habit is procrastinating, promising to try harder next month. Whose audit demonstrates authentic self-regulation?",
      choices: [
        "Elena's audit, because it links specific observed habits to a concrete procedural change verified across successive studio studies.",
        "Marcus's audit, because naming broad motivation issues leaves maximum flexibility across every future project.",
        "Neither audit, because studio habits should be diagnosed solely by an instructor during final grading.",
      ],
      correct: 0,
      rubric: {
        what: "auditing studio working routines to retain an effective habit and adjust a specific hindering habit with tracked evidence",
        notYet:
          "Lists general attitudes about art-making without inspecting process evidence or specifying a concrete behavioral adjustment.",
        partly:
          "Identifies one helpful habit and one hindering habit from recent studio work, though the proposed change lacks a clear trigger or follow-up check.",
        yes:
          "Pinpoints one productive routine and one hindering habit from documented work sessions, implements a targeted procedural adjustment, and evaluates its visible impact on subsequent studio work.",
      },
    },
  },

  "aivo.art.11.break-rule-deliberately": {
    materials:
      "paired conventional and rule-breaking thumbnail studies, formal principles reference sheet, critique response prompts, and short-statement drafting guide",
    stimulus:
      "Studio Case — Architectural Still Life in Acrylic (24 × 30 in.). Conventional Convention Suspended: Atmospheric perspective normally lowers contrast, softens edges, and cools hues as objects recede into the distance. Student's Deliberate Departure: Foreground kitchen table and porcelain cup are painted in low-contrast misty grays with soft edges, while the distant petrochemical smokestacks visible outside the window are rendered in razor-sharp edges, stark black-white value contrast, and acidic cadmium yellow highlights.",
    teach:
      "Formal conventions—such as rule-of-thirds placement, atmospheric perspective, consistent eye-level vantage, or balanced figure-ground contrast—exist because they reliably organize visual perception. Breaking a convention deliberately is not the same as ignoring craft; it requires understanding what the standard rule normally accomplishes so you can harness the psychological jolt of subverting it. When an artist flattens spatial depth, traps a subject awkwardly against the top edge, or reverses expected contrast hierarchy, the rupture must actively intensify the piece's meaning. Defending that choice in writing means naming the exact convention broken, explaining how the violation redirects the viewer's eye, and linking that visual friction to conceptual intent.",
    guided: {
      prompt:
        "Reviewing the Architectural Still Life stimulus, why does the student's reversal of atmospheric perspective function as an intentional formal departure rather than a technical slip?",
      choices: [
        "Because every modern painting must make distant backgrounds sharper than foreground objects to feel original.",
        "Because keeping the domestic foreground muted while sharpening the distant smokestacks visually stages industrial pollution intruding into private space.",
        "Because soft foreground brushwork takes less studio time than rendering porcelain reflections accurately.",
      ],
      correct: 1,
      hint: "Connect the visual inversion—what demands attention first versus what recedes—to the relationship between home and industrial surroundings.",
    },
    practice: {
      prompt:
        "A photographer shoots a formal portrait of a retiring factory machinist with the subject's head squeezed tightly into the extreme lower-right margin while massive steel machinery looms above. Which written defense justifies this unconventional framing most convincingly?",
      choices: [
        "The camera tripod jammed on location, creating an unexpected off-center framing that felt spontaneous enough to keep.",
        "Portraits placed in the center of a frame are outdated rules that advanced artists should always reject automatically.",
        "Compressing the worker against the bottom border lets the towering gears visually press downward, underscoring how industrial scale dwarfs human labor.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each deliberately broken formal convention with the perceptual or conceptual effect it generates when controlled purposefully.",
      pairs: [
        [
          "Placing a lone figure dead-center in rigid bilateral symmetry",
          "Creates iconic stillness, confrontational formality, or ritual monumentality",
        ],
        [
          "Tilting a room's horizon line sharply off level in an interior drawing",
          "Instills bodily vertigo, unease, or psychological instability",
        ],
        [
          "Flattening overlapping patterns so foreground clothes merge into wallpaper",
          "Suggests loss of individual identity or entrapment inside domestic space",
        ],
        [
          "Leaving raw primed linen exposed around a meticulously rendered focal hand",
          "Highlights fragility, unfinished memory, and intense isolation of gesture",
        ],
      ],
    },
    check: {
      prompt:
        "During critique, a student argues that muddied proportions and accidental crooked verticals in a cityscape charcoal drawing were 'deliberate rule-breaking.' What visual and written evidence would distinguish genuine intentionality from an after-the-fact excuse?",
      choices: [
        "Preparatory thumbnail tests comparing standard versus distorted structures alongside consistent, disciplined execution across the entire sheet.",
        "Declaring forcefully during discussion that personal artistic freedom places every mark beyond formal critique.",
        "Adding a provocative title on the wall label after the drawing is finished without revising any pictorial relationships.",
      ],
      correct: 0,
    },
    reteach:
      "A useful way to test whether a broken rule earns its place is to sketch the conventional version right beside your unconventional version. Look at both thumbnails side by side and ask: what disappears if I follow the standard rule? If fixing a harsh tangent, straightening a skewed horizon, or restoring normal tonal recession actually weakens the emotional tension you want, you have uncovered a purposeful departure. Your written defense then writes itself cleanly in three moves: name the standard expectation, describe your exact structural departure, and prove how that friction communicates something the conventional arrangement could not.",
    transfer: {
      setting: "for a graphic novel cover design pitch",
      prompt:
        "You are designing the cover for a dystopian novella about mass surveillance. Conventional poster hierarchy gives the protagonist the brightest rim light and largest scale, yet you propose keeping the protagonist tiny and low-contrast beneath a huge high-contrast grid of security monitors. How should you defend this pitch to the art director?",
      choices: [
        "Promise that readers who buy dystopian fiction prefer covers that avoid showing any recognizable characters or settings.",
        "Explain that inverting heroic scale and brightness visually enacts the protagonist's vulnerability under constant institutional scrutiny.",
        "Argue that placing large bright grids at the top is easier to print cleanly than shading a large central portrait.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors submit rule-breaking relief prints and written statements. Simone slices her architectural facade straight down the middle with an unprinted black vertical chasm and writes that the split breaks rhythmic continuity to evoke a highway bisecting a historic neighborhood. Leo prints a smudged, off-register landscape and writes that he broke neat printing conventions because rules restrict creativity. Whose work fulfills deliberate formal departure?",
      choices: [
        "Leo's print, because avoiding crisp ink registration guarantees a more authentic hand-crafted expression.",
        "Both prints equally, because any departure from neat studio convention automatically generates conceptual depth.",
        "Simone's print, because her controlled structural rupture directly embodies the social division articulated in her statement.",
      ],
      correct: 2,
      rubric: {
        what: "breaking one formal convention purposefully and defending how the departure advances the artwork's meaning",
        notYet:
          "Departs from a formal convention accidentally or for novelty, offering a statement that relies on general slogans instead of explaining the visual effect.",
        partly:
          "Identifies the formal convention broken and produces an unconventional composition, though the written link between the visual rupture and intended meaning stays vague.",
        yes:
          "Executes a controlled departure from a specific formal convention and defends it persuasively by linking observed visual tension directly to the work's conceptual intent.",
      },
    },
  },

  "aivo.art.11.compose-with-emptiness": {
    materials:
      "toned and white archival drawing papers, sumi ink and bamboo brush, charcoal sticks, cut-paper placement silhouettes, and Song dynasty and minimalist composition prints",
    teach:
      "Empty space in a composition is never merely leftover paper; when calibrated thoughtfully, open expanses carry weight, silence, distance, or vulnerability. Traditions ranging from East Asian ink-wash painting (*liubai*—leaving deliberate luminous void) and Japanese spatial interval (*ma*) to contemporary minimalism show how a sparse subject can command an entire field. To activate emptiness, an artist controls three variables: the exact scale and placement of the minimal form relative to the four borders, the subtle tonal or textural breath across the open expanse, and the directional gaze or edge pressure that sends the viewer's attention out across the void.",
    guided: {
      prompt:
        "An artist paints a single weathered wooden boat barely two inches wide near the lower-left edge of a 30 × 40 inch pale mist-gray canvas, leaving ninety percent of the surface open with faint horizontal value shifts. What makes that vast open expanse function as active meaning rather than unfinished blank canvas?",
      choices: [
        "The calibrated border tension, tiny scale contrast, and subtle tonal atmosphere turn the open field into palpable isolation and immense water.",
        "The fact that the artist ran out of dark pigments and stopped painting once the small boat was shaded cleanly.",
        "The viewer's eye ignores the empty upper area completely and zooms straight into the boat's woodgrain details.",
      ],
      correct: 0,
      hint: "Consider how the small boat's proximity to the border and the whisper-subtle value changes make the open space feel dense with atmosphere.",
    },
    practice: {
      prompt:
        "During a studio critique of minimalist charcoal drawings, peers notice that one student's small floating pebble centered in a bright stark-white sheet reads as an isolated catalog diagram, whereas another's off-center chair casting a long tapering shadow across softly toned paper evokes quiet absence. What compositional factor explains the difference?",
      choices: [
        "Charcoal drawings can never evoke emptiness unless the paper is covered completely in dark black graphite.",
        "A centered object detached from borders often looks like a specimen floating on neutral ground, while directional cast shadow and edge pressure bind emptiness to lived space.",
        "Chairs are always more emotionally expressive subjects than natural stones regardless of how space is arranged.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Distinguish studio choices that actively charge empty space with meaning from choices that leave negative space feeling passive or accidental.",
      pairs: [
        [
          "Positioning a minimal silhouette close to one border so open expanse stretches ahead of its facing direction",
          "Activates emptiness purposefully",
        ],
        [
          "Modulating paper tone subtly across the open expanse to suggest fog, light falloff, or atmospheric depth",
          "Activates emptiness purposefully",
        ],
        [
          "Dropping a tiny unanchored motif in the middle of raw white paper with uniform margins on all four sides",
          "Leaves space passive or unactivated",
        ],
        [
          "Stopping halfway across an intricate pattern because studio time ran short before finishing the background",
          "Leaves space passive or unactivated",
        ],
      ],
    },
    check: {
      prompt:
        "While composing a minimal photograph of a winter power pole against an overcast sky, a student crops tightly around the pole so only thin slivers of gray remain along the margins. How does that tight crop alter the compositional role of emptiness?",
      choices: [
        "It makes the emptiness feel far more expansive because viewers imagine whatever sky was trimmed away.",
        "It transforms the pole into an abstract horizontal pattern while preserving the exact same spatial stillness.",
        "It strips away the surrounding void needed to establish scale, solitude, and silence, shifting emphasis back to object mass.",
      ],
      correct: 2,
    },
    reteach:
      "Think of visual emptiness the way a composer treats rests in a solo cello piece: silence has tension only because of what surrounds it and how long it lasts. Cut one tiny dark silhouette—a lone swallow, an empty doorway, or a slender reed—and slide it across a large blank mat board while observing how the surrounding void shifts emotion. Center it and the space feels neutral; tuck it near a lower corner facing inward and the open expanse suddenly swells like an incoming storm or hushed room. Subtle surface treatment—soft paper tooth, delicate ink wash gradients, or crisp border margins—signals to viewers that the void was built with as much care as the subject.",
    transfer: {
      setting: "for a memorial plaza bronze relief competition",
      prompt:
        "A civic arts board invites proposals for a bronze wall relief honoring lost coastal wetlands. Rather than crowding twenty wildlife species edge to edge, you propose casting a vast smooth patinated expanse interrupted only by a slender recessed tide line and two tiny heron tracks near the lower edge. Which design rationale best explains this choice to the jury?",
      choices: [
        "Letting open patinated bronze dominate the panel makes habitat disappearance physically felt rather than merely cataloged through crowded illustrations.",
        "Minimizing sculpted details guarantees the civic board will approve the piece solely because casting smooth plates requires fewer foundry hours.",
        "Viewers in outdoor public plazas rarely inspect detailed sculpture closely, so leaving surfaces mostly blank prevents maintenance issues.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two eleventh-graders respond to an assignment requiring empty space to carry the core meaning. Nadia inks a delicate leafless plum branch entering from the upper-right margin over a luminous washed rice-paper expanse that occupies eighty-five percent of the scroll. Sam draws a dense cluster of twelve detailed teacups spanning the center and leaves a thin white frame around the rim. Whose composition genuinely assigns absence the leading role?",
      choices: [
        "Sam's drawing, because the crisp white outer rim frames the teacups neatly like a gallery mat.",
        "Both drawings equally, because every finished image contains negative space between drawn contours.",
        "Nadia's scroll, because the restrained entry of the branch activates the vast luminous void as the primary carrier of stillness and space.",
      ],
      correct: 2,
      rubric: {
        what: "composing a minimal work in which calibrated empty space carries the primary visual and conceptual weight",
        notYet:
          "Crowds the frame with competing subjects or isolates a small unanchored mark in the middle of unconsidered blank ground.",
        partly:
          "Keeps depicted forms sparse and leaves substantial open space, though border placement or tonal continuity leaves parts of the void feeling detached.",
        yes:
          "Calibrates scale, border tension, subtle ground modulation, and minimal subject placement so open space actively communicates the piece's central idea.",
      },
    },
  },

  "aivo.art.11.deepen-primary-medium": {
    materials:
      "primary studio medium toolkit (chosen from oil/acrylic painting, relief printmaking, wheel-thrown ceramics, charcoal/pastel, or photography), three sequential works, technical diagnostics rubric, and studio sketchbook",
    teach:
      "True fluency in a primary medium rarely arrives in a single lucky piece; it builds through disciplined iteration across a linked sequence of works. Producing three consecutive pieces in one chosen medium lets you diagnose specific material bottlenecks in Work 1—such as chalky acrylic glazes, uneven linocut ink transfer, or heavy ceramic vessel walls—and target those exact mechanics in Work 2 and Work 3. Advancing technical control means visibly expanding your command over the medium's expressive range: cleaner transitions, stronger structural stability, subtler surface variation, and deliberate alignment between material behavior and artistic intent.",
    guided: {
      prompt:
        "A printmaker completes three consecutive multi-block linocut prints across one quarter. Work 1 shows patchy black ink and misaligned color layers; Work 2 achieves even ink density using a tackier brayer pass while slightly drifting on the third layer; Work 3 achieves crisp pin-bar registration and varied cross-hatched tonal gradients. What evidences genuine technical deepening across this sequence?",
      choices: [
        "The printmaker upgraded from small postcards to poster-sized paper by the third print.",
        "Each subsequent edition resolves specific ink-transfer, registration, and carving limitations diagnosed in the previous print.",
        "The printmaker switched from geometric cityscapes in Work 1 to floral still lifes by Work 3.",
      ],
      correct: 1,
      hint: "Look for measurable progression in how the artist controls the specific mechanics of relief printmaking from one work to the next.",
    },
    practice: {
      prompt:
        "An acrylic painter wants three sequential portraits to demonstrate rising control over opaque and transparent layering. After Work 1 looks flat and chalky from overmixing white into every shadow, what targeted technical focus makes Work 2 a purposeful next step?",
      choices: [
        "Establish deep transparent burnt-umber and ultramarine shadow glazes first, reserving opaque pale impasto solely for lit planes.",
        "Cover the entire second canvas with thick glossy pouring medium so brushwork becomes invisible across every plane.",
        "Abandon acrylic paint for oil pastel on Work 2 so shadows stay velvety without learning glaze layering.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each chosen primary studio medium to the concrete visual indicator that most reliably demonstrates advancing technical control across three works.",
      pairs: [
        [
          "Wheel-thrown stoneware ceramics",
          "Consistent wall thickness from base to rim with crisp trimmed foot rings and balanced proportions",
        ],
        [
          "Transparent watercolor painting",
          "Luminous layered washes with preserved paper highlights and deliberate wet-into-wet versus hard-edge control",
        ],
        [
          "Charcoal observational drawing",
          "Full tonal range from velvety blacks to lifted highlights with authoritative lost-and-found contour edges",
        ],
        [
          "Digital or darkroom photography",
          "Clean shadow-and-highlight retention, intentional depth of field, and refined local tonal dodging and burning",
        ],
      ],
    },
    check: {
      prompt:
        "During a portfolio checkpoint, a student presents three oil paintings painted with the exact same heavy flat brushwork, identical muddy shadow mixes, and repeated framing flaws—claiming mastery simply because all three used oil paint. What distinguishes mere repetition from advancing control?",
      choices: [
        "Upgrading from student-grade canvas boards and synthetic bristles to imported Belgian linen and natural-hair brushes by the third painting.",
        "Reducing the total number of studio sessions needed to complete the third oil canvas without revisiting earlier lighting or surface problems.",
        "Showing deliberate technical refinements—cleaner temperature shifts, varied edge softness, and stronger surface command—across works one to three.",
      ],
      correct: 2,
    },
    reteach:
      "Think of deepening one primary medium like an acoustic guitarist practicing three progressively demanding etudes rather than playing the same three-chord strum three times in different rooms. After finishing Work 1, write down one concrete physical problem the medium gave you—perhaps clay slumping at the shoulder, chalky blended skin tones, or torn fibers during drypoint wiping. Design Work 2 specifically to practice solving that barrier, then push toward integrated control in Work 3 where technical fluency disappears into expressive confidence. Reviewers recognize mastery immediately when they can trace problems solved across the three pieces.",
    transfer: {
      setting: "for an arts magnet studio concentration review",
      prompt:
        "Reviewers for a regional studio intensive ask applicants to submit three works in a single primary medium proving growth over one semester. You specialize in digital illustration. Which three-piece selection makes the strongest technical case?",
      choices: [
        "One charcoal gesture drawing, one clay relief tile, and one polished digital character illustration to display broad curiosity.",
        "Three sequential digital illustrations showing progression from flat cel-shading to nuanced atmospheric lighting, custom brushwork texture, and disciplined atmospheric depth.",
        "Three identical monochrome line icons exported at increasing pixel resolutions to emphasize clean vector exporting.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors present three wheel-thrown ceramic vessels to demonstrate advancing control. Tariq's first cylinder has thick uneven bases and wobbling rims, his second displays even walls and a clean pulled belly, and his third achieves a narrow collared neck, crisp trimmed foot, and controlled glaze break over subtle fluting. Ava submits three virtually identical low pinched bowls decorated with three different painted cartoon decals. Whose trio substantiates deepening mastery of the medium?",
      choices: [
        "Tariq's trio, because successive vessels show measurable progression in centering, wall evenness, form complexity, and surface integration.",
        "Ava's trio, because changing surface imagery across three bowls shows stronger thematic imagination than altering vessel geometry.",
        "Both trios equally, because finishing three kiln-fired ceramic pieces automatically verifies advanced technical command.",
      ],
      correct: 0,
      rubric: {
        what: "producing three sequential works in one primary medium that visibly advance technical control",
        notYet:
          "Repeats the same technical habits or switches media across works without addressing material limitations from earlier attempts.",
        partly:
          "Completes three works in one chosen primary medium showing partial refinement in one technical area while other craft issues persist.",
        yes:
          "Produces three cohesive works in one primary medium that document clear, cumulative gains in material command, surface refinement, and expressive control.",
      },
    },
  },

  "aivo.art.11.document-sustained-work": {
    materials:
      "process binder or digital slide deck, dated sketchbook scans, material-test photos, reference attribution log, and iterative artist-reflection template",
    teach:
      "A finished gallery wall shows destinations, whereas sustained-investigation documentation reveals the intelligent journey that produced them. College portfolio reviewers, AP Art & Design readers, and grant panels examine process records to verify how an initial inquiry question evolved through research, sketches, material trials, productive pivots, and completed works. Traceable documentation pairs dated visual artifacts—thumbnail studies, color swatches, cropped experiments, and abandoned prototypes—with crisp reflections explaining what each iteration tested and why the next step changed direction. Just as crucially, honest documentation credits every external photograph, cultural motif, or source work consulted so artistic integrity stays transparent.",
    guided: {
      prompt:
        "A junior investigating 'how urban infrastructure reshapes neighborhood memory' wants to build traceable process documentation across five months of work. Which sequence of records best reveals how the inquiry genuinely developed?",
      choices: [
        "Five glossy final photographs of finished canvases arranged alphabetically by title with no intermediary studies.",
        "A collage of inspirational screenshots downloaded from social media without artist names, dates, or studio commentary.",
        "Dated field sketches, original site photos with source notes, failed surface-transfer trials, revision notes explaining a pivot to cast plaster, and finished works in chronological order.",
      ],
      correct: 2,
      hint: "Look for a record that links your guiding question, concrete material experiments, honest pivots, and dated progression.",
    },
    practice: {
      prompt:
        "During documentation assembly, a student wonders whether to delete photographs of two cracked ceramic experiments and an abandoned composition sketch because they look messy compared to the final sculpture. Why should those turning-point trials stay inside the process record?",
      choices: [
        "Messy documentation automatically earns sympathy points because reviewers assume neat portfolios were copied from tutorials.",
        "Documenting failed structural tests alongside the design adjustments they triggered proves genuine inquiry, problem-solving, and material learning.",
        "Keeping every discarded doodle unedited is required because curators are prohibited from selecting representative process slides.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each type of sustained-investigation artifact to the specific piece of evidence it contributes to a traceable process record.",
      pairs: [
        [
          "Dated sketchbook thumbnails with margin annotations crossing out weak croppings",
          "Shows compositional exploration and decision-making",
        ],
        [
          "Labeled pigment swatches and substrate-adhesion tests prior to Work 3",
          "Documents material testing and technical problem-solving",
        ],
        [
          "Short dated inquiry reflections noting how Critique 2 shifted the central question",
          "Traces conceptual evolution across iterations",
        ],
        [
          "Attribution log listing original site photographs and historical works referenced",
          "Establishes ethical sourcing and intellectual-property transparency",
        ],
      ],
    },
    check: {
      prompt:
        "When assembling a digital process slide comparing an early sketch with a revised finished painting, which concise caption gives reviewers authentic insight into the development?",
      choices: [
        "After Peer Critique 2 showed the central doorway looked static, I shifted to an oblique low angle and replaced smooth acrylic with troweled pumice gel to heighten spatial tension.",
        "Here is my rough pencil draft next to the final painting that I finished in April after working very hard on it.",
        "I changed the layout because the first draft did not feel right and I wanted the second canvas to look much more professional.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine handing your process dossier to a curator who has never met you and asking them to narrate how Piece 1 led to Piece 4. If all they see are polished final images, they can guess your skill but cannot trace your thinking. Treat documentation as a lightweight weekly habit: photograph each stage under even lighting, jot down the date and the one question that trial answered, record any external references you photographed or researched, and capture the moment a material surprise redirected your plan. Curating those highlights into a clear visual timeline turns studio experimentation into compelling intellectual evidence.",
    transfer: {
      setting: "when submitting an AP Art & Design Sustained Investigation",
      prompt:
        "You are selecting process images and writing 1,200-character inquiry commentary for a sustained portfolio examining generational family textiles. You referenced two archival woven quilts from a regional history museum alongside your grandmother's stitched tablecloth. How should your documentation present those references?",
      choices: [
        "Omit all mention of the museum quilts so reviewers assume every traditional geometric pattern originated strictly inside your sketchbook.",
        "Paste uncredited museum catalog thumbnails next to your paintings without explaining how your studio transformations differ from the sources.",
        "Cite the museum quilts and family textile clearly in process notes, showing side-by-side sketchbook studies where you re-engineered their stitch grids into layered intaglio prints.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two juniors submit documentation packets for a sustained architectural print series. Claire organizes dated site photographs, three progressive block-carving states, an ink-viscosity log explaining why she switched paper stocks, and brief reflections tying each pivot back to her inquiry question. Noah submits ten final prints plus a single undated paragraph written the night before the deadline summarizing his final theme. Whose packet makes the inquiry's development traceable?",
      choices: [
        "Noah's packet, because withholding messy drafts keeps viewer focus cleanly on finished studio prints.",
        "Claire's packet, because dated iterations, material pivots, and aligned reflections let any reviewer follow how ideas and craft evolved.",
        "Both packets equally, because a strong final summary statement supplies everything needed to understand studio development.",
      ],
      correct: 1,
      rubric: {
        what: "assembling dated process documentation—iterations, trials, source attributions, and reflections—that traces a sustained body of work",
        notYet:
          "Presents only finished works or undated, unannotated sketches that leave decisions, material pivots, and reference origins untraceable.",
        partly:
          "Collects several progress photos and brief notes alongside finished pieces, though causal links between iterations or clear source attributions remain uneven.",
        yes:
          "Curates a chronological, well-annotated record of sketches, material trials, pivotal revisions, ethical source attributions, and reflections that transparently traces the inquiry's evolution.",
      },
    },
  },

  "aivo.art.11.moderate-balanced-critique": {
    materials:
      "critique facilitation protocol card, silent-looking timer-free observation sheets, AAC/written comment response slips, and evidence-probing question stems",
    teach:
      "A productive studio critique depends on active moderation so thoughtful voices are not drowned out and vague opinions evolve into actionable visual insight. Without a moderator, seminar conversations often skew toward two or three outspoken students while reflective peers stay silent, or drift into empty verdict statements like 'I love the vibe' or 'the bottom feels weird.' Effective moderators protect equitable participation—using quiet looking pauses, written or AAC entry notes, and inviting unheard contributors respectfully—while steering every remark back to observable visual evidence by asking where in the work a quality occurs and what formal choices produce it.",
    guided: {
      prompt:
        "Ten minutes into a senior-level critique of a sculptural installation, two vocal students have spoken six times while four peers have not shared yet, and the last remark was simply, 'This piece feels chaotic in a cool way.' Which moderator move addresses both balance and evidence?",
      choices: [
        "Thank the speaker, ask them to point to one specific material clash that reads as chaotic, and then invite a peer who has not spoken yet to build from their observation notes.",
        "Stop the two vocal students from speaking for the rest of the semester and ask the artist to explain every hidden symbol immediately.",
        "Agree that chaotic energy works well in contemporary sculpture and move straight to the next student's artwork.",
      ],
      correct: 0,
      hint: "Look for a facilitation move that calmly grounds the vague adjective in visual evidence while opening floor space to unheard voices.",
    },
    practice: {
      prompt:
        "During a small-group critique, a student who uses written response cards or a communication device has prepared a sharp observation about value contrast, while spoken peers keep interrupting one another. What moderation protocol supports equitable access for every participant?",
      choices: [
        "Ask quiet or AAC-using peers to email their notes privately to the instructor after class so live discussion keeps moving without pauses.",
        "Build a brief looking pause into the routine, call intentionally on varied communication modes—spoken, written, or AAC—and hold the floor until each contribution is heard and discussed.",
        "Assign only the loudest speakers to critique major formal choices while quieter students vote silently with thumbs-up gestures.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each common studio-critique breakdown to the evidence-centered moderator follow-up that restores balanced, grounded dialogue.",
      pairs: [
        [
          "A peer says, 'I really like the mood of this painting' and stops there",
          "Ask which specific hues, value contrasts, or brushwork choices create that mood",
        ],
        [
          "One speaker dominates three consecutive minutes comparing the work to their own taste",
          "Summarize their formal point briefly and invite perspectives from peers who have not spoken yet",
        ],
        [
          "A commenter says, 'The left side just looks wrong somehow'",
          "Prompt the commenter to identify exact edge, scale, or alignment relationships on the left",
        ],
        [
          "The artist jumps in defensively before peers finish describing what they notice",
          "Remind the group to complete descriptive observation first so the artist hears fresh viewer reads",
        ],
      ],
    },
    check: {
      prompt:
        "Why do skilled critique moderators ask peers to describe observable visual facts—such as focal sequence, edge hardness, and spatial compression—before offering redesign suggestions?",
      choices: [
        "Because redesign suggestions are forbidden in high-school studio critiques under exhibition etiquette.",
        "Because descriptive rounds fill extra class minutes cleanly when students have not prepared strong opinions.",
        "Because shared visual evidence gives the artist an accurate mirror of how viewers actually read the work before evaluating possible revisions.",
      ],
      correct: 2,
    },
    reteach:
      "Picture a critique moderator less like a judge issuing scores and more like a skilled chamber-music listener keeping every instrument audible and in tune. Two simple habits transform almost any critique circle: first, track airtime gently—using a silent initial looking period plus 'step up, step back' norms and welcoming spoken, typed, or AAC contributions with equal pause time; second, treat every subjective adjective ('boring,' 'intense,' 'awkward,' 'strong') as an unfinished sentence waiting for the follow-up question: 'Show us where in the piece you see that happening.' Those two moves turn casual opinion swaps into incisive studio inquiry.",
    transfer: {
      setting: "when chairing a student gallery advisory review",
      prompt:
        "You are moderating a youth gallery panel reviewing community mural proposals. One outspoken committee member dismisses a proposal as 'too busy for our neighborhood' without citing design features, while two quieter youth representatives hold annotated sketches they have not yet shared. What should you do next?",
      choices: [
        "Call an immediate committee vote on the mural proposal while the vocal member's objection remains fresh in everyone's mind.",
        "Ask the speaker to cite which overlapping elements blur legibility from across the street, then invite the youth representatives to share their annotated notes.",
        "Set the disputed mural proposal aside indefinitely so the advisory meeting stays harmonious and moves directly to uncontested entries.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors take turns moderating a fifteen-minute peer critique. Malik opens with two minutes of silent observation, invites unheard students—including a classmate sharing via typed screen text—into the first round, and nudges vague compliments with 'What specific color shift tells you that?' Chloe lets whoever raises a hand first talk freely for twelve minutes and wraps up by announcing her own favorite piece. Whose facilitation models equitable, evidence-driven critique?",
      choices: [
        "Malik's facilitation, because it protects balanced airtime across communication modes while pressing every judgment toward concrete visual evidence.",
        "Chloe's facilitation, because unstructured hand-raising keeps the conversation spontaneous and eliminates moderator bias.",
        "Neither facilitation, because effective studio critiques should be led exclusively by the artist presenting their own work.",
      ],
      correct: 0,
      rubric: {
        what: "moderating a studio critique to balance speaking opportunities equitably and press comments toward observable visual evidence",
        notYet:
          "Allows a few voices to dominate discussion or lets unsubstantiated taste judgments pass without probing for visual evidence.",
        partly:
          "Encourages wider participation or occasionally asks for visual examples, though airtime balance or evidence follow-ups stay inconsistent.",
        yes:
          "Maintains equitable airtime across communication modes, paces observation thoughtfully, and consistently presses vague reactions into specific evidence-based visual analysis.",
      },
    },
  },

  "aivo.art.11.paint-colored-light": {
    materials:
      "matte white plaster sphere and gray paper cube, adjustable studio clip lamp with colored theatrical gels (amber, cyan, magenta), opaque acrylic or oil palette, and neutral gray isolation card",
    teach:
      "When colored light illuminates a white plaster bust or matte gray cylinder, the human brain instinctively tries to 'correct' the surface back to neutral white—a perceptual bias called color constancy. Painting believable neutral forms under chromatic lighting means overriding what you *know* the object's local color to be and observing what light actually delivers to each plane. Lit planes absorb the hue and temperature of the key light source, core shadows drop sharply in value while shifting slightly toward the light's perceptual complement or cooler ambient bounce, and solid three-dimensional believability depends on preserving faithful light-to-shadow value structure across every turning plane.",
    guided: {
      prompt:
        "A matte white plaster cube sits inside a darkened studio booth illuminated from the upper left by a strong warm amber tungsten bulb, with dim cool skylight entering faintly from the right. Which painting strategy keeps the cube reading convincingly as white plaster under amber light rather than a yellow-painted box?",
      choices: [
        "Keep the lit plane pure unmixed titanium white to signal plaster's true local color while painting only the cast shadow bright orange.",
        "Cover every face of the cube in uniform saturated cadmium yellow so the presence of the amber bulb stays unmistakable across all angles.",
        "Paint the lit plane pale amber-cream, shift the shadowed side into cooler muted blue-gray ambient bounce, and keep value steps faithful to the geometry.",
      ],
      correct: 2,
      hint: "Believable colored illumination pairs the warm light hue on lit planes with cooler lower-value bounce in the shadows so the viewer reads light temperature, not painted yellow surface.",
    },
    practice: {
      prompt:
        "While painting a neutral gray ceramic pitcher lit by a vivid cyan-blue LED spotlight, a student notices the pitcher suddenly looks flat and translucent rather than solid stoneware. Inspecting the canvas reveals that the lit cyan plane and the shadowed side share nearly the same middle value. What optical adjustment restores solid form?",
      choices: [
        "Separate the light family cleanly from the shadow family in value—keeping lit planes distinctly brighter while anchoring the core shadow and cast shadow in deeper, quieter muted values.",
        "Outline every rim of the ceramic pitcher with a thick pure white contour line so the silhouette pops off the background.",
        "Replace the cyan highlights with plain neutral gray because strong colored hues cannot depict three-dimensional volume accurately.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observable optical region on a matte white plaster sphere under warm red-orange key light to its most accurate color-and-value behavior.",
      pairs: [
        [
          "Direct highlight facing the red-orange lamp",
          "Highest value tinted subtly toward pale warm peach-orange",
        ],
        [
          "Terminator / core shadow turning away from the lamp",
          "Deepest value band where direct key light ceases and cool neutral-gray contrast peaks",
        ],
        [
          "Reflected light on the shadowed underside near a neutral tabletop",
          "Slightly lighter than the core shadow yet strictly darker than any directly lit plane",
        ],
        [
          "Ambient shadow side catching faint cool room fill",
          "Lower value shifted gently cooler toward muted slate-violet relative to the warm light",
        ],
      ],
    },
    check: {
      prompt:
        "An artist holds a small neutral gray spot-checker card with a punched peephole up against a white linen cloth bathed in magenta stage lighting. Why does isolating a tiny patch through the card immediately help color mixing?",
      choices: [
        "The card reflects extra magenta bounce light onto the linen so highlights become brighter to photograph.",
        "Isolating one spot suppresses color constancy, letting the eye compare true observed hue and value directly against neutral gray.",
        "Viewing through a peephole removes all shadow gradations so the cloth can be painted in one flat local hue.",
      ],
      correct: 1,
    },
    reteach:
      "Your brain is an overly helpful auto-white-balance filter: look at a white coffee mug beside a red neon sign, and your mind insists, 'That mug is white,' tempting your brush straight toward titanium white. To outsmart that reflex, squint down until only two big value families remain—lit side versus shadow side—and judge every mixture relative to the surrounding environment. Keep your value ladder rock-solid so the cube or sphere still turns solidly in space if photographed in black and white, then tune the hue temperature so the lit planes carry the lamp's color while shadows answer with quiet complementary or ambient bounce tones.",
    transfer: {
      setting: "for a theatrical set-lighting design board",
      prompt:
        "A high-school stage designer paints a gouache lighting rendering of white limestone columns during a nocturnal scene lit by cool teal moonlight from above and a dim warm lantern glowing near the floor. Which color hierarchy makes the architectural columns look convincingly lit rather than painted in stripes?",
      choices: [
        "Paint upper planes in luminous pale teal, drop into muted indigo core shadows, and restrict warm ochre bounce strictly to lower undersides facing the lantern.",
        "Keep the entire stone shaft in uninflected neutral dove gray while brushing soft translucent white light beams floating beside the architectural edges.",
        "Divide the limestone columns horizontally into solid turquoise above and vivid orange below at matching brightness so both stage lights register equally.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two juniors paint the same still life of a white plaster bust and gray cube under emerald-green directional light. Hannah mixes luminous pale green-white for lit planes, deep muted reddish-charcoal for shadowed planes, and preserves crisp planar value shifts across nose, brow, and cube edges. Trevor paints the bust pure white with gray shadows and brushes translucent green streaks around the background wall. Whose study convincingly renders colored light on neutral form?",
      choices: [
        "Trevor's study, because keeping the plaster pure white reminds viewers of the bust's true material identity.",
        "Both studies equally, because emerald light only affects glossy surfaces rather than matte plaster.",
        "Hannah's study, because the green illumination transforms lit planes while shadow shifts and intact value modeling preserve solid neutral geometry.",
      ],
      correct: 2,
      rubric: {
        what: "observing and painting neutral white or gray objects under colored light while keeping three-dimensional form believable",
        notYet:
          "Paints neutral objects in uninflected white and gray due to local-color bias, or washes uniform flat color over planes so three-dimensional value structure collapses.",
        partly:
          "Tints lit planes with the light source's hue and maintains basic shading, though shadow temperatures or reflected-light values occasionally break planar believability.",
        yes:
          "Renders neutral forms under colored light convincingly by integrating incident hue on lit planes, tuned ambient shadow shifts, and disciplined value modeling across solid geometry.",
      },
    },
  },

  "aivo.art.11.place-own-practice": {
    materials:
      "artist research dossier, side-by-side visual comparison board, attribution and cultural-respect checklist, and studio dialogue mapping organizer",
    stimulus:
      "Artist Dialogue Mapping — Eleventh-Grade Mixed-Media Series ('Refuse as Relic'). Interlocutor 1: El Anatsui (contemporary Ghanaian sculptor) — transforms thousands of flattened aluminum bottle tops stitched with copper wire into monumental shimmering wall tapestries linking trade histories and reuse. Interlocutor 2: Seventeenth-Century Dutch Pronk Still-Life Painters — staged exotic luxury vessels and imported goods in theatrical chiaroscuro to probe material excess and impermanence. Student's Own Departure: Sews discarded aluminum takeout trays into intimate, hand-sized domestic shrine boxes lit from within rather than monumental wall drapes or oil canvases.",
    teach:
      "No serious studio practice exists in isolation; artists continually converse with predecessors and contemporaries across cultures and eras. Placing your own work in artistic dialogue means naming two or more specific artists or traditions that inform your current questions, showing concrete formal, material, or conceptual links—such as how you adapt a compositional strategy, material ethic, or spatial grammar—and equally clarifying where your work departs into its own voice. Authentic dialogue also practices ethical attribution: crediting specific makers and living cultural lineages accurately rather than flattening non-Western traditions into anonymous 'exotic' inspiration or copying another artist's trademark forms without transformation.",
    guided: {
      prompt:
        "Examining the 'Refuse as Relic' dialogue mapping stimulus, why does pairing El Anatsui with seventeenth-century Dutch still-life painting effectively situate the student's stitched takeout-tray shrines?",
      choices: [
        "Because naming one living global sculptor alongside one European historical movement automatically fulfills minimum citation counts for art essays.",
        "Because each named reference illuminates one real aspect—repurposed aluminum materiality and consumption critique—while marking a clear intimate departure.",
        "Because the student replicates El Anatsui's exact copper-stitched hanging scale using flattened commercial bottle caps arranged in matching vertical bands.",
      ],
      correct: 1,
      hint: "Notice how each reference connects to a specific formal or conceptual choice while leaving room for the student's own distinct transformation.",
    },
    practice: {
      prompt:
        "In an artist statement draft, a student writes, 'My ink landscapes are inspired by Van Gogh and traditional African art because both have lots of energy.' What two weaknesses keep this statement from establishing a credible artistic dialogue?",
      choices: [
        "It mentions more than one influence in a single sentence and avoids naming museum accession numbers.",
        "It connects landscape painting to sculpture rather than restricting influences exclusively to fellow ink painters.",
        "It treats an entire continent's diverse living traditions as one unnamed monolith and fails to trace specific formal or conceptual links to concrete works.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each studio-statement practice as demonstrating authentic artistic dialogue or superficial name-dropping and uncredited imitation.",
      pairs: [
        [
          "Comparing one's own cropped silhouette compositions to Kara Walker's cut-paper narratives while explaining a shift toward architectural shadows",
          "Authentic artistic dialogue",
        ],
        [
          "Listing five famous museum artists in an opening paragraph without linking any of their techniques or questions to the actual portfolio",
          "Superficial name-dropping or imitation",
        ],
        [
          "Tracing one's layered textile collage rhythm to Romare Bearden's photogram cuts and Gee's Bend quiltmakers' improvisational piecing with proper attribution",
          "Authentic artistic dialogue",
        ],
        [
          "Reproducing a contemporary illustrator's exact character pose and palette verbatim and labeling it a personal tribute",
          "Superficial name-dropping or imitation",
        ],
      ],
    },
    check: {
      prompt:
        "Why is articulating how your work *departs* from your chosen artistic interlocutors just as vital as showing what you share with them?",
      choices: [
        "Showing points of departure demonstrates active critical conversation and personal agency rather than passive stylistic mimicry.",
        "Art history requires proving that every older movement your work references had serious aesthetic flaws.",
        "Stating departures lets a student avoid crediting historical artists whose techniques were borrowed directly.",
      ],
      correct: 0,
    },
    reteach:
      "Think of artistic dialogue like joining a seminar table already mid-conversation. If you sit down and repeat another speaker's exact sentence word for word, you are echoing, not conversing; if you talk without acknowledging anyone else at the table, you miss rich context. Pick two specific artists or documented traditions whose work genuinely intersects yours—say, Dorothea Lange's low-angle documentary framing and Doris Salcedo's use of domestic furniture to mark absence. Put reproductions beside your own study and fill in two concrete columns: 'Where our formal or conceptual commitments meet' and 'Where my materials, vantage, or contemporary context push the conversation somewhere new.'",
    transfer: {
      setting: "for a college portfolio interview board",
      prompt:
        "During a pre-college portfolio interview, a faculty reviewer asks which artists inform your stacked cardboard architectural sculptures. You admire Louise Nevelson's monochromatic wood assemblages and Rachel Whiteread's cast interior voids. Which response articulates a substantive artistic dialogue?",
      choices: [
        "Explain that you keep reproductions of both sculptors taped above your studio desk because reading their biographies inspires your personal studio discipline.",
        "State that you avoid examining established sculptors closely so your stacked cardboard buildings remain completely independent of historical art movements.",
        "Link Nevelson's boxed monochromatic unity to your unified matte surfaces, while noting Whiteread's cast voids inspired inverting cartons to expose shipping labels.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two juniors present lineage boards situating their textile-and-photography work. Mei pairs her hand-stitched family portraits with Faith Ringgold's story quilts (shared narrative cloth borders) and Cindy Sherman's staged self-portraiture (performed persona), noting that her own translucent organza layers invite light through rear projections unlike either predecessor. Gavin pastes portraits of Picasso and Banksy beside his charcoal sneakers with a note saying 'Both artists broke boundaries like I do.' Whose board substantiates genuine artistic dialogue?",
      choices: [
        "Gavin's board, because pairing a twentieth-century modernist with a contemporary street artist covers a wider historical range.",
        "Mei's board, because it demonstrates concrete formal and conceptual intersections with two named practices while specifying her own material departure.",
        "Both boards equally, because citing well-known artists signals awareness of global art history.",
      ],
      correct: 1,
      rubric: {
        what: "situating personal studio practice in documented dialogue with two or more named artists or traditions, showing both connections and departures",
        notYet:
          "Drops famous artist names or broad cultural labels without demonstrating concrete formal, material, or conceptual ties to the student's actual work.",
        partly:
          "Identifies two relevant artists or traditions and notes general shared themes, though specific visual connections or clear points of personal departure remain thin.",
        yes:
          "Maps concrete formal, material, and conceptual intersections with two or more accurately attributed artists or traditions while articulating how the student's own choices advance or depart from them.",
      },
    },
  },

  "aivo.art.11.push-unconventional-framing": {
    materials:
      "two L-shaped matte black cropping viewfinders, contact sheet of six framing trials, camera or charcoal sketchbook, and written framing-defense prompt card",
    teach:
      "The four edges of a frame are not passive fences; they exert magnetic pressure on every shape inside them. Pushing into unconventional framing—such as slicing a figure cleanly along the edge, pushing the primary subject far into a corner, or cropping dramatically close so recognizable context slips off-canvas—forces viewers to construct what lies beyond the border. Testing multiple extreme crops of the exact same subject before choosing one prevents arbitrary shock tactics. The strongest demanding frame earns its keep when border tension, cropped forms, and asymmetrical counterweight sharpen narrative suspense, intimacy, or spatial dynamism in ways a safe centered layout cannot.",
    guided: {
      prompt:
        "A photographer tests five radical crops of a violinist rehearsing backstage. Crop A slices off the top of the violin scroll and half the musician's shoulder so only arched fingers, horsehair bow, and tense jawline fill the left border while dark empty curtain fills the right. What makes Crop A a compelling demanding frame?",
      choices: [
        "The tight off-center crop intensifies physical concentration on bow pressure while the dark right void suggests the unseen auditorium waiting beyond the wing.",
        "Cropping off part of an instrument is automatically superior because conventional portraits always look predictable.",
        "Leaving seventy percent of the print black reduces ink usage while keeping the violinist's entire posture centered.",
      ],
      correct: 0,
      hint: "Evaluate what emotional and narrative tension the sliced instrument and asymmetrical dark curtain generate together.",
    },
    practice: {
      prompt:
        "Testing extreme crops of an elderly cyclist pausing at a crosswalk, a student notices that slicing straight through the cyclist's ankles right at the bottom border feels accidental, whereas cropping boldly across mid-thigh and handlebars feels deliberate and kinetic. Why does the second cut read more convincingly?",
      choices: [
        "Extreme framing rules prohibit ever showing bicycle tires or pavement markings inside a vertical composition.",
        "Ambiguous barely-clipped edges look like careless miscalculation, whereas decisive structural cuts clearly harness the border to propel implied motion off-frame.",
        "Viewers automatically dislike human feet in contemporary drawings regardless of how the rest of the figure is positioned.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each unconventional framing test to the visual dynamic it introduces when defended deliberately.",
      pairs: [
        [
          "Pushing a lone runner into the far right edge with long empty asphalt trailing behind",
          "Emphasizes distance already covered and imminent departure from the frame",
        ],
        [
          "Cropping tightly into a crowded subway window so half-figures bleed past all four borders",
          "Heightens claustrophobic compression and immersion inside the crowd",
        ],
        [
          "Placing the horizon line in the top eighth so tilted shadow diagonals dominate below",
          "Weights psychological heaviness onto the ground plane rather than open sky",
        ],
        [
          "Allowing an extreme foreground beam to bisect a distant subject off-center",
          "Creates voyeuristic barrier tension and sharp foreground-to-background depth",
        ],
      ],
    },
    check: {
      prompt:
        "After generating six extreme framing trials of a still life of rusted garden shears and glass jars, which criterion should guide selecting the single strongest frame to develop at full scale?",
      choices: [
        "Select the frame whose sliced edges, directional lines, and asymmetrical negative space align tightly with the mood you intend to argue in writing.",
        "Choose whichever thumbnail crops away the largest percentage of the original objects so the final piece feels most abstract.",
        "Pick the trial with the fewest edges touching the frame border so viewers do not experience visual tension.",
      ],
      correct: 0,
    },
    reteach:
      "Slide two black L-shaped paper mats across one printed photograph or master study and notice how instantly the story transforms. Move the mats so the subject sits comfortably near center and the scene reads calm and documentary; push the subject hard against one border facing outward and tension spikes immediately; crop boldly across an architectural arch so the viewer's mind finishes the curve outside the page. Always generate at least four genuinely different extreme options—varying margin weight, diagonal entry, and cut points—then test which single option sharpens your subject's emotional stakes rather than simply looking clipped by mistake.",
    transfer: {
      setting: "for a documentary photography zine layout",
      prompt:
        "You are sequencing a photo essay about night-shift municipal bus mechanics. For the opening full-bleed spread, you compare a centered wide shot of the garage against an extreme low off-center crop where a massive raised bus axle slices across the top edge while a mechanic's gloved hand reaches upward from the lower corner. Which written pitch justifies keeping the extreme crop?",
      choices: [
        "The wide centered garage shot shows too many tools neatly arranged, which makes the zine feel overly informative.",
        "Extreme off-center crops should always replace wide establishing shots on every page of a documentary publication.",
        "The looming overhead axle and corner-anchored reach dramatize the sheer mechanical weight and human precision of night-shift repair work.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two juniors submit extreme-crop framing studies of a sunlit greenhouse staircase plus written cases. Jordan tests five radically varied L-mat thumbnails and keeps an off-center vertical crop where iron balusters slash diagonally off the upper-left corner, defending how the tight ascent mirrors breathless vertical height. Casey tests one safe centered sketch, zooms in slightly to clip a railing tip, and writes that clipping edges makes any drawing edgier. Whose process demonstrates strong unconventional framing?",
      choices: [
        "Casey's process, because keeping the staircase nearly centered prevents viewers from feeling visually disoriented.",
        "Jordan's process, because iterative radical tests yield a decisive off-center frame backed by a concrete visual argument.",
        "Neither process, because staircases can only communicate depth when both landing floors sit fully inside the frame.",
      ],
      correct: 1,
      rubric: {
        what: "testing extreme crops and off-center placements iteratively and defending the strongest framing choice with formal reasoning",
        notYet:
          "Makes minimal shifts from centered placement or clips edges accidentally without comparing multiple extreme trials or justifying the framing effect.",
        partly:
          "Generates several unconventional crops and chooses a bold placement, though border tangents remain unresolved or the written case stays general.",
        yes:
          "Tests distinct extreme crops and off-center placements systematically, retains the most compelling structural frame, and defends clearly how its border tension intensifies meaning.",
      },
    },
  },

  "aivo.art.11.repeat-personal-motifs": {
    materials:
      "three related studio works in progress, personal visual-vocabulary inventory sheet (marks, shapes, palette chips, textures), and wall-pinup comparison space",
    teach:
      "Viewers recognize an artist's voice across a gallery wall before reading a single name plaque because a cohesive visual vocabulary threads through the work. Carrying a chosen set of recurring elements—such as a distinctive dry-brush scribble, crisp stepped architectural triangles, raw linen reserve borders, or a recurring slate-and-ochre anchor—binds three distinct pieces into one unmistakable artistic sensibility. The craft lies in calibrating continuity against variation: repeat enough structural DNA that the trio unmistakably belongs to the same maker, while shifting scale, composition, and emotional register so each piece stands independently rather than repeating one tired formula.",
    guided: {
      prompt:
        "An eleventh-grade printmaker creates three different scenes—a transit station, a rooftop water tower, and a kitchen sink—united by diagonal carved hatch rhythms, notched rectangular frames, and Prussian blue ink over warm cream paper. Why do these diverse subjects still read unmistakably as one voice?",
      choices: [
        "Because all three subjects depict everyday objects made of metal or ceramic rather than living figures.",
        "Because the shared mark-making cadence, recurring border motif, and consistent ink-paper pairing weave a coherent visual vocabulary across varied imagery.",
        "Because the printmaker stamped an identical signature logo in bright neon ink across the center of each sheet.",
      ],
      correct: 1,
      hint: "Focus on the recurring formal elements—marks, shapes, and palette—that stay consistent even when the depicted setting changes.",
    },
    practice: {
      prompt:
        "When reviewing three mixed-media paintings meant to form a unified suite, a student realizes Pieces 1 and 2 share crisp stitched grid lines, muted terracotta washes, and torn geometric paper triangles, while Piece 3 abandons all three in favor of glossy neon airbrushing and rounded cartoon clouds. What adjustment restores a unified voice without making Piece 3 a copy?",
      choices: [
        "Reintroduce the stitched grid cadence, terracotta anchor tones, and angular paper motifs into Piece 3 while keeping its distinct composition and focal subject.",
        "Repaint Pieces 1 and 2 as exact copies of Piece 3's layout so every work shares identical proportions.",
        "Hang Piece 3 in a separate hallway and claim the visual break proves complete creative unpredictability.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each studio strategy across a three-work suite as strengthening a recognizable visual voice or collapsing into either monotony or disconnection.",
      pairs: [
        [
          "Carrying serrated charcoal contour marks and burnt-sienna accents across a portrait, an interior, and a landscape",
          "Builds cohesive voice with variation",
        ],
        [
          "Translating one signature stepped-arch motif from foreground silhouette in Work 1 to subtle background rhythm in Work 3",
          "Builds cohesive voice with variation",
        ],
        [
          "Tracing the exact same still-life composition three times using identical lighting and placement",
          "Collapses into formulaic monotony",
        ],
        [
          "Switching completely between hyperreal graphite, psychedelic marker graffiti, and minimal clay tiles across the three works",
          "Breaks into visual disconnection",
        ],
      ],
    },
    check: {
      prompt:
        "How does varying the *scale* and *density* of a recurring personal motif—such as hand-stamped botanical seed pods—strengthen a three-piece ceramic series?",
      choices: [
        "It disguises the motif so thoroughly that viewers cannot tell the three ceramic vessels share the same maker.",
        "It eliminates the need to maintain consistent clay body color or glaze harmony across the trio.",
        "It keeps the motif fresh and structurally responsive to each vessel's silhouette while preserving instant visual kinship across the set.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a personal visual vocabulary like a filmmaker's signature lens choices, pacing, and color grade across three distinct chapters: the scenes change, yet you immediately know whose film you are watching. Before starting a three-work set, write a concise 'vocabulary contract' naming three recurring ingredients—one mark-making habit, one recurring shape or structural motif, and one limited color-surface relationship. Pin all three works side by side mid-process and inspect them from ten feet away: if one piece feels like a guest from another studio, bring back at least two of your signature anchors while letting the subject and spatial layout stay freshly invented.",
    transfer: {
      setting: "for a neighborhood bookstore window showcase",
      prompt:
        "An independent bookstore commissions three hanging illustration panels representing poetry, natural history, and local archives. You want passersby to recognize immediately that all three panels belong to one artist's unified series while clearly distinguishing each genre. Which design plan balances unity and distinction?",
      choices: [
        "Maintain one signature woodcut cross-hatching rhythm, hand-lettered border geometry, and limited indigo-ochre-bone palette while tailoring central emblems and spatial layouts to each genre.",
        "Use a completely unrelated illustration medium, border style, and color system for each panel so every bookstore section feels fiercely separate.",
        "Print the exact same botanical tree engraving on all three panels and swap only the small genre word printed at the bottom corner.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two juniors pin up three-work suites to demonstrate a cohesive visual vocabulary. Mateo connects a bridge study, a stairwell interior, and a hands portrait using crisp angular palette-knife planes, raw graphite underdrawing peeks, and muted slate-vermilion color anchors, shifting format and mood across each piece. Talia submits one pointillist flower study, one bold pop-art comic panel, and one misty watercolor seascape. Whose suite achieves a unified personal voice?",
      choices: [
        "Talia's suite, because mastering three wholly separate art movements proves stronger versatility than repeating formal anchors.",
        "Both suites equally, because hanging any three artworks side by side with matching white frames creates a unified voice.",
        "Mateo's suite, because a consistent family of mark-making, underdrawing, and color choices unites three distinct subjects without monotony.",
      ],
      correct: 2,
      rubric: {
        what: "carrying a defined family of marks, shapes, and color/surface choices across three related works so they cohere as one artistic voice",
        notYet:
          "Varies visual language randomly so works appear disconnected, or duplicates one identical layout without inventive variation.",
        partly:
          "Repeats one obvious element such as color across three works, though mark-making, shape language, or structural rhythm drift between pieces.",
        yes:
          "Carries a distinctive set of recurring marks, motifs, and surface/color anchors thoughtfully across three varied works so they read unmistakably as one cohesive voice.",
      },
    },
  },

  "aivo.art.11.stage-viewing-order": {
    materials:
      "value-scale grayscale viewer, three-tier hierarchy overlay tracing sheets, sharp and soft charcoal/blending tools, and master composition analysis prints",
    teach:
      "Viewers do not absorb a complex artwork all at once; their eyes travel through a staged sequence of stops—first look, second look, and third look. Advanced artists choreograph that viewing order deliberately by coordinating three levers together: value contrast, edge sharpness, and detail density. Where all three peak simultaneously—strongest light-against-dark contrast, crisply defined edges, and intricate surface detail—the viewer's eye locks on first. Assigning moderate contrast and directional lines to the second read, and compressing values with softened edges and simplified shapes in tertiary background zones, keeps the visual tour effortless instead of chaotic.",
    guided: {
      prompt:
        "In a charcoal interior of a cluttered music workshop, the artist wants the viewer to look first at a sunlit violin body on the workbench, second at the luthier's hands reaching for a chisel, and third at hanging wooden ribs along the rear wall. How should value, edge, and detail be coordinated across those three zones?",
      choices: [
        "Render the rear wall ribs with razor-sharp black-white outlines and detailed woodgrain so the eye anchors at the back before traveling forward.",
        "Give the violin, hands, and hanging ribs identical black-against-white contrast and sharp edges so viewers can invent their own viewing path.",
        "Give the sunlit violin peak value contrast, crispest edges, and tight detail; moderate contrast and selective crispness to the hands; and compressed dark midtones with soft simplified edges on the rear wall.",
      ],
      correct: 2,
      hint: "Align all three visual magnets—value jump, sharp edges, and micro-detail—strictly at Stop 1, stepping them down systematically for Stops 2 and 3.",
    },
    practice: {
      prompt:
        "During a three-second glance test, classmates report that their eyes keep snapping straight to an unimportant bright chrome doorknob near the right margin instead of the candlelit portrait face at center-left. What technical conflict hijacked the intended first read?",
      choices: [
        "Portraits positioned slightly left of center always lose visual weight whenever metallic fixtures appear indoors.",
        "The doorknob carries higher crisp-edge light-against-dark contrast than the face, pulling visual priority away from the planned primary focal area.",
        "Candlelit paintings should omit all room architecture completely so nothing exists outside the sitter's shoulders.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Assign each coordinated combination of value contrast, edge quality, and detail density to its planned role in a three-stage viewing hierarchy.",
      pairs: [
        [
          "Sharpest hard edges, starkest light-to-dark jump, and concentrated tactile intricacy",
          "First read (primary focal anchor)",
        ],
        [
          "Moderate value separation, selective firm contours, and directional gestures linking back to the main anchor",
          "Second read (secondary narrative stop)",
        ],
        [
          "Close-grouped low-contrast midtones, lost or softly blended edges, and broad simplified massing",
          "Third read (supporting atmosphere)",
        ],
        [
          "Accidental razor-sharp specular highlight isolated near an unimportant margin corner",
          "Competing distraction to subdue",
        ],
      ],
    },
    check: {
      prompt:
        "A painter squints at an acrylic streetscape until ninety percent of fine detail disappears, then notices the bright sunlit café awning (intended as Stop 2) merges into a single muddy gray block while tiny dark pedestrians in the far alley (intended as Stop 3) glare starkly against white fog. What adjustment restores the intended sequence?",
      choices: [
        "Open clean light-shadow contrast and crisp architectural edge accent on the awning while softening edges and compressing value jumps in the distant alley.",
        "Paint thin black ink outlines around every awning stripe, pedestrian jacket, and distant brick window equally.",
        "Increase detail density on the far pedestrians so viewers notice how carefully the background was observed.",
      ],
      correct: 0,
    },
    reteach:
      "Think of your artwork as a stage lit by three dimmers—Value Contrast, Edge Sharpness, and Detail Density. If you crank all three dimmers to 10 across the entire canvas, every prop shouts at once and the viewer's eye tires without knowing where to land. Do a quick 'three-tap test' with a classmate: cover the piece, uncover it for two seconds, and ask them to tap 1, 2, 3 where their eyes landed first, second, and third. Wherever an unintended corner steals Tap 1, turn down its edge crispness and narrow its light-dark gap; wherever your real focal point got skipped, sharpen its key edge and deepen the adjacent shadow.",
    transfer: {
      setting: "for a museum exhibition poster illustration",
      prompt:
        "You are illustrating a poster for an exhibition on ancient maritime navigation. Viewers need to read the brass astrolabe first, trace across a weathered star chart second, and register a distant tall ship silhouette third. Which hierarchy adjustment ensures the three-step sequence holds from twenty feet away?",
      choices: [
        "Render the distant tall ship in stark jet black against pure white sky while keeping the foreground brass astrolabe subdued in soft midtones.",
        "Focus peak specular contrast and fine engraving on the astrolabe, step down to medium-contrast chart lines, and veil the far ship in soft close-valued mist.",
        "Give the brass astrolabe, star chart calligraphy, and distant ship rigging identically razor-sharp ink outlines and equal highlight brightness across the poster.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors stage a twilight botanical still life intending viewers to read a luminous white lily first, a tilted terracotta vase second, and trailing ivy shadows third. Bianca concentrates bright highlight-against-deep-shadow contrast, crisp petal edges, and delicate stamens on the lily; gives the terracotta rim medium contrast and warm directional curve; and softens the trailing ivy into close-valued dark grays. Owen paints razor-sharp veins and bright white highlights on every background ivy leaf equal to the lily petals. Whose coordination guides a deliberate three-level viewing order?",
      choices: [
        "Owen's painting, because uniform crisp rendering across every leaf proves sustained patience across the full canvas.",
        "Both paintings equally, because bright white flowers automatically stay Stop 1 regardless of background contrast.",
        "Bianca's painting, because value jump, edge sharpness, and detail density step down together from primary lily to secondary vase to quiet tertiary ivy.",
      ],
      correct: 2,
      rubric: {
        what: "coordinating value contrast, edge sharpness, and detail density to direct a viewer's first, second, and third looks deliberately",
        notYet:
          "Distributes high contrast, sharp edges, and dense detail uniformly or randomly so competing areas fracture any clear viewing sequence.",
        partly:
          "Establishes a clear first focal point through one lever such as brightness, though edge control or secondary-to-tertiary pacing remains uneven.",
        yes:
          "Aligns value contrast, edge quality, and detail density across all three tiers so viewers reliably travel from primary anchor to secondary stop to supporting passages.",
      },
    },
  },

  "aivo.art.11.tailor-to-target": {
    materials:
      "printed submission brief specification sheet, digital image-sizing software, portfolio checklist spreadsheet, color-profile verification panel, and draft work list",
    stimulus:
      "Target Opportunity Brief — Regional Pre-College Fine Arts Intensive (Summer Application). Required Count: Exactly 8 works (minimum 2 completed directly from direct observation). Digital File Format: sRGB JPEG only, 1920–3000 px on longest dimension, max 4 MB per file, no watermarks or decorative borders. Naming Spec: LastName_01_Title.jpg through LastName_08_Title.jpg. Text Requirement: One 150-word artist statement plus structured slide list (Title, Medium, H × W inches, Year).",
    teach:
      "An impressive body of studio work can still be disqualified or misread when submitted in a generic folder that ignores a specific opportunity's requirements. Every college admissions board, juried contest, internship, or grant panel designs its brief around concrete screening criteria—exact image counts, required observational or thematic components, pixel dimensions, color space, file size caps, naming conventions, and statement word limits. Tailoring a portfolio accurately means auditing both curatorial fit (selecting the works that speak most convincingly to that specific jury) and technical compliance (verifying every file specification before upload so nothing gets rejected, compressed awkwardly, or stripped of metadata).",
    guided: {
      prompt:
        "Auditing a draft upload folder against the Regional Pre-College Fine Arts Intensive brief in the stimulus, which issue would cause immediate technical or eligibility noncompliance?",
      choices: [
        "Submitting ten files exported as 12 MB CMYK PNGs named final_art_v2.png with zero works drawn from direct observation.",
        "Submitting eight sRGB JPEGs sized at 2400 px on the longest side, each under 3 MB, including three charcoal studies from life.",
        "Pairing a 142-word artist statement with a complete inventory listing titles, media, inch dimensions, and completion years.",
      ],
      correct: 0,
      hint: "Compare work count, observational requirement, color profile/file type, file size limit, and naming format directly against the brief.",
    },
    practice: {
      prompt:
        "A student is applying simultaneously to an industrial product-design scholarship and a fine-art printmaking biennial. Both ask for ten works. Why is submitting the exact same ten-piece folder to both opportunities a weak portfolio strategy?",
      choices: [
        "Submitting identical portfolio files to two separate scholarships simultaneously violates international visual copyright regulations.",
        "Selection juries prohibit submitting artworks completed earlier than the exact calendar month listed on the contest application.",
        "Each jury evaluates distinct criteria—iterative functional design for industrial work versus edition mastery for printmaking—requiring tailored curation.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each requirement commonly found in a portfolio target brief to the concrete verification check that ensures full compliance.",
      pairs: [
        [
          "Pixel dimension cap (1920–3000 px) and file weight limit (< 4 MB)",
          "Inspect export resolution and byte size on every file before uploading",
        ],
        [
          "Color space specification (sRGB JPEG, no embedded borders or watermarks)",
          "Convert working files to sRGB, crop cleanly to artwork edges, and disable overlays",
        ],
        [
          "Mandatory inclusion of at least two direct-observation studies",
          "Curate two strong life drawings or still lifes from real three-dimensional setup rather than photo copies",
        ],
        [
          "Strict filename sequence and 150-word statement ceiling",
          "Rename files to the exact pattern and run an exact word-count check before export",
        ],
      ],
    },
    check: {
      prompt:
        "An applicant's strongest digital painting measures 1000 × 700 px and has a glossy decorative gold frame added around the image border. Before submitting to the brief in the stimulus, what revision is needed?",
      choices: [
        "Stretch the low-resolution file to 3000 px and leave the gold border intact to suggest gallery framing.",
        "Export cleanly from the high-resolution master canvas at 2400 px on the longest side in sRGB JPEG after stripping the decorative frame.",
        "Convert the file to a multi-page PDF with extra biographical footnotes to offset the smaller image size.",
      ],
      correct: 1,
    },
    reteach:
      "Treat a portfolio brief like an architectural specification sheet: every line exists for a reason, and jury portals routinely filter out non-compliant uploads automatically before a human reviewer even views the art. Print or highlight the brief line by line to build a four-column pre-flight checklist: Curatorial Fit (mission & required genres), Count & Order (exact piece count and opening/closing anchors), File Specs (format, color space, pixel size, MB cap, exact filename), and Written Docs (word limit & complete dimensions). Checking each item calmly against the live files protects your studio work from avoidable technical penalties.",
    transfer: {
      setting: "for a state youth environmental art contest",
      prompt:
        "A statewide environmental arts competition asks for three works addressing local watershed stewardship, sized to 1800 px square or proportional JPEG in sRGB, with a 100-word ecological caption per work. You have fifteen studio pieces ranging from portraits to river charcoal studies. Which preparation plan meets the brief accurately?",
      choices: [
        "Upload your five favorite studio pieces including two portraits so the jury sees your broadest skill range beyond rivers.",
        "Submit three uncompressed 25 MB TIFF files of river studies paired with a single 400-word general manifesto covering all three.",
        "Curate your three strongest watershed-related works, export clean sRGB JPEGs sized to 1800 px longest edge, and write three crisp captions under 100 words each.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two juniors prepare submissions for the Pre-College Fine Arts Intensive brief. Amara selects eight cohesive pieces including three direct-observation charcoal and oil studies, exports clean borderless 2400 px sRGB JPEGs under 3 MB named `Patel_01_Title.jpg` through `Patel_08_Title.jpg`, and attaches a 148-word statement plus full inch dimensions. Zack uploads eleven raw phone photos named `IMG_4021.HEIC` showing studio tabletop clutter around the edges and pastes a 380-word essay from an English class. Whose submission satisfies the target brief?",
      choices: [
        "Amara's submission, because curation, direct-observation count, technical file specs, naming conventions, and statement limits all match the brief cleanly.",
        "Zack's submission, because supplying eleven images instead of eight gives reviewers bonus evidence of studio productivity.",
        "Both submissions equally, because selection committees routinely reformat files and trim essays on applicants' behalf.",
      ],
      correct: 0,
      rubric: {
        what: "tailoring portfolio curation, file formats, naming conventions, and written metadata accurately to a specific opportunity brief",
        notYet:
          "Submits an unedited general folder that misses piece counts, required genres, file specifications, or written length limits.",
        partly:
          "Aligns curated works reasonably with the target opportunity, though one or more technical file specs, naming formats, or statement constraints remain out of spec.",
        yes:
          "Curates works strategically for the target audience and verifies exact compliance across work count, required criteria, dimensions, color space, file naming, and accompanying text.",
      },
    },
  },

  "aivo.art.11.test-before-committing": {
    materials:
      "clay glaze test tiles, paper and fabric swatch strips, relief proof sheets, varnish compatibility scraps, studio safety/ventilation data sheet, and test-log notebook",
    teach:
      "Experienced studio artists never gamble weeks of careful carving, throwing, or drawing on an untested chemical or material step. Running small controlled proofs—glaze test tiles on the exact clay body, relief ink-viscosity pull strips, archival varnish brush-outs over dried media, or dye-bath swatches—turns costly surprises into reliable data. An effective pre-commitment test mirrors the real conditions of the final piece (same substrate, same drying interval, same firing cone or press pressure), isolates one variable at a time, documents every measurement alongside studio safety/ventilation requirements, and actually governs whether you proceed or adjust.",
    guided: {
      prompt:
        "A ceramicist has spent three weeks sculpting an intricate hollow stoneware vessel and wants to layer an iron-saturated glaze over a matte white slip at Cone 6. Before glazing the vessel itself, which test tile protocol yields dependable guidance?",
      choices: [
        "Paint the glaze onto a scrap of smooth low-fire earthenware and fire it at Cone 04 to preview the color quickly.",
        "Apply the exact white slip and iron glaze at three measured thicknesses onto upright textured test tiles made from the same stoneware clay body, fired to Cone 6 alongside witness cones.",
        "Mix the iron glaze directly into the slip bucket without testing because both materials come from the same commercial brand.",
      ],
      correct: 1,
      hint: "Reliable trials must duplicate the actual clay body, surface orientation, layer thickness, and firing temperature of the finished piece.",
    },
    practice: {
      prompt:
        "Before spraying a final archival fixative over a large colored-pencil and pastel drawing on cotton rag paper, a student tests the spray on a tiny matching scrap showing their darkest Prussian blue and lightest ochre passages. After drying, the Prussian blue darkens two value steps and speckles slightly. What is the disciplined studio response?",
      choices: [
        "Adjust spray distance, try lighter misted passes or a tested non-darkening fixative on a second scrap, and withhold spraying the finished drawing until a clean proof passes.",
        "Spray the finished drawing heavily anyway so the entire surface darkens evenly rather than only in one spot.",
        "Skip testing fixatives in the future because test scraps only introduce extra hesitation before deadlines.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each studio medium and final-stage risk to the small pre-commitment proof that best prevents irreversible damage.",
      pairs: [
        [
          "Multi-layer screenprint ink adhesion and opacity on dark heavyweight fabric",
          "Single-pass versus flash-cured double-pass swatch strip on matching scrap textile",
        ],
        [
          "Potential pigment bleeding when applying solvent varnish over mixed acrylic and ink",
          "Cross-brushed isolation-coat and varnish test strip on identical primed scrap board",
        ],
        [
          "Glaze running off vertical ceramic ribs onto kiln shelves during high-fire melting",
          "Upright grooved test tile with measured dip times seated on a clay cookie",
        ],
        [
          "Paper buckling or ink feathering before pulling a final etching edition",
          "Damp-pack proof pull checking blotter moisture and blanket pressure on one scrap sheet",
        ],
      ],
    },
    check: {
      prompt:
        "During an indigo fabric-dyeing trial, a student changes water temperature, soda-ash ratio, fabric fiber content, and immersion duration all at once between Swatch A and Swatch B. Why does this undermine the proof's usefulness?",
      choices: [
        "Changing four variables at once produces richer indigo hues than controlled dyeing recipes ever achieve.",
        "Because multiple variables shifted simultaneously, the artist cannot isolate which single adjustment caused the resulting color difference.",
        "Natural indigo dyes behave identically across cotton, linen, and polyester regardless of water chemistry.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a studio proof like a dress rehearsal with real lighting before opening night: small, inexpensive, and ruthlessly honest. Always build your proof on the *same* ground—same paper weight, same clay body, same primed panel—and label the back immediately in permanent pencil or ceramic underglaze pencil before you forget which swatch received two coats versus three. Keep studio safety integrated too: check SDS labels and proper ventilation or respirator use on every solvent, spray, or kiln material during the trial itself. When a proof reveals bleeding, cracking, or dull color, celebrate—that tiny swatch just saved your finished artwork.",
    transfer: {
      setting: "when preparing a school courtyard mural coating",
      prompt:
        "Your art club is painting an exterior brick mural that will face intense summer sun and rain. Before buying five gallons of paint and protective anti-graffiti clear coat, how should the team govern its material purchase?",
      choices: [
        "Prime, paint, and clear-coat a small inconspicuous brick test patch matching the wall's porosity, check cured adhesion, and confirm exterior VOC safety specs first.",
        "Order the full five gallons immediately based on indoor classroom paint performance because weathered brick and primed canvas absorb acrylic similarly.",
        "Skip masonry primer to conserve club budget for extra pigment tubes and plan to repaint any peeling brick sections during the following autumn.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two juniors prepare to apply walnut ink washes over primed birch panels for final triptychs. Keiko cuts three scrap birch strips primed identically, tests diluted wash ratios from 1:1 to 1:6 plus an acrylic matte barrier coat, logs drying streaks, and selects the 1:3 wash over matte medium for her final panels. Liam pours straight walnut ink directly onto his finished drawing on birch because the bottle color looked rich in the jar, causing uncontrolled pooling and lifted graphite. Whose workflow models proof-governed material control?",
      choices: [
        "Liam's workflow, because pouring straight from the bottle preserves authentic spontaneity that careful swatches suppress.",
        "Both workflows equally, because unexpected chemical pooling always improves contemporary mixed-media surfaces.",
        "Keiko's workflow, because matching-substrate proofs isolated wash behavior and barrier compatibility before risking the final triptych.",
      ],
      correct: 2,
      rubric: {
        what: "running controlled matching-substrate proofs (swatches, test tiles, or press proofs) and letting recorded results govern final material decisions",
        notYet:
          "Commits untested materials, coatings, or firing combinations directly to a finished work, or runs unrecorded trials unrelated to final substrate conditions.",
        partly:
          "Produces an initial swatch or test tile prior to the final piece, though variables are not labeled clearly or trial findings are only partly applied.",
        yes:
          "Executes labeled, substrate-matched proofs isolating key variables safely, logs observed outcomes, and bases final studio material decisions directly on proof evidence.",
      },
    },
  },

  "aivo.art.11.tune-signature-palette": {
    materials:
      "limited tube pigment set (4–5 chosen anchors plus white), palette swatch cards across high/mid/low value keys, grayscale viewer filter, and three sequential works",
    teach:
      "A signature personal palette gives a body of work instant chromatic identity, yet using the same five pigments blindly in identical proportions across every painting quickly drains life and legibility out of different subjects. Developing a recognizable palette across three works requires holding your core hue family constant—for example, indigo, burnt umber, dusty ochre, and a muted coral accent—while deliberately tuning value keys and proportion ratios to fit each image's lighting and spatial structure. A bright midday courtyard might lean heavily on high-value tinted ochre and chalky blue-gray with tiny dark accents, while a dusk interior pivots to deep umber-indigo shadows punctuated by small warm coral highlights—different moods, unmistakable shared DNA.",
    guided: {
      prompt:
        "A painter builds a signature four-pigment palette (Prussian blue, raw umber, yellow ochre, Venetian red, plus titanium white) for three paintings: a sunlit laundromat, a rainy evening bus stop, and a mid-day kitchen table. How can all three paintings stay clearly legible while reading as one recognizable palette?",
      choices: [
        "Keep identical fifty-fifty light-to-dark ratios and full straight-from-the-tube saturation across every canvas so viewers spot the four pigments instantly.",
        "Add bright fluorescent green and neon violet to the bus stop canvas so nocturnal lighting feels different from daylight.",
        "Hold the same four core pigments across all three works while shifting dominant value keys, neutral mixing proportions, and focal accent restraint to suit each scene's lighting.",
      ],
      correct: 2,
      hint: "Keep the pigment family steady while adjusting how light, dark, muted, or dominant each hue becomes for each lighting condition.",
    },
    practice: {
      prompt:
        "Reviewing Work 2 of a three-part series in a muted olive, slate-blue, and rust palette, a student photographs the painting in black and white and sees the main doorway and surrounding wall collapse into almost the exact same middle gray. Which palette tuning fixes legibility without breaking the series' chromatic identity?",
      choices: [
        "Swap the rust doorway for bright electric magenta so hue difference replaces missing tonal contrast.",
        "Separate the doorway and wall values cleanly—lifting the lit wall plane with warm tinted slate while deepening the doorway surround with darker muted olive-slate.",
        "Draw thick black felt-tip outlines around the doorway so identical midtones stay visually separated.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each lighting or compositional scenario to the best way to tune a recurring signature palette (ultramarine, burnt sienna, Naples yellow, ivory black, white) without abandoning it.",
      pairs: [
        [
          "High-key foggy harbor morning requiring airy spaciousness",
          "Expand pale tinted ultramarine-gray and soft Naples mist values, reserving dark sienna-black for tiny pier pilings",
        ],
        [
          "Low-key nocturnal diner interior with one glowing pendant lamp",
          "Let deep ultramarine-black shadows dominate eighty percent of the area while tuning warm sienna-Naples highlights at the focal table",
        ],
        [
          "Crowded mid-key greenhouse where overlapping leaves blur together",
          "Introduce crisp value separation between foreground warm yellow-greens and cooler recessed blue-grays mixed from the same anchors",
        ],
        [
          "Over-saturated trial where every hue competes loudly for first look",
          "Mute background mixes toward warm-cool neutral grays using complementary burnt sienna and ultramarine, saving peak chroma for one focal accent",
        ],
      ],
    },
    check: {
      prompt:
        "Why is checking a grayscale value study of all three paintings side by side an essential step when refining a personal signature palette?",
      choices: [
        "Grayscale inspection confirms whether viewers prefer traditional monochrome photography over color painting.",
        "Grayscale inspection verifies that every hue in the signature palette sits at equal middle brightness.",
        "Grayscale inspection strips away seductive hue harmony to expose whether value structure actually keeps forms legible in each work.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a signature palette like a string quartet playing three contrasting movements: the four instruments never change, yet volume, pacing, and which voice takes the melody shift dramatically from piece to piece. In painting, value does the structural heavy lifting while hue supplies the emotional signature. Mix three small key-charts from your chosen pigments—one high-key, one mid-key, and one low-key—before starting the trio. As you paint each canvas, check it through a smartphone black-and-white filter: if shapes read cleanly in grayscale and share your core pigment temperature DNA in color, your signature palette is working at a professional level.",
    transfer: {
      setting: "for a three-poster theater season identity",
      prompt:
        "A high-school theater department hires you to illustrate posters for three plays—a sunlit comedy, a stark winter tragedy, and a tense mystery—using one cohesive season palette of deep teal, burnt terracotta, bone white, and charcoal. How should you tune the palette across the three posters?",
      choices: [
        "Replace the unified four-color system on the comedy and mystery posters because one limited palette cannot support contrasting theatrical moods.",
        "Hold all four hues steady while letting airy bone-white and terracotta lead the comedy, deep charcoal-teal ground the tragedy, and sharp contrast focus the mystery.",
        "Print identical proportions of teal, terracotta, bone white, and charcoal at maximum saturation across all three posters so branding stays identical.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors exhibit three paintings meant to refine one personal palette (indigo, raw sienna, dusty rose, warm white). Sofia shifts Work 1 into a luminous high-key morning window, Work 2 into a dramatic low-key dusk porch, and Work 3 into crisp mid-key studio shadows—every piece stays clearly legible in grayscale while sharing unmistakable color kinship. Diego mixes the exact same mid-value muddy tan-blue across all three canvases so foreground subjects fade into walls. Whose trio successfully tunes a signature palette?",
      choices: [
        "Sofia's trio, because it preserves a recognizable core color family while adjusting value keys and proportions so each image stays structurally legible.",
        "Diego's trio, because holding identical mid-value blends across all three paintings maximizes visual uniformity across the wall.",
        "Neither trio, because professional artists should introduce at least twelve completely new tube pigments on every canvas.",
      ],
      correct: 0,
      rubric: {
        what: "refining one recurring personal palette across three works while tuning value structure and proportions so each image stays legible",
        notYet:
          "Abandons palette consistency across pieces, or locks all three works into flat, unvaried values that blur figure-ground legibility.",
        partly:
          "Maintains recognizable recurring hues across three paintings, though value separation or chroma proportion weakens legibility in at least one work.",
        yes:
          "Carries a distinctive recurring palette across three works while skillfully tuning value keys, neutral bridges, and accent proportions so every composition reads clearly.",
      },
    },
  },

  "aivo.art.11.write-comparative-review": {
    materials:
      "exhibition checklists and high-resolution reproductions of two works, point-by-point comparative thesis matrix, formal-evidence citation checklist, and published art-criticism excerpts",
    stimulus:
      "Exhibition Pairing — 'Urban Thresholds' Dual Review Notes. Work A: Clara Soto, Northbound Viaduct (2023), charcoal and graphite dust on heavyweight rag paper, 48 × 72 in. Features monumental low-angle concrete piers receding in stark chiaroscuro with zero human figures and meticulously erased shafts of dust-filled light. Work B: Malik Osei, Overpass Loom (2024), salvaged copper telegraph wire, hand-dyed indigo cotton strips, and rusted rebar hooks suspended from ceiling, 84 × 40 × 18 in. Casts shifting netted shadows across the gallery floor as visitors walk past.",
    teach:
      "A comparative art review does far more than staple two separate descriptions together with the word 'meanwhile.' Strong comparative criticism opens with a testable thesis—an interpretive claim that examining the two works side by side can actually verify or challenge—and organizes body paragraphs around analytical points of intersection such as material transformation, spatial scale, light behavior, and viewer participation. Every evaluative judgment must rest on cited visual evidence—titles, dates, dimensions, materials, and concrete gallery observations—showing readers *how* each work's formal choices generate a distinct experience rather than awarding arbitrary personal star ratings.",
    guided: {
      prompt:
        "Using the 'Urban Thresholds' exhibition pairing in the stimulus, which thesis statement sets up a genuinely testable comparative argument?",
      choices: [
        "Both Soto's Northbound Viaduct (2023) and Osei's Overpass Loom (2024) probe transit infrastructure, yet Soto's figureless chiaroscuro freezes architecture in silence while Osei's woven copper pulls moving viewers into civic repair.",
        "Clara Soto's large charcoal drawing and Malik Osei's suspended wire weaving are both compelling contemporary works inside 'Urban Thresholds,' though one hangs flat on a gallery wall while the other floats in midair.",
        "Malik Osei's Overpass Loom (2024) clearly outshines Clara Soto's Northbound Viaduct (2023) because assembling three-dimensional copper wire and dyed textiles demands more physical labor than drawing on rag paper.",
      ],
      correct: 0,
      hint: "Look for a claim that identifies shared thematic ground while advancing a concrete contrast in how formal/material decisions produce different viewer meanings.",
    },
    practice: {
      prompt:
        "An eleventh-grader drafts a comparative review of two ceramic exhibitions by writing three uninterrupted paragraphs solely about Exhibit A, followed by three paragraphs solely about Exhibit B, ending with 'Both artists clearly love clay.' How does reorganizing by analytical themes improve the critique?",
      choices: [
        "Removing all titles, dates, and materials keeps the review accessible to readers who prefer informal blog commentary.",
        "Writing shorter sentences about each exhibit guarantees both artists receive identical praise regardless of formal strength.",
        "Pairing both exhibits directly around shared criteria—such as vessel utility, surface glazing, and plinth staging—tests the thesis through side-by-side visual evidence.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each comparative-review draft sentence as advancing a well-evidenced critical claim or falling into weak, unsupported comparison.",
      pairs: [
        [
          "Where Soto's 48 × 72 inch charcoal drawing keeps viewers fixed behind a stationary perspective cone, Osei's suspended wire weave requires circling to read shifting floor shadows",
          "Evidenced comparative analysis",
        ],
        [
          "Soto used dark shadows to make people feel sad, while Osei picked colorful blue fabric so his corner of the room felt happier",
          "Unsupported surface generalization",
        ],
        [
          "By pairing raw salvaged copper wire with hand-dyed indigo strips, Osei counters the impersonal permanence evoked by Soto's erased concrete piers",
          "Evidenced comparative analysis",
        ],
        [
          "Both artists are clearly talented high-level makers whose exhibits deserve a strong recommendation from anyone visiting downtown",
          "Unsupported surface generalization",
        ],
      ],
    },
    check: {
      prompt:
        "Why must a rigorous comparative review cite accurate object data—artist name, italicized title, year, medium, and dimensions—early in the discussion?",
      choices: [
        "Exact citations anchor interpretive claims in verifiable physical facts—such as scale and material fragility—so readers can evaluate whether the critic's reading fits the actual works.",
        "Listing dimensions and years proves the reviewer copied the museum's official press release accurately without adding personal judgment.",
        "Formal citation blocks exist mainly to lengthen short gallery reviews to meet newspaper column quotas.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a comparative review like placing two lenses side by side to see each artwork more sharply than you could alone. Ask one crisp focusing question—for instance, 'How do both artists stage the viewer's physical relationship to urban memory?'—and let your answer become your thesis. Build each paragraph around a shared criterion (scale and vantage, material history, light and shadow), alternating cited visual details from Work A and Work B inside the same paragraph. Notice how every claim immediately becomes accountable: if you argue one piece feels confrontational while the other invites quiet contemplation, point straight to the exact dimensions, edge sharpness, or hanging height that produces that response.",
    transfer: {
      setting: "for a high-school arts journal exhibition column",
      prompt:
        "Your school arts magazine sends you to review two concurrent photography shows: one displaying tiny silver-gelatin darkroom contact prints behind museum glass, the other projecting wall-sized looping smartphone stills in a darkened room. Which comparative structure produces the sharpest published review?",
      choices: [
        "Interview only the darkroom photographer and treat the smartphone projection show as a brief footnote because prints feel more traditional.",
        "Frame a thesis around how print scale and display luminosity shape intimacy versus spectacle, weaving cited examples from both shows across criteria of viewing distance, surface materiality, and pacing.",
        "Summarize every single photograph in Show 1 chronologically before listing every slide in Show 2 so readers receive a complete catalog inventory.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two juniors submit comparative reviews of Soto's Northbound Viaduct and Osei's Overpass Loom. Tessa argues that both works interrogate transit corridors through contrasting physical stances—monumental graphic permanence versus fragile kinetic transparency—citing Soto's 48 × 72 inch erased light shafts alongside Osei's suspended copper shadows across unified point-by-point paragraphs. Kyle writes one summary of Soto, one summary of Osei, misstates Osei's medium as steel, and concludes both pieces 'make you think about cities.' Whose review demonstrates strong comparative criticism?",
      choices: [
        "Kyle's review, because keeping each artwork in its own separate section prevents confusing readers with two artists inside one paragraph.",
        "Tessa's review, because it advances a testable comparative thesis substantiated through accurate citations and point-by-point visual evidence.",
        "Neither review, because an objective art critic must avoid advancing any thesis or evaluative claim about exhibited works.",
      ],
      correct: 1,
      rubric: {
        what: "writing a comparative review of two works or exhibits organized around a testable thesis and accurately cited visual evidence",
        notYet:
          "Describes two works in disconnected summaries or offers vague personal opinions without a comparative thesis or accurate formal citations.",
        partly:
          "Presents a comparative claim and cites several relevant visual details from both works, though side-by-side synthesis or evidentiary depth stays uneven.",
        yes:
          "Develops an incisive, testable comparative thesis structured around shared analytical criteria, substantiating every judgment with accurate citations and close visual evidence from both works.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 (15 skills)
  // =========================================================================

  "aivo.art.12.argue-artistic-legacy": {
    materials:
      "chronological lineage map, high-resolution reproductions of paired historical and later works, exhibition catalog citations, and causal-evidence argument rubric",
    stimulus:
      "Lineage Dossier — Edo-Period Ukiyo-e Woodblock Prints and Late-Nineteenth-Century European Modernism. Foundational Works: Utagawa Hiroshige, Plum Estate, Kameido (1857) and Katsushika Hokusai, The Great Wave off Kanagawa (c. 1831) — flattened mineral color planes, radical foreground branch cropping, asymmetric diagonal voids, and elevated oblique vantage points. Documented Later Reception: Following the opening of Japanese ports in the 1850s and the 1867 Paris Exposition Universelle, Paris print dealers circulated ukiyo-e sheets among artists; Vincent van Gogh copied Plum Estate in oil (1887), and Mary Cassatt's ten drypoint-and-aquatint color prints (1890–1891) adopted flat pattern planes, crisp contour economy, and oblique domestic viewpoints directly after visiting the 1890 École des Beaux-Arts Japanese print exhibition.",
    teach:
      "Arguing how one artwork or movement reshaped subsequent art history demands far more than pointing out that Movement A occurred before Movement B. Chronological sequence alone never proves causation; an artistic legacy argument must demonstrate concrete formal, technical, or conceptual transmission backed by named works, exhibition records, artist writings, or direct material borrowing. Whether tracing how Bauhaus modular grid typography reshaped postwar Swiss graphic design, how Dada readymades opened the conceptual runway for late-twentieth-century institutional critique, or how Edo woodblock compositions transformed European printmaking, persuasive scholarship cites specific works on both ends of the bridge and clarifies what later makers transformed rather than merely copied.",
    guided: {
      prompt:
        "Drawing on the Edo woodblock lineage dossier in the stimulus, which claim best substantiates a documented artistic legacy rather than vague chronological similarity?",
      choices: [
        "Because Hokusai printed woodblocks decades before Mary Cassatt worked in Paris, every European print created after 1860 owes its subject matter entirely to Japanese landscapes.",
        "After studying Japanese woodblocks at the 1890 Paris exhibition, Mary Cassatt adopted flat aquatint planes, oblique domestic viewpoints, and compressed foreground cropping in her 1890–1891 color print suite.",
        "Both Hiroshige and Van Gogh enjoyed painting blooming trees outdoors, proving that artists across all centuries share identical instincts about nature.",
      ],
      correct: 1,
      hint: "Look for a documented historical pathway linking specific earlier visual strategies to named later works.",
    },
    practice: {
      prompt:
        "A senior writes an essay claiming Marcel Duchamp's 1917 readymade Fountain opened conceptual possibilities for late-twentieth-century installation art. Which pairing of specific evidence makes this legacy claim genuinely rigorous?",
      choices: [
        "Explaining how Duchamp shifted artistic authorship from hand-carved craft to institutional nomination and context, then tracing that exact mechanism into Fred Wilson's 1992 Mining the Museum curation of existing historical artifacts.",
        "Stating that Fountain shocked gallerygoers in 1917 and that many contemporary installations today also surprise casual museum visitors.",
        "Listing ten famous twentieth-century sculptors born after 1917 without describing how their actual works engaged readymade strategies or institutional framing.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each sentence from a Grade 12 art-history paper as providing substantiated legacy evidence or committing an unsubstantiated chronological leap.",
      pairs: [
        [
          "Bauhaus workshop syllabi by Josef Albers and László Moholy-Nagy migrated directly into Black Mountain College and postwar American industrial design curricula",
          "Substantiated legacy evidence",
        ],
        [
          "Kara Walker's monumental cut-paper panoramas deliberately invert nineteenth-century parlor silhouettes to confront historical myths of the antebellum South",
          "Substantiated legacy evidence",
        ],
        [
          "Impressionism preceded digital photography by over a century, which proves Monet directly inspired smartphone color filters",
          "Unsubstantiated chronological leap",
        ],
        [
          "Because Renaissance fresco painters used bright mineral pigments, every colorful mural painted today continues the exact same philosophical movement",
          "Unsubstantiated chronological leap",
        ],
      ],
    },
    check: {
      prompt:
        "When tracing how 1920s Mexican muralists such as Diego Rivera and José Clemente Orozco influenced U.S. New Deal civic murals and later Chicano community muralism, why must a strong essay highlight *adaptations* alongside continuities?",
      choices: [
        "Because naming later adaptations excuses a writer from verifying dates or titles of the original 1920s murals.",
        "Because true artistic influence exists only when later generations reproduce the earlier movement's iconography identically.",
        "Because showing how later artists adapted monumental public narrative walls to new neighborhood politics and materials proves active historical transmission rather than passive repetition.",
      ],
      correct: 2,
    },
    reteach:
      "Think of an artistic legacy argument as building a verifiable three-span bridge across time. Span 1 pins down the specific formal or conceptual breakthrough in an earlier named work—not a fuzzy mood, but an observable mechanism like flat color-plane cropping, serial repetition, or site-specific materials. Span 2 supplies the historical transmission channel—an exhibition visited, a published manifesto, a teacher-student studio lineage, or a documented archive. Span 3 names specific later works and shows exactly how those artists inherited and re-engineered that possibility for a new cultural moment. Remove any span and the argument slips back into coincidence.",
    transfer: {
      setting: "for a senior art-history symposium panel",
      prompt:
        "You are presenting a five-minute talk arguing that Hannah Höch's Weimar-era Dada photomontages (such as Cut with the Kitchen Knife, 1919–1920) unlocked visual strategies essential to contemporary political collage and digital remix culture. Which outline builds the strongest scholarly proof?",
      choices: [
        "Open with thirty unrelated internet memes from recent elections and mention Hannah Höch briefly in the closing slide as an early artist who also used scissors.",
        "Analyze Höch's newsprint splicing of gender and political contradictions, trace Martha Rosler's feminist collage expansion, and link those tactics to named contemporary digital remixes.",
        "Argue that any contemporary poster or digital image combining two cut photographs automatically descends from Berlin Dada regardless of artist intent or historical lineage.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two seniors argue how the Bauhaus school (1919–1933) altered later visual culture. Priya cites Herbert Bayer's geometric sans-serif typography and Marcel Breuer's tubular-steel Wassily Chair, traces faculty immigration to Chicago's New Bauhaus and Harvard, and demonstrates how those modular principles shaped Josef Müller-Brockmann's grid posters and modern UI design systems. Jonah writes that the Bauhaus looked modern and sleek, so almost every clean white building built in the last hundred years proves its influence. Whose argument substantiates an artistic legacy?",
      choices: [
        "Priya's argument, because it links specific Bauhaus works and documented institutional migration directly to observable design systems in named successors.",
        "Jonah's argument, because focusing on broad sleek aesthetics captures the universal spirit of twentieth-century modernism more inclusively.",
        "Neither argument, because artistic legacies can only be measured between painters working in identical canvas media.",
      ],
      correct: 0,
      rubric: {
        what: "constructing an evidence-based argument tracing how a documented earlier work or movement expanded artistic possibilities for specific later works",
        notYet:
          "Asserts broad influence based only on chronological order or surface likeness without naming specific works or documenting transmission.",
        partly:
          "Cites relevant earlier and later artworks and notes shared visual features, though historical links or analytical explanation of what changed remain incomplete.",
        yes:
          "Builds a rigorous causal argument citing specific earlier and later works, documented historical pathways, and precise formal or conceptual transformations.",
      },
    },
  },

  "aivo.art.12.argue-color-intent": {
    materials:
      "capstone color map and swatch cards, finished or near-finished capstone panels, lighting test lamp, and color-accountability annotation sheet",
    stimulus:
      "Senior Capstone Color Dossier — 'Tidal Margin' (three-panel mixed-media wall work on birch, 60 × 24 in. total, examining human engineering along eroding salt marshes). Major Color Decisions: (1) Raw iron-oxide sienna and oxidized umber harvested from local clay slip coat seventy percent of lower tidal contours; (2) Bleached chalk-gray titanium-zinc washes establish muted receding estuary fog across upper panels; (3) Thin razor-crisp bands of synthetic high-chroma safety-orange survey paint slice horizontally across panel joins to mark projected 2050 storm-surge markers.",
    teach:
      "At the senior capstone level, color cannot remain mere surface decoration or personal favorite-hue habit; every major chromatic choice must carry structural and conceptual accountability. Directing color as meaning involves orchestrating four linked variables—dominant value key, warm-versus-cool temperature balance, chroma restraint versus focal saturation, and the material or cultural origin of pigments—so each decision actively advances your capstone's thesis. Writing an accountable color rationale means naming every major chromatic zone, explaining its perceptual role in guiding viewer attention, and verifying that no leftover decorative hue quietly contradicts the concept.",
    guided: {
      prompt:
        "Inspecting the 'Tidal Margin' capstone color dossier in the stimulus, how does the interplay between raw mineral sienna/chalk washes and synthetic safety-orange bands function conceptually?",
      choices: [
        "The bright safety orange exists solely to make an otherwise dull earthy triptych eye-catching from across the gym hallway.",
        "Using local mineral pigments guarantees viewers will automatically recognize the exact zip code where the clay was gathered.",
        "Pitting muted organic earth-and-fog washes against razor-sharp synthetic survey orange visually enacts industrial measurement cutting across fragile coastal ecology.",
      ],
      correct: 2,
      hint: "Evaluate how contrasting natural mineral low-chroma surfaces against synthetic high-chroma survey marks reinforces the piece's environmental thesis.",
    },
    practice: {
      prompt:
        "During a senior capstone color audit, a student whose sculptural installation examines quiet domestic grief notices she instinctively glazed the interior shadows in cheerful bright turquoise because she loves that glaze jar. What does color accountability require?",
      choices: [
        "Keep the bright turquoise interior and rewrite the entire exhibition statement to claim the installation is actually about summer recreation.",
        "Re-evaluate whether cheerful high-chroma turquoise undermines the somatic stillness of grief, and either replace it with a resonant muted tone or build a deliberate conceptual irony backed by material evidence.",
        "Leave the glaze untouched because personal favorite colors should always override conceptual consistency in capstone work.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each major capstone color lever to the conceptual accountability question an artist should answer in writing.",
      pairs: [
        [
          "Dominant value key (high-key luminosity vs. low-key compression)",
          "Does the overall lightness or darkness establish the emotional openness or gravity the thesis demands?",
        ],
        [
          "Chroma hierarchy (extensive neutrals vs. isolated pure saturation)",
          "Where does peak vividness strike first, and why does that focal claim deserve maximum chromatic force?",
        ],
        [
          "Pigment origin and surface finish (matte mineral earth vs. glossy industrial enamel)",
          "Do the physical associations of the color media reinforce the cultural or ecological narrative?",
        ],
        [
          "Temperature tension (cool shadow expanse against localized warm glow)",
          "How does shifting between cool and warm passages articulate intimacy, distance, or conflict?",
        ],
      ],
    },
    check: {
      prompt:
        "Why is writing 'I used red for anger and blue for sadness' inadequate as a Grade 12 capstone color rationale?",
      choices: [
        "Single-word cliché symbolism ignores value key, saturation proportion, cultural specificity, and how color interactions actually operate inside the specific composition.",
        "Red and blue pigments cannot legally be paired in the same senior portfolio without adding yellow between them.",
        "Capstone color rationales should strictly avoid discussing emotional or viewer responses to color altogether.",
      ],
      correct: 0,
    },
    reteach:
      "Treat your capstone palette like a film cinematographer's color script: nothing enters the frame by accident. Spread three sticky notes beside your work labeled '70% Dominant Field,' '25% Supporting Bridge,' and '5% Focal Accent.' Next to each swatch, write one crisp sentence answering two questions: 'What does this color physically *do* to the viewer's eye here?' and 'How does that visual effect serve my capstone's central question?' If any loud color patch sits on the piece with no answer better than 'I already had that tube open,' you have caught an unaccountable habit before final installation.",
    transfer: {
      setting: "when briefing an exhibition catalog essayist",
      prompt:
        "A student curator writing your senior show catalog note asks why your six-foot painted portrait of a retired night-shift nurse uses greenish fluorescent hospital highlights across the shoulder while keeping the sitter's hands bathed in soft low-chroma warm umber. Which concise explanation makes those color decisions fully accountable?",
      choices: [
        "Say that green and brown are complementary classroom mixtures that cover large portrait canvases efficiently without extra medium.",
        "Tell the curator that viewers should invent any meaning they prefer because serious studio artists avoid analyzing their own palette choices.",
        "Explain that harsh green-white highlights evoke fluorescent exhaustion across the uniform, while warm umber hands anchor human warmth and endurance.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors submit color-intent rationales for their capstones. Nadia accounts for every major zone of her 'Tidal Margin' triptych—linking low-chroma local clay oxides, high-key misty washes, and stark synthetic safety-orange horizon strips directly to coastal erosion and civic surveying. Bryce writes that he picked neon cyan, metallic gold, and crimson for his painting about quiet woodland solitude because those three colors always look bold next to each other. Whose capstone demonstrates accountable color direction?",
      choices: [
        "Bryce's capstone, because combining high-energy neon and metallic pigments ensures maximum visibility in a crowded gymnasium show.",
        "Nadia's capstone, because every dominant field, value shift, pigment source, and vivid accent is explicitly aligned to communicate the conceptual thesis.",
        "Neither capstone, because effective color choices in painting should arise strictly from intuition without written analysis.",
      ],
      correct: 1,
      rubric: {
        what: "directing dominant hue, value key, saturation restraint, and pigment materiality in a capstone work and justifying how each serves stated intent",
        notYet:
          "Selects colors from unexamined habit or reductive one-word clichés that clash with or remain unconnected to the capstone's stated meaning.",
        partly:
          "Makes several thoughtful color decisions aligned to mood, though certain secondary zones remain unaccounted for or written links to conceptual intent stay general.",
        yes:
          "Orchestrates dominant fields, value key, temperature shifts, chroma restraint, and pigment materiality cohesively and proves in writing how every major color decision advances the capstone thesis.",
      },
    },
  },

  "aivo.art.12.audit-series-language": {
    materials:
      "full finished series laid out side by side on critique wall or digital contact grid, formal-language audit rubric (edges, mark scale, spatial rules, framing, finish), and revision action plan",
    teach:
      "When eight or ten works hang together as a senior series, viewers judge the formal grammar governing the entire room, not merely each isolated rectangle. Auditing a finished series means inspecting every piece side by side to map its shared formal rules—edge treatment, spatial perspective convention, mark-making scale, margin discipline, and surface finish—and separating productive artistic variation from an accidental anomaly that breaks the system. Catching and revising an outlier piece—such as one glossy, airbrushed frame sitting amid seven dry, scumbled matte canvases—elevates a cluster of separate projects into a disciplined exhibition body.",
    guided: {
      prompt:
        "A senior pins up an eight-piece charcoal-and-gesso architectural series. Seven sheets share heavy matte gesso grounds, razor-ruled architectural verticals, raw torn deckle edges, and restrained graphite wash shadows. Piece 6, painted earlier in the fall, has smooth machine-cut borders, fuzzy rounded charcoal smudges, and a glossy acrylic spray coat. What does a disciplined series audit conclude about Piece 6?",
      choices: [
        "Piece 6 violates the series' established surface, edge, and border language and should be reworked onto matching gessoed paper with crisp architectural discipline—or edited out of the suite.",
        "Piece 6 should remain center-wall untouched because glossy smudges provide charming random contrast amid seven matte sheets.",
        "Pieces 1 through 5 and 7 through 8 should all be coated in glossy acrylic spray immediately so every piece matches Piece 6.",
      ],
      correct: 0,
      hint: "Distinguish a purposeful variation within a shared formal system from an early stylistic holdover that ruptures surface, edge, and margin unity.",
    },
    practice: {
      prompt:
        "While auditing a six-sculpture stoneware series examining tectonic strata, a student notices that Piece 4 shifts from vertical stacked slabs into a low horizontal bridge while preserving the exact same grogged raw clay body, ash-glaze break, and fractured bevel seams. Should Piece 4 be treated as a broken-system error or a purposeful variation?",
      choices: [
        "A broken-system error, because every work in a cohesive sculpture series must share identical outer silhouette measurements.",
        "An automatic disqualification, because switching orientation from vertical to horizontal breaks institutional gallery standards.",
        "A purposeful variation, because its horizontal span expands spatial rhythm across the display while honoring the exact material, surface, and joinery grammar of the series.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Distinguish changes within a senior series that act as purposeful formal variations from inconsistencies that fracture the series' visual system.",
      pairs: [
        [
          "Shifting focal scale from sweeping architectural exterior to intimate close-up detail while retaining identical woodcut line density and ink tone",
          "Purposeful variation within the system",
        ],
        [
          "Introducing one heavily outlined cartoon figure inside an otherwise restrained observational oil series due to an unresolved anatomy passage",
          "System-breaking inconsistency to revise",
        ],
        [
          "Stepping a diptych wider than single panels while holding consistent eye-level horizon height and matte wax finish",
          "Purposeful variation within the system",
        ],
        [
          "Leaving raw uneven pencil grid lines exposed on Work 2 while carefully concealing construction grids across Works 1 and 3–8",
          "System-breaking inconsistency to revise",
        ],
      ],
    },
    check: {
      prompt:
        "Why is inspecting all works in a series simultaneously—pinned on one continuous wall or arranged in a single digital contact grid—far more effective than critiquing pieces one at a time in separate folders?",
      choices: [
        "Contact grids allow an instructor to assign final grades across all ten pieces quickly without inspecting individual studio craftsmanship.",
        "Simultaneous side-by-side viewing immediately exposes subtle mismatches in sheen, value range, line weight, and margin proportion hidden in isolation.",
        "Pinning works edge to edge reduces overhead studio glare so glossy varnish streaks stop showing up on textured acrylic paintings.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine proofreading a ten-page architectural monograph where nine pages are typeset in crisp serif columns with balanced margins and Page 7 suddenly switches to comic-sans neon lettering: even if Page 7's sentences are smart, the sudden grammar rupture breaks reader trust. Conduct a five-point visual audit across your whole pinned series: (1) Surface & Sheen, (2) Edge & Mark Cadence, (3) Spatial/Perspective Logic, (4) Value & Palette Register, and (5) Border/Presentation Treatment. Any work that intentionally modulates one variable while holding the core grammar intact enriches the series; any piece that breaks several rules by accident needs targeted studio revision before exhibition.",
    transfer: {
      setting: "during pre-opening curation of a senior thesis alcove",
      prompt:
        "Two weeks before your school gallery opening, you lay out nine completed photolithographs on the printshop rack. Eight prints carry crisp half-inch embossed plate borders and balanced cool-gray ink density, whereas Print 5 suffers from pale under-inked midtones and an off-square cropped margin from an early press run. Which action reflects rigorous senior-level series auditing?",
      choices: [
        "Re-ink and pull a clean replacement impression of Print 5 matching the tonal density and crisp plate margin of the other eight prints.",
        "Leave Print 5 in the show and write an apology footnote on the gallery checklist explaining that early press pulls are unpredictable.",
        "Trim the embossed borders off all eight strong prints with a paper cutter so they match Print 5's cropped margin.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors audit their eight-work thesis series before final mounting. Marcus constructs a wall-audit matrix tracking edge quality, surface sheen, and compositional tension; he retains Work 5's dramatic close-up shift because its dry brush texture and warm-gray key extend the grammar, but reworks Work 2's flat poster-like foliage to restore atmospheric layering consistent with the suite. Chloe glances through her folder and concludes that since all eight paintings depict city parks, no visual discrepancies could possibly exist. Whose audit demonstrates formal mastery?",
      choices: [
        "Chloe's audit, because sharing a single recognizable subject matter guarantees complete formal consistency across a series.",
        "Both audits equally, because artists should avoid revising finished canvases once paint has dried.",
        "Marcus's audit, because it systematically distinguishes intentional compositional variation from technical outliers and applies targeted formal revision.",
      ],
      correct: 2,
      rubric: {
        what: "auditing a completed series for consistent formal language, separating purposeful variation from disruptive anomalies, and revising breaking pieces",
        notYet:
          "Relies solely on shared subject matter without inspecting surface, edge, mark, or spatial consistency across the series, leaving jarring outliers unaddressed.",
        partly:
          "Spots one obvious mismatch across a series and makes minor adjustments, though subtle inconsistencies in finish, value register, or framing grammar persist.",
        yes:
          "Audits the entire series systematically across surface, mark, spatial logic, and presentation, accurately preserves purposeful variations, and revises any piece that fractures formal cohesion.",
      },
    },
  },

  "aivo.art.12.defend-capstone-choices": {
    materials:
      "installed capstone work and process sketchbook, unanticipated panel question deck, evidence-backed response framework card, and optional AAC/written defense support tools",
    teach:
      "Presenting a senior capstone before a live review panel tests whether you can stand behind your artistic decisions calmly when unexpected questions arise. Defending choices does not mean arguing stubbornly against every critique or inventing elaborate symbolism on the spot; it means listening carefully to what a panelist actually noticed, pointing straight to observable visual evidence and documented studio trials to explain your reasoning, and acknowledging genuine trade-offs with intellectual honesty. Whether responding verbally, through an AAC device, or with structured visual pointing and written cards, poise comes from knowing your material decisions deeply enough to discuss both what works and what remains productively tense.",
    guided: {
      prompt:
        "During a live capstone review, an outside juror asks an unanticipated question: 'Why did you leave the lower quarter of this monumental linen canvas completely unpainted and raw—did you run out of studio time?' Which response models a grounded, evidence-based defense?",
      choices: [
        "Interrupt the juror immediately and state that contemporary gallerygoers are supposed to figure out raw canvas choices without asking.",
        "Gesture to the process thumbnails comparing full-coverage versus raw-edge trials, explaining that exposing unprimed linen grounds the painted architectural facade in physical fragility and unfinished urban renewal.",
        "Apologize repeatedly and promise to paint dark gray concrete over the bottom quarter tonight so the panel feels more comfortable.",
      ],
      correct: 1,
      hint: "Look for a calm response that directly answers the juror's concern using visible studio evidence and conceptual reasoning.",
    },
    practice: {
      prompt:
        "A panelist points out a valid unforeseen issue you had not caught before review: from ten feet away, the pale silver stencil lettering across your glass panel disappears under bright ceiling spotlights. What is the strongest live response during defense?",
      choices: [
        "Insist the panelist must be standing at an unfair viewing angle because the silver lettering looked legible on your desk under overcast skylight last week.",
        "Steer the conversation rapidly back toward your personal family memories behind the piece so the panel stops focusing on ceiling lighting glare.",
        "Acknowledge the lighting observation directly, check the sightline together, and propose angling the spotlights or deepening the glass frost behind the lettering.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each challenging live capstone review prompt to the most constructive, evidence-grounded defense strategy.",
      pairs: [
        [
          "Panelist challenges why an unconventional material replaced a traditional archive medium",
          "Cite substrate test proofs and connect the chosen material's physical history directly to the thesis",
        ],
        [
          "Panelist notes an unintended visual clash that weakens readability from across the room",
          "Validate the observed viewer read calmly and evaluate concrete revision options without defensiveness",
        ],
        [
          "Panelist asks how the work relates to an artist you have not yet studied closely",
          "Thank the panelist honestly, record the artist's name for follow-up research, and state the documented influences you did engage",
        ],
        [
          "Panelist expresses a purely personal dislike for subdued dark color palettes",
          "Acknowledge their reaction respectfully while pointing back to how low-key tonal compression serves your stated concept",
        ],
      ],
    },
    check: {
      prompt:
        "Why does bringing your dated process sketchbook and material test proofs into a live capstone defense strengthen your answers to unanticipated questions?",
      choices: [
        "Physical trials and rejected thumbnails turn verbal claims into verifiable studio evidence showing that final choices emerged from disciplined testing rather than impulse.",
        "Opening a thick sketchbook discourages jurors from asking follow-up questions about finished works.",
        "Review panels award full marks automatically whenever students display heavy process binders regardless of how questions are answered.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a live capstone defense not as a courtroom trial where you must prove perfection, but as a collegial studio seminar where curious peers want to see inside your creative engine. When an unexpected question hits, pause for three steady breaths before answering—through speech, AAC, or pointing to your process board. Use the three-step anchor: **Confirm** what the questioner observed ('Yes, that sharp gap in the center is noticeable from back here'), **Ground** your reasoning in tangible visual/process evidence ('In my third trial I tested closing it, and the tension vanished'), and **Engage** honestly if the question uncovers a fresh blind spot you can refine.",
    transfer: {
      setting: "at a civic youth arts grant interview",
      prompt:
        "You are pitching a site-specific woven willow sculpture for a neighborhood riverfront trail. A parks engineer unexpectedly asks whether spring floodwaters will tear loose untreated willow branches and create debris hazards downstream. How do you respond effectively in the live session?",
      choices: [
        "Tell the parks engineer that expressive environmental sculpture along public trails should never be constrained by standard municipal floodplain safety rules.",
        "Explain your tested recessed steel ground anchors and seasonal de-installation plan, and request the engineer's clearance specs to verify load limits before fabrication.",
        "Quote an unverified weight rating off the top of your head so your grant pitch sounds decisive and keeps the review session moving smoothly.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During senior capstone jury reviews, two students face the same unscripted question: 'Why repeat the exact same doorway silhouette across four separate panels?' Elena pauses, points to subtle shifts in shadow angle and scraped paint thickness across Panels 1 through 4, opens her sketchbook to earlier rejected compositions, and explains how holding architecture fixed lets viewers track light and erosion across seasons—while openly noting a panelist's suggestion to tighten spacing between Panels 2 and 3. Derek bristles, replies 'Because that's just my aesthetic,' and crosses his arms silently. Whose defense demonstrates senior-level critical poise?",
      choices: [
        "Derek's defense, because refusing to over-explain personal aesthetics protects artistic mystery during jury reviews.",
        "Both defenses equally, because live review panels evaluate only visual wall presence rather than verbal or written justification.",
        "Elena's defense, because it grounds every formal decision in observable panel evidence and process records while engaging valid critique constructively.",
      ],
      correct: 2,
      rubric: {
        what: "defending capstone decisions during live review by answering unanticipated questions with concrete visual evidence, process reasoning, and open inquiry",
        notYet:
          "Responds defensively, offers circular taste assertions ('it's just my style'), or invents unsupported post-hoc stories when asked unplanned questions.",
        partly:
          "Explains prepared aspects of the capstone clearly, though unanticipated questions trigger hesitant generalizations or difficulty connecting answers to concrete visual features.",
        yes:
          "Listens attentively to unexpected questions, defends choices with specific visual and process evidence across chosen communication modes, and engages genuine critique constructively.",
      },
    },
  },

  "aivo.art.12.defend-final-selection": {
    materials:
      "full candidate pool of 15–20 works, curated final 8–12 portfolio sequence, edit-rationale worksheet (included vs. cut pieces), and growth-arc timeline board",
    teach:
      "Curating a final senior portfolio requires ruthless editorial judgment: what you leave *out* defines your artistic identity almost as sharply as what you keep *in*. Presenting and defending the final selection as a whole means explaining not only why each included piece stands strong individually, but how the curated sequence operates together—why Piece 1 opens with immediate command, how middle works reveal expanding conceptual inquiry and technical mastery without redundancy, why tempting sentimental favorites were cut, and why the closing work leaves a lasting synthesis of your artistic trajectory.",
    guided: {
      prompt:
        "During a final portfolio presentation, a faculty reviewer asks why you included ten works instead of twelve, noting you left out two technically polished graphite pet portraits from sophomore year. Which curatorial rationale best defends the selection as a whole?",
      choices: [
        "Explain that while the portraits show early craft, editing them out prevented thematic whiplash and kept all ten pieces centered on mature spatial architecture.",
        "Admit you misplaced the digital scans of the pet portraits right before the deadline and decided ten remaining slides already looked balanced enough.",
        "Argue that sophomore-year observational graphite drawings are automatically disqualified whenever a senior builds an exhibition portfolio around painting.",
      ],
      correct: 0,
      hint: "Focus on how editing out mismatched early works sharpens overall cohesion and spotlights your strongest mature trajectory.",
    },
    practice: {
      prompt:
        "While sequencing ten final portfolio pieces, a student notices Works 4, 5, and 6 are nearly identical medium-sized ink studies of the exact same bicycle wheel from similar angles. Why should the artist cut two of those studies and replace them with stronger varied works before defending the portfolio?",
      choices: [
        "Admissions reviewers prohibit students from depicting bicycles or mechanical objects more than once anywhere inside a senior portfolio.",
        "Editing out redundant iterations lets each slot earn real curatorial weight, proving broader compositional invention and growth across the sequence.",
        "Removing duplicate ink studies inserts deliberate blank black pauses between slides so reviewers rest their eyes longer between paintings.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each portfolio curation decision to the holistic curatorial function it serves when defending the final selection.",
      pairs: [
        [
          "Placing your most visually commanding, conceptually unmistakable piece in Slot 1",
          "Establishes immediate authority and frames the portfolio's central voice",
        ],
        [
          "Cutting a nostalgic early crowd-pleaser that clashes with your mature medium and inquiry",
          "Protects thematic coherence and editorial discipline",
        ],
        [
          "Pairing a strong mid-development material breakthrough before a resolved large capstone",
          "Demonstrates visible technical and conceptual growth across the sequence",
        ],
        [
          "Reserving a resonant, expansive capstone synthesis for the closing slot",
          "Anchors the reviewer's lasting impression of your current ceiling",
        ],
      ],
    },
    check: {
      prompt:
        "A reviewer asks, 'How does this portfolio as a whole show your growth over the past two years rather than simply displaying your ten prettiest pictures?' Which structural evidence answers that question most persuasively?",
      choices: [
        "Pointing solely to the increasing physical dollar value of art supplies purchased between junior and senior year.",
        "Showing that every piece in the portfolio received high grades from classroom teachers when originally turned in.",
        "Tracing concrete shifts across the curated arc—from early tight observational studies toward integrated conceptual risk, refined formal control, and independent curatorial framing.",
      ],
      correct: 2,
    },
    reteach:
      "Think of defending your final portfolio like a film director explaining the final cut of a feature film: deleted scenes can be well-acted and still hurt the movie's pacing. Lay every candidate artwork on a table and ask three tough editorial questions: (1) Does every single piece add a *distinct* visual or conceptual note no other piece already plays? (2) Does the sequence open strong, sustain curiosity through the middle, and land with resonance at the end? (3) Can I articulate in two crisp sentences why each excluded work stayed out and how the chosen set charts my genuine growth? Answering those turns your selection into an intentional curatorial statement.",
    transfer: {
      setting: "at a college National Portfolio Day table review",
      prompt:
        "An admissions representative reviews your twelve-piece physical and digital portfolio and asks why you placed an experimental cast-paper architectural relief right between two large oil interiors instead of grouping all paintings together and all reliefs at the end. Which explanation defends your sequence thoughtfully?",
      choices: [
        "Show how interleaving the relief connects shared shadow-alcove geometry across 2D and 3D media, revealing how sculptural studies reshaped the second oil interior.",
        "Admit you uploaded the slide deck strictly in alphabetical order by file title without considering how neighboring artworks visually converse on screen.",
        "Explain that alternating painting and sculpture keeps admissions representatives focused on medium variety rather than inspecting small anatomy passages closely.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors present and defend their final ten-piece portfolios. Devon walks the committee through why Slot 1 establishes his core inquiry into civic transit, why he cut three repetitive sketch studies to spotlight decisive technical breakthroughs from drypoint to layered aquatint, and how the closing diptych synthesizes two years of formal growth. Brianna flips rapidly through ten unrelated school assignments in the order they were graded and says, 'These were the ten pieces I still had lying unripped in my locker.' Whose defense justifies the portfolio as a cohesive whole?",
      choices: [
        "Brianna's defense, because chronological locker survival presents an unfiltered documentary record of every school class.",
        "Devon's defense, because it articulates intentional inclusion, disciplined editing, strategic sequencing, and concrete artistic growth across the entire selection.",
        "Neither defense, because portfolios should speak silently without the artist ever justifying sequencing choices.",
      ],
      correct: 1,
      rubric: {
        what: "presenting and defending the final curated portfolio holistically—justifying inclusions, exclusions, sequencing, and demonstrated artistic growth",
        notYet:
          "Presents an unedited assortment of assignments without explaining why individual pieces earned their slot, why others were omitted, or how the sequence shows growth.",
        partly:
          "Explains strengths of several individual works clearly, though rationale for sequencing, deliberate cuts, or overall trajectory across the portfolio stays thin.",
        yes:
          "Justifies the entire curated selection coherently—articulating inclusion and exclusion criteria, strategic opening-to-closing sequence, and documented technical and conceptual growth.",
      },
    },
  },

  "aivo.art.12.drive-capstone-cycle": {
    materials:
      "capstone proposal charter, multi-month milestone Gantt or studio calendar, material procurement & lead-time tracker, dated decision log, and exhibition installation checklist",
    teach:
      "Driving a self-directed senior capstone from initial proposal to public exhibition turns a student artist into an independent project director. Unlike short teacher-assigned exercises, a multi-month capstone requires scoping realistic ambition against real studio constraints—material ordering delays, kiln firing cycles, oil-paint curing intervals, print-edition drying racks, critique checkpoints, and gallery hanging logistics. Documenting every major pivot along that cycle—why a chosen scale shifted, how a mid-point critique reshaped an armature, or how installation lighting was recalibrated—proves professional accountability from blank proposal page to opening reception.",
    guided: {
      prompt:
        "A senior proposes casting six life-size bronze figures from scratch over a ten-week school semester with zero foundry budget or prior metal-casting training. Applying realistic capstone project management at the proposal stage, what is the smartest adjustment?",
      choices: [
        "Submit the six life-size bronze proposal unchanged and hope an outside commercial metal foundry volunteers free molds and pours during the final week.",
        "Abandon three-dimensional sculpture completely and switch to small unmounted notebook sketches so studio materials require zero advance scheduling.",
        "Rescope to three plaster-and-wire modular busts with tested metallic patina finishes, preserving sculptural intent while mapping milestones backward from exhibition.",
      ],
      correct: 2,
      hint: "Preserve the core sculptural ambition while calibrating scale, materials, safety, and studio lead times realistically to the available calendar.",
    },
    practice: {
      prompt:
        "While scheduling a twelve-week oil-and-collage capstone triptych for a May 15 exhibition, a student plans to finish wet oil impasto brushwork on May 14 and varnish it on the morning of May 15. Why does backwards production scheduling prevent this breakdown?",
      choices: [
        "Working backward from May 15 builds mandatory curing, drying, framing, photography, and installation buffers into the timeline weeks ahead of opening night.",
        "Working backward guarantees wet oil paint dries overnight if fans are placed beside the gallery wall.",
        "Backwards calendars remove the need for mid-project peer critiques so studio hours go solely toward brushwork.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sequence each core studio management task into the appropriate phase of a self-directed senior capstone cycle.",
      pairs: [
        [
          "Drafting inquiry thesis, feasibility budget, safety review, and milestone schedule",
          "Phase 1: Proposal and planning",
        ],
        [
          "Running substrate proofs, fabrications, and logging mid-point critique pivots",
          "Phase 2: Production and documented iteration",
        ],
        [
          "Auditing surface finishing, archival mounting, color-accurate documentation, and wall labels",
          "Phase 3: Exhibition preparation",
        ],
        [
          "Hanging works to level sightlines, aiming track lights, hosting review, and logging de-installation",
          "Phase 4: Display and wrap-up",
        ],
      ],
    },
    check: {
      prompt:
        "Halfway through building a suspended fabric-and-wood installation, supply delays prevent a specialty translucent silk from arriving on time. Which action best models self-directed capstone leadership and decision logging?",
      choices: [
        "Pause all studio work for three weeks waiting passively for the shipment while leaving the decision log blank.",
        "Test an available architectural tracing vellum or cotton organdy substitute immediately, log the material pivot and visual trade-offs, and keep downstream hanging milestones intact.",
        "Blame the shipping company during final critique and present bare wooden stretcher bars without any fabric component.",
      ],
      correct: 1,
    },
    reteach:
      "Managing a senior capstone is like staging an independent architectural build: inspiration lights the fuse, yet backward scheduling and a honest decision log actually get the structure standing by opening night. Start from your fixed Exhibition Day and walk backward on a wall calendar: subtract installation and lighting setup, subtract archival framing/glazing and photo documentation, subtract curing or kiln cooling time, and place two mandatory mid-course critique checkpoints right in the middle. Keep a running one-page Decision Log recording each major fork in the road—date, issue encountered, tested options, and chosen resolution—so every step from proposal to gallery wall stays traceable and under your command.",
    transfer: {
      setting: "when directing a senior community pop-up exhibit",
      prompt:
        "You and two fellow seniors reserve a vacant storefront for a weekend thesis pop-up showcase six weeks away. Which project-management plan protects both artwork integrity and public readiness?",
      choices: [
        "Focus solely on making larger canvases until the Friday evening before opening and improvise hanging hardware, wall patching, and signage on Saturday morning.",
        "Ask friends on social media to donate random lamps on opening morning without measuring storefront wall loads or clearance rules.",
        "Create a shared backward timeline specifying storefront lease rules, non-damaging hanging hardware approval, artwork completion and finishing deadlines ten days early, lighting walk-through, and Monday de-installation restoration.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors complete semester-long capstones. Mateo writes a feasible ceramic-and-steel proposal, logs material procurement lead times, documents two crucial kiln-warping pivots in his decision log, finishes dry-fit mounting five days early, and installs leveled plinths with clean printed didactics on opening day. Sam scribbles a two-sentence concept in February, switches topics three times without notes, attempts to glue wet wood frames together an hour before exhibition opening, and leaves no labels or documentation. Whose execution models full ownership of the capstone cycle?",
      choices: [
        "Mateo's execution, because disciplined scoping, milestone buffers, transparent pivot logging, and exhibition-ready installation direct every stage responsibly.",
        "Sam's execution, because last-minute spontaneity and repeated topic shifts reflect fearless artistic improvisation.",
        "Both executions equally, because completing any physical object by exhibition evening fulfills capstone responsibility.",
      ],
      correct: 0,
      rubric: {
        what: "directing a self-directed capstone across proposal, production, documented decision pivots, and public exhibition logistics",
        notYet:
          "Plans minimally, misses material or curing lead times, leaves major pivots unrecorded, and scrambles to assemble unfinished work at display time.",
        partly:
          "Completes proposal and core production reasonably well, though milestone buffers, documented decision rationale, or exhibition logistics need heavy external prompting.",
        yes:
          "Manages the full capstone arc independently—scoping realistically, meeting backward-scheduled milestones, logging key creative pivots transparently, and delivering polished exhibition installation.",
      },
    },
  },

  "aivo.art.12.finalize-capstone-portfolio": {
    materials:
      "8–12 completed capstone artworks, master archival inventory spreadsheet, finalized 250–300 word artist statement, calibrated digital master files (TIFF/PDF and sRGB JPEG), and attribution/release dossier",
    teach:
      "Finalizing a senior capstone portfolio means transforming completed artworks into a permanent, portable, presentation-ready archive that can enter college admissions portals, juried exhibitions, scholarship boards, or grant applications without last-minute panic. A complete capstone package rests on four synchronized pillars: eight to twelve cohesive finished works; a concise, jargon-free artist statement anchored in those exact pieces; an accurate artwork inventory sheet recording title, completion year, exact H × W × D dimensions, medium/support, and edition or display notes; and cleanly cropped, color-verified digital files paired with model-release or reference attribution records where applicable.",
    guided: {
      prompt:
        "Before archiving a ten-work senior capstone portfolio, you audit the folder and find ten clean photographs, a polished artist statement, and an inventory spreadsheet—yet the spreadsheet omits physical dimensions on four pieces, lists 'mixed stuff' as the medium on Piece 7, and lacks consistent naming across digital files. Which refinement brings the package to professional standard?",
      choices: [
        "Measure exact H × W × D dimensions for all ten works, list exact materials on Piece 7 ('gouache, cotton rag, graphite on birch'), and align numbered filenames.",
        "Delete the inventory spreadsheet from the archive entirely because high-resolution photographs already supply every physical detail admissions teams inspect.",
        "Estimate rough inch measurements by eye from your memory and rename all ten exported photos `CapstoneFinal_New.jpg` followed by random letters.",
      ],
      correct: 0,
      hint: "Ensure inventory records, exact material descriptions, dimensions, and file identifiers synchronize one-to-one without guesswork.",
    },
    practice: {
      prompt:
        "Why does a finalized capstone digital archive typically store both uncompressed high-resolution master files (such as 300 dpi TIFF or high-quality PSD/PNG) and standardized web-ready sRGB JPEG copies?",
      choices: [
        "Storing identical copies under two extensions doubles total file count so portfolios look more substantial to jurors.",
        "Master files preserve full tonal data for future gallery catalogs or large exhibition prints, while sRGB JPEGs guarantee reliable, compact screen viewing across online submission portals.",
        "Web portals cannot open JPEG files unless a matching uncompressed TIFF file sits in the same uploaded zip folder.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each core component of a finalized eight-to-twelve-work capstone portfolio to the exact quality verification check it requires before sign-off.",
      pairs: [
        [
          "Artwork inventory sheet",
          "Confirm every piece lists italicized title, year, exact H × W × D dimensions, precise medium/support, and slide number",
        ],
        [
          "Finalized artist statement",
          "Verify clear, specific prose aligned strictly to the 8–12 exhibited pieces without vague clichés or typos",
        ],
        [
          "Presentation-ready digital image suite",
          "Check square perspective alignment, clean edge cropping, neutral color fidelity, and uniform numbered filenames",
        ],
        [
          "Rights and attribution record",
          "Document sitter consent for recognizable portraits and clear citations for any archival or historical reference materials",
        ],
      ],
    },
    check: {
      prompt:
        "A senior's capstone includes a collaborative documentary portrait photograph featuring a recognizable neighborhood shopkeeper alongside an archival 1954 city plat map borrowed from a public municipal library. What ethical and legal record belongs inside the finalized capstone portfolio folder?",
      choices: [
        "A signed sitter release/consent note from the shopkeeper plus accurate public-archive source attribution for the 1954 plat map.",
        "A disclaimer stating that student educational artworks are exempt from crediting human subjects or archival map sources.",
        "Cropping out the shopkeeper's eyes so no permission or historical map credit needs to be written down.",
      ],
      correct: 0,
    },
    reteach:
      "Think of your finalized capstone portfolio as a museum accession packet for your own body of work: five years from now, someone opening that drive should be able to publish, curate, or cite every single piece without tracking you down for missing details. Run a calm four-pillar sign-off check: (1) **Count & Cohesion**—8 to 12 resolved pieces in deliberate display order; (2) **Statement Alignment**—every claim in your statement matches the pieces actually present; (3) **Inventory Precision**—exact dimensions (Height × Width × Depth), complete materials, dates, and matched slide numbers; (4) **Presentation Files & Ethics**—straightened, glare-free master + web-ready exports plus attribution/release logs.",
    transfer: {
      setting: "when archiving work for college scholarship applications",
      prompt:
        "Two weeks after graduation, a prestigious national young-artist fellowship opens with a 48-hour submission window requiring ten sRGB images, an exact checklist with dimensions in inches, and a 250-word statement. Because you finalized your capstone portfolio properly in May, what allows you to submit calmly and accurately?",
      choices: [
        "Having to re-photograph framed pieces behind glass in your bedroom because original studio images were deleted after grading.",
        "Borrowing an older sibling's artist statement and adjusting the artwork titles quickly to fit your paintings.",
        "Pulling directly from your synchronized capstone archive—where numbered sRGB exports, verified inch inventory metadata, and an edited concise statement are already aligned and ready to tailor.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors turn in their finalized capstone portfolios. Lucia delivers ten cohesive works in intentional sequence, a 275-word edited statement grounded directly in her suite, a complete inventory sheet matching `01` through `10` with exact H × W × D dimensions and materials, both 300 dpi masters and clean sRGB JPEGs, and signed model-release/source logs. Ben turns in six finished pieces plus four blurry phone snapshots of unfinished charcoal drafts, an outdated statement referencing an abandoned sculpture series, and no inventory dimensions. Whose package fulfills a finalized capstone portfolio?",
      choices: [
        "Ben's package, because mixing six completed paintings with four rough charcoal drafts demonstrates how busy the studio semester remained.",
        "Both packages equally, because college admissions committees routinely verify dimensions, medium records, and statements by phone after review.",
        "Lucia's package, because ten cohesive works, aligned statement, exact H × W × D inventory, dual-format files, and attribution logs are fully synchronized.",
      ],
      correct: 2,
      rubric: {
        what: "finalizing a complete 8–12 work capstone portfolio with aligned statement, exact inventory records, presentation-ready files, and ethical attributions",
        notYet:
          "Delivers fewer than eight resolved works or omits essential documentation such as dimensions, aligned statement, clean cropping, or consistent filenames.",
        partly:
          "Assembles eight to twelve solid works and basic written records, though minor mismatches persist across file formats, metadata completeness, or statement alignment.",
        yes:
          "Delivers a synchronized, presentation-ready portfolio of eight to twelve cohesive works accompanied by an aligned statement, complete archival inventory, dual-ready clean digital files, and ethical attribution records.",
      },
    },
  },

  "aivo.art.12.finish-exhibition-ready": {
    materials:
      "acid-free 4-ply museum mat board, archival linen hinging tape, UV-filtering acrylic/glass glazing, D-rings and braided picture wire, removable isolation coat and archival varnish, wooden gallery cradle/plinths, and felt bumper pads",
    teach:
      "Great studio craft loses authority the moment a viewer notices buckled paper taped with masking tape, unpainted staple-studded canvas edges, smudged pastel dust smearing against glass, or an unstable wobbly clay sculpture. Finishing artwork to exhibition standard matches preservation and hardware engineering directly to the medium and display environment. Works on paper require acid-free backing, linen T-hinges, and spacers or bevel mats under UV-filtering glazing so delicate charcoal or pastel never touches glass; stretched canvases require clean gallery-wrapped or strip-framed edges, archival isolation coat plus removable varnish once cured, and rated D-ring hardware; three-dimensional forms require level weighted footings, felt surface pads, and stable plinth clearances.",
    guided: {
      prompt:
        "A senior is preparing a heavily layered soft-pastel drawing on cotton paper for a month-long exhibition in a brightly sunlit lobby. Which finishing and mounting assembly protects the artwork to museum exhibition standards?",
      choices: [
        "Spray five heavy coats of glossy acrylic varnish over the dry pastel and press the sheet tight against plain window glass with masking tape.",
        "Mount the sheet with archival linen T-hinges onto acid-free backing, add a deep bevel museum mat or archival spacer so the powdery surface never touches glazing, and seal behind UV-filtering acrylic or glass.",
        "Pin the four corners of the pastel sheet directly into the drywall with brass thumbtacks so viewers can appreciate raw paper edges without glass glare.",
      ],
      correct: 1,
      hint: "Soft pastel smudges on contact, fades under UV sunlight, and yellows around acidic board—match every preservation choice to those vulnerabilities.",
    },
    practice: {
      prompt:
        "Why do conservation-minded painters apply a thin clear acrylic isolation coat before brushing final removable varnish over a fully cured acrylic painting?",
      choices: [
        "The isolation coat seals the paint film and unifies sheen so that decades later a conservator can dissolve yellowed surface varnish safely without stripping original pigment underneath.",
        "Isolation coats double the thickness of the paint layer so thin canvases can hang without stretcher bars or framing hardware.",
        "Applying isolation coat allows artists to paint wet oil passages directly on top of wet varnish before drying.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each artwork medium to the exhibition-standard finishing and display preparation fitted specifically to its physical properties.",
      pairs: [
        [
          "Charcoal or dry pastel on archival rag paper",
          "Acid-free backing, linen T-hinges, deep mat/spacer gap, and UV-filtering glazing",
        ],
        [
          "Heavy 36 × 48 inch stretched acrylic canvas without an outer frame",
          "Painted clean gallery-wrapped sides, cured isolation coat plus archival varnish, and rated D-rings or French cleat",
        ],
        [
          "Tall narrow stoneware ceramic vessel displayed in a public hallway",
          "Sanded smooth foot ring with protective felt pads seated securely inside an acrylic vitrine or weighted plinth",
        ],
        [
          "Relief print edition on deckle-edge mulberry paper meant to float visibly",
          "Reversible Japanese mulberry paper hinges floated over archival rag mount inside a spaced frame",
        ],
      ],
    },
    check: {
      prompt:
        "An artist stretches a heavy 40 × 50 inch wooden-cradled mixed-media panel weighing twenty-eight pounds and screws two tiny brass sawtooth hangers into the soft back luan veneer. What exhibition-safety failure does this hardware choice risk?",
      choices: [
        "Tiny brass sawtooth hangers reflect excessive overhead gallery spotlight glare onto the front face of wooden panels during evening receptions.",
        "Brass sawtooth hangers conflict with museum visual presentation standards because exposed metal brackets distract from wood-cradled edges.",
        "Under-rated sawtooth hangers can tear out of thin veneer under heavy load, risking injury and damage—requiring bolted D-rings or a rated French cleat.",
      ],
      correct: 2,
    },
    reteach:
      "Before calling any exhibition piece 'done,' walk slowly around it with a conservator's five-point checklist: **Edges** (are canvas sides clean, paper borders unsmudged, and ceramic bottoms sanded smooth?), **Bonding** (is every adhesive acid-free and reversible rather than acidic craft glue or duct tape?), **Protection** (does glazing include a spacer gap and UV protection, or has paint cured fully before archival sealing?), **Hardware** (are D-rings, wire, cleats, or plinth pads rated securely for the artwork's true weight?), and **Sightlines** (does the piece hang level at standard gallery eye level without snagging passersby?). Exhibition polish shows respect for both your craft and your audience.",
    transfer: {
      setting: "when shipping artwork to a regional juried gallery",
      prompt:
        "Your framed watercolor painting on 300 lb cotton paper has been accepted into an out-of-town gallery requiring courier shipping. Why do experienced exhibition registrars specify UV-filtering museum acrylic (Plexiglas) instead of standard fragile sheet glass for shipped works on paper?",
      choices: [
        "Mineral traces in standard sheet glass cause cured transparent watercolor pigments to re-wet and bleed inside closed frames.",
        "UV-filtering acrylic blocks light fading on sensitive pigments while eliminating the danger of shattered glass slicing the painting during transit.",
        "Museum acrylic glazing resists static dust completely and never needs soft microfiber wiping during gallery unpacking or installation.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two seniors prepare mixed-media works on paper and canvas for the school gallery showcase. Omar trims clean margins, floats his rag paper with archival mulberry hinges inside a UV-glazed spaced frame, finishes his companion canvas's deep gallery edges neatly, applies a cured isolation coat and satin varnish, and installs weight-rated steel D-rings with vinyl-coated wire. Trey scotch-tapes a curled drawing straight onto corrugated cardboard and hangs a raw staple-covered oil canvas crookedly from a single thumbtack. Whose preparation meets exhibition standards?",
      choices: [
        "Trey's preparation, because raw corrugated cardboard and exposed staples highlight spontaneous studio authenticity.",
        "Both preparations equally, because school gallery shows are temporary displays where archival safety and mounting hardware do not matter.",
        "Omar's preparation, because every edge finish, reversible archival mount, protective glazing/varnish layer, and rated hardware fitting matches the medium and exhibition conditions.",
      ],
      correct: 2,
      rubric: {
        what: "finishing, mounting, sealing or glazing, and installing studio artwork to archival exhibition standards matched to the medium",
        notYet:
          "Leaves edges rough, uses acidic adhesives or fragile hardware unsuited to weight, or exposes delicate media directly to smudging, UV damage, or tip hazards.",
        partly:
          "Presents tidy edges and basic framing or mounting, though one preservation detail—such as acid-free hinging, spacer gap, varnish curing, or rated hanging hardware—remains incomplete.",
        yes:
          "Finishes edges cleanly and selects reversible archival mounting, appropriate sealing or spaced UV glazing, and weight-rated display hardware tailored precisely to the medium and venue.",
      },
    },
  },

  "aivo.art.12.frame-exhibition-concept": {
    materials:
      "curatorial question rubric, thumbnail floor-plan layout board, historical and contemporary object research cards, sightline diagram overlays, and draft introductory wall-text template",
    stimulus:
      "Curatorial Concept Sketch — 'Who Draws the Map?' (Proposed 10-Work Cross-Era Gallery). Curatorial Question: 'How have artists across four centuries used cartographic grids and borders either to claim authority over land or to contest official territories?' Planned Sightline Pairing at Gallery Entry: Directly facing visitors hangs a facsimile of a 1662 Dutch engraved colonial atlas map beside Jaune Quick-to-See Smith's Trade (Gifts for Trading Land with White People) (1992) or contemporary Indigenous counter-mapping textiles, followed by an alcove pairing nineteenth-century railroad survey photographs with modern satellite-data climate-erosion projections.",
    teach:
      "Great exhibitions do not simply sort objects by century like storage drawers; they stage an active intellectual conversation across time around one sharp curatorial question. Framing a cross-era exhibition concept means crafting an open, investigable question—neither a factual quiz with one yes-or-no answer nor an unfocused umbrella like 'Nature in Art'—and choreographing physical gallery sightlines, wall pairings, and interpretive labels so visitors actively discover dialogue and friction between historical and contemporary works. Rigorous curatorial framing also protects historical specificity, making sure each era's cultural context stays accurately grounded rather than flattened into vague timeless universality.",
    guided: {
      prompt:
        "Evaluating the 'Who Draws the Map?' curatorial sketch in the stimulus, why does placing a 1662 colonial atlas map in direct visual sightline with contemporary counter-mapping works strengthen the exhibition concept?",
      choices: [
        "It proves that seventeenth-century mapmakers and contemporary artists shared identical political goals and printmaking equipment.",
        "It eliminates the need for introductory wall labels because maps explain themselves identically across all historical periods.",
        "The immediate spatial confrontation lets visitors compare how cartographic grids shift from instruments of colonial possession into tools of critical counter-memory without losing historical context.",
      ],
      correct: 2,
      hint: "Consider what active visual comparison happens in the visitor's body and eye when two historically distinct works answer the same curatorial question across one sightline.",
    },
    practice: {
      prompt:
        "A student drafts three candidate curatorial questions for a cross-era exhibition pairing Renaissance gilded portraits, nineteenth-century studio tintypes, and contemporary augmented-reality selfie installations. Which question best sustains genuine visitor inquiry?",
      choices: [
        "When was the first camera invented and how did it replace oil painting?",
        "How do shifts in portraiture technology change who controls self-image, public status, and visual permanence?",
        "Why is art about people always interesting across every century in world history?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Distinguish strong cross-era curatorial design moves from weak exhibition habits that either flatten history or fragment the gallery.",
      pairs: [
        [
          "Positioning an open visual sightline between an eighteenth-century porcelain tea service and a contemporary ceramic work interrogating global trade routes",
          "Strengthens cross-era curatorial inquiry",
        ],
        [
          "Writing concise wall labels that name each period's distinct social context while posing one connecting observational prompt",
          "Strengthens cross-era curatorial inquiry",
        ],
        [
          "Grouping artworks strictly because they all contain the color red without any conceptual or historical relationship",
          "Weakens curatorial focus or flattens history",
        ],
        [
          "Stripping historical dates and cultural origins from labels so visitors view ancient ceremonial artifacts as purely modern abstract sculptures",
          "Weakens curatorial focus or flattens history",
        ],
      ],
    },
    check: {
      prompt:
        "When drafting the introductory gallery text for a cross-era show connecting medieval illuminated manuscripts with contemporary artist zines, what tone best serves diverse museum visitors?",
      choices: [
        "Clear, inviting, historically accurate prose that introduces the central question, outlines how rooms converse across eras, and trusts visitors to draw close visual comparisons themselves.",
        "Dense graduate-level theoretical jargon packed with undefined Latin terms so visitors respect the curator's academic prestige.",
        "A prescriptive checklist instructing visitors exactly which single artwork in the room is the 'correct' moral winner.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a curator as a dinner-party host seating guests from different centuries next to each other specifically because they have something urgent to debate. First, test your curatorial question: if Google can answer it in one date, it is too narrow; if any museum object on Earth could fit inside it, it is too broad. Aim right in the sweet spot—a focused question linking material craft, social power, or perception across eras. Then sketch a simple bird's-eye floor plan and draw dotted sightline arrows showing the exact physical pairings where visitors look from a historic work straight across to a contemporary response—and write labels that preserve each object's true cultural roots.",
    transfer: {
      setting: "for a municipal museum teen curatorial council",
      prompt:
        "Your city museum invites teen curators to propose a one-gallery exhibition drawing from both the permanent historic textile vault and works by living local fiber artists. Which curatorial concept proposal is most compelling to the museum board?",
      choices: [
        "Propose 'Threads of Repair: How Have Historic Mending Cloths and Contemporary Fiber Artists Turned Visible Wear into Civic Memory?' with paired sightlines and accurate provenance.",
        "Title the gallery 'Fabric Through the Ages,' hang all pre-1900 pieces on the left wall and post-2000 pieces on the right wall alphabetically, and restrict labels to birthdates.",
        "Recommend requesting twenty famous historic European tapestries on international loan from Paris museums that exceed the municipal gallery's climate and insurance limits.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors submit exhibition concepts connecting historical and contemporary art. Layla frames 'Domestic Thresholds: How Do Framed Doorways and Windows Stage Belonging and Exclusion Across Eras?' pairing seventeenth-century Dutch interior views in direct sightline with Carrie Mae Weems's Kitchen Table Series and contemporary architectural video projections, complete with scaled floor plan and contextually respectful wall labels. Grant proposes 'Cool Art Old and New,' listing twelve random famous paintings from cave art to neon signs with no spatial diagram or connecting question. Whose proposal models strong curatorial framing?",
      choices: [
        "Grant's proposal, because spanning from prehistoric caves to contemporary neon covers the largest sweep of art history.",
        "Both proposals equally, because museum visitors prefer exploring unguided collections without any framing question.",
        "Layla's proposal, because a focused open question, intentional cross-era floor-plan sightlines, and accurate contextual didactics orchestrate meaningful visitor comparison.",
      ],
      correct: 2,
      rubric: {
        what: "developing a cohesive cross-era exhibition concept anchored by one investigable curatorial question, intentional spatial pairings, and historically grounded framing",
        notYet:
          "Pairs unrelated historical and contemporary works under a vague umbrella label without a testable curatorial question, spatial sightlines, or cultural context.",
        partly:
          "Connects relevant historical and contemporary works around a recognizable theme, though the curatorial question stays somewhat broad or gallery sightline logic needs sharper structure.",
        yes:
          "Articulates a sharp, open-ended curatorial question and designs deliberate cross-era spatial pairings and historically grounded interpretive framing that invite active visitor comparison.",
      },
    },
  },

  "aivo.art.12.proof-portfolio-color": {
    materials:
      "DSLR or manual-mode camera on tripod, paired 45-degree diffused daylight-balanced studio lamps (CRI 95+, ~5000–5500K), 18% neutral gray card / ColorChecker target, raw photo editor with histogram and ICC soft-proofing, and physical artwork for side-by-side proofing",
    teach:
      "A jury evaluating your digital portfolio never sees your original painting or textile; they judge only the photograph you send. Color drift—yellowish tungsten casts, washed-out glare over glossy impasto, crushed shadow blacks, or neon oversaturation from auto-enhance phone filters—silently misrepresents months of careful mixing. Controlling reproduction fidelity begins at capture: mount the camera perpendicular on a tripod under even 45-degree diffused daylight-balanced lamps, shoot RAW with an 18% neutral gray card or color target in the first reference frame, set custom white balance and inspect the histogram against clipping, soft-proof in sRGB for screens or CMYK/ICC paper profiles for print, and verify every edit side by side against the physical artwork under neutral light.",
    guided: {
      prompt:
        "While photographing a deeply textured dark-blue oil painting indoors beneath warm overhead classroom ceiling bulbs, a student's smartphone auto-mode produces bright white hotspot reflections across the brush ridges and shifts the ultramarine shadows toward murky olive-green. Which studio capture setup corrects both errors at the source?",
      choices: [
        "Switch on the phone's direct camera flash to overpower ceiling fixtures and raise color saturation forty percent inside a mobile photo filter app afterward.",
        "Mount the camera level on a tripod, kill overhead bulbs, set paired diffused 45-degree daylight lamps to prevent glare, and shoot RAW with a gray card.",
        "Tilt the textured painting backward forty degrees on a leaning easel and shoot slightly from the side so overhead ceiling bulbs reflect only off the top edge.",
      ],
      correct: 1,
      hint: "Glare comes from specular angle of incidence, while green-yellow color cast comes from mixed warm ambient lighting and automatic white balance.",
    },
    practice: {
      prompt:
        "After calibrating white balance with a neutral gray card, a senior inspects the photo's RGB histogram and sees a tall flat spike slammed hard against the extreme right highlight wall, causing delicate pale cream cloud nuances in the original watercolor to turn solid blank white. Which corrective edit restores reproduction fidelity?",
      choices: [
        "Push exposure and highlight sliders even higher so the entire cold-press cotton border merges seamlessly into flat pure digital white.",
        "Apply a dark sepia edge vignette around all four corners so reviewers look away from the washed-out pale clouds toward the darker horizon.",
        "Pull highlights back from the RAW file—or reshoot slightly darker—until the histogram sits cleanly inside the right edge, preserving delicate paper washes.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each portfolio reproduction error to the color-management step that diagnoses or resolves it accurately.",
      pairs: [
        [
          "Overall orange-yellow warmth distorting neutral gray shadows across the whole photograph",
          "Eyedropper white-balance calibration against an in-frame 18% neutral gray reference card",
        ],
        [
          "Specular shiny streaks washing out dark glazed acrylic or oil ridges",
          "Symmetrical 45-degree diffused lighting (or cross-polarization) with overhead lamps off",
        ],
        [
          "Vibrant teal gouache prints dull and muddy on matte catalog paper despite glowing on screen",
          "Soft-proofing with the target printer's CMYK/ICC paper profile and running a test proof strip",
        ],
        [
          "Rectangular canvas sides tapering inward like a trapezoid in the exported digital file",
          "Leveling camera lens strictly perpendicular to canvas center before minimal keystone correction",
        ],
      ],
    },
    check: {
      prompt:
        "Why must final color-correction proofing always happen with the physical artwork positioned directly beside a calibrated monitor under consistent neutral light—rather than adjusting colors strictly from memory at midnight?",
      choices: [
        "Placing the original canvas next to a laptop wirelessly synchronizes the computer's built-in ICC profile automatically.",
        "Human eyes adapt rapidly to warm bedroom screens and dim ambient rooms, making memory adjustments drift wildly unless checked directly against the real object under neutral illumination.",
        "Juries require artists to photograph the physical canvas and computer monitor inside the same submitted portfolio image.",
      ],
      correct: 1,
    },
    reteach:
      "Think of color proofing as building an honest mirror rather than applying glamorous Instagram polish: your job is fidelity, not artificial punch. Four disciplined habits beat expensive gear every time: (1) Kill mixed lighting—turn off warm overhead fixtures and light the art evenly from both left and right at 45 degrees; (2) Include a neutral gray card in one quick calibration shot so software removes hidden tint mathematically; (3) Watch the histogram ends so subtle highlights and dark shadow textures never clip flat; (4) Match output color space to destination—sRGB for web portals, ICC soft-proofed test prints for physical catalogs—holding the real piece right beside the proof before signing off.",
    transfer: {
      setting: "when producing a print exhibition catalog",
      prompt:
        "Your senior class is printing a 40-page glossy exhibition catalog through an offset print shop. Your own watercolor spreads look vibrant electric cobalt on your laptop screen, yet when you enable the print shop's coated-paper CMYK soft-proof profile, the cobalt visibly shifts slightly duller and warmer. What is the smartest pre-press step?",
      choices: [
        "Fine-tune tonal contrast subtly within the printable CMYK gamut and order a hard-copy press proof strip to check directly beside the original watercolor before approving the full print run.",
        "Ignore the CMYK soft-proof warning and send raw uncalibrated RGB files hoping the print shop's ink automatically matches laptop LEDs.",
        "Desaturate the entire catalog to black and white because color reproduction cannot be calibrated reliably for print.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors photograph and proof the same matte ochre-and-indigo encaustic painting for college portfolios. Kenji shoots RAW on a level tripod with paired 45-degree daylight-balanced lamps, calibrates custom white balance using an 18% gray card, verifies zero highlight/shadow clipping on the histogram, exports sRGB, and confirms hue fidelity holding the painting beside the calibrated screen. Marisa snaps a handheld photo beside a sunny window under warm ceiling bulbs and taps 'Vivid Auto-Enhance' until the indigo glows neon purple. Whose reproduction models color-proofing fidelity?",
      choices: [
        "Kenji's reproduction, because controlled 45-degree lighting, gray-card calibration, histogram inspection, sRGB output, and physical side-by-side proofing keep digital color faithful to the original.",
        "Marisa's reproduction, because auto-enhanced neon contrast makes muted wax paintings stand out dramatically on admissions screens.",
        "Neither reproduction, because original artwork colors can never be evaluated accurately without scanning the painting on an office copier.",
      ],
      correct: 0,
      rubric: {
        what: "photographing, calibrating, and proofing portfolio reproductions so on-screen and printed colors faithfully match physical originals",
        notYet:
          "Submits glare-obscured, color-cast, perspective-skewed, or artificially over-saturated photographs that misrepresent the original artwork's hues and values.",
        partly:
          "Captures evenly lit, clean square photographs with reasonable exposure, though white-balance tint, subtle clipping, or color-space proofing drift from the physical work.",
        yes:
          "Uses even angled lighting, neutral gray-card white balance, unclipped histogram control, appropriate sRGB/CMYK soft-proofing, and physical side-by-side verification to preserve faithful color reproduction.",
      },
    },
  },

  "aivo.art.12.set-formal-constraints": {
    materials:
      "written formal-constraint contract card, restricted tool/material kit aligned to the chosen rule, process compliance checklist, and capstone studio piece",
    teach:
      "Paradoxically, total unlimited freedom often produces scattered, indecisive artwork, whereas one razor-sharp self-imposed constraint unlocks deep structural invention. Writing an explicit formal constraint—such as 'every value plane across this four-panel capstone is built solely from straight unblended graphite strokes angled at 0, 45, and 90 degrees' or 'every structural join uses woven cotton twine with zero glue or metal fasteners'—forces you to solve every compositional challenge inside one coherent visual logic. Holding fast to that self-authored rule across an entire complex capstone—resisting shortcuts when a tricky passage tempts you to cheat—forges unmistakable formal rigor.",
    guided: {
      prompt:
        "Which self-imposed formal constraint is written concretely enough to govern studio decisions objectively across an entire senior capstone painting?",
      choices: [
        "Build the entire 36 × 48 inch canvas solely from three matte earth pigments plus white, applied strictly in horizontal palette-knife bands with zero blended brush transitions.",
        "Make the capstone look emotionally deep and creative while using whatever mixed materials feel expressive each afternoon.",
        "Try to use mostly nice cool colors unless a warm highlight feels helpful somewhere in the composition.",
      ],
      correct: 0,
      hint: "Look for a testable, unmistakable rule specifying exact allowable elements or methods without vague loopholes.",
    },
    practice: {
      prompt:
        "Three weeks into a stoneware sculpture governed by the self-imposed constraint 'constructed entirely from hollow three-inch hexagonal modules without exterior glaze,' a student struggles to bridge a curved archway and thinks about slapping soft hand-pinched coils across the gap to finish quickly. Why does holding to the constraint matter right here?",
      choices: [
        "Mixing pinched clay coils into stoneware always causes ceramic kilns to explode during bisque firing.",
        "Architectural sculpture rules ban curved openings unless every joint is hidden under thick opaque glaze.",
        "Solving the arch through stepped cantilevered hexagons instead of cheating the rule forces genuine structural invention and keeps the sculpture's formal language intact.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each self-authored studio rule as a disciplined generative formal constraint or an overly vague preference lacking testable governance.",
      pairs: [
        [
          "Construct every spatial overlap exclusively from cut black-and-white archival topographic maps plus hand-sewn red linen thread",
          "Testable formal constraint",
        ],
        [
          "Render the entire charcoal triptych using strictly three discrete stepped values—black, middle gray, and raw paper white—with no gradient blending",
          "Testable formal constraint",
        ],
        [
          "Keep the composition looking balanced, harmonious, and meaningful whenever possible",
          "Vague preference without governance",
        ],
        [
          "Focus mostly on geometric shapes unless organic curves seem prettier in the background",
          "Vague preference without governance",
        ],
      ],
    },
    check: {
      prompt:
        "How does carrying one tightly held formal constraint across a complex capstone work actually strengthen—rather than stifle—conceptual expression?",
      choices: [
        "It strips away personal voice by reducing open studio decision-making into rigid geometric formulas devoid of human nuance.",
        "Tight boundaries concentrate visual unity, sharpen intentionality, and let small deliberate variations carry strong expressive weight.",
        "Self-imposed rules exist primarily to limit expensive material consumption whenever spring senior studio budgets run thin.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a self-imposed formal constraint like a poet choosing the strict rhyme and meter of a sonnet—or a jazz soloist improvising over one four-note motif: the walls do not trap creativity; they give creativity something sturdy to push against. Write your rule in one unambiguous sentence that a stranger walking into the studio could verify on sight ('Only raw charcoal dust, eraser lifts, and vertical ruled contours—no diagonal hatching or color'). Tape that sentence to your easel wall. Whenever a hard corner tempts you to break the rule out of convenience, ask: 'How can my chosen constraint itself solve this problem more inventively?'",
    transfer: {
      setting: "for a design-challenge public transit poster series",
      prompt:
        "You enter a civic poster competition honoring neighborhood libraries under a self-imposed constraint: every visual shape across your three-poster set must derive strictly from folded paper silhouettes photographed under a single raking side light—zero drawn ink outlines or digital gradients. Halfway through Poster 3, a bookshelf motif looks flat. Which fix honors your constraint?",
      choices: [
        "Draw crisp black digital vector outlines over the photographed paper shelves so the books pop cleanly.",
        "Switch Poster 3 to hand-painted watercolor shelves because paper folding already appeared cleanly in Posters 1 and 2.",
        "Score deeper accordion pleats into the folded paper model and lower the single raking lamp angle to carve crisp natural cast shadows across the bookshelf rhythm.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors draft formal-constraint contracts for their capstones. Nadia writes, 'Every form in this 40 × 60 inch architectural study is built exclusively from vertical and horizontal ruled ink lines spaced by density—no curves, washes, or shading smudges,' and solves even sunlit round domes through graduated step-line intervals across the whole sheet. Evan writes, 'Use limited lines and minimal colors,' then adds blended pastel skies, glitter accents, and curved brush sweeps whenever corners feel empty. Whose capstone demonstrates rigorous formal constraint?",
      choices: [
        "Nadia's capstone, because her explicit rule governs every formal passage objectively and spurs inventive problem-solving on challenging curves.",
        "Evan's capstone, because layering extra pastel and glitter accents rescues empty corners without limiting spontaneity.",
        "Neither capstone, because formal constraints belong only to introductory ninth-grade exercises rather than senior capstones.",
      ],
      correct: 0,
      rubric: {
        what: "authoring an explicit, testable formal constraint and holding to it consistently across a complex capstone work",
        notYet:
          "Writes a vague preference with broad loopholes or abandons the stated constraint whenever challenging passages arise.",
        partly:
          "Defines a clear formal rule and follows it across primary zones, though minor convenience departures slip into background or transitional areas.",
        yes:
          "Authors a crisp, verifiable formal constraint and holds to it with total discipline across the entire capstone, using the rule itself to invent original structural solutions.",
      },
    },
  },

  "aivo.art.12.state-artistic-philosophy": {
    materials:
      "finished senior body of work, published artist philosophy exemplars, cliché-to-concrete revision organizer, and work-anchoring evidence map",
    stimulus:
      "Philosophy Statement Comparison. Excerpt A: 'My artistic philosophy is to pour my emotions onto the canvas and create visually striking pieces that inspire audiences to think deeply about life and society.' Excerpt B: 'I treat overlooked civic repair—cracked sidewalk seams, patched brick lintels, and weathered transit paint—as quiet portraits of collective endurance. Working slowly in layered cold-wax oil and embedded street rubbings on salvaged wood panels, I resist slick digital perfection by leaving scraped revisions exposed so viewers encounter time as physical weight, as seen in the scarred mortar seams of Underpass Study IV and the abraded ochre fascia of Corner Store Ledger.'",
    teach:
      "An authentic artistic philosophy explains the core convictions governing why you make what you make, how you engage materials and craft, and what relationship you seek with viewers—without hiding behind empty motivational slogans or dense borrowed jargon. Articulating a personal philosophy at Grade 12 means testing every abstract commitment against tangible evidence inside your own finished works. If your statement declares a commitment to slow material honesty, ecological reuse, or unsettling passive spectatorship, you must be able to point directly to exact surfaces, structural choices, and named finished works where those commitments visibly live.",
    guided: {
      prompt:
        "Comparing Excerpt A and Excerpt B in the stimulus, what makes Excerpt B a genuinely grounded artistic philosophy rather than interchangeable generic prose?",
      choices: [
        "Excerpt B relies on longer academic vocabulary and deliberately omits any reference to emotional depth or viewer experience.",
        "Excerpt B stays flexible enough to paste onto almost any high-school painting, sculpture, or animation portfolio without editing.",
        "Excerpt B names concrete material and ethical convictions—slowness, exposed revision, civic repair—tied directly to two finished works.",
      ],
      correct: 2,
      hint: "Test whether the paragraph could describe any random artist on Earth or only the specific body of work sitting in front of you.",
    },
    practice: {
      prompt:
        "A senior's draft philosophy claims: 'My studio practice centers on dismantling passive viewership through kinetic tactile engagement.' Yet all nine finished pieces in her show are small, quiet watercolor botanicals sealed behind flat glass frames hung at standard height. What disconnect needs resolving?",
      choices: [
        "Revise the philosophy to articulate honestly what the framed botanicals embody—patient empirical intimacy—or create kinetic works matching the claim.",
        "Leave the kinetic manifesto unchanged because senior artist philosophies should articulate aspirational future goals unrelated to finished pieces.",
        "Remove the protective glazing from all nine finished watercolors on opening night without testing humidity or visitor handling risks.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each artist-philosophy revision move as grounding commitments in real studio practice or slipping into unsubstantiated abstraction.",
      pairs: [
        [
          "Replacing 'I value sustainability' with an explanation of harvesting invasive kudzu fiber for handmade paper sheets in Swamp Study II",
          "Grounds philosophy in finished work",
        ],
        [
          "Pointing to raw unglazed clay seams in Vessel Trio to show how visible vulnerability opposes mass-produced uniformity",
          "Grounds philosophy in finished work",
        ],
        [
          "Opening with 'Since the dawn of humanity, art has expressed the soul and challenged boundaries of reality'",
          "Slips into unsubstantiated abstraction",
        ],
        [
          "Quoting three famous philosophers without ever mentioning your own studio materials, processes, or finished titles",
          "Slips into unsubstantiated abstraction",
        ],
      ],
    },
    check: {
      prompt:
        "What simple 'swap test' helps a Grade 12 artist spot vague clichés inside a draft artistic philosophy?",
      choices: [
        "Verify that every paragraph incorporates at least three advanced theoretical nouns longer than ten letters from critical journals.",
        "Check that the entire statement avoids mentioning specific artwork titles or media so its ideas stay broadly philosophical.",
        "Ask whether a peer working in an unrelated medium and theme could adopt the exact same sentence unchanged—and rewrite any match with concrete studio anchors.",
      ],
      correct: 2,
    },
    reteach:
      "Think of your artistic philosophy as a bridge linking three concrete questions: **What draws my sustained attention in the world?**, **How do my chosen materials and processes physically embody my values?**, and **Where exactly in my finished works can a viewer see that conviction in action?** Start by looking straight at three finished pieces on the wall before typing a single philosophical word—let your actual brushwork, joinery, lighting, or subject choices tell you what you genuinely care about. When you ground every conviction in real studio details and named pieces, your philosophy reads with rare adult clarity and authority.",
    transfer: {
      setting: "for a senior gallery talk and printed brochure",
      prompt:
        "Visitors at your senior thesis opening pick up a printed artist brochure expecting to understand what guides your woven recycled-plastic tapestries. Which opening passage speaks respectfully to general audiences while grounding your philosophy in finished work?",
      choices: [
        "Print a dense four-page academic treatise defining postmodern consumer semiotics without naming your tapestries or describing your loom process.",
        "Explain clearly how weaving single-use packaging with heirloom loom patience questions disposability, pointing directly to Estuary Loom III ahead.",
        "Keep the printed gallery brochure strictly to one inspiring historical quotation paired with your personal contact email and social handle.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two seniors submit personal artistic philosophy statements paired with their capstone portfolios. Tariq articulates his conviction that everyday industrial labor deserves monumental visual weight—pointing to his six-foot charcoal tonal build, exposed erasure scars, and low heroic vantage in Foundry Hands I and Night Shift Apron. Alyssa writes two paragraphs declaring that she creates art to 'express raw emotion, break free of limits, and make people feel deeply' without citing a single medium, process, or finished title. Whose statement successfully grounds a personal artistic philosophy?",
      choices: [
        "Alyssa's statement, because focusing on universal emotional impact ensures every viewer connects personally without technical distractions.",
        "Tariq's statement, because it states clear aesthetic and ethical commitments and anchors every claim directly to observable material choices in specific finished works.",
        "Neither statement, because high-school artists are still too young to formulate an authentic artistic philosophy.",
      ],
      correct: 1,
      rubric: {
        what: "articulating a clear, personal artistic philosophy and pointing to concrete observable features in finished works that embody it",
        notYet:
          "Relies on interchangeable motivational clichés or borrowed theory jargon disconnected from actual materials, processes, and finished artworks.",
        partly:
          "Names authentic personal values and artistic interests clearly, though specific links pointing to how finished pieces physically embody those commitments remain brief.",
        yes:
          "Articulates lucid, personal aesthetic and material convictions in grounded prose and points directly to specific observable qualities across named finished works that embody them.",
      },
    },
  },

  "aivo.art.12.unify-capstone-structure": {
    materials:
      "proportion and format viewfinder templates, perspective eye-level guides, structural armature tracing overlays (diagonal, grid, radial, triangular), and capstone compositional thumbnails",
    teach:
      "Monumental artworks feel inevitable when every macro-compositional lever pulls in the exact same direction. Composing a unified capstone requires coordinating three foundational structural decisions simultaneously: **format** (aspect ratio, scale, and multi-panel rhythm—such as an expansive horizontal scroll, tight square, towering vertical column, or fractured diptych), **vantage** (viewer eye level and distance—worm's-eye awe, intimate eye-level encounter, or detached aerial survey), and **underlying structural armature** (sweeping diagonal thrust, anchored pyramidal stability, modular architectural grid, or centrifugal radial pull). When format, vantage, and structure reinforce your stated intent together, the viewer feels your meaning structurally even before decoding details.",
    guided: {
      prompt:
        "A senior's capstone thesis investigates the overwhelming vertical pressure of dense metropolitan apartment towers on a lone courtyard tree. Which combination of format, vantage, and structural armature best unifies all three compositional levers around that intent?",
      choices: [
        "A towering narrow 1:3 vertical format, an extreme worm's-eye vantage looking straight up from the roots, and converging inward architectural verticals squeezing the small glowing canopy near the top.",
        "A cozy balanced 1:1 square format, a calm eye-level street view from two blocks away, and gentle centered symmetry placing tree and sky in peaceful equilibrium.",
        "A wide panoramic 3:1 horizontal scroll, a high helicopter bird's-eye map view, and playful floating diagonal clouds scattered loosely across the page.",
      ],
      correct: 0,
      hint: "Align the frame shape, camera/eye angle, and major directional lines so every structural choice amplifies vertical enclosure and upward pressure.",
    },
    practice: {
      prompt:
        "During a mid-stage critique, a painter explains her capstone intends to convey quiet, timeless solidarity among three community elders seated at a porch table—yet she composed it on a narrow jagged diagonal slash from a dizzying high-angle bird's-eye viewpoint. Why does the work feel unsettled despite warm colors?",
      choices: [
        "Multi-figure portraits can rarely communicate solidarity unless every sitter faces forward and holds direct eye contact with viewers.",
        "The dizzying aerial vantage and jagged diagonal generate vertigo and distance, clashing with the grounded eye-level stability solidarity calls for.",
        "Warm ochre and sienna mixtures automatically clash visually with residential porch architecture whenever vertical railings enter the scene.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each senior capstone conceptual intent to the unified triad of format, vantage, and structural armature that reinforces it most powerfully.",
      pairs: [
        [
          "Conveying sweeping coastal migration and unbroken horizon endurance",
          "Wide horizontal panorama + calm eye-level vantage + layered parallel horizontal rhythmic bands",
        ],
        [
          "Dramatizing fragile individual defiance against monumental civic bureaucracy",
          "Tall narrow vertical panel + low worm's-eye vantage + towering grid columns towering over one sharp off-center diagonal figure",
        ],
        [
          "Exposing systemic surveillance and geometric urban partitioning",
          "Square modular multi-panel grid + flattened overhead aerial vantage + crisp orthogonal dividing axes",
        ],
        [
          "Capturing rotational vertigo and sudden psychological rupture",
          "Asymmetrical diptych + tilted oblique vantage + colliding off-axis diagonals pulling away from center",
        ],
      ],
    },
    check: {
      prompt:
        "Before transferring a capstone drawing onto a 48 × 72 inch final panel, what rapid diagnostic check confirms whether format, vantage, and structural armature genuinely align with your stated intent?",
      choices: [
        "Inspect one square inch of rendered shading at close distance to confirm that subtle surface hatching stays uniform and tidy.",
        "Confirm that the outer panel proportions match pre-cut retail gallery frames before sketching any horizon lines or main subjects.",
        "Trace just the outer frame, eye-level horizon, and five major structural lines on tissue paper to test whether the bare skeleton matches your mood.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a capstone composition like a cathedral or suspension bridge: no amount of gorgeous stained glass or bright paint saves a structure whose bones fight its purpose. Before committing full studio hours, place tracing paper over your thumbnail and draw just three things in bold marker: the outer **Format** rectangle, a dashed **Eye-Level** line showing where the viewer stands, and three to five thick arrows showing the **Armature** (horizontal calm, pyramidal anchor, plunging diagonal, or tight grid). Step six feet back and ask: if every recognizable object vanished leaving only those red arrows inside that box, would the skeleton still feel like my capstone's idea?",
    transfer: {
      setting: "when designing a monumental stairwell mural proposal",
      prompt:
        "Your school commissions a tall two-story stairwell mural celebrating collaborative scientific discovery ascending across generations. How can format, vantage, and armature unite with the architectural stairwell itself?",
      choices: [
        "Paint separate small horizontal textbook panels stacked casually down the plaster wall without referencing the sloping stair handrails.",
        "Harness the tall vertical shaft with an upward vantage and ascending spiral-diagonal armature echoing the stair rise so climbers move inside the momentum.",
        "Confine the entire painted scene to a neat eye-level horizontal landscape panel mounted solely along the flat ground-floor entry landing.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two seniors present compositional plans for capstones investigating 'quiet domestic isolation in winter.' Maya selects a wide, low-ceilinged horizontal diptych separated by a physical two-inch wall gap, uses a restrained eye-level vantage across an empty hallway table, and builds sparse echoing horizontal planes that stretch silence across the split. Kyle picks a narrow frantic diagonal diamond canvas tilted at forty-five degrees with an extreme bird's-eye angle plunging straight down onto a crowded coffee table. Whose compositional architecture unifies format, vantage, and structure behind stated intent?",
      choices: [
        "Kyle's plan, because tilted diamond canvases and dizzying aerial plunges automatically hold gallery viewers' attention longer.",
        "Both plans equally, because any compositional layout becomes unified once muted winter colors are painted across the surface.",
        "Maya's plan, because horizontal diptych proportion, calm eye-level vantage, physical gap, and sparse horizontal rhythm all physically enact quiet separation.",
      ],
      correct: 2,
      rubric: {
        what: "unifying format, viewer vantage point, and underlying structural armature across a capstone piece to serve one stated conceptual intent",
        notYet:
          "Chooses standard default rectangle, arbitrary camera height, and unexamined layout that pull against or ignore the capstone's stated meaning.",
        partly:
          "Aligns one or two compositional levers (such as format or vantage) purposefully with intent, though structural armature or proportion works at cross-purposes.",
        yes:
          "Integrates format, vantage point, and underlying structural armature seamlessly so the bare compositional skeleton actively embodies the capstone's stated intent.",
      },
    },
  },

  "aivo.art.12.write-exhibition-review": {
    materials:
      "exhibition press release and curatorial statement, scaled gallery floor plan, gallery observation notes across rooms, catalog essay models, and coherence evaluation rubric",
    stimulus:
      "Exhibition Audit Dossier — 'Material Thresholds' (12-Work Group Exhibition at Civic Art Annex). Curatorial Wall Thesis: 'Explores how cast industrial substrates register slow urban erosion and architectural permanence.' Gallery Walkthrough Findings: Works 1–9 (Rooms A and B) present cast pigmented concrete slabs, oxidized steel floor plates, and salvaged plaster rubbings lit by dramatic directional track spots with generous spatial breathing room. Works 10–12 (Exit Corridor) display three glossy, hyper-saturated digital pop-art sneaker illustrations framed in neon acrylic with zero explanatory wall text tying them to erosion or industrial materials.",
    teach:
      "Reviewing an entire exhibition—or writing an incisive catalog note evaluating a body of work—shifts your analytical lens from single-object critique to curatorial coherence. Rather than listing twelve isolated thumbs-up or thumbs-down mini-reviews, an exhibition critic evaluates how the pieces converse as an orchestrated whole: does the installed sequence substantiate, complicate, or contradict the stated curatorial thesis? How do pacing, wall density, lighting shifts, and transitions between rooms guide visitor comprehension? When outlier works disrupt the show—or when unexpected juxtapositions productively deepen the thesis—a credible review documents exact gallery evidence to judge whether the entire body of work holds together.",
    guided: {
      prompt:
        "Using the 'Material Thresholds' dossier in the stimulus, which evaluative claim assesses the exhibition's overall coherence with sharp curatorial evidence?",
      choices: [
        "Any group exhibition pairing physical concrete sculptures alongside contemporary digital illustrations is inherently incoherent because contrasting media should never share one building.",
        "Rooms A and B build cohesive material focus through lit concrete, oxidized steel, and plaster rubbings, yet unframed neon sneaker prints in the Exit Corridor fracture the erosion thesis.",
        "Works 10 through 12 earn the highest praise in the annex because glossy colorful illustrations lift visitor mood immediately before leaving a stark gray industrial gallery.",
      ],
      correct: 1,
      hint: "Judge how the entire installed progression—works, lighting, pacing, and transitions—aligns or conflicts with the exhibition's stated curatorial purpose.",
    },
    practice: {
      prompt:
        "While reviewing a solo retrospective of forty ceramic vessels, a critic notices the curator crammed all forty bowls shoulder-to-shoulder along two narrow shelves under flat fluorescent tubes, erasing distinctions between delicate early tea bowls and bold late sculptural vessels. How should the review address exhibition design?",
      choices: [
        "Evaluate curatorial installation directly as part of coherence—demonstrating with concrete spatial observations how crowded shelving and flat glare obscure the artist's chronological evolution.",
        "Ignore shelving, pacing, and lighting completely because exhibition reviewers should judge only isolated ceramic glazes as if looking at catalog photos.",
        "Blame the ceramic artist exclusively for producing too many vessels over a twenty-year career.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each evaluative observation from a Grade 12 exhibition review according to the dimension of exhibition coherence it examines.",
      pairs: [
        [
          "Assessing whether the opening gallery pairings genuinely test the curatorial wall text's central claim",
          "Thesis-to-selection alignment",
        ],
        [
          "Analyzing how wide spatial intervals in Room A slow viewer tempo before tighter salon hanging builds urgency in Room B",
          "Spatial pacing and installation flow",
        ],
        [
          "Evaluating whether an outlier medium expands the show's core question productively or derails conceptual momentum",
          "Role of variation versus rupture",
        ],
        [
          "Checking whether wall didactics illuminate historical provenance without dictating a single narrow reading",
          "Interpretive framing clarity",
        ],
      ],
    },
    check: {
      prompt:
        "How does a published *catalog note* evaluating a cohesive body of work differ subtly in purpose from an independent *newspaper exhibition review*, even though both rely on visual evidence?",
      choices: [
        "Catalog notes avoid citing specific artwork titles, completion dates, or materials because museum visitors already hold a printed checklist.",
        "Both synthesize formal through-lines with visual evidence, yet an independent review more freely critiques curatorial gaps and hanging missteps.",
        "Independent exhibition reviews omit judging overall coherence across rooms and focus instead on summarizing the lead artist's studio biography.",
      ],
      correct: 1,
    },
    reteach:
      "Walk an exhibition twice before writing a single critical paragraph. On your first pass, experience the rooms naturally as a curious visitor: where does the argument grab you, where does energy sag, and which adjacent pairings spark unexpected insight? On your second pass, audit like an editor carrying the curatorial statement in hand: check alignment between the stated premise and the actual objects on the wall, note how lighting and spacing shape rhythm, and test whether apparent outliers deepen the question or feel tacked on. Anchoring every evaluative verdict in specific room transitions and named works transforms personal reaction into authoritative public criticism.",
    transfer: {
      setting: "for a regional youth biennale catalog and arts blog",
      prompt:
        "You are assigned to review a twenty-piece regional student showcase titled 'After the Storm.' Sixteen works probe regional flooding through nuanced photography, woven reeds, and water-stained maps; four works are lighthearted fantasy dragon illustrations hung right at the entrance. How should your review frame a fair, rigorous critique?",
      choices: [
        "Dismiss the four fantasy illustrators harshly by name and argue that genre illustration should be permanently banned from juried regional shows.",
        "Praise all twenty pieces uniformly as a seamless curatorial triumph so neither participating students nor gallery coordinators experience criticism.",
        "Acknowledge the fantasy pieces' craft while showing how unframed entrance placement undercuts the flooding thesis, recommending tighter editing or clear section framing.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two seniors submit exhibition reviews of 'Material Thresholds.' Elena evaluates the entire three-room arc against its curatorial wall thesis—analyzing how the generous pacing and directional track lighting on cast concrete and oxidized steel in Rooms A and B enact architectural erosion convincingly, while demonstrating with specific gallery evidence how the unmediated neon sneaker prints in the Exit Corridor fracture conceptual closure. Gavin writes one sentence about each of the twelve pieces in numerical order ('Piece 1 was gray and solid; Piece 2 was rusty steel') and ends with 'Overall this was an interesting show with lots of variety.' Whose writing evaluates the coherence of a body of work?",
      choices: [
        "Elena's review, because it synthesizes curatorial thesis, spatial pacing, lighting, and transitional coherence using targeted exhibition-wide evidence.",
        "Gavin's review, because marching chronologically from Piece 1 through Piece 12 treats every exhibited artist with equal mechanical neutrality.",
        "Neither review, because an authentic critic must evaluate only single masterpieces rather than whole exhibitions.",
      ],
      correct: 0,
      rubric: {
        what: "writing an exhibition review or catalog note that evaluates how an entire body of work coheres around its curatorial purpose using gallery-specific evidence",
        notYet:
          "Catalogs isolated individual pieces sequentially or offers vague impressions without evaluating thesis alignment, spatial pacing, or overall coherence.",
        partly:
          "Comments on recurring themes across the exhibition and cites specific works, though evaluation of installation flow, curatorial transitions, or outlier impact remains underdeveloped.",
        yes:
          "Evaluates the whole body of work incisively—assessing thesis-to-selection alignment, installation pacing, lighting, and transitional coherence backed by concrete gallery evidence.",
      },
    },
  },

  "aivo.art.12.write-process-spec": {
    materials:
      "studio process step-log template, digital scale and measuring tools, equipment calibration/setting log, safety data sheet (SDS) PPE guide, and peer-replication test sheet",
    stimulus:
      "Procedure Sheet Comparison — Cyanotype Cotton Fabric Printing. Draft A: 'Mix the cyanotype blue chemicals with water, brush onto white cloth, put some leaves on it outside until it turns dark gray-blue, then rinse in the sink and let dry.' Draft B: 'Substrate: 100% unbleached mercerized cotton broadcloth, pre-washed in pH-neutral synthrapol to remove sizing. Sensitizer Ratio: Mix 1:1 by volume Stock Solution A (25 g ferric ammonium citrate in 100 mL distilled water) and Stock Solution B (10 g potassium ferricyanide in 100 mL distilled water) under dim tungsten safelight; wear nitrile gloves and eye protection. Coating & Drying: Brush 2 thin even cross-passes with hake brush; dry flat in light-tight cabinet 45 min. Exposure: Contact-frame under 365 nm UV lamp box at 18 cm distance for 8 min 30 sec (or midday summer sun until shadows bronze slightly). Development & Wash: Rinse 10 min in cool running tap water acidified with 5 mL white vinegar per liter until run-off clears; dry flat out of direct sun. Disposal: Neutralize small trays per studio chemical log—never pour concentrated stock down storm drains.'",
    teach:
      "Mastery in advanced media-making includes the ability to transfer technical knowledge cleanly so another studio artist can reproduce consistent results without guessing. A reproducible studio process specification reads like an engineering protocol rather than casual kitchen lore: it names exact substrates and preparation steps, quantifies ratios and concentrations, records explicit machine or environmental settings (UV wavelength and exposure duration, kiln cone and hold schedule, press blanket calibration, ink dilution, curing humidity), integrates concrete PPE, ventilation, and waste-disposal safety practices, and includes observable diagnostic checkpoints so a peer knows immediately whether a step succeeded before moving forward.",
    guided: {
      prompt:
        "Comparing Draft A and Draft B of the cyanotype fabric procedure in the stimulus, which three critical omissions make Draft A impossible for another student to replicate reliably and safely?",
      choices: [
        "Draft A forgets to suggest poetic titles for the cloth, omits historical facts about Anna Atkins, and leaves out exhibition framing instructions.",
        "Draft A uses too many technical chemistry words and specifies too many exact measurements for beginner printmakers.",
        "Draft A omits fabric fiber/pre-wash prep, exact chemical ratios and safelight/PPE safety controls, and calibrated UV exposure and acidified wash parameters.",
      ],
      correct: 2,
      hint: "Check what concrete measurements, substrate preparation, equipment settings, and safety/disposal protocols a stranger needs to repeat the print cleanly.",
    },
    practice: {
      prompt:
        "A ceramic student documents a stoneware glaze-application spec as: 'Dip bisque mug into celadon bucket quickly, wipe bottom, fire hot in kiln.' Which revision turns this vague reminder into a reproducible studio specification?",
      choices: [
        "Expand the note with vivid sensory adjectives describing how luminous, glossy, and jade-green the fired celadon mug should look after unloading.",
        "Log clay body, glaze specific gravity (1.48 g/mL), 3-second dip with 6 mm waxed foot, wet dust/N95 safety, and Cone 6 oxidation hold with witness cones.",
        "Replace written studio specifications entirely with a single high-resolution photograph of the finished fired celadon mug resting on the kiln shelf.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each essential section of a reproducible Grade 12 studio process specification to the concrete operational information it must supply.",
      pairs: [
        [
          "Materials and substrate prep",
          "Exact fiber, paper weight (gsm), clay body, primer coats, and pre-cleaning steps",
        ],
        [
          "Quantitative parameters and machine settings",
          "Measured mix ratios, press pressure gauges, kiln cones, UV exposure times, or curing intervals",
        ],
        [
          "Studio health, PPE, and disposal protocol",
          "Required gloves/respirator, local exhaust ventilation, SDS hazards, and compliant waste disposal",
        ],
        [
          "Observable checkpoint and troubleshooting guide",
          "Visual cues confirming a stage succeeded plus exact fixes if blotching, under-exposure, or cracking appears",
        ],
      ],
    },
    check: {
      prompt:
        "What is the definitive validation test proving that your written studio process specification truly works?",
      choices: [
        "Give the written spec without spoken coaching to a classmate unfamiliar with the method and verify they reproduce safe, consistent results.",
        "Read the completed specification silently to yourself at your studio bench and confirm that each step matches your personal memory.",
        "Check that the formatted procedure document uses clean numbered subheadings and fits tidily onto two laminated printshop binder pages.",
      ],
      correct: 0,
    },
    reteach:
      "The hardest part of writing a reproducible process spec is overcoming 'expert blindness'—all the tiny physical micro-adjustments your hands make automatically (dampening paper to cool matte softness, checking roller hiss on an ink slab, wearing nitrile gloves before opening ferric salts) that you forget to write down. Record yourself executing the process step by step, capturing every measurement, setting dial, drying cue, and safety precaution in real time. Then run a silent peer-replication trial: stand back with your hands in your pockets while a classmate follows *only* your sheet. Wherever they pause or guess, tighten that exact line until the document stands completely on its own.",
    transfer: {
      setting: "when handing off a shared school printshop workflow",
      prompt:
        "As graduating studio lead, you must leave a binder procedure so next year's printmaking class can seal and print textured intaglio collagraph plates cleanly without tearing the press blankets or lifting shellac. Which inclusion makes your handoff spec genuinely durable?",
      choices: [
        "Specify board weight, three ventilated dewaxed shellac coats with 2-hour dry times, 45-degree beveled edges, roller gauge settings, damp-pack cues, and vegetable-oil cleanup.",
        "Include a short reflective letter urging next year's seniors to experiment freely until each printer builds an intuitive personal feel for roller pressure and ink wiping.",
        "List only the commercial brand name of your favorite black etching ink and assume next year's instructor will demonstrate sealing, beveling, and cleanup verbally.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two seniors submit technical process specs for peer replication of relief woodcut printing on Japanese kozo paper. Priya documents block sanding grit (220-grit birch), exact oil-modified ink tack reduction (2 drops burnt plate oil per tablespoon), brayer charging texture cue ('soft satin hiss, zero orange-peel ridge'), baren hand-pressure sequence, ventilation/rag-disposal safety bin, and diagnostic troubleshooting for pale spots—and a classmate replicates a crisp edition solely from her sheet. Owen writes five informal sentences telling peers to 'carve cleanly, roll out enough ink, and rub firmly with a spoon until it looks good.' Whose specification achieves studio reproducibility?",
      choices: [
        "Owen's specification, because concise five-sentence summaries leave maximum room for creative personal interpretation during printmaking.",
        "Priya's specification, because quantified materials, sensory calibration cues, safety protocols, and troubleshooting checks let another student replicate reliable results independently.",
        "Both specifications equally, because traditional hand-rubbed printmaking depends purely on wrist talent that cannot be documented accurately.",
      ],
      correct: 1,
      rubric: {
        what: "documenting a studio technical process with quantified materials, calibrated settings, safety protocols, and observable checkpoints so another student can replicate it independently",
        notYet:
          "Writes vague informal summaries missing measurements, substrate preparation, equipment settings, or studio safety controls so a peer cannot repeat the process.",
        partly:
          "Lists main procedural steps in clear sequence with several useful details, though specific ratios, calibration settings, troubleshooting cues, or PPE/disposal steps remain incomplete.",
        yes:
          "Produces a complete, safety-integrated technical specification with exact substrate prep, quantified ratios/settings, observable checkpoints, and troubleshooting verified through independent peer replication.",
      },
    },
  },
};
