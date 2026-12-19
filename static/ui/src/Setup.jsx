import { useState } from 'react';
import { call } from './api.js';

export function SiteForm({ onChanged, onCancel }) {
  const [name, setName] = useState('');
  const [places, setPlaces] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function run(task) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const search = (event) => {
    event.preventDefault();
    run(async () => setPlaces(await call('findPlaces', { name })));
  };
  const choose = (place) =>
    run(async () => {
      await call('saveSite', place);
      await onChanged(`Site set to ${place.name}.`);
    });

  return (
    <div className="site-form">
      <form onSubmit={search}>
        <label htmlFor="place">Where is the work?</label>
        <div className="row">
          <input id="place" value={name} required minLength={2} placeholder="Town or city" onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="primary" disabled={busy}>Search</button>
          {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
      {places?.length === 0 && <p>No place found with that name. Try the nearest town.</p>}
      {places?.length > 0 && (
        <ul className="places">
          {places.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <button type="button" disabled={busy} onClick={() => choose(p)}>{p.name}</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function Setup({ access, onChanged }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  async function loadSample() {
    setError(null);
    try {
      let step = { created: 0, total: 0, finished: false };
      setProgress(step);
      while (!step.finished) {
        step = await call('loadSample', { from: step.created });
        setProgress(step);
      }
      await onChanged('Sample loaded.');
    } catch (e) {
      setError(e.message);
      setProgress(null);
    }
  }

  return (
    <main className="setup">
      <h1>Plan hot work around the people doing it</h1>
      <p className="lead">
        The same hour can be fine for one person and dangerous for another. Shadeline reads finished
        jobs in this project to see who is used to the heat, checks the forecast, and shows which
        jobs to change.
      </p>
      {!access.canSetUp ? <p>A project or Jira administrator needs to choose the site first.</p> : (
        <div className="choices">
          <section>
            <h2>Try it with a sample crew</h2>
            <p>Adds four made-up people and about 35 labelled work items, with a recorded forecast. Use a new or empty project.</p>
            <button type="button" className="primary" onClick={loadSample} disabled={progress !== null}>
              {progress === null ? 'Load the sample' : progress.total ? `Adding ${progress.created} of ${progress.total}…` : 'Starting…'}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
          </section>
          <section>
            <h2>Use your own site</h2>
            <SiteForm onChanged={onChanged} />
          </section>
        </div>
      )}
    </main>
  );
}
