import { useState } from 'react';
import { call, openIssue } from './api.js';

const NEEDED = 7;
const STAGE = { acclimatized: 'Used to heat', building: 'Nearly there', returning: 'Coming back', new: 'New to heat' };

function Person({ person }) {
  const days = Math.min(person.stage === 'acclimatized' ? NEEDED : person.exposureDay - 1, NEEDED);
  const recent = [...new Map(person.evidence.map((e) => [e.date, e])).values()].slice(-NEEDED);
  return (
    <li>
      <div className="person">
        <strong>{person.name}</strong>
        <span>{STAGE[person.stage]}</span>
      </div>
      <div className="days" role="img" aria-label={`${days} of ${NEEDED} days in the heat`}>
        {Array.from({ length: NEEDED }, (_, i) => <i key={i} className={i < days ? 'on' : ''} />)}
      </div>
      <p>{person.explanation}</p>
      {recent.length > 0 && (
        <details>
          <summary>Based on {person.evidence.length} finished {person.evidence.length === 1 ? 'job' : 'jobs'}</summary>
          <p className="keys">
            {recent.map((e) => (
              <button type="button" className="link" key={e.key} onClick={() => openIssue(e.key)}>{e.key}</button>
            ))}
          </p>
        </details>
      )}
    </li>
  );
}

function CrewEditor({ crew, onDone, onCancel }) {
  const [people, setPeople] = useState(crew.map(({ id, name, experienced }) => ({ id, name, experienced })));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const change = (id, patch) => setPeople(people.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('saveCrew', { crew: people });
      await onDone('Crew saved.');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <form className="editor" onSubmit={save}>
      {people.map((p) => (
        <fieldset key={p.id}>
          <input aria-label="Name" placeholder="Name" autoFocus={!p.name} value={p.name} maxLength={80} required onChange={(e) => change(p.id, { name: e.target.value })} />
          <label>
            <input type="checkbox" checked={p.experienced} onChange={(e) => change(p.id, { experienced: e.target.checked })} />
            Has done this kind of hot work before
          </label>
          <button type="button" className="link" onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>Remove</button>
        </fieldset>
      ))}
      <button type="button" onClick={() => setPeople([...people, { id: crypto.randomUUID(), name: '', experienced: false }])}>
        Add a person
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>Save crew</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function Crew({ crew, canSetUp, onChanged }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className="crew" aria-labelledby="crew-title">
      <header>
        <h2 id="crew-title">Crew</h2>
        {canSetUp && !editing && <button type="button" onClick={() => setEditing(true)}>Edit crew</button>}
      </header>
      {editing ? (
        <CrewEditor
          crew={crew}
          onCancel={() => setEditing(false)}
          onDone={async (message) => {
            await onChanged(message);
            setEditing(false);
          }}
        />
      ) : (
        <>
          <p className="hint">It takes seven days in the heat to get used to it. A week away undoes it.</p>
          {crew.length === 0 ? <p>Add the people who do the work. They do not need a Jira account.</p> : (
            <ul>{crew.map((p) => <Person key={p.id} person={p} />)}</ul>
          )}
        </>
      )}
    </section>
  );
}
