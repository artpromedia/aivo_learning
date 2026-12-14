import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import {
  decideSponsorDisclosure,
  type SponsorDisclosureDecision,
} from "../src/lib/sponsor-disclosure.js";
import {
  formatSponsorImpactCsv,
  shapeSponsorDashboardActivity,
  shapeSponsorImpactReport,
  type SponsorDashboardActivity,
  type SponsorImpactReport,
} from "../src/lib/sponsor-vouchers.js";

const MIN = 5;
const NOW = "2026-12-13T12:00:00.000Z";

interface Region {
  members: string[];
  size: number;
  learnerIds: string[];
}

interface Layout {
  name: string;
  cohortIds: string[];
  regions: Region[];
}

function makeLayout(
  name: string,
  cohortIds: string[],
  memberships: string[][],
  sizes: number[],
): Layout {
  const regions = memberships
    .map((members, index) => ({
      members,
      size: sizes[index],
      learnerIds: Array.from({ length: sizes[index] }, (_, learnerIndex) =>
        `r${index}-l${learnerIndex}`,
      ),
    }))
    .filter((region) => region.size > 0);
  return { name, cohortIds, regions };
}

function materialize(layout: Layout) {
  const seatHolderIds = layout.regions.flatMap((region) => region.learnerIds);
  const cohorts = layout.cohortIds.map((id) => ({
    id,
    memberIds: layout.regions.flatMap((region) =>
      region.members.includes(id) ? region.learnerIds : [],
    ),
  }));
  const metadata = cohorts.map((cohort, index) => ({
    id: cohort.id,
    name: cohort.id,
    siteLabel: `Site ${index + 1}`,
  }));
  return { seatHolderIds, cohorts, metadata };
}

function minutesClass(value: number | null): number | null {
  if (value === null) return null;
  return value === 0 ? 0 : 1;
}

function minuteObservations(
  layout: Layout,
  report: SponsorImpactReport,
  activeCounts: readonly number[],
  cache: Map<string, string[]>,
): string[] {
  const cohortRows = report.cohorts
    .filter((row) => row.usageState === "ok" && row.learnerCount !== null)
    .map((row) => ({
      id: row.cohortId,
      membership: layout.regions.map((region) => region.members.includes(row.cohortId)),
    }));
  if (report.overall.usageState === "ok") {
    cohortRows.push({
      id: "total",
      membership: layout.regions.map(() => true),
    });
  }
  const activePattern = activeCounts.map((count) => count > 0 ? "1" : "0").join("");
  const cacheKey = `${cohortRows.map((row) => row.id).join(",")}|${activePattern}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const observations = new Set<string>();
  for (let encoded = 0; encoded < 3 ** cohortRows.length; encoded += 1) {
    let value = encoded;
    const coefficients: number[] = [];
    for (let row = 0; row < cohortRows.length; row += 1) {
      coefficients.push((value % 3) - 1);
      value = Math.floor(value / 3);
    }
    const regionCoefficients = layout.regions.map((_, regionIndex) =>
      coefficients.reduce(
        (sum, coefficient, rowIndex) =>
          sum + (cohortRows[rowIndex].membership[regionIndex] ? coefficient : 0),
        0,
      ),
    );
    if (
      !regionCoefficients.every((coefficient) => coefficient >= 0) ||
      !regionCoefficients.some((coefficient) => coefficient > 0)
    ) {
      continue;
    }
    const support = regionCoefficients
      .map((coefficient, index) => coefficient > 0 ? index : -1)
      .filter((index) => index >= 0);
    const active = support.some((index) => activeCounts[index] > 0);
    observations.add(JSON.stringify(["minutes>0", support, active]));
  }
  const output = [...observations].sort();
  cache.set(cacheKey, output);
  return output;
}

function publicReaderKey(
  layout: Layout,
  report: SponsorImpactReport,
  csv: string,
  activeCounts: readonly number[],
  minuteCache: Map<string, string[]>,
): string {
  const jsonView = [
    report.tenantId,
    report.organizationName,
    report.privacyPosture,
    report.minCellSize,
    report.windowDays,
    report.generatedAt,
    report.usageState,
    report.cohortsState,
    [
      report.overall.learnerCount,
      report.overall.suppressed,
      report.overall.suppressionReason,
      report.overall.state,
      report.overall.usageState,
      report.overall.usageSuppressionReason,
      minutesClass(report.overall.learningMinutes),
      report.overall.attendanceRatePct,
      report.overall.masteryGrowthPct,
    ],
    report.cohorts.map((row) => [
      row.cohortId,
      row.cohortName,
      row.siteLabel,
      row.learnerCount,
      row.suppressed,
      row.suppressionReason,
      row.state,
      row.usageState,
      row.usageSuppressionReason,
      minutesClass(row.learningMinutes),
      minutesClass(row.avgMinutesPerLearner),
      row.attendanceRatePct,
      row.masteryGrowthPct,
    ]),
    report.cohorts
      .filter((row) => row.usageState === "ok")
      .map((row) => [
        "active",
        row.cohortId,
        Math.round((row.attendanceRatePct ?? 0) * (row.learnerCount ?? 0) / 100),
      ]),
    report.overall.usageState === "ok"
      ? ["active", "total", Math.round(
          (report.overall.attendanceRatePct ?? 0) * report.overall.learnerCount / 100,
        )]
      : null,
    minuteObservations(layout, report, activeCounts, minuteCache),
  ];

  const csvView = csv
    .trimEnd()
    .split("\n")
    .map((line) => line.split(","))
    .map((cells, rowIndex) => {
      if (rowIndex === 0) return cells;
      return cells.map((cell, columnIndex) => {
        if (columnIndex !== 5 && columnIndex !== 6) return cell;
        if (!/^-?\d+(?:\.\d+)?$/.test(cell)) return cell;
        return Number(cell) === 0 ? "0" : "1";
      });
    });
  return JSON.stringify([jsonView, csvView]);
}

function readerOutputKey(
  reportKey: string,
  dashboard: SponsorDashboardActivity,
): string {
  return JSON.stringify([reportKey, dashboard]);
}

interface WorldUsage {
  activeIds: Set<string>;
  secondsByLearner: Map<string, number>;
}

function createWorldUsage(): WorldUsage {
  return { activeIds: new Set(), secondsByLearner: new Map() };
}

function decideWorld(
  layout: Layout,
  activeCounts: readonly number[],
  prepared: ReturnType<typeof materialize>,
  usage: WorldUsage,
) {
  const { seatHolderIds, cohorts } = prepared;
  usage.activeIds.clear();
  usage.secondsByLearner.clear();
  for (let regionIndex = 0; regionIndex < layout.regions.length; regionIndex += 1) {
    const region = layout.regions[regionIndex];
    for (let learnerIndex = 0; learnerIndex < activeCounts[regionIndex]; learnerIndex += 1) {
      const id = region.learnerIds[learnerIndex];
      usage.activeIds.add(id);
      usage.secondsByLearner.set(id, 60);
    }
  }

  const disclosure = decideSponsorDisclosure({
    seatHolderIds,
    activeIds: usage.activeIds,
    cohorts,
    minCellSize: MIN,
  });
  return {
    disclosure,
    activeIds: usage.activeIds,
    secondsByLearner: usage.secondsByLearner,
  };
}

function dashboardActivityFor(
  prepared: ReturnType<typeof materialize>,
  activeIds: ReadonlySet<string>,
): SponsorDashboardActivity {
  const dashboardDisclosure = decideSponsorDisclosure({
    seatHolderIds: prepared.seatHolderIds,
    activeIds,
    cohorts: [],
    minCellSize: MIN,
  });
  return shapeSponsorDashboardActivity({
    totalDisclosure: dashboardDisclosure.total,
    activeIds,
    seatCount: prepared.seatHolderIds.length,
    totalContractCents: 12_345,
  });
}

function reportProjectionKey(
  layout: Layout,
  disclosure: SponsorDisclosureDecision,
  activeCounts: readonly number[],
): string {
  function activeInRow(cohortId?: string): number {
    let active = 0;
    for (let index = 0; index < layout.regions.length; index += 1) {
      if (cohortId === undefined || layout.regions[index].members.includes(cohortId)) {
        active += activeCounts[index];
      }
    }
    return active;
  }

  return JSON.stringify([
    [
      disclosure.total.row,
      disclosure.total.rowReason,
      disclosure.total.usage,
      disclosure.total.usageReason,
      disclosure.total.countedIds.length,
      disclosure.total.usage === "ok" ? activeInRow() : null,
    ],
    disclosure.cohorts?.map((row) => [
      row.id,
      row.row,
      row.rowReason,
      row.usage,
      row.usageReason,
      row.countedIds.length,
      row.usage === "ok" ? activeInRow(row.id) : null,
    ]),
    activeCounts.map((count) => count > 0 ? 1 : 0),
  ]);
}

function shapeLayout(
  layout: Layout,
  activeCounts: readonly number[],
  prepared: ReturnType<typeof materialize>,
  disclosure: SponsorDisclosureDecision,
  secondsByLearner: ReadonlyMap<string, number>,
  minuteCache: Map<string, string[]>,
) {
  const report = shapeSponsorImpactReport({
    tenantId: "reader-test-tenant",
    organizationName: "Reader Test",
    windowDays: 30,
    generatedAt: NOW,
    disclosure,
    cohorts: prepared.metadata,
    secondsByLearner,
  });
  const csv = formatSponsorImpactCsv(report);
  return {
    report,
    csv,
    reportKey: publicReaderKey(layout, report, csv, activeCounts, minuteCache),
  };
}

function readLayout(layout: Layout, activeCounts: readonly number[]) {
  const prepared = materialize(layout);
  const usage = createWorldUsage();
  const { disclosure, activeIds, secondsByLearner } = decideWorld(
    layout,
    activeCounts,
    prepared,
    usage,
  );
  const dashboard = dashboardActivityFor(prepared, activeIds);
  const { report, csv, reportKey } = shapeLayout(
    layout,
    activeCounts,
    prepared,
    disclosure,
    secondsByLearner,
    new Map(),
  );
  return {
    disclosure,
    report,
    csv,
    dashboard,
    key: readerOutputKey(reportKey, dashboard),
  };
}

function assertWithheldCohortUsage(
  report: SponsorImpactReport,
  csv: string,
  expectedCountReason: "small_cell_n_lt_5" | "complementary_region_lt_5",
): void {
  assert.equal(report.cohorts.length, 1);
  const cohort = report.cohorts[0]!;
  assert.equal(cohort.state, "suppressed");
  assert.equal(cohort.suppressionReason, expectedCountReason);
  assert.notEqual(cohort.usageState, "ok");
  assert.deepEqual(
    [
      cohort.learningMinutes,
      cohort.avgMinutesPerLearner,
      cohort.attendanceRatePct,
      cohort.masteryGrowthPct,
    ],
    [null, null, null, null],
  );
  const csvCohortCells = csv.trimEnd().split("\n")[2]!.split(",");
  assert.deepEqual(csvCohortCells.slice(5, 8), ["suppressed", "suppressed", "suppressed"]);
}

function encodeWorld(combo: readonly number[]): number {
  let encoded = 0;
  for (let index = 0; index < combo.length; index += 1) {
    encoded += combo[index] * (16 ** index);
  }
  return encoded;
}

function worldValue(encoded: number, index: number): number {
  return Math.floor(encoded / (16 ** index)) % 16;
}

function leaks(layout: Layout): string[] {
  const regions = layout.regions;
  const sizes = regions.map((region) => region.size);
  const classes = new Map<string, { worlds: number[]; min: number[]; max: number[] }>();
  const minuteCache = new Map<string, string[]>();
  const reportCache = new Map<string, string>();
  const prepared = materialize(layout);
  const usage = createWorldUsage();
  const combo = Array<number>(regions.length).fill(0);

  function enumerate(index: number): void {
    if (index === regions.length) {
      const { disclosure, activeIds, secondsByLearner } = decideWorld(
        layout,
        combo,
        prepared,
        usage,
      );
      const dashboard = dashboardActivityFor(prepared, activeIds);
      const projectionKey = reportProjectionKey(layout, disclosure, combo);
      let reportKey = reportCache.get(projectionKey);
      if (reportKey === undefined) {
        reportKey = shapeLayout(
          layout,
          combo,
          prepared,
          disclosure,
          secondsByLearner,
          minuteCache,
        ).reportKey;
        reportCache.set(projectionKey, reportKey);
      }
      const key = readerOutputKey(reportKey, dashboard);
      let group = classes.get(key);
      if (!group) {
        group = {
          worlds: [],
          min: Array<number>(regions.length).fill(Number.POSITIVE_INFINITY),
          max: Array<number>(regions.length).fill(Number.NEGATIVE_INFINITY),
        };
        classes.set(key, group);
      }
      group.worlds.push(encodeWorld(combo));
      for (let regionIndex = 0; regionIndex < regions.length; regionIndex += 1) {
        group.min[regionIndex] = Math.min(group.min[regionIndex], combo[regionIndex]);
        group.max[regionIndex] = Math.max(group.max[regionIndex], combo[regionIndex]);
      }
      return;
    }

    for (let active = 0; active <= sizes[index]; active += 1) {
      combo[index] = active;
      enumerate(index + 1);
    }
  }

  enumerate(0);

  const found: string[] = [];
  const indices = Array.from({ length: regions.length }, (_, index) => index);
  for (const group of classes.values()) {
    const allActive = indices.filter((index) => group.min[index] === sizes[index]);
    const noneActive = indices.filter((index) => group.max[index] === 0);

    for (const [kind, groupIndices] of [
      ["all active", allActive],
      ["all inactive", noneActive],
    ] as const) {
      const count = groupIndices.reduce((sum, index) => sum + sizes[index], 0);
      if (count >= 1 && count < MIN) {
        found.push(`small-same ${kind}: ${count}`);
      }
    }

    const rest = indices.filter((index) => !allActive.includes(index) && !noneActive.includes(index));
    for (let size = 1; size <= rest.length; size += 1) {
      const selection: number[] = [];
      function inspectSelections(start: number): void {
        if (selection.length === size) {
          const learnerCount = selection.reduce((sum, index) => sum + sizes[index], 0);
          let activeCount: number | null = null;
          let constant = true;
          for (const world of group.worlds) {
            const active = selection.reduce((sum, index) => sum + worldValue(world, index), 0);
            if (activeCount === null) activeCount = active;
            else if (activeCount !== active) {
              constant = false;
              break;
            }
          }
          if (
            constant &&
            activeCount !== null &&
            (activeCount >= 1 && activeCount < MIN ||
              learnerCount - activeCount >= 1 && learnerCount - activeCount < MIN)
          ) {
            found.push(`small-mixed: ${learnerCount} learners, ${activeCount} active`);
          }
          return;
        }
        for (let index = start; index <= rest.length - (size - selection.length); index += 1) {
          selection.push(rest[index]);
          inspectSelections(index + 1);
          selection.pop();
        }
      }
      inspectSelections(0);
    }
  }
  return found;
}

function assertCountRule(layout: Layout, disclosure: SponsorDisclosureDecision) {
  const { seatHolderIds } = materialize(layout);
  const rows = [
    ...(seatHolderIds.length >= MIN ? [disclosure.total.countedIds] : []),
    ...(disclosure.cohorts ?? [])
      .filter((row) => row.row === "ok" || row.row === "empty")
      .map((row) => row.countedIds),
  ];
  const regionMembership = layout.regions.map((region) =>
    rows.map((row) => row.some((id) => region.learnerIds.includes(id))),
  );

  for (let encoded = 0; encoded < 3 ** rows.length; encoded += 1) {
    let value = encoded;
    const coefficients: number[] = [];
    for (let row = 0; row < rows.length; row += 1) {
      coefficients.push((value % 3) - 1);
      value = Math.floor(value / 3);
    }
    if (coefficients.every((coefficient) => coefficient === 0)) continue;
    const selectedRegions = layout.regions.map((region, regionIndex) => ({
      size: region.size,
      coefficient: coefficients.reduce(
        (sum, coefficient, rowIndex) =>
          sum + (regionMembership[regionIndex][rowIndex] ? coefficient : 0),
        0,
      ),
    }));
    if (selectedRegions.some((region) => region.coefficient < 0)) continue;
    const selectedCount = selectedRegions
      .filter((region) => region.coefficient > 0)
      .reduce((sum, region) => sum + region.size, 0);
    assert.ok(
      selectedCount === 0 || selectedCount >= MIN,
      `${layout.name}: published counts select ${selectedCount} learners from ${seatHolderIds.length} seats`,
    );
  }

  if (seatHolderIds.length >= MIN) {
    assert.equal(disclosure.total.row, "ok", `${layout.name}: total count remains published`);
    assert.equal(disclosure.total.countedIds.length, seatHolderIds.length);
  }
}

function assertNoLeak(layout: Layout) {
  const { disclosure } = readLayout(layout, Array(layout.regions.length).fill(0));
  assertCountRule(layout, disclosure);
  const found = leaks(layout);
  assert.equal(found.length, 0, `${layout.name}: ${found[0] ?? "reader oracle leak"}`);
}

const TWO_MEMBERSHIPS = [[], ["C1"], ["C2"], ["C1", "C2"]];
const THREE_MEMBERSHIPS = Array.from({ length: 8 }, (_, mask) =>
  ["C1", "C2", "C3"].filter((_, index) => (mask & (1 << index)) !== 0),
);

test("reader oracle covers all two- and three-cohort region layouts", (t) => {
  const startedAt = performance.now();
  const twoSizes = [0, 1, 4, 5, 6, 10];
  let twoCohortLayouts = 0;
  for (let first = 0; first < twoSizes.length; first += 1) {
    for (let second = 0; second < twoSizes.length; second += 1) {
      for (let third = 0; third < twoSizes.length; third += 1) {
        for (let fourth = 0; fourth < twoSizes.length; fourth += 1) {
          const sizes = [twoSizes[first], twoSizes[second], twoSizes[third], twoSizes[fourth]];
          if (sizes.every((size) => size === 0)) continue;
          const layout = makeLayout(`two-cohort-${twoCohortLayouts}`, ["C1", "C2"], TWO_MEMBERSHIPS, sizes);
          assertNoLeak(layout);
          twoCohortLayouts += 1;
        }
      }
    }
  }
  assert.equal(twoCohortLayouts, 1295);

  let threeCohortLayouts = 0;
  for (let mask = 1; mask < 1 << THREE_MEMBERSHIPS.length; mask += 1) {
    const sizes = THREE_MEMBERSHIPS.map((_, index) => (mask & (1 << index)) !== 0 ? 5 : 0);
    const layout = makeLayout(
      `three-cohort-${threeCohortLayouts}`,
      ["C1", "C2", "C3"],
      THREE_MEMBERSHIPS,
      sizes,
    );
    assertNoLeak(layout);
    threeCohortLayouts += 1;
  }
  assert.equal(threeCohortLayouts, 255);
  t.diagnostic(
    `checked ${twoCohortLayouts} two-cohort and ${threeCohortLayouts} three-cohort layouts in ${(performance.now() - startedAt).toFixed(0)} ms`,
  );
});

test("reader oracle covers the lead's named worked examples and Finding 7a–7g", async (t) => {
  const examples: Array<{ name: string; layout: Layout }> = [
    {
      name: "Example 1: C1 of 5 (nobody active), 7 learners in no cohort (5 active)",
      layout: makeLayout("Example 1", ["c1"], [[], ["c1"]], [7, 5]),
    },
    {
      name: "Example 2: five disjoint cohorts of 5, one active learner in each",
      layout: makeLayout(
        "Example 2",
        ["c1", "c2", "c3", "c4", "c5"],
        [["c1"], ["c2"], ["c3"], ["c4"], ["c5"]],
        [5, 5, 5, 5, 5],
      ),
    },
    {
      name: "Finding 7a: overlapping A, B, and All cohorts",
      layout: makeLayout(
        "Finding 7a",
        ["A", "B", "All"],
        [["All"], ["A", "All"], ["B", "All"]],
        [1, 5, 5],
      ),
    },
    {
      name: "Finding 7b: one seat holder among five cohort members",
      layout: makeLayout("Finding 7b", ["C1"], [["C1"]], [1]),
    },
    {
      name: "Finding 7c: North 7 and South 3",
      layout: makeLayout("Finding 7c", ["North", "South"], [["North"], ["South"]], [7, 3]),
    },
    {
      name: "Finding 7d: eight seats with six active and a five-member cohort with four active",
      layout: makeLayout("Finding 7d", ["C1"], [[], ["C1"]], [3, 5]),
    },
    {
      name: "Finding 7e before: cohort of 5",
      layout: makeLayout("Finding 7e before", ["C1"], [["C1"]], [5]),
    },
    {
      name: "Finding 7e after: sixth learner joins the cohort",
      layout: makeLayout("Finding 7e after", ["C1"], [["C1"]], [6]),
    },
    {
      name: "Finding 7f: withheld total with North 7 and South 3",
      layout: makeLayout("Finding 7f", ["North", "South"], [["North"], ["South"]], [7, 3]),
    },
    {
      name: "Finding 7g: two six-member cohorts sharing two learners",
      layout: makeLayout(
        "Finding 7g",
        ["A", "B"],
        [[], ["A"], ["B"], ["A", "B"]],
        [0, 4, 4, 2],
      ),
    },
  ];

  for (const example of examples) {
    await t.test(example.name, () => assertNoLeak(example.layout));
  }

  const seatHolderId = "seat-holder";
  const nonSeatMemberIds = ["non-seat-1", "non-seat-2", "non-seat-3", "non-seat-4"];
  const sevenB = decideSponsorDisclosure({
    seatHolderIds: [seatHolderId],
    activeIds: new Set([seatHolderId]),
    cohorts: [{ id: "C1", memberIds: [seatHolderId, ...nonSeatMemberIds] }],
    minCellSize: MIN,
  });
  assert.equal(sevenB.cohorts?.[0].countedIds.length, 1);
  assert.equal(sevenB.cohorts?.[0].row, "suppressed");
  const sevenBReader = readLayout(examples[3].layout, [1]);
  assertWithheldCohortUsage(
    sevenBReader.report,
    sevenBReader.csv,
    "small_cell_n_lt_5",
  );

  const exampleOne = readLayout(examples[0].layout, [5, 0]);
  assert.equal(exampleOne.report.overall.usageState, "ok");
  assert.equal(exampleOne.disclosure.cohorts?.[0].usage, "suppressed");

  const exampleTwo = examples[1].layout;
  const exampleTwoView = readLayout(exampleTwo, [1, 1, 1, 1, 1]);
  assert.equal(exampleTwoView.disclosure.total.usage, "ok");
  assert.ok(exampleTwoView.disclosure.cohorts?.every((row) => row.usage === "suppressed"));

  const sevenC = readLayout(examples[4].layout, [0, 0]).disclosure;
  assert.equal(sevenC.total.row, "ok");
  assert.deepEqual(
    sevenC.cohorts?.map((row) => [row.id, row.row, row.rowReason]),
    [
      ["North", "suppressed", "complementary_region"],
      ["South", "suppressed", "small_cell"],
    ],
  );
  const sevenFLayout = examples.find((example) => example.name.startsWith("Finding 7f"))!.layout;
  const sevenF = readLayout(sevenFLayout, [0, 0]);
  assert.equal(sevenF.disclosure.total.row, "ok");
  assert.equal(sevenF.report.overall.learnerCount, 10);
  assert.ok(sevenF.report.cohorts.every((row) => row.learnerCount === null));

  const sevenD = makeLayout("Finding 7d witness", ["C1"], [[], ["C1"]], [3, 5]);
  const sevenDView = readLayout(sevenD, [2, 4]);
  assert.equal(sevenDView.disclosure.total.usage, "suppressed");
  assert.equal(sevenDView.disclosure.total.usageReason, "pair_lt_min");
  assert.equal(sevenDView.disclosure.cohorts?.[0].usage, "suppressed");
  assert.equal(sevenDView.disclosure.cohorts?.[0].usageReason, "cohort_usage_withheld");
  assert.equal(sevenDView.report.cohorts[0].state, "suppressed");
  assert.equal(sevenDView.report.cohorts[0].suppressionReason, "complementary_region_lt_5");
  assert.equal(sevenDView.report.cohorts[0].learnerCount, null);
  assert.equal(sevenDView.report.cohorts[0].attendanceRatePct, null);
  assertWithheldCohortUsage(
    sevenDView.report,
    sevenDView.csv,
    "complementary_region_lt_5",
  );
  assert.deepEqual(sevenDView.dashboard, {
    activityState: "suppressed",
    activitySuppressed: true,
    activitySuppressionReason: "small_cell_pair_lt_5",
    active: null,
    dormant: null,
    costPerActiveLearnerCents: null,
    costPerActiveLearnerState: "suppressed",
  });
});

test("count-only rule prevents small-cell combinations and keeps the total count", () => {
  const layouts = [
    makeLayout("count-only", ["C1", "C2"], TWO_MEMBERSHIPS, [5, 5, 5, 5]),
    makeLayout("count-only-outside-small", ["C1", "C2"], TWO_MEMBERSHIPS, [3, 6, 6, 3]),
  ];
  for (const layout of layouts) {
    const disclosure = readLayout(layout, Array(layout.regions.length).fill(0)).disclosure;
    assertCountRule(layout, disclosure);
  }
});

test("dashboard dormant count uses the total disclosure seat set", () => {
  const seatHolderIds = Array.from({ length: 10 }, (_, index) => `seat-${index}`);
  const activeIds = new Set(seatHolderIds.slice(0, 5));
  const totalDisclosure = decideSponsorDisclosure({
    seatHolderIds,
    activeIds,
    cohorts: [],
    minCellSize: MIN,
  }).total;
  const dashboard = shapeSponsorDashboardActivity({
    totalDisclosure,
    activeIds,
    seatCount: 12,
    totalContractCents: 10_000,
  });
  assert.equal(dashboard.active, 5);
  assert.equal(dashboard.dormant, 5);
  assert.equal(dashboard.costPerActiveLearnerCents, 2_000);
});

test("nothing withheld publishes exact counts and usage numbers in JSON and CSV", () => {
  const layout = makeLayout(
    "nothing-withheld",
    ["Alpha", "Beta"],
    [[], ["Alpha"], ["Beta"], ["Alpha", "Beta"]],
    [5, 5, 5, 5],
  );
  const { disclosure, report, csv, dashboard } = readLayout(layout, [5, 5, 5, 5]);
  assert.deepEqual(
    disclosure.cohorts?.map((row) => [row.id, row.row, row.usage]),
    [["Alpha", "ok", "ok"], ["Beta", "ok", "ok"]],
  );
  assert.equal(report.overall.learnerCount, 20);
  assert.equal(report.overall.suppressed, false);
  assert.equal(report.overall.state, "ok");
  assert.equal(report.overall.suppressionReason, null);
  assert.equal(report.overall.usageState, "ok");
  assert.equal(report.overall.usageSuppressionReason, null);
  assert.equal(report.overall.learningMinutes, 20);
  assert.equal(report.overall.attendanceRatePct, 100);
  assert.deepEqual(dashboard, {
    activityState: "ok",
    activitySuppressed: false,
    activitySuppressionReason: null,
    active: 20,
    dormant: 0,
    costPerActiveLearnerCents: 617,
    costPerActiveLearnerState: "ok",
  });
  assert.deepEqual(
    report.cohorts.map((row) => [
      row.learnerCount,
      row.suppressionReason,
      row.usageState,
      row.usageSuppressionReason,
      row.learningMinutes,
      row.avgMinutesPerLearner,
      row.attendanceRatePct,
    ]),
    [[10, null, "ok", null, 10, 1, 100], [10, null, "ok", null, 10, 1, 100]],
  );
  assert.equal(JSON.stringify(report).includes("countedIds"), false);
  assert.equal(
    csv,
    [
      "scope,cohort_name,site_label,learner_count,suppressed,learning_minutes,avg_minutes_per_learner,attendance_rate_pct,mastery_growth_pct",
      "overall,All Sponsored Learners,,20,false,20,,100,",
      "cohort,Alpha,Site 1,10,false,10,1,100,",
      "cohort,Beta,Site 2,10,false,10,1,100,",
      "",
    ].join("\n"),
  );
});

test("empty cohorts publish zero and empty while failed usage leaves all usage unavailable", () => {
  const layout = makeLayout("empty-cohort", ["Empty"], [[], ["Other"]], [5, 0]);
  const { report, csv } = readLayout(layout, [0]);
  assert.equal(report.cohorts[0].state, "empty");
  assert.equal(report.cohorts[0].learnerCount, 0);
  assert.equal(report.cohorts[0].usageState, "empty");
  assert.equal(
    csv.split("\n")[2],
    "cohort,Empty,Site 1,0,empty,,,,",
  );

  const failedUsage = decideSponsorDisclosure({
    seatHolderIds: ["s1", "s2", "s3", "s4", "s5"],
    activeIds: null,
    cohorts: [{ id: "Empty", memberIds: ["outside-u"] }],
    minCellSize: MIN,
  });
  assert.equal(failedUsage.cohorts?.[0].row, "empty");
  assert.equal(failedUsage.cohorts?.[0].usage, "unavailable");
  assert.equal(failedUsage.cohorts?.[0].usageReason, "usage_read_failed");
});

test("shuffling cohort input does not change disclosure output", () => {
  const seatHolderIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  const cohorts = [
    { id: "A", memberIds: ["a", "b", "c", "d", "e", "f"] },
    { id: "B", memberIds: ["e", "f", "g", "h", "i", "j"] },
    { id: "C", memberIds: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] },
  ];
  const activeIds = new Set(["a", "b", "e", "f", "g"]);
  const first = decideSponsorDisclosure({
    seatHolderIds,
    activeIds,
    cohorts,
    minCellSize: MIN,
  });
  const shuffled = decideSponsorDisclosure({
    seatHolderIds: [...seatHolderIds].reverse(),
    activeIds,
    cohorts: [cohorts[2], cohorts[0], cohorts[1]].map((cohort) => ({
      ...cohort,
      memberIds: [...cohort.memberIds].reverse(),
    })),
    minCellSize: MIN,
  });
  assert.deepEqual(shuffled, first);
});
