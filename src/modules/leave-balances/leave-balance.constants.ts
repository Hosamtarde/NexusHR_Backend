export const SERVICE_TIERS = [
  { minYears: 0, maxYears: 1, days: 14 },
  { minYears: 1, maxYears: 5, days: 21 },
  { minYears: 5, maxYears: Infinity, days: 26 },
] as const;

/** Maximum number of days carried over from one year to the next */
export const CARRY_OVER_CAP = 10;

/** An employee hired during the year gets a balance prorated to the months worked */
export const PRORATE_FIRST_YEAR = true;

export const LOW_LEAVE_BALANCE_THRESHOLD = 3;
