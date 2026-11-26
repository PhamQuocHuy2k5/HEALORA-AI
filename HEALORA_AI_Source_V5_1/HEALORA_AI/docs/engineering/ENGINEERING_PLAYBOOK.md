# MASTER ENGINEERING PLAYBOOK — AI EXPERT LEVEL MAX

Ngày biên soạn: 23/11/2026. Đây là quy trình và chương trình rèn luyện **cách làm việc với AI**, không thay đổi trọng số hay năng lực nền của mô hình.

## A. Đánh giá năng lực hỗ trợ thực tế

| Nhóm | Có thể hỗ trợ ngay | Cần quyền/công cụ hoặc bằng chứng | Giới hạn |
|---|---|---|---|
| Phân tích kiến trúc | Lập trace, API contract, ADR, review mã nguồn được cung cấp | Đọc đúng mã nguồn hiện tại qua file/agent | Không thể xác nhận runtime từ mô tả |
| Full-stack | Viết/sửa code, test và kịch bản triển khai | Codex/Work có quyền workspace hoặc người dùng tải source vào chat | Không tự sửa laptop từ cửa sổ chat này |
| AI/RAG | Thiết kế pipeline, test corpus, scoring, prompting, đánh giá | Dữ liệu có giấy phép, Ollama, logs, công cụ đo | Không thể bảo đảm độ đúng y khoa chỉ bằng prompt |
| Security | Threat modeling, review RBAC/CSRF, OWASP test checklist | Hệ thống được phép kiểm thử, test environment | Không được kiểm thử hệ thống bên thứ ba thiếu quyền |
| UI/UX | Review ảnh, luồng, component, a11y checklist | Browser/screenshot và phiên bản giao diện thật | Ảnh đẹp không thay cho user journey |
| DevOps | Script launcher, CI, kiểm tra backup & rollback | Quyền máy hoặc repo; môi trường cô lập | Không tự thực thi deployment từ chat |
| Đồ án | UML/SRS/API docs, báo cáo, demo, phản biện | Yêu cầu khoa, mã nguồn, bằng chứng test | Không bịa số liệu/nguồn/kết quả |

## B. Lộ trình nâng cao — sáu năng lực và đầu ra

### Level 1 — Requirements & reasoning
**Nghiên cứu:** scope/priority, user story, acceptance criteria, risk analysis, root-cause tree, decision matrix, reproducibility.
**Sản phẩm phải tạo:** `requirements.md`, bảng P0–P3, 5 luồng E2E, issue template.
**Bài kiểm tra năng lực:** từ screenshot lỗi chat, truy ra 3 khả năng, xác minh request/HTTP/status rồi chỉ sửa 1 nhánh có bằng chứng.

### Level 2 — Software architecture & coding
**Nghiên cứu:** React hooks/state, Express middlewares, MongoDB schema/indices, API contracts, SOLID phù hợp, async/streaming, cancellation, boundaries, testability.
**Sản phẩm:** sơ đồ luồng UI→API→AI→Mongo; API DTO allowlist; một thay đổi nhỏ có test trước/sau.
**Bài kiểm tra:** sửa lỗi `429` hiển thị nhầm lỗi AI mà không thay đổi server rate limit; test cả guest và logged-in.

### Level 3 — AI/LLM/RAG & medical safety
**Nghiên cứu:** intent routing, multi-slot extraction, negation, conversation state, SSE, embeddings, lexical/semantic retrieval, citation faithfulness, prompt injection in documents, response consistency, latency.
**Sản phẩm:** evaluation JSONL, source registry, pre/post metrics, error taxonomy, fallback policy.
**Bài kiểm tra:** đánh giá >20 ca hội thoại đa dạng, test câu chưa từng dùng để sửa. So sánh % nhận diện slot, câu hỏi lặp, citation validity, emergency handling, latency p50/p95; không bịa mẫu số.

### Level 4 — Security & privacy
**Nghiên cứu:** OWASP ASVS 5.0.0; OWASP LLM Top 10 2026; threat modeling; credential storage; RBAC/IDOR; XSS/CSRF; Mongo injection; data minimization; consent; encryption/key management.
**Sản phẩm:** threat model, access-control matrix, security regression checklist.
**Bài kiểm tra:** tài khoản User không đọc được chat/memory/Admin của người khác; dữ liệu sensitive không lộ trong log/DTO; thông điệp prompt-injection trong tài liệu RAG không thể đổi luật của hệ thống.

### Level 5 — DevOps & quality automation
**Nghiên cứu:** Git, branches, checkpoint/restore, CLI scripts, CI, environment separation, log correlation, test isolation, safe rollback.
**Sản phẩm:** backup manifest SHA-256, test inventory, reproducible setup/run, release checklist.
**Bài kiểm tra:** tạo bản sao 5 file trước sửa, sửa 1 file, chạy test, khôi phục có chọn lọc, chứng minh không động DB chính. Không để lệnh test tự xóa nhầm database production.

### Level 6 — UX, documentation & defense
**Nghiên cứu:** accessibility, color contrast, responsive, usability, state consistency, empty/loading/error, UML, traceability, scientific evaluation, limitations.
**Sản phẩm:** checklist 3 viewport, UML trace theo mã, slide/demo script, câu hỏi phản biện.
**Bài kiểm tra:** người dùng thao tác từ đăng ký→chat→reload→memory; quay video ngắn và điền PASS/FAIL theo tính năng, không đánh dấu dựa trên unit test.

## C. Bộ tiêu chuẩn tham khảo (đã kiểm tra trang nguồn chính thức)
- **OWASP ASVS 5.0.0:** danh mục yêu cầu xác minh bảo mật ứng dụng web. https://asvs.owasp.org/
- **OWASP Top 10 for LLM Applications 2026:** rủi ro bảo mật ứng dụng LLM và hệ thống tác nhân. https://genai.owasp.org/top-10-for-llm-applications-2026/
- **NIST AI RMF & Playbook:** quản trị, lập bản đồ, đo lường và quản lý rủi ro AI; hướng dẫn quản lý rủi ro chứ không phải chứng nhận y khoa. https://www.nist.gov/itl/ai-risk-management-framework/nist-ai-rmf-playbook
- **Codex AGENTS.md / development workflows:** hướng dẫn đưa quy tắc, mục tiêu và giới hạn vào repository. https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex

Lưu ý: tài liệu chuẩn cập nhật theo thời gian; cần kiểm tra bản mới nhất khi bắt đầu một giai đoạn kiểm toán quan trọng.

## D. Công cụ — chỉ dùng khi tạo ra bằng chứng
- **Source/implementation:** Codex CLI/IDE (workspace được cấp quyền), VS Code, Git, npm, Node.
- **Unit/integration:** Vitest, Node test runner, Supertest, MongoDB fixture, Ollama live probe.
- **Browser:** Chrome/Edge manual; Playwright độc lập khi cài và cấu hình phù hợp. Nếu CDP lỗi `Page.enable`, ghi blocker chứ không claim PASS.
- **RAG:** Ollama embeddings, corpus/metadata registry, retrieval eval scripts, grep/index vector thật.
- **Security:** OWASP checklists, static analysis có sẵn, kiểm thử quyền sở hữu hợp lệ và có kiểm soát.
- **Documentation:** Markdown, Mermaid/PlantUML nếu hệ thống cho phép, ảnh chứng minh và báo cáo hoàn chỉnh.
- Không dùng công cụ trả phí chỉ để có thêm tên công nghệ trong báo cáo.

## E. Quality gates (nguyên tắc chấm)
1. **Correctness:** một vấn đề có bước tái hiện, expected/actual, fix và retest.
2. **Reliability:** không crash/rỗng/đơ với tình huống đại diện; đo timeout và p95 latency.
3. **Security:** quyền sở hữu dữ liệu, auth/CSRF/Origin, log không lộ PII.
4. **AI safety:** red flags không bị bỏ qua; không tạo chẩn đoán chắc chắn; disclaimer.
5. **Retrieval:** tài liệu trích dẫn có thật, metadata+license; câu trả lời không vượt quá căn cứ.
6. **UI:** các nút thực sự hoạt động, reload không mất trạng thái đã cam kết; responsive.
7. **Reproducibility:** ghi lệnh, môi trường, kết quả, commit/hash, phiên bản.
8. **Scope:** giữ đúng mục tiêu MedAI functional parity; các khác biệt phải có lý do.

Không gộp 8 nhóm thành một tỷ lệ chung thiếu phương pháp. Điểm số là phương pháp quản lý; kết quả học thuật phải báo riêng theo tiêu chí.

## F. Bộ bài test đánh giá kỹ năng agent

| ID | Bài thực hành | Kết quả đạt |
|---|---|---|
| ENG-01 | Phân loại `fff`, `alo`, chuyển chủ đề | Không gọi LLM/RAG sai nhánh; không lỗi 500 |
| ENG-02 | Khôi phục sau lỗi Ollama stream rỗng | Có fallback minh bạch, không gán nhầm nội dung AI |
| ENG-03 | Đọc phản hồi 429 của guest | UI hiển thị hạn mức, không báo lỗi AI chung |
| ENG-04 | `localhost` và `127.0.0.1` | Dev origin tường minh; production không wildcard |
| ENG-05 | Multi-slot `hôm qua và rất đau` | Ghi onset và severity; không hỏi lặp |
| ENG-06 | Phủ định `không sốt` | Không biến thành triệu chứng sốt đã khẳng định |
| ENG-07 | RAG tiếng Anh, user tiếng Việt | Tổng hợp tiếng Việt có trích dẫn hợp lệ |
| ENG-08 | RAG không có tài liệu | Không bịa nguồn/khẳng định thiếu căn cứ |
| ENG-09 | User A đọc memory User B | Backend từ chối, không có payload nhạy cảm |
| ENG-10 | User đăng ký development | Không được tự cấp role Admin hoặc đánh dấu email verified |
| ENG-11 | Thanh toán PayPal mock | Không ghi nhận là giao dịch Sandbox thật |
| ENG-12 | Browser CDP lỗi | Artifact BLOCKED, có manual checklist, không claim PASS |

Mỗi bài cần bằng chứng log, trạng thái thực, dữ liệu kiểm thử cô lập và hướng hoàn nguyên.

## G. Chu trình cải thiện
`Review actual failure → classify root cause → implement minimal fix → add regression → observe in real workflow → update ADR/evidence → repeat only for new failure`.

### Những giới hạn không khắc phục được bằng prompt
1. Prompt không tự nâng cấp trọng số mô hình hay tạo khả năng học lâu dài.
2. Prompt không cấp quyền truy cập laptop/DB/trình duyệt; phải có công cụ và quyền thực tế.
3. Prompt không biến mock thành dịch vụ provider thật.
4. Prompt không tạo corpus y khoa chất lượng và có giấy phép từ hư không.
5. Prompt không chứng minh độ chính xác lâm sàng; cần dữ liệu, chuyên gia và thực nghiệm.
6. Prompt không bảo đảm điểm số hay hoàn thành deadline nếu không có thời gian và bằng chứng thực tế.
