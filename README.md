# basic-rag –Payment Engine

| Module | Stack |
|---|---|
| `frontend/` | Angular |
| `banking-core-service/` | Java 27, Spring Boot 4, PostgreSQL, Redis, Kafka |
| `serverless-fanout-engine/` | Serverless Framework v4, AWS Lambda (Node.js), API Gateway REST API + JWT Lambda authorizer, EventBridge Scheduler, S3, SQS + DLQ, DynamoDB, SES (LocalStack) |
| `.github/`, `.mcp.json`, `tools/mcp-servers/` | GitHub Copilot agents, skills and MCP servers for this repo |

## Copilot setup on a new machine

1. Open this folder (not its parent) as the VS Code workspace, so `.github/` and `.mcp.json` are picked up.
2. Install the MCP servers once: `cd tools/mcp-servers; npm run setup`. They run from these local installs instead of `npx`/`uvx`, which re-download on every start inside the Copilot sandbox and exceed its 60 s startup limit.
3. Set `AWS_PROFILE` in your environment if you use `awslabs.aws-iac-mcp`. It is a Python server and cannot start inside the Windows Copilot sandbox, so keep it disabled there.
4. The `Accessibility Expert` agent also uses the `chrome-devtools` MCP server, which comes from VS Code user settings (Settings Sync), not this repo.
5. Start learning with `/serverless-sb`; progress is kept in [docs/learning-progress.md](docs/learning-progress.md). Third-party skill licenses are in [.github/skills/third-party-licenses](.github/skills/third-party-licenses/THIRD_PARTY_NOTICES.md).

## Local AWS (LocalStack)

`docker compose up -d localstack` runs `localstack/localstack:2026.11.3`, which needs a free Hobby auth token in the `LOCALSTACK_AUTH_TOKEN` environment variable. Without a valid token the container logs `License activation failed!` and exits.

Copy your Developer Auth Token (it starts with `ls-`) from the [Auth Tokens page](https://app.localstack.cloud/workspace/auth-tokens), then paste it into this hidden prompt. That saves it for your Windows user and the current terminal. Restart VS Code so new terminals pick it up.

```powershell
$token = [System.Net.NetworkCredential]::new('', (Read-Host 'LocalStack auth token' -AsSecureString)).Password.Trim()
if ($token.StartsWith('ls-')) {
  [Environment]::SetEnvironmentVariable('LOCALSTACK_AUTH_TOKEN', $token, 'User')
  $env:LOCALSTACK_AUTH_TOKEN = $token
  'Saved LOCALSTACK_AUTH_TOKEN'
} else { 'Not an auth token: it must start with ls-' }
Remove-Variable token
```

Behind a TLS-inspecting corporate proxy, LocalStack must also trust the proxy's root CA:

1. `node infra/localstack/build-ca-bundle.mjs` writes `infra/localstack/certs/ca-bundle.pem` (gitignored).
2. Create the gitignored `docker-compose.override.yml`, which Compose merges automatically:

   ```yaml
   services:
     localstack:
       environment:
         REQUESTS_CA_BUNDLE: /certs/ca-bundle.pem
         CURL_CA_BUNDLE: /certs/ca-bundle.pem
         SSL_CERT_FILE: /certs/ca-bundle.pem
         NODE_EXTRA_CA_CERTS: /certs/ca-bundle.pem
       volumes:
         - type: bind
           source: ./infra/localstack/certs/ca-bundle.pem
           target: /certs/ca-bundle.pem
           read_only: true
           bind:
             create_host_path: false
   ```

Deploy with `serverless deploy --stage local` from `serverless-fanout-engine/`. The `local` stage pins `nodejs24.x`, the newest Node.js runtime the LocalStack docs mention; other stages use `nodejs26.x`. If `GET http://localhost:4566/_aws/lambda/runtimes` lists `nodejs26.x`, delete the `stages.local` block in `serverless.yml`.

### fanout-engine REST API

The API's Lambda authorizer accepts RS256 tokens from the `oauth2` mock IdP (`docker compose up -d oauth2`) that carry the `fanout-api` audience. On the `local` stage it checks `iss` = `http://localhost:8090/payments`, because Postman requests tokens from `localhost:8090`. It downloads the signing keys from `http://oauth2:8080/payments/jwks`, the compose service name, because Lambda containers join the `basic-rag_default` network. Other stages fail to deploy until you add their IdP's `jwtIssuer` and `jwksUri` params.

LocalStack creates the authorizer but never invokes it, so on the `local` stage (`verifyJwtInHandler: 'true'`) the two API handlers run the same token check themselves (`src/lib/jwt.js`) and apply the role map. On AWS the flag is `'false'`: API Gateway runs the authorizer and the handlers trust its context.

| Route | Roles |
|---|---|
| `POST /batches` | `TELLER` |
| `GET /payments/{paymentId}` | `TELLER`, `AUDITOR`, `OPS` |

Set the Postman `fanoutApi` variable to `http://localhost:4566/_aws/execute-api/<RestApiId>/local`, using the `RestApiId` output of the `fanout-engine-local` stack.

### fanout-engine EOD cut-off schedule

An EventBridge Scheduler schedule (`method: scheduler`) runs `eodReport` at `cron(30 17 ? * MON-FRI *)` in `America/New_York`. Scheduler applies daylight saving time itself: the run is 22:30 UTC under EST and 21:30 UTC under EDT, with no cron change. If the ingest DLQ has messages, the function claims `EOD_REPORT#<business date>` in the idempotency table and emails ops once. The business date comes from the schedule's `<aws.scheduler.scheduled-time>`, read in New York time, so a duplicate delivery or a Lambda retry after midnight still maps to the same day.

On LocalStack, run it on demand with the Postman request `{{localstack}}/_aws/scheduler/.../trigger`. That fires the `fanout-engine-local-eod-cutoff` schedule immediately, even outside its window.