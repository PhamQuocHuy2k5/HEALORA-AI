# HEALORA AI – Local RAG Source Registry

Last source and reuse review: 2026-11-25 (UTC). This registry describes only the two records currently shipped in `back_end/src/services/rag/corpus.json`.

| Corpus record | Publisher and source | Publisher's displayed review date | Reuse basis checked | Scope and cautions |
|---|---|---|---|---|
| `headache-information-2026-11-17` | NHS, https://www.nhs.uk/symptoms/headaches/ | 17 April 2024 | NHS website Terms and Conditions, sections 3.3–3.6; Open Government Licence v3.0 | HEALORA-authored short adaptation, not a full guideline or diagnosis. Do not imply NHS endorsement. The source page is for NHS England pathways; the stored summary avoids presenting a local service number as universal advice. |
| `adult-fever-information-2026-11-17` | NHS, https://www.nhs.uk/symptoms/fever-in-adults/ | 19 October 2026 | NHS website Terms and Conditions, sections 3.3–3.6; Open Government Licence v3.0 | Adults only. Do not apply to children or infants. The stored summary is a brief adaptation, not a complete guideline or diagnosis. |

## Reuse conditions verified

- The NHS Terms and Conditions state that NHS website copyright/database material is generally reusable under the current Open Government Licence, subject to stated exceptions and NHS terms. The two records above point to standard NHS symptom pages, not the listed excluded mini-sites.
- No logos, photographs, video, identifiable personal data, third-party assets, medical-device tools, page layout, or original NHS paragraphs are included in the local corpus. The stored passages are short HEALORA-authored summaries and cite the source page.
- NHS terms require the attribution `Contains public sector information licensed under the Open Government Licence v3.0.` for adapted/updated content and a prominent OGL statement/link where possible. The chat response builder emits that attribution and links the OGL; each source citation links to its original NHS page.
- The OGL grants reuse subject to its attribution and exclusions. This record is not a legal opinion; if an item's ownership or terms become unclear, remove it from retrieval until reviewed rather than infer permission.
- NHS Terms recommend refreshing copies regularly; this project rechecks source content and reuse terms at least every seven days. `retrievedAt`, `reviewBy`, and `rightsReviewedAt` in the corpus are enforced by readiness and the corpus integrity hash. Current review window: 2026-11-25 through 2026-12-02 UTC.
- The source pages and NHS reuse terms were opened and reviewed on 2026-11-25. The headache page still shows last reviewed 17 April 2024 and next review due 17 April 2027. The adult fever page shows last reviewed 19 October 2026 and next review due 19 October 2029. The NHS terms page confirms OGL reuse with exceptions, attribution requirements, and no implied endorsement.
- Each corpus record contains a short Vietnamese HEALORA-authored summary alongside its English adaptation. Both fields participate in the document SHA-256 integrity check. If Ollama output fails the language/grounding validator, the runtime may show the reviewed Vietnamese summary (or abstain if none exists); telemetry marks `generationUsed: false` and records the fallback mode instead of presenting it as model-generated text.

## Official references

- NHS Headaches: https://www.nhs.uk/symptoms/headaches/
- NHS High temperature (fever) in adults: https://www.nhs.uk/symptoms/fever-in-adults/
- NHS Terms and Conditions: https://www.nhs.uk/our-policies/terms-and-conditions/
- NHS content not covered by standard terms: https://www.nhs.uk/our-policies/terms-and-conditions/content-not-licensed-for-re-use/
- Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

This registry does not claim Bộ Y tế Việt Nam content is integrated. No other corpus source is approved by this review.
