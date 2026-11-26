# HEALORA AI — SDLC × ADLC (quality gates, not autonomous approval)

## Goal and scope (human-owned)
Build upon the supplied MedChat_AI codebase (retain appropriate original attribution); offer a locally run, no-paid-API coursework demo. Keep Free/Premium as application features; use only sandbox payments while developing. Prioritize one measurable core AI module: **document-grounded health-information RAG**. No medical diagnosis or treatment claim. No use of identifiable patient data in tests.

## SDLC phases and required artifacts
| Phase | Human gate | Evidence required |
|---|---|---|
| Plan | Approve narrow scope and cost constraints | Requirements, exclusions, risk register |
| Requirements | Approve acceptance criteria | Testable user stories, role/plan permissions |
| Design | Approve interface/architecture/UML | API flow, architecture, schema, threat model |
| Build | Review implementation changes | Tracked commits and code review |
| Test | Accept only passing evidence | Unit, integration, E2E, AI eval metrics |
| Deploy | Approve local demo release | Reproducible setup, safe env, backup plan |
| Maintain | Triage feedback/bugs | Incident log and regression tests |

## ADLC iterative loop per feature
**Define → Design → Build → Evaluate → (fail: fix and retest) → controlled deploy → observe → improve**.
Every iteration should log: hypothesis, affected files, tests invoked, exact outputs, limitations, and rollback point. Do not label a feature as finished unless its explicit acceptance gates pass. The scripts/eval-lifecycle.mjs runner produces a reproducible static baseline; `--full` additionally attempts unit tests and a frontend build if npm dependencies exist. It does not prove application/runtime correctness.

## Priority backlog with explicit gates
| Priority | Deliverable | Acceptance conditions | Present evidence |
|---|---|---|---|
| P0 | Start app without paid AI services | Chat + embeddings through Ollama on real machine, no paid tokens used | Not yet runtime-verified |
| P0 | Auth and role/plan gates | Free, Premium and admin permissions enforced on backend; cannot self-grant | Not yet E2E-verified |
| P0 | Safe chat errors | Error and timeout UX, no sensitive error details leaked | Not yet E2E-verified |
| P1 | Grounded medical document RAG | Vetted documents ingested; retrieval citations verifiable; abstain when insufficient evidence | Not implemented as complete document RAG |
| P1 | Dataset and evaluation | Curate 200–300 non-identifiable questions; labeled relevant sources; retrieval Recall@K/Precision@K, citation correctness, unsupported answer rate, latency | Not yet implemented |
| P1 | Admin document workflows | Upload/approve/version/remove sources; re-index auditable | Not yet verified |
| P1 | Professional UI | Responsive, accessible, all primary flows independently reviewed | Not completed |
| P2 | Subscription demo | Sandbox success/failure/cancel + webhook signature verification | Not yet verified |
| P2 | UML/report | Diagrams match actual APIs, entities and runtime flows | Not yet created |

## Acceptance checkpoints
- **Gate 0 — baseline**: static file/config and JS syntax checks, report saved; failures fixed.
- **Gate 1 — dependencies**: frontend/backend tests and frontend build passing on a documented installation.
- **Gate 2 — live services**: authenticated chat, Ollama inference, embeddings, persistence, role checks demonstrated with evidence.
- **Gate 3 — AI quality**: frozen evaluation set, metrics and failure examples, clinical safety review with sources and abstention tests.
- **Gate 4 — demo**: full end-to-end flows, no paid API required; payment is Sandbox; documentation/UML synchronized.

## Local commands
```bash
node scripts/eval-lifecycle.mjs
# install npm dependencies in root and back_end before the next command
node scripts/eval-lifecycle.mjs --full
```
`eval-report.json` is machine-generated and may be regenerated after each change. A PASS in static checks is **not** a PASS for the whole software.

## Risk register (initial)
- Medical misinformation: restrict to informational sources; citation verification; clear refusal/escalation; do not present as clinician.
- Resource constraints: local model inference may be too slow on low-RAM laptop; measure latency, choose a smaller compatible model.
- External dependencies: MongoDB/Neo4j/Redis availability and compatibility require real integration tests.
- Security: role/plan elevation, secrets, payment callbacks and prompt-injection need adversarial tests.
- Academic provenance: preserve license and clear description of adapted vs newly implemented parts.
