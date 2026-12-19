const DAY_MS = 86400000;
export const addDays = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Date and hour on the site's own clock. */
export function siteNow(epochMs, utcOffsetSeconds) {
  const local = new Date(epochMs + utcOffsetSeconds * 1000).toISOString();
  return { date: local.slice(0, 10), hour: Number(local.slice(11, 13)) };
}

export const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
export const longDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
