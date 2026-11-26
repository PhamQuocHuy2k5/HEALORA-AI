import BrandLogo from './BrandLogo'
import { BRAND } from '../constants/brand'
import { CheckIcon, MessageSquareIcon, SearchIcon, ShieldCheckIcon, BrainIcon, FileTextIcon, LockIcon } from './Icons'
import MedicalDisclaimer from './MedicalDisclaimer'
import './LandingPage.css'

export default function LandingPage({ onStart, onOpenAuth, onToggleLang, lang = 'vi', account, onAdmin }) {
  const en = lang === 'en'
  const features = [
    [MessageSquareIcon, en ? 'A conversation that listens' : 'Trò chuyện có ngữ cảnh', en ? 'Clarifying questions help you describe age, timing and the impact on daily life.' : 'Câu hỏi bổ sung giúp làm rõ tuổi, thời gian xuất hiện và ảnh hưởng đến sinh hoạt.'],
    [SearchIcon, en ? 'References within reach' : 'Nguồn tham khảo rõ ràng', en ? 'Read the original references used in an answer. Missing coverage is stated explicitly.' : 'Mở tài liệu gốc được truy xuất trong câu trả lời. Phạm vi chưa có nguồn được nói rõ.'],
    [FileTextIcon, en ? 'Your conversation history' : 'Lịch sử của riêng bạn', en ? 'Sign in to save, search and revisit your conversations.' : 'Đăng nhập để lưu, tìm kiếm và xem lại các cuộc trò chuyện của bạn.'],
    [BrainIcon, en ? 'Local AI architecture' : 'Kiến trúc AI cục bộ', en ? 'Ollama and reviewed local documents support the reference information workflow.' : 'Ollama kết hợp tài liệu cục bộ đã rà soát để hỗ trợ luồng thông tin tham khảo.'],
    [LockIcon, en ? 'Account controls' : 'Chủ động quản lý tài khoản', en ? 'Manage your profile, password and signed-in sessions in Settings.' : 'Quản lý hồ sơ, mật khẩu và các phiên đăng nhập trong phần Cài đặt.'],
    [ShieldCheckIcon, en ? 'Visible medical limits' : 'Giới hạn y khoa minh bạch', en ? 'Every AI answer carries a medical disclaimer. No unvalidated disease probabilities.' : 'Câu trả lời AI luôn có lưu ý y khoa. Không hiển thị xác suất mắc bệnh chưa được kiểm định.'],
  ]
  const steps = en ? [
    ['01', 'Share your question', 'Describe what you want to understand in your own words.'],
    ['02', 'Clarify and retrieve', 'HEALORA asks for missing details and looks for relevant reviewed documents.'],
    ['03', 'Read with context', 'Check the explanation and its references. Prepare questions for a health professional.'],
  ] : [
    ['01', 'Chia sẻ điều bạn băn khoăn', 'Mô tả câu hỏi hoặc điều đang cảm nhận bằng ngôn ngữ của bạn.'],
    ['02', 'Làm rõ và tìm tài liệu', 'HEALORA hỏi thêm thông tin còn thiếu và truy xuất tài liệu phù hợp đã được rà soát.'],
    ['03', 'Đọc, đối chiếu, hiểu rõ hơn', 'Kiểm tra lời giải thích cùng nguồn tham khảo và chuẩn bị câu hỏi cho nhân viên y tế.'],
  ]
  const faqs = en ? [
    ['Does HEALORA diagnose conditions?', 'No. HEALORA provides general reference information. It does not diagnose, prescribe treatment or replace a healthcare professional.'],
    ['What happens when no source matches?', 'HEALORA states that no relevant reviewed source is available instead of filling the gap with an ungrounded medical explanation.'],
    ['What does the knowledge base cover?', 'Current reviewed references cover headache information and fever in adults. Coverage is limited. Adult-only references must not be applied to children.'],
    ['Do I need an account?', 'You can open the workspace without signing in. An account is required to save server-side history and submit feedback.'],
    ['Are social sign-in and email verification available?', 'Availability depends on actual server configuration. Google, Facebook, CAPTCHA and email verification remain unavailable when credentials are missing. Success is never simulated.'],
  ] : [
    ['HEALORA có chẩn đoán bệnh không?', 'Không. HEALORA cung cấp thông tin tham khảo tổng quát, không chẩn đoán, kê đơn hay thay thế chuyên gia y tế.'],
    ['Khi không tìm được tài liệu phù hợp thì sao?', 'HEALORA thông báo chưa có nguồn đã rà soát phù hợp, thay vì tự bổ sung lời giải thích y khoa không có căn cứ truy xuất.'],
    ['Nguồn kiến thức hiện bao phủ những gì?', 'Nguồn hiện tập trung vào thông tin đau đầu và sốt ở người lớn. Phạm vi còn hạn chế; tài liệu người lớn không được áp dụng cho trẻ em.'],
    ['Tôi có cần tài khoản không?', 'Bạn có thể vào không gian trò chuyện khi chưa đăng nhập. Tài khoản cần thiết để lưu lịch sử trên máy chủ và gửi đánh giá phản hồi.'],
    ['Đăng nhập mạng xã hội và xác minh email đã dùng được chưa?', 'Tính khả dụng phụ thuộc cấu hình thực tế của máy chủ. Google, Facebook, CAPTCHA và xác minh email chưa khả dụng khi thiếu credentials; hệ thống không mô phỏng đăng nhập hay gửi email thành công.'],
  ]
  return <main className="landing v64-landing">
    <a className="skip-link" href="#landing-content">{en ? 'Skip to content' : 'Đến nội dung chính'}</a>
    <header className="landing-nav">
      <a href="/" className="landing-brand" aria-label="HEALORA AI"><BrandLogo size={210} /></a>
      <nav aria-label={en ? 'Main navigation' : 'Điều hướng chính'}>
        <a className="landing-nav__section" href="#features">{en ? 'Features' : 'Tính năng'}</a>
        <a className="landing-nav__section" href="#sources">{en ? 'Knowledge sources' : 'Nguồn kiến thức'}</a>
        <a className="landing-nav__section" href="#faq">FAQ</a>
        <button className="landing-language" onClick={onToggleLang} aria-label={en ? 'Switch to Vietnamese' : 'Chuyển sang tiếng Anh'}>{en ? 'VI' : 'EN'}</button>
        {account?.role === 'admin' && <button className="btn btn--secondary" onClick={onAdmin}>Dashboard</button>}
        {!account && <button className="btn btn--secondary landing-signin" onClick={() => onOpenAuth?.('signin')}>{en ? 'Sign in' : 'Đăng nhập'}</button>}
        <button className="btn btn--primary" onClick={onStart}>{en ? 'Open workspace' : 'Trò chuyện ngay'} <span aria-hidden="true">↗</span></button>
      </nav>
    </header>
    <section id="landing-content" className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-hero__copy">
        <p className="landing-pill"><span aria-hidden="true" />{en ? 'HEALTH KNOWLEDGE, WITH CONTEXT' : 'TRI THỨC SỨC KHỎE CÓ NGỮ CẢNH'}</p>
        <h1 id="landing-title">{en ? <>Understand health <em>more intelligently with AI.</em></> : <>Hiểu sức khỏe<br /><em>thông minh hơn với AI.</em></>}</h1>
        <p className="landing-lead">{en ? 'HEALORA AI is a health information assistant combining large language models with RAG to help you explore symptoms, ask questions and cross-check reference sources.' : 'HEALORA AI là trợ lý cung cấp thông tin sức khỏe ứng dụng mô hình ngôn ngữ lớn kết hợp công nghệ RAG, hỗ trợ tìm hiểu triệu chứng, giải đáp thắc mắc và đối chiếu nguồn thông tin tham khảo.'}</p>
        <div className="landing-actions"><button className="btn btn--primary" onClick={onStart}>{en ? 'Start a conversation' : 'Bắt đầu trò chuyện'} <span aria-hidden="true">→</span></button><a href="#approach">{en ? 'See how it works' : 'Khám phá cách hoạt động'} ↘</a></div>
        <div className="landing-hero__checks"><span><CheckIcon />{en ? 'References included' : 'Có nguồn tham khảo'}</span><span><CheckIcon />{en ? 'Clear medical limits' : 'Giới hạn y khoa rõ ràng'}</span></div>
      </div>
      <div className="landing-workspace" aria-label={en ? 'Workflow illustration, not a live consultation' : 'Minh họa luồng trò chuyện, không phải phiên tư vấn thực tế'}>
        <div className="preview-windowbar"><div aria-hidden="true"><i /><i /><i /></div><span>{en ? 'WORKFLOW ILLUSTRATION' : 'MINH HỌA LUỒNG TRÒ CHUYỆN'}</span><ShieldCheckIcon /></div>
        <div className="preview-content">
          <aside className="preview-sidebar" aria-hidden="true"><BrandLogo variant="icon" size={38} decorative /><span /><span /><span /><div /></aside>
          <div className="preview-chat">
            <div className="preview-chat__identity"><BrandLogo variant="icon" size={30} /><div><strong>HEALORA AI</strong><small>{en ? 'Reference information assistant' : 'Trợ lý thông tin tham khảo'}</small></div></div>
            <p className="preview-user">{en ? 'I would like to understand headaches.' : 'Tôi muốn tìm hiểu thông tin về đau đầu.'}</p>
            <div className="preview-reply"><span className="preview-step">01 · {en ? 'CLARIFY' : 'LÀM RÕ THÔNG TIN'}</span><p>{en ? 'How old are you? When did this start, and how does it affect your daily activities?' : 'Bạn bao nhiêu tuổi? Triệu chứng bắt đầu khi nào và ảnh hưởng đến sinh hoạt ra sao?'}</p></div>
            <div className="preview-retrieval"><SearchIcon /><div><strong>02 · {en ? 'RETRIEVE REFERENCES' : 'TRUY XUẤT TÀI LIỆU'}</strong><span>{en ? 'Relevant reviewed documents' : 'Tài liệu phù hợp đã được rà soát'}</span></div><CheckIcon /></div>
            <div className="preview-reply"><span className="preview-step preview-step--teal">03 · {en ? 'EXPLAIN WITH SOURCES' : 'GIẢI THÍCH CÓ DẪN NGUỒN'}</span><p>{en ? 'The answer links its retrieved references and states the limits of the available information.' : 'Câu trả lời kèm liên kết tài liệu đã truy xuất và nêu rõ giới hạn của thông tin hiện có.'}</p><span className="preview-reference"><FileTextIcon />{en ? 'Original reference ↗' : 'Tài liệu tham khảo gốc ↗'}</span></div>
            <MedicalDisclaimer lang={lang} />
          </div>
        </div>
      </div>
    </section>
    <section id="features" className="landing-section">
      <div className="landing-section-heading"><p className="eyebrow">{en ? 'DESIGNED AROUND YOUR QUESTIONS' : 'THIẾT KẾ XOAY QUANH CÂU HỎI CỦA BẠN'}</p><h2>{en ? 'A clearer way to explore health information.' : 'Một cách rõ ràng hơn để tìm hiểu sức khỏe.'}</h2><p>{en ? 'From the first question to the original reference, each step has a purpose.' : 'Từ câu hỏi đầu tiên đến tài liệu gốc, mỗi bước đều có mục đích.'}</p></div>
      <div className="landing-features">{features.map(([Icon, title, text], i) => <article key={title}><span className={`feature-icon feature-icon--${i % 2 ? 'teal' : 'blue'}`}><Icon /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    <section id="approach" className="landing-section landing-process">
      <div className="landing-section-heading"><p className="eyebrow">{en ? 'HOW HEALORA WORKS' : 'HEALORA AI HOẠT ĐỘNG NHƯ THẾ NÀO'}</p><h2>{en ? 'Your words. Relevant context. Clear references.' : 'Lắng nghe. Làm rõ. Đối chiếu nguồn.'}</h2></div>
      <ol>{steps.map(([number, title, text]) => <li key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></li>)}</ol>
    </section>
    <section className="landing-section landing-technology">
      <div><p className="eyebrow">LLM + RAG</p><h2>{en ? 'Language intelligence, connected to reviewed documents.' : 'Khả năng ngôn ngữ, kết nối cùng tài liệu đã rà soát.'}</h2><p>{en ? 'The language model helps explain information. Retrieval supplies relevant reference material. When coverage is missing, the system abstains from an unsupported medical explanation.' : 'Mô hình ngôn ngữ hỗ trợ diễn đạt thông tin. RAG truy xuất nội dung tham khảo phù hợp. Khi thiếu nguồn, hệ thống từ chối đưa ra lời giải thích y khoa không có căn cứ truy xuất.'}</p><a href="#sources">{en ? 'Explore source coverage' : 'Xem phạm vi nguồn hiện có'} →</a></div>
      <div className="technology-flow" aria-label={en ? 'Retrieval architecture' : 'Kiến trúc truy xuất'}><span><MessageSquareIcon />{en ? 'Your question' : 'Câu hỏi của bạn'}</span><i aria-hidden="true">↓</i><div><span><SearchIcon />{en ? 'Local references' : 'Tài liệu cục bộ'}</span><b aria-hidden="true">+</b><span><BrainIcon />Ollama · LLM</span></div><i aria-hidden="true">↓</i><span><FileTextIcon />{en ? 'Explanation + citations + limits' : 'Giải thích + dẫn nguồn + giới hạn'}</span></div>
    </section>
    <section id="sources" className="landing-section landing-sources">
      <div className="landing-section-heading"><p className="eyebrow">{en ? 'KNOW WHERE INFORMATION COMES FROM' : 'HIỂU THÔNG TIN ĐẾN TỪ ĐÂU'}</p><h2>{en ? 'A focused, transparent knowledge base.' : 'Nguồn kiến thức có phạm vi và giới hạn rõ ràng.'}</h2><p>{en ? 'Current reviewed coverage is limited to headache information and fever in adults. These original English references provide context; adapted AI answers are not clinically approved by their publisher.' : 'Nguồn hiện giới hạn ở thông tin đau đầu và sốt ở người lớn. Tài liệu tiếng Anh gốc giúp đối chiếu ngữ cảnh; câu trả lời AI được biên soạn lại không được đơn vị xuất bản gốc phê duyệt lâm sàng.'}</p></div>
      <div className="source-card-grid">{[
        ['https://www.nhs.uk/symptoms/headaches/', en ? 'Headache information' : 'Thông tin về đau đầu', en ? 'ORIGINAL REFERENCE · ENGLISH' : 'TÀI LIỆU GỐC · TIẾNG ANH'],
        ['https://www.nhs.uk/symptoms/fever-in-adults/', en ? 'Fever in adults' : 'Sốt ở người lớn', en ? 'ADULTS ONLY · ENGLISH' : 'CHỈ DÀNH CHO NGƯỜI LỚN · TIẾNG ANH'],
      ].map(([url, title, label]) => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><FileTextIcon /><div><small>{label}</small><h3>{title}</h3><span>{url.replace('https://www.', '')}</span></div><span aria-hidden="true">↗</span></a>)}</div>
    </section>
    <section className="landing-section landing-safety"><div className="landing-safety__icon"><ShieldCheckIcon /></div><div><p className="eyebrow">{en ? 'SAFETY & PRIVACY' : 'AN TOÀN VÀ QUYỀN RIÊNG TƯ'}</p><h2>{en ? 'A helpful tool, with clear boundaries.' : 'Một công cụ hỗ trợ, với giới hạn minh bạch.'}</h2><p>{en ? 'Review saved history, control personal memory and manage account sessions. HEALORA is an academic project and has not been clinically validated.' : 'Xem lại lịch sử đã lưu, kiểm soát trí nhớ cá nhân và quản lý phiên đăng nhập. HEALORA là sản phẩm đồ án, chưa được kiểm định lâm sàng.'}</p><a href="/privacy-policy">{en ? 'Read our privacy information' : 'Tìm hiểu thông tin quyền riêng tư'} →</a></div></section>
    <section id="faq" className="landing-section landing-faq"><div className="landing-section-heading"><p className="eyebrow">FAQ</p><h2>{en ? 'Before your first conversation.' : 'Trước cuộc trò chuyện đầu tiên.'}</h2></div><div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div></section>
    <section className="landing-section landing-cta"><p className="eyebrow">{BRAND.slogan}</p><h2>{en ? 'A little more clarity starts with a question.' : 'Hiểu rõ hơn, bắt đầu từ một câu hỏi.'}</h2><p>{en ? 'Take your time. Explore the references. Keep your own judgment.' : 'Tìm hiểu theo nhịp của bạn. Đọc nguồn tham khảo. Giữ sự chủ động.'}</p><div><button className="btn btn--primary" onClick={onStart}>{en ? 'Open the workspace' : 'Vào không gian trò chuyện'} →</button>{!account && <button className="btn btn--secondary" onClick={() => onOpenAuth?.('signup')}>{en ? 'Create an account' : 'Tạo tài khoản'}</button>}</div></section>
    <div className="landing-notice"><MedicalDisclaimer lang={lang} /></div>
    <footer className="landing-footer"><div><a href="/" aria-label="HEALORA AI"><BrandLogo size={200} /></a><p>{BRAND.slogan}</p><small>{en ? 'Academic project · General health reference information' : 'Đồ án II · Thông tin sức khỏe tham khảo'}</small></div><nav aria-label={en ? 'Footer' : 'Điều hướng cuối trang'}><a href="#features">{en ? 'Features' : 'Tính năng'}</a><a href="#sources">{en ? 'Sources' : 'Nguồn kiến thức'}</a><a href="/privacy-policy">{en ? 'Privacy' : 'Quyền riêng tư'}</a><a href="/terms">{en ? 'Terms' : 'Điều khoản'}</a></nav></footer>
  </main>
}

