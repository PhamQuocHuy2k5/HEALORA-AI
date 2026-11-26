import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createId } from '../utils/id'
import { streamAssistantReply, fetchSmartTitle, shouldGenerateSmartTitle } from '../services/aiService'
import { apiUrl } from '../services/api'
import { DEFAULT_SPECIALTY_ID } from '../data/specialties'

const ACTIVE_CHAT_STORAGE_KEY = 'medai_active_chat_id'

function makeConversation(specialtyId = DEFAULT_SPECIALTY_ID) {
  return {
    id: createId(),
    title: 'Cuộc trò chuyện mới',
    specialtyId,
    messages: [],
    createdAt: Date.now(),
  }
}

function titleFromText(text) {
  const cleaned = text
    .replace(/\[.*?\]/g, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length <= 25) return cleaned
  return `${cleaned.slice(0, 25)}…`
}

export function useChat(account, lang = 'vi') {
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState(() => localStorage.getItem(ACTIVE_CHAT_STORAGE_KEY) || null)
  const [isResponding, setIsResponding] = useState(false)
  const [historyError, setHistoryError] = useState(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyEpoch, setHistoryEpoch] = useState(0)
  const retryHistory = useCallback(() => setHistoryEpoch(value => value + 1), [])
  const abortRef = useRef(null)
  const guestOnlyConversationIdsRef = useRef(new Set())
  // Mirror of the latest conversations state so async callbacks can read fresh
  // data without performing side effects inside setState updaters (which
  // double-fire under React StrictMode).
  const conversationsRef = useRef(conversations)
  useEffect(() => {
    conversationsRef.current = conversations
  }, [conversations])

  const activeIdRef = useRef(activeId)
  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

  const prevAccountRef = useRef(account)

  // Abort any in-flight stream when the hook unmounts.
  useEffect(() => () => abortRef.current?.abort(), [])

  // Lưu activeId vào state & localStorage (chỉ khi có id hợp lệ)
  const setActiveIdAndPersist = useCallback((id) => {
    setActiveId(id)
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, id)
    } else {
      localStorage.removeItem(ACTIVE_CHAT_STORAGE_KEY)
    }
  }, [])

  // Load conversations từ MongoDB khi tài khoản đã xác thực
  useEffect(() => {
    const prevAccount = prevAccountRef.current
    prevAccountRef.current = account
    if (prevAccount && account && prevAccount.id !== account.id) {
      abortRef.current?.abort()
      setConversations([]); conversationsRef.current = []; setActiveIdAndPersist(null); setIsResponding(false)
    }

    if (!account) {
      setHistoryError(null)
      setHistoryLoading(false)
      if (prevAccount) {
        // Đăng xuất: dọn sạch hội thoại tài khoản cũ và activeId
        setConversations([])
        conversationsRef.current = []
        setActiveIdAndPersist(null)
      }
      return
    }

    const guestConversationsAtSignIn = conversationsRef.current.filter(conversation =>
      Array.isArray(conversation.messages) && conversation.messages.some(message => message.content?.trim()),
    )
    for (const conversation of guestConversationsAtSignIn) guestOnlyConversationIdsRef.current.add(conversation.id)

    let cancelled = false
    setHistoryLoading(true)
    setHistoryError(null)
    fetch(apiUrl('/api/chat/conversations'), { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (cancelled || !data.conversations) return
        const serverList = data.conversations
        const currentLocal = conversationsRef.current || []

        // Tìm các cuộc trò chuyện cục bộ có nội dung chưa được lưu lên server (như khách chat trước khi login)
        const unsavedLocals = currentLocal.filter(
          (local) =>
            Array.isArray(local.messages) &&
            local.messages.some((m) => m.content && m.content.trim()) &&
            !serverList.some((s) => s.id === local.id),
        )

        // Tự động lưu các cuộc trò chuyện này vào tài khoản vừa đăng nhập trên MongoDB
        const importGuestHistory = unsavedLocals.length > 0 && window.confirm(
          unsavedLocals.length === 1
            ? 'Bạn có muốn lưu hội thoại khách hiện tại vào tài khoản này? Nếu từ chối, hội thoại chỉ còn trong phiên trình duyệt hiện tại và không được tải lên tài khoản.'
            : `Bạn có muốn lưu ${unsavedLocals.length} hội thoại khách vào tài khoản này? Nếu từ chối, chúng chỉ còn trong phiên trình duyệt hiện tại và không được tải lên tài khoản.`,
        )
        if (importGuestHistory) for (const conv of unsavedLocals) {
          const validMessages = (conv.messages || [])
            .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
            .map((m) => ({ id: m.id, role: m.role, content: m.content }))

          if (validMessages.length > 0) {
            fetch(apiUrl('/api/chat/conversations'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                id: conv.id,
                title: conv.title || 'Cuộc trò chuyện mới',
                specialtyId: conv.specialtyId || DEFAULT_SPECIALTY_ID,
                messages: validMessages,
                lang: localStorage.getItem('medai_lang') || 'vi',
              }),
            }).then(response => {
              if (!response.ok) throw new Error(`Guest history import failed (HTTP ${response.status}).`)
              guestOnlyConversationIdsRef.current.delete(conv.id)
            }).catch((err) => console.error('Guest history import failed:', err))
          }
        }

        // Hợp nhất danh sách: các hội thoại vừa tạo cục bộ lên trước, tiếp đến serverList
        // Nếu đã có trên server nhưng bản cục bộ có nhiều tin nhắn hơn, ưu tiên bản cục bộ
        const merged = [
          ...unsavedLocals,
          ...serverList.map((serverConv) => {
            const localMatch = currentLocal.find((c) => c.id === serverConv.id)
            if (localMatch && (localMatch.messages?.length ?? 0) > (serverConv.messages?.length ?? 0)) {
              return localMatch
            }
            return serverConv
          }),
        ]

        setConversations(merged)
        conversationsRef.current = merged

        // Đảm bảo activeId trỏ đúng cuộc trò chuyện
        const targetActive = activeIdRef.current || localStorage.getItem(ACTIVE_CHAT_STORAGE_KEY)
        if (targetActive && merged.some((c) => c.id === targetActive)) {
          setActiveIdAndPersist(targetActive)
        } else if (merged.length > 0) {
          setActiveIdAndPersist(merged[0].id)
        } else {
          setActiveIdAndPersist(null)
        }
      })
      .catch((err) => {
        console.error('Không thể tải lịch sử trò chuyện:', err)
        if (!cancelled) setHistoryError('load_failed')
      })
      .finally(() => { if (!cancelled) setHistoryLoading(false) })

    return () => {
      cancelled = true
    }
  // Account identity controls ownership; profile/preference changes do not reload history.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, setActiveIdAndPersist, historyEpoch])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  )

  const persistConversation = useCallback((conv, lang) => {
    if (!account || !conv || guestOnlyConversationIdsRef.current.has(conv.id)) return
    fetch(apiUrl('/api/chat/conversations'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        id: conv.id,
        title: conv.title,
        specialtyId: conv.specialtyId,
        messages: conv.messages,
        lang,
      }),
    }).then(res => { if (!res.ok) throw new Error('History save unavailable') })
      .catch(() => setHistoryError('save_failed'))
  }, [account])

  const startNewConversation = useCallback((specialtyId) => {
    const conv = makeConversation(specialtyId)
    setConversations((prev) => [conv, ...prev])
    setActiveIdAndPersist(conv.id)
    return conv.id
  }, [setActiveIdAndPersist])

  const selectConversation = useCallback((id) => {
    setActiveIdAndPersist(id)
  }, [setActiveIdAndPersist])

  const deleteConversation = useCallback(async (id) => {
    if (account) {
      try {
        const response = await fetch(apiUrl(`/api/chat/conversations/${encodeURIComponent(id)}`), { method: 'DELETE', credentials: 'include' })
        if (!response.ok && response.status !== 404) throw new Error(lang === 'en' ? 'Could not delete the saved conversation. Try again.' : 'Chưa thể xóa hội thoại đã lưu. Vui lòng thử lại.')
      } catch (error) { setHistoryError(error.message); return }
    }
    const remaining = conversationsRef.current.filter((c) => c.id !== id)
    setConversations(remaining)
    conversationsRef.current = remaining
    const currentSaved = localStorage.getItem(ACTIVE_CHAT_STORAGE_KEY)
    if (currentSaved === id || activeId === id) {
      const nextActive = remaining.length > 0 ? remaining[0].id : null
      setActiveIdAndPersist(nextActive)
    }
  }, [account, activeId, lang, setActiveIdAndPersist])

  const renameConversation = useCallback(async (id, requestedTitle) => {
    const title = typeof requestedTitle === 'string' ? requestedTitle.trim() : ''
    if (!title || title.length > 200) throw new Error(lang === 'en' ? 'Enter a title from 1 to 200 characters.' : 'Tiêu đề cần có từ 1 đến 200 ký tự.')
    const current = conversationsRef.current.find(conversation => conversation.id === id)
    if (!current) throw new Error(lang === 'en' ? 'Conversation not found.' : 'Không tìm thấy cuộc trò chuyện.')

    if (account && !guestOnlyConversationIdsRef.current.has(id)) {
      const response = await fetch(apiUrl(`/api/chat/conversations/${encodeURIComponent(id)}/title`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title }),
      })
      if (!response.ok) throw new Error(lang === 'en' ? 'Could not rename the saved conversation.' : 'Chưa thể đổi tên cuộc trò chuyện đã lưu.')
    }

    const updated = conversationsRef.current.map(conversation => conversation.id === id ? { ...conversation, title } : conversation)
    conversationsRef.current = updated
    setConversations(updated)
  }, [account, lang])

  const setSpecialty = useCallback((convId, specialtyId) => {
    const updated = conversationsRef.current.map((c) => (c.id === convId ? { ...c, specialtyId } : c))
    setConversations(updated)
    persistConversation(updated.find((c) => c.id === convId), undefined)
  }, [persistConversation])

  const stopResponding = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const sendMessage = useCallback(
    async (text, specialtyIdForNew, lang = 'vi', suggestionId = null) => {
      const trimmed = text.trim()
      if (!trimmed || isResponding) return

      let convId = activeId
      let baseMessages = activeConversation?.messages ?? []
      let specialtyId = activeConversation?.specialtyId ?? specialtyIdForNew ?? DEFAULT_SPECIALTY_ID

      if (!convId) {
        const conv = makeConversation(specialtyIdForNew)
        convId = conv.id
        specialtyId = conv.specialtyId
        baseMessages = []
        setActiveIdAndPersist(convId)
      }

      const userMessage = { id: createId(), role: 'user', content: trimmed }
      const assistantId = createId()
      const assistantMessage = { id: assistantId, role: 'assistant', content: '', streaming: true, pipelineStage: 'intake' }
      const messagesForApi = [...baseMessages, userMessage]

      // Thêm cuộc hội thoại và tin nhắn đồng bộ vào state
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convId)
        if (!exists) {
          const newConv = {
            id: convId,
            title: titleFromText(trimmed),
            specialtyId,
            messages: [userMessage, assistantMessage],
            createdAt: Date.now(),
          }
          return [newConv, ...prev]
        }

        return prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: c.messages.length === 0 ? titleFromText(trimmed) : c.title,
                messages: [...c.messages, userMessage, assistantMessage],
              }
            : c,
        )
      })

      // Nếu là câu thoại đầu tiên của đoạn chat, tự động tạo tiêu đề ChatGPT súc tích
      if (baseMessages.length === 0 && shouldGenerateSmartTitle(trimmed)) {
        const targetConvId = convId
        fetchSmartTitle(trimmed, lang).then((smartTitle) => {
          if (!smartTitle) return
          setConversations((prev) =>
            prev.map((c) => (c.id === targetConvId ? { ...c, title: smartTitle } : c)),
          )
          const conv = conversationsRef.current.find((c) => c.id === targetConvId)
          persistConversation(conv ? { ...conv, title: smartTitle } : null, lang)
        })
      }

      const controller = new AbortController()
      abortRef.current = controller
      setIsResponding(true)

      const appendToken = (chunk) => {
        setConversations((prev) => {
          const updated = prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantId ? { ...m, content: m.content + chunk } : m,
                  ),
                }
              : c,
          )
          conversationsRef.current = updated
          return updated
        })
      }

      const updateStatus = (stage) => {
        setConversations((prev) => {
          const updated = prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantId ? { ...m, pipelineStage: stage } : m,
                  ),
                }
              : c,
          )
          conversationsRef.current = updated
          return updated
        })
      }

      let responseFailed = false
      let responseError = null
      try {
        await streamAssistantReply({
          messages: messagesForApi,
          specialtyId,
          lang,
          isSuggestionDemo: !!suggestionId,
          suggestionId,
          conversationId: specialtyId === DEFAULT_SPECIALTY_ID ? convId : undefined,
          signal: controller.signal,
          onToken: appendToken,
          onStatus: updateStatus,
        })
      } catch (err) {
        responseFailed = err?.name !== 'AbortError'
        if (responseFailed) responseError = err
      } finally {
        setConversations((prev) => {
          const updated = prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: responseFailed
                    ? c.messages.filter((m) => m.id !== assistantId)
                    : c.messages.map((m) => m.id === assistantId ? { ...m, streaming: false } : m),
                }
              : c,
          )
          conversationsRef.current = updated
          // CHỈ LƯU VÀO MONGODB KHI TÀI KHOẢN ĐÃ ĐĂNG NHẬP (ACCOUNT != NULL)
          persistConversation(updated.find((c) => c.id === convId), lang)
          return updated
        })

        setIsResponding(false)
        abortRef.current = null
      }
      if (responseFailed) {
        const error = new Error('AI_UNAVAILABLE')
        if (responseError?.userMessage) error.userMessage = responseError.userMessage
        throw error
      }
    },
    [activeId, activeConversation, isResponding, persistConversation, setActiveIdAndPersist],
  )

  return {
    clearLocalHistory: () => { abortRef.current?.abort(); setConversations([]); conversationsRef.current = []; setActiveIdAndPersist(null); setIsResponding(false); setHistoryError(null); setHistoryEpoch(value => value + 1) },
    conversations,
    activeId,
    activeConversation,
    isResponding,
    historyError,
    historyLoading,
    retryHistory,
    sendMessage,
    stopResponding,
    startNewConversation,
    selectConversation,
    deleteConversation,
    renameConversation,
    setSpecialty,
  }
}
