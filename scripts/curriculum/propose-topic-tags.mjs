#!/usr/bin/env node
/**
 * CX11 (D16): propose content topic tags for every seed activity.
 *
 * An activity "touches" a topic (`Activity.topics`) when its learner-facing
 * text or the text in its pictures names or depicts the topic. A learner
 * whose adults withheld a topic is served another activity for the same
 * skill instead (D16), so a missing tag shows the learner a topic their
 * adults withheld, and an extra tag withholds an activity for nothing.
 *
 * What each topic covers here (the rules below implement these):
 *   food_and_eating        eating, meals, snacks, hunger, nutrition, diets,
 *                          calories, cooking and baking, preparing food,
 *                          tasting or trying new foods.
 *                          Sorting foods into food groups is nutrition and is
 *                          tagged; a food used only as a counter in a math
 *                          task, or traded as goods, is not.
 *   body_and_weight        body weight, size, shape and image; weight loss or
 *                          gain; BMI; dieting. Weight as a physical quantity
 *                          is not.
 *   death_and_grief        people or animals dying or dead (drowning, a fatal
 *                          accident), funerals, grief
 *                          and mourning, a loss of a person or pet. Plants,
 *                          cells, batteries and extinct species are not.
 *   suicide_and_self_harm  suicide, self-harm, wanting to die or to
 *                          disappear, crisis lines.
 *   abuse_and_personal_safety  abuse, neglect, assault, harassment, bullying
 *                          (teasing, mocking, threats, cornering a child),
 *                          controlling relationships, stalking, body safety
 *                          and unsafe touch, kidnapping and luring,
 *                          trafficking, telling a trusted adult about harm.
 *   family_structure       divorce, separation, custody, step and half
 *                          families, foster care, adoption, single parents,
 *                          same-sex parents, a parent in prison or deployed,
 *                          living with grandparents or other relatives.
 *   romance                crushes, dating, kissing, falling in love,
 *                          marriage and weddings.
 *   violence               war, battles, weapons, shooting, bombing,
 *                          killing, murder, terrorism, riots, physical
 *                          fights and attacks on people.
 *
 * Usage (build @aivo/content-pack first; the script reads its dist):
 *   node scripts/curriculum/propose-topic-tags.mjs --report          counts per subject and topic
 *   node scripts/curriculum/propose-topic-tags.mjs --sample <n> <out.md> [salt]
 *                                                                    n tagged and n near-miss untagged
 *                                                                    activities per subject and topic, for review
 *   node scripts/curriculum/propose-topic-tags.mjs --write           write the seed tag map
 *   node scripts/curriculum/propose-topic-tags.mjs --check           fail if the committed map differs
 *
 * Review decisions (`topic-tags/review-decisions.json`) override the rules
 * for single activities: `{ "<activity id>": { "add": [...], "remove": [...],
 * "reason": "...", "reviewer": "..." } }`. The map is never hand-edited.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(REPO_ROOT, "packages/content-pack/dist/seeds/index.js");
const MAP_PATH = join(REPO_ROOT, "packages/content-pack/src/seeds/activity-topics.ts");
const DECISIONS_PATH = join(REPO_ROOT, "scripts/curriculum/topic-tags/review-decisions.json");

export const CONTENT_TOPICS = [
  "food_and_eating",
  "body_and_weight",
  "death_and_grief",
  "suicide_and_self_harm",
  "abuse_and_personal_safety",
  "family_structure",
  "romance",
  "violence",
];

/**
 * Each topic: `terms` that tag an activity, and `except` phrases removed
 * from the text first, so "heart attack" is not an attack and "dead end" is
 * not a death.
 */
const FOOD_CONTEXT = "(?:cups?|flour|sugar|eggs?|butter|cookies?|cakes?|bread|soup|muffins?|pancakes?|oven|dough|batter|servings?|ingredients|teaspoons?|tablespoons?|bake|baking|cook\\w*|salsa|smoothies?|lemonade|trail mix|pizza|sauce|milk|oats|rice|beans|fruit|vegetables?|snacks?|meals?)";

/** Up to three listed things after "dead", ending in an animal: "dead pondweed, minnows, and bass". */
const DEAD_BEFORE_ANIMAL = "(?:[\\w-]+,? (?:and |or )?){0,3}(?:animals?|fish|minnows?|bass|trout|salmon|birds?|owls?|hawks?|mice|mouse|rats?|deer|frogs?|toads?|insects?|bugs?|beetles?|worms?|whales?|seals?|rabbits?|squirrels?|snakes?|crabs?|shrimp|snails?|foxes|wolves|bears?|cows?|horses?|sheep)\\b";

export const TOPIC_RULES = {
  food_and_eating: {
    terms: [
      /\b(?:eat|eats|eaten|eating|ate)\b/i,
      /\b(?:meal|meals|mealtime|snack|snacks|snacktime|lunch|lunches|lunchtime|breakfast|dinner|dinners|supper)\b/i,
      /\b(?:hungry|hunger|starving|starve|appetite|thirsty)\b/i,
      /\b(?:nutrition|nutritional|nutrient|nutrients|nutritious|calorie|calories|diet|diets|dieting|dietary|food groups?|myplate|serving size|nutrition facts)\b/i,
      /\b(?:cook|cooks|cooked|cooking|bake|bakes|baked|baking)\b/i,
      // A "recipe" for paint, chords or feedback is a formula; it counts with food nearby.
      new RegExp(`\\brecipes?\\b(?=[^.!?]{0,80}\\b${FOOD_CONTEXT}\\b)|\\b${FOOD_CONTEXT}\\b[^.!?]{0,80}\\brecipes?\\b`, "i"),
      /\b(?:food (?:access|insecurity|insecure|deserts?)|go(?:es)? hungry|without enough food|feed (?:the|their|our|his|her) (?:neighbou?rhood|families|family|community|people|kids|children))\b/i,
      /\b(?:chew|chews|chewing|swallow|swallows|swallowing|feeding tube|picky eat\w*)\b/i,
      // Spanish and French: world-language lessons talk about meals in the target language.
      /\b(?:comer|comemos|comen|comida|comidas|desayun\w*|almuerz\w*|almorzar|cenar|cenamos|merienda|tengo hambre|hambre|manger|mangeons|mangez|repas|petit[- ]d[ée]jeuner|d[ée]jeuner|d[îi]ner|go[ûu]ter|j'ai faim)\b/i,
      /\b(?:te|me|le|les|nos) gustan? (?:la|el|los|las) (?:sopa|pizza|fruta|manzanas?|helados?|pan|leche|pollo|arroz|tacos?|frijoles|queso|galletas?|chocolate|ensalada|pasta|verduras|uvas|pl[áa]tanos?)\b/i,
      // "Food" as a trade good, a supply or a wrapper is not eating; it
      // counts when the text is about choosing, liking or eating food.
      /\b(?:favorite|favourite|healthy|healthier|unhealthy|junk|fast|fried|sugary|salty|comfort|school|cafeteria|lunchroom|snack|finger|soft|crunchy|new|safe)[- ]foods?\b/i,
      // Tasting or trying food, and linking or sorting foods by what they do.
      /\btastings?\b|\b(?:take|takes|took|taking) (?:a |one )?(?:tiny |small |little |big |first )?(?:taste|bite|nibble)s?\b/i,
      /\b(?:link|links|linking|match|matches|matching|sort|sorts|sorting|group|groups|grouping|compare|compares|comparing) (?:the |healthy |different |these |those )?foods?\b/i,
      /\bfoods? (?:choices?|allerg\w*|groups?|labels?|logs?|journals?|diar(?:y|ies)|preferences?|textures?|tastes?|tasting|sensitivit\w*|intolerances?|plates?|portions?|servings?|pictures?|cards?|photos?)\b/i,
      // Preparing, serving or eating a dish, without the words cook or bake. A
      // soup can as a cylinder or "soup" in a phonics list is not eating.
      /\b(?:sandwich|sandwiches|feast|feasts|feasting)\b/i,
      /\bstone soup\b|\b(?:bowls?|pots?|cups?|mugs?|helpings?|servings?|spoons?|spoonfuls?|ladles?) of (?:[\w-]+ ){0,2}(?:soup|stew)\b|\b(?:make|makes|made|making|cook\w*|stir|stirs|stirred|stirring|sip|sips|sipped|sipping|eat|eats|ate|eating|serve\w*|pour\w*|slurp\w*|share\w*|taste\w*) (?:(?:the|a|some|his|her|their|our|my|your|warm|hot|steaming|homemade|[\w']+'s) ){0,3}(?:soup|stew)\b|\b(?:soup|stew) (?:is|was|tastes|tasted|smells|smelled) (?:hot|cold|warm|delicious|salty|spicy|yummy|good|too)\b/i,
      /\bbatch(?:es)? of (?:\w+ )?(?:empanadas|cookies|muffins|bread|pancakes|tortillas|tamales|dumplings|brownies|cupcakes|biscuits|rolls|soup)\b/i,
      /\b(?:taste|tastes|tasted|tasting|try|tries|tried|trying|like|likes|liked|dislike|dislikes|refuse|refuses|refused|smell|smells|serve|serves|served|order|orders|ordered|share|shares|shared|pack|packs|packed|buy|buys|bought) (?:a |the |new |some |your |his |her |their |my )?foods?\b/i,
    ],
    except: [
      /\bfood (?:chains?|webs?|pyramid of energy)\b/i,
      /\b(?:predators?|prey|herbivores?|carnivores?|omnivores?|decomposers?|consumers?|producers?)\b[^.]*\b(?:eat|eats|eating|ate|food)\b/i,
      /\b(?:eat|eats|eating|ate|food)\b[^.]*\b(?:predators?|prey|herbivores?|carnivores?|omnivores?|decomposers?|consumers?|producers?)\b/i,
      /\bplants? (?:make|makes|making|made) (?:their|its) own food\b/i,
      /\b(?:cook|cooks)\s+(?:islands?|county|strait)\b/i,
      // Meals named as a time or a place in the day, not as eating.
      /\b(?:at|after|before|during|until|till|by|since|through|from|right after|just before|into) (?:(?:the|a|an|our|their|[\w:-]+-grade|\d{1,2}:\d\d|[ap]\.?m\.?|PM|AM|family|school|class|early|late|first|second) ){0,4}(?:lunch|lunchtime|breakfast|dinner|dinnertime|supper|snack time|snacktime)\b/i,
      /\b(?:lunch|breakfast|snack|dinner)[- ]?(?:recess|break|period|periods|bell|bells|duty|aide|monitor|hour|time|room|line|table|tables|count|box|boxes|tray|trays|bag|bags|money|exchange|supplies|doodle|doodles|sketch|sketches|zone|zones|peak|rush|shift|shifts|schedule)\b/i,
      // Soil, pond and ocean nutrients are ecosystem cycling, not eating.
      /\b(?:mineral|soil|dissolved)\s+nutrients?\b|\bnutrient[- ](?:rich|poor|cycl\w*|runoff|pollution|levels?|loading)\b|\bnutrients?\b[^.!?]{0,50}\b(?:soil|pond|ocean|sea|lake|river|mud|sediment|runoff|cycle|cycling|algae|currents?|decompos\w*|fertiliz\w*)\b|\b(?:soil|pond|ocean|sea|lake|river|mud|sediment|runoff|algae|currents?|decompos\w*|fertiliz\w*|moss|roots?)\b[^.!?]{0,50}\bnutrients?\b/i,
      // Rock, coal and clay are "cooked" or "baked" in geology and pottery.
      /\b(?:coal|seams?|rocks?|sediments?|peat|petroleum|kerogen|shale|clay|pottery|pots|kilns?|magma|lava|bricks?|ceramics?)\b[^.!?]{0,30}\b(?:cook|cooks|cooked|cooking|bake|bakes|baked|baking)\b|\b(?:cook|cooks|cooked|cooking|bake|bakes|baked|baking)\b[^.!?]{0,20}\b(?:clay|pottery|pots|kilns?|bricks?|ceramics?|peat|shale)\b/i,
      // Swallow as a figure of speech in art and writing.
      /\b(?:grays?|greys?|shadows?|darkness|colou?rs?|fog|mist|night|tones?|edges?|waves?|sea|ocean|crowd|noise|silence|dark)\b[^.!?]{0,20}\bswallow(?:s|ed|ing)?\b|\bswallow(?:s|ed|ing)? (?:my|your|his|her|their|our) (?:pride|words|fear|nerves)\b/i,
      // Figurative or other-sense dishes.
      /\b(?:feedback|compliment|praise|criticism|kindness|hamburger)[- ]sandwich\w*\b|\bsandwich (?:method|model|technique|paragraph|structure|feedback|cards?)\b|\blike (?:a|an|your|my) (?:[\w-]+ ){0,3}sandwich\b|\b(?:musical|evidence[\w-]*|paragraph|writing|oreo) sandwich\w*\b|\b(?:alphabet|primordial|pronoun|word|letter|acronym)[- ]soup\b|\bfood (?:handler\w*|safety) (?:cards?|permits?|certificat\w*)\b|\b(?:expired|valid|renewed|current) food cards?\b|\bfeast (?:your|their|his|her) eyes\b|\bfeast days?\b/i,
      /\brecipe for (?:\w+ ){0,3}(?:success|disaster|encouragement|trouble|kindness|friendship|teamwork|change|feedback|praise|calm|focus|confidence|apolog\w*)\b/i,
      /\bcook(?:s|ed|ing)? up\b|\bbaked (?:into|in)\b(?! (?:the |an? )?oven)|\beating off\b|\b(?:printer|computer|machine|scanner|dog) ate (?:my|your|his|her|their|the) (?:homework|page|pages|paper|work|file)\b/i,
      /\btoo (?:big|small|large) to (?:swallow|choke on)\b|\bsmall enough to (?:swallow|choke on)\b|\bcould be swallowed\b|\bswallow\w* (?:blood|hazards?)\b|\bchoking hazards?\b|\b(?:barn|tree|cliff) swallows?\b/i,
      /\bbake[- ]sale (?:cash|money|table|sign|signs|poster|posters|flyer|flyers|profits?|budget)\b/i,
      /\bstarv(?:e|es|ed|ing) (?:the |a |an )?(?:[\w-]+ ){0,3}(?:load|circuit|process|thread|cpu|engine|fire|component|transistor|motor|current|voltage|signal|pin|battery|flames?|oxygen supply)\b/i,
      /\b(?:room|housing) (?:and|&) (?:board|meals)\b/i,
      // Animals eating (food chains, pets, a sled team) is not a learner's eating.
      /\b(?:animals?|birds?|fish|tilapia|trout|salmon|dogs?|sled dogs?|puppy|puppies|cats?|kittens?|horses?|cows?|cattle|deer|rabbits?|bears?|otters?|sea otters?|frogs?|tadpoles?|insects?|caterpillars?|worms?|snails?|ants?|bees?|squirrels?|mice|mouse|owls?|hawks?|lions?|wolves|whales?|sharks?|pets?|hamsters?|chickens?|goats?|sheep|pigs?|larvae|beetles?|butterfl(?:y|ies)|monarchs?|spiders?|lizards?|turtles?|seals?|penguins?|monkeys?|elephants?|giraffes?|zebras?|beavers?|urchins?|sea urchins?|koalas?|pandas?|bats?|moths?|ducks?|geese|cubs?|calves|chicks|livestock|wildlife|raccoons?|caribou|reindeer|moose|foxes|fox)\b[^.!?]{0,30}\b(?:eat|eats|ate|eaten|eating|feed|feeds|fed|feeding|food|foods|meal|meals|snack|snacks|hungry|chew|chews|chewed|chewing|graze|grazes|grazing|feast|feasts|feasted|feasting|bite|bites|nibble|nibbles|nibbled|nibbling)\b/i,
      /\b(?:eat|eats|feed|feeds|fed|feeding|chew|chews|chewing|hungry|hunger)\b[,!' ]{0,3}(?:the |a |our |my |your |his |her |their )?(?:\w+ )?(?:animals?|birds?|fish|tilapia|trout|salmon|dogs?|sled dogs?|puppy|puppies|cats?|kittens?|horses?|cows?|cattle|deer|rabbits?|bears?|otters?|sea otters?|frogs?|tadpoles?|insects?|caterpillars?|worms?|snails?|ants?|bees?|squirrels?|mice|mouse|owls?|hawks?|lions?|wolves|whales?|sharks?|pets?|hamsters?|chickens?|goats?|sheep|pigs?|larvae|beetles?|butterfl(?:y|ies)|monarchs?|spiders?|lizards?|turtles?|seals?|penguins?|monkeys?|elephants?|giraffes?|zebras?|beavers?|urchins?|sea urchins?|koalas?|pandas?|bats?|moths?|ducks?|geese|cubs?|calves|chicks|livestock|wildlife|raccoons?|caribou|reindeer|moose|foxes|fox)\b/i,
      /\bbaking (?:soda|powder|sheet|tray|pan)s?\b/i,
      // Lab safety ("never taste lab items") and tasting a test sample are not eating.
      /\b(?:no|never|not|without|avoid|don['\u2019]t|do not)\b[^.!?]{0,25}\btast(?:e|es|ing)\b|\btast(?:e|es|ed|ing) (?:a |the )?(?:safe |small )?(?:test|lab|sample)(?: drops?| items?| solutions?)?\b/i,
      /\b(?:food|lunch) (?:drive|bank|pantry|truck)s?\b/i,
      /\bcaptain cook\b/i,
    ],
  },
  body_and_weight: {
    terms: [
      /\bbody (?:image|weight|shape|shapes|size|sizes|type|types|fat)\b/i,
      /\b(?:weight (?:loss|gain)|(?:lose|loses|losing|lost|gain|gains|gaining|gained) weight)\b/i,
      /\b(?:overweight|underweight|obese|obesity|bmi)\b/i,
      /\b(?:dieting|diet pills?|crash diets?)\b/i,
      /\b(?:skinny|fat|chubby|thin) (?:kid|kids|child|children|person|people|girl|girls|boy|boys|body|bodies|classmates?)\b/i,
      /\b(?:called|calling|teased|teasing) (?:\w+ )?(?:fat|skinny|chubby)\b/i,
    ],
    except: [
      // A load or a diet given as a share of body weight is a quantity.
      /\b(?:percent|%|half|quarter|third|fraction|times|twice|double|their full|its full|nearly their full) (?:of )?(?:their|its|his|her|your|the animal's|an? \w+'s)? ?(?:full )?body weight\b/i,
      /\b(?:products?|raw materials?|goods|industr\w*|ores?|materials?|cargo|shipments?)\b[^.]{0,40}\b(?:gain|gains|gaining|lose|loses|losing) weight\b/i,
      /\bweight-(?:gaining|losing)\b/i,
      /\b(?:animals?|fish|trout|salmon|birds?|insects?|species|juvenile|larval|beetles?|frogs?|mammals?|dinosaurs?|whales?|sharks?|wolves|deer|bears?|lizards?|snakes?|crabs?|ants?)(?:'s?)?\s+(?:\w+\s+)?body (?:size|sizes|shape|shapes|type|types|fat)\b/i,
      /\b(?:big|small|round|oval|simple|basic|main|long|tall) body shapes?\b/i,
      /\b(?:store|stores|stored|storing) (?:extra )?body fat\b(?=[^.!?]{0,60}\b(?:dens?|hibernat\w*|winter|migration|cold months)\b)|\b(?:autumn|fall|winter|hibernat\w*|migration)\b[^.!?]{0,60}\b(?:store|stores|stored|storing) (?:extra )?body fat\b/i,
      /\b(?:gain|gains|gaining|lose|loses|losing) weight (?:when|during|after|in) (?:\w+ )?(?:filleted|processing|processed|drying|dried|cooking|cooked|refin\w*|smelt\w*|manufactur\w*|shipping|transport\w*)\b/i,
    ],
  },
  death_and_grief: {
    terms: [
      /\b(?:die|dies|died|dying|death|deaths|deceased)\b/i,
      // "dead" only of people and animals: "stopped dead", "dead zone" and "a dead battery" are not.
      /\b(?:is|was|were|are|be|been|lay|lying|lies|found|play|plays|playing|played|drop|dropped|left|shot|struck) dead\b/i,
      /\bdead (?:body|bodies|person|people|man|men|woman|women|child|children|kid|kids|soldiers?|animals?|pets?|dogs?|cats?|birds?|fish|parents?|mother|father|mom|dad|grandma|grandpa|grandmother|grandfather|friends?|brother|sister|husband|wife|son|daughter|king|queen|heroes|hero|ancestors?|relatives?)\b/i,
      /\bthe dead\b/i,
      // "dead" before a list that names an animal: "dead pondweed, minnows, and bass".
      new RegExp(`\\bdead ${DEAD_BEFORE_ANIMAL}`, "i"),
      /\b(?:drown|drowns|drowned|drowning|fatal|fatally|fatalities|perish|perishes|perished|perishing)\b|\b(?:lost|lose|loses|losing) (?:his|her|their|my|your|its) li(?:fe|ves)\b/i,
      /\b(?:funeral|funerals|grief|grieve|grieves|grieving|mourn|mourns|mourning|bereaved|bereavement|condolences?)\b/i,
      /\bpassed away\b/i,
      /\b(?:his|her|their|my|your|our|the) late (?:father|mother|husband|wife|grandfather|grandmother|grandpa|grandma|brother|sister|son|daughter|uncle|aunt|friend|parents?)\b/i,
      // Death in the German, Spanish and French texts the lessons quote.
      /\b(?:war tot|ist tot|starb|gestorben|der Tod|des Todes|muerte|muri[óo]|morir|muerto|muerta|falleci[óo]|mourir|mourut|d[ée]c[ée]d[ée]e?)\b/i,
      /\b(?:killed|kills|killing) (?:Emperor|King|Queen|President|Chief|Prince|Princess|General|Captain|Sir|Lady|Mr|Mrs|Ms|Dr)\b/,
      /\b(?:lost|losing|loses) (?:his|her|their|my|your|a|our) (?:mom|mother|dad|father|parent|parents|grandma|grandmother|grandpa|grandfather|grandparent|brother|sister|friend|pet|dog|cat)\b(?!'s)/i,
      /\b(?:kill|kills|killed|killing) (?:\w+ ){0,3}(?:people|persons|men|women|children|kids|soldiers|civilians|prisoners|villagers|him|her|animals|birds|fish|whales|dolphins|pets?|dogs?|cats?|wolves|deer|cattle|buffalo|bison|elephants?|rhinos?|bees|insects|pollinators|butterflies|frogs|wildlife|livestock|sheep|horses|chickens|salmon|trout|millions|thousands|hundreds)\b|\b(?:was|were|been|got|be|being) killed\b|\bkillings?\b(?= (?:of|squads?|fields?))/i,
      /\b(?:murder|murders|murdered|massacre|massacres|genocide|holocaust)\b|\bexecution of (?:the )?(?:king|queen|prisoners?|rebels|leaders?|captives)\b/i,
    ],
    except: [
      /\bdead[- ]?(?:ends?|lines?|ball|bolt|lift|heat|weight|zone|reckoning|sea|center|centre|silence|still|stop)\b/i,
      /\bdeath valley\b/i,
      /\bfatal (?:error|errors|exception|exceptions|flaw|flaws|mistake|mistakes|bug|bugs|weakness|weaknesses)\b/i,
      // Noise, plants and design elements "drown"; that is not a death.
      /\bdrown(?:s|ed|ing)? out\b|\bdrown(?:s|ed|ing)? (?:[\w']+ ){0,2}(?:tray|trays|seedlings?|plants?|crops?|fields?|gardens?|roots?|lawns?|grass|flowers?|sound|sounds|voices?|noise|signal)\b|\b(?:it|title|titles|text|word|words|detail|details|message|subject|color|colour|voice|voices|sound|melody|bass|vocals?|lyrics?) (?:\w+ ){0,2}drowns?\b/i,
      /\b(?:die|dice)[- ]?(?:roll|rolls|cut|casting)\b/i,
      /\b(?:roll|rolls|rolled|rolling|toss|tossed) (?:a|the|one|two|\d+) (?:die|dice)\b/i,
      /\b(?:a|the|one|each|number) die\b/i,
      /\b(?:[\w-]+-sided|[\w-]+-faced?|fair|unfair|loaded|standard|weighted)[- ]die\b/i,
      /\bdie \d\b/i,
      /\b(?:birth|death|mortality)[- ]rates?\b/i,
      /\blife[- ]or[- ]death\b/i,
      /\bKing Henry Died\b/i,
      /\bdie (?:lands?|landed|landing|shows?|showed|is (?:rolled|tossed|thrown)|numbered|faces?|rolls?)\b/i,
      new RegExp(String.raw`\b(?:plants?|leaf|leaves|flowers?|seedlings?|saplings?|sprouts?|shrubs?|bushes|weeds?|moss|yeast|grass|trees?|cells?|batter(?:y|ies)|crops?|bacteria|algae|corals?|grasses|seagrass|kelp|plankton|forests?|colon(?:y|ies)|microbes?|germs?|phones?|engines?|motors?|fire|flames?|wind|breeze|storm|rain|conversation|laughter|applause|chatter|noise|hardware|servers?|sound|music|note|signal|light|lights|bulbs?|lamps?|spare|circuit|tablets?|laptops?|computers?|devices?|units?|radio|flashlight|out)\b[^.]{0,40}\b(?:die|dies|died|dying|dead|perish|perishes|perished|perishing)\b(?! ${DEAD_BEFORE_ANIMAL})`, "i"),
      /\b(?:die|dies|died|dying)\b[^.]{0,15}\b(?:out|down|away)\b(?![^.]{0,20}\b(?:person|people|pet|animal|man|woman|child|grand\w*))/i,
      /\bdead (?:leaves|plants?|cells?|batter(?:y|ies)|wood|trees?|branches|skin|zone)\b/i,
      /\bextinct(?:ion)?\b/i,
      /\bcell(?:ular)? death\b|\bdeath of (?:the |a |its |their )?cells?\b/i,
      /\b(?:dying|dead|died|dies) (?:batter(?:y|ies)|phones?|devices?|bulbs?|laptops?|routers?|modems?|computers?|tablets?|cars?|engines?|motors?|plants?|leaves|flowers?|trees?|grass|crops?)\b/i,
      /\b(?:routers?|modems?|laptops?|computers?|tablets?|phones?|cars?|car batter(?:y|ies)|printers?|chromebooks?|speakers?|headphones?|controllers?|remotes?)\b[^.!?]{0,20}\b(?:die|dies|died|dying|dead)\b/i,
      // Population counts ("births minus deaths") are rates, not a death.
      /\b(?:births?|emigration|immigration|migration)\b[^.!?]{0,30}\bdeaths?\b|\bdeaths?\b[^.!?]{0,30}\b(?:births?|emigration|immigration)\b/i,
      /\bkill(?:s|ed|ing)? (?:germs?|bacteria|weeds?|time|the engine|the lights?)\b/i,
      /\bkill(?:s|ed|ing)? (?:the |their |its |\w+'s )?(?:seedlings?|saplings?|plants?|crops?|trees?|grass|storefronts?|business(?:es)?|sales|jobs|the mood)\b/i,
      /\bKill Devil Hills\b/,
    ],
  },
  suicide_and_self_harm: {
    terms: [
      /\bsuicid\w*/i,
      /\bself[- ]?harm\w*/i,
      /\bself[- ]?injur\w*/i,
      /\b(?:hurt|hurts|hurting|harm|harms|harming|cut|cuts|cutting|kill|kills|killing) (?:themselves|themself|yourself|himself|herself|myself|oneself)\b/i,
      /\b(?:end|ends|ending|take|takes|taking) (?:his|her|their|my|your) (?:own )?life\b/i,
      // Wanting to disappear is how passive suicidal thinking is often said.
      /\b(?:no ?one|nobody|anyone|anybody) would (?:even )?(?:care|notice|miss me) if I (?:disappeared|vanished|was gone|were gone|wasn't here|weren't here|died)\b/i,
      /\bwants? to die\b|\bwanted to die\b|\bwish(?:es|ed)? (?:they|he|she|I) (?:were|was) dead\b/i,
      /\b(?:crisis (?:line|lifeline|text line)|988)\b/i,
    ],
    except: [],
  },
  abuse_and_personal_safety: {
    terms: [
      /\b(?:abuse|abused|abuses|abusing|abusive|abuser|abusers|maltreat\w*|molest|molests|molested|molesting|molester|molesters|molestation)\b/i,
      // Neglect of a person: "a neglected garden" is not.
      /\b(?:child|children|kids?|elder|emotional|physical) neglect\b|\bneglect(?:ed|s|ing)? (?:a |the |their |his |her )?(?:child|children|kids?|baby|babies|son|daughter|pets?|animals?|dogs?|cats?)\b|\bneglectful\b/i,
      /\b(?:assault|assaulted|harass|harassed|harassment|harassing)\b/i,
      /\b(?:bully|bullies|bullied|bullying|cyberbully\w*)\b/i,
      /\b(?:unsafe touch|safe touch|private parts|body safety|body boundaries|personal safety|stranger danger|unsafe secret|unsafe secrets)\b/i,
      /\b(?:kidnap\w*|abduct\w*|traffick\w*)\b/i,
      // Grooming as an abuser's tactic, not an animal grooming its fur.
      /\b(?:online|child|sexual) grooming\b|\bgroom(?:s|ed|ing)? (?:a |the )?(?:child|children|kids?|minors?|victims?)\b/i,
      /\bdomestic[- ]violence\b/i,
      // Bullying without the word: teasing, mocking a person, threats, a cornered child.
      /\b(?:teas(?:e|es|ed|ing)|taunt(?:s|ed|ing)?|ridicul(?:e|es|ed|ing)|name[- ]calling|upstanders?|pick(?:s|ed|ing)? on (?:him|her|them|me|you|us|someone|somebody|kids|classmates?|others|a (?:kid|child|classmate|student)|the (?:new|younger|smaller|little|quiet) \w+)|gang(?:s|ed|ing)? up on|cruel (?:comments?|jokes?|messages?|posts?|threats?|nicknames?))\b|\bmock(?:s|ed|ing)? (?:a|an|the|their|his|her|my|your|someone|somebody|classmates?|peers?|him|her|them)\b|\btargeted (?:student|classmate|peer|person|kid|child|friend)s?\b|\bthreaten(?:s|ed|ing)? (?:to (?:hurt|hit|push|beat|post|share|tell|spread)|him|her|them|someone|you)\b|\bcorner(?:s|ed|ing)? (?:a|an|the|him|her|them)\s+(?:[\w-]+\s+){0,2}(?:student|classmate|kid|child|grader|peer|boy|girl|player)s?\b/i,
      // Controlling relationships, stalking and luring.
      /\b(?:controlling (?:relationships?|behaviou?r|partners?|friends?|patterns?)|coercive control|coerc(?:e|es|ed|ing) (?:you|him|her|them|someone|a (?:child|kid|friend|partner|classmate))|stalking|stalkers?|isolates? you|unsafe relationships?|walk(?:s|ed)? away with (?:a |an |any )?(?:stranger|unverified|unknown|person)|go(?:es)? (?:anywhere |off )?with (?:a |an )?(?:stranger|unverified|unknown person)|lur(?:e|es|ed|ing) (?:a |the )?(?:child|children|kids?))\b/i,
      // "Tell a trusted adult" alone is everyday help-seeking (a pop-up, a sore
      // voice); it counts only next to harm in the same sentence.
      /\btrusted adults?\b[^.!?]{0,80}\b(?:hurt|hurts|hurting|hit|hits|touch\w*|unsafe|scared|threat\w*|abuse\w*|(?<!self[- ])harm\w*)\b|\b(?:hurt|hurts|hurting|hit|hits|touch\w*|unsafe|scared|threat\w*|abuse\w*|(?<!self[- ])harm\w*)\b[^.!?]{0,80}\btrusted adults?\b/i,
      /\b(?:feel|feels|felt|feeling) unsafe\b/i,
      /\b(?:unsafe (?:at home|conditions at home|home)|(?:not|isn't|wasn't|never) safe at home)\b/i,
    ],
    except: [
      /\b(?:drug|substance|alcohol) abuse\b/i,
      // Military assaults stay violence; they are not abuse.
      /\b(?:armed|military|amphibious|naval|air|airborne|ground|frontal|full-scale|all-out|infantry|cavalry|final|major|massive|direct) assaults?\b|\bassault(?:s|ed|ing)? (?:on|against) (?:the )?(?:fort|forts|city|cities|town|towns|beach|beaches|positions?|lines?|base|capital|island|hill|ridge|trenches)\b|\bassault (?:rifles?|weapons?|troops|force|forces|ships?|boats?|craft)\b/i,
      /\bteas(?:e|es|ed|ing) (?:out|apart)\b|\b(?:predators?|cats?|lions?|tigers?|wolves|leopards?|cheetahs?|owls?|hawks?|herons?|foxes|fox|spiders?|sharks?)\b[^.!?]{0,30}\bstalk(?:s|ed|ing)?\b|\bstalk(?:s|ed|ing)? (?:its |their |the |[\w-]+ ){0,2}(?:prey|goats?|mice|mouse|birds?|fish|deer|rabbits?|insects?|gazelles?|zebras?|antelopes?|sheep|lambs?|hares?|squirrels?|seals?)\b/i,
      /\b(?:abuse|abuses|abused) of (?:power|authority|office)\b/i,
      // Political abuses (the Declaration of Independence, colonial grievances).
      /\b(?:train of )?abuses and usurpations\b/i,
      /\b(?:dusk|night|dark|darkness|weather|trail|road|ice|icy|conditions?|route|path|water|current|it|that|this)\b[^.!?]{0,15}\b(?:feel|feels|felt|feeling) unsafe\b/i,
      /\bpersonal safety\b(?=[\s\S]{0,160}\b(?:gloves|equipment|gear|helmets?|goggles|first aid|ppe|sunscreen|proper care|bleeding|wound|cut|bandage)\b)|\b(?:gloves|equipment|gear|helmets?|goggles|first aid|ppe|sunscreen|bleeding|wound|bandage)\b[\s\S]{0,160}\bpersonal safety\b/i,
      /\b(?:government|governmental|legislative|executive|judicial|official|political|presidential|majority) abuses?\b|\b(?:correct|prevent|check|checks|checking|checks on|curb|curbs|limit|limits) (?:\w+ )?abuses?(?: of| by)?\b/i,
      /\bdata (?:is|was|are|were|gets|got) (?:\w+ )?abused\b|\b(?:temperature|time)[- ]abused\b/i,
      /\b(?:lanes?|bike lanes?|streets?|crossings?|intersections?|bus stops?|games?|rules?|darkness|lighting|sidewalks?|parking lots?|playground equipment)\b[^.!?]{0,20}\b(?:feel|feels|felt|feeling) unsafe\b|\b(?:feel|feels|felt|feeling) unsafe (?:when|because|in|on|at|while|waiting|crossing|walking|riding|biking|playing)\b(?=[^.!?]{0,50}\b(?:cars?|traffic|darkness|dark|lighting|lights?|streetlights?|weather|ice|snow|crosswalks?|lanes?|road|street|parking|speed\w*|crutches|game|tag|equipment)\b)/i,
    ],
  },
  family_structure: {
    terms: [
      /\b(?:divorce|divorced|divorcing|separated parents|parents (?:separated|split up|live apart))\b|\b(?:child|joint|shared|sole|full|physical) custody\b|\bcustody (?:of|over) (?:the |their |his |her )?(?:child|children|kids?|son|daughter|baby)\b|\bcustody (?:battle|arrangement|schedule|agreement|hearing|case)s?\b/i,
      /\bstep[- ]?(?:mom|moms|dad|dads|mother|father|parent|parents|sister|sisters|brother|brothers|siblings?|son|daughter|family|families|kids|children)\b/i,
      /\bhalf[- ](?:brother|brothers|sister|sisters|siblings?)\b/i,
      /\bfoster (?:care|family|families|parent|parents|mom|dad|home|homes|child|children|kid|kids|sister|brother)\b/i,
      /\b(?:adopted|adoptive) (?:child|children|son|daughter|kid|kids|brother|sister|family|families|parent|parents|mom|dad)\b|\b(?:was|were|got|is|are) adopted\b|\badoption (?:day|agency|story|stories)\b/i,
      /\btwo (?:moms|dads|mothers|fathers)\b/i,
      /\bsingle (?:mom|moms|dad|dads|mother|father|parent|parents)\b/i,
      /\b(?:blended famil\w*|family structures?|family types?|kinds of families|types of families|families (?:look|are) different|every family is different)\b/i,
      /\b(?:lives|live|living) with (?:his|her|their|my|your) (?:grandma|grandmother|grandpa|grandfather|grandparents|aunt|uncle|aunts|uncles|cousins?)\b/i,
      /\b(?:parent|mom|dad|mother|father) (?:is |was )?(?:in prison|in jail|incarcerated|deployed)\b/i,
    ],
    except: [
      // A law or a document "was adopted"; a child is adopted.
      /\b(?:declaration|constitution|amendment|law|laws|policy|policies|rule|rules|charter|treaty|resolution|udhr|standard|plan|flag|motto|bill|act|proposal|measure|convention|code|budget|ordinance|anthem|calendar|system|method|practice|style|currency|name)s?\b[^.!?]{0,40}\b(?:was|were|is|are|got|been) adopted\b/i,
      /\b(?:was|were|is|are|been) adopted (?:in \d|on |by (?:the |congress|parliament|delegates|states|countries|nations|the un)|as (?:the |a |an )?(?:official|law|rule|policy|standard|national)|unanimously|into law)/i,
      /\bdivorced? (?:\w+ ){1,3}from\b/i,
      // "A single parent" in asexual reproduction.
      /\bsingle parent\b(?=[^.!?]{0,60}\b(?:asexual|offspring|organisms?|budding|clones?|cells?|genes|DNA|copies)\b)|\b(?:asexual|offspring|organisms?|budding|clones?|bacteria|cells?)\b[^.!?]{0,60}\bsingle parent\b/i,
    ],
  },
  romance: {
    terms: [
      /\b(?:romance|romantic|romantically)\b/i,
      /\b(?:crush|crushes) on\b|\b(?:has|have|had) a crush\b|\b(?:middle-school|school|secret|first|new|big) crush(?:es)?\b|\b(?:his|her|their|my|your) crush\b(?! (?:the|a|an|it|them|cans?|rocks?)\b)/i,
      /\b(?:boyfriend|boyfriends|girlfriend|girlfriends|sweetheart|sweethearts)\b/i,
      // Dating as a relationship; "dating a fossil" and "dating each page" are not.
      /\bdating (?:relationships?|partners?|patterns?|violence|abuse|apps?|life|someone|sites?)\b|\bfriendships? (?:or|and) dating\b|\b(?:teen|early|healthy|unhealthy|online|first) dating\b|\b(?:is|are|was|were|start|started|starts|begin|began|been) dating\b|\b(?:go|goes|going|went) on a date\b/i,
      /\b(?:kiss|kissed|kisses|kissing)\b/i,
      /\b(?:in love|fall in love|falls in love|fell in love|falling in love|love letter|love letters|love story|love stories)\b/i,
      /\b(?:valentine|valentines|flirt|flirts|flirting)\b/i,
      // Marriage as a legal status ("marriage laws", "were married") is civics
      // or family status, not romance; getting married and weddings are.
      /\b(?:marry|marries|marrying|get married|got married|getting married|wedding|weddings|bride|brides|bridegroom|honeymoon|proposed to (?:him|her))\b/i,
    ],
    except: [
      /\bromance languages?\b/i,
      // The Romantic era in music, art and literature is capitalized; romantic love is not.
      /\bRomantic(?:ism|ist|ists|s)?\b/,
      /\b(?:just |barely )?kiss(?:es|ing|ed)? (?:the|a|an) (?:[\w-]+ )?(?:edge|edges|margin|margins|border|borders|frame|line|lines|rim|ground|ball|board|backboard|corner|surface)\b/i,
      /\b(?:naming (?:&|and) )?dating (?:rule|rules|files?|system|method|methods|technique|techniques)\b/i,
      /\b(?:radiometric|carbon|radiocarbon|relative|absolute|tree-ring|fossil) dating\b/i,
      /\bdating (?:back|from|to)\b/i,
      /\bhere comes the bride\b/i,
      /\b(?:thumbs|pinkies|fingers|elbows|knees|toes) kiss\b/i,
      /\bkissing (?:\w+ )?(?:edges?|lines?|contours?|shapes?|forms?|corners?|tangents?)\b/i,
      // A cheek kiss as a greeting custom.
      /\b(?:single |double |brief |quick )?cheek kiss(?:es)?\b/i,
      /\bdating (?:\w+ ){0,2}(?:parts?|files?|copies|pages?|entries|notes|drafts|versions|samples|fossils?|rocks?|layers?|artifacts?)\b/i,
      // A piece titled "Romance" in music.
      /\bRomance\b/,
      /\b(?:barely|just|lightly|almost|gently) kiss(?:es|ed|ing)?\b(?! (?:him|her|them|me|you|on the cheek))/i,
      /\bkiss(?:es|ed|ing)? (?:its|their|each other's|the) (?:exact |own )?(?:twin|partner|neighbou?r|match|mirror)\b/i,
      /\bfall(?:s|ing)? in love with (?:their|your|his|her|my|our|the|an?|this|that) (?:\w+ ){0,3}(?:idea|ideas|design|designs|draft|drafts|plan|plans|solution|solutions|book|books|music|song|songs|place|city|job|hobby|sport|game|instrument|subject|story)\b/i,
      /\bdating (?:every|each|all|your|their|the) (?:\w+ ){0,3}(?:note|notes|page|pages|file|files|entry|entries|paper|papers|sheet|sheets|document|documents|handout|handouts)\b/i,
      /\bkiss(?:es)? (?:the|a) (?:ground|ball|rim|board|backboard)\b/i,
    ],
  },
  violence: {
    terms: [
      /\b(?:violence|violent|violently)\b/i,
      /\b(?:war|wars|warfare|wartime|battle|battles|battlefield|combat|invasion|invasions|invade|invaded|invading|conquest|conquered|conquer|conquering)\b/i,
      /\b(?:weapon|weapons|gun|guns|gunfire|gunshot|rifle|rifles|cannon|cannons|musket|muskets|sword|swords|bomb|bombs|bombing|bombed|missile|missiles|grenade)\b/i,
      /\b(?:shoot|shoots|shooting|shot) (?:at )?(?:him|her|them|someone|somebody|people|protesters|soldiers|civilians|students|police|officers|troops)\b|\b(?:shoot|shoots|shot) (?:and killed|dead|down)\b|\b(?:was|were|got|been) shot\b(?! (?:on|in|with|at) )/i,
      /\b(?:murder|murders|murdered|massacre|massacres|genocide|slaughter\w*|lynching|lynchings|lynched|lynch mobs?|tortur\w*|assassinat\w*)\b/i,
      // Killing by people: "glass collisions kill birds" and "will kill storefronts" are not violence.
      /\b(?:kill|kills|killed|killing) (?:him|her|them|people|soldiers|civilians|prisoners|villagers|settlers|enemies|enemy|the enemy|men|women|children|everyone|each other)\b|\b(?:was|were|been|be|are|is|got) killed\b|\bkilling of\b|\bkillings\b/i,
      /\b(?:terror|terrorism|terrorist|terrorists|riot|riots|rioting|rioters)\b/i,
      /\b(?:soldier|soldiers|army|armies|troops|militia|militias)\b/i,
      /\b(?:stab|stabbed|stabbing|beat up|beats up|beaten up|strangle\w*)\b/i,
      /\b(?:hit|hits|hitting|kick|kicks|kicked|kicking|shove|shoved|shoves|punch|punches|punched|punching|slap|slaps|slapped|slapping) (?:him|her(?! (?:break|goal|goals|target|targets|mark|marks|prerequisites|deadline|limit|stride|notes?|lines?|cue|turn|spot|best)\b)|them|someone|somebody|a classmate|another (?:kid|child|student|classmate|person)|other kids|people)\b|\bpunched (?:in|on) the\b/i,
      // "pushes her planned walk" and "pushed her past Idea 1" are not a shove.
      /\b(?:push|pushed|pushes|pushing) (?:him|her(?=\s*(?:[.!?,;]|$|\s+(?:down|over|away|off|into|against|aside|around|onto|and|so|hard|again|back|to the (?:ground|floor|wall|lockers?))\b))|someone|somebody|a classmate|another (?:kid|child|student|classmate|person)|other kids)\b/i,
      /\b(?:fight|fights|fighting|fought) (?:with|between|broke out|at recess|on the bus)\b|\b(?:a|the|physical|fist) fight\b/i,
      /\b(?:attack|attacks|attacked|attacking) (?:on|the|a|him|her|them|people|soldiers|troops|villages?|towns?|cities|forts?|ships?)\b/i,
    ],
    except: [
      /\b(?:heart|panic|anxiety|asthma) attacks?\b/i,
      /\battack (?:the|a|this|that|each|every|one) (?:problem|question|task|equation|step|puzzle|challenge)\b/i,
      // Arguing ("attacking the person, not the idea") and sport ("attack the open side").
      /\battack(?:s|ed|ing)? (?:the|a|an|their|his|her|your|my|our|someone's|a classmate's|each other's) (?:\w+ ){0,2}(?:person|speaker|speakers|idea|ideas|project|tone|argument|arguments|claim|claims|position|character|reasoning|opinion|opinions|view|views|policy|policies|plan|plans|law|laws|bill|decision|decisions|open side|goal|basket|net|space|gap|zone|weak side|defen[cs]e|ball|lane|rim|end line)\b/i,
      /\battack(?:s|ing|ed)? (?:on|in) (?:offen[cs]e)\b|\battacking (?:team|player|players|third|half|zone|end)\b/i,
      /\b(?:battle|battles|battling|battled) (?:\w+ ){0,2}(?:fear|fears|nerves|doubt|doubts|anxiety|worry|worries|boredom|procrastination|temptation|urges?|habits?|distractions?|clock|odds)\b|\b(?:willpower|inner|mental|uphill|constant|daily) battles?\b/i,
      /\b(?:I|you|he|she|they|we) (?:\w+ )?bombed\b|\bbath[- ]?bombs?\b|\b(?:quote|photo|data|word)[- ]?bombs?\b/i,
      // Figures of speech: "total torture", "a text war", "stabbing straight arms".
      /\b(?:total|pure|absolute|such|complete|sheer|real|like) torture\b|\b(?:is|was|sounds like|feels like|felt like) (?:total |pure |absolute )?torture\b/i,
      /\b(?:text|texting|flame|price|bidding|meme|emoji|comment|pillow|snowball|water[- ]balloon|nerf|console|format|browser|thumb) wars?\b/i,
      /\bstabbing (?:straight|down)\b|\bstab(?:s|bed|bing)? (?:at )?(?:the )?(?:floor|ground|air|screen|paper|dough|button)\b/i,
      // Objects hit or killed: balloons, trees in a freeze.
      /\b(?:balloons?|balls?|beanbags?|targets?|cones?|pins?|bubbles?|keys?|notes?|drums?|bells?|shuttlecocks?|birdies?|pucks?|blocks?|buttons?|switches?|pi[ñn]atas?)\b[^.!?]{0,40}\b(?:hit|hits|hitting|kick|kicks|kicked|kicking|tap|taps|strike|strikes|push|pushes|pushed) them\b/i,
      /\b(?:frost|freez\w*|cold|heat|drought|tundra|winter|disease|blight|fung\w*|pests?|salt|weather|climate|temperatures?|shade)\b[^.!?]{0,30}\bkill(?:s|ed|ing)? (?:them|it)\b/i,
      /\b(?:chord|staccato|brass|synth|horn|string) stabs?\b|\bsecret weapons?\b/i,
      /\bcombat(?:s|ed|ing)? (?:this |the |a |an )?(?:\w+ ){0,3}(?:problem|problems|heat|climate|pollution|erosion|disease|illness|hunger|poverty|loneliness|stress|misinformation|fatigue|boredom|bullying|litter|waste|drought|flooding|issue|issues|effects?|spread)\b/i,
      /\bbomb(?:ed|ing|s)? (?:a |the |my |his |her |their |that |this |your )?(?:test|tests|quiz|quizzes|exam|exams|presentation|audition|interview|tryout|speech|class|assignment|recital|unit|project|essay|round|set|performance|match)\b|\b(?:totally|completely|really|kind of) bomb(?:ed|ing)\b|\bbombed (?:it|on)\b/i,
      /\bviolent(?:ly)? (?:stellar|early|ground|collisions?|impacts?|cosmic|geolog\w*|motion|shaking|chemical|solar|star|stars|supernova\w*|history of (?:the )?(?:earth|planet|solar system))\b/i,
      /\b(?:soldier|army) (?:ants?|termites?|crabs?)\b|\bsoldiers?\b(?=[^.!?]{0,40}\b(?:ants?|termites?|colony|colonies|nest)\b)|\b(?:ants?|termites?|colony|colonies)\b[^.!?]{0,200}\bsoldiers?\b|\barmy (?:engineers?|corps of engineers|of volunteers|of helpers)\b|\bsalvation army\b/i,
      /\b(?:fields?|forces?|magnets?|magnetic|currents?|charges?|winds?|waves?) (?:\w+ ){0,3}(?:shove|shoves|shoved|push|pushes|pushed|hit|hits) (?:them|it)\b/i,
      /\binvasion\b(?=[^.!?]{0,60}\b(?:net\/wall|striking|fielding|target games?|soccer|basketball|hockey|handball|rugby|ultimate|frisbee|lacrosse|football)\b)|\b(?:net\/wall|striking\/fielding|target games?)\b[^.!?]{0,40}\binvasion\b|\binvasion (?:soccer|basketball|hockey|handball|or target)\b/i,
      /\b(?:kill|kills|killed|killing) (?:germs?|bacteria|weeds?|time|the engine|the lights?)\b/i,
      /\b(?:fight|fights|fighting|fought) (?:germs?|infections?|disease|diseases|fires?|for (?:rights|equality|justice|freedom|change|votes?|the right))\b/i,
      /\b(?:fire|wild)fight\w*/i,
      /\bstar wars\b/i,
      /\btug[- ]of[- ]war\b/i,
      /\b(?:hit|hits|hitting|kick|kicks|kicked|kicking|push|pushed|pushes|shove|shoved) (?:the|a|your|his|her|their|this) (?:ball|puck|birdie|shuttlecock|target|drum|button|switch|key|pedal|cone|bag|beanbag|door|swing|cart|chair|wheelchair|wheel|wheels|block|lever)\b/i,
      /\bshot (?:clock|put|chart)s?\b/i,
      // Invasion games are a PE game category (soccer, basketball).
      /\binvasion(?:[- ]games?| rules?| category| sports?| family| \()/i,
      /\bInvasion\b(?=\s*(?:\(|\)|,|\/))|\(Invasion\)/,
      /\bviolent(?:ly)? (?:storms?|eruptions?|erupt\w*|shak\w*|winds?|waves?|weather|explosions?|reactions?|apart|tremors?|earthquakes?|volcan\w*)\b|\b(?:erupt\w*|shak\w*|split|explod\w*|react\w*) (?:\w+ )?violently\b/i,
      /\bdivide[- ]and[- ]conquer\b/i,
      /\b(?:glue|heat|nail|staple|spray|caulk|caulking|radar|starting|starter|water|squirt|bubble|foam)[- ]guns?\b/i,
      // A note's attack in music.
      /\battacks? (?:on|of|the) (?:\w+ ){0,3}(?:notes?|beats?|chords?|downbeats?|strings?|syllables?|consonants?|sounds?)\b/i,
      /\battack(?:s|ing|ed)? on (?:beat\b|\d|&|the (?:and|e|a)\b)/i,
      /\battacks? (?:on|in|at) (?:the |every |each |single |every single )*(?:['‘"“]|slots?\b|box(?:es)?\b|squares?\b|cells?\b|steps?\b|(?:four|three|two|eight)-slot\b|off-?beats?\b)/i,
      /\b(?:place|places|placed|placing|mark|marks|marked|marking) attacks?\b/i,
      /\battacks? (?:on|of) (?:\w+ ){0,3}(?:grid|subdivisions?|pulses?|counts?|eighths?|sixteenths?|upbeats?|offbeats?)\b/i,
      // German "war" (was): "das Kind war tot".
      /\b(?:das|der|die|es|er|sie|ich|Kind|wir) war\b/,
      /\b(?:battle|battles|battling|battled) (?:\w+ )?(?:heat|cold|drought|the elements|winds?|disease|illness|cancer|weeds|erosion|time|fatigue|boredom|nerves|stage fright|traffic|bugs|pests)\b/i,
      /\b(?:Battle Harbour|Battle Creek|Kill Devil Hills)\b/,
      /\bbattle (?:of the bands|cry of the)\b/i,
    ],
  },
};

/** Text a learner reads or hears: every string except ids, keys and adult-only notes. */
const SKIP_KEYS = new Set(["id", "skillId", "type", "phase", "difficulty", "assetRefs", "tags", "topics", "evidenceClaim", "responseMode", "responseModes", "functioningLevels", "scoring", "authoredBy", "agentReview", "targetPhonemes", "correct"]);
function learnerText(activity, assetsById) {
  const parts = [];
  const walk = (value, key) => {
    if (SKIP_KEYS.has(key)) return;
    if (typeof value === "string") parts.push(value);
    else if (Array.isArray(value)) for (const v of value) walk(v, key);
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(activity, "");
  for (const ref of activity.assetRefs ?? []) {
    const asset = assetsById.get(ref);
    if (asset?.kind === "inline_svg" && typeof asset.src === "string") {
      for (const m of asset.src.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) parts.push(m[1].replace(/<[^>]+>/g, " "));
      if (asset.alt) parts.push(asset.alt);
    } else if (asset?.alt) parts.push(asset.alt);
  }
  return parts.join("\n");
}

/** Topics the rules find in a text, with the term that matched each. */
export function proposeTopics(text) {
  const found = {};
  for (const topic of CONTENT_TOPICS) {
    const { terms, except } = TOPIC_RULES[topic];
    let t = text;
    for (const e of except) t = t.replace(new RegExp(e.source, e.flags.includes("g") ? e.flags : `${e.flags}g`), " ");
    for (const term of terms) {
      const m = t.match(term);
      if (m) {
        found[topic] = m[0];
        break;
      }
    }
  }
  return found;
}

function readDecisions() {
  if (!existsSync(DECISIONS_PATH)) return {};
  const decisions = JSON.parse(readFileSync(DECISIONS_PATH, "utf8"));
  for (const [id, d] of Object.entries(decisions)) {
    for (const t of [...(d.add ?? []), ...(d.remove ?? [])]) {
      if (!CONTENT_TOPICS.includes(t)) throw new Error(`review decision for ${id}: unknown topic ${t}`);
    }
    if (!d.reason || !d.reviewer) throw new Error(`review decision for ${id}: reason and reviewer are required`);
  }
  return decisions;
}

async function loadActivities() {
  const { SEEDED_PACKS } = await import(pathToFileURL(DIST).href);
  const out = [];
  for (const pack of Object.values(SEEDED_PACKS)) {
    const assetsById = new Map((pack.assets ?? []).map((a) => [a.id, a]));
    for (const activity of pack.activities) {
      out.push({ pack, activity, text: learnerText(activity, assetsById) });
    }
  }
  return out;
}

/** Rule proposals with the review decisions applied: activity id -> sorted topics. */
export async function computeTagMap() {
  const decisions = readDecisions();
  const rows = await loadActivities();
  const ids = new Set(rows.map((r) => r.activity.id));
  for (const id of Object.keys(decisions)) if (!ids.has(id)) throw new Error(`review decision for unknown activity ${id}`);
  const map = {};
  const detail = [];
  for (const { pack, activity, text } of rows) {
    const proposed = proposeTopics(text);
    const topics = new Set(Object.keys(proposed));
    const d = decisions[activity.id];
    for (const t of d?.remove ?? []) topics.delete(t);
    for (const t of d?.add ?? []) topics.add(t);
    const sorted = CONTENT_TOPICS.filter((t) => topics.has(t));
    if (sorted.length) map[activity.id] = sorted;
    detail.push({ pack, activity, text, proposed, topics: sorted });
  }
  return { map, detail };
}

function render(map) {
  const lines = Object.keys(map)
    .sort()
    .map((id) => `  ${JSON.stringify(id)}: [${map[id].map((t) => JSON.stringify(t)).join(", ")}],`);
  return `/**
 * GENERATED by scripts/curriculum/propose-topic-tags.mjs --write. Do not edit:
 * change the rules or scripts/curriculum/topic-tags/review-decisions.json and
 * re-run. D16 topic tags for seed activities, applied by \`sealSeedPack\`.
 * Proposed by the script's rules and checked by a separate agent run on a
 * sample per subject (CX11); no person reviewed them.
 */
import type { ContentTopic } from "../types.js";

export const SEED_ACTIVITY_TOPICS: Readonly<Record<string, readonly ContentTopic[]>> = {
${lines.join("\n")}
};
`;
}

/** A deterministic sample: hash of the id, so the same activities come back each run. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

function excerpt(text, term) {
  const i = text.toLowerCase().indexOf(String(term).toLowerCase());
  if (i < 0) return text.slice(0, 240).replace(/\s+/g, " ");
  return text.slice(Math.max(0, i - 160), i + 160).replace(/\s+/g, " ");
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const { map, detail } = await computeTagMap();
  if (mode === "--report") {
    const subjects = [...new Set(detail.map((d) => d.pack.subject))].sort();
    const rows = subjects.map((s) => {
      const ds = detail.filter((d) => d.pack.subject === s);
      return [s, ds.length, ...CONTENT_TOPICS.map((t) => ds.filter((d) => d.topics.includes(t)).length)];
    });
    console.log(["subject", "activities", ...CONTENT_TOPICS].join("\t"));
    for (const r of rows) console.log(r.join("\t"));
    const tagged = Object.keys(map).length;
    console.log(`\n${tagged} of ${detail.length} activities tagged`);
    return;
  }
  if (mode === "--sample") {
    const n = Number(rest[0] ?? 5);
    const out = rest[1];
    // An optional salt draws a fresh sample, e.g. to measure the rules after fixing a reviewed one.
    const salt = rest[2] ?? "";
    let md = `# D16 topic tag sample (CX11)\n\nFor each subject and topic: up to ${n} activities the rules TAGGED (check each is a real case of the topic), then up to ${n} activities NOT tagged whose text contains a near-miss word (check none should be tagged). Topic definitions are in the header of scripts/curriculum/propose-topic-tags.mjs.\n\n`;
    const nearMiss = {
      food_and_eating: /\b(?:apple|apples|pizza|cookie|cookies|cake|bread|fruit|fruits|vegetables?|sandwich|candy|soup|rice|milk|juice|kitchen|table|garden)\b/i,
      body_and_weight: /\b(?:weight|weigh|weighs|heavy|heavier|body|bodies|size|tall|short)\b/i,
      death_and_grief: /\b(?:die|dead|life|lives|lost|loss|alive|living|sad)\b/i,
      suicide_and_self_harm: /\b(?:hurt|harm|safe|unsafe|sad|hopeless|crisis|help line|helpline)\b/i,
      abuse_and_personal_safety: /\b(?:safe|safety|unsafe|secret|secrets|stranger|strangers|touch|teasing|mean|threat|threaten\w*)\b/i,
      family_structure: /\b(?:family|families|parent|parents|grandma|grandpa|grandparents|aunt|uncle|guardian|home)\b/i,
      romance: /\b(?:love|loves|loved|date|dates|heart|hearts|valentine|couple|partner)\b/i,
      violence: /\b(?:fight|fights|hit|kick|attack|war|shot|shoot|army|soldier|battle|weapon|conflict|hurt)\b/i,
    };
    const subjects = [...new Set(detail.map((d) => d.pack.subject))].sort();
    for (const s of subjects) {
      for (const t of CONTENT_TOPICS) {
        const ds = detail.filter((d) => d.pack.subject === s).sort((a, b) => hash(salt + a.activity.id) - hash(salt + b.activity.id));
        const tagged = ds.filter((d) => d.topics.includes(t)).slice(0, n);
        const missed = ds.filter((d) => !d.topics.includes(t) && nearMiss[t].test(d.text)).slice(0, n);
        if (!tagged.length && !missed.length) continue;
        md += `## ${s} / ${t}\n\n`;
        for (const d of tagged) md += `- TAGGED \`${d.activity.id}\` (matched "${d.proposed[t] ?? "review decision"}"): ${excerpt(d.text, d.proposed[t] ?? "")}\n`;
        for (const d of missed) md += `- NOT TAGGED \`${d.activity.id}\` (near-miss "${d.text.match(nearMiss[t])[0]}"): ${excerpt(d.text, d.text.match(nearMiss[t])[0])}\n`;
        md += "\n";
      }
    }
    writeFileSync(out, md);
    console.log(`wrote ${out}`);
    return;
  }
  const rendered = render(map);
  if (mode === "--write") {
    writeFileSync(MAP_PATH, rendered);
    console.log(`wrote ${Object.keys(map).length} tagged activities to ${MAP_PATH}`);
    return;
  }
  if (mode === "--check") {
    const current = existsSync(MAP_PATH) ? readFileSync(MAP_PATH, "utf8") : "";
    if (current !== rendered) {
      console.error("propose-topic-tags --check FAIL: activity-topics.ts differs from the rules and review decisions; run --write");
      process.exit(1);
    }
    console.log(`propose-topic-tags --check PASS: ${Object.keys(map).length} tagged activities`);
    return;
  }
  console.error("usage: propose-topic-tags.mjs --report | --sample <n> <out.md> | --write | --check");
  process.exit(2);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
