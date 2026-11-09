import type { SagePassage } from "./sage-content-reading.js";

const tales: Record<string, [string, string, string]> = {
  water: ["Ant's large leaf tipped and spilled the water.", "Ant carried water in a smaller leaf.", "The small leaf held enough water for the seed."],
  books: ["Squirrel kept every nut on a high branch.", "Squirrel moved some nuts to a branch the young could reach.", "The young squirrels could choose nuts without waiting."],
  bridge: ["Mouse's flat leaf bent over a puddle.", "Mouse folded the leaf to make a stronger bridge.", "Mouse crossed the puddle with the grain."],
  sign: ["Hedgehog could not find the path to the pond.", "Fox laid a line of stones beside the path.", "Hedgehog followed the stones to the water."],
  garden: ["Water pooled beside Rabbit's dry seed bed.", "Rabbit tried a narrow channel from the pool to the bed.", "Rabbit checked which seeds the channel had reached."],
  map: ["Beaver's familiar trail was blocked by fallen branches.", "Beaver tested a different trail before guiding the others.", "The group reached the stream by the new route."],
  stage: ["Firefly's audience could not see the puppet behind a leaf.", "Firefly moved the puppet after hearing the audience's question.", "The audience could follow the puppet's next entrance."],
  ramp: ["Beetle's seed cart stopped against a tall stone.", "Beetle tested a sloping piece of bark with the cart.", "The cart rolled over the bark, but heavier loads still needed testing."],
  lantern: ["Young Mole feared the unlit passage.", "Firefly lit the stepping stones instead of mocking Mole.", "Mole could begin the walk without pretending not to be afraid."],
  kite: ["Magpie tore a borrowed leaf sail and feared losing a friend.", "Magpie showed the tear and offered to help repair it.", "The sail was repaired before the friend's trust had fully returned."],
  bell: ["Owl heard no answer to the evening call.", "Owl looked along the trail before deciding the nest was empty.", "A slow traveler appeared beyond the trees."],
  mask: ["Nightingale could not begin singing before the gathered animals.", "Nightingale began behind a leaf and later moved into view.", "The leaf remained nearby when the next song began."],
  ledger: ["Ant's polished colony record omitted a quiet worker.", "Ant reopened the record and added the worker's name.", "The account was more honest although several dates remained blank."],
  letter: ["Owl sealed a complaint about a neighbor's silence.", "Owl reopened it and asked a question instead of assuming an answer.", "The dispute was still unresolved when the letter was sent."],
  threshold: ["Fox's prize den plan carried only Fox's name.", "Fox added Badger's name before asking to meet again.", "Badger had not yet decided whether to resume their partnership."],
  tide: ["Heron painted a perfect pond without its dangerous broken edge.", "Heron drew the broken edge through the graceful outline.", "The picture became less pleasing but more responsible."],
};
export function sageFable(id: string): SagePassage {
  const sentences = tales[id];
  if (!sentences) throw new Error("Missing original fable counterpart");
  return { title: "An original SAGE fable", sentences: [...sentences] };
}
