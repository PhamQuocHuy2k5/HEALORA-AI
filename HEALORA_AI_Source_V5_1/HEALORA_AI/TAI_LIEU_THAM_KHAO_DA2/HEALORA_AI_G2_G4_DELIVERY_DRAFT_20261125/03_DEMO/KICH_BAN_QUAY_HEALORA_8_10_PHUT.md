# HEALORA AI — KỊCH BẢN DEMO THẬT 8–10 PHÚT (BẢN THẢO)

**Cấm sử dụng cảnh quay MedAI thay HEALORA.** Trước khi ghi hình: mở tài khoản demo, dữ liệu sức khỏe hoàn toàn giả lập, tắt thông báo máy tính, không để lộ mật khẩu/.env. Những luồng chưa hoạt động được đánh dấu SKIP và có thuyết minh trung thực; không dựng giả kết quả.

| Mốc | Trên màn hình | Lời nói tham khảo | Minh chứng |
|---|---|---|---|
| 0:00–0:40 | Tiêu đề HEALORA, logo V64 | Giới thiệu mục tiêu trợ lý **thông tin sức khỏe**, không chẩn đoán thay bác sĩ. | Ảnh màn hình đầu. |
| 0:40–1:25 | Terminal `RUN_HEALORA.bat --no-browser`; web | Cho thấy kiến trúc chạy cục bộ: MongoDB, Ollama, Express, Vite. | Terminal đã che đường dẫn nhạy cảm, URL. |
| 1:25–2:10 | Đăng nhập bằng tài khoản test | Đăng nhập bảo vệ quyền sở hữu hội thoại. | Trước/sau login, không lộ password. |
| 2:10–3:20 | Chat `Sốt là gì?` | Phân biệt hỏi kiến thức và khai báo triệu chứng; kiểm tra câu trả lời tiếng Việt, nguồn nếu xác minh được, disclaimer. | Ảnh câu trả lời thật. |
| 3:20–4:35 | `Tôi bị đau đầu` → `Mới hôm qua` → `Đau mức vừa` | AI khai thác ngữ cảnh nhiều lượt nhưng không tự kết luận bệnh. | Trọn chuỗi tin nhắn. |
| 4:35–5:15 | `Sốt là gì?` sau đoạn triệu chứng | AI chuyển chủ đề, không mang dữ kiện đau đầu vào câu hỏi kiến thức chung. | Ảnh trước/sau. |
| 5:15–5:55 | Tải lại F5, tìm và mở hội thoại | Chứng minh lưu lịch sử có quyền sở hữu. | Trước/sau reload. |
| 5:55–7:10 | Settings → Memory (chỉ dữ liệu giả) | Chứng minh opt-in, thêm/sửa/khóa/xóa/xuất nếu hoạt động. Không đưa dữ liệu y tế thật. | Cảnh thao tác từng bước. |
| 7:10–8:05 | Settings → Usage, Subscription, Payment | Mô tả gói Free và giới hạn, chỉ minh họa PayPal Sandbox nếu có cấu hình và test thật. | Màn hình trạng thái đúng thực tế. |
| 8:05–9:00 | Admin Dashboard bằng Admin test hợp lệ | User bị chặn truy cập admin, Admin thấy dữ liệu được phép. | Trình duyệt thử User/Admin riêng. |
| 9:00–9:40 | Kiến trúc + bảng kiểm thử | Trình bày Ollama cục bộ, RAG nguồn có kiểm duyệt; nêu rõ bài test đã chạy và Browser E2E còn blocked nếu chưa nghiệm thu. | Tài liệu bản mới. |
| 9:40–10:00 | Kết luận | Tóm tắt điểm mạnh, hạn chế, hướng phát triển; khẳng định hệ thống hỗ trợ tham khảo, không thay thế bác sĩ. | Màn hình kết thúc. |

## Kế hoạch dự phòng an toàn

- Không mở được website: trình bày log lỗi và quá trình xử lý, không tuyên bố demo live thành công.
- Ollama chậm: dùng câu hỏi ngắn đã kiểm tra trước, không chỉnh sửa hoặc giả lập video trả lời.
- RAG chưa duyệt: hiển thị trạng thái chưa sẵn sàng, không mạo nhận citation.
- PayPal chưa có Sandbox: hiển thị `BLOCKED/NOT CONFIGURED`, không dựng giao dịch giả.
- Không có quyền quay: quay bằng OBS hoặc công cụ quay màn hình Windows trong môi trường của người dùng. File này là **kịch bản**, không phải MP4 sản phẩm.
