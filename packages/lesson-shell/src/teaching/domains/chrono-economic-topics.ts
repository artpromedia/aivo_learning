import { CHRONO_FINANCIAL_TOPICS } from "./chrono-financial-topics.js";
import { budgetExample, choiceExample, marketExample, tradeExample } from "./chrono-economic-examples.js";
import type { ChronoEconomicExample } from "./chrono-economic-choice.js";

function shiftedMarket(): ChronoEconomicExample {
  const example = marketExample("Read a clearing price and then its change", "Match equal quantities before comparing prices. A shift changes the supplied schedule; moving to a different row on an unchanged schedule is a different operation.", "clearing-price", "fruit boxes");
  if (example.guided.mode === "market") example.guided.query = "price-change";
  return example;
}
function priceControls(): ChronoEconomicExample {
  const example = marketExample("Binding price rules leave unmatched quantities", "At a binding ceiling, subtract supply from demand to size the shortage; at a binding floor, subtract demand from supply to size the surplus. A controlled price does not itself clear a market.", "shortage", "practice market units");
  if (example.guided.mode === "market") { example.guided.query = "surplus"; example.guided.controlledPrice = example.guided.schedule[2]!.price; }
  return example;
}
function comparativeTrade(): ChronoEconomicExample {
  const example = tradeExample("Comparative advantage is a ratio", "For each producer, compute both reciprocal opportunity costs before assigning specialisation. An exchange rate strictly between the two costs can benefit both under the stated constant-cost assumptions.", "opportunity-cost");
  if (example.guided.mode === "trade") example.guided.query = "specialize";
  if (example.fresh.mode === "trade") example.fresh.query = "mutual-gain-rate";
  return example;
}
const recipes: readonly (readonly [string, ChronoEconomicExample])[] = [
  ["aivo.social-studies.1.spend-three-tokens", choiceExample("A class-store choice within three tokens", "A price can be posted even when there are not enough tokens to buy the item. Choose within this story's amount and name an alternative left behind.", "affordable", "tokens", 3, [["Pencil", 1, 1, false], ["Notebook", 2, 1, false], ["Story card", 3, 1, false], ["Puzzle", 4, 1, false], ["Toy car", 5, 1, false]])],
  ["aivo.social-studies.3.price-up-or-down", marketExample("A crop disruption and a modelled price", "In these supplied schedules fewer fruit boxes are offered while the demand schedule stays unchanged. Compare the clearing rows; this controlled model is not proof that every real price rise has the same cause.", "price-change", "fruit boxes")],
  ["aivo.social-studies.4.opportunity-cost-choice", choiceExample("Name the next-best option given up", "The preference order is supplied for this fictional child. Opportunity cost is the next-best feasible alternative, not every skipped activity added together.", "opportunity-cost", "USD", 1000, [["Science workshop", 1000, 1, false], ["Art workshop", 800, 1, false], ["Games session", 500, 1, false]])],
  ["aivo.social-studies.5.market-day-prices", marketExample("Read the price change in a class market model", "Use the before-and-after supply and demand rows to explain the modelled price change. Keep the stated supply disruption separate from other possible real-world explanations.", "price-change", "class-market craft kits")],
  ["aivo.social-studies.7.find-market-price", shiftedMarket()],
  ["aivo.social-studies.9.price-controls-effects", priceControls()],
  ["aivo.social-studies.11.comparative-advantage-table", comparativeTrade()],
  ["c3.6.d2.eco.3", tradeExample("Trade and specialisation under supplied capacities", "Compare what each producer gives up for one unit. Different opportunity costs, not simply different total output, create the model's scope for mutual gains.", "specialize")],
  ["c3.6.d2.eco.6.supply-demand-shifts", marketExample("A supply shift changes a clearing price", "Trace the supplied disruption to fewer units at each price and then to the new clearing row. Hold the demand schedule fixed for this case instead of mixing a shift with movement along a curve.", "price-change", "manufactured tool kits")],
  ["c3.9-12.d2.eco.14", tradeExample("Find an exchange rate that can benefit both", "The model assumes equal work periods, constant opportunity costs and no transport costs. A rate at one producer's exact opportunity cost does not give that producer a strict gain.", "mutual-gain-rate")],
  ["aivo.social-studies.12.budget-tradeoffs-sim", budgetExample("A fictional public budget with a zero-deficit cap", "The simulation states service minimums and a zero-deficit cap. Preserve those minimums, total every allocation and explain how a discretionary expansion competes with other uses; no service's social value is measured by its price alone.", 1000000, [["Essential health-service minimum", 400000, "need"], ["Essential road-service minimum", 250000, "need"], ["Essential library-service minimum", 150000, "need"], ["Discretionary park expansion", 200000, "want"]], -50000)],
];

export const CHRONO_ECONOMIC_TOPICS: Readonly<Record<string, { familyId: "CHR-10"; example: ChronoEconomicExample }>> = {
  ...CHRONO_FINANCIAL_TOPICS,
  ...Object.fromEntries(recipes.map(([id, example]) => [id, { familyId: "CHR-10" as const, example }])),
};
