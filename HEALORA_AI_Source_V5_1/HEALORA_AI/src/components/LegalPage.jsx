import { useState } from 'react'
import {
  AlertIcon,
  ShieldCheckIcon,
  LockIcon,
  ArrowLeftIcon,
  FileTextIcon,
  UserCircleIcon,
  CreditCardIcon,
  CheckIcon,
} from './Icons'
import './LegalPage.css'
import BrandLogo from './BrandLogo'

const legalData = {
  privacy: {
    title: {
      vi: 'Chính sách bảo mật dữ liệu y tế',
      en: 'Medical Data Privacy Policy',
    },
    subtitle: {
      vi: 'Quy định chi tiết về cách HEALORA AI thu thập, bảo vệ và quản lý thông tin sức khỏe cá nhân của bạn.',
      en: 'Comprehensive standards on how HEALORA AI collects, protects, and manages your personal health data.',
    },
    updatedAt: '20/11/2026',
    sections: [
      {
        id: 'collection',
        icon: FileTextIcon,
        heading: { vi: '1. Dữ liệu chúng tôi thu thập', en: '1. Data We Collect' },
        body: {
          vi: 'HEALORA AI chỉ thu thập các thông tin tối thiểu cần thiết để vận hành dịch vụ: (a) Thông tin tài khoản cá nhân như họ tên, địa chỉ email, ảnh đại diện và phương thức đăng nhập; (b) Lịch sử hội thoại tư vấn y tế và các triệu chứng sức khỏe do bạn chủ động nhập vào; (c) Thông tin kỹ thuật thiết bị và nhật ký kết nối (IP, loại trình duyệt) để đảm bảo an toàn hệ thống.',
          en: 'HEALORA AI collects only the minimum necessary information required to operate the service: (a) Personal account details such as full name, email address, profile picture, and login provider; (b) Medical consultation chat history and health symptoms voluntarily entered by you; (c) Technical device information and connection logs (IP address, browser type) to ensure system security.',
        },
      },
      {
        id: 'medical-confidentiality',
        icon: ShieldCheckIcon,
        heading: { vi: '2. Bảo mật & Cam kết Dữ liệu Y tế', en: '2. Medical Data Confidentiality & Commitment' },
        body: {
          vi: 'Hội thoại được xử lý để tạo thông tin tham khảo và lưu trong MongoDB khi đăng nhập; API kiểm tra chủ sở hữu. Quản trị viên được phân quyền chỉ được đọc nội dung hội thoại khi bạn cấp quyền hỗ trợ cho riêng hội thoại đó trong 24 giờ; bạn có thể thu hồi quyền đọc và xem nhật ký truy cập. Quản trị viên xử lý nội dung phản hồi do bạn chủ động gửi. Trí nhớ cá nhân không được cung cấp qua Admin API. Bản đồ án không có chức năng bán dữ liệu hay quảng cáo.',
          en: 'Conversations are processed for reference information and stored in MongoDB when signed in; APIs check ownership. Authorized administrators can read conversation content only after you grant support access to that selected conversation for 24 hours; you can revoke access and inspect access events. Administrators process feedback you deliberately submit. Personal memory is not exposed by Admin APIs. This academic build has no data sale or advertising integration.',
        },
      },
      {
        id: 'security',
        icon: LockIcon,
        heading: { vi: '3. Kiểm soát An toàn & Mã hóa', en: '3. Security Controls & Encryption' },
        body: {
          vi: 'Mật khẩu được băm bằng bcrypt. Phiên đăng nhập và quyền truy cập được kiểm tra ở Backend. Kết nối localhost qua HTTP không có mã hóa TLS; bản đồ án không tuyên bố đã mã hóa ổ đĩa hoặc được chứng nhận an ninh. HTTPS và cấu hình triển khai cần được xác minh trước khi sử dụng ngoài môi trường cục bộ.',
          en: 'Passwords are hashed with bcrypt. The Backend checks sessions and access rights. Localhost HTTP connections do not use TLS encryption. This academic build does not claim disk encryption or security certification. HTTPS and deployment configuration require verification before use outside the local environment.',
        },
      },
      {
        id: 'user-rights',
        icon: UserCircleIcon,
        heading: { vi: '4. Quyền kiểm soát Dữ liệu của Người dùng', en: '4. User Data Control & Rights' },
        body: {
          vi: 'Cài đặt cho phép sửa hồ sơ, quản lý phiên, xem/xóa lịch sử, quản lý sự đồng ý và trí nhớ cá nhân, xuất dữ liệu JSON hoặc trí nhớ TXT. Tệp xuất chứa thông tin nhạy cảm; hãy giữ riêng tư. Xóa tài khoản cần xác thực lại và xác nhận rõ ràng; loại bỏ dữ liệu cá nhân liên quan. Bản ghi thanh toán được giữ để đối soát, thay mã chủ sở hữu bằng tham chiếu đã xóa. Sự kiện bảo mật được ẩn danh tham chiếu và hết hạn sau 90 ngày. Trí nhớ chỉ được dùng khi bạn đồng ý; đề xuất tự động cần xác nhận trước khi dùng và không phải hồ sơ bệnh án.',
          en: 'Settings supports profile changes, sessions, history deletion, personal memory and consent controls, JSON personal-data export and TXT memory export. Exported files contain sensitive information: keep them private. Account deletion requires recent authentication and explicit confirmation and removes related personal data. Payment records remain for reconciliation with a deleted owner reference. Security-event references are anonymized and expire after 90 days. Memory is used only with your consent; automatic proposals need confirmation before use and are not medical records.',
        },
      },
      {
        id: 'payment',
        icon: CreditCardIcon,
        heading: { vi: '5. Bảo mật Giao dịch Thanh toán', en: '5. Payment Transaction Security' },
        body: {
          vi: 'Gói Free không yêu cầu mua API, tên miền hoặc VPS. Nâng cấp Pro là tùy chọn và chỉ khả dụng khi cổng PayPal được cấu hình. HEALORA lưu trạng thái, số tiền, tiền tệ và định danh giao dịch để đối soát; ứng dụng không yêu cầu lưu số thẻ hay mật khẩu ngân hàng. Không coi giao dịch chưa được cổng xác minh là thanh toán thành công.',
          en: 'The Free plan does not require purchased APIs, a domain or a VPS. Optional Pro checkout is available only when PayPal is configured. HEALORA stores status, amount, currency and transaction identifiers for reconciliation; it does not request stored card numbers or banking passwords. Unverified transactions are not treated as successful payments.',
        },
      },
    ],
  },
  terms: {
    title: {
      vi: 'Điều khoản sử dụng dịch vụ',
      en: 'Terms of Service',
    },
    subtitle: {
      vi: 'Các quy định và thỏa thuận pháp lý khi bạn truy cập và sử dụng hệ thống HEALORA AI.',
      en: 'Rules and legal agreements governing your access and use of HEALORA AI.',
    },
    updatedAt: '08/08/2026',
    sections: [
      {
        id: 'disclaimer',
        icon: AlertIcon,
        heading: { vi: '1. Tuyên bố Miễn trừ Trách nhiệm Y tế (Quan trọng)', en: '1. Medical Disclaimer (Critical)' },
        body: {
          vi: 'HEALORA AI là công cụ trí tuệ nhân tạo hỗ trợ tham khảo và sàng lọc thông tin y tế ban đầu. NỘI DUNG DO MEDCHAT247 CUNG CẤP KHÔNG PHẢI LÀ CHẨN ĐOÁN Y KHOA CHÍNH THỨC, KHÔNG THAY THẾ ĐƠN THUỐC HAY LỜI KHUYÊN TRỰC TIẾP TỪ BÁC SĨ CHUYÊN KHOA. Người dùng không nên tự ý dùng thuốc hoặc dừng điều trị y tế chỉ dựa trên thông tin từ ứng dụng.',
          en: 'HEALORA AI is an artificial intelligence tool designed for medical information reference and preliminary symptom screening. CONTENT PROVIDED BY MEDCHAT247 DOES NOT CONSTITUTE OFFICIAL MEDICAL DIAGNOSIS, PRESCRIPTIONS, OR DIRECT PHYSICIAN ADVICE. Users must not self-medicate or alter medical treatments solely based on AI responses.',
        },
      },
      {
        id: 'emergency',
        icon: AlertIcon,
        heading: { vi: '2. Quy định trong Trường hợp Khẩn cấp', en: '2. Emergency Situations Protocol' },
        body: {
          vi: 'DỊCH VỤ NÀY KHÔNG DÙNG CHO CÁC TÌNH HUỐNG CẤP CỨU Y TẾ ĐE DỌA TÍNH MẠNG. Nếu bạn hoặc ai đó đang gặp các triệu chứng cấp tính nghiêm trọng (đau ngực dữ dội, khó thở cấp, tai nạn nặng, đột quỵ, ngất xỉu), HÃY GỌI NGAY CHO TỔNG ĐÀI CẤP CỨU 115 hoặc di chuyển tức thì đến Bệnh viện/Cơ sở y tế gần nhất.',
          en: 'THIS SERVICE IS NOT DESIGNED FOR LIFE-THREATENING MEDICAL EMERGENCIES. If you or someone else experiences severe acute symptoms (chest pain, acute shortness of breath, severe trauma, stroke, fainting), IMMEDIATELY CALL EMERGENCY SERVICES (115) or proceed to the nearest hospital emergency room.',
        },
      },
      {
        id: 'account-responsibility',
        icon: UserCircleIcon,
        heading: { vi: '3. Trách nhiệm Tài khoản Người dùng', en: '3. User Account Responsibilities' },
        body: {
          vi: 'Bạn có trách nhiệm bảo vệ bí mật thông tin đăng nhập của mình. Không chia sẻ tài khoản cho người khác sử dụng chung hoặc thực hiện các hành vi truy cập trái phép, phát tán mã độc, phá hoại hạ tầng mạng của HEALORA AI.',
          en: 'You are responsible for maintaining the confidentiality of your account credentials. You must not share your account with third parties or engage in unauthorized access, malware distribution, or infrastructure disruption.',
        },
      },
      {
        id: 'pro-subscription',
        icon: CreditCardIcon,
        heading: { vi: '4. Gói thuê bao Pro & Điều khoản Thanh toán', en: '4. Pro Plan & Payment Terms' },
        body: {
          vi: 'Bản đồ án dùng PayPal Sandbox khi đã cấu hình và xác minh giao dịch tại Backend. Chưa nghiệm thu giao dịch thật và không yêu cầu trả tiền thật. Giá hiển thị là cấu hình kiểm thử kế thừa, chưa phải đề nghị thương mại được phê duyệt. Hạn mức được Backend áp dụng theo gói, không phải không giới hạn. Admin có thể cấp quyền Premium thử nghiệm được ghi rõ Sandbox và không tạo giao dịch thanh toán giả. Không hỗ trợ trừ tiền hoặc gia hạn tự động.',
          en: 'This academic build uses PayPal Sandbox when configured and verified by the Backend. Real payments are not accepted for this project and no real payment is required. Displayed prices are inherited test configuration, not an approved commercial offer. The Backend enforces plan quotas; access is not unlimited. Administrators can grant explicitly labelled Premium sandbox access without creating a fake payment. Automatic billing and renewal are not supported.',
        },
      },
      {
        id: 'intellectual-property',
        icon: ShieldCheckIcon,
        heading: { vi: '5. Quyền sở hữu Trí tuệ', en: '5. Intellectual Property Rights' },
        body: {
          vi: 'HEALORA AI là bản phát triển phục vụ học tập từ mã nguồn bên thứ ba. Việc sử dụng và phân phối các thành phần tuân theo giấy phép và quyền sở hữu tương ứng.',
          en: 'HEALORA AI is an educational adaptation built with third-party components. Their respective licenses and attribution requirements continue to apply.',
        },
      },
    ],
  },
}

export default function LegalPage({ type = 'privacy' }) {
  const [activeType, setActiveType] = useState(type)
  const [lang, setLang] = useState(localStorage.getItem('medai_lang') || 'vi')
  const isEn = lang === 'en'

  const content = legalData[activeType] ?? legalData.privacy

  function toggleLang() {
    const nextLang = lang === 'en' ? 'vi' : 'en'
    setLang(nextLang)
    localStorage.setItem('medai_lang', nextLang)
  }

  function handleTabChange(newType) {
    setActiveType(newType)
    window.history.pushState({}, '', newType === 'terms' ? '/terms' : '/privacy-policy')
  }

  return (
    <div className="legal-shell">
      {/* Navigation Bar */}
      <header className="legal-nav">
        <div className="legal-nav__inner">
          <a href="/" className="legal-nav__brand">
            <BrandLogo size={215} />
          </a>

          <div className="legal-nav__right">
            <button className="legal-lang-btn" onClick={toggleLang}>
              {isEn ? 'Vietnamese' : 'English'}
            </button>
            <a href="/" className="legal-nav__back-btn">
              <ArrowLeftIcon />
              <span>{isEn ? 'Back to App' : 'Quay lại ứng dụng'}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="legal-container">
        {/* Document Header & Tabs */}
        <div className="legal-header">
          <div className="legal-header__badge">
            <ShieldCheckIcon />
            <span>{isEn ? 'Privacy & Service Information' : 'Thông tin Quyền riêng tư & Dịch vụ'}</span>
          </div>

          <h1 className="legal-header__title">{content.title[lang]}</h1>
          <p className="legal-header__subtitle">{content.subtitle[lang]}</p>
          <p className="legal-header__date">
            {isEn ? 'Last updated: ' : 'Cập nhật lần cuối: '}
            <strong>{content.updatedAt}</strong>
          </p>

          {/* Tab Switcher */}
          <div className="legal-tabs">
            <button
              className={`legal-tab ${activeType === 'privacy' ? 'legal-tab--active' : ''}`}
              onClick={() => handleTabChange('privacy')}
            >
              <LockIcon />
              <span>{isEn ? 'Privacy Policy' : 'Chính sách bảo mật'}</span>
            </button>
            <button
              className={`legal-tab ${activeType === 'terms' ? 'legal-tab--active' : ''}`}
              onClick={() => handleTabChange('terms')}
            >
              <FileTextIcon />
              <span>{isEn ? 'Terms of Service' : 'Điều khoản sử dụng'}</span>
            </button>
          </div>
        </div>

        {/* Emergency Alert Box for Terms */}
        {activeType === 'terms' && (
          <div className="legal-callout legal-callout--danger">
            <div className="legal-callout__icon">
              <AlertIcon />
            </div>
            <div className="legal-callout__content">
              <h4>{isEn ? 'Medical Emergency Notice' : 'Thông báo Cấp cứu Y tế Khẩn cấp'}</h4>
              <p>
                {isEn
                  ? 'HEALORA AI is not an emergency response system. If you believe you are experiencing a life-threatening medical emergency, call 115 or go to the nearest emergency room immediately.'
                  : 'HEALORA AI không phải là hệ thống tiếp nhận cấp cứu. Nếu bạn tin rằng mình đang gặp tình huống y tế nguy cấp đe dọa tính mạng, hãy gọi ngay 115 hoặc di chuyển đến cơ sở cấp cứu gần nhất.'}
              </p>
            </div>
          </div>
        )}

        {/* Privacy Commitment Box */}
        {activeType === 'privacy' && (
          <div className="legal-callout legal-callout--success">
            <div className="legal-callout__icon">
              <ShieldCheckIcon />
            </div>
            <div className="legal-callout__content">
              <h4>{isEn ? 'Zero Data-Selling Pledge' : 'Cam kết Bảo vệ Quyền riêng tư Y tế'}</h4>
              <p>
                {isEn
                  ? 'Your account controls access to saved history. Authorized administrators can review conversations for operations. This local academic build does not claim clinical validation or absolute confidentiality.'
                  : 'Tài khoản kiểm soát quyền truy cập lịch sử đã lưu. Quản trị viên được phân quyền có thể xem hội thoại để vận hành. Bản đồ án cục bộ không tuyên bố đã được kiểm định lâm sàng hay bảo mật tuyệt đối.'}
              </p>
            </div>
          </div>
        )}

        {/* Content Layout with Table of Contents Sidebar */}
        <div className="legal-layout">
          <aside className="legal-toc">
            <p className="legal-toc__title">{isEn ? 'Table of Contents' : 'Mục lục nội dung'}</p>
            <nav className="legal-toc__nav">
              {content.sections.map((sec) => (
                <a key={sec.id} href={`#${sec.id}`} className="legal-toc__link">
                  <CheckIcon className="legal-toc__check" />
                  <span>{sec.heading[lang]}</span>
                </a>
              ))}
            </nav>
          </aside>

          <article className="legal-body">
            {content.sections.map((sec) => {
              const IconComp = sec.icon
              return (
                <section key={sec.id} id={sec.id} className="legal-section">
                  <div className="legal-section__header">
                    <div className="legal-section__icon-box">
                      <IconComp />
                    </div>
                    <h2>{sec.heading[lang]}</h2>
                  </div>
                  <p className="legal-section__text">{sec.body[lang]}</p>
                </section>
              )
            })}
          </article>
        </div>

        {/* Footer */}
        <footer className="legal-footer">
          <p className="legal-footer__copy">
            © {new Date().getFullYear()} <strong>HEALORA AI</strong>. {isEn ? 'All rights reserved.' : 'Tất cả các quyền được bảo lưu.'}
          </p>
          <div className="legal-footer__links">
            <a href="/">{isEn ? 'Home' : 'Trang chủ HEALORA AI'}</a>
            <span className="legal-footer__dot">•</span>
            <a href="/privacy-policy">{isEn ? 'Privacy Policy' : 'Chính sách bảo mật'}</a>
            <span className="legal-footer__dot">•</span>
            <a href="/terms">{isEn ? 'Terms of Service' : 'Điều khoản sử dụng'}</a>
          </div>
        </footer>
      </main>
    </div>
  )
}
