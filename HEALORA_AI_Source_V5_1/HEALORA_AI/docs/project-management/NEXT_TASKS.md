# HEALORA AI – NEXT 10 ACTIONABLE TASKS

### T01 — Cài dependencies đúng lockfile
- **Ưu tiên:** P0. **Trạng thái:** BLOCKED.
- **Vấn đề/bằng chứng:** npm run build: vite not found; npm test: vitest not found.
- **Thao tác:** npm ci tại root và back_end; lưu log và node_modules ngoài ZIP.
- **File/module:** package.json, package-lock.json, back_end/package.json, back_end/package-lock.json.
- **Phụ thuộc:** Node/npm và registry hoặc cache đủ gói.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `cd <project>; npm ci; cd back_end; npm ci`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T02 — Build Frontend React/Vite
- **Ưu tiên:** P0. **Trạng thái:** BLOCKED.
- **Vấn đề/bằng chứng:** npm run build exit 127.
- **Thao tác:** Sau T01 chạy npm run build, sửa lỗi thực tế.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `npm run build`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T03 — Kiểm thử Backend và khởi động Express
- **Ưu tiên:** P0. **Trạng thái:** BLOCKED.
- **Vấn đề/bằng chứng:** npm test exit 127; chưa có log khởi động.
- **Thao tác:** Chạy npm test và npm start sau T01, kiểm tra /api/monitoring/health.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `cd back_end; npm test; npm start`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T04 — MongoDB kết nối thực tế
- **Ưu tiên:** P0. **Trạng thái:** BLOCKED.
- **Vấn đề/bằng chứng:** Preflight: URI chưa được cấu hình.
- **Thao tác:** Tạo .env an toàn, khởi động MongoDB, thử kết nối + CRUD.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `node scripts/local-preflight.mjs; curl http://localhost:4000/api/monitoring/ready`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T05 — Ollama chat và embedding thật
- **Ưu tiên:** P0. **Trạng thái:** BLOCKED.
- **Vấn đề/bằng chứng:** Preflight chưa kết nối mô hình.
- **Thao tác:** Khởi động Ollama, pull 2 models, thử chat + embed.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `ollama list; ollama run qwen2.5:3b "Xin chào"`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T06 — API/auth/phân quyền hồi quy
- **Ưu tiên:** P1. **Trạng thái:** IMPLEMENTED.
- **Vấn đề/bằng chứng:** Có auth.routes.js, admin.routes.js, test files; chưa chạy Vitest.
- **Thao tác:** Test 401/403/IDOR, đăng ký/đăng nhập/đăng xuất.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `cd back_end; npm test -- auth.routes.test.js`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T07 — Hội thoại và lịch sử
- **Ưu tiên:** P1. **Trạng thái:** IMPLEMENTED.
- **Vấn đề/bằng chứng:** Có chat.routes.js và conversation.model.js, chưa E2E.
- **Thao tác:** Test tạo chat, lưu, đọc lại, xóa, cách ly người dùng.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `cd back_end; npm test -- chat.routes.test.js`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T08 — MedicalDisclaimer mọi ngữ cảnh
- **Ưu tiên:** P1. **Trạng thái:** IMPLEMENTED.
- **Vấn đề/bằng chứng:** Có component, static gate1 check PASS.
- **Thao tác:** Test UI streaming, lịch sử, copy/export và mobile.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `npm test -- MessageBubble`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T09 — Giới hạn chat khách và chống lạm dụng
- **Ưu tiên:** P1. **Trạng thái:** IMPLEMENTED.
- **Vấn đề/bằng chứng:** rateLimiters.js dùng req.ip; chưa E2E/proxy test.
- **Thao tác:** Test IP spoof/proxy, nhiều người dùng chung IP và rate-limit trả 429.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `cd back_end; npm test -- chat.routes.quota.test.js`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

### T10 — Thanh toán Sandbox/Free/Premium
- **Ưu tiên:** P1. **Trạng thái:** IMPLEMENTED.
- **Vấn đề/bằng chứng:** 6 cấu hình thanh toán PASS; chưa gọi PayPal Sandbox.
- **Thao tác:** Test create/capture/webhook idempotency và entitlement.
- **File/module:** src/, back_end/src/, scripts/ và cấu hình liên quan; xác định file cụ thể theo log mới.
- **Phụ thuộc:** T01 (cài deps) và dịch vụ cục bộ khi cần.
- **Lệnh kiểm thử dự kiến (chưa tự nhận PASS):** `node scripts/security-config-check.mjs; cd back_end; npm test -- payment.routes.test.js`.
- **Tiêu chí DONE:** Chạy được bài kiểm tra thực tế phù hợp và lưu exit code/log; không có lỗi nghiêm trọng trong phạm vi test.
- **Bằng chứng cần lấy:** stdout/stderr, exit code, timestamp, cấu hình đã được ẩn bí mật; E2E/video khi có giao diện.
- **Rủi ro:** môi trường khác nhau, credentials, dữ liệu và dịch vụ chưa chạy; không in secrets lên log.

**Địa điểm chạy:** T01–T03, T06–T10 có thể triển khai trên máy có npm dependencies và test tools; T04–T05 cần dịch vụ MongoDB/Ollama thực; laptop Windows phù hợp cho test tích hợp vì có quyền khởi động dịch vụ. Không yêu cầu mua API.
