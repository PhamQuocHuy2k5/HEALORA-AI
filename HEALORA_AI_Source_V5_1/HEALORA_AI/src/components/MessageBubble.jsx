import { useState, memo } from 'react'
import { PulseIcon } from './Icons'
import ClinicalStatusIndicator from './ClinicalStatusIndicator'
import MedicalDisclaimer from './MedicalDisclaimer'
import { parseUnverifiedConditionScore, UNVERIFIED_MEDICAL_SCORE } from '../utils/medicalPresentation'
import './MessageBubble.css'
import MessageActions from './MessageActions'
import { MEDICAL_DISCLAIMERS, getMedicalDisclaimer } from '../constants/medicalDisclaimer'

// The regexes below deliberately match malformed emoji sequences (variation
// selectors, zero-width chars, U+FFFD) emitted by LLM output, which triggers
// no-misleading-character-class even though matching combining sequences is
// exactly the goal.
/* eslint-disable eslint/no-misleading-character-class */

export default memo(function MessageBubble({ role, content, streaming, pipelineStage, lang = 'vi', onSend, isLast, messageId, conversationId, canRate }) {
  const isUser = role === 'user'
  const isEn = lang === 'en'

  // Kiểm tra và trích xuất danh sách hộp kiểm triệu chứng
  const checklistMatch = !isUser && content ? content.match(/\[SymptomChecklist:\s*(.*?)\]/) : null
  const hasChecklist = !!checklistMatch

  // Kiểm tra và trích xuất thông tin Trí nhớ được tham khảo
  const memoryMatch = !isUser && content ? content.match(/__MEMORIES_USED__:(.*)/) : null
  let memoriesUsed = []
  if (memoryMatch) {
    try {
      memoriesUsed = JSON.parse(memoryMatch[1].trim())
    } catch {}
  }

  const [checkedIds, setCheckedIds] = useState([])
  const [submitted, setSubmitted] = useState(false)

  let cleanContent = content
  if (memoryMatch) {
    cleanContent = cleanContent.replace(/__MEMORIES_USED__:(.*)/g, '').trim()
  }

  let checklistItems = []

  if (hasChecklist) {
    cleanContent = cleanContent.replace(/\[SymptomChecklist:\s*(.*?)\]/g, '').trim()
    checklistItems = checklistMatch[1].split(',').map(item => {
      const parts = item.split('=')
      return {
        id: parts[0]?.trim(),
        name: parts[1]?.trim() || parts[0]?.trim()
      }
    }).filter(item => item.id)
  }

  const visibleContent = !isUser && cleanContent
    ? Object.values(MEDICAL_DISCLAIMERS).reduce((text, notice) => text.split(notice).join(''), cleanContent).trim()
    : cleanContent
  const copyContent = `${visibleContent || ''}\n\n${getMedicalDisclaimer(lang)}`.trim()

  return (
    <div className={`message-row ${isUser ? 'message-row--user' : 'message-row--assistant'}`}>
      {!isUser && (
        <div className="message-avatar">
          <PulseIcon />
        </div>
      )}
      <div className="message-col">
        <div
          className={`message-bubble ${isUser ? 'message-bubble--user' : 'message-bubble--assistant'}`}
        >
          {visibleContent
            ? renderMessageContent(visibleContent, lang)
            : (streaming ? <ClinicalStatusIndicator stage={pipelineStage} lang={lang} /> : null)
          }
          {streaming && cleanContent && <span className="message-cursor" />}

          {memoriesUsed && memoriesUsed.length > 0 && !streaming && (
            <div className="memory-referenced-badge">
              {isEn ? 'Your confirmed personal memory was used for context' : 'Đã dùng thông tin trí nhớ do bạn xác nhận để cá nhân hóa'} ({memoriesUsed.length} {isEn ? 'entries' : 'mục'})
            </div>
          )}

          {hasChecklist && !streaming && (
            <div className="symptom-checklist-box">
              <p className="symptom-checklist-title">
                {isEn
                  ? "To clarify the information you shared, select the symptoms you are experiencing:"
                  : "Để làm rõ thông tin bạn chia sẻ, hãy chọn những triệu chứng bạn đang gặp phải:"
                }
              </p>
              <div className="symptom-checklist-grid">
                {checklistItems.map(item => (
                  <label
                    key={item.id}
                    className={`symptom-checkbox-label ${checkedIds.includes(item.id) ? 'symptom-checkbox-label--checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="symptom-checkbox-input"
                      disabled={!isLast || submitted}
                      checked={checkedIds.includes(item.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCheckedIds([...checkedIds, item.id])
                        } else {
                          setCheckedIds(checkedIds.filter(id => id !== item.id))
                        }
                      }}
                    />
                    <span className="checkbox-custom-label">{item.name}</span>
                  </label>
                ))}
              </div>
              {isLast && !submitted && (
                <button
                  type="button"
                  className="symptom-checklist-submit-btn"
                  onClick={() => {
                    setSubmitted(true)
                    const present = checklistItems.filter(item => checkedIds.includes(item.id)).map(item => item.name)
                    const absent = checklistItems.filter(item => !checkedIds.includes(item.id)).map(item => item.name)
                    
                    let text = ""
                    if (isEn) {
                      text = `I have the following symptoms: ${present.join(', ') || 'none'}. I do not have: ${absent.join(', ') || 'none'}.`
                    } else {
                      text = `Tôi có các triệu chứng: ${present.join(', ') || 'không có'}. Tôi không bị: ${absent.join(', ') || 'không có'}.`
                    }
                    onSend?.(text)
                  }}
                >
                  {isEn ? "Confirm & Send" : "Xác nhận và Gửi"}
                </button>
              )}
            </div>
          )}
        </div>
        {!isUser && (content || streaming) && <MedicalDisclaimer lang={lang} />}
        {!isUser && content && !streaming && <MessageActions content={copyContent} conversationId={conversationId} messageId={messageId} canRate={canRate} lang={lang} />}
      </div>
    </div>
  )
})

// ─── MAIN RENDERER ───────────────────────────────────────────────────────────
function renderMessageContent(text, lang = 'vi') {
  // Chia text theo dòng và gom thành các block có ngữ nghĩa
  const lines = text.split('\n')
  const blocks = []
  let buffer = []

  const flushBuffer = () => {
    if (buffer.length > 0) {
      blocks.push({ type: 'paragraph', lines: [...buffer] })
      buffer = []
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Heading: # ## ### ####
    if (/^#{1,4}\s/.test(trimmed)) {
      flushBuffer()
      const level = trimmed.match(/^(#{1,4})\s/)[1].length
      blocks.push({ type: 'heading', level, text: trimmed.replace(/^#{1,4}\s/, '') })
      continue
    }

    // Alert block: lines starting with ⚠️ Cảnh báo or ⚠️ Emergency Warning → warning, 💡/ℹ️ → info, ✅ → success
    if (/^⚠️\s*(\*\*|\*)?(Cảnh báo|Emergency Warning|Alert)/i.test(trimmed) || /^(🔴|🚨)/.test(trimmed)) {
      flushBuffer()
      blocks.push({ type: 'alert', variant: 'danger', text: trimmed })
      continue
    }
    if (/^(💡|ℹ️)/.test(trimmed)) {
      flushBuffer()
      blocks.push({ type: 'alert', variant: 'info', text: trimmed })
      continue
    }
    if (/^(✅|🟢)/.test(trimmed)) {
      flushBuffer()
      blocks.push({ type: 'alert', variant: 'success', text: trimmed })
      continue
    }

    // Horizontal rule ---
    if (/^---+$/.test(trimmed)) {
      flushBuffer()
      blocks.push({ type: 'divider' })
      continue
    }

    // Empty line → flush paragraph buffer
    if (trimmed === '') {
      flushBuffer()
      continue
    }

    buffer.push(line)
  }
  flushBuffer()

  return blocks.map((block, i) => renderBlock(block, i, lang))
}

function renderBlock(block, key, lang = 'vi') {
  switch (block.type) {
    case 'heading': {
      const Tag = block.level <= 2 ? 'h2' : block.level === 3 ? 'h3' : 'h4'
      const cls = `msg-heading msg-heading--${block.level}`
      return <Tag key={key} className={cls}>{renderInline(block.text, `${key}`)}</Tag>
    }

    case 'alert': {
      return (
        <div key={key} className={`msg-alert msg-alert--${block.variant}`}>
          {renderInline(block.text, `${key}`)}
        </div>
      )
    }

    case 'divider':
      return <hr key={key} className="msg-divider" />

    case 'paragraph': {
      const lines = block.lines

      const isOrdered = lines.length > 1 && lines.every(l => /^\d+\.\s/.test(l.trim()))
      const isBulleted = lines.length > 1 && lines.every(l => /^[-*]\s/.test(l.trim()))

      // Phase 1: Danh sách câu hỏi làm rõ dạng gạch đầu dòng (Chỉ khi TẤT CẢ các mục đều chứa dấu hỏi ?)
      const allLinesAreQuestions = isBulleted && lines.every(l => {
        const content = l.trim().replace(/^[-*]\s/, '')
        return content.includes('?')
      })

      // Phase 1: Danh sách câu hỏi làm rõ dạng số thứ tự (Chỉ khi TẤT CẢ các mục đều chứa dấu hỏi ?)
      const allLinesAreOrderedQuestions = isOrdered && lines.every(l => {
        const content = l.trim().replace(/^\d+\.\s*/, '')
        return content.includes('?')
      })

      if (allLinesAreQuestions) {
        return (
          <div className="msg-question-cards-list" key={key}>
            {lines.map((line, i) => {
              const content = line.trim().replace(/^[-*]\s/, '')
              return (
                <div className="msg-question-card" key={i}>
                  <span className="msg-question-card__icon">❓</span>
                  <div className="msg-question-card__content">
                    {renderInline(content, `${key}-${i}`)}
                  </div>
                </div>
              )
            })}
          </div>
        )
      }

      if (allLinesAreOrderedQuestions) {
        return (
          <div className="msg-question-cards-list" key={key}>
            {lines.map((line, i) => {
              const match = line.trim().match(/^(\d+)\.\s*(.*)/)
              const num = match ? match[1] : (i + 1)
              const content = match ? match[2] : line.trim()
              return (
                <div className="msg-question-card" key={i}>
                  <span className="msg-question-card__badge">{num}</span>
                  <div className="msg-question-card__content">
                    {renderInline(content, `${key}-${i}`)}
                  </div>
                </div>
              )
            })}
          </div>
        )
      }

      // Phase 2: Báo cáo kết luận / Khuyến nghị hoặc Khối hỗn hợp
      return (
        <div key={key} className="msg-mixed-block">
          {lines.map((line, i) => {
            const trimmed = line.trim()
            const cleanLine = trimmed.replace(/[*#_`]/g, '').trim()

            // 1. Dòng tên bệnh kèm xác suất (Disease Header) - Song ngữ Việt & Anh
            const diseaseMatch = parseUnverifiedConditionScore(cleanLine)
            if (diseaseMatch) {
              return (
                <div key={i} className="disease-item-header">
                  <span className="disease-num">{diseaseMatch.number}.</span>
                  <span className="disease-name">{diseaseMatch.condition}</span>
                  <span className="medical-score-uncertainty" role="note">
                    {UNVERIFIED_MEDICAL_SCORE[lang === 'en' ? 'en' : 'vi']}
                  </span>
                </div>
              )
            }

            // 2. Dòng chi tiết (Dẫn chứng, Lý giải phân biệt, Dấu hiệu cần chú ý, Khuyến nghị...) - Song ngữ
            const hasIconPrefix = /^[\uFFFD\uFE0F\uFE0E\u200B\u00A0\s]*(📋|🔍|⚠️|🩺|💊|📌|[-*•])/.test(trimmed)
            const cleanBullet = trimmed
              .replace(/^[-*•]\s*/, '')
              .replace(/^[\uFFFD\uFE0F\uFE0E\u200B\u00A0\s]*(📋|🔍|⚠️|🩺|💊|📌)[\uFFFD\uFE0F\uFE0E\u200B\u00A0\s]*/g, '')
              .replace(/^[\uFFFD\uFE0F\uFE0E\u200B\u00A0]+/, '')
              .trim()
            const lowerContent = cleanBullet.toLowerCase()
            const isEvidence = lowerContent.includes('dẫn chứng') || lowerContent.includes('bằng chứng') || lowerContent.includes('evidence')
            const isReasoning = lowerContent.includes('lý giải') || lowerContent.includes('differential') || lowerContent.includes('reasoning')
            const isWatch = lowerContent.includes('dấu hiệu') || lowerContent.includes('cảnh báo') || lowerContent.includes('watch for') || lowerContent.includes('warning')
            const isRecommendation = lowerContent.includes('xét nghiệm') || lowerContent.includes('khám') || lowerContent.includes('chuyên khoa') || lowerContent.includes('nghỉ ngơi') || lowerContent.includes('recommendation')

            const isDetailLine = hasIconPrefix || isEvidence || isReasoning || isWatch || isRecommendation

            // Nếu là dòng Dẫn chứng, Lý giải, Dấu hiệu, Khuyến nghị hoặc có gạch đầu dòng / icon
            if (isDetailLine) {
              const isQuestion = cleanBullet.includes('?')

              // Nếu thực sự là câu hỏi lẻ ở Phase 1 (có dấu ?) -> Dùng Thẻ Question Card
              if (isQuestion) {
                return (
                  <div key={i} className="msg-question-card">
                    <span className="msg-question-card__icon">❓</span>
                    <div className="msg-question-card__content">
                      {renderInline(cleanBullet, `${key}-${i}`)}
                    </div>
                  </div>
                )
              }

              // Ngược lại (Dẫn chứng, Lý giải, Dấu hiệu, Khuyến nghị) -> Dùng giao diện dòng chi tiết với icon y tế chuẩn
              let icon = '📌'
              if (trimmed.includes('📋') || isEvidence) icon = '📋'
              else if (trimmed.includes('🔍') || isReasoning) icon = '🔍'
              else if (trimmed.includes('⚠️') || isWatch) icon = '⚠️'
              else if (trimmed.includes('🩺')) icon = '🩺'
              else if (trimmed.includes('💊')) icon = '💊'
              else if (trimmed.includes('📌')) icon = '📌'
              else if (lowerContent.includes('xét nghiệm') || lowerContent.includes('khám') || lowerContent.includes('chuyên khoa')) icon = '🩺'
              else if (lowerContent.includes('nghỉ ngơi') || lowerContent.includes('uống nước')) icon = '💊'

              return (
                <div key={i} className={`disease-detail-line ${isEvidence ? 'disease-detail-line--evidence' : ''}`}>
                  <span className="bullet-dot">{icon}</span>
                  <span className="detail-content">{renderInline(cleanBullet, `${key}-${i}`)}</span>
                </div>
              )
            }

            // 3. Dòng hướng dẫn dẫn dắt câu hỏi (Phase 1)
            if (trimmed.endsWith(':') && (trimmed.toLowerCase().includes('thông tin') || trimmed.toLowerCase().includes('câu hỏi') || trimmed.toLowerCase().includes('hiểu rõ') || trimmed.toLowerCase().includes('chia sẻ'))) {
              return (
                <div key={i} className="msg-intro-guidance">
                  <span className="msg-intro-guidance__icon">🩺</span>
                  <span className="msg-intro-guidance__text">{renderInline(line, `${key}-${i}`)}</span>
                </div>
              )
            }

            // Dòng văn bản bình thường
            return (
              <p key={i} className="detail-plain-line">
                {renderInline(line, `${key}-${i}`)}
              </p>
            )
          })}
        </div>
      )
    }

    default:
      return null
  }
}

// ─── INLINE RENDERER (bold, italic, code, links) ───────────────────────────
function renderInline(text, keyPrefix) {
  // 1. Lọc sạch mọi ký tự Unicode hỏng (\uFFFD), variation selectors đứng một mình (\uFE0F, \uFE0E) và zero-width spaces (\u200B)
  let sanitizedText = (text || '')
    .replace(/[\uFFFD\uFE0F\uFE0E\u200B]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim()

  // 2. Tự động chuẩn hóa các lỗi cú pháp dấu sao markdown thường gặp từ LLM:
  // Ví dụ: *Lưu ý:** -> **Lưu ý:** hoặc **Lưu ý:* -> **Lưu ý:**
  sanitizedText = sanitizedText
    .replace(/\*([^*:\n]+):\*\*/g, '**$1:**')
    .replace(/\*\*([^*:\n]+):\*/g, '**$1:**')

  // 3. Tách chuỗi theo thứ tự ưu tiên: Link -> Bold-Italic (***) -> Bold (**) -> Italic (*) -> Italic (_) -> Inline Code (`)
  return sanitizedText
    .split(/(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`|\[[^\]]+\]\([^)]+\))/g)
    .filter(part => part.length > 0)
    .map((part, i) => {
      const k = `${keyPrefix}-${i}`

      // Bold + Italic / Triple Asterisks: ***text*** → Render as Bold only
      if (part.startsWith('***') && part.endsWith('***') && part.length >= 6) {
        return <strong key={k}>{part.slice(3, -3)}</strong>
      }

      // Bold: **text** → Render as Bold
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return <strong key={k}>{part.slice(2, -2)}</strong>
      }

      // Single Asterisk / Italic marker: *text* → Strip asterisks, render as normal text (no italics)
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        return <span key={k}>{part.slice(1, -1)}</span>
      }

      // Underscore Italic marker: _text_ → Strip underscores, render as normal text (no italics)
      if (part.startsWith('_') && part.endsWith('_') && part.length >= 2) {
        return <span key={k}>{part.slice(1, -1)}</span>
      }

      // Inline code: `code`
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return <code key={k} className="msg-code">{part.slice(1, -1)}</code>
      }

      // Markdown Link / Button: [Label](href)
      if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
        const match = part.match(/^\[(.*?)\]\((.*?)\)$/)
        if (match) {
          const label = match[1]
          const href = match[2]
          if (href.startsWith('#auth')) {
            const tab = href.includes('signin') ? 'signin' : 'signup'
            return (
              <button
                key={k}
                type="button"
                className="msg-auth-cta-link"
                onClick={() => window.dispatchEvent(new CustomEvent('open-auth-modal', { detail: tab }))}
              >
                {label}
              </button>
            )
          }
          if (!/^https?:\/\//i.test(href)) return <span key={k}>{label}</span>
          return (
            <a key={k} href={href} className="msg-inline-link" target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          )
        }
      }

      // Plain text: loại bỏ bất kỳ dấu sao trôi nổi không đóng mở nếu còn sót
      const cleanPlain = part.replace(/(?:^\*|\*$)/g, '')
      return <span key={k}>{cleanPlain}</span>
    })
}
