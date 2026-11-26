# Gói 2 — Đối chiếu mã nguồn cụ thể (ảnh chụp HEALORA V5.1 cũ)

**Không phải xác nhận trạng thái bản Codex hiện tại.** Các nhận xét dưới đây được trích từ tệp mã nguồn có thật trong `HEALORA_AI_Source_V5_1.zip` đã tải vào ChatGPT.

| Hạng mục | File đã có trong snapshot | Phát hiện / điểm phải kiểm tra bản mới | Công việc tối ưu |
|---|---|---|---|
| Memory UI | `src/components/settings/MemoryTab.jsx` | Có form thêm, lấy danh sách, bật/tắt, khóa. Chưa chứng minh qua trình duyệt. | Kiểm tra tương tác thật, xử lý lỗi & làm mới state. |
| Memory API | `back_end/src/routes/memories.routes.js` | `GET /`, `GET/PATCH /settings`, `GET /export`, `POST /`, `DELETE /`, `PATCH/DELETE /:id`. Auth và query userId có mặt trong snapshot. | Viết test ownership A/B, lock, delete, export chỉ bằng test DB. |
| **Memory tự động** | `back_end/src/services/memory/memoryExtractor.js` | Snapshot V5.1 chặn extraction khi `!env.llmApiKey`, dù HEALORA dùng Ollama không có API key. Có nguy cơ chức năng tự ghi nhớ im lặng vô hiệu. | **Đối chiếu bản hiện tại:** nếu còn guard này, sửa để gọi Ollama cục bộ qua client hợp lệ; yêu cầu người dùng xác nhận trước ghi thông tin nhạy cảm. |
| **Xuất Memory** | `memories.routes.js` | Snapshot xuất `MedChat247` và filename `Ho_So_Tri_Nho_Y_Te_MedChat247.txt` dù nhãn HEALORA. | Kiểm tra brand mới; đổi nhãn/filename nếu còn sót, không đổi dữ liệu thật. |
| Settings | `src/components/SettingsModal.jsx`, `src/components/settings/*` | Snapshot có Account, Memory, Usage, Subscription, Payment, Help. | So với yêu cầu bản hiện tại 11 nhóm, kiểm tra từng nút có backend/save/error thật. |
| Account | `back_end/src/routes/account.routes.js` | Có `/plans`, `/usage`, `/name`, `/password`, `/delete` và các thao tác plan. `PATCH /plan` cấm nâng cấp Pro trực tiếp trong snapshot. | Kiểm thử bảo mật/validation trong test DB; không dùng tài khoản thật. |
| Payment | `back_end/src/routes/payment.routes.js` | Có luồng PayPal SDK; không chứng minh sandbox đang cấu hình hay thanh toán thật. | Nếu credentials sandbox không có, đánh dấu BLOCKED; không mock success thành VERIFIED. |
| Admin | `back_end/src/routes/admin.routes.js` | Có route tổng hợp, người dùng, hội thoại, feedback. | Kiểm tra RBAC trên API và UI; không hiển thị dữ liệu nhạy cảm quá mức. |
| Chat / History | `src/components/ChatView.jsx`, `back_end/src/routes/chat.routes.js`, `back_end/src/db/conversation.model.js` | Có tệp cho các luồng, chưa chứng minh browser persistence. | Hoàn tất reload, quyền sở hữu, context switching và disclaimer. |
| README / Report | `README.md` | Snapshot vẫn có tiêu đề MedAI, 9Router và thông tin hạ tầng MedAI không phản ánh Ollama local. | Viết lại README theo HEALORA thực tế; không sao chép các khẳng định về số liệu/chẩn đoán. |

## Thứ tự triển khai đề xuất trong Codex

1. Bảo vệ các chức năng đã PASS bằng snapshot/checkpoint hiện có.
2. Chạy read-only `rg` kiểm tra `memoryExtractor.js`, `memories.routes.js`, `SettingsModal.jsx` **trên workspace mới nhất**; nếu khác snapshot, tin bản mới nhất.
3. Chọn một lỗi cụ thể thật còn tồn tại và fix UI → API → MongoDB → test.
4. Không đổi file cùng tên từ ZIP V5.1 vào workspace mới, vì sẽ làm mất sửa đổi của Codex.
5. Ghi trạng thái `DELIVERED/PARTIAL/BLOCKED` kèm bằng chứng vào **tệp status hiện có**, không ghi đè.
