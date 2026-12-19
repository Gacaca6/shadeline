// A small crew with a believable three weeks behind them. All names and jobs are made up.
import { addDays } from '../dates.js';

export const SAMPLE_LABEL = 'shadeline-sample';

export const sampleCrew = [
  { id: 'sample-mei', name: 'Mei Tan', experienced: true },
  { id: 'sample-arjun', name: 'Arjun Nair', experienced: true },
  { id: 'sample-lucia', name: 'Lucía Ortega', experienced: true },
  { id: 'sample-sam', name: 'Sam Okafor', experienced: false },
];

const work = (summary, offset, start, duration, workload, personId, more = {}) => ({
  summary, offset, start, duration, workload, personId, clothing: 'normal', shaded: false, ...more,
});

export function sampleJobs(today) {
  const past = [];
  for (let back = 12; back >= 1; back -= 1) {
    if (back % 7 !== 3) past.push(work('Replace roadside cable ducts', -back, 8, 4, 'moderate', 'sample-mei'));
    if (back % 7 !== 4 && back > 1) past.push(work('Clear storm drains', -back, 9, 3, 'moderate', 'sample-arjun'));
  }
  // Lucía knows the work but has been away for more than a week.
  for (let back = 21; back >= 14; back -= 1) past.push(work('Repaint bridge rails', -back, 9, 3, 'light', 'sample-lucia'));

  const open = [
    // The first two stay first: they are linked in Jira and must be created in one batch.
    work('Read water meters on Hill Street', 2, 8, 3, 'light', 'sample-sam'),
    work('Swap faulty meters on Hill Street', 2, 14, 2, 'light', 'sample-mei', { waitsForPrevious: true }),
    work('Dig trench for water main', 1, 9, 3, 'heavy', 'sample-sam'),
    work('Inspect solar panels on depot roof', 1, 12, 3, 'light', 'sample-lucia'),
    work('Replace roadside cable ducts', 1, 14, 2, 'moderate', 'sample-mei'),
    work('Lay paving at bus stop 14', 2, 11, 4, 'moderate', 'sample-arjun'),
    work('Clear storm drains', 3, 8, 2, 'moderate', 'sample-lucia'),
    work('Check pump house meters', 3, 7, 2, 'light', 'sample-sam', { shaded: true }),
  ];
  const dated = (done) => (j) => ({ ...j, done, date: addDays(today, j.offset) });
  return [...open.map(dated(false)), ...past.map(dated(true))];
}
