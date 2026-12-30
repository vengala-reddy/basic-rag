# Learning progress

State for the `serverless-sb` skill. Run `/serverless-sb` to resume. No secrets or account IDs here.

- **Next step:** A1
- **Last session:** 2026-12-30 (Phase A started at commit `996cf9a`, tooling-only; `npm test` 34/34 pass)
- **Resume note:** A1 in progress. `infra/iam/bedrock-invoke.json` created (placeholder kept). First converse attempt failed on shell quoting (single quotes in cmd.exe); use double quotes. Waiting for the call output.
- **Cloud account approved for AI steps:** not yet. Proposed: personal account, profile `basic-rag`. Do not use the `DEV-*` or `Devops` profiles.

## Original build steps

| Step | Topic | Status | Evidence (2026-12-29) |
|---|---|---|---|
| 1 | Prerequisites, monorepo | done | Git repo with three modules |
| 2 | Service bootstrap, compose | code present | Not built or run in this review |
| 3 | Domain, Flyway, JPA, REST | code present | `sealed`, `@EntityGraph`, `@Version` found. JPA entities sit under `domain` (see G3) |
| 4 | Security, circuit breaker, cache | code present | Not run |
| 5 | Kafka outbox, idempotency, DLT | code present | Not run |
| 6 | Tests, JaCoCo, Sonar, Prometheus | **gap** | No Java tests; no JaCoCo, Sonar or Prometheus registry in `pom.xml` |
| 7 | Docker, Kubernetes | **not started** | No Dockerfile or manifests |
| 8 | Serverless fan-out engine | done locally | `npm test`: 34/34 pass. Deploy not re-checked |

Extra already built: banking MCP server with `get-account` and `list-payments`. `frontend/` is still the Angular starter.

## Roadmap status

`todo` / `in progress` / `done (date, evidence)`

| Phase | Steps |
|---|---|
| G | G1 todo, G2 todo, G3 todo, G4 todo (all deferred 2026-12-30) |
| A | A1 in progress,  A2 todo, A3 todo, A4 todo, A5 todo, A6 todo, A7 todo, A8 todo, A9 todo |
| R | R1 todo, R2 todo, R3 todo, R4 todo, R5 todo, R6 todo, R7 todo |
| C | C1 todo, C2 todo, C3 todo, C4 todo, C5 todo, C6 todo |
| P | P1 todo, P2 todo, P3 todo, P4 todo, P5 todo |

## Eval scores

| Date | Step | Setup | Metric | Value |
|---|---|---|---|---|

## Decisions

- 2026-12-30: Phase G deferred by choice, not done. Revisit G1 before A5 (and before P1 changes payment writes).
- 2026-12-30: A1 model is `us.amazon.nova-micro-v1:0` in `us-east-1` ($0.035 in / $0.14 out per 1M tokens, price list published 2026-12-29).
- 2026-12-30: Budget is alert-only. Bedrock blocking needs an AWS Organizations management account.

## Session log

- 2026-12-29: skill rewritten to be resumable; AI roadmap added.
- 2026-12-30: jumped to Phase A; A1 presented.
