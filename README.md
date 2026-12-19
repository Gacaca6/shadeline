# Shadeline

Shadeline plans hot outdoor work in Jira around the people doing it.

The same job at the same hour can be safe for one person and dangerous for another. Almost half of heat deaths happen on a worker's first day, or first day back after a long absence ([OSHA](https://www.osha.gov/heat-exposure/protecting-new-workers)). A weather app cannot see that risk. Jira can, because finished jobs show who has been working in the heat.

[Watch the two-minute film](https://youtu.be/zzKhxHAIMIA).

## What it does

- **Reads readiness from finished work.** Seven days in the heat make a person used to it. More than a week away undoes it.
- **Checks each job against that person's limit,** hour by hour, using 31 forecast runs.
- **Offers safer plans:** start earlier, change the day, change the person, or hand over partway. One click updates Jira.
- **Moves the jobs that wait for it,** using Jira's "blocks" links.
- **Stops an unsafe job from being started,** with an optional workflow check.
- **Warns the day before** with a comment on each unsafe job.
- **Works in Rovo and in outside AI apps** through the same four tools.

## Try it in five minutes

You need a Jira site where you are an administrator.

1. Open the [Shadeline install link](https://developer.atlassian.com/console/install/adc75635-914e-4ec3-a6a8-fd7bad9d3079?signature=AYABePt5HWG%2F771WJ6UGImgk5moAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdZRwn1xBV9D%2BEsQ7VQdJlAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJN3RU4Gr8%2FZV25mugIBEIA7DzAZhMhPx4xXCdTJQM9ylPQJIY%2BsVdFusofC2Jk7dT5fJBBiDWZgKla%2FoCf110gPeXXIRmH%2BW7pa9OwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEJoFHgcrQL44Ht1O06pNpUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMqsIP9tOKOCgnTPk3AgEQgDvvodPQsoibc2J1CQn4diKYjMgu5kL4tT7fineYLA928w7%2Fb66ZWGClhdZ9XNbIDiXxxbHRRwGMiE9bmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXA%2FiMfbm14HqRctalLoF7oAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwpVMGvulJCIQqRKhMCARCAOxcIW8ubs55tMWktWVcD5tc7W8IsOv1%2F%2BaQVk99s66u8QU9Wr5%2BPR9JbtPKPxgy8NLMJTg5CIc7ZymB6AgAAAAAMAAAQAAAAAAAAAAAAAAAAAIHHmFGXpnTJBfPWV2jCj33%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJI79TVX46O893ZET0XUwU5%2FO9V3%2FzCYMEM8DKbmzYP4JP8ak5QGOo6wU%2FRnr1itZ7uldB24heWtJMQdDFSa%2BgWNUs%3D&product=jira), choose your Jira site and approve.
2. Open the starter project Jira gave you, or any new or empty project (Jira may call it a space). Then open **Shadeline** at the bottom of the **More** list in the tab bar.
3. Choose **Load the sample**. It adds four made-up people and about 35 labelled work items, with a recorded forecast for Singapore. It takes about 30 seconds. If Jira interrupts it, choose **Load the sample** again and it carries on.
4. Look at **Dig trench for water main**. Sam is new to the heat, so the plan is unsafe. Choose the option that gives the job to Mei.
5. Open that work item. The comment says what changed and why.

### With real weather

Use another empty project. Search for your town under **Use your own site**, add a person with **Edit crew**, then open any work item and fill in its **Shadeline** section.

### With Rovo

Open Rovo chat, choose the **Shadeline Heat Safety** agent, and ask: "Which jobs in HAR are unsafe in the heat?" Use your own project key. It asks before it changes anything.

### From an outside AI app (MCP)

1. In Atlassian Administration, open your site, then **Connected apps > Shadeline > View app details**. Under **Tools**, choose **Enable tools**.
2. Add this address to your AI app: `https://mcp.atlassian.com/forge/adc75635-914e-4ec3-a6a8-fd7bad9d3079`
3. Approve the Atlassian sign-in, then ask it to check one of your jobs.

If you write your own client, request `read:me`, `read:account` and `offline_access` as well as the Jira permissions. Without them, Atlassian shows an error after you approve.

### Workflow check

In the project's workflow, open the transition that starts work, add a validator, and choose **Shadeline heat check**. It holds back only jobs known to be unsafe. If the forecast cannot be read, work can still start.

## How it was checked

| Claim | Evidence |
|---|---|
| The heat calculation is right | Within 0.016 °C of ECMWF's thermofeel library across 20,000 cases. A smaller set runs with every test |
| The rules behave as described | 67 automated tests: `npm test` |
| It works in real Jira | Sample, live forecast, plan changes, waiting jobs, workflow check, daily warning, Rovo agent and all four MCP tools were tried on a real site. The install link was also tried from a second account on a brand new site, and the app was tried by a user without admin rights |

## Limits

- It is planning help. It does not replace checks on site or medical advice.
- The limits are for healthy workers who drink enough water (NIOSH 2016-106).
- It only knows about heat exposure that is recorded as finished jobs in the project.
- A forecast is for an area. A street or a roof can be hotter.

## Run the code

```
npm install
npm test
npm run build
```

Deploy with `npm run forge -- deploy`. The calculations are in `src/core`, with no Jira or network code. `src/adapters` talks to Jira and the weather service.

## Sources and licence

See [NOTICE.md](NOTICE.md) for the heat model, safety limits and weather data, and [PRIVACY.md](PRIVACY.md) for what is stored. The code is under the [MIT licence](LICENSE). Claude helped to write it.
