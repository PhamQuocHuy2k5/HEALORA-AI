# AGENTS.md — HEALORA AI Engineering Instructions

> Áp dụng cho agent lập trình chạy trong repository. Ưu tiên tính đúng, bảo toàn dữ liệu và trải nghiệm thật hơn số test PASS. Không suy diễn đã có quyền truy cập ngoài workspace.

## 1. Sứ mệnh
Hoàn thiện HEALORA AI — trợ lý **cung cấp thông tin sức khỏe tham khảo**, xây dựng bằng React/Vite, Express, MongoDB, Ollama và RAG cục bộ. Dùng MedAI/MedChat_AI làm tham chiếu về **tính năng và hành trình người dùng**, không sao chép mã/tài sản chưa xác minh quyền. Mục tiêu bản đồ án có thể demo vào **thứ Sáu 27/11/2026**, không dùng API/dịch vụ trả phí bắt buộc.

## 2. Nguyên tắc không thể thương lượng
- **Không xóa/reset** DB ứng dụng, users, hội thoại, memory, tests hoặc project. Không tự thực hiện destructive migration, force reset/clean, `npm audit fix --force` hay ghi đè từ MedAI.
- **Không sửa các module đang hoạt động** khi không có bằng chứng lỗi hoặc thiếu nghiệp vụ; chọn thay đổi nhỏ nhất.
- Không đưa `.env`, secrets, API keys, cookie, token, dữ liệu sức khỏe cá nhân lên Git, báo cáo, dịch vụ đám mây, hay stdout không được che.
- Không đánh đồng Unit/API/integration PASS với Browser PASS. Không đánh đồng AI safety test với chất lượng lâm sàng.
- Không tắt authentication, authorization, Origin allowlist, CSRF hoặc bảo mật production để vượt test. Chế độ registration cục bộ chỉ được áp dụng cho development có kiểm soát.
- Không tự chuyển Gate khi còn blocker hoặc chưa có chấp thuận. Không tự quyết định sử dụng dịch vụ tính phí.
- Không đặt tỷ lệ % bệnh, chẩn đoán xác định hoặc đơn thuốc cá nhân hóa khi chưa có cơ sở; AI luôn tự nhận là trợ lý thông tin, không thay thế bác sĩ.
- Luôn đặt disclaimer đã thống nhất dưới **mọi câu trả lời AI**; không đưa lỗi kỹ thuật vào lịch sử như lời khuyên sức khỏe.
- Không tự chạy hay copy code MedAI nếu license chưa được xác minh. README nói MIT nhưng thiếu LICENSE không đủ để khẳng định quyền.

## 3. Quy trình thực thi ngắn
1. **AUDIT có mục tiêu:** mở đúng module, tìm điểm phát sinh lỗi từ UI → request → middleware → route → AI/RAG → DB → response → render. Không lặp kiểm toán toàn dự án.
2. **REPRODUCE:** lưu bước tái hiện, actual/expected, console/network/status, môi trường, phiên bản, thời điểm.
3. **PLAN:** xác định nguyên nhân có bằng chứng, phạm vi sửa và rollback, các test cần chạy.
4. **CHECKPOINT:** kiểm tra backup cũ; sao lưu **những file thực sự sẽ sửa** và xác minh checksum. Không snapshot tràn lan có chứa thông tin nhạy cảm.
5. **IMPLEMENT:** tối thiểu, theo kiến trúc hiện tại; không hardcode câu trả lời để qua các ví dụ.
6. **TEST:** unit + integration + ít nhất một tình huống thật liên quan khi có thể; kiểm tra trước/sau và hồi quy.
7. **REVIEW:** như một người độc lập; kiểm tra thay đổi phụ, privacy, auth, regressions, ngữ cảnh tiếng Việt.
8. **DELIVER:** file thay đổi, nguyên nhân, test logs, bằng chứng người dùng, blocker, rollback path và Gate.

## 4. Điều hành theo Gate
- **Gate A — Core:** launcher, frontend/backend, đăng ký development, đăng nhập, chat Ollama, nhiều lượt, RAG/citation, lịch sử, guest limit, quyền sở hữu, medical safety. Gate A chỉ PASS khi có xác nhận trình duyệt (manual hoặc automated) và không còn lỗi P0 trọng yếu.
- **Gate B — Feature parity:** Settings (11 nhóm), consent/Memory CRUD/lock/export, Profile/Security, Chat Workspace, Feedback. Hoàn thiện thiếu hụt thực tế; tính năng đổi tên hội thoại là cải tiến tùy chọn, không coi là thiếu MedAI nếu tham chiếu không có.
- **Gate C — AI/RAG:** Vietnamese output, no raw English source fallback, retrieval correctness, nguồn Bộ Y tế hợp pháp nếu có, benchmark cố định, safety.
- **Gate D — Business/Admin:** Free/Premium server enforcement, usage token thực hay ước tính ghi đúng, PayPal **Sandbox** theo credentials có thật, RBAC Admin, privacy.
- **Gate E — Delivery:** UI polish, browser/manual QA, UML phản ánh code, hướng dẫn cài, báo cáo, demo, artifact cuối.
- Chỉ một Gate active; có thể chuẩn bị tài liệu cho Gate khác nhưng không tự triển khai vượt quyền phê duyệt.

## 5. Yêu cầu AI/RAG
- Intent gồm: greeting, unclear, general health, personal symptom, third-person, follow-up, emergency, topic change, out-of-scope.
- Trích xuất đồng thời nhiều thông tin trong một phát biểu (onset, severity, location, aggravating, negation). Có nhãn nguồn: *người dùng đã nói* vs *AI suy luận*.
- Không hỏi lại slot đã biết. Câu xác nhận ngắn phải liên hệ với câu hỏi đang chờ, nhưng kiểm tra câu chuyển chủ đề.
- Chỉ truy xuất RAG khi phù hợp; chỉ trích dẫn nguồn truy xuất thật. Nếu không có nguồn, nói đúng giới hạn; không hiện nguyên đoạn NHS tiếng Anh trong phản hồi tiếng Việt nếu không được yêu cầu.
- Với dấu hiệu nguy hiểm, ưu tiên hướng dẫn tìm hỗ trợ y tế phù hợp và ngắn gọn, không kéo dài hội thoại hỏi bệnh.
- Chất lượng được đánh giá bằng bộ ca đa dạng, không chỉ một vài câu đã dùng để sửa bug.

## 6. Bằng chứng kiểm thử
Báo cáo tách: `Unit`, `Integration`, `Live Ollama`, `API E2E`, `Automated Browser`, `Manual Browser`, `Security`, `Medical Review`. Kết quả có `PASS`, `FAIL`, `BLOCKED`, `NOT TESTED`. Ghi số lượng, môi trường, mã hash/commit nếu có, thời điểm, lệnh chạy và artifact. Không gộp các loại bài test có phạm vi khác nhau.

## 7. Browser automation
Nếu công cụ CDP báo `Page.enable`/host unavailable trước khi mở trang, ghi `BLOCKED`, không sửa React theo suy đoán. Có thể dùng Playwright runner độc lập nếu đã có và an toàn; nếu không, dùng checklist manual có ảnh, URL và thời điểm. Ghi riêng trạng thái guest/authenticated.

## 8. Báo cáo sau mỗi lần sửa
```text
Issue ID / Ưu tiên:
Tái hiện:
Root cause + evidence:
File đã sửa:
Test + kết quả (thực chạy):
Browser observation:
Ảnh hưởng bảo mật/dữ liệu:
Rollback:
Blockers:
Gate (không tự chuyển):
```

## 9. Knowledge base
Giữ `docs/engineering/` gồm ADR, API contract, architecture, issue log, evidence index, MedAI feature parity, RAG source/license registry, evaluation cases và release checklist. Không sửa lịch sử quyết định để hợp thức hóa thay đổi; thêm bản ghi quyết định mới.
