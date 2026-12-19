import { useState } from 'react';
import { call } from './api.js';
import { CLOTHING, clock, WORKLOADS } from './format.js';
import { JobCard } from './JobCard.jsx';
import { Disclaimer, Source } from './Page.jsx';

const START_HOURS = Array.from({ length: 15 }, (_, i) => i + 5);

function JobForm({ issue, crew, onSaved, onCancel }) {
  const heat = issue.heat ?? {};
  const [form, setForm] = useState({
    date: issue.date ?? '',
    start: heat.start ?? 8,
    duration: heat.duration ?? 2,
    workload: heat.workload ?? 'moderate',
    clothing: heat.clothing ?? 'normal',
    shaded: heat.shaded ?? false,
    personId: heat.personId ?? '',
    partnerId: heat.partnerId ?? null,
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({ id: name, value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('saveJob', { ...form, start: Number(form.start), duration: Number(form.duration) });
      await onSaved('Job saved.');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  const choices = (list) => list.map(([value, label]) => <option key={value} value={value}>{label}</option>);

  return (
    <form className="job-form" onSubmit={save}>
      <div><label htmlFor="personId">Who does it</label>
        <select {...bind('personId')} required>
          <option value="">Choose a person</option>
          {crew.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></div>
      <div><label htmlFor="date">Day</label><input type="date" required {...bind('date')} /></div>
      <div><label htmlFor="start">Start</label><select {...bind('start')}>{START_HOURS.map((h) => <option key={h} value={h}>{clock(h)}</option>)}</select></div>
      <div><label htmlFor="duration">Hours of work</label><input type="number" min="0.5" max="12" step="0.5" required {...bind('duration')} /></div>
      <div><label htmlFor="workload">How hard</label><select {...bind('workload')}>{choices(WORKLOADS)}</select></div>
      <div><label htmlFor="clothing">Clothing</label><select {...bind('clothing')}>{choices(CLOTHING)}</select></div>
      <label className="check"><input type="checkbox" checked={form.shaded} onChange={(e) => setForm({ ...form, shaded: e.target.checked })} />The work is in shade</label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Check this job'}</button>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export function Panel({ data, reload }) {
  const [editing, setEditing] = useState(false);
  const { issue, job, crew, access } = data;
  if (!data.ready) return <p className="panel">This project has no site yet. Open Shadeline in the project to set it up.</p>;
  if (issue.done) return <p className="panel">This job is finished. It counts towards the crew's time in the heat.</p>;
  if (crew.length === 0) return <p className="panel">Add the crew on the project's Shadeline page first.</p>;

  const saved = async (message) => {
    await reload(message);
    setEditing(false);
  };
  const asking = editing || !job;
  if (asking && !access.canChange) return <p className="panel">This job has not been checked for heat yet.</p>;
  return (
    <main className="panel">
      {asking ? (
        <JobForm issue={issue} crew={crew} onSaved={saved} onCancel={job ? () => setEditing(false) : null} />
      ) : (
        <>
          <JobCard job={job} heading={false} canChange={access.canChange} onChanged={saved} />
          {access.canChange && <button type="button" onClick={() => setEditing(true)}>Edit job details</button>}
        </>
      )}
      <Source source={data.source} />
      <Disclaimer />
    </main>
  );
}
