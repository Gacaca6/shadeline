import { useState } from 'react';
import { Crew } from './Crew.jsx';
import { JobCard } from './JobCard.jsx';
import { longDate } from './format.js';
import { Setup, SiteForm } from './Setup.jsx';

const ORDER = { stop: 0, unknown: 1, rest: 2, clear: 3 };
const headline = (n) => (n === 0 ? 'Every checked job can go ahead' : n === 1 ? '1 job needs a new plan' : `${n} jobs need a new plan`);

export function Source({ source }) {
  return source.sample ? (
    <p className="source sample">Sample forecast for {source.place}, recorded 19 December 2026. Names and jobs are made up.</p>
  ) : (
    <p className="source">
      Forecast for {source.place} from <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0), checked{' '}
      {new Date(source.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
    </p>
  );
}

export function Page({ data, reload }) {
  const [movingSite, setMovingSite] = useState(false);
  if (!data.ready) return <Setup access={data.access} onChanged={reload} />;

  const dates = [...new Set(data.jobs.map((j) => j.date))];
  const changed = async (message) => {
    await reload(message);
    setMovingSite(false);
  };
  return (
    <main className="page">
      <header className="top">
        <div>
          <h1>{headline(data.toChange)}</h1>
          <Source source={data.source} />
        </div>
        {data.access.canSetUp && !data.source.sample && !movingSite && (
          <button type="button" onClick={() => setMovingSite(true)}>Change site</button>
        )}
      </header>
      {movingSite && <SiteForm onChanged={changed} onCancel={() => setMovingSite(false)} />}
      <div className="columns">
        <div className="jobs">
          <Legend />
          {dates.length === 0 && (
            <p className="empty">No jobs planned yet. Open a work item and fill in its Shadeline panel to check it.</p>
          )}
          {dates.map((date) => (
            <section key={date}>
              <h2>{longDate(date)}</h2>
              {data.jobs
                .filter((j) => j.date === date)
                .sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || a.start - b.start)
                .map((j) => <JobCard key={j.key} job={j} canChange={data.access.canChange} onChanged={changed} />)}
            </section>
          ))}
        </div>
        <Crew crew={data.crew} canSetUp={data.access.canSetUp} onChanged={changed} />
      </div>
      <Disclaimer />
    </main>
  );
}

export function Legend() {
  return (
    <p className="legend">
      Work allowed each hour:
      {[60, 45, 30, 15, 0].map((m) => (
        <span key={m}><i className={`cell m${m}`} aria-hidden="true" />{m === 60 ? 'all 60 min' : m === 0 ? 'none' : `${m} min`}</span>
      ))}
    </p>
  );
}

export const Disclaimer = () => (
  <p className="disclaimer">
    Limits: NIOSH 2016-106, for healthy workers who drink enough water. Planning help only. It does not
    replace checks on site or medical advice. If someone feels ill in the heat, get emergency help.
  </p>
);
