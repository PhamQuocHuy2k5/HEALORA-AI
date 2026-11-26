export function KnowledgePanel({ catalog }) {
  return <section className="tab-pane governance-panel">
    <header className="pane-header"><div><p className="eyebrow">HEALORA AI / KNOWLEDGE BASE</p><h1>Danh mục kiến thức</h1><p>Tài liệu đang được quản lý trong kho RAG cục bộ đã rà soát.</p></div></header>
    <div className="governance-note"><strong>Cấu hình truy xuất: {catalog.configuredProvider}</strong><p>Danh mục chỉ đọc. Tài liệu mới cần được kiểm tra quyền sử dụng, phiên bản, phạm vi và nội dung trước khi nạp. Không có chức năng nhập dữ liệu mô phỏng.</p></div>
    <div className="knowledge-cards">{catalog.documents.map(doc => <article className="card-box" key={doc.id}>
      <span className="knowledge-tag">{doc.license}</span><h2>{doc.title}</h2><p>{doc.scope}</p>
      <dl><div><dt>Phiên bản gốc</dt><dd>{doc.sourceVersion}</dd></div><div><dt>Kiểm tra quyền sử dụng</dt><dd>{doc.rightsReviewedAt}</dd></div><div><dt>Thời điểm truy xuất</dt><dd>{new Date(doc.retrievedAt).toLocaleDateString('vi-VN')}</dd></div><div><dt>Hạn rà soát</dt><dd>{new Date(doc.reviewBy).toLocaleDateString('vi-VN')}</dd></div></dl>
      <div className="knowledge-links"><a href={doc.url} target="_blank" rel="noopener noreferrer">Mở tài liệu gốc ↗</a><a href={doc.licenseUrl} target="_blank" rel="noopener noreferrer">Giấy phép ↗</a><a href={doc.termsUrl} target="_blank" rel="noopener noreferrer">Điều khoản ↗</a></div>
    </article>)}</div>
  </section>
}

export function EvaluationPanel({ evaluation: data }) {
  return <section className="tab-pane governance-panel">
    <header className="pane-header"><div><p className="eyebrow">HEALORA AI / AI EVALUATION</p><h1>Theo dõi hoạt động AI</h1><p>Nhật ký RAG đã ghi nhận trong {data.windowDays} ngày, không phải đánh giá hiệu quả lâm sàng.</p></div></header>
    <div className="governance-note"><strong>Chưa được kiểm định lâm sàng</strong><p>Số lượt có nguồn và đánh giá hữu ích là chỉ báo vận hành. Chúng không đo độ chính xác y khoa hay xác suất mắc bệnh. Bản ghi cũ thiếu cờ tạo câu trả lời được thống kê riêng.</p></div>
    <div className="overview-cards">{[
      ['Lượt trả lời AI cục bộ được ghi nhận', data.requests], ['Lượt kèm nguồn truy xuất', data.withSources],
      ['Lượt không truy xuất được nguồn', data.withoutSources ?? 0], ['Lượt AI từ chối trả lời', data.abstentions],
      ['Lượt cũ chưa có cờ tạo câu trả lời', data.generationUnknown],
      ['Đánh giá hữu ích', data.ratings.helpful], ['Đánh giá chưa hữu ích', data.ratings.notHelpful],
    ].map(([label, value]) => <article className="overview-card" key={label}><span className="card-label">{label}</span><h2>{value}</h2></article>)}</div>
    <div className="card-box evaluation-models"><h2>Mô hình trong nhật ký</h2>{data.models.length ? <ul>{data.models.map(item => <li key={item.model}><span>{item.model}</span><strong>{item.requests} lượt</strong></li>)}</ul> : <p>Chưa có nhật ký RAG để tổng hợp.</p>}<p>Phản hồi trung bình: {data.averageDurationMs == null ? 'Chưa có dữ liệu' : `${data.averageDurationMs} ms`}</p><small>Cập nhật: {new Date(data.generatedAt).toLocaleString('vi-VN')}</small></div>
  </section>
}
