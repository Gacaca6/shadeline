export const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
export const longDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
export const workTime = (hours) => (hours === 1 ? '1 hour' : `${hours} hours`);

export const WORKLOADS = [
  ['light', 'Light: inspecting, driving, light hand work'],
  ['moderate', 'Moderate: lifting, pushing, steady walking'],
  ['heavy', 'Heavy: digging, carrying, shovelling'],
  ['very_heavy', 'Very heavy: fast intense digging or carrying'],
];
export const CLOTHING = [
  ['normal', 'Normal work clothes'],
  ['sms_coverall', 'SMS disposable coverall'],
  ['polyolefin_coverall', 'Polyolefin coverall'],
  ['double_layer', 'Double-layer clothing'],
  ['vapor_barrier', 'Vapour-barrier suit'],
];
