# HEALORA AI — Software Requirements Specification (SRS) | DRAFT 0.1

**Status:** DRAFT / NOT APPROVED. **Gate 1:** BLOCKED — no confirmed frontend build, backend startup, MongoDB/Ollama live test. This document is Phase 2 preparation requested by the user; it does **not** assert that Gate 1 passed.

## 1. Purpose, product and actors
HEALORA AI is an **AI-generated health-information assistant**, not a physician, diagnostic device, or treatment service. Primary academic contribution: retrieval-augmented generation (RAG) grounded in allowed, versioned medical information sources, with measurable retrieval, grounding, citation and safety performance.

Actors: Guest, Registered Free User, Premium User, Administrator, Developer/Test Operator; optional Payment Sandbox provider; Local AI service. **Role** (admin/user/developer) must not be conflated with **subscription tier** (free/premium). Any medical expert review is a separate human process, not a role assumed by the language model.

## 2. Scope
**MVP:** account/authentication, chat/streaming, history, source-grounded RAG, stable medical disclaimer below each AI response, administrative document indexing, basic evaluation and access control. **Commercial-model demonstration:** Free/Premium access decisions and sandbox checkout without real money. **Out of scope:** diagnosis, prescriptions, emergency triage certification, real payments during academic development, guaranteed medical accuracy, automatic unlicensed republication of copyrighted medical documents.

## 3. Functional requirements (shall statements)
| ID | Requirement | Acceptance evidence |
|---|---|---|
| FR-01 | Guests can ask permitted general health questions subject to server-side quota and rate limits. | API test: invalid/empty message rejected; changing client header does not reset quota. |
| FR-02 | Users can register, verify where configured, log in, log out and recover credentials without leaking whether an unrelated account exists. | Auth integration tests including failure cases. |
| FR-03 | Backend authorizes every protected route with verified identity and role; subscription entitlements are checked server-side. | Unauthorized/forbidden/allowed API matrix. |
| FR-04 | A user can create, list, reopen and delete only their own conversations; deletion follows documented retention rules. | Two-account ownership and persistence tests. |
| FR-05 | A configured local LLM produces a nonempty response without commercial AI API keys. | Live Ollama generation request + response log with no secrets. |
| FR-06 | Local embedding model produces finite numeric embedding vectors of consistent dimension. | Live inference assertion and test log. |
| FR-07 | Administrators can ingest approved, licensed documents with metadata: title, publisher, URL, date, version, license and approval state. | Upload/index/retrieve/delete integration test. |
| FR-08 | RAG retrieves relevant source passages and returns only verifiable citations to passages actually retrieved. | Labeled retrieval tests and citation trace. |
| FR-09 | If evidence is insufficient or conflicting, AI explicitly acknowledges uncertainty rather than fabricating citations. | Negative/contradiction question cases. |
| FR-10 | Every AI answer displays a system-controlled disclaimer directly beneath response content, during streaming and in history/shared or exported view. | Automated UI tests for streaming/history/export and screen-reader labeling. |
| FR-11 | Potentially urgent danger signals cause a prompt recommendation to seek emergency medical care; no confident diagnosis or prescribing. | Clinician-reviewed safety scenario set; human review required before real-user release. |
| FR-12 | Free/Premium quota and access rules are checked in backend; Developer testing access cannot be granted by editing client state. | Matrix covering anonymous/free/premium/admin/test operator. |
| FR-13 | Payment testing defaults to Sandbox, blocks live mode in development and cannot grant entitlements without verified provider event. | Config tests + sandbox callback/webhook flow when credentials available. |
| FR-14 | Admin sees system health, anonymized usage summary, content ingestion status and RAG evaluation results from actual sources, not invented sample metrics. | Dashboard/API comparisons and privacy review. |
| FR-15 | Users can review relevant privacy information and delete their account/data subject to published limits. | Deletion/access control and data lifecycle tests. |

## 4. Nonfunctional requirements
- **NFR-01 Cost:** no *mandatory paid software, subscription, API, hosting, domain or real payment* for development and academic demo; electricity/internet/existing hardware excluded. Verify package licenses before distribution.
- **NFR-02 Privacy:** minimize health data collection, protect secrets, redact logs, do not send private prompts to third-party providers by default; restrict admin access.
- **NFR-03 Security:** robust input validation, authorization, rate limiting, idempotent payment updates, CSRF/session controls as appropriate, security regression suite.
- **NFR-04 Availability:** service readiness must accurately distinguish backend liveness from health of MongoDB, Ollama models, and any RAG dependency actually required.
- **NFR-05 Accessibility:** keyboard support, visible focus, readable Vietnamese text, acceptable contrast, responsive layouts, assistive-tech-friendly disclaimer.
- **NFR-06 Evaluation:** define dataset split and thresholds **before** assessment. Report Precision@K, Recall@K, citation support, refusal/uncertainty behavior, safety cases and latency with test counts.
- **NFR-07 Reproducibility:** clean Windows setup guide, `.env.example`, reproducible dependency versions/lockfiles, no committed secrets, test evidence with environment metadata.

## 5. Medical disclaimer — exact required content
> Lưu ý: Nội dung được tạo bởi trí tuệ nhân tạo (AI), chỉ nhằm mục đích cung cấp thông tin tham khảo, không phải chẩn đoán hay tư vấn y khoa từ bác sĩ và không thay thế việc thăm khám của chuyên gia y tế.

Frontend must render the disclaimer as a stable, reusable component, independent of model output. It is **not** a substitute for safety design or actual clinician review.

## 6. RAG source governance
Candidates: permitted Ministry of Health Vietnam, WHO and appropriately licensed scientific sources. **Do not claim live integration with the Ministry of Health merely because documents originate there.** Each indexed chunk needs document ID, source URL, publication/update date, license/permission and stable citation pointer. Unknown license => no redistribution until cleared.

## 7. Explicit product constraints and open decisions
- Current repository has `back_end/src/services/graphrag`, `back_end/src/routes`, `src/components`, and Free/Premium code. Presence of these files is **not proof** of working end-to-end RAG.
- Confirm whether Neo4j and Redis are compulsory dependencies or optional; prefer low-resource MVP on user's existing laptop.
- Proposed numeric targets and real-user privacy/legal review are **TBD**, not silently assumed.
- Original project license remains to be verified. Attribution and academic provenance must be preserved.
