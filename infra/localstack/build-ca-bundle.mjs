// Builds one PEM bundle with every CA this machine's Node.js trusts (Mozilla bundle, OS store, NODE_EXTRA_CA_CERTS)
// so LocalStack can reach HTTPS endpoints (license activation, package downloads) through a TLS-inspecting proxy.
// Usage, from the repo root: node infra/localstack/build-ca-bundle.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { getCACertificates } from 'node:tls';
import { fileURLToPath } from 'node:url';

const certsDir = new URL('./certs/', import.meta.url);
const target = new URL('ca-bundle.pem', certsDir);
const pems = [...new Set([...getCACertificates('default'), ...getCACertificates('system')].map((pem) => pem.trim()))];

mkdirSync(certsDir, { recursive: true });
writeFileSync(target, `${pems.join('\n')}\n`);
console.log(`Wrote ${pems.length} CA certificates to ${fileURLToPath(target)}`);
