# HEALORA AI – TECHNICAL BLOCKERS

## B1 — Dependencies không cài (P0)
- Môi trường kiểm kê không có `node_modules` tại root và `back_end`.
- `npm run build` -> `vite: not found`; `npm test` backend -> `vitest: not found` (exit 127).
- **Không kết luận source có lỗi build** khi chưa cài deps.
- Khắc phục: chạy `npm ci` ở hai thư mục trên máy có truy cập registry; nếu lỗi, lưu log và xác minh Node engine/lockfile.

## B2 — Dịch vụ ngoài tiến trình chưa có bằng chứng (P0)
- MongoDB, Ollama (chat + embed), Neo4j, Redis, Docker không được khởi động/đo thành công trong lần này.
- Khắc phục: cấu hình `.env` theo `.env.example`, khởi động services, chạy `node scripts/local-preflight.mjs` và readiness endpoint; lưu HTTP status / log.

## B3 — AI RAG và nguồn y khoa (P1)
- Có mã GraphRAG nhưng chưa có dữ liệu/đánh giá chứng minh trích dẫn Bộ Y tế/WHO đúng hoặc an toàn.
- Khắc phục: thẩm định nguồn/quyền sử dụng, lập chỉ mục tài liệu, đánh giá câu trả lời theo tập kiểm thử có nhãn ở giai đoạn phù hợp.

## B4 — License và security audit (P0)
- README có metadata `license: mit` nhưng không thấy LICENSE trong ZIP. Chưa audit đầy đủ thư viện và tuyến API ở runtime.
- Khắc phục: đối chiếu kho gốc, tạo danh mục cấp phép và ghi công đúng, chạy `npm audit`/kiểm thử phân quyền khi online.

## B5 — Giới hạn phạm vi y khoa (P1)
- Component `MedicalDisclaimer.jsx` tồn tại nhưng chưa có E2E streaming/history/export; chưa có chuyên gia độc lập thẩm định nội dung y khoa.
- Khắc phục: test tự động trong frontend và review an toàn y khoa trước triển khai công khai.
