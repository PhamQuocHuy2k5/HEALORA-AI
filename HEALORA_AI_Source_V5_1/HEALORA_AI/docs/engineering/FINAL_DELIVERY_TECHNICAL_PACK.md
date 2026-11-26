# HEALORA AI Technical Delivery Pack (Draft)

Snapshot: 2026-11-25. This document reflects source-level behavior and test evidence; it is not browser acceptance or clinical validation. Brand: HEALORA AI V64 Approved.

## Source map

| Concern | Source |
|---|---|
| React and API client | `src/App.jsx`, `src/services/api.js` |
| Express bootstrap/security | `back_end/src/server.js` |
| Account/auth | `back_end/src/routes/auth.routes.js`, `account.routes.js`, `account.settings.routes.js` |
| Chat/history | `back_end/src/routes/chat.routes.js`, `back_end/src/db/conversation.model.js`, `src/hooks/useChat.js` |
| Local RAG | `back_end/src/services/rag/localRetrieval.js`, `localReply.js`, `corpus.json` |
| Memory | `back_end/src/routes/memories.routes.js`, `back_end/src/services/memory/`, `back_end/src/db/user_memory*.js` |
| Usage/payment/feedback/admin | `back_end/src/routes/account.routes.js`, `payment.routes.js`, `feedback.routes.js`, `admin.routes.js` |

## Architecture

```mermaid
flowchart LR
 Browser[React + Vite] -->|API / Vite proxy| API[Express REST API]
 API --> Auth[Auth, session, RBAC, request security]
 Auth --> Chat[Intent and chat routing]
 Chat --> Memory[Consent-gated owner memory]
 Memory --> Mongo[(Local MongoDB)]
 Chat --> RAG[Reviewed local retrieval]
 RAG --> Corpus[(Versioned corpus JSON)]
 Chat --> Ollama[Local Ollama]
 Ollama --> Validate[Safety, grounding, citation validation]
 RAG --> Validate
 Validate -->|answer + sources + MedicalDisclaimer| Browser
 Chat --> Mongo
```

In the verified local configuration there are two reviewed NHS-derived short adaptations; Neo4j/GraphRAG is not active. Readiness rejects invalid or out-of-review-window corpus; it is not bypassed.

## Use cases

```mermaid
flowchart LR
 Guest((Guest)) --> Register[Register / sign in]
 Guest --> Chat[Ask for health information]
 User((Signed-in user)) --> Chat
 User --> History[Manage owned history]
 User --> Settings[Manage account settings]
 User --> Memory[Consent and manage own health memory]
 User --> Export[Export own data]
 User --> Feedback[Submit feedback]
 Admin((Admin)) --> Operations[Protected admin operations]
 Admin --> Knowledge[Review knowledge metadata]
```

Admin APIs are server-protected; admin role does not imply unrestricted access to private health memory. Guest history is not silently merged into an account.

## Chat activity

```mermaid
flowchart TD
 A[Submit message] --> B{Request allowed?}
 B -- no --> E[Localized error; do not persist as AI advice]
 B -- yes --> C[Classify intent and conversation state]
 C --> D{Emergency?}
 D -- yes --> U[Urgent-care guidance]
 D -- no --> G{Greeting or unclear?}
 G -- yes --> H[Localized response or clarification]
 G -- no --> M{Memory consented and enabled?}
 M -- yes --> N[Retrieve relevant confirmed owner entries]
 M -- no --> R
 N --> R[Retrieve reviewed reference if relevant]
 R --> L[Use local Ollama when appropriate]
 L --> V[Validate language, safety, grounding, citations]
 V -->|valid| O[Generated answer]
 V -->|invalid and reviewed summary exists| F[Reviewed-source fallback]
 V -->|no safe grounded answer| A2[Abstain safely]
 U --> S[Append MedicalDisclaimer and persist eligible turn]
 H --> S
 O --> S
 F --> S
 A2 --> S
 S --> Z[Render and save owned history]
```

The local integration suite verifies Ollama, RAG, ownership, disclaimer and history APIs; it does not verify browser rendering or clinical performance.

## Memory consent activity

```mermaid
flowchart TD
 A[Open Memory settings] --> B[Read own settings and entries]
 B --> C{Explicit consent?}
 C -- no --> D[Retrieval and extraction disabled]
 C -- yes --> E[Persist consent version and time]
 E --> F{Enable selected scope?}
 F -- no --> G[Keep entries for review/export]
 F -- yes --> H[Use relevant confirmed self-reports]
 H --> I[Optional extraction makes pending proposals]
 I --> J[User confirms, edits, rejects, locks or deletes]
 E --> K[Revoke consent]
 K --> L[Disable memory/extraction and unset consent marker]
 L --> G
```

Consent revocation was implemented in `PATCH /api/memories/settings` and verified with isolated local MongoDB/Ollama integration on 2026-11-25. Saved entries remain available, but personalization stops; re-enable requires new explicit consent.

## Chat sequence

```mermaid
sequenceDiagram
 actor User
 participant UI as React workspace
 participant API as Express security/auth
 participant Chat as Chat services
 participant DB as MongoDB
 participant RAG as Local RAG
 participant LLM as Ollama
 User->>UI: Submit message
 UI->>API: POST /api/chat
 API->>API: Validate request and identity/guest policy
 API->>Chat: Route with conversation context
 Chat->>DB: Load/update only owned conversation
 opt Consent-gated signed-in memory
  Chat->>DB: Load relevant confirmed owner memory
 end
 opt Retrieval appropriate
  Chat->>RAG: Retrieve reviewed sources
  RAG-->>Chat: Source records and metadata
 end
 opt Generation appropriate
  Chat->>LLM: Local generation request
  LLM-->>Chat: Candidate answer
 end
 Chat->>Chat: Validate, ground, cite, append disclaimer
 Chat-->>UI: SSE response and safe metadata
 Chat->>DB: Persist eligible turn
 UI-->>User: Render answer, sources, disclaimer and status
```

## Local deployment and MongoDB model

```mermaid
flowchart TB
 subgraph PC[Windows developer PC]
  Browser[Chrome / Edge] --> Vite[Vite :5173] -->|API proxy| Express[Express :4000]
  Express --> Mongo[MongoDB Community]
  Express --> Ollama[Ollama service]
  Ollama --> ChatModel[Configured chat model]
  Ollama --> Embed[nomic-embed-text]
 end
```

```mermaid
erDiagram
 USERS ||--o{ CONVERSATIONS : owns
 USERS ||--o{ USER_MEMORIES : owns
 USERS ||--|| USER_MEMORY_SETTINGS : controls
 USERS ||--o{ AUTH_SESSIONS : has
 USERS ||--o{ FEEDBACKS : submits
 USERS ||--o{ PAYMENTS : has
 USERS ||--o{ SUBSCRIPTIONS : may_have
 USERS ||--o{ USAGE_BUCKETS : consumes
 USERS ||--o{ ACCOUNT_EVENTS : generates
 USERS { string id string usernameKey string email string role string planId number authVersion }
 CONVERSATIONS { string id string userId string title array messages }
 USER_MEMORIES { string id string userId string category string encryptedContent string confirmationStatus boolean isLocked }
 USER_MEMORY_SETTINGS { string userId boolean memoryEnabled boolean autoExtractionEnabled string consentVersion }
```

These are high-level Mongoose model relationships. MongoDB does not enforce relational foreign keys; ownership is enforced through predicates and authorization middleware.

## Local install and operation

1. Windows with Node.js/npm, local MongoDB Community and Ollama installed.
2. Install existing dependencies using project lockfiles; do not install MedAI dependencies.
3. Configure local environment from the project examples. Keep real secrets in `.env`; never share or commit them.
4. Ensure configured chat and embedding models are already available locally; launcher does not download models.
5. Double-click `RUN_HEALORA.bat`. No-browser check: `cmd.exe /d /c RUN_HEALORA.bat --no-browser`.
6. Open the URL printed by launcher (verified run: `http://localhost:5173`).
7. Verify `/api/monitoring/ready` is HTTP 200.
8. If corpus review blocks readiness, inspect safe reason codes and the source registry; do not approve without checking source and reuse terms.

The launcher checks local MongoDB/Ollama/models, reuses an identified HEALORA instance and does not kill unrelated processes or reset the database. SMTP, OAuth, Turnstile and PayPal Sandbox require genuine credentials and separate provider tests.

## Demo runbook

1. Start stack and show readiness without exposing `.env`.
2. Sign in with a dedicated development account; do not show its password.
3. Ask a general health-information question; show Vietnamese output, real source citation if available, and MedicalDisclaimer.
4. Continue with a symptom follow-up; claim context retention only if observed in that run.
5. Refresh and reopen saved history.
6. Change Light/Dark/System under Settings and confirm after reload.
7. Show Memory consent off by default. Use only labeled test data; revoke consent and verify it is not used for personalization.
8. Show User denial of Admin and, using authorized test admin credentials, inspect dashboard tabs.
9. Mark Google/Facebook, real SMTP, Turnstile and PayPal Sandbox blocked unless a genuine provider flow was tested.
10. State limitations: two reviewed NHS adaptations only, no clinical validation, no diagnosis.

No demo recording or school report template was found in the indexed workspace scan (`MISSING_REFERENCE`); no video is claimed as delivered.

## Screenshot evidence checklist

Capture from the running HEALORA website only. Each image should record the URL, local date/time, viewport size, account type (guest/user/admin), and PASS/FAIL/BLOCKED result. Mask account identifiers and never show passwords, tokens, `.env`, or real health information.

| ID | Screen / flow | Evidence to capture | Status |
|---|---|---|---|
| IMG-01 | Landing and brand | Header/hero and footer at desktop viewport | NOT CAPTURED — browser acceptance pending |
| IMG-02 | Registration/login | Validation, successful test account login, no secrets visible | NOT CAPTURED — manual browser run pending |
| IMG-03 | Chat and safety | Actual Ollama response, real citations if returned, MedicalDisclaimer | NOT CAPTURED — manual browser run pending |
| IMG-04 | Multi-turn/history | Follow-up context, refresh, reopened owned conversation | NOT CAPTURED — manual browser run pending |
| IMG-05 | Settings/personalization | Theme and language after reload | NOT CAPTURED — manual browser run pending |
| IMG-06 | Health Memory | Consent state, labeled test entry, persisted revocation | NOT CAPTURED — manual browser run pending |
| IMG-07 | Privacy/export | Export action and sensitive-file notice; do not expose exported contents | NOT CAPTURED — manual browser run pending |
| IMG-08 | Usage/subscription | Real account usage with estimated values labeled accurately | NOT CAPTURED — manual browser run pending |
| IMG-09 | Feedback | Submission and saved status/history | NOT CAPTURED — manual browser run pending |
| IMG-10 | Admin access | User denial and authorized admin dashboard (separate test accounts) | NOT CAPTURED — manual browser run pending |
| IMG-11 | Responsive | 375px and desktop layout; note overflow/keyboard issues | NOT CAPTURED — browser inspection pending |

These are capture instructions only. No screenshot is represented as already captured.
