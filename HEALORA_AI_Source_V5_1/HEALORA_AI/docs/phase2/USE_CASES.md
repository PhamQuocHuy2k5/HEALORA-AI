# HEALORA AI — Use cases (draft)

## UC-01 Chat with AI information assistant
**Actor:** Guest or authenticated user. **Precondition:** backend, model and quota accessible. **Main:** enter question → validate → check quota → retrieve authorized corpus → verify candidate sources → generate context-bounded response → show citations, system disclaimer and optional feedback → save when authenticated. **Alternatives:** invalid content = 400; quota exhausted = 429/entitlement message; source missing = honest uncertainty; local AI unavailable = clear 503/retry; urgent signal = emergency-care signposting. **Postcondition:** no medical diagnosis promised; the interaction is auditable without leaking personal content.

## UC-02 Manage conversations
**Actor:** authenticated user. **Main:** list owned conversations → open one → delete one → view updated list. **Exceptions:** unauthenticated/other-owner requests rejected. **Evidence:** API cross-account test.

## UC-03 Admin curates knowledge sources
**Actor:** administrator. **Main:** upload permitted content → validate metadata/license → index → test retrieval → approve source → later deprecate/delete. **Exceptions:** unsupported document, failed parsing, unapproved license, conflicting version; retain status/error. **Evidence:** index and source link traceability.

## UC-04 Compare Free/Premium
**Actor:** Free user. **Main:** check published tier limits → open Sandbox checkout → authenticated provider callback → backend verifies payment status → entitlement update. **Exception:** canceled/invalid/replayed webhook must not grant access. **Evidence:** sandbox test, backend authorization test.

## UC-05 Developer tests Premium without spending money
**Actor:** authorized developer. **Precondition:** explicit development mode configured server-side. **Main:** assigned test entitlement → exercise premium-only API → view audit trail. **Security:** never enable through an arbitrary request header or frontend flag, never on production by default.

## UC-06 Medical safety response
**Actor:** user. **Main:** question includes potentially urgent symptoms → conservative safety handling + clear emergency assistance guidance, with persistent AI disclaimer. **Exceptions:** ambiguous terms require safe, non-reassuring handling. **Evidence:** safety test cases reviewed by a qualified clinician before production.
