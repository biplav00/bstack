---
name: perf-tests
user-invocable: false
description: Write, run, or read performance and load tests with whatever tool the project uses (response times, throughput, load, stress, spike and soak tests, slow endpoints or pages). Use when the user asks if something is fast enough or holds up under traffic.
---

# perf-tests

Before you start: for a new feature with no approved case table, use `test-cases` first. Before you say the tests are done, run `review-tests` (not needed for a small change to one existing test). These are the gates from `biplav-mode`.

## Before you write

1. Find the tool: `.bstack/conventions.md`, then the dependencies and config files. A new project with none: ask with `AskUserQuestion`. Use that tool's own API.
2. Agree on the target numbers with `AskUserQuestion`: expected load, response time (p95 and p99), and error rate. Without a target, report measurements only. Do not say pass or fail.
3. Agree on the environment. Never put load on production or a shared system, or on a third party's service, without the owner's clear approval.

## Pick the test

| Test | Question it answers |
|---|---|
| Smoke (a few users) | Does the script work? Run this first |
| Load (expected traffic) | Does it meet the targets? |
| Stress (ramp up) | Where does it break, and does it recover? |
| Spike (sudden jump) | Does it survive a burst? |
| Soak (hours) | Does it slow down or leak over time? |

## Write and run

- Ramp up and down. Add think time between user steps.
- Use varied test data, so a cache does not hide the real cost.
- Check responses. A fast error is not a pass.
- Put the targets in the script as thresholds, so the run fails by itself.
- Clean up the data the load made.

## Report

Load applied, duration, environment, p50, p95, p99, throughput, error rate, and each target with pass or fail. Run it twice: if the numbers differ a lot, say the result is not stable. Name the limits (smaller environment, mocked services).
