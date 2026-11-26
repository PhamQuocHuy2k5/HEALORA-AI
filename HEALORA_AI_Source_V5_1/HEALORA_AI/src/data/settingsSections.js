export const SETTINGS_SECTIONS = [
  { id: 'account', vi: 'Tài khoản', en: 'Account', descriptionVi: 'Thông tin cá nhân, username và email đã xác minh.', descriptionEn: 'Your profile, username and verified email.' },
  { id: 'security', vi: 'Bảo mật và đăng nhập', en: 'Security & sign-in', descriptionVi: 'Mật khẩu, liên kết, phiên và hoạt động bảo mật.', descriptionEn: 'Passwords, linked identities, sessions and security activity.' },
  { id: 'personalization', vi: 'Cá nhân hóa', en: 'Personalization', descriptionVi: 'Giao diện và ngôn ngữ đồng bộ trên toàn ứng dụng.', descriptionEn: 'Appearance and language across the application.' },
  { id: 'memory', vi: 'Trí nhớ sức khỏe AI', en: 'Health memory', descriptionVi: 'Bạn quyết định điều gì được giữ lại và được sử dụng.', descriptionEn: 'Control what is retained and used for personalization.' },
  { id: 'privacy', vi: 'Dữ liệu và quyền riêng tư', en: 'Data & privacy', descriptionVi: 'Xuất dữ liệu và kiểm soát việc xóa dữ liệu của bạn.', descriptionEn: 'Export your information and control data deletion.' },
  { id: 'usage', vi: 'Mức sử dụng AI', en: 'AI usage', descriptionVi: 'Số liệu được máy chủ ghi nhận và hạn mức tài khoản.', descriptionEn: 'Recorded activity and account usage limits.' },
  { id: 'subscription', vi: 'Gói dịch vụ', en: 'Service plan', descriptionVi: 'Quyền lợi và hạn mức thực tế theo gói.', descriptionEn: 'Plan features and enforced limits.' },
  { id: 'payment', vi: 'Thanh toán', en: 'Billing', descriptionVi: 'Trạng thái cổng và giao dịch của riêng tài khoản.', descriptionEn: 'Gateway status and your transaction records.' },
  { id: 'notifications', vi: 'Thông báo', en: 'Notifications', descriptionVi: 'Sự kiện thật trong ứng dụng và tùy chọn hiển thị.', descriptionEn: 'Actual in-app events and notification preferences.' },
  { id: 'help', vi: 'Trợ giúp và phản hồi', en: 'Help & feedback', descriptionVi: 'Gửi yêu cầu, xem trạng thái và phản hồi của Admin.', descriptionEn: 'Submit requests, track status and read administrator replies.' },
  { id: 'about', vi: 'Giới thiệu và pháp lý', en: 'About & legal', descriptionVi: 'Phiên bản sản phẩm, giới hạn và tài liệu dự thảo.', descriptionEn: 'Product version, boundaries and draft policies.' },
]
export const settingsSectionFromPath = path => SETTINGS_SECTIONS.find(section => path === `/settings/${section.id}`)?.id || (path === '/settings' ? 'account' : null)
