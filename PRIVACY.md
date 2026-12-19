# Privacy

Shadeline runs on Atlassian Forge. It has no server or analytics of its own.

| What | Where it is kept |
|---|---|
| Project settings: the site's name and coordinates, crew names, whether each person has done hot work before | Forge storage, hosted by Atlassian |
| Heat details of a job: start, hours, how hard the work is, clothing, shade, who does it | On the Jira work item |
| Recent forecasts | Forge storage, hosted by Atlassian |
| Which daily warnings were already sent: work item key, day, start and person | Forge storage, hosted by Atlassian |
| Plan changes and warnings | Comments on the Jira work item |

**What leaves Atlassian:** the site's coordinates and the text typed in the place search go to [Open-Meteo](https://open-meteo.com/en/terms), the weather service. Names, jobs and other Jira content are never sent to it.

**If an administrator turns on outside AI access,** the AI app a person connects can read the plan, names and readiness for projects that person can open. It can also apply a safer plan where that person may edit. It is off until an administrator turns it on.

**No link to Atlassian accounts:** crew members are names typed by an administrator. Shadeline does not store Atlassian account IDs.

**Logs:** Shadeline writes error messages and counts to Atlassian's app logs, to help fix problems. It does not write crew names or job details on purpose. An administrator can turn off log sharing in Atlassian Administration.

**Not health data:** readiness is worked out only from finished jobs, weather and the "has done this before" box. Do not enter medical details.

**Remove it:** remove people with **Edit crew**. Comments stay in Jira until someone deletes them.

**Questions:** [open an issue](https://github.com/Gacaca6/shadeline/issues). Issues are public, so leave out private details.
