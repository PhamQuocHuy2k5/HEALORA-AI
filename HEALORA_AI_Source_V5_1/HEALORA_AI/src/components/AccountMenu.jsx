import { useEffect, useRef, useState } from 'react'
import { UserCircleIcon, GaugeIcon, CreditCardIcon, SunIcon, MoonIcon, HelpCircleIcon, LogOutIcon, CheckIcon, BrainIcon, ShieldCheckIcon, FileTextIcon } from './Icons'
import { getPlan } from '../data/account'
import { SETTINGS_SECTIONS } from '../data/settingsSections'
import UserAvatar from './UserAvatar'
import './AccountMenu.css'
const icons = { account: UserCircleIcon, security: ShieldCheckIcon, memory: BrainIcon, usage: GaugeIcon, subscription: CreditCardIcon, payment: CreditCardIcon, privacy: FileTextIcon, notifications: HelpCircleIcon, about: FileTextIcon, help: HelpCircleIcon }
export default function AccountMenu({ collapsed, account, theme, onToggleTheme, onThemeChange, onOpenDashboard, onSignOut, lang = 'vi' }) {
  const [open, setOpen] = useState(false), [appearance, setAppearance] = useState(false), [busy, setBusy] = useState(false)
  const ref = useRef(null), trigger = useRef(null), en = lang === 'en'
  const plan = getPlan(account.planId, lang)
  useEffect(() => {
    const outside = event => { if (!ref.current?.contains(event.target)) { setOpen(false); setAppearance(false) } }
    const escape = event => { if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); setAppearance(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape)
    if (open) ref.current?.querySelector('[role="menuitem"]')?.focus()
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  function navigate(id) { onOpenDashboard(id); setOpen(false); setAppearance(false) }
  function keyboard(event) {
    const entries = [...ref.current.querySelectorAll('[role="menuitem"]:not(:disabled)')].filter(element => element.getClientRects().length)
    const index = entries.indexOf(document.activeElement)
    let next
    if (event.key === 'ArrowDown') next = entries[(index + 1) % entries.length]
    if (event.key === 'ArrowUp') next = entries[(index - 1 + entries.length) % entries.length]
    if (event.key === 'Home') next = entries[0]
    if (event.key === 'End') next = entries.at(-1)
    if (next) { event.preventDefault(); next.focus() }
  }
  return <div ref={ref} className="account-menu">
    {open && <div className="account-menu__popover" role="menu" aria-label={en ? 'Account menu' : 'Menu tài khoản'} onKeyDown={keyboard}>
      <div className="account-menu__header"><UserAvatar account={account} /><span className="account-menu__header-text"><strong className="account-menu__name">{account.name}</strong><span className="account-menu__email">{account.username || account.email || (en ? 'Provider account' : 'Tài khoản nhà cung cấp')}</span><small>{plan.name} · {account.role === 'admin' ? 'Admin' : 'User'}</small></span></div>
      <button role="menuitem" className="account-menu__item" onClick={() => navigate('personalization')}><SunIcon /><span>{en ? 'Settings Center' : 'Trung tâm cài đặt'}</span></button>
      {SETTINGS_SECTIONS.filter(section => section.id !== 'personalization').map(section => { const Icon = icons[section.id] || HelpCircleIcon; return <button role="menuitem" key={section.id} className="account-menu__item" onClick={() => navigate(section.id)}><Icon /><span>{en ? section.en : section.vi}</span>{section.id === 'subscription' && <span className="account-menu__badge">{plan.name}</span>}</button> })}
      <button role="menuitem" className="account-menu__item" aria-expanded={appearance} onClick={() => setAppearance(value => !value)}>{theme === 'dark' ? <MoonIcon /> : <SunIcon />}<span>{en ? 'Quick appearance' : 'Đổi giao diện nhanh'}</span></button>
      {appearance && <div className="account-menu__submenu">{[['light', 'Sáng', 'Light'], ['dark', 'Tối', 'Dark'], ['system', 'Hệ thống', 'System']].map(([mode,vi,label]) => <button role="menuitem" key={mode} className="account-menu__item account-menu__item--sub" onClick={() => onThemeChange ? onThemeChange(mode) : mode !== theme && onToggleTheme?.()}><span>{en ? label : vi}</span>{theme === mode && <CheckIcon />}</button>)}</div>}
      {account.role === 'admin' && <button role="menuitem" className="account-menu__item" onClick={() => { window.location.assign('/admin') }}><GaugeIcon /><span>Admin Dashboard</span></button>}
      <div className="account-menu__divider" />
      <button role="menuitem" disabled={busy} className="account-menu__item account-menu__item--danger" onClick={async () => { setBusy(true); try { await onSignOut() } finally { setBusy(false); setOpen(false) } }}><LogOutIcon /><span>{en ? 'Sign out' : 'Đăng xuất'}</span></button>
    </div>}
    <button ref={trigger} className={`account-menu__trigger ${collapsed ? 'account-menu__trigger--collapsed' : ''}`} onClick={() => setOpen(value => !value)} aria-haspopup="menu" aria-expanded={open} aria-label={en ? 'Open account menu' : 'Mở menu tài khoản'}><UserAvatar account={account} />{!collapsed && <span className="account-menu__trigger-text"><span className="account-menu__name">{account.name}</span><span className="account-menu__email">{account.username || account.email} · {plan.name}</span></span>}</button>
  </div>
}

