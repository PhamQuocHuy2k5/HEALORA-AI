# HEALORA AI — GÓI BÀN GIAO PHẦN CÓ THỂ TRIỂN KHAI TẠI ĐÂY (25/11/2026)

**Tình trạng: BẢN THẢO KỸ THUẬT, KHÔNG PHẢI BẢN ĐỒ ÁN ĐÃ NGHIỆM THU.**

Đã kiểm tra trực tiếp mã nguồn **HEALORA_AI_Source_V5_1.zip** mà người dùng từng cung cấp, **MedChat_AI.zip** và video **medAI.mp4 (220 giây)**. Đây **không phải** workspace HEALORA hiện đang được Codex sửa trên ổ C. Những kết luận về code V5.1 chỉ xác thực cho snapshot đó; các kết quả mới nhất (352/352, 60/60, 22/22, readiness 200) được người dùng chép từ báo cáo Codex, không được kiểm tra lại trên máy trong lượt này.

Nội dung:
- `01_REPORT/HEALORA_AI_BAO_CAO_DA2_BAN_THAO.docx`: bản thảo báo cáo, Times New Roman 13, chưa theo mẫu DNC nào chưa xác minh, cần đối chiếu mã hiện tại và chèn minh chứng.
- `02_UML/`: sơ đồ Mermaid **có mã nguồn chỉnh sửa được** về use case, architecture, sequence chat, memory, deployment. Cần điều chỉnh theo code hiện tại.
- `03_DEMO/`: kịch bản quay video HEALORA 8–10 phút và checklist quay thật.
- `04_ACCEPTANCE/GATE_B_ACCEPTANCE.csv`: 32 kịch bản nghiệm thu thực tế, tất cả NOT TESTED, không có PASS giả.
- `05_CODE_MAP/G2_CODE_GAPS.md`: phát hiện có căn cứ từ V5.1, file path/endpoint cụ thể; cần xác minh lại trên bản mới trước khi sửa.
- `06_REFERENCE_NOTES/MEDAI_VIDEO_REFERENCE.md`: ghi chú có căn cứ từ video tham chiếu, không sao chép UI.

**Không chép đè thư mục dự án hiện tại.** Hãy dùng làm vật liệu chuẩn bị Gói 4 và checklist nghiệm thu Gói 2. Để sửa trực tiếp code mới nhất trong ChatGPT, phải có ZIP source hiện tại đã lược bỏ `.env`, dữ liệu thật, backup và `node_modules`, hoặc chạy Codex có quyền workspace.
