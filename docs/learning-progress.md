# Learning progress

State for the `serverless-sb` skill. Run `/serverless-sb` to resume. No secrets or account IDs here.

- **Next step:** G1
- **Last session:** 2026-12-29 (skill rewritten; baseline reviewed at commit `7e6f7d8`)
- **Resume note:** none
- **Cloud account approved for AI steps:** not yet decided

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
| G | G1 todo, G2 todo, G3 todo, G4 todo |
| A | A1 todo, A2 todo, A3 todo, A4 todo, A5 todo, A6 todo, A7 todo, A8 todo, A9 todo |
| R | R1 todo, R2 todo, R3 todo, R4 todo, R5 todo, R6 todo, R7 todo |
| C | C1 todo, C2 todo, C3 todo, C4 todo, C5 todo, C6 todo |
| P | P1 todo, P2 todo, P3 todo, P4 todo, P5 todo |

## Eval scores

| Date | Step | Setup | Metric | Value |
|---|---|---|---|---|

## Decisions

## Session log

- 2026-12-29: skill rewritten to be resumable; AI roadmap added.
