export default function UserAvatar({ account, className = '' }) {
  const source = account?.picture || account?.avatar
  const provider = (account?.avatarStyle || 'provider') === 'provider'
  if (provider && typeof source === 'string' && source.startsWith('https://')) {
    return <img className={`user-avatar ${className}`} src={source} alt="" referrerPolicy="no-referrer" />
  }
  const style = ['blue', 'teal', 'navy'].includes(account?.avatarStyle) ? account.avatarStyle : 'blue'
  return <span aria-hidden="true" className={`user-avatar user-avatar--${style} ${className}`}>{(account?.name || account?.username || 'U').trim().charAt(0).toUpperCase()}</span>
}
