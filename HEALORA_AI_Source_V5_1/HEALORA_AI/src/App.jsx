import { useState, useEffect } from 'react'
import Sidebar from './components/Sidebar'
import ChatView from './components/ChatView'
import DashboardView from './components/DashboardView'
import SettingsModal from './components/SettingsModal'
import AuthModal from './components/AuthModal'
import Toast from './components/Toast'
import { useChat } from './hooks/useChat'
import { useTheme } from './hooks/useTheme'
import { useAccount } from './hooks/useAccount'
import { useToast } from './hooks/useToast'
import { DEFAULT_SPECIALTY_ID } from './data/specialties'
import LegalPage from './components/LegalPage'
import LandingPage from './components/LandingPage'
import './App.css'
import './visual-refinements.css'
import './styles/settings-center.css'
import { settingsSectionFromPath } from './data/settingsSections'
import { apiRequest } from './services/api'

function App() {
  const themeControls = useTheme()
  const legalPath = window.location.pathname
  if (legalPath === '/privacy-policy' || legalPath === '/terms') {
    return <LegalPage type={legalPath === '/terms' ? 'terms' : 'privacy'} />
  }
  return <AppContent themeControls={themeControls} />
}

function AppContent({ themeControls }) {
  const {
    account,
    signUpForm,
    verifySignUpEmail,
    requestPasswordReset,
    confirmPasswordReset,
    signInForm,
    signInWithGoogle,
    signInWithFacebook,
    resendSignUpEmail,
    updateName,
    changePassword,
    toggleAutoRenew,
    setPlan,
    updateAccountUser,
    deleteAccount,
    refetchAccount,
    signOut,
    fetchUsage,
    fetchPlans,
  } = useAccount()
  const { theme, toggleTheme, setTheme } = themeControls
  const { message: toastMessage, showToast } = useToast()

  const [inputValue, setInputValue] = useState('')
  const [pendingSpecialtyId, setPendingSpecialtyId] = useState(DEFAULT_SPECIALTY_ID)
  const [searchTerm, setSearchTerm] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [view, setView] = useState(window.location.pathname === '/' ? 'landing' : 'chat')
  const [settingsTab, setSettingsTab] = useState(() => settingsSectionFromPath(window.location.pathname))
  const [authTab, setAuthTab] = useState(null)
  const [lang, setLang] = useState(localStorage.getItem('medai_lang') || 'vi')
  const chat = useChat(account, lang)

  const isAdminPath = window.location.pathname === '/admin' || window.location.pathname === '/admin/'
  function openSettings(id) { window.history.pushState({}, '', `/settings/${id}`); setSettingsTab(id); setView('chat') }
  function closeSettings() { setSettingsTab(null); window.history.replaceState({}, '', '/chat') }
  function applyPreferences(preferences) {
    if (preferences.theme) setTheme(preferences.theme)
    if (preferences.language) { setLang(preferences.language); localStorage.setItem('medai_lang', preferences.language); document.documentElement.lang = preferences.language }
  }
  useEffect(() => { if (account?.preferences) {
    const { themePreferenceSet, ...preferences } = account.preferences
    // Accounts created before this setting existed received an automatic
    // `system` default. Apply server theme only after the user saved one.
    if (themePreferenceSet === true && preferences.theme) setTheme(preferences.theme)
    if (preferences.language) applyPreferences({ language: preferences.language })
  }
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, account?.preferences?.theme, account?.preferences?.themePreferenceSet, account?.preferences?.language])
  useEffect(() => {
    const navigate = () => { const section = settingsSectionFromPath(window.location.pathname); setSettingsTab(section); setView(window.location.pathname === '/' ? 'landing' : window.location.pathname.startsWith('/admin') ? 'dashboard' : 'chat') }
    window.addEventListener('popstate', navigate); return () => window.removeEventListener('popstate', navigate)
  }, [])
  useEffect(() => { if (settingsTab && account === null && !authTab) setAuthTab('signin') }, [settingsTab, account, authTab])
  async function changeTheme(mode) {
    setTheme(mode)
    if (account) try { const result = await apiRequest('/api/account/preferences', { method: 'PATCH', body: JSON.stringify({ theme: mode }) }); updateAccountUser(result.user) }
    catch { showToast(lang === 'en' ? 'Applied on this device; account synchronization failed.' : 'Đã áp dụng trên thiết bị; chưa đồng bộ được tài khoản.') }
  }

  // Tự động chuyển view nếu truy cập trực tiếp đường dẫn /admin
  useEffect(() => {
    if (isAdminPath && account?.role === 'admin' && view !== 'dashboard') {
      setView('dashboard')
    } else if (isAdminPath && account === null && !authTab) {
      // account === null nghĩa là đã xác nhận khách (undefined = đang loading),
      // tránh nhảy modal đăng nhập trong lúc /api/auth/me chưa trả về.
      setAuthTab('signin')
    }
  }, [isAdminPath, account, authTab, view])

  useEffect(() => {
    // Nếu người dùng không phải admin cố tình truy cập vào trang dashboard
    if (account && account.role !== 'admin' && (view === 'dashboard' || isAdminPath)) {
      setView('chat')
      showToast(lang === 'en' ? 'Unauthorized: Admin access only' : 'Bạn không có quyền truy cập trang quản trị.')
      if (window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/')
      }
    }
  }, [account, view, lang, isAdminPath, showToast])

  useEffect(() => {
    const handleOpenAuth = (e) => {
      const tab = e.detail === 'signin' ? 'signin' : 'signup'
      setAuthTab(tab)
    }
    window.addEventListener('open-auth-modal', handleOpenAuth)
    return () => window.removeEventListener('open-auth-modal', handleOpenAuth)
  }, [])

  const specialtyId = chat.activeConversation?.specialtyId ?? pendingSpecialtyId

  function handleToggleLang() {
    const nextLang = lang === 'en' ? 'vi' : 'en'
    setLang(nextLang)
    localStorage.setItem('medai_lang', nextLang)
    document.documentElement.lang = nextLang
    if (account) apiRequest('/api/account/preferences', { method: 'PATCH', body: JSON.stringify({ language: nextLang }) }).then(result => updateAccountUser(result.user)).catch(() => showToast(nextLang === 'en' ? 'Language saved on this device only.' : 'Ngôn ngữ mới chỉ được lưu trên thiết bị này.'))
    showToast(nextLang === 'en' ? 'Language switched to English' : 'Đã chuyển sang Tiếng Việt')
  }

  function handleSpecialtyChange(newId) {
    if (chat.activeConversation) {
      chat.setSpecialty(chat.activeConversation.id, newId)
    } else {
      setPendingSpecialtyId(newId)
    }
  }

  function handleSend(text, suggestionId = null) {
    const toSend = (text ?? '').trim() || inputValue.trim()
    if (!toSend || chat.isResponding) return
    setInputValue('')
    chat.sendMessage(toSend, specialtyId, lang, suggestionId).catch((error) => {
      showToast(error?.userMessage || (lang === 'en'
        ? 'The AI service is temporarily unavailable. Please try again.'
        : 'Dịch vụ AI tạm thời chưa thể phản hồi. Vui lòng thử lại.'))
    })
  }

  function openWorkspace() {
    window.history.replaceState({}, '', '/chat')
    setView('chat'); setMobileOpen(false)
  }
  function openLanding() {
    window.history.replaceState({}, '', '/')
    setView('landing'); setMobileOpen(false)
  }

  function handleNewChat() {
    chat.startNewConversation(pendingSpecialtyId)
    setMobileOpen(false)
  }

  function handleSelectConversation(id) {
    chat.selectConversation(id)
    setMobileOpen(false)
  }

  async function handleUpdateName(name) {
    try {
      await updateName(name)
      showToast(lang === 'en' ? 'Profile changes saved' : 'Đã lưu thay đổi hồ sơ')
    } catch (err) {
      showToast(err.message)
    }
  }

  async function handleSetPlan(planId) {
    try {
      await setPlan(planId)
      setSettingsTab(null)
      if (planId === 'pro') {
        showToast(lang === 'en' ? 'Your plan has been updated.' : 'Đã cập nhật gói sử dụng.')
      } else {
        showToast(lang === 'en' ? 'Switched to the Free plan.' : 'Đã chuyển về gói Miễn phí.')
      }
    } catch (err) {
      showToast(err.message)
    }
  }

  async function handleSignOut() {
    try { await signOut() } catch (error) { showToast(error.message); return }
    window.history.replaceState({}, '', '/chat')
    setView('chat')
    setMobileOpen(false)
    showToast(lang === 'en' ? 'Logged out' : 'Đã đăng xuất')
  }

  function handleHelp() {
    if (account) {
      openSettings('help')
    } else {
      setAuthTab('signin')
    }
  }

  function handleAuthed(user, message) {
    setAuthTab(null)
    if (settingsTab) { setView('chat'); window.history.replaceState({}, '', `/settings/${settingsTab}`) }
    else if (user?.role === 'admin') { window.history.replaceState({}, '', '/admin'); setView('dashboard') }
    else openWorkspace()
    showToast(message)
  }

  function handleDashboardBack() {
    window.history.replaceState({}, '', '/chat')
    setView('chat')
  }

  if (view === 'dashboard' && account?.role === 'admin') {
    return (
      <div className="app-shell-dashboard" style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
        <DashboardView
          account={account}
          onBack={handleDashboardBack}
          onSignOut={handleSignOut}
          lang={lang}
        />
        <Toast message={toastMessage} />
      </div>
    )
  }

  return (
    <div className={view === 'landing' ? 'site-shell' : 'app-shell'}>
      {view === 'landing' ? <LandingPage account={account} onStart={openWorkspace} onOpenAuth={(tab = 'signin') => setAuthTab(tab)} lang={lang} onToggleLang={handleToggleLang}
        onAdmin={() => { window.history.replaceState({}, '', '/admin'); setView('dashboard') }} /> : <>
      <div className={`sidebar-wrapper ${mobileOpen ? 'sidebar-wrapper--open' : ''}`}>
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((c) => !c)}
          conversations={chat.conversations}
          activeId={chat.activeId}
          onSelect={handleSelectConversation}
          onNewChat={handleNewChat}
          onDelete={chat.deleteConversation}
          onRename={chat.renameConversation}
          theme={theme}
          onToggleTheme={toggleTheme}
          onThemeChange={changeTheme}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          account={account}
          onOpenSettings={openSettings}
          onSignOut={handleSignOut}
          onHelp={handleHelp}
          onOpenAuth={() => setAuthTab('signin')}
          onHome={openLanding}
          historyError={chat.historyError}
          historyLoading={chat.historyLoading}
          onRetryHistory={chat.retryHistory}
          lang={lang}
        />
      </div>

      {mobileOpen && <div className="app-backdrop" onClick={() => setMobileOpen(false)} />}

      <ChatView
        conversationId={chat.activeConversation?.id}
        account={account}
        messages={chat.activeConversation?.messages ?? []}
        isResponding={chat.isResponding}
        inputValue={inputValue}
        onInputChange={setInputValue}
        onSend={handleSend}
        onStop={chat.stopResponding}
        specialtyId={specialtyId}
        onSpecialtyChange={handleSpecialtyChange}
        onOpenMenu={() => setMobileOpen(true)}
        lang={lang}
        onToggleLang={handleToggleLang}
      />
      </>}

      {settingsTab && account && (
        <SettingsModal
          activeTab={settingsTab}
          onChangeTab={openSettings}
          onClose={closeSettings}
          theme={theme}
          onApplyPreferences={applyPreferences}
          onHistoryCleared={chat.clearLocalHistory}
          account={account}
          onUpdateName={handleUpdateName}
          onChangePassword={changePassword}
          onToggleAutoRenew={toggleAutoRenew}
          onSetPlan={handleSetPlan}
          onUpdateAccount={updateAccountUser}
          onRefetchAccount={refetchAccount}
          onSignOut={handleSignOut}
          onDeleteAccount={deleteAccount}
          onFetchUsage={fetchUsage}
          onFetchPlans={fetchPlans}
          showToast={showToast}
          lang={lang}
        />
      )}

      {authTab && (
        <AuthModal
          initialTab={authTab}
          lang={lang}
          onClose={() => {
            setAuthTab(null)
            if (settingsTab) closeSettings()
            if (isAdminPath) {
              window.history.replaceState({}, '', '/')
              setView('chat')
            }
          }}
          onSignUpForm={signUpForm}
          onVerifySignUpEmail={verifySignUpEmail}
          onRequestPasswordReset={requestPasswordReset}
          onConfirmPasswordReset={confirmPasswordReset}
          onSignInForm={signInForm}
          onSignInWithGoogle={signInWithGoogle}
          onSignInWithFacebook={signInWithFacebook}
          onResendSignUpEmail={resendSignUpEmail}
          onAuthed={handleAuthed}
        />
      )}

      <Toast message={toastMessage} />
    </div>
  )
}

export default App
