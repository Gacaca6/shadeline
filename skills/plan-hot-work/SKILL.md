---
name: plan-hot-work
description: Plan outdoor and hot work in Jira around heat and the people doing it. Use when someone asks which jobs are too hot, whether a person can safely do a job, who is ready for work in the heat, or how to change a job because of heat.
allowed-tools: get-heat-plan check-job-heat get-crew-readiness change-job-plan
---

# Plan hot work

Shadeline compares the heat forecast with each person's own limit. Someone new to the heat has a
lower limit and a short daily share, so one job can be fine for one person and unsafe for another.

## Choose a tool

- A project or a week: `get-heat-plan` with the project key.
- One job: `check-job-heat` with the work item key.
- Who can work in the heat, or why someone is limited: `get-crew-readiness` with the project key.
- A change the user has agreed to: `change-job-plan` with the work item key and an `optionId`.

## Read the verdict

- `clear`: can be done without extra rest.
- `rest`: can be done with the rest given in `why`. Always say the rest is needed.
- `stop`: not safe as planned. Give the reason and the safer options.
- `unknown`: cannot be checked. Never describe it as safe.

## Change a plan

1. Call `check-job-heat` first.
2. Show the safer options in plain words and ask which one to use.
3. Call `change-job-plan` only after the user picks one. Use the exact `optionId` from step 1.
4. If the tool says the plan has changed, go back to step 1.
5. Never invent a time, a person or an option. If there are no options, say so and suggest talking
   to the crew lead.

## Say it correctly

- Quote numbers exactly as the tools give them.
- If `forecast` says it is a sample, tell the user it is not live weather.
- This is planning help based on limits for healthy workers. It is not medical advice and does not
  replace checks on site. If someone feels ill in the heat, tell the user to get emergency help now.
