import { useEffect, useRef } from 'react'
import { MenuIcon, AlertIcon } from './Icons'
import WelcomeScreen from './WelcomeScreen'
import MessageBubble from './MessageBubble'
import ChatInput from './ChatInput'
import './ChatView.css'

export default function ChatView({
  messages,
  isResponding,
  inputValue,
  onInputChange,
  onSend,
  onStop,
  specialtyId,
  onSpecialtyChange,
  onOpenMenu,
  lang = 'vi',
  onToggleLang,
  conversationId,
  account,
}) {
  const scrollRef = useRef(null)
  const shouldFollowStreamRef = useRef(true)
  const scrollFrameRef = useRef(null)
  const isEn = lang === 'en'

  useEffect(() => {
    const el = scrollRef.current
    if (!el || !shouldFollowStreamRef.current) return
    cancelAnimationFrame(scrollFrameRef.current)
    scrollFrameRef.current = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }, [messages])

  useEffect(() => () => cancelAnimationFrame(scrollFrameRef.current), [])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    shouldFollowStreamRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }

  const hasMessages = messages.length > 0

  return (
    <div className="chat-view">
      <header className="workspace-header">
      <button
        type="button"
        className="chat-view__mobile-menu-btn"
        onClick={onOpenMenu}
        aria-label={isEn ? "Open menu" : "Mở menu"}
      >
        <MenuIcon />
      </button>

      <div className="workspace-header__identity"><span className="workspace-purpose">{isEn ? 'Health knowledge workspace' : 'Không gian tri thức sức khỏe'}</span></div>

      <button
        type="button"
        className="lang-single-btn"
        onClick={onToggleLang}
        title={isEn ? "Switch to Vietnamese" : "Switch to English"}
        aria-label="Toggle language"
      >
        {isEn ? "Vietnamese" : "English"}
      </button>
      </header>

      <div className="chat-disclaimer">
        <AlertIcon />
        <span>
          {isEn
            ? "HEALORA AI provides reference information only, and does not replace professional medical diagnosis or treatment."
            : "HEALORA AI cung cấp thông tin tham khảo, không thay thế chẩn đoán hay điều trị của bác sĩ."
          }
        </span>
      </div>

      <div className="chat-body" ref={scrollRef} onScroll={handleScroll}>
        {hasMessages ? (
          <div className="chat-messages" role="log" aria-label={isEn ? 'Conversation' : 'Nội dung trò chuyện'} aria-live="polite" aria-relevant="additions text">
            {messages.map((m, idx) => (
              <MessageBubble
                key={m.id}
                role={m.role}
                content={m.content}
                streaming={m.streaming}
                pipelineStage={m.pipelineStage}
                lang={lang}
                onSend={onSend}
                isLast={idx === messages.length - 1}
                messageId={m.id}
                conversationId={conversationId}
                canRate={Boolean(account)}
              />
            ))}
          </div>
        ) : (
          <WelcomeScreen onPick={onSend} lang={lang} />
        )}
      </div>

      <ChatInput
        value={inputValue}
        onChange={onInputChange}
        onSend={() => onSend(inputValue)}
        onStop={onStop}
        isResponding={isResponding}
        specialtyId={specialtyId}
        onSpecialtyChange={onSpecialtyChange}
        lang={lang}
        isWelcome={!hasMessages}
      />
    </div>
  )
}
