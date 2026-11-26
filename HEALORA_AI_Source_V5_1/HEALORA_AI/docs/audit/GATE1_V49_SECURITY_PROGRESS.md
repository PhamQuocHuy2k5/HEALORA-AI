# HEALORA AI – Gate 1 V4.9 – Security and startup progress (2026-11-08)

## Actual code changes

- `back_end/src/config/proxyTrust.js`: fail-closed proxy trust; no forwarded IP accepted by default.
- `back_end/src/server.js`: now uses the fail-closed policy. Local loopback proxy opt-in only through `TRUST_LOOPBACK_PROXY=true`.
- `back_end/src/routes/chat.routes.js`: records zero estimated **API** charge for local Ollama instead of applying external-model pricing. Does not claim electricity/hardware costs are zero.
- `back_end/.env.example`: documents the trust setting.
- `back_end/src/config/proxyTrust.test.mjs`: security regression tests.
- `scripts/run-gate1-windows.ps1`: includes the new security test.

## Verified in this execution environment

- `node --test back_end/src/config/proxyTrust.test.mjs back_end/src/routes/chatPayloadValidation.test.mjs scripts/medical-disclaimer.test.mjs scripts/verify-ollama-inference.test.mjs scripts/service-probes.test.mjs scripts/local-preflight.test.mjs`: 28 PASS / 0 FAIL. These are logic and unit tests, not live API/DB/AI integration tests.
- `node --check back_end/src/server.js` and `node --check back_end/src/routes/chat.routes.js`: PASS.
- `npm ci` was attempted for Frontend but was unresponsive in this execution environment; stopped without success. Frontend build and backend integration are NOT VERIFIED.

## Important limits and next action

The proxy setting is safe for a direct app or a reverse proxy on localhost. If Docker/Nginx proxy connects from a separate container address, the operator must define and audit an appropriate exact trust configuration before deployment; do not fall back to trusting all RFC1918 addresses. Other live checks (MongoDB, Ollama, E2E, payment sandbox, licenses) remain BLOCKED/NOT TESTED. Gate 1 remains BLOCKED.

On Windows: run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-gate1-windows.ps1 -InstallDependencies -CreateLocalConfig` from the extracted root. This writes `docs/audit/windows-evidence/result.json`. Review logs before sharing because environment details can be sensitive.
