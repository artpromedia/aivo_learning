import type { ChronoTimelineState } from "./chrono-timeline.js";

export interface ChronoWorkedExample {
  demo: ChronoTimelineState;
  guided: ChronoTimelineState;
  fresh: ChronoTimelineState;
}

function cards(title: string, context: string, unit: ChronoTimelineState["unit"], events: [string, number, "happened" | "planned"][]): ChronoTimelineState {
  return {
    title, context, unit, view: "cards",
    events: events.map(([label, time, status], index) => ({ id: `event-${index + 1}`, label, time, status, lane: title })),
  };
}

export const CHRONO_EXAMPLES = {
  schoolYear: {
    demo: cards("A class grows beans", "This is a made-up class story. The cards show three school days.", "school-day", [
      ["The class draws the bean shoots", 40, "happened"],
      ["The class plants beans", 5, "happened"],
      ["The class picks bean pods", 90, "happened"],
    ]),
    guided: cards("A class makes a book", "This is another made-up class story. Pick the event that happened first.", "school-day", [
      ["The class shares the finished book", 60, "happened"],
      ["The class binds the pages", 50, "happened"],
      ["The class draws the pages", 20, "happened"],
    ]),
    fresh: cards("A class builds a bird feeder", "Use these new event cards. The dates are school-day numbers in a made-up story.", "school-day", [
      ["The class fills the feeder", 35, "happened"],
      ["The class plans the feeder", 10, "happened"],
      ["The class joins the wooden pieces", 25, "happened"],
    ]),
  },
  personal: {
    demo: cards("Maya's story", "Maya is a made-up child. These dated drawings tell three moments in her life.", "year", [
      ["Maya starts school", 2025, "happened"],
      ["Maya is born", 2020, "happened"],
      ["Maya learns to walk", 2021, "happened"],
    ]),
    guided: cards("Jon's story", "Jon is a made-up child. Use the years on his drawing cards, not their order here.", "year", [
      ["Jon learns to ride a scooter", 2024, "happened"],
      ["Jon starts school", 2023, "happened"],
      ["Jon is born", 2018, "happened"],
    ]),
    fresh: cards("Ari's story", "Ari is a made-up child. Find the earliest moment on this new timeline.", "year", [
      ["Ari joins a library", 2025, "happened"],
      ["Ari is born", 2019, "happened"],
      ["Ari learns to walk", 2020, "happened"],
    ]),
  },
  familiar: {
    demo: cards("A school garden", "This made-up school kept a record of its garden days.", "school-day", [
      ["Children water the seedlings", 12, "happened"],
      ["Children sow seeds", 3, "happened"],
      ["Children gather leaves for compost", 70, "happened"],
    ]),
    guided: cards("A school play", "These are dated cards from a made-up school play. Find the earliest event.", "school-day", [
      ["Children perform the play", 80, "happened"],
      ["Children practise their parts", 65, "happened"],
      ["Children choose a story", 45, "happened"],
    ]),
    fresh: cards("A community mural", "These new cards tell a made-up community story. Use each school-day number.", "school-day", [
      ["Neighbours paint the wall", 22, "happened"],
      ["Neighbours sketch the mural", 7, "happened"],
      ["Neighbours celebrate the mural", 30, "happened"],
    ]),
  },
  pastPresentFuture: {
    demo: cards("Our reading corner", "In this made-up class story, today is school day 30. A plan might change.", "school-day", [
      ["Children choose a book", 30, "happened"],
      ["Children arrange the shelves", 10, "happened"],
      ["Children plan to invite a reader", 50, "planned"],
    ]),
    guided: cards("Our class display", "In this made-up story, today is school day 40. Which event comes earliest?", "school-day", [
      ["Children hang their drawings", 40, "happened"],
      ["Children plan to show visitors", 60, "planned"],
      ["Children make drawings", 20, "happened"],
    ]),
    fresh: cards("Our class weather chart", "In this new made-up story, today is school day 15. Plans have not happened yet.", "school-day", [
      ["Children plan to compare sunny days", 25, "planned"],
      ["Children make a blank chart", 5, "happened"],
      ["Children mark the weather", 15, "happened"],
    ]),
  },
} satisfies Record<string, ChronoWorkedExample>;

export type ChronoExampleKey = keyof typeof CHRONO_EXAMPLES;
