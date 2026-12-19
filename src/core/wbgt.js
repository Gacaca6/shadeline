// Outdoor wet bulb globe temperature (WBGT) from weather data.
// Method: Liljegren et al. (2008), "Modeling the Wet Bulb Globe Temperature Using
// Standard Meteorological Measurements", J. Occup. Environ. Hyg. 5(10):645-655.
// The constants and iteration scheme follow the model's reference implementation by
// J. C. Liljegren, Argonne National Laboratory (see NOTICE.md).
// Units inside this file: K, hPa, m/s, W/m2, RH 0-1.

const SIGMA = 5.6696e-8;
const CP = 1003.5;
const M_AIR = 28.97;
const M_H2O = 18.015;
const R_AIR = 8314.34 / M_AIR;
const PRANDTL = CP / (CP + 1.25 * R_AIR);
const PSYCHRO = (CP * M_AIR) / M_H2O;

const WICK = { emissivity: 0.95, albedo: 0.4, diameter: 0.007, length: 0.0254 };
const GLOBE = { emissivity: 0.95, albedo: 0.05, diameter: 0.0508 };
const GROUND = { emissivity: 0.999, albedo: 0.45 };

const MIN_WIND = 0.13;
const MIN_COS_ZENITH = 0.00873; // sun within half a degree of the horizon
const TOLERANCE = 0.001;
const MAX_ITERATIONS = 2000;

const satVapour = (t) => 1.004 * 6.1121 * Math.exp((17.502 * (t - 273.15)) / (t - 32.18));

function viscosity(t) {
  const omega = ((t / 97 - 2.9) / 0.4) * -0.034 + 1.048;
  return (2.6693e-6 * Math.sqrt(M_AIR * t)) / (3.617 * 3.617 * omega);
}

const conductivity = (t) => (CP + 1.25 * R_AIR) * viscosity(t);
const density = (t, p) => (p * 100) / (R_AIR * t);
const latentHeat = (t) => ((313.15 - t) / 30) * -71100 + 2.4073e6;

function diffusivity(t, p) {
  const tc = 132 * 647.3;
  const pc13 = Math.cbrt(36.4 * 218);
  const mix = Math.sqrt(1 / M_AIR + 1 / M_H2O);
  return ((3.64e-4 * (t / Math.sqrt(tc)) ** 2.334 * pc13 * tc ** (5 / 12) * mix) / (p / 1013.25)) * 1e-4;
}

const skyEmissivity = (t, rh) => 0.575 * (rh * satVapour(t)) ** 0.143;

function reynolds(t, p, wind, diameter) {
  return (Math.max(wind, MIN_WIND) * density(t, p) * diameter) / viscosity(t);
}

function solve(start, step) {
  let t = start;
  for (let i = 0; i < MAX_ITERATIONS; i += 1) {
    const next = step(t);
    if (!Number.isFinite(next)) return NaN;
    if (Math.abs(next - t) < TOLERANCE) return next;
    t = 0.9 * t + 0.1 * next;
  }
  return NaN;
}

function globeTemperature({ ta, rh, p, wind, solar, direct, cosZenith }) {
  const longwave = 0.5 * (skyEmissivity(ta, rh) + GROUND.emissivity) * ta ** 4;
  const beam = direct > 0 ? direct * (1 / (2 * cosZenith) - 1) : 0;
  const shortwave =
    (solar / (2 * SIGMA * GLOBE.emissivity)) * (1 - GLOBE.albedo) * (beam + 1 + GROUND.albedo);
  return solve(ta, (tg) => {
    const film = 0.5 * (tg + ta);
    const nusselt = 2 + 0.6 * Math.sqrt(reynolds(film, p, wind, GLOBE.diameter)) * PRANDTL ** 0.3333;
    const h = (nusselt * conductivity(film)) / GLOBE.diameter;
    return (longwave - (h / (SIGMA * GLOBE.emissivity)) * (tg - ta) + shortwave) ** 0.25;
  });
}

function naturalWetBulb({ ta, rh, p, wind, solar, direct, cosZenith }) {
  const ea = rh * satVapour(ta);
  const longwave = 0.5 * (skyEmissivity(ta, rh) + GROUND.emissivity) * ta ** 4;
  const ends = (0.25 * WICK.diameter) / WICK.length;
  const beam = direct > 0 ? direct * (Math.tan(Math.acos(cosZenith)) / Math.PI + ends) : 0;
  const shortwave = (1 - WICK.albedo) * solar * ((1 - direct) * (1 + ends) + beam + GROUND.albedo);
  return solve(ta - 5 * (1 - rh), (tw) => {
    const film = 0.5 * (tw + ta);
    const nusselt = 0.281 * reynolds(film, p, wind, WICK.diameter) ** 0.6 * PRANDTL ** 0.44;
    const h = (nusselt * conductivity(film)) / WICK.diameter;
    const radiation = SIGMA * WICK.emissivity * (longwave - tw ** 4) + shortwave;
    const ew = satVapour(tw);
    const schmidt = viscosity(film) / (density(film, p) * diffusivity(film, p));
    return (
      ta -
      ((latentHeat(film) / PSYCHRO) * (ew - ea)) / (p - ew) * (PRANDTL / schmidt) ** 0.56 +
      radiation / h
    );
  });
}

/** Cosine of the solar zenith angle for a UTC instant (NOAA low-accuracy formulae). */
export function cosSolarZenith(date, lat, lon) {
  const rad = Math.PI / 180;
  const days = date.getTime() / 86400000 - 10957.5; // since J2000
  const meanLon = (280.46 + 0.9856474 * days) % 360;
  const anomaly = ((357.528 + 0.9856003 * days) % 360) * rad;
  const eclLon = (meanLon + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * rad;
  const tilt = (23.439 - 4e-7 * days) * rad;
  const rightAsc = Math.atan2(Math.cos(tilt) * Math.sin(eclLon), Math.cos(eclLon));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(eclLon));
  const sidereal = ((18.697374558 + 24.06570982441908 * days) % 24) * 15 * rad;
  const hourAngle = sidereal + lon * rad - rightAsc;
  return (
    Math.sin(lat * rad) * Math.sin(declination) +
    Math.cos(lat * rad) * Math.cos(declination) * Math.cos(hourAngle)
  );
}

/** Wind at 2 m from a 10 m forecast (FAO-56 logarithmic profile). */
export const windAt2m = (wind10m) => (wind10m * 4.87) / Math.log(67.8 * 10 - 5.42);

/**
 * @param {{tempC:number, rh:number, windMs:number, solar:number, direct:number, pressure:number, cosZenith:number}} w
 *   rh in percent, windMs at 2 m, solar and direct (beam on the horizontal) in W/m2, pressure in hPa.
 * @param {{shade?:boolean}} [options]
 * @returns {{wbgt:number, globe:number, wetBulb:number}|null} null when an input is missing. Never a guess.
 */
export function outdoorWbgt(w, { shade = false } = {}) {
  const inputs = [w.tempC, w.rh, w.windMs, w.solar, w.direct, w.pressure, w.cosZenith];
  if (!inputs.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const sunUp = w.cosZenith > MIN_COS_ZENITH && w.solar > 0;
  const total = sunUp ? w.solar : 0;
  const beam = sunUp ? Math.min(Math.max(w.direct, 0), total) : 0;
  // Shade blocks the direct beam; diffuse light still arrives.
  const solar = shade ? total - beam : total;
  const direct = shade || solar === 0 ? 0 : Math.min(beam / solar, 0.9);
  const air = {
    ta: w.tempC + 273.15,
    rh: Math.min(Math.max(w.rh, 1), 100) / 100,
    p: w.pressure,
    wind: w.windMs,
    solar,
    direct,
    cosZenith: w.cosZenith,
  };
  const globe = globeTemperature(air) - 273.15;
  const wetBulb = naturalWetBulb(air) - 273.15;
  const wbgt = 0.7 * wetBulb + 0.2 * globe + 0.1 * w.tempC;
  return Number.isFinite(wbgt) ? { wbgt, globe, wetBulb } : null;
}
