// Heat exposure limits from NIOSH, "Criteria for a Recommended Standard: Occupational
// Exposure to Heat and Hot Environments", DHHS (NIOSH) Publication 2016-106.

/** Section 8.1. Limit in deg C WBGT for a one-hour average metabolic rate in watts. */
export const recommendedExposureLimit = (watts) => 56.7 - 11.5 * Math.log10(watts); // used to heat
export const recommendedAlertLimit = (watts) => 59.9 - 14.1 * Math.log10(watts); // not yet used to heat

/** Metabolic rate by workload, in watts. Representative values from the ACGIH categories. */
export const WORKLOADS = {
  light: { label: 'Light', watts: 180, example: 'inspecting, driving, light hand work' },
  moderate: { label: 'Moderate', watts: 300, example: 'lifting, pushing, steady walking' },
  heavy: { label: 'Heavy', watts: 415, example: 'digging, carrying, shovelling' },
  very_heavy: { label: 'Very heavy', watts: 520, example: 'fast intense digging or carrying' },
};
export const REST_WATTS = 115;

/** Table 3-2. Added to WBGT because the clothing traps heat. */
export const CLOTHING = {
  normal: { label: 'Normal work clothes', adjustment: 0 },
  sms_coverall: { label: 'SMS disposable coverall', adjustment: 0.5 },
  polyolefin_coverall: { label: 'Polyolefin coverall', adjustment: 1 },
  double_layer: { label: 'Double-layer clothing', adjustment: 3 },
  vapor_barrier: { label: 'Vapour-barrier suit', adjustment: 11 },
};

/** Work minutes per hour drawn on the NIOSH limit curves (Figures 8-1 and 8-2). */
export const WORK_MINUTES = [60, 45, 30, 15];

/**
 * Most work minutes allowed in one hour. The rest of the hour is rest.
 * Compares the one-hour time-weighted WBGT with the limit at the time-weighted workload.
 * @returns {{minutes:number, limit:number, load:number}|null} minutes is 0 when even 15 is too many;
 *   null when the heat is unknown.
 */
export function workMinutesPerHour({ workWbgt, restWbgt, workload, clothing, acclimatized }) {
  if (!Number.isFinite(workWbgt) || !Number.isFinite(restWbgt)) return null;
  const { watts } = WORKLOADS[workload];
  const { adjustment } = CLOTHING[clothing];
  const limitFor = acclimatized ? recommendedExposureLimit : recommendedAlertLimit;
  let result;
  for (const minutes of WORK_MINUTES) {
    const share = minutes / 60;
    const load = share * workWbgt + (1 - share) * restWbgt + adjustment;
    const limit = limitFor(share * watts + (1 - share) * REST_WATTS);
    result = { minutes, limit, load };
    if (load <= limit) return result;
  }
  return { ...result, minutes: 0 };
}
