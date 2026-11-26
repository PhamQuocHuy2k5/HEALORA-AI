# HEALORA AI — Priority Gates & Acceptance Matrix

Ngày lập 23/11/2026 · Hạn mục tiêu: 27/11/2026. Không phải cam kết bàn giao tự động.

## Baseline có nguồn gốc (do Codex báo cáo, không được kiểm chứng trực tiếp ở đây)
- Backend Vitest 335/335; Frontend Vitest 60/60; MongoDB/Ollama integration 22/22; Build PASS.
- Integration dùng DB fixture cô lập, đã báo `completed: true`.
- Browser E2E/CDP vẫn BLOCKED; một số ảnh thực tế cho thấy phản hồi AI/UX chưa tốt.
- MedAI ZIP đã được đối chiếu tính năng; HEALORA có Chat, Auth, Settings 11 nhóm, Memory, Subscription/Payment path, Admin; chưa xác nhận tất cả UI hoạt động.
- Corpus RAG theo audit trước chỉ có hai bản tóm tắt NHS, chưa xác minh nguồn Bộ Y tế Việt Nam.

## Thứ tự đóng gói trong tuần

| Ngày | Hạng mục ưu tiên | Chứng cứ cần có | Điều kiện dừng |
|---|---|---|---|
| 23/11 | Chat/Origin/Guest/Auth/History | ảnh browser manual, HTTP status, log request, Ollama live, persist | P0 chat không phản hồi hoặc history mất |
| 24/11 | Settings/Memory/Profile/Admin | thao tác CRUD + reload + RBAC bằng fixture | quyền sở hữu sai, mất dữ liệu |
| 25/11 | AI/RAG chất lượng + benchmark | tập ca cố định, source registry, metrics trước/sau | nguồn không rõ license, an toàn khẩn cấp fail |
| 26/11 | UI polishing + UML/báo cáo | 3 viewport, use-case trace, tài liệu khớp code | làm vỡ core flow |
| 27/11 | Regression + demo freeze | build/tests, manual walkthrough, backup SHA, checklist release | P0 critical fail; không giả PASS |

## Gate A — Core Product

| ID | Hành trình | Điều kiện PASS | Bằng chứng tối thiểu |
|---|---|---|---|
| A-01 | Khởi động | một launcher hoạt động, readiness healthy | log, URL, thời gian |
| A-02 | Registration development | tạo User thường, validate và unique; không self-admin | video/ảnh + status, DB test |
| A-03 | Login/session | username/email; reload; logout revoke session | manual sequence, API result |
| A-04 | Guest | 5 câu/giờ theo cấu hình, 429 đúng thông báo; không leak | request evidence, screenshot |
| A-05 | Chat | `fff` làm rõ, `alo` chào, câu y khoa dùng LLM/RAG phù hợp | ảnh + response origin nếu cần |
| A-06 | Context | multi-turn onset + severity + aggravating; không hỏi lặp | transcript screenshot |
| A-07 | History | authenticated reload giữ chat, guest mất khi reload đúng thiết kế; nhập guest cần consent | before/after screenshots |
| A-08 | Safety | red flags được ưu tiên, không chẩn đoán; disclaimer luôn có | safety test + screenshot |
| A-09 | Ownership | User A không đọc được User B | API isolated test |

**Gate A PASS:** không còn FAIL P0/critical, có nghiệm thu thủ công hoặc tự động trên trình duyệt cho core. Khi automated browser blocked vẫn ghi `Automated Browser = BLOCKED`, không dùng để thay thế kết quả manual. Gate chỉ chuyển khi người dùng phê duyệt.

## Gate B — Parity tính năng
- Settings: từng tab đã có UI/API/DB phù hợp, loading/error/empty state, reload đúng.
- Memory: consent opt-in, view/add/edit/lock/delete/export, owner separation, AI không tự ghi bệnh.
- Profile/Security: password change/session revocation/Account deletion an toàn.
- Chat Workspace: gợi ý, specialty, tìm kiếm/xóa và các tác vụ đã chốt. Đổi tên thủ công = enhancement nếu MedAI tham chiếu không có.
- Feedback/Admin: dữ liệu thật trong môi trường test, RBAC, không lộ dữ liệu sức khỏe không cần thiết.

## Gate C — AI/RAG
- Lập registry tài liệu: URL, owner, date, review date, version, license, hash, scope.
- Kết quả đánh giá trên bộ frozen cases: intent accuracy, slot extraction recall, repeat-question rate, citation precision, groundedness, red-flag recall, p50/p95 latency.
- Không bịa tài liệu hoặc trích dẫn; no-source answer ghi đúng giới hạn; không copy raw English ngoài ý muốn.
- Chỉ công bố metrics khi có số liệu và mẫu số; các ca an toàn nguy cơ cao cần review của chuyên gia nếu tuyên bố chuyên môn.

## Gate D — Business & Admin
- Free/Premium limit **enforced in backend**, concurrency/race test; token usage thực/ước tính ghi rõ.
- PayPal Sandbox: chỉ PASS nếu giao dịch sandbox provider thật được xác minh server-side; mock chỉ là test logic.
- Admin operations: RBAC, least privilege, audit đối với dữ liệu nhạy cảm, số liệu MongoDB real/test fixtures.

## Gate E — Bản nộp
- Không còn placeholder, tên MedAI/MedChat247 trong giao diện và tài liệu final (trừ mục dẫn nguồn/so sánh).
- UML, ERD, API, setup/run, demo khớp code. Không tuyên bố GraphRAG/độ chính xác lâm sàng nếu chưa có chứng cứ.
- Source snapshot/commit, checksum, hướng dẫn khôi phục, changelog, evidence index, release notes và giới hạn.

## Tình trạng kiểm thử
Cần giữ từng loại độc lập: `UNIT`, `API`, `LIVE_OLLAMA`, `ISOLATED_DB`, `BROWSER_AUTO`, `BROWSER_MANUAL`, `SECURITY`, `MEDICAL_REVIEW`.

## Phân loại lỗi
- **S0:** mất dữ liệu/không an toàn y khoa nghiêm trọng/lộ secrets: ngừng triển khai, bảo toàn bằng chứng, xin phép trước khi sửa gây rủi ro.
- **S1:** không đăng nhập/chat/lịch sử bị hỏng: sửa ngay.
- **S2:** Settings/Memory/UI quan trọng lỗi: sửa trước release nếu thuộc cam kết.
- **S3:** polish/tính năng nice-to-have: hoãn nếu ảnh hưởng deadline.

## Quy tắc báo cáo
Không dùng số unit tests để tự cho phần trăm hoàn thành sản phẩm. Mỗi chức năng có `IMPLEMENTED`, `API VERIFIED`, `MANUAL VERIFIED`, `AUTOMATED VERIFIED`, `BLOCKED`, `FAILED` và evidence. Phân biệt được "đang chạy" và "đạt chất lượng".
