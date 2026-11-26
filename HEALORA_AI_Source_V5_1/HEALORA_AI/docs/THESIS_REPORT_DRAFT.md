# HEALORA AI — Đồ án II (bản thảo kỹ thuật)

**Trạng thái:** Bản thảo dựa trên mã nguồn hiện tại; cần chuyển sang biểu mẫu chính thức của trường.  
**Ngày chốt bằng chứng:** 25/11/2026.  
**Tên đề tài:** Nghiên cứu và xây dựng hệ thống trợ lý cung cấp thông tin sức khỏe thông minh sử dụng mô hình ngôn ngữ lớn kết hợp công nghệ RAG.

> Không tìm thấy mẫu báo cáo chính thức hoặc video demo trong danh sách tài liệu đã lập chỉ mục của workspace. Vì vậy tài liệu này không khẳng định đúng format trường. Không tự điền tên sinh viên, giảng viên, lớp, mã đề tài, chữ ký hoặc số liệu chưa đo.

## Tóm tắt

HEALORA AI là ứng dụng web tiếng Việt cung cấp thông tin sức khỏe tham khảo. Hệ thống dùng React/Vite, Node.js/Express, MongoDB, Ollama và RAG cục bộ. Thiết kế hỗ trợ tài khoản, lịch sử hội thoại theo chủ sở hữu và trí nhớ sức khỏe cá nhân chỉ khi người dùng đồng ý. Sản phẩm không phải thiết bị y tế, không chẩn đoán xác định, không kê đơn và không thay thế chuyên gia y tế.

## Chương 1 — Giới thiệu

### 1.1 Lý do chọn đề tài

Người dùng cần một giao diện tiếng Việt để tìm hiểu thông tin sức khỏe tham khảo. LLM tạo câu trả lời tự nhiên nhưng có thể sai hoặc bịa nguồn; đề tài kết hợp local inference, truy xuất tài liệu có provenance, kiểm tra đầu ra và công bố giới hạn sử dụng.

### 1.2 Mục tiêu và phạm vi

- Xây dựng web app React/Vite và REST API Express.
- Hỗ trợ tài khoản, phân quyền, hội thoại nhiều lượt và lưu lịch sử.
- Tích hợp Ollama local và local RAG có metadata nguồn.
- Quản lý Memory do người dùng tự khai báo: consent, mã hóa nội dung, xác nhận, lock/delete/export và cô lập theo owner.
- Không xây dựng mục tiêu chẩn đoán, điều trị, kê đơn, phần trăm bệnh hoặc xác nhận hiệu quả lâm sàng.

### 1.3 Yêu cầu phi chức năng

Bảo vệ session, Origin/CSRF và quyền sở hữu; không đưa secrets xuống Frontend; mọi phản hồi AI kèm MedicalDisclaimer; readiness phản ánh lỗi dependency; demo local không cần API trả phí.

## Chương 2 — Công nghệ và kiến trúc

Frontend React/Vite; Backend Node.js/Express; MongoDB qua Mongoose; inference/embedding qua Ollama; local corpus có kiểm tra hash, provenance, thời hạn rà soát và điều kiện sử dụng. Neo4j/GraphRAG không hoạt động trong cấu hình local đã kiểm chứng.

Sơ đồ kiến trúc, Use Case, Activity, Sequence, Deployment và mô hình dữ liệu nằm trong [FINAL_DELIVERY_TECHNICAL_PACK.md](engineering/FINAL_DELIVERY_TECHNICAL_PACK.md).

## Chương 3 — Nghiệp vụ và dữ liệu

### 3.1 Authentication và RBAC

Backend có luồng đăng ký/đăng nhập, session và middleware phân quyền. Vai trò được xác định phía Backend, không tin role từ Frontend. Integration suite kiểm tra Admin/User và truy cập chéo; việc này chưa thay cho browser acceptance.

### 3.2 Hội thoại

API chat kiểm tra request/identity/guest policy, định tuyến intent và chọn RAG/LLM khi phù hợp. Nội dung được lưu vào `conversations` theo `userId`; integration test đã xác minh lưu, tải và từ chối đọc chéo tài khoản.

### 3.3 Health Memory

`user_memories` lưu metadata và ciphertext; `user_memory_settings` lưu trạng thái consent/phạm vi. Trích xuất tự động chỉ tạo đề xuất pending từ trích dẫn nguyên văn của chính user, không tự xác nhận bệnh. Thu hồi consent tắt Memory/extraction và xóa dấu đồng ý hiện hành; entries đã lưu vẫn được giữ để user quản lý.

### 3.4 Collections chính

`users`, `conversations`, `auth_sessions`, `auth_challenges`, `email_verifications`, `user_memories`, `user_memory_settings`, `memoryaudits`, `usage_buckets`, `subscriptions`, `payments`, `feedbacks`, `system_logs`, `account_events`. Tên/field chi tiết xem trong Mongoose models và technical pack.

## Chương 4 — AI và RAG

Pipeline phân loại intent, duy trì context, truy xuất tài liệu local khi phù hợp, gọi Ollama, kiểm tra an toàn/ngôn ngữ/grounding/citation và gắn disclaimer. Khi output model không đạt validator, hệ thống dùng bản tóm tắt tiếng Việt đã rà soát nếu có tài liệu phù hợp; nếu không thì abstain. Metadata phân biệt fallback với output model.

Corpus hiện có hai bản tóm tắt HEALORA dựa trên trang NHS về headache và fever ở người lớn, có registry về nguồn, quyền tái sử dụng và ngày rà soát. Chưa tích hợp corpus Bộ Y tế Việt Nam; hai tài liệu không đủ để kết luận retrieval tổng quát.

## Chương 5 — Bảo mật và quyền riêng tư

Mã nguồn gồm request security, CORS allowlist với credentials, auth/session middleware, RBAC, rate limiting, public DTO, mã hóa Memory, export owner-scoped và no-store cho API riêng tư. Google/Facebook, SMTP thật, Turnstile production và PayPal Sandbox còn cần credentials/provider evidence; không tuyên bố các luồng đó đã nghiệm thu.

## Chương 6 — Kiểm thử và bằng chứng

Kết quả thực chạy ngày 25/11/2026:

| Kiểm thử | Kết quả | Giới hạn |
|---|---:|---|
| Backend Vitest | 352/352 PASS | Unit/API suite |
| MongoDB/Ollama integration | 22/22 PASS, `completed:true` | DB fixture cục bộ cô lập; Ollama thật; fixture được dọn sau chạy |
| Frontend Vitest | 60/60 PASS | Component/logic suite |
| Frontend build | PASS | Vite production build |
| Launcher/readiness | PASS, HTTP 200 | Local dependencies và frontend HTTP |
| Browser acceptance | BLOCKED / chưa Manual PASS | Không đồng nhất API test với click-through |

Các kết quả trên không phải đánh giá y khoa, không chứng minh hiệu quả lâm sàng và không nghiệm thu provider OAuth/email/payment thật.

## Chương 7 — Hạn chế và hướng phát triển

- Cần nghiệm thu Chrome/Edge cho đăng nhập, chat, reload history, Settings/Memory và Admin; Gate A chưa PASS.
- Settings và Memory có UI/API, nhưng toàn bộ thao tác chưa được người dùng xác nhận trên Browser.
- RAG chỉ có hai tài liệu đã rà soát; cần benchmark độc lập và nguồn tiếng Việt hợp pháp trước khi mở rộng.
- Chưa có benchmark công bằng với MedAI hoặc model khác.
- Google/Facebook, SMTP thật, Turnstile và PayPal Sandbox cần credentials/provider test.
- Cần mẫu báo cáo chính thức để chuyển sang đúng format; ảnh browser và video demo chưa được tạo.

## Kết luận

HEALORA AI hiện có kiến trúc web, local LLM/RAG, authentication, chat/history, Settings và Memory controls. Kiểm thử kỹ thuật có kết quả nêu trên, nhưng chưa có xác nhận Browser nên chưa tuyên bố Gate A hoặc toàn sản phẩm đã nghiệm thu. Sản phẩm được định vị là trợ lý thông tin sức khỏe tham khảo, không phải công cụ chẩn đoán.

## Tài liệu tham khảo

- Mã nguồn và tài liệu kỹ thuật HEALORA AI, truy cập 25/11/2026.
- NHS Headaches: https://www.nhs.uk/symptoms/headaches/.
- NHS High temperature (fever) in adults: https://www.nhs.uk/symptoms/fever-in-adults/.
- NHS Terms and Conditions: https://www.nhs.uk/our-policies/terms-and-conditions/.
- Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/.
