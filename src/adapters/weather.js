// Forecasts come from Open-Meteo (CC BY 4.0). Only the site's coordinates are sent.
import { HOURLY, wbgtByDay } from '../core/forecast.js';
import { addDays, siteNow } from '../dates.js';
import { UserError } from '../errors.js';

export const FORECAST_DAYS = 7;
export const HISTORY_DAYS = 30;
const CACHE_MS = 60 * 60 * 1000;

// Runs are stored as whole hundredths of a degree, sun then shade, for working hours only.
// One value in Forge storage can hold 240 KiB; a week of 31 runs takes well under half of that.
const FIRST_HOUR = 5;
const HOURS = 15;
const pack = (runs) =>
  runs.map((run) => {
    const byHour = new Map(run.map((h) => [h.hour, h]));
    return Array.from({ length: HOURS }, (_, i) => byHour.get(FIRST_HOUR + i)).flatMap((h) =>
      h ? [Math.round(h.sun * 100), Math.round(h.shade * 100)] : [null, null],
    );
  });
const unpack = (runs, firstHour, unitsPerDegree) =>
  runs.map((v) => {
    const hours = [];
    for (let i = 0; i < v.length; i += 2) {
      if (v[i] !== null) {
        hours.push({ hour: firstHour + i / 2, sun: v[i] / unitsPerDegree, shade: v[i + 1] / unitsPerDegree });
      }
    }
    return hours;
  });

function sampleWeather(sample, epochMs) {
  const now = siteNow(epochMs, sample.utcOffsetSeconds);
  const day = (date, runs) => ({ date, runs: unpack(runs, sample.firstHour, 10) });
  return {
    now,
    forecast: sample.days.map((runs, i) => day(addDays(now.date, i), runs)),
    past: Array.from({ length: HISTORY_DAYS }, (_, i) =>
      day(addDays(now.date, -1 - i), sample.days[i % sample.days.length].slice(0, 1))),
    source: { sample: true, place: sample.place, recorded: sample.recorded },
  };
}

/** @param {{fetch:Function, cache:{get:Function, set:Function}, sample:object, clock?:()=>number}} deps */
export function createWeather({ fetch, cache, sample, clock = Date.now }) {
  async function load(host, path, site, extra) {
    const query = new URLSearchParams({
      latitude: site.lat, longitude: site.lon, hourly: HOURLY, timezone: 'auto', wind_speed_unit: 'ms', ...extra,
    });
    const response = await fetch(`https://${host}/v1/${path}?${query}`);
    if (!response.ok) throw new Error(`${host} answered ${response.status}`);
    const body = await response.json();
    return { days: wbgtByDay(body), offset: body.utc_offset_seconds };
  }

  async function live(site) {
    const key = `weather:${site.lat}:${site.lon}`;
    const cached = await cache.get(key);
    if (cached && clock() - cached.fetchedAt < CACHE_MS) return cached;
    try {
      const [ahead, behind] = await Promise.all([
        load('ensemble-api.open-meteo.com', 'ensemble', site, { models: 'gfs_seamless', forecast_days: FORECAST_DAYS + 1 }),
        load('api.open-meteo.com', 'forecast', site, { past_days: HISTORY_DAYS, forecast_days: 1 }),
      ]);
      const compact = (days) => days.map((d) => ({ date: d.date, runs: pack(d.runs) }));
      const fresh = {
        fetchedAt: clock(),
        offset: ahead.offset,
        // The last day has no hour after midnight to finish on, so it is left out.
        forecast: compact(ahead.days.slice(0, FORECAST_DAYS)),
        past: compact(behind.days),
      };
      await cache.set(key, fresh);
      return fresh;
    } catch (error) {
      console.error('Forecast failed', error.message);
      throw new UserError('The forecast service did not answer, so no job can be checked right now. Try again in a few minutes.');
    }
  }

  return {
    async forSite(site) {
      if (site.sample) return sampleWeather(sample, clock());
      const data = await live(site);
      const days = (list) => list.map((d) => ({ date: d.date, runs: unpack(d.runs, FIRST_HOUR, 100) }));
      return {
        now: siteNow(clock(), data.offset),
        forecast: days(data.forecast),
        past: days(data.past),
        source: { sample: false, place: site.name, fetchedAt: data.fetchedAt },
      };
    },

    async findPlaces(name) {
      const query = new URLSearchParams({ name, count: 5, language: 'en', format: 'json' });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
      if (!response.ok) throw new UserError('Place search did not answer. Try again, or enter coordinates.');
      const { results = [] } = await response.json();
      return results.map((r) => ({
        name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
        lat: Math.round(r.latitude * 1000) / 1000,
        lon: Math.round(r.longitude * 1000) / 1000,
      }));
    },
  };
}
