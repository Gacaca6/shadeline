import { view } from '@forge/bridge';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { call } from './api.js';
import { Page } from './Page.jsx';
import { Panel } from './Panel.jsx';
import './styles.css';

function App({ inIssue }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const reload = useCallback(
    async (message = '') => {
      setError(null);
      try {
        setData(await call(inIssue ? 'job' : 'board'));
        setNotice(message);
      } catch (e) {
        setError(e.message);
      }
    },
    [inIssue],
  );
  useEffect(() => { reload(); }, [reload]);

  if (error) {
    return (
      <div className="fault" role="alert">
        <p>{error}</p>
        <button type="button" onClick={() => reload()}>Try again</button>
      </div>
    );
  }
  if (!data) return <p className="loading" role="status">Checking the forecast…</p>;
  const View = inIssue ? Panel : Page;
  return (
    <>
      <p className="notice" role="status">{notice}</p>
      <View data={data} reload={reload} />
    </>
  );
}

await view.theme.enable();
const { extension } = await view.getContext();
createRoot(document.getElementById('root')).render(<App inIssue={extension.type === 'jira:issueContext'} />);
