import { useState } from 'react';
import { call, openIssue } from './api.js';
import { DayStrip, HourTable } from './DayStrip.jsx';
import { clock, workTime } from './format.js';

const VERDICTS = {
  stop: ['Change the plan', 'M6 1h4l5 5v4l-5 5H6l-5-5V6z'],
  rest: ['Rest needed', 'M4 2h3v12H4zM9 2h3v12H9z'],
  clear: ['Good to go', 'M2 8.5 6 12.5 14 4l-1.6-1.5L6 9.4 3.5 7z'],
  unknown: ['Cannot check', 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm1 11H7v-2h2zm0-3.5H7V4h2z'],
};

export function Verdict({ value }) {
  const [label, path] = VERDICTS[value];
  return (
    <span className={`verdict ${value}`}>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d={path} /></svg>
      {label}
    </span>
  );
}

export function JobCard({ job, canChange, onChanged, heading = true }) {
  const [looking, setLooking] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const sameDay = (o) => o && o.date === job.date && o.person.id === job.person?.id;
  const shown = [looking, job.options[0]].find(sameDay) ?? null;

  async function apply(option) {
    setBusy(option.id);
    setError(null);
    try {
      const { changed } = await call('applyOption', { issueKey: job.key, optionId: option.id });
      await onChanged(`${job.key} changed. ${changed}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className={`job ${job.verdict}`}>
      <header>
        {heading && (
          <h3>
            <button type="button" className="link" onClick={() => openIssue(job.key)}>{job.key}</button> {job.summary}
          </h3>
        )}
        <Verdict value={job.verdict} />
      </header>
      <p className="facts">
        {job.person?.name ?? 'Nobody yet'}
        {job.partner && ` with ${job.partner.name}`} · {clock(job.start)} · {workTime(job.duration)} of {job.workload.replace('_', ' ')} work
        {job.shaded && ' in shade'}
      </p>
      <p className="why">{job.explanation}</p>
      <DayStrip job={job} suggestion={shown} />
      {job.options.length > 0 && (
        <ul className="options">
          {job.options.map((o) => (
            <li key={o.id} onPointerEnter={() => setLooking(o)} onFocus={() => setLooking(o)}>
              <span>{o.text}</span>
              {canChange && (
                <button type="button" disabled={busy !== null} onClick={() => apply(o)}>
                  {busy === o.id ? 'Changing…' : 'Use this plan'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {job.verdict === 'stop' && job.options.length === 0 && (
        <p className="none">No safe time or person was found in the forecast. Talk to the crew lead before anyone starts.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <footer>
        <HourTable job={job} />
        {job.runs && <span>Safe in {job.runs.safe} of {job.runs.total} forecast runs</span>}
      </footer>
    </article>
  );
}
