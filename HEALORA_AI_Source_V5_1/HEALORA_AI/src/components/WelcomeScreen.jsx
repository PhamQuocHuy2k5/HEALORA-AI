import { SUGGESTIONS } from '../data/suggestions'
import { PulseIcon } from './Icons'
import './WelcomeScreen.css'

export default function WelcomeScreen({ onPick, lang = 'vi' }) {
  const isEn = lang === 'en'
  return (
    <div className="welcome">
      <div className="welcome__eyebrow">{isEn ? 'YOUR HEALTH KNOWLEDGE SPACE' : 'KHÔNG GIAN TRI THỨC SỨC KHỎE'}</div>
      <div className="welcome__icon-wrapper">
        <PulseIcon className="welcome__icon" />
      </div>

      <h1 className="welcome__title">
        {isEn ? (
          <>A question is a good <span className="welcome__title-gradient">place to begin.</span></>
        ) : (
          <>Hiểu sức khỏe của bạn <span className="welcome__title-gradient">rõ ràng hơn.</span></>
        )}
      </h1>

      <p className="welcome__subtitle">
        {isEn 
          ? 'Describe your question, clarify missing details and explore relevant original references. Coverage is currently limited to headache information and fever in adults.'
          : 'Chia sẻ điều bạn băn khoăn, bổ sung thông tin còn thiếu và đối chiếu tài liệu gốc. Nguồn hiện tập trung vào đau đầu và sốt ở người lớn.'
        }
      </p>

      <div className="welcome__section-heading">{isEn ? 'A FEW WAYS TO START' : 'GỢI Ý ĐỂ BẮT ĐẦU'}</div>
      <div className="welcome__grid">
        {SUGGESTIONS.map((s) => {
          const title = typeof s.title === 'object' ? (s.title[lang] || s.title.vi) : s.title
          const detail = typeof s.detail === 'object' ? (s.detail[lang] || s.detail.vi) : s.detail
          const prompt = typeof s.prompt === 'object' ? (s.prompt[lang] || s.prompt.vi) : s.prompt
          return (
            <button key={title} className="suggestion-chip" onClick={() => onPick(prompt, s.id)}>
              <span className="suggestion-chip__title">{title}</span>
              <span className="suggestion-chip__detail">{detail}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
