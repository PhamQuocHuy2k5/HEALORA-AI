import { useState, useEffect, useRef, useId } from 'react'
import {
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  SpinnerIcon,
} from './Icons'
import GoogleAuthButton from './GoogleAuthButton'
import BrandLogo from './BrandLogo'
import FacebookAuthButton from './FacebookAuthButton'
import TurnstileWidget from './TurnstileWidget'
import { setDynamicGoogleClientId } from '../utils/googleAuthConfig'
import { apiUrl, apiRequest } from '../services/api'
import './SettingsModal.css'
import { passwordStrength } from '../utils/passwordStrength'
import './AccountMenu.css'
import './AuthModal.css'

export default function AuthModal({
  initialTab = 'signin',
  lang = 'vi',
  onClose,
  onSignUpForm,
  onVerifySignUpEmail,
  onRequestPasswordReset,
  onConfirmPasswordReset,
  onSignInForm,
  onSignInWithGoogle,
  onSignInWithFacebook,
  onResendSignUpEmail,
  onAuthed,
}) {
  const isEn = lang === 'en'
  const titleId = useId()
  const dialog = useRef(null)
  const [tab, setTab] = useState(initialTab)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [showPassword, setShowPassword] = useState(false)
  const [fetchedGoogleClientId, setFetchedGoogleClientId] = useState(null)
  const [config, setConfig] = useState({
    googleClientId: null,
    facebookAppId: null,
    facebookGraphVersion: null,
    turnstileSiteKey: null,
    captchaRequiredForSignup: true,
    emailOtpRequiredForSignup: true,
    devLocalSignupWithoutVerification: false,
    signupAvailable: false,
    emailVerificationAvailable: false,
  })
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)
  const [loginRisk, setLoginRisk] = useState(false)
  const [success, setSuccess] = useState('')
  const [deadline, setDeadline] = useState(0)
  const [resendAt, setResendAt] = useState(0)
  const [clock, setClock] = useState(Date.now())

  useEffect(() => {
    let cancelled = false
      fetch(apiUrl('/api/auth/config'))
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && !cancelled) setConfig(data)
          if (data?.googleClientId && !cancelled) {
            setDynamicGoogleClientId(data.googleClientId)
            setFetchedGoogleClientId(data.googleClientId)
          }
        })
        .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const previous = document.activeElement
    dialog.current?.querySelector('input, button')?.focus()
    return () => previous?.focus?.()
  }, [])

  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [termsConsent, setTermsConsent] = useState(false)
  const [privacyConsent, setPrivacyConsent] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const strength = passwordStrength(password)
  const [authStep, setAuthStep] = useState('form')
  const [verificationCode, setVerificationCode] = useState('')
  const remaining = Math.max(0, Math.ceil((deadline - clock) / 1000))
  const resendRemaining = Math.max(0, Math.ceil((resendAt - clock) / 1000))
  const captchaAction = ['email-verify-request', 'email-verify'].includes(authStep) ? 'email_verify' : ['forgot', 'reset-verify'].includes(authStep) ? 'password_reset'
    : authStep === 'signup-verify' ? 'signup_resend' : tab === 'signup' ? 'signup' : 'signin'
  function startOtp(timing = {}) {
    setDeadline(Date.now() + (timing.expiresIn || 300) * 1000)
    setResendAt(Date.now() + (timing.resendAfter || 60) * 1000)
    setClock(Date.now()); setVerificationCode('')
  }
  function handleDialogKey(event) {
    if (event.key === 'Escape') { onClose?.(); return }
    if (event.key !== 'Tab') return
    const items = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')]
    if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
    if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
  }

  function switchTab(nextTab) {
    setTab(nextTab)
    setError(null)
    setSuccess(''); setCaptchaToken(''); setCaptchaReset(value => value + 1)
    setAuthStep('form')
    setVerificationCode('')
  }

  async function handleFormSubmit(e) {
    e.preventDefault()
    setError(null)

    if (tab === 'signup' && password !== confirmPassword) {
      setError(isEn ? 'Confirm password does not match.' : 'Mật khẩu xác nhận không khớp.')
      return
    }

    if (tab === 'signup' && (!termsConsent || !privacyConsent)) {
      setError(
        isEn
          ? 'You must agree to the Terms of Service & Privacy Policy.'
          : 'Bạn cần đồng ý với Điều khoản & Chính sách bảo mật dữ liệu y tế.',
      )
      return
    }

    setLoading(true)
    try {
      if (tab === 'signup') {
        const timing = await onSignUpForm({ name, email, password, username: username.trim(), termsConsent, privacyConsent, captchaToken })
        if (timing?.mode === 'development_unverified') {
          setAuthStep('form')
          setTab('signin')
          setEmail(username.trim())
          setPassword('')
          setConfirmPassword('')
          setTermsConsent(false)
          setPrivacyConsent(false)
          setSuccess(isEn
            ? 'Development account created. Its email is not verified. Sign in with your username; email password recovery is unavailable until verification.'
            : 'Đã tạo tài khoản phát triển. Email chưa được xác minh. Hãy đăng nhập bằng username; khôi phục mật khẩu qua email chưa khả dụng cho đến khi xác minh.')
          return
        }
        startOtp(timing)
        setAuthStep('signup-verify')
        return
      }
      const user = await onSignInForm({ identifier: email, password, captchaToken, rememberMe })
      onAuthed(user, isEn ? 'Logged in successfully!' : 'Đăng nhập thành công!')
    } catch (err) {
      setError(err.message)
      if (err.code?.startsWith('CAPTCHA')) setLoginRisk(true)
    } finally {
      setLoading(false)
      setCaptchaToken(''); setCaptchaReset(value => value + 1)
    }
  }

  async function handleVerificationSubmit(e) {
    e.preventDefault()
    setError(null)
    if (authStep === 'reset-verify' && password !== confirmPassword) {
      setError(isEn ? 'Confirm password does not match.' : 'Mật khẩu xác nhận không khớp.'); return
    }
    setLoading(true)
    try {
      if (authStep === 'signup-verify') {
        await onVerifySignUpEmail({ email, code: verificationCode })
        setAuthStep('form')
        setTab('signin')
        setPassword('')
        setConfirmPassword('')
        setVerificationCode('')
        setCaptchaToken('')
        setCaptchaReset(value => value + 1)
        setSuccess(isEn ? 'Email verified and account activated. Sign in to continue to HEALORA AI.' : 'Email đã xác minh, tài khoản đã kích hoạt. Hãy đăng nhập để tiếp tục vào HEALORA AI.')
      } else if (authStep === 'email-verify') {
        await apiRequest('/api/auth/email-verification/confirm', { method: 'POST', body: JSON.stringify({ email, code: verificationCode }) })
        setAuthStep('form'); setTab('signin'); setPassword(''); setSuccess(isEn ? 'Email verified. Please sign in.' : 'Email đã được xác minh. Vui lòng đăng nhập.')
      } else {
        await onConfirmPasswordReset({ email, code: verificationCode, password })
        setAuthStep('form')
        setTab('signin')
        setPassword('')
        setConfirmPassword('')
        setVerificationCode('')
        setSuccess(isEn ? 'Password reset successful. Please sign in.' : 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotPassword(event) {
    event?.preventDefault()
    setError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(isEn ? 'Enter your account email to reset your password.' : 'Nhập email của tài khoản để đặt lại mật khẩu.')
      return
    }
    setLoading(true)
    try {
      const verifyingEmail = authStep === 'email-verify-request'
      const timing = verifyingEmail
        ? await apiRequest('/api/auth/email-verification/request', { method: 'POST', body: JSON.stringify({ email, captchaToken }) })
        : await onRequestPasswordReset(email, captchaToken)
      startOtp(timing)
      setAuthStep(verifyingEmail ? 'email-verify' : 'reset-verify')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setCaptchaToken(''); setCaptchaReset(value => value + 1)
    }
  }

  async function handleGoogleCredential(credential, nonce) {
    setError(null)
    setLoading(true)
    try {
      const user = await onSignInWithGoogle({ credential, nonce, termsConsent, privacyConsent, captchaToken, rememberMe })
      onAuthed(user, isEn ? 'Signed in with Google successfully!' : 'Đăng nhập bằng Google thành công!')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setCaptchaToken(''); setCaptchaReset(value => value + 1)
    }
  }

  async function handleFacebookCredential(accessToken, nonce) {
    setError(null); setLoading(true)
    try {
      const user = await onSignInWithFacebook({ accessToken, nonce, termsConsent, privacyConsent, captchaToken, rememberMe })
      onAuthed(user, isEn ? 'Signed in successfully.' : 'Đăng nhập thành công.')
    } catch (error) { setError(error.message) }
    finally { setLoading(false); setCaptchaToken(''); setCaptchaReset(value => value + 1) }
  }
  async function handleResend() {
    if (loading || resendRemaining) return
    setLoading(true); setError(null)
    try {
      const timing = authStep === 'signup-verify'
        ? await onResendSignUpEmail(email, captchaToken) : authStep === 'email-verify'
          ? await apiRequest('/api/auth/email-verification/request', { method: 'POST', body: JSON.stringify({ email, captchaToken }) })
          : await onRequestPasswordReset(email, captchaToken)
      startOtp(timing)
      setSuccess(isEn ? 'If eligible, a new code has been sent.' : 'Nếu yêu cầu phù hợp, mã mới đã được gửi.')
    } catch (error) { setError(error.message) }
    finally { setLoading(false); setCaptchaToken(''); setCaptchaReset(value => value + 1) }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="auth-modal"
        ref={dialog}
        onKeyDown={handleDialogKey}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={loading}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="settings-modal__close" onClick={onClose} aria-label={isEn ? 'Close' : 'Đóng'}>
          <CloseIcon />
        </button>

        <div className="auth-brand"><BrandLogo size={265} /></div>
        <h2 id={titleId} className="auth-modal__title">
          {isEn ? 'Welcome to HEALORA AI' : 'Chào mừng đến với HEALORA AI'}
        </h2>
        <p className="auth-modal__subtitle">
          {isEn
            ? 'Sign in to save chat history and manage your plan.'
            : 'Đăng nhập để lưu lịch sử trò chuyện và quản lý gói sử dụng của bạn.'}
        </p>

        <div className="auth-modal__tabs">
          <button
            className={`auth-modal__tab ${tab === 'signin' ? 'auth-modal__tab--active' : ''}`}
            onClick={() => switchTab('signin')}
          >
            {isEn ? 'Sign in' : 'Đăng nhập'}
          </button>
          <button
            className={`auth-modal__tab ${tab === 'signup' ? 'auth-modal__tab--active' : ''}`}
            onClick={() => switchTab('signup')}
          >
            {isEn ? 'Sign up' : 'Đăng ký'}
          </button>
        </div>

        {success && <p className="auth-modal__success" role="status">{success}</p>}
        {['forgot', 'email-verify-request'].includes(authStep) ? (
          <form className="auth-modal__form" onSubmit={handleForgotPassword}>
            <h3>{authStep === 'email-verify-request' ? (isEn ? 'Verify email' : 'Xác minh email') : (isEn ? 'Forgot password' : 'Quên mật khẩu')}</h3>
            <label className="settings-field"><span>Email</span><input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
            <TurnstileWidget siteKey={config.turnstileSiteKey} action={captchaAction} onToken={setCaptchaToken} resetKey={captchaReset} lang={lang} />
            {error && <p className="auth-modal__error" role="alert">{error}</p>}
            <button className="btn btn--primary" disabled={loading || !captchaToken || !config.emailVerificationAvailable}>{loading ? <SpinnerIcon /> : (isEn ? 'Send reset code' : 'Gửi mã đặt lại mật khẩu')}</button>
            {!config.emailVerificationAvailable && <p role="status">{isEn ? 'Email verification is unavailable.' : 'Xác minh email hiện chưa khả dụng.'}</p>}
            <button type="button" className="auth-modal__back" onClick={() => setAuthStep('form')}>{isEn ? 'Back to sign in' : 'Quay lại đăng nhập'}</button>
          </form>
        ) : authStep !== 'form' ? (
          <form className="auth-modal__form" onSubmit={handleVerificationSubmit} autoComplete="off">
            <h3 className="auth-modal__step-title">
              {['signup-verify', 'email-verify'].includes(authStep)
                ? (isEn ? 'Verify your email' : 'Xác minh email')
                : (isEn ? 'Reset password' : 'Đặt lại mật khẩu')}
            </h3>
            <p className="auth-modal__step-hint">
              {isEn
                ? `If eligible, a 6-digit code was sent to ${email}. It expires in 5 minutes.`
                : `Nếu yêu cầu phù hợp, mã xác minh 6 số đã được gửi đến ${email}. Mã hết hạn sau 5 phút.`}
            </p>
            <p className="auth-modal__spam-notice">
              💡 {isEn
                ? 'If you do not see the email in your Inbox, please check your Spam, Junk, or Bulk folder.'
                : 'Nếu không thấy email trong Hộp thư đến (Inbox), vui lòng kiểm tra thêm trong thư mục Spam hoặc Thư rác.'}
            </p>
            <label className="settings-field">
              <span>{isEn ? 'Verification code' : 'Mã xác minh'}</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                autoComplete="one-time-code"
                required
              />
            </label>
            {authStep === 'reset-verify' && (
              <label className="settings-field">
                <span>{isEn ? 'New password' : 'Mật khẩu mới'}</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            {authStep === 'reset-verify' && <label className="settings-field"><span>{isEn ? 'Confirm new password' : 'Xác nhận mật khẩu mới'}</span><input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={12} autoComplete="new-password" required /></label>}
            <p className="auth-otp-timer" role="status">{remaining ? `${isEn ? 'Code expires in' : 'Mã hết hạn sau'} ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : (isEn ? 'Code expired. Request a new code.' : 'Mã đã hết hạn. Vui lòng yêu cầu mã mới.')}</p>
            {error && <p className="auth-modal__error" role="alert">{error}</p>}
            <button className="btn btn--primary auth-modal__submit" disabled={loading || verificationCode.length !== 6 || !remaining}>
              {loading ? <SpinnerIcon /> : (isEn ? 'Confirm' : 'Xác nhận')}
            </button>
            <TurnstileWidget siteKey={config.turnstileSiteKey} action={captchaAction} onToken={setCaptchaToken} resetKey={captchaReset} lang={lang} />
            <button type="button" className="auth-modal__back" onClick={handleResend} disabled={loading || resendRemaining > 0 || !captchaToken}>{isEn ? 'Resend code' : 'Gửi lại mã'}{resendRemaining ? ` (${resendRemaining}s)` : ''}</button>
            <button type="button" className="auth-modal__back" onClick={() => { setAuthStep('form'); setError(null) }}>
              {isEn ? 'Back' : 'Quay lại'}
            </button>
          </form>
        ) : (
          <>
            {fetchedGoogleClientId ? (
              <>
                <GoogleAuthButton onCredential={handleGoogleCredential} onError={setError} lang={lang} />
                <div className="auth-modal__divider">
                  <span>{isEn ? 'or' : 'hoặc'}</span>
                </div>
              </>
            ) : <button type="button" className="social-auth-button" disabled>{isEn ? 'Google — unavailable' : 'Google — chưa khả dụng'}</button>}
            <FacebookAuthButton appId={config.facebookAppId} version={config.facebookGraphVersion} onCredential={handleFacebookCredential} onError={setError} lang={lang} />
            {!config.facebookAppId && <p className="auth-provider-note">{isEn ? 'Facebook login is not configured.' : 'Đăng nhập Facebook chưa được cấu hình.'}</p>}

            <form className="auth-modal__form" onSubmit={handleFormSubmit} autoComplete="off">
              {tab === 'signup' && (
                <label className="settings-field">
                  <span>{isEn ? 'Username' : 'Tên đăng nhập'}</span>
                  <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                    minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{2,31}"
                    autoComplete="username" required />
                </label>
              )}
              {tab === 'signup' && (
                <label className="settings-field">
                  <span>{isEn ? 'Full name' : 'Họ tên'}</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isEn ? 'John Doe' : 'Nguyễn Văn A'}
                    autoComplete="off"
                    required
                  />
                </label>
              )}

              <label className="settings-field">
                <span>{tab === 'signin' ? (isEn ? 'Username or email' : 'Tên đăng nhập hoặc email') : 'Email'}</span>
                <input
                  type={tab === 'signin' ? 'text' : 'email'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tab === 'signin' ? (isEn ? 'Username or email' : 'Tên đăng nhập hoặc email') : 'email@example.com'}
                  autoComplete={tab === 'signin' ? 'username' : 'email'}
                  required
                />
              </label>

              <label className="settings-field">
                <span>{isEn ? 'Password' : 'Mật khẩu'}</span>
                <div className="password-input">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEn ? 'At least 12 characters for a new password' : 'Mật khẩu mới tối thiểu 12 ký tự'}
                    minLength={tab === 'signup' ? 12 : 1}
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    required
                  />
                  <button
                    type="button"
                    className="password-input__toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? (isEn ? 'Hide password' : 'Ẩn mật khẩu') : (isEn ? 'Show password' : 'Hiện mật khẩu')}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </label>

              {tab === 'signup' && (
                <>
                  <label className="settings-field">
                    <span>{isEn ? 'Confirm password' : 'Xác nhận mật khẩu'}</span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={isEn ? 'Re-enter password' : 'Nhập lại mật khẩu'}
                      minLength={12}
                      required
                    />
                  </label>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', margin: '10px 0 14px' }}>
                    <input
                      type="checkbox"
                      checked={termsConsent}
                      onChange={(e) => setTermsConsent(e.target.checked)}
                      required
                      style={{ marginTop: '3px', accentColor: 'var(--bg-accent)', width: '16px', height: '16px', flexShrink: 0 }}
                    />
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.45' }}>
                      {isEn ? (
                        <>I agree to the <a href="/terms" target="_blank" rel="noreferrer"><strong>Terms of Service</strong></a>.</>
                      ) : (
                        <>Tôi đồng ý với <a href="/terms" target="_blank" rel="noreferrer"><strong>Điều khoản sử dụng</strong></a>.</>
                      )}
                    </span>
                  </label>
                  <label className="auth-consent"><input type="checkbox" checked={privacyConsent} onChange={e => setPrivacyConsent(e.target.checked)} required /><span>{isEn ? 'I agree to the ' : 'Tôi đồng ý với '}<a href="/privacy-policy" target="_blank" rel="noreferrer">{isEn ? 'Privacy Policy' : 'Chính sách quyền riêng tư'}</a>.</span></label>
                  <div className="password-requirements"><label htmlFor={`${titleId}-strength`}>{isEn ? 'Password requirement indicator' : 'Mức đáp ứng yêu cầu mật khẩu'}</label><progress id={`${titleId}-strength`} max={strength.max} value={strength.score} /><small>{isEn ? '12+ characters, up to 72 UTF-8 bytes. Avoid common or reused passwords.' : 'Từ 12 ký tự, tối đa 72 byte UTF-8. Tránh mật khẩu phổ biến hoặc đã dùng ở nơi khác.'}</small></div>
                </>
              )}

              {(loginRisk || (tab === 'signup' && config.captchaRequiredForSignup)) && <TurnstileWidget siteKey={config.turnstileSiteKey} action={captchaAction} onToken={setCaptchaToken} resetKey={captchaReset} lang={lang} />}
              {tab === 'signup' && config.devLocalSignupWithoutVerification && (
                <p role="status">{isEn
                  ? 'Local development signup creates an unverified account. Configure email verification before using this setting outside local development.'
                  : 'Đăng ký phát triển cục bộ tạo tài khoản chưa xác minh email. Hãy cấu hình xác minh email trước khi dùng thiết lập này ngoài môi trường cục bộ.'}</p>
              )}
              {tab === 'signup' && config.signupAvailable === false && (
                <p role="status">{isEn
                  ? 'Registration is unavailable until the configured email verification and anti-abuse requirements are ready. No account has been created.'
                  : 'Đăng ký chưa khả dụng vì chưa sẵn sàng cấu hình xác minh email và chống lạm dụng. Chưa có tài khoản nào được tạo.'}</p>
              )}
              {error && <p className="auth-modal__error" role="alert">{error}</p>}

              {tab === 'signin' && (
                <label className="auth-consent"><input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} /><span>{isEn ? 'Remember me on this device (30 days)' : 'Duy trì đăng nhập trên thiết bị này (30 ngày)'}</span></label>
              )}
              {tab === 'signin' && (
                <button type="button" className="auth-modal__forgot-password" onClick={() => { setAuthStep('forgot'); setError(null); setPassword(''); setConfirmPassword(''); if (!email.includes('@')) setEmail('') }} disabled={loading}>
                  {isEn ? 'Forgot password?' : 'Quên mật khẩu?'}
                </button>
              )}
              {tab === 'signin' && <button type="button" className="auth-modal__forgot-password" onClick={() => { setAuthStep('email-verify-request'); setError(null); setPassword(''); if (!email.includes('@')) setEmail('') }}>{isEn ? 'Verify an existing email' : 'Xác minh email tài khoản'}</button>}

              <button className="btn btn--primary auth-modal__submit" disabled={loading || (loginRisk && !captchaToken) || (tab === 'signup' && ((config.captchaRequiredForSignup && !captchaToken) || !config.signupAvailable))}>
                {loading ? (
                  <SpinnerIcon />
                ) : tab === 'signup' ? (
                  isEn ? 'Create account' : 'Tạo tài khoản'
                ) : (
                  isEn ? 'Sign in' : 'Đăng nhập'
                )}
              </button>
            </form>

            <p className="auth-modal__switch">
              {tab === 'signup' ? (
                <>
                  {isEn ? 'Already have an account?' : 'Đã có tài khoản?'}{' '}
                  <button onClick={() => switchTab('signin')}>{isEn ? 'Sign in' : 'Đăng nhập'}</button>
                </>
              ) : (
                <>
                  {isEn ? "Don't have an account?" : 'Chưa có tài khoản?'}{' '}
                  <button onClick={() => switchTab('signup')}>{isEn ? 'Sign up' : 'Đăng ký'}</button>
                </>
              )}
            </p>
          </>
        )}

        <p className="auth-modal__disclaimer">
          {isEn
            ? 'Your password is hashed with bcrypt. Social provider passwords are never requested or stored.'
            : 'Mật khẩu được băm bằng bcrypt. HEALORA AI không yêu cầu hoặc lưu mật khẩu Google/Facebook.'}
        </p>
      </div>
    </div>
  )
}
