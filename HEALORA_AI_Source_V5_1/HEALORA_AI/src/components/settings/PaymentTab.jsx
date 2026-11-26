import { CreditCardIcon, CheckIcon } from '../Icons'
import { PRO_PRICE_LABEL, PRO_DURATION_LABEL } from '../../data/account'

// Tab "Thanh toán": trạng thái gói + công tắc gia hạn + khung chứa nút PayPal.
// SDK PayPal được load và render bởi SettingsModal (vì modal xác nhận thanh
// toán có thể mở từ tab Gói thuê bao).
export default function PaymentTab({ account, isEn, isAutoRenewOn, onToggleAutoRenew, paypalSdkLoaded, paypalMainRef, gatewayStatus = 'unavailable' }) {
  return (
    <section>
      <h2>{isEn ? 'Payment & PayPal Checkout' : 'Thanh toán & Cổng PayPal'}</h2>
      <p className="settings-modal__hint">
        {isEn ? `Optional Pro plan (${PRO_PRICE_LABEL.en} / ${PRO_DURATION_LABEL.en}). Checkout requires a configured gateway.` : `Gói Pro tùy chọn (${PRO_PRICE_LABEL.vi} / ${PRO_DURATION_LABEL.vi}). Thanh toán chỉ khả dụng khi cổng được cấu hình.`}
      </p>

      {/* THÔNG TIN HẠN SỬ DỤNG GÓI */}
      <div className="subscription-status-box">
        <div className="status-header">
          <div>
            <span className="status-label">{isEn ? 'Subscription Status' : 'Trạng thái gói dịch vụ'}</span>
            <h3 className="status-title">
              {account.planId === 'pro' ? (isEn ? 'Pro plan' : 'Gói Pro') : (isEn ? 'Free Plan' : 'Gói Miễn Phí (Free)')}
            </h3>
          </div>
          <span className={`status-pill status-pill--${account.planId === 'pro' ? 'active' : 'free'}`}>
            {account.planId === 'pro' ? (isEn ? 'Active' : 'Đang hoạt động') : (isEn ? 'Free' : 'Miễn phí')}
          </span>
        </div>

        {account.planId === 'pro' && (
          <div className="date-info-grid">
            <div className="date-item">
              <span>{isEn ? 'Payment Method' : 'Phương thức thanh toán'}</span>
              <strong>{account.planSource === 'sandbox_admin' ? 'Admin Sandbox (0 VNĐ)' : isEn ? 'See recorded transactions below' : 'Xem giao dịch được ghi nhận bên dưới'}</strong>
            </div>
            <div className="date-item">
              <span>{isEn ? 'Expiration Date' : 'Ngày hết hạn'}</span>
              <strong>{account.subscriptionExpiresAt ? new Date(account.subscriptionExpiresAt).toLocaleDateString(isEn ? 'en-US' : 'vi-VN') : (isEn ? `${PRO_DURATION_LABEL.en} from payment` : `${PRO_DURATION_LABEL.vi} kể từ ngày thanh toán`)}</strong>
            </div>
          </div>
        )}

        {/* CÔNG TẮC GIA HẠN TỰ ĐỘNG */}
        <div className="auto-renew-row">
          <div className="auto-renew-text">
            <strong>{isEn ? 'Renewal preference' : 'Tùy chọn nhắc gia hạn'}</strong>
            <p className="auto-renew-hint">
              {isEn ? 'This saves your preference. Email renewal reminders are not available in this academic build.' : 'Thao tác lưu tùy chọn của bạn. Bản đồ án hiện chưa cung cấp email nhắc gia hạn.'}
            </p>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={isAutoRenewOn}
              onChange={(e) => onToggleAutoRenew?.(e.target.checked)}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>

      <div className="settings-divider" />

      {/* MỤC NÂNG CẤP QUA PAYPAL CHECKOUT */}
      <div className="settings-section-box">
        <h3 className="settings-subheading">
          <CreditCardIcon /> {isEn ? `Upgrade Pro via PayPal (${PRO_PRICE_LABEL.en})` : `Nâng cấp gói Pro bằng PayPal (${PRO_PRICE_LABEL.vi})`}
        </h3>

        {account.planId === 'pro' ? (
          <div className="settings-alert settings-alert--success" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CheckIcon />
            <div>
              <strong>{isEn ? 'Your account is on the Pro Plan.' : 'Tài khoản đang ở gói Pro.'}</strong>
              <p style={{ margin: 0, fontSize: '12px' }}>{isEn ? `You can renew for another ${PRO_DURATION_LABEL.en} at any time.` : `Bạn có thể thanh toán thêm lượt để gia hạn ${PRO_DURATION_LABEL.vi} tiếp theo bất kỳ lúc nào.`}</p>
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: '16px' }}>
          {gatewayStatus !== 'configured' ? <p className="settings-modal__hint" role="status">{gatewayStatus === 'loading' ? (isEn ? 'Checking gateway configuration…' : 'Đang kiểm tra cấu hình cổng…') : (isEn ? 'PayPal is unavailable. You can continue using the Free plan.' : 'PayPal chưa khả dụng. Bạn có thể tiếp tục sử dụng gói Free.')}</p> : !paypalSdkLoaded && (
            <p className="settings-modal__hint" style={{ textAlign: 'center', padding: '12px' }}>
              {isEn ? 'Loading secure PayPal checkout gateway...' : 'Đang tải cổng thanh toán bảo mật PayPal...'}
            </p>
          )}
          <div ref={paypalMainRef} style={{ maxWidth: '400px', margin: '0 auto', minHeight: gatewayStatus === 'configured' ? '120px' : 0 }} />
        </div>
      </div>
    </section>
  )
}
