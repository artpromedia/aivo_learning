export type DisclosureRowState = "ok" | "empty" | "suppressed" | "unavailable";

export type DisclosureRowReason =
  | "small_cell"
  | "complementary_region"
  | "cohort_read_failed"
  | null;

export type DisclosureUsageReason =
  | "small_cell"
  | "pair_lt_min"
  | "cohort_usage_withheld"
  | "usage_read_failed"
  | null;

export interface SponsorDisclosureRow {
  countedIds: readonly string[];
  row: DisclosureRowState;
  rowReason: DisclosureRowReason;
  usage: DisclosureRowState;
  usageReason: DisclosureUsageReason;
}

export interface SponsorDisclosureInput {
  seatHolderIds: readonly string[];
  activeIds: ReadonlySet<string> | null;
  cohorts: ReadonlyArray<{ id: string; memberIds: readonly string[] }> | null;
  minCellSize: number;
}

export interface SponsorDisclosureDecision {
  total: SponsorDisclosureRow;
  cohorts: ReadonlyArray<{ id: string } & SponsorDisclosureRow> | null;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isStrictlySortedIds(ids: readonly string[]): boolean {
  for (let index = 1; index < ids.length; index += 1) {
    if (compareIds(ids[index - 1], ids[index]) >= 0) return false;
  }
  return true;
}

function intersectIds(seats: readonly string[], memberIds: readonly string[]): string[] {
  if (!isStrictlySortedIds(memberIds)) {
    const members = new Set(memberIds);
    return seats.filter((id) => members.has(id));
  }

  const countedIds: string[] = [];
  let memberIndex = 0;
  for (const seatId of seats) {
    while (memberIndex < memberIds.length && compareIds(memberIds[memberIndex], seatId) < 0) {
      memberIndex += 1;
    }
    if (memberIds[memberIndex] === seatId) countedIds.push(seatId);
  }
  return countedIds;
}

function passesPair(active: number, total: number, minCellSize: number): boolean {
  const inactive = total - active;
  return (
    (active === 0 || active >= minCellSize) &&
    (inactive === 0 || inactive >= minCellSize)
  );
}

export function decideSponsorDisclosure({
  seatHolderIds,
  activeIds,
  cohorts,
  minCellSize,
}: SponsorDisclosureInput): SponsorDisclosureDecision {
  const seats = isStrictlySortedIds(seatHolderIds)
    ? [...seatHolderIds]
    : Array.from(new Set(seatHolderIds)).sort(compareIds);
  const seatIndex = new Map(seats.map((id, index) => [id, index]));
  let active: ReadonlySet<string> | null = activeIds;
  if (active !== null) {
    for (const id of active) {
      if (!seatIndex.has(id)) {
        active = new Set(Array.from(active).filter((learnerId) => seatIndex.has(learnerId)));
        break;
      }
    }
  }
  const totalActive = active === null ? 0 : active.size;

  const total: SponsorDisclosureRow = {
    countedIds: seats,
    row: "ok",
    rowReason: cohorts === null ? "cohort_read_failed" : null,
    usage: "ok",
    usageReason: null,
  };

  if (active === null) {
    total.usage = "unavailable";
    total.usageReason = "usage_read_failed";
  } else if (seats.length > 0 && seats.length < minCellSize) {
    total.usage = "suppressed";
    total.usageReason = "small_cell";
  } else if (!passesPair(totalActive, seats.length, minCellSize)) {
    total.usage = "suppressed";
    total.usageReason = "pair_lt_min";
  }

  if (cohorts === null) {
    return { total, cohorts: null };
  }

  let orderedCohorts = cohorts;
  for (let index = 1; index < cohorts.length; index += 1) {
    if (compareIds(cohorts[index - 1].id, cohorts[index].id) > 0) {
      orderedCohorts = [...cohorts].sort((a, b) => compareIds(a.id, b.id));
      break;
    }
  }

  const cohortRows = orderedCohorts.map((cohort) => {
    const countedIds = intersectIds(seats, cohort.memberIds);
    const row: SponsorDisclosureRow = {
      countedIds,
      row: "ok",
      rowReason: null,
      usage: "ok",
      usageReason: null,
    };

    if (countedIds.length === 0) {
      row.row = "empty";
      row.usage = active === null ? "unavailable" : "empty";
      row.usageReason = active === null ? "usage_read_failed" : null;
    } else if (countedIds.length < minCellSize) {
      row.row = "suppressed";
      row.rowReason = "small_cell";
      row.usage = active === null ? "unavailable" : "suppressed";
      row.usageReason = active === null ? "usage_read_failed" : "small_cell";
    }

    return { id: cohort.id, ...row };
  });

  const membershipByLearner = Array.from({ length: seats.length }, () => [] as number[]);
  for (let cohortIndex = 0; cohortIndex < cohortRows.length; cohortIndex += 1) {
    for (const learnerId of cohortRows[cohortIndex].countedIds) {
      membershipByLearner[seatIndex.get(learnerId)!].push(cohortIndex);
    }
  }

  const published = cohortRows.map((row) => row.row === "ok");
  function regionKey(membership: readonly number[]): string {
    let key = "";
    for (const cohortIndex of membership) {
      if (!published[cohortIndex]) continue;
      key = key.length === 0 ? `${cohortIndex}` : `${key}\0${cohortIndex}`;
    }
    return key;
  }

  while (published.some(Boolean)) {
    const regions = new Map<string, number[]>();
    for (let learnerIndex = 0; learnerIndex < seats.length; learnerIndex += 1) {
      const key = regionKey(membershipByLearner[learnerIndex]);
      const region = regions.get(key);
      if (region) region.push(learnerIndex);
      else regions.set(key, [learnerIndex]);
    }

    const failingRegions: number[][] = [];
    for (const region of regions.values()) {
      if (region.length > 0 && region.length < minCellSize) {
        failingRegions.push(region);
      }
    }
    if (failingRegions.length === 0) break;

    const failingCohorts = new Set<number>();
    for (const region of failingRegions) {
      for (const learnerIndex of region) {
        for (const cohortIndex of membershipByLearner[learnerIndex]) {
          failingCohorts.add(cohortIndex);
        }
      }
    }

    let fallback = -1;
    let candidate = -1;
    for (let cohortIndex = 0; cohortIndex < published.length; cohortIndex += 1) {
      if (!published[cohortIndex]) continue;
      fallback = cohortIndex;
      if (failingCohorts.has(cohortIndex)) candidate = cohortIndex;
    }
    const victim = candidate >= 0 ? candidate : fallback;
    if (victim < 0) break;
    published[victim] = false;
    const row = cohortRows[victim];
    row.row = "suppressed";
    row.rowReason = "complementary_region";
  }

  if (active === null) {
    for (const row of cohortRows) {
      row.usage = "unavailable";
      row.usageReason = "usage_read_failed";
    }
    return { total, cohorts: cohortRows };
  }

  const regions = new Map<string, { total: number; active: number }>();
  for (let learnerIndex = 0; learnerIndex < seats.length; learnerIndex += 1) {
    const learnerId = seats[learnerIndex];
    const key = regionKey(membershipByLearner[learnerIndex]);
    const region = regions.get(key) ?? { total: 0, active: 0 };
    region.total += 1;
    if (active.has(learnerId)) region.active += 1;
    regions.set(key, region);
  }
  const cohortUsagePasses = [...regions.values()].every((region) =>
    passesPair(region.active, region.total, minCellSize),
  );

  for (const row of cohortRows) {
    if (row.row === "empty") {
      row.usage = "empty";
      row.usageReason = null;
    } else if (row.rowReason === "small_cell") {
      row.usage = "suppressed";
      row.usageReason = "small_cell";
    } else if (row.row === "suppressed") {
      row.usage = "suppressed";
      row.usageReason = "cohort_usage_withheld";
    } else if (cohortUsagePasses) {
      row.usage = "ok";
      row.usageReason = null;
    } else {
      row.usage = "suppressed";
      row.usageReason = "cohort_usage_withheld";
    }
  }

  return { total, cohorts: cohortRows };
}
