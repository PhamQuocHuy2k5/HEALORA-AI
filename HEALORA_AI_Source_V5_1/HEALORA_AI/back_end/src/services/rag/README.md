# Local reference retrieval

The default `RAG_PROVIDER=local` uses two short, human-written adaptations in `corpus.json`, not a simulated graph or a complete medical knowledge base. Retrieval is lexical, with Vietnamese/English aliases. Unmatched questions have no citation; expired or modified documents block readiness. No paid API or Neo4j connection is required. Personal memory remains separate from reference evidence.

The original headache and adult-fever pages were checked on 2026-11-17. Each entry records the source's published review date, the local snapshot date, a SHA-256 digest of the adaptation and its provenance, and a review deadline of 2026-11-24. Digests identify the local adaptations, not downloaded original pages. Review the sources again before renewing the deadline; do not merely change the date or hash.

Rights review: [NHS terms, section 3](https://www.nhs.uk/our-policies/terms-and-conditions/) and [excluded content](https://www.nhs.uk/our-policies/terms-and-conditions/content-not-licensed-for-re-use/) were checked. Only text facts from the two symptom pages were adapted; no images, logos, medical devices, personal data or linked third-party content were ingested. Adaptations and translations do not retain the publisher's clinical approval. The response uses the section 3.6(b) attribution and separately links the original English articles; it does not present the publisher as the author or approver of the AI explanation.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

CDC was **not ingested**: [CDC's reuse conditions](https://www.cdc.gov/other/agencymaterials.html) contain exceptions and additional attribution, endorsement and substantive-change requirements. There is no blanket permission for all NHS/CDC material in this importer.

`RAG_PROVIDER=neo4j` keeps the existing graph path available. Its readiness checks require a reachable, populated graph; no claim is made that the current machine has verified Neo4j data. Clinical review and broader source coverage remain acceptance work.
