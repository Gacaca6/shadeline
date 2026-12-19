// Turns an Open-Meteo hourly response into WBGT for each working hour.
import { cosSolarZenith, outdoorWbgt, windAt2m } from './wbgt.js';

const VARIABLES = {
  tempC: 'temperature_2m',
  rh: 'relative_humidity_2m',
  wind: 'wind_speed_10m',
  solar: 'shortwave_radiation',
  direct: 'direct_radiation',
  pressure: 'surface_pressure',
};
export const HOURLY = Object.values(VARIABLES).join(',');
const HOUR_MS = 3600000;

/** Forecasts are planned on the hot side: 80% of runs are at or below this value. */
export const PLANNING_QUANTILE = 0.8;

const memberSuffixes = (hourly) =>
  Object.keys(hourly)
    .filter((k) => k.startsWith(VARIABLES.tempC))
    .map((k) => k.slice(VARIABLES.tempC.length));

const average = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? (a + b) / 2 : NaN);

/**
 * @returns {{date:string, runs:{hour:number, sun:number, shade:number}[][]}[]}
 *   one entry per local date; one run per forecast member. Hours with missing data are left out.
 */
export function wbgtByDay(response) {
  const { hourly, latitude, longitude, utc_offset_seconds: offset } = response;
  const days = new Map();
  for (const suffix of memberSuffixes(hourly)) {
    const series = Object.fromEntries(
      Object.entries(VARIABLES).map(([name, key]) => [name, hourly[key + suffix] ?? []]),
    );
    const run = new Map();
    for (let i = 0; i + 1 < hourly.time.length; i += 1) {
      const [date, clock] = hourly.time[i].split('T');
      const utc = Date.parse(`${hourly.time[i]}:00Z`) - offset * 1000;
      // Temperature, humidity, wind and pressure are instant values; radiation is the mean of
      // the hour before its time stamp. So the hour starting at i uses radiation at i + 1.
      const weather = {
        tempC: average(series.tempC[i], series.tempC[i + 1]),
        rh: average(series.rh[i], series.rh[i + 1]),
        windMs: windAt2m(average(series.wind[i], series.wind[i + 1])),
        pressure: average(series.pressure[i], series.pressure[i + 1]),
        solar: series.solar[i + 1] ?? NaN,
        direct: series.direct[i + 1] ?? NaN,
        cosZenith: cosSolarZenith(new Date(utc + HOUR_MS / 2), latitude, longitude),
      };
      const sun = outdoorWbgt(weather);
      const shade = outdoorWbgt(weather, { shade: true });
      if (!run.has(date)) run.set(date, []);
      if (sun && shade) {
        run.get(date).push({ hour: Number(clock.slice(0, 2)), sun: sun.wbgt, shade: shade.wbgt });
      }
    }
    for (const [date, hours] of run) {
      if (!days.has(date)) days.set(date, { date, runs: [] });
      days.get(date).runs.push(hours);
    }
  }
  return [...days.values()];
}

function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(q * sorted.length) - 1];
}

/** One hot-side day from many runs. An hour counts only if every run has it. */
export function planningHours(runs) {
  const hours = new Map();
  for (const run of runs) {
    for (const h of run) {
      if (!hours.has(h.hour)) hours.set(h.hour, []);
      hours.get(h.hour).push(h);
    }
  }
  return [...hours]
    .filter(([, list]) => list.length === runs.length)
    .sort(([a], [b]) => a - b)
    .map(([hour, list]) => ({
      hour,
      sun: quantile(list.map((h) => h.sun), PLANNING_QUANTILE),
      shade: quantile(list.map((h) => h.shade), PLANNING_QUANTILE),
    }));
}
