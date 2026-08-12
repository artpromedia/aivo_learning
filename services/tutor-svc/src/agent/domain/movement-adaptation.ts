/**
 * All-Tutors Agentic Program — adapt_movement_activity (tutor: vigor, PE/health/DAPE).
 *
 * Vigor's counterpart to Harmony's SEL menu: a fixed, authored table of
 * common school movement activities, each with a base form plus pre-written
 * adapted variants keyed by access-need category. The tool SELECTS from
 * this table — it composes no new movement instructions, so every variant
 * a learner receives has been reviewed as written.
 *
 * Guardrails the code alone can't show:
 *   - Category ids mirror `categoriseDapeGoal` in @aivo/scoring exactly:
 *     the variant maps are typed against `DapeCategory` and the recognised
 *     set derives from DAPE_CATEGORY_LABELS at runtime, so drift between
 *     the scorer and this table breaks the build, not a learner's session.
 *   - `brain.dape_profile` (loadDapeProfile output) may quote IEP goal text
 *     in `sampleGoal`, which can name a learner's health details. This
 *     module reads ONLY the category ids and never repeats profile text —
 *     the output speaks in movement terms, not learner-history terms.
 *   - While the access profile is active the base (standard) form is never
 *     offered and "high" intensity is clamped to moderate with a note:
 *     grading UP is the educator's decision, not this tool's.
 *   - An active profile without recognisable category detail is refused,
 *     never approximated — adapting blind is worse than not adapting.
 */
import { DAPE_CATEGORY_LABELS, type DapeCategory } from "@aivo/scoring";
import type { DomainToolContext } from "../tools.js";

const ENVIRONMENTS = ["classroom", "gym", "home", "outdoor"] as const;
type Environment = (typeof ENVIRONMENTS)[number];

const INTENSITIES = ["low", "moderate", "high"] as const;
type Intensity = (typeof INTENSITIES)[number];

export const ADAPT_MOVEMENT_ACTIVITY_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Adapt a common school movement activity for this learner. With an active DAPE/access profile it returns " +
    "authored adapted variants matched to the profile's access-need categories — never the standard form, and " +
    "never above moderate intensity. Without a profile it returns the standard form. Table selection only: it " +
    "invents no adaptation and refuses when the profile lacks category detail.",
  parameters: {
    type: "object",
    properties: {
      activity: {
        type: "string",
        description:
          'Movement activity to run, e.g. "jumping jacks", "relay race", "stretching". Unknown names match to the nearest supported activity by keyword.',
      },
      environment: {
        type: "string",
        enum: ENVIRONMENTS as unknown as string[],
        description: "Where the activity happens — tailors the space-clearing safety note.",
      },
      intensity: {
        type: "string",
        enum: INTENSITIES as unknown as string[],
        description:
          'Requested effort level. "high" is clamped to moderate whenever the access profile is active.',
      },
    },
    required: ["activity"],
    additionalProperties: false,
  },
};

export interface MovementAdaptationEntry {
  id: string;
  name: string;
  /** Lowercase, punctuation-free match keywords; matching is whole-word,
   *  so "hop" matches "hop over" but never "shopping". */
  keywords: readonly string[];
  /** Base (standard-track) form — never surfaced while the access profile is active. */
  base: string;
  /** Authored adapted variants by access-need category. Sparse on purpose:
   *  a missing key means "no reviewed adaptation exists", which the
   *  executor reports honestly instead of improvising one. */
  variants: Partial<Record<DapeCategory, { variant: string; rationale: string }>>;
}

/**
 * Authored adaptation table. Array order is the nearest-match tie-break,
 * so new entries append or consciously reorder. Every string stays under
 * 200 chars — entries ride inside the turn prompt as written.
 */
export const MOVEMENT_ADAPTATION_TABLE: readonly MovementAdaptationEntry[] = [
  {
    id: "jumping-jacks",
    name: "Jumping Jacks",
    keywords: ["jumping jacks", "jumping jack", "star jumps", "star jump", "jacks", "jumping"],
    base: "Feet together, arms at sides; jump feet apart while the arms swing overhead, then jump back together. Aim for 2 sets of 10 at a steady rhythm.",
    variants: {
      locomotor: {
        variant:
          "Step-jacks: step one foot out to the side as the arms rise, step back in, then the other side — the same pattern with no jump.",
        rationale: "Keeps the arm-leg sequencing practice while removing the two-foot jump.",
      },
      balance: {
        variant:
          "Wall-jacks: one hand rests on a wall or chair back; do half-jacks with the free arm and outside leg, switching sides each set.",
        rationale: "A steady point of contact lets the pattern be practised without a balance cost.",
      },
      midline_crossing: {
        variant:
          "Cross-jacks: on each beat, swing the arms across the body to tap opposite shoulders instead of overhead.",
        rationale: "Turns every beat into a cross of the midline.",
      },
      heavy_work: {
        variant:
          "Power-jacks: slow-motion jacks pressing the palms together firmly overhead on each rise, 8 slow repeats.",
        rationale: "Adds pushing effort and deep-pressure input at a lower repeat count.",
      },
      vestibular: {
        variant:
          "Planted jacks: both feet stay on the floor, arms only, eyes on one spot at eye level, counting slowly.",
        rationale: "Removes the head bounce so the movement comes without rapid head motion.",
      },
      object_control: {
        variant: "Beanbag jacks: hold a beanbag and pass it hand-to-hand overhead every fourth jack.",
        rationale: "Threads a simple catch-and-pass into a familiar rhythm.",
      },
    },
  },
  {
    id: "relay-race",
    name: "Relay Race",
    keywords: ["relay race", "relay", "race", "races", "sprint", "running", "run"],
    base: "Teams line up; each runner carries the baton to the marker and back, then hands off. First team to get every runner home wins.",
    variants: {
      locomotor: {
        variant:
          "Choice-of-travel relay: each runner picks how to travel — walk, march, side-step, or scoot — and the team cheers every finish, not the clock.",
        rationale: "Lets each learner use a travel pattern they can do while staying part of the team.",
      },
      balance: {
        variant:
          "Steady-path relay: walk the lap along a floor line carrying the baton with both hands; a wobble just means pause and reset.",
        rationale: "Swaps speed for a walkable line so balance is practised without racing pressure.",
      },
      heavy_work: {
        variant: "Cargo relay: push a weighted box or pull a loaded wagon to the marker and back instead of sprinting.",
        rationale: "Turns the lap into pushing and pulling effort.",
      },
      object_control: {
        variant: "Carry-and-drop relay: balance a beanbag on a paddle to the marker, drop it in a bucket, and jog back.",
        rationale: "Adds an object-control task and makes control matter more than pace.",
      },
      fine_motor: {
        variant:
          "Clip relay: at the marker, pin one clothespin onto a card before returning; the team finishes when the card is full.",
        rationale: "Builds a pinch-and-place task into every lap.",
      },
      vestibular: {
        variant:
          "Straight-lane relay: walk a marked straight lane with no quick turns at the marker — hand off, then sit and cheer the next teammate.",
        rationale: "Avoids fast turns and spins while keeping the turn-taking fun.",
      },
    },
  },
  {
    id: "stretching",
    name: "Stretching",
    keywords: ["stretching", "stretch", "stretches", "cool down", "cooldown", "warm up", "warmup"],
    base: "Slow full-body routine: reach for the sky, side bends, toe reaches, and shoulder rolls, holding each stretch for a slow count of ten.",
    variants: {
      balance: {
        variant:
          "Supported stretches: do every reach and bend sitting tall in a chair or with one hand on the wall.",
        rationale: "Full stretch benefit with no free-standing demand.",
      },
      midline_crossing: {
        variant:
          "Cross-body stretch set: reach the right hand toward the left foot, hug the left arm across the chest, then swap sides slowly.",
        rationale: "Every hold crosses the midline in a slow, controlled way.",
      },
      heavy_work: {
        variant:
          "Press-and-stretch: between stretches, press the palms together hard for a count of five, then push flat hands into the floor or wall.",
        rationale: "Alternates stretching with pushing effort for grounding deep-pressure input.",
      },
      fine_motor: {
        variant:
          "Hand and finger set: spread the fingers wide like a star, curl into a soft fist, touch each fingertip to the thumb, repeat slowly.",
        rationale: "Brings the routine down to the small muscles of the hands.",
      },
      handwriting_prep: {
        variant:
          "Writing warm-up: wrist circles, finger spreads, then slow air-tracing of big circles and straight lines with a long arm.",
        rationale: "Loosens exactly the wrist and finger movers used for writing.",
      },
      vestibular: {
        variant:
          "Head-steady stretches: only stretches that keep the head upright — arm reaches, shoulder rolls, gentle side reaches; skip toe touches.",
        rationale: "Keeps the head level so no stretch brings a big position change.",
      },
    },
  },
  {
    id: "obstacle-course",
    name: "Obstacle Course",
    keywords: ["obstacle course", "obstacle", "obstacles", "course", "stations"],
    base: "Set 4-6 stations: crawl under a rope, step through hoops, weave the cones, hop the line, and finish with a big jump. Move through in order.",
    variants: {
      locomotor: {
        variant:
          "Pick-your-move course: at each station a picture card offers two ways through (step or hop, crawl or walk); the learner picks one.",
        rationale: "Every station has a doable option, so the course order is the challenge, not the moves.",
      },
      balance: {
        variant:
          "Wide-base course: swap the hop-line for a wide floor-tape path and add a hand-hold point at each station.",
        rationale: "Widens every surface and adds support so stations never stack balance demands.",
      },
      heavy_work: {
        variant:
          "Push-pull course: stations become push the box to the cone, pull along the rope line, carry two filled bottles to the hoop.",
        rationale: "Rebuilds the course around pushing, pulling, and carrying.",
      },
      vestibular: {
        variant:
          "Level-head course: remove rolls, spins, and quick direction changes; stations flow one way with a calm walk between each.",
        rationale: "Keeps movement flowing without sudden head-position changes.",
      },
      object_control: {
        variant:
          "Carry course: bring a ball through the course — roll it under the rope, bounce it in the hoop, kick it gently past the cones.",
        rationale: "Threads throw, bounce, roll, and kick practice through every station.",
      },
      fine_motor: {
        variant:
          "Latch course: each station ends with a small hand task — clip a peg, zip a pouch, thread a ring — before moving on.",
        rationale: "Adds a hand-skill checkpoint to every station.",
      },
    },
  },
  {
    id: "ball-toss",
    name: "Ball Toss",
    keywords: ["ball toss", "toss", "throw", "throwing", "catch", "catching", "ball"],
    base: "Partners stand a few steps apart and toss a playground ball back and forth, taking one step back after every five clean catches.",
    variants: {
      object_control: {
        variant:
          "Big-and-slow toss: use a beach ball or balloon at a short distance; count catches out loud and celebrate every five.",
        rationale: "A larger, slower ball gives more time to track it and close the hands on it.",
      },
      locomotor: {
        variant: "Roll-and-walk toss: roll the ball to a floor target, walk to collect it, and roll it back to the start.",
        rationale: "Pairs each throw with a travel task at walking pace.",
      },
      balance: {
        variant: "Seated toss: partners sit on chairs or the floor and toss a soft ball underhand.",
        rationale: "Removes the standing demand so hands and eyes get all the attention.",
      },
      midline_crossing: {
        variant: "Side-scoop toss: catch the ball at one hip and toss it from the other side, swapping sides each turn.",
        rationale: "Each catch-and-throw sweeps the ball across the body.",
      },
      fine_motor: {
        variant: "Squeeze-ball toss: use a soft squeeze ball; squeeze it slowly three times before each underhand toss.",
        rationale: "Adds grasp-and-release work to every exchange.",
      },
      heavy_work: {
        variant:
          "Push pass: from sitting or standing, push a slightly weighted ball from the chest to a close partner with both hands.",
        rationale: "Turns the toss into a two-hand pushing effort.",
      },
    },
  },
  {
    id: "hopscotch",
    name: "Hopscotch",
    keywords: ["hopscotch", "hop scotch", "hopping", "hop"],
    base: "Toss a marker onto a numbered square, hop through the grid on one foot (two feet on side-by-side squares), turn, and hop back to collect it.",
    variants: {
      locomotor: {
        variant: "Step-scotch: step from square to square with both feet allowed everywhere; the number order stays the challenge.",
        rationale: "Keeps the sequencing game while removing the one-foot hop.",
      },
      balance: {
        variant:
          "Rail hopscotch: play beside a wall or rail so a hand can rest on it during any hop; two-foot landings always allowed.",
        rationale: "Support on demand keeps the hopping honest but never risky.",
      },
      vestibular: {
        variant:
          "No-turn hopscotch: travel one way through the grid, then walk around the outside back to the start instead of spinning at the end.",
        rationale: "Drops the mid-grid turn, the fastest head movement in the game.",
      },
      object_control: {
        variant:
          "Target-first hopscotch: score by tossing the marker onto the called number from behind the line; walking the grid is the victory lap.",
        rationale: "Moves the challenge to the underhand target toss.",
      },
      fine_motor: {
        variant: "Pinch-pickup hopscotch: end each run by lifting the flat marker with just the fingertips and thumb.",
        rationale: "The flat-marker pickup is a natural pinch-grip challenge.",
      },
      handwriting_prep: {
        variant: "Chalk-keeper hopscotch: between turns, the learner chalks the next square and writes its number big and clear.",
        rationale: "Number-writing at chalk scale is direct letter-formation practice.",
      },
    },
  },
  {
    id: "jump-rope",
    name: "Jump Rope",
    keywords: ["jump rope", "jumprope", "skipping rope", "rope", "skipping", "skip"],
    base: "Turn the rope overhead and jump it with both feet as it passes, building toward 20 unbroken jumps at a steady rhythm.",
    variants: {
      locomotor: {
        variant: "Floor-rope jumps: lay the rope straight on the ground and jump or step side-to-side over it in rhythm.",
        rationale: "Practises the timing and two-foot pattern with nothing to trip on.",
      },
      balance: {
        variant:
          "Supported line jumps: hold a partner's hand or a rail and hop over a floor line, swapping the support hand halfway.",
        rationale: "The support hand keeps repeated small jumps safe.",
      },
      heavy_work: {
        variant:
          "Heavy-rope swings: hold a folded rope in both hands and swing it side to side like a heavy pendulum for slow counts of ten.",
        rationale: "Two-hand swinging of a weighted rope is strong pushing-and-pulling work.",
      },
      midline_crossing: {
        variant:
          "Figure-eight swings: hold the folded rope in both hands and trace a big sideways eight across the body — no jumping.",
        rationale: "The figure-eight sweep crosses the midline on every pass.",
      },
      vestibular: {
        variant: "Step-the-line: step over a floor rope slowly, forward and back, eyes ahead — no bouncing.",
        rationale: "Keeps the rope-timing fun without repeated head bounce.",
      },
    },
  },
  {
    id: "animal-walks",
    name: "Animal Walks",
    keywords: ["animal walks", "animal walk", "bear crawl", "crab walk", "frog jumps", "frog jump", "animal"],
    base: "Travel across the space as different animals: bear crawl on hands and feet, crab walk on hands and heels, frog jumps, penguin waddle.",
    variants: {
      locomotor: {
        variant:
          "Two-animal menu: offer just bear crawl and penguin waddle, demonstrate each first, and travel a short line one animal at a time.",
        rationale: "Fewer patterns and a short path make each animal walk plannable.",
      },
      heavy_work: {
        variant:
          "Heavy-animal set: slow bear crawl, seal drag (pull along on forearms), and turtle walk with a cushion balanced on the back.",
        rationale: "These animals load the arms and trunk for strong grounding input.",
      },
      balance: {
        variant:
          "Tall-animal set: flamingo stand near a wall, giraffe tip-toe walk with a hand-hold, penguin waddle heel-to-toe.",
        rationale: "Turns the game toward supported stillness and narrow-base walking.",
      },
      vestibular: {
        variant:
          "Ground-level animals: keep every animal belly-down or on all fours — snake slither, turtle crawl — and skip rolls or spins.",
        rationale: "Keeps the head near level while staying fully in the game.",
      },
      midline_crossing: {
        variant:
          "Crossing critters: crab-walk sideways leading with the far hand, and bear-crawl tapping the opposite knee at each step.",
        rationale: "Builds an opposite-side reach into each animal's step.",
      },
      fine_motor: {
        variant:
          "Paws-and-claws: between animals, do five slow claw squeezes — spread the fingers wide, then curl them like a cat.",
        rationale: "Adds hand strengthening between travel turns.",
      },
    },
  },
  {
    id: "line-walk",
    name: "Balance Line Walk",
    keywords: ["balance beam", "beam", "line walk", "balance line", "tightrope", "balance walk", "heel to toe"],
    base: "Walk heel-to-toe along a floor line or low beam, arms out wide, to the end and back without stepping off.",
    variants: {
      balance: {
        variant:
          "Wide-line walk: use a wide tape path with a wall within reach; flat steps first, heel-to-toe only once steady.",
        rationale: "Grades the challenge down to a wide path with support in reach.",
      },
      locomotor: {
        variant: "Stepping-stone line: place flat markers along the line and step from marker to marker at any pace.",
        rationale: "Turns one long balance task into a series of single planned steps.",
      },
      vestibular: {
        variant:
          "Eyes-forward walk: fix the eyes on a target at the end of the line and walk slowly toward it, pausing whenever needed.",
        rationale: "A fixed gaze point steadies the visual field during the walk.",
      },
      heavy_work: {
        variant: "Bucket-carry walk: walk the wide line carrying a small weighted bucket in both hands at the middle of the body.",
        rationale: "A two-hand carry adds grounding effort that many walkers find steadying.",
      },
      object_control: {
        variant: "Beanbag walk: walk the line with a beanbag flat on one palm, swapping palms at the turn.",
        rationale: "Adds a light object-control layer once the path itself is easy.",
      },
    },
  },
  {
    id: "freeze-dance",
    name: "Freeze Dance",
    keywords: ["freeze dance", "freeze", "dance", "dancing", "music game"],
    base: "Dance freely while the music plays; when it stops, freeze like a statue and hold until the music starts again.",
    variants: {
      locomotor: {
        variant:
          "Copy-move freeze dance: the leader shows one simple move per song section — march, sway, stomp — and everyone copies until the freeze.",
        rationale: "One modelled move at a time replaces open-ended improvising.",
      },
      balance: {
        variant: "Freeze-with-a-base: every freeze is a two-feet-planted pose, with a chair back in reach for any statue.",
        rationale: "Statues with a wide base make the freeze a fair challenge.",
      },
      vestibular: {
        variant: "Sway-and-freeze: moves are sways, steps, and arm waves — no spins or jumps — set to slow-song music.",
        rationale: "Keeps the game's rhythm without whirling the head.",
      },
      heavy_work: {
        variant:
          "Strong-statue freeze: every freeze is a push pose — palms pressed together, wall push, or floor press — held for a count of five.",
        rationale: "Turns each freeze into a burst of deep-pressure work.",
      },
      midline_crossing: {
        variant:
          "Cross-beat dance: the called moves are cross-taps — hand to opposite knee, elbow to opposite side — frozen mid-cross when the music stops.",
        rationale: "Loads the dance with midline crosses at the learner's own tempo.",
      },
      fine_motor: {
        variant: "Finger-dance freeze: dance with hands only — finger wiggles, piano taps, open-shut — and freeze the fingers mid-shape.",
        rationale: "Shrinks the dance to finger isolation work.",
      },
    },
  },
  {
    id: "yoga-poses",
    name: "Yoga Poses",
    keywords: ["yoga", "yoga poses", "pose", "poses", "tree pose", "mindful movement"],
    base: "Flow through simple poses — mountain, star, tree, cat-cow, child's pose — holding each for three slow breaths.",
    variants: {
      balance: {
        variant:
          "Wall-tree flow: do tree and star with the back near a wall and the toes of the lifted foot resting on the floor or a block.",
        rationale: "Support and a toe-touch make single-leg poses achievable holds.",
      },
      heavy_work: {
        variant:
          "Press-pose flow: favour downward dog, plank on knees, and chair pose — poses that press the hands or feet into the floor.",
        rationale: "Weight-bearing poses deliver steady grounding input.",
      },
      vestibular: {
        variant:
          "Upright flow: keep every pose head-above-heart — mountain, star, chair, seated twist — and skip forward folds and downward dog.",
        rationale: "No pose tips the head below the heart.",
      },
      fine_motor: {
        variant:
          "Hand-shape flow: add a hand shape to each pose — star fingers in star, cupped hands in tree, finger-to-thumb circles when seated.",
        rationale: "Every hold doubles as finger-position practice.",
      },
      midline_crossing: {
        variant: "Twist flow: favour seated twists, cross-legged folds, and eagle arms where one arm wraps across the other.",
        rationale: "The flow's shapes all wrap or twist across the midline.",
      },
      locomotor: {
        variant: "Pose-to-pose path: place pose cards in a line across the floor and walk to each card to do its pose.",
        rationale: "Adds a simple travel-and-stop structure between holds.",
      },
    },
  },
  {
    id: "wall-push",
    name: "Wall Push-Ups",
    keywords: ["wall push", "wall push ups", "wall pushups", "push ups", "pushups", "push up", "wall press"],
    base: "Stand a big step from the wall, hands flat at shoulder height; bend the elbows to bring the nose toward the wall, then push back. Two sets of eight.",
    variants: {
      heavy_work: {
        variant: "Long-hold wall press: push the wall as if trying to move it for a slow five-count, rest, repeat five times.",
        rationale: "Sustained pushing is the classic whole-body heavy-work input.",
      },
      balance: {
        variant: "Split-stance wall push: one foot ahead of the other, both heels down, small slow bends only.",
        rationale: "A staggered stance keeps the body steady through each push.",
      },
      fine_motor: {
        variant:
          "Fingertip wall press: press just the finger pads into the wall gently for a five-count, then flatten the palms and push.",
        rationale: "Wakes up the small hand muscles before the big push.",
      },
      handwriting_prep: {
        variant:
          "Write-then-push: air-write one big letter on the wall with a finger, do three wall push-ups, then repeat with a new letter.",
        rationale: "Pairs shoulder-strength work with large-scale letter formation.",
      },
      locomotor: {
        variant: "March-and-push: march in place for eight counts, walk to the wall, do four wall push-ups, walk back, repeat.",
        rationale: "Wraps the pushes in a simple repeatable travel loop.",
      },
      midline_crossing: {
        variant: "Cross-arm wall taps: between push-ups, tap the wall across the body with the opposite hand, five times each side.",
        rationale: "Adds a crossing reach in the rest between sets.",
      },
    },
  },
];

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Category ids this table recognises — derived from the scorer's label map
 *  so the executor and categoriseDapeGoal can never disagree silently. */
const KNOWN_CATEGORIES: ReadonlySet<string> = new Set(Object.keys(DAPE_CATEGORY_LABELS));

const normalise = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Nearest match: exact name/id first, then whole-word keyword hits scored
 *  by total matched keyword length (longer = more specific). Ties keep the
 *  earlier table entry, so identical input always resolves identically. */
function matchActivity(raw: string): MovementAdaptationEntry | null {
  const norm = normalise(raw);
  if (!norm) return null;
  for (const entry of MOVEMENT_ADAPTATION_TABLE) {
    if (norm === normalise(entry.name) || norm === normalise(entry.id)) return entry;
  }
  const padded = ` ${norm} `;
  let best: MovementAdaptationEntry | null = null;
  let bestScore = 0;
  for (const entry of MOVEMENT_ADAPTATION_TABLE) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (padded.includes(` ${kw} `)) score += kw.length;
    }
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}

/** Reads only `active` and recognised category ids from brain.dape_profile
 *  (loadDapeProfile shape). Goal text and labels are deliberately ignored —
 *  nothing from the profile is ever echoed into the output. */
function accessProfileOf(brain: Record<string, unknown> | undefined): {
  active: boolean;
  categories: DapeCategory[];
} {
  const profile = brain?.dape_profile;
  if (profile === null || typeof profile !== "object" || Array.isArray(profile)) {
    return { active: false, categories: [] };
  }
  const p = profile as Record<string, unknown>;
  if (p.active !== true) return { active: false, categories: [] };
  const categories: DapeCategory[] = [];
  for (const item of Array.isArray(p.categories) ? p.categories : []) {
    if (item === null || typeof item !== "object") continue;
    const id = (item as Record<string, unknown>).id;
    if (typeof id === "string" && KNOWN_CATEGORIES.has(id) && !categories.includes(id as DapeCategory)) {
      categories.push(id as DapeCategory);
    }
  }
  return { active: true, categories };
}

const SPACE_NOTES: Record<Environment, string> = {
  classroom: "Clear desks, chairs, and bags well away from the movement space before starting.",
  gym: "Check the gym floor is dry and clear of loose equipment before starting.",
  home: "Move furniture, toys, and rugs out of the movement space before starting.",
  outdoor: "Check the ground for rocks, holes, and slippery patches before starting.",
};

const DEFAULT_SPACE_NOTE = "Clear a space at least an arm-span wide in every direction before starting.";

function safetyNotes(environment: Environment | undefined): string[] {
  return [
    environment ? SPACE_NOTES[environment] : DEFAULT_SPACE_NOTE,
    "Stop right away if anything hurts, pinches, or feels wrong, and tell an adult.",
    "Take sips of water before and after moving — keep a water break in reach.",
  ];
}

export function adaptMovementActivity(
  args: Record<string, unknown>,
  ctx: DomainToolContext,
): Record<string, unknown> {
  const rawActivity = args.activity;
  if (typeof rawActivity !== "string" || !rawActivity.trim()) {
    return { error: 'activity is required — name a school movement activity, e.g. "jumping jacks"' };
  }
  const envArg = args.environment;
  if (envArg !== undefined && !(ENVIRONMENTS as readonly unknown[]).includes(envArg)) {
    return { error: 'environment must be one of "classroom", "gym", "home", "outdoor"' };
  }
  const intensityArg = args.intensity;
  if (intensityArg !== undefined && !(INTENSITIES as readonly unknown[]).includes(intensityArg)) {
    return { error: 'intensity must be one of "low", "moderate", "high"' };
  }
  const environment = envArg as Environment | undefined;
  const intensity = intensityArg as Intensity | undefined;

  const entry = matchActivity(rawActivity);
  if (!entry) {
    const supported = MOVEMENT_ADAPTATION_TABLE.map((e) => e.name.toLowerCase()).join(", ");
    return { error: `unknown activity "${clip(rawActivity, 40)}" — supported: ${supported}` };
  }

  const { active, categories } = accessProfileOf(ctx.brain);
  const safety_notes = safetyNotes(environment);

  if (!active) {
    return {
      activity: entry.name,
      track: "standard",
      ...(intensity ? { intensity } : {}),
      variant: clip(entry.base, 200),
      safety_notes,
      note: "no DAPE/access profile on record — standard track",
    };
  }

  if (categories.length === 0) {
    return {
      error:
        "access profile lacks category detail — ask the educator to review the DAPE plan; not adapting blind",
    };
  }

  // Profile category order is goal-count priority (buildDapeProfileSummary),
  // so the first four adaptations are the ones the learner works on most.
  const adaptations = categories
    .map((cat) => ({ cat, authored: entry.variants[cat] }))
    .filter((x): x is { cat: DapeCategory; authored: { variant: string; rationale: string } } =>
      x.authored !== undefined,
    )
    .slice(0, 4)
    .map(({ cat, authored }) => ({
      for_category: cat,
      variant: clip(authored.variant, 200),
      rationale: clip(authored.rationale, 200),
    }));

  if (adaptations.length === 0) {
    // No reviewed variant of THIS activity fits — point at activities that
    // do fit rather than falling back to the standard form.
    const alternates = MOVEMENT_ADAPTATION_TABLE.filter((e) =>
      categories.some((cat) => e.variants[cat] !== undefined),
    )
      .slice(0, 3)
      .map((e) => e.name.toLowerCase());
    const forWhom = categories.slice(0, 4).join(", ");
    return {
      error:
        `no authored adaptation of "${entry.name}" fits this learner's access-need categories (${forWhom})` +
        (alternates.length > 0 ? ` — try: ${alternates.join(", ")}` : " — pick a different activity"),
    };
  }

  const clampedHigh = intensity === "high";
  return {
    activity: entry.name,
    track: "dape",
    ...(intensity ? { intensity: clampedHigh ? "moderate" : intensity } : {}),
    ...(clampedHigh
      ? { intensity_note: "high intensity is not offered while an access profile is active — clamped to moderate" }
      : {}),
    adaptations,
    safety_notes,
    source: "authored adaptation table + learner access profile",
  };
}
