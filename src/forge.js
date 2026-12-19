// Connects the service to Forge.
import forgeApi, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createJira } from './adapters/jira.js';
import { createWeather } from './adapters/weather.js';
import { defaultExport } from './interop.js';
import sample from './sample/singapore.json' with { type: 'json' };
import { createService } from './service.js';

const api = defaultExport(forgeApi);
const store = { get: (key) => kvs.get(key), set: (key, value) => kvs.set(key, value) };
const weather = createWeather({ fetch: (url) => api.fetch(url), cache: store, sample });
const serviceAs = (who) =>
  createService({
    jira: createJira({ request: (path, options) => who().requestJira(path, options), route }),
    weather,
    store,
  });

/** Everything a person or agent does runs with that person's own Jira permissions. */
export const asUser = serviceAs(() => api.asUser());
/** Only the daily check runs as the app. */
export const asApp = serviceAs(() => api.asApp());
