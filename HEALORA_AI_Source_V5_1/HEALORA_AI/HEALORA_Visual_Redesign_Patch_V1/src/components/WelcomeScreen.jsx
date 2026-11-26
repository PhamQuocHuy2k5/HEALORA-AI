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
          <>Explore health information with <span className="welcome__title-gradient">more clarity.</span></>
        ) : (
          <>Hiểu sức khỏe của bạn <span className="welcome__title-gradient">rõ ràng hơn.</span></>
        )}
      </h1>

      <p className="welcome__subtitle">
        {isEn 
          ? "Ask a health question, review relevant sources, and understand the limits of AI-generated information."
          : "Đặt câu hỏi, tìm hiểu thông tin có nguồn tham khảo và khám phá những điều cần trao đổi với nhân viên y tế."
        }
      </p>

      <div className="welcome__section-heading">{isEn ? 'EXPLORE A TOPIC' : 'KHÁM PHÁ CHỦ ĐỀ'}</div>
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
