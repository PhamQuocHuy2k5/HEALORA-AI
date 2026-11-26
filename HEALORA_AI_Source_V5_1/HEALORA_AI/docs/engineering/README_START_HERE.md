# HEALORA AI — Engineering Kit (23/11/2026)

## Mục đích
Bộ tài liệu này hiện thực hóa MASTER DIRECTIVE – AI EXPERT LEVEL MAX thành quy tắc thực thi, tiêu chí nghiệm thu và bài đánh giá. Đây là **tài liệu được soạn trong ChatGPT**, KHÔNG phải kết quả kiểm thử mã nguồn HEALORA đang nằm trên laptop.

## Thành phần
1. `AGENTS.md` — quy tắc dành cho Codex/AI coding agent khi làm việc trong repository.
2. `ENGINEERING_PLAYBOOK.md` — lộ trình nâng chất lượng lập trình, AI, bảo mật, UI/UX và tự động hóa.
3. `HEALORA_PRIORITY_GATES.md` — đường găng và tiêu chí nghiệm thu cho dự án đến 27/11/2026.
4. `AI_EVALUATION_CASES.jsonl` — các trường hợp thử nghiệm hội thoại bằng tiếng Việt; bộ dữ liệu tổng hợp để kiểm tra hành vi, không phải kết quả đánh giá y khoa.
5. `PROJECT_KNOWLEDGE_TEMPLATE.md` — mẫu ADR, lỗi, bằng chứng, quyết định và lưu trữ tri thức dài hạn.

## Cách sử dụng an toàn
- Đặt `AGENTS.md` vào **gốc thư mục dự án HEALORA** để Codex tham khảo, nhưng **nếu đã có `AGENTS.md`, hãy đọc và hợp nhất; không ghi đè**.
- Đặt các tệp còn lại trong `docs/engineering/` hoặc một thư mục tài liệu tương đương.
- Trước khi chỉnh sửa, tạo checkpoint có thể khôi phục; loại trừ `.env`, token, secrets, dữ liệu sức khỏe thật.
- Bắt đầu bằng một lỗi người dùng tái hiện được; mỗi vòng sửa đổi gắn với bằng chứng và bài kiểm thử phù hợp.
- Nếu Browser E2E bằng CDP vẫn bị lỗi, nghiệm thu Chrome/Edge thủ công có ảnh và trạng thái riêng, **không báo Automated PASS**.

## Lệnh ngắn giao Codex sau khi đặt tài liệu
> Đọc `AGENTS.md`, `docs/engineering/HEALORA_PRIORITY_GATES.md` và `docs/engineering/AI_EVALUATION_CASES.jsonl` trước khi sửa. Không lặp audit tổng thể. Xử lý lỗi P0 đang có bằng chứng; sao lưu tệp liên quan, sửa tối thiểu, chạy kiểm thử liên quan và cập nhật báo cáo trạng thái. Không tự xóa dữ liệu, đổi kiến trúc hay chuyển Gate.

## Giới hạn
Bộ tài liệu không cấp quyền máy tính cho ChatGPT. Việc AI coding agent thực sự sửa code phụ thuộc quyền của Codex/Work trên máy và những tệp mà công cụ truy cập được. Tất cả nhãn `PASS` cần bằng chứng chạy hoặc nghiệm thu thực tế.
