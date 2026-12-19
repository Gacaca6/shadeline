import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planningHours, wbgtByDay } from '../src/core/forecast.js';
import { cosSolarZenith, outdoorWbgt } from '../src/core/wbgt.js';

const weather = { tempC: 35, rh: 45, windMs: 2, solar: 900, direct: 700, pressure: 1010, cosZenith: 0.9 };

test('sun, heat and humidity raise WBGT; wind and shade lower it', () => {
  const base = outdoorWbgt(weather).wbgt;
  const at = (over, options) => outdoorWbgt({ ...weather, ...over }, options).wbgt;
  assert.ok(at({ tempC: 38 }) > base);
  assert.ok(at({ rh: 60 }) > base);
  assert.ok(at({ solar: 400, direct: 200 }) < base);
  assert.ok(at({ windMs: 5 }) < base);
  assert.ok(at({}, { shade: true }) < base);
});

test('missing weather gives null', () => {
  for (const key of Object.keys(weather)) {
    assert.equal(outdoorWbgt({ ...weather, [key]: undefined }), null);
    assert.equal(outdoorWbgt({ ...weather, [key]: null }), null);
  }
});

test('the sun is overhead at noon on the equator at the equinox and down at midnight', () => {
  assert.ok(cosSolarZenith(new Date('2026-03-20T12:07:00Z'), 0, 0) > 0.999);
  assert.ok(cosSolarZenith(new Date('2026-03-20T00:07:00Z'), 0, 0) < -0.999);
});

const response = (members, hours = 24) => {
  const time = Array.from({ length: hours }, (_, i) => `2026-07-01T${String(i).padStart(2, '0')}:00`);
  const hourly = { time };
  members.forEach((temp, m) => {
    const s = m === 0 ? '' : `_member${String(m).padStart(2, '0')}`;
    const fill = (v) => time.map(() => v);
    Object.assign(hourly, {
      [`temperature_2m${s}`]: fill(temp), [`relative_humidity_2m${s}`]: fill(50),
      [`wind_speed_10m${s}`]: fill(3), [`shortwave_radiation${s}`]: fill(0),
      [`direct_radiation${s}`]: fill(0), [`surface_pressure${s}`]: fill(1010),
    });
  });
  return { latitude: 24, longitude: 55, utc_offset_seconds: 14400, hourly };
};

test('each forecast member becomes one run', () => {
  const [d] = wbgtByDay(response([20, 25, 30]));
  assert.deepEqual([d.date, d.runs.length, d.runs[0].length], ['2026-07-01', 3, 23]);
});

test('planning uses the hot side of the runs', () => {
  const temps = Array.from({ length: 10 }, (_, i) => 20 + i);
  const [d] = wbgtByDay(response(temps));
  const noon = d.runs.map((r) => r.find((h) => h.hour === 12).sun).sort((a, b) => a - b);
  assert.equal(planningHours(d.runs).find((h) => h.hour === 12).sun, noon[7]);
});

test('an hour missing from one run is dropped', () => {
  const r = response([20, 25]);
  r.hourly.temperature_2m_member01[12] = null;
  const hours = planningHours(wbgtByDay(r)[0].runs).map((h) => h.hour);
  assert.ok(!hours.includes(12) && !hours.includes(11) && hours.includes(13));
});

test('WBGT agrees with the ECMWF thermofeel library to a tenth of a degree', async () => {
  const { default: reference } = await import('./reference-wbgt.json', { with: { type: 'json' } });
  assert.ok(reference.cases.length >= 30);
  for (const { weather: w, wbgt } of reference.cases) {
    assert.ok(Math.abs(outdoorWbgt(w).wbgt - wbgt) < 0.1, JSON.stringify(w));
  }
});
