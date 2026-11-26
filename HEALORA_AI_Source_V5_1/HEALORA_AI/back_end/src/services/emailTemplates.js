import { readFileSync } from 'node:fs'

const logo = new URL('../assets/brand/healora-logo-horizontal.png', import.meta.url)

export function verificationEmail({ code, purpose }) {
  if (!/^\d{6}$/.test(code) || !['signup', 'password_reset', 'email_verify', 'email_change'].includes(purpose)) throw new Error('Invalid verification email input')
  const title = purpose === 'password_reset' ? 'Đặt lại mật khẩu' : purpose === 'email_change' ? 'Xác minh email mới' : 'Xác minh email của bạn'
  return {
    subject: `HEALORA AI - ${title}`,
    text: `Mã xác minh HEALORA AI: ${code}\nMã hết hạn sau 5 phút và chỉ dùng một lần. Không chia sẻ mã này.\nHealth Meets Artificial Intelligence.`,
    html: `<div lang="vi" style="margin:0;padding:32px 16px;background:#F8FAFC;font-family:Arial,sans-serif;color:#0F172A"><table role="presentation" style="width:100%;max-width:520px;margin:auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px"><tr><td style="padding:32px"><img src="cid:healora-approved-brand" width="260" height="77" alt="HEALORA AI — Health Meets Artificial Intelligence." style="display:block;max-width:100%;height:auto;background:#FFFFFF"><h1 style="margin-top:28px;color:#0F2742;font-size:23px">${title}</h1><p style="color:#64748B;line-height:1.8">Sử dụng mã dưới đây để tiếp tục yêu cầu của bạn.</p><p style="padding:20px;background:#EFF6FF;color:#1D4ED8;letter-spacing:8px;text-align:center;font-size:30px;font-weight:bold;border-radius:12px">${code}</p><p style="font-size:13px;line-height:1.8;color:#64748B">Mã có hiệu lực trong 5 phút và chỉ dùng một lần. Không chia sẻ mã này. Nếu bạn không thực hiện yêu cầu, hãy bỏ qua email.</p><p style="border-top:1px solid #E2E8F0;padding-top:20px;font-size:11px;color:#64748B">Health Meets Artificial Intelligence.</p></td></tr></table></div>`,
    attachments: [{ filename: 'healora-approved-logo.png', content: readFileSync(logo), contentType: 'image/png', cid: 'healora-approved-brand' }],
  }
}
