import { useState } from 'react';
import { clock } from './format.js';

const step = (allowed) => `m${allowed}`;

/**
 * One day, one cell an hour: the minutes of this work this person may do in that hour.
 * The outline is the plan. The dashed outline is the suggestion being looked at.
 */
export function DayStrip({ job, suggestion }) {
  const [active, setActive] = useState(null);
  const { track } = job;
  if (track.length === 0) return null;
  const first = track[0].hour;
  const span = (from, to) => ({ gridColumn: `${from - first + 1} / ${Math.max(from + 1, to) - first + 1}` });
  const plannedEnd = job.finishHour ?? Math.min(job.start + Math.ceil(job.duration), first + track.length);
  const hour = track.find((h) => h.hour === active);

  return (
    <div className="strip-wrap" onPointerLeave={() => setActive(null)}>
      <div
        className="strip"
        style={{ gridTemplateColumns: `repeat(${track.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Work allowed for ${job.trackName} each hour. Planned from ${clock(job.start)} to ${clock(plannedEnd)}. Full figures are under Hour by hour.`}
      >
        {track.map((h, i) => (
          <span
            key={h.hour}
            className={`cell ${step(h.allowed)}`}
            style={{ gridColumn: i + 1 }}
            onPointerEnter={() => setActive(h.hour)}
          >
            {h.allowed}
          </span>
        ))}
        <span className="planned" style={span(job.start, plannedEnd)} />
        {suggestion && <span className="suggested" style={span(suggestion.start, suggestion.finishHour)} />}
        {track.map((h, i) => (
          <span key={h.hour} className="tick" style={{ gridColumn: i + 1 }}>
            {h.hour % 3 === 0 ? clock(h.hour) : ''}
          </span>
        ))}
      </div>
      <p className="readout" aria-live="off">
        {hour
          ? `${clock(hour.hour)}: ${hour.wbgt.toFixed(1)} °C WBGT, limit ${hour.limit.toFixed(1)} °C. ${hour.allowed === 0 ? 'No work.' : hour.allowed === 60 ? 'No extra rest.' : `${hour.allowed} minutes of work, ${60 - hour.allowed} of rest in shade.`}`
          : `Minutes an hour ${job.trackName} can do this work. Outline: planned${suggestion ? '. Dashed: suggested' : ''}.`}
      </p>
    </div>
  );
}

export function HourTable({ job }) {
  if (job.track.length === 0) return null;
  return (
    <details className="hours">
      <summary>Hour by hour</summary>
      <table>
        <thead>
          <tr><th>Hour</th><th>Heat (WBGT)</th><th>Limit</th><th>Work</th><th>Rest</th></tr>
        </thead>
        <tbody>
          {job.track.map((h) => (
            <tr key={h.hour}>
              <td>{clock(h.hour)}</td>
              <td>{h.wbgt.toFixed(1)} °C</td>
              <td>{h.limit.toFixed(1)} °C</td>
              <td>{h.allowed} min</td>
              <td>{60 - h.allowed} min</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
