import { CheckIcon } from '../Icons'
import { getPlan } from '../../data/account'

// Tab "Gói thuê bao": hiển thị các gói và nút chuyển đổi.
export default function SubscriptionTab({ account, lang, isEn, availablePlans, onSelectPlan }) {
  return (
    <section>
      <h2>{isEn ? 'Subscription Plans' : 'Gói thuê bao'}</h2>
      <p className="settings-modal__hint">{isEn ? 'Academic sandbox: prices shown below are existing test configuration, not an approved commercial offer. No real payment is required. Administrative test grants are explicitly labelled.' : 'Sandbox đồ án: mức giá dưới đây là cấu hình kiểm thử kế thừa, chưa phải giá bán thương mại được phê duyệt. Không yêu cầu thanh toán thật. Quyền thử nghiệm do Admin cấp được ghi rõ.'}</p>
      {account.planSource === 'sandbox_admin' && <p role="status">{isEn ? 'Premium access: Admin sandbox grant, no payment transaction.' : 'Quyền Premium: Admin cấp trong Sandbox, không có giao dịch thanh toán.'}</p>}
      <p className="settings-modal__hint">{isEn ? 'The Free plan supports the academic project. Upgrading is optional; it does not add clinical validation or specialist diagnosis.' : 'Gói Free đáp ứng luồng sử dụng của đồ án. Nâng cấp là tùy chọn, không bổ sung kiểm định lâm sàng hay chức năng chẩn đoán chuyên khoa.'}</p>
      <div className="plans-grid">
        {availablePlans.map((pRaw) => {
          const p = getPlan(pRaw.id, lang, availablePlans)
          const isCurrent = p.id === account.planId
          return (
            <div key={p.id} className={`plan-card ${isCurrent ? 'plan-card--current' : ''}`}>
              {isCurrent && <span className="plan-card__badge">{isEn ? 'Active Plan' : 'Đang sử dụng'}</span>}
              <h3>{p.name}</h3>
              <p className="plan-card__price">
                {p.price}
                <span>{p.priceDetail}</span>
              </p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <CheckIcon /> {f}
                  </li>
                ))}
              </ul>
              <button
                className={`btn ${isCurrent || (p.id === 'free' && account.planId === 'pro') ? 'btn--outline' : 'btn--primary'}`}
                disabled={isCurrent || (p.id === 'free' && account.planId === 'pro')}
                onClick={() => onSelectPlan(p.id)}
              >
                {isCurrent ? (isEn ? 'Active Plan' : 'Gói hiện tại') : (p.id === 'free' && account.planId === 'pro' ? (isEn ? 'Basic Plan' : 'Gói cơ bản') : (isEn ? `Upgrade to ${p.name}` : `Chuyển sang ${p.name}`))}
              </button>
            </div>
          )
        })}
      </div>
      <p className="settings-modal__hint">
        {isEn ? 'Flexible plan switching between Free and Pro Medical AI.' : 'Chuyển đổi gói trải nghiệm linh hoạt giữa gói Miễn phí và Pro y tế cao cấp.'}
      </p>
    </section>
  )
}
