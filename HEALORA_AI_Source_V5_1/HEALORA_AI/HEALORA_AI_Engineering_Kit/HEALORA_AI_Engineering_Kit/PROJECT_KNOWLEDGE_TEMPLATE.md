# HEALORA AI — Project Knowledge & Evidence Templates

Tài liệu mẫu, không phải lịch sử triển khai thật.

## 1. ADR — Quyết định kiến trúc
```markdown
# ADR-0001: [Tên quyết định]
Ngày: YYYY-MM-DD | Trạng thái: Proposed / Accepted / Superseded
Bối cảnh và vấn đề:
Các lựa chọn:
Quyết định:
Tại sao phù hợp hơn:
Hệ quả/Trade-offs:
Yêu cầu kiểm thử:
Rollback:
Dẫn nguồn / Evidence:
Người phê duyệt:
```

## 2. Issue evidence record
```markdown
ID: BUG-XXX
Ngày / máy / environment:
Ảnh/Video/log URL (không chứa secrets):
Mô tả tái hiện:
Expected:
Actual:
HTTP code/request ID:
Root cause đã xác minh:
Files ảnh hưởng:
Test trước sửa:
Thay đổi tối thiểu:
Test sau sửa:
Browser: PASS / FAIL / BLOCKED / NOT TESTED
Rollback:
Trạng thái Gate:
```

## 3. Feature parity MedAI
```markdown
| ID | MedAI behavior (đường dẫn code nguồn) | HEALORA module | UI | API | DB | Bằng chứng | Gap | Quyết định |
|---|---|---|---|---|---|---|---|---|
| CHAT-01 | ... | ... | ... | ... | ... | ... | ... | ... |
```

Chỉ đối chiếu chức năng quan sát/đọc được; tách **powerpoint claim** khỏi **source verified** và **running verified**. Tài sản/source chưa có license rõ ràng chỉ được dùng làm tham chiếu phân tích.

## 4. RAG source registry
```markdown
| Document ID | Title | Publisher | Official URL | Version/date | License/rights checked | Last verified | Content hash | Ingest status | Reviewer |
|---|---|---|---|---|---|---|---|---|---|
```

`Ingest status`: `METADATA_ONLY`, `LICENSE_VERIFIED`, `INDEXED`, `RETIRED`. Không nhập toàn văn nếu chưa có quyền tái sử dụng phù hợp.

## 5. Model evaluation report
```markdown
Experiment ID:
Baseline model + exact tag:
New model/change:
Hardware / threads / GPU / RAM:
Dataset ID + freeze date + total N:
Intents/slots/retrieval/safety rubric:
Sampling/labeling method:
Metrics before/after (numerator and denominator):
Latency p50/p95:
Failures and counterexamples:
Safety review (expert review if available):
Decision: KEEP BASELINE / ACCEPT / REJECT / MORE DATA
```

## 6. Release and backup manifest
```markdown
Release name/date:
Source state: Git commit/hash or SHA manifest
Backup location (không chứa dữ liệu nhạy cảm):
SHA-256 verification:
MongoDB data strategy: untouched / isolated fixture / separately authorized backup
Setup command:
Run command:
Test command:
Browser/manual acceptance:
Known limitations:
Rollback instructions:
Sign-off:
```

## 7. Cây thư mục khuyến nghị
```text
project-root/
  AGENTS.md                 # nếu chưa tồn tại; nếu có hãy merge
  docs/
    engineering/
      ENGINEERING_PLAYBOOK.md
      HEALORA_PRIORITY_GATES.md
      AI_EVALUATION_CASES.jsonl
      PROJECT_KNOWLEDGE_TEMPLATE.md
    adr/
    evidence/               # chỉ ảnh/log đã che thông tin nhạy cảm
    architecture/
    api/
    rag-sources/
    qa/
  back_end/
  src/
```

## 8. Chính sách ghi nhớ
- Ghi quyết định kỹ thuật và chứng cứ, không lưu token, cookie, ảnh chụp hồ sơ y tế thật hoặc bản sao DB ứng dụng.
- Giữ ngày và nguồn để không biến ghi chú cũ thành khẳng định hiện thời.
- Khi một quyết định thay đổi, tạo ADR mới thay vì xóa dấu vết lịch sử.
