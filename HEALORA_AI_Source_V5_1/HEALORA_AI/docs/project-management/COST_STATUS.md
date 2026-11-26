# HEALORA AI – COST STATUS (DEVELOPMENT)

**Mục tiêu:** 0 VNĐ mua phần mềm, API, hosting hoặc dịch vụ bắt buộc khi phát triển, không tính điện/Internet/phần cứng đã có.

| Thành phần | Định hướng chi phí | Tình trạng kiểm chứng |
|---|---|---|
| React, Vite, Express, Vitest | Công cụ miễn phí theo giấy phép tương ứng | Package manifests hiện có; chưa audit license phụ thuộc |
| Ollama + Qwen/nomic-embed-text | Chạy cục bộ, không cần API trả phí | Cấu hình tồn tại, chưa chạy thử; cần kiểm tra license riêng của model |
| MongoDB Community | Tự host không cần đăng ký dịch vụ cloud | Chưa kiểm tra runtime / giấy phép phiên bản cụ thể |
| Neo4j Community | Tự host không cần dịch vụ Aura | Docker config có neo4j; chưa kiểm thử runtime và license |
| Redis tự host | Không có phí thuê cloud | Có trong compose, chưa nghiệm thu |
| PayPal Sandbox | Không cần giao dịch thật để demo | 6 kiểm thử cấu hình PASS; chưa gọi sandbox thực tế |
| SMTP | Mailpit cục bộ đề xuất | Chưa xác minh tích hợp |
| Google login / OpenRouter / 9Router / UMLS | Tùy chọn hoặc tích hợp cũ có thể kéo theo hạn mức/chi phí/đăng ký | Cần làm inventory từng đường gọi; không coi là free mặc định |
| Tên miền / VPS | Không dùng trong local demo | Chưa phát sinh nhu cầu mua |

**Kết luận:** Chưa phát sinh chi phí mua dịch vụ trong lượt này; **chưa thể chứng nhận toàn bộ ứng dụng 0 VNĐ bắt buộc** trước khi kiểm toán đường gọi API, license và chạy tích hợp.
