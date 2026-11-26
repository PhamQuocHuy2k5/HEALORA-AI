# HEALORA AI – TASK BACKLOG

| ID | Công việc | Trạng thái | Ưu tiên | Bằng chứng | Bước tiếp theo |
|---|---|---|---|---|---|
| T01 | Cài dependencies đúng lockfile | BLOCKED | P0 | npm run build: vite not found; npm test: vitest not found | npm ci tại root và back_end; lưu log và node_modules ngoài ZIP |
| T02 | Build Frontend React/Vite | BLOCKED | P0 | npm run build exit 127 | Sau T01 chạy npm run build, sửa lỗi thực tế |
| T03 | Kiểm thử Backend và khởi động Express | BLOCKED | P0 | npm test exit 127; chưa có log khởi động | Chạy npm test và npm start sau T01, kiểm tra /api/monitoring/health |
| T04 | MongoDB kết nối thực tế | BLOCKED | P0 | Preflight: URI chưa được cấu hình | Tạo .env an toàn, khởi động MongoDB, thử kết nối + CRUD |
| T05 | Ollama chat và embedding thật | BLOCKED | P0 | Preflight chưa kết nối mô hình | Khởi động Ollama, pull 2 models, thử chat + embed |
| T06 | API/auth/phân quyền hồi quy | IMPLEMENTED | P1 | Có auth.routes.js, admin.routes.js, test files; chưa chạy Vitest | Test 401/403/IDOR, đăng ký/đăng nhập/đăng xuất |
| T07 | Hội thoại và lịch sử | IMPLEMENTED | P1 | Có chat.routes.js và conversation.model.js, chưa E2E | Test tạo chat, lưu, đọc lại, xóa, cách ly người dùng |
| T08 | MedicalDisclaimer mọi ngữ cảnh | IMPLEMENTED | P1 | Có component, static gate1 check PASS | Test UI streaming, lịch sử, copy/export và mobile |
| T09 | Giới hạn chat khách và chống lạm dụng | IMPLEMENTED | P1 | rateLimiters.js dùng req.ip; chưa E2E/proxy test | Test IP spoof/proxy, nhiều người dùng chung IP và rate-limit trả 429 |
| T10 | Thanh toán Sandbox/Free/Premium | IMPLEMENTED | P1 | 6 cấu hình thanh toán PASS; chưa gọi PayPal Sandbox | Test create/capture/webhook idempotency và entitlement |
| T11 | Kiểm toán bảo mật sâu và giấy phép | IN PROGRESS | P0 | README khai báo MIT, ZIP thiếu LICENSE; không có dependency audit online | Xác minh license upstream và thư viện, audit routes và npm audit khi online |
| T12 | GraphRAG và tài liệu Bộ Y tế/WHO | IMPLEMENTED | P1 | Có graphrag code; chưa có bằng chứng chỉ mục nguồn y khoa chính thức | Xác minh dataset, quyền dùng, citations và các chỉ số retrieval |
| T13 | Neo4j/Redis và docker compose | BLOCKED | P1 | Compose khai báo dịch vụ, không có Docker runtime đã chạy | docker compose config; docker compose up; kiểm tra health |
| T14 | UI/UX redesign, responsive, accessibility | TODO | P2 | Có UI React, chưa có bằng chứng redesign hoàn chỉnh | Thiết kế theo DESIGN.md khi tới stage 9, test viewport |
| T15 | UML/SRS/báo cáo Đồ án II | TODO | P3 | Có kế hoạch triển khai nhưng chưa thấy UML/ SRS nghiệm thu | Viết sau khi requirements và kiến trúc được xác nhận |

## Quy tắc
DONE chỉ khi có log kiểm thử PASS phù hợp; IMPLEMENTED không đồng nghĩa hoàn thành. Lỗi chỉ nêu như rủi ro nếu chưa tái hiện. P2/P3 chưa chuyển giai đoạn trước Gate 1 APPROVED.
