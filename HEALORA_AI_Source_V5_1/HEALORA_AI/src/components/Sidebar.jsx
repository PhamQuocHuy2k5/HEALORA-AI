import { useState } from 'react'
import { MenuIcon, PlusIcon, SearchIcon, TrashIcon, EditIcon, LogInIcon } from './Icons'
import BrandLogo from './BrandLogo'
import AccountMenu from './AccountMenu'
import './Sidebar.css'

export default function Sidebar({
  collapsed,
  onToggleCollapsed,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onRename,
  theme,
  onToggleTheme,
  onThemeChange,
  searchTerm,
  onSearchTermChange,
  account,
  onOpenSettings,
  onSignOut,
  onHelp,
  onOpenAuth,
  onHome,
  historyError,
  historyLoading,
  onRetryHistory,
  lang = 'vi',
}) {
  const isEn = lang === 'en'
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [titleDraft, setTitleDraft] = useState('')
  const [renameError, setRenameError] = useState('')

  const filtered = searchTerm
    ? conversations.filter((c) => c.title.toLowerCase().includes(searchTerm.toLowerCase()))
    : conversations

  const targetConv = conversations.find((c) => c.id === confirmDeleteId)

  return (
    <>
      <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''}`}>
        <div className="sidebar__top">
          <button
            className="icon-btn"
            onClick={onToggleCollapsed}
            title={collapsed ? (isEn ? 'Expand menu' : 'Mở rộng menu') : (isEn ? 'Collapse menu' : 'Thu gọn menu')}
            aria-label="Toggle sidebar"
          >
            <MenuIcon />
          </button>
          <button className="sidebar__brand" onClick={onHome} aria-label={isEn ? 'HEALORA home' : 'Trang chủ HEALORA'}>
              <BrandLogo variant={collapsed ? 'icon' : 'horizontal'} size={collapsed ? 36 : 185} decorative />
          </button>
        </div>

        <button className="new-chat-btn" onClick={onNewChat}>
          <PlusIcon />
          {!collapsed && <span>{isEn ? 'New conversation' : 'Cuộc trò chuyện mới'}</span>}
        </button>

        {!collapsed && (
          <div className="sidebar__search">
            <SearchIcon className="sidebar__search-icon" />
            <input
              type="text"
              placeholder={isEn ? "Search conversations" : "Tìm kiếm cuộc trò chuyện"}
              aria-label={isEn ? 'Search conversations' : 'Tìm kiếm cuộc trò chuyện'}
              value={searchTerm}
              onChange={(e) => onSearchTermChange(e.target.value)}
            />
          </div>
        )}

        {!collapsed && (
          <nav className="sidebar__history" aria-label={isEn ? 'Recent conversations' : 'Lịch sử trò chuyện'}>
            {historyLoading && <p role="status" className="sidebar-sync-status">{isEn ? 'Loading history…' : 'Đang tải lịch sử…'}</p>}
            {historyError && <div className="sidebar-sync-error" role="alert"><p>{isEn ? 'History could not be synchronized.' : 'Chưa đồng bộ được lịch sử.'}</p><button onClick={onRetryHistory} disabled={historyLoading}>{isEn ? 'Retry' : 'Thử lại'}</button></div>}
            <p className="sidebar__section-label">{isEn ? 'Recent' : 'Gần đây'}</p>
            <ul>
              {filtered.map((conv) => (
                <li key={conv.id} className="history-row">
                  {editingId === conv.id ? (
                    <form className="history-item__rename-form" onSubmit={async (event) => {
                      event.preventDefault()
                      try {
                        await onRename(conv.id, titleDraft)
                        setEditingId(null)
                        setRenameError('')
                      } catch (error) {
                        setRenameError(error.message || (isEn ? 'Could not rename this conversation.' : 'Chưa thể đổi tên cuộc trò chuyện.'))
                      }
                    }}>
                      <input autoFocus maxLength={200} value={titleDraft} onChange={event => setTitleDraft(event.target.value)}
                        aria-label={isEn ? 'Conversation title' : 'Tên cuộc trò chuyện'} />
                      <button type="submit" disabled={!titleDraft.trim()} aria-label={isEn ? 'Save title' : 'Lưu tên'}>✓</button>
                      <button type="button" onClick={() => { setEditingId(null); setRenameError('') }} aria-label={isEn ? 'Cancel rename' : 'Hủy đổi tên'}>×</button>
                    </form>
                  ) : (
                    <button
                      className={`history-item ${conv.id === activeId ? 'history-item--active' : ''}`}
                      onClick={() => onSelect(conv.id)}
                      title={conv.title}
                      aria-current={conv.id === activeId ? 'page' : undefined}
                    >
                      <span className="history-item__title">{conv.title}</span>
                    </button>
                  )}
                  {editingId !== conv.id && <button
                    className="history-item__rename"
                    type="button"
                    onClick={(event) => { event.stopPropagation(); setTitleDraft(conv.title); setRenameError(''); setEditingId(conv.id) }}
                    aria-label={isEn ? `Rename "${conv.title}"` : `Đổi tên "${conv.title}"`}
                    title={isEn ? 'Rename conversation' : 'Đổi tên cuộc trò chuyện'}
                  ><EditIcon /></button>}
                    <button
                      className="history-item__delete"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setConfirmDeleteId(conv.id)
                      }}
                      aria-label={isEn ? `Delete "${conv.title}"` : `Xóa "${conv.title}"`}
                    >
                      <TrashIcon />
                    </button>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="sidebar__empty">{isEn ? 'No conversations' : 'Không có cuộc trò chuyện nào'}</li>
              )}
            </ul>
            {renameError && <p className="history-rename-error" role="alert">{renameError}</p>}
          </nav>
        )}

        <div className="sidebar__bottom">
          {account === undefined ? (
            <div className="sidebar__account-placeholder" />
          ) : account ? (
            <AccountMenu
              collapsed={collapsed}
              account={account}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onThemeChange={onThemeChange}
              onOpenDashboard={onOpenSettings}
              onSignOut={onSignOut}
              onHelp={onHelp}
              lang={lang}
            />
          ) : (
            <button
              className={`guest-login-btn ${collapsed ? 'guest-login-btn--collapsed' : ''}`}
              onClick={onOpenAuth}
            >
              <LogInIcon />
              {!collapsed && <span>{isEn ? 'Sign in / Sign up' : 'Đăng nhập / Đăng ký'}</span>}
            </button>
          )}
          {!collapsed && (
            <p className="sidebar__disclaimer">
              {isEn 
                ? "HEALORA AI is for reference only, not a replacement for a doctor's diagnosis."
                : "HEALORA AI chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ."
              }
            </p>
          )}
        </div>
      </aside>

      {confirmDeleteId && targetConv && (
        <div className="delete-modal-overlay" onClick={() => setConfirmDeleteId(null)}>
          <div className="delete-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="delete-modal-title">
              {isEn ? "Delete chat?" : "Xóa đoạn chat?"}
            </h3>
            <p className="delete-modal-body">
              {isEn ? (
                <>This action will delete <strong>{targetConv.title}</strong>.</>
              ) : (
                <>Hành động này sẽ xóa <strong>{targetConv.title}</strong>.</>
              )}
            </p>
            <div className="delete-modal-actions">
              <button
                type="button"
                className="delete-modal-btn delete-modal-btn--cancel"
                onClick={() => setConfirmDeleteId(null)}
              >
                {isEn ? "Cancel" : "Hủy bỏ"}
              </button>
              <button
                type="button"
                className="delete-modal-btn delete-modal-btn--confirm"
                onClick={() => {
                  onDelete(confirmDeleteId)
                  setConfirmDeleteId(null)
                }}
              >
                {isEn ? "Delete" : "Xóa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
