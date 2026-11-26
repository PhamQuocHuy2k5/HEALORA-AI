import 'dotenv/config'
import nodemailer from 'nodemailer'
import { env } from '../src/config/env.js'

const mailAddress = value => value?.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] || value?.trim()
const currentHostname = (() => { try { return new URL(env.clientOrigin).hostname } catch { return null } })()
const smtpUser = env.smtpUser.trim().toLowerCase()
const fromAddress = (mailAddress(env.smtpFrom) || '').toLowerCase()
const emailMissing = []
if (env.smtpHost.toLowerCase() !== 'smtp.gmail.com') emailMissing.push('SMTP_HOST (Gmail SMTP host)')
if (env.smtpPort !== 587) emailMissing.push('SMTP_PORT (Gmail submission port)')
if (env.smtpSecure) emailMissing.push('SMTP_SECURE (use STARTTLS on port 587)')
if (!env.smtpUser || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.smtpUser)) emailMissing.push('SMTP_USER')
if (!env.smtpPass) emailMissing.push('SMTP_PASS (Google App Password)')
if (!env.smtpFrom || !fromAddress) emailMissing.push('SMTP_FROM')
else if (smtpUser && fromAddress !== smtpUser) emailMissing.push('SMTP_FROM (must match SMTP_USER for Gmail)')
if (!env.otpSecret || env.otpSecret.length < 32) emailMissing.push('OTP_SECRET (at least 32 characters)')

const turnstileMissing = []
if (!env.turnstileSiteKey) turnstileMissing.push('TURNSTILE_SITE_KEY')
if (!env.turnstileSecret) turnstileMissing.push('TURNSTILE_SECRET_KEY')
if (!env.turnstileHostnames.length) turnstileMissing.push('TURNSTILE_ALLOWED_HOSTNAMES')
else if (currentHostname && !env.turnstileHostnames.includes(currentHostname)) turnstileMissing.push(`TURNSTILE_ALLOWED_HOSTNAMES (include ${currentHostname})`)

const googleMissing = []
if (!env.googleClientId) googleMissing.push('GOOGLE_CLIENT_ID')
const facebookMissing = []
if (!env.facebookAppId) facebookMissing.push('FACEBOOK_APP_ID')
if (!env.facebookAppSecret) facebookMissing.push('FACEBOOK_APP_SECRET')
if (!env.facebookGraphVersion) facebookMissing.push('FACEBOOK_GRAPH_VERSION')

let smtpConnection = 'NOT_REQUESTED'
if (process.argv.includes('--verify-smtp')) {
  if (emailMissing.length) smtpConnection = 'BLOCKED_CONFIGURATION'
  else {
    const transport = nodemailer.createTransport({ host: env.smtpHost, port: env.smtpPort, secure: env.smtpSecure,
      auth: { user: env.smtpUser, pass: env.smtpPass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000 })
    try { await transport.verify(); smtpConnection = 'CONNECTED' }
    catch { smtpConnection = 'FAILED_CHECK_CONFIGURATION_OR_NETWORK' }
    finally { transport.close() }
  }
}

const localDevelopmentSignup = env.devLocalSignupWithoutVerification === true
console.log(JSON.stringify({
  secretsPrinted: false,
  signup: { status: localDevelopmentSignup ? 'DEVELOPMENT_UNVERIFIED' : emailMissing.length || turnstileMissing.length ? 'BLOCKED' : 'CONFIGURED',
    localDevelopmentSignup, emailMissing, turnstileMissing, currentHostname },
  google: { status: googleMissing.length ? 'BLOCKED' : 'CONFIGURED', missing: googleMissing, frontendFallbackPresent: Boolean(process.env.VITE_GOOGLE_CLIENT_ID) },
  facebook: { status: facebookMissing.length ? 'BLOCKED' : 'CONFIGURED', missing: facebookMissing },
  smtpConnection,
}, null, 2))
if ((!localDevelopmentSignup && (emailMissing.length || turnstileMissing.length)) ||
    (process.argv.includes('--verify-smtp') && smtpConnection !== 'CONNECTED')) process.exitCode = 2
