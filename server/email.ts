import nodemailer from 'nodemailer';
import type { SmtpConfig } from './store.ts';

export interface ResolvedEmailTransport {
  source: 'env' | 'admin';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export function resolveSmtpTransport(adminSmtp?: SmtpConfig | null): ResolvedEmailTransport | null {
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  if (gmailUser && gmailPass) {
    return {
      source: 'env',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailPass,
      from: `"Shwe Mandalay Grill" <${gmailUser}>`,
    };
  }

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465) || 465;
    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    return {
      source: 'env',
      host,
      port,
      secure: port === 465,
      user: smtpUser,
      pass: smtpPass,
      from: (process.env.SMTP_FROM || `"Shwe Mandalay Grill" <${smtpUser}>`).trim(),
    };
  }

  if (adminSmtp?.user?.trim() && adminSmtp?.pass?.trim()) {
    const port = Number(adminSmtp.port || 465) || 465;
    const host = (adminSmtp.host || 'smtp.gmail.com').trim();
    const user = adminSmtp.user.trim();
    return {
      source: 'admin',
      host,
      port,
      secure: port === 465,
      user,
      pass: adminSmtp.pass.replace(/\s+/g, '').trim(),
      from: `"Shwe Mandalay Grill" <${user}>`,
    };
  }

  return null;
}

export async function verifySmtpConnection(cfg: SmtpConfig): Promise<{ ok: boolean; error?: string }> {
  try {
    const port = Number(cfg.port || 465) || 465;
    const transporter = nodemailer.createTransport({
      host: (cfg.host || 'smtp.gmail.com').trim(),
      port,
      secure: port === 465,
      auth: {
        user: cfg.user.trim(),
        pass: cfg.pass.replace(/\s+/g, '').trim(),
      },
    });
    await transporter.verify();
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'SMTP verification failed' };
  }
}

export async function sendPasswordResetCodeEmail(params: {
  to: string;
  code: string;
  userName?: string;
  restaurantName?: string;
  adminSmtp?: SmtpConfig | null;
}): Promise<{ ok: boolean; provider?: string; notConfigured?: boolean; error?: string }> {
  const brand = params.restaurantName || 'Shwe Mandalay Grill';
  const greetingName = params.userName || params.to.split('@')[0];
  const subject = `[${brand}] Password Reset Verification Code: ${params.code}`;

  const textBody = [
    `Hello ${greetingName},`,
    '',
    `Your password reset verification code for ${brand} is: ${params.code}`,
    `သင့် ${brand} အကောင့် Password အသစ်ပြောင်းလဲရန် အတည်ပြုကုဒ်မှာ ${params.code} ဖြစ်ပါသည်။`,
    '',
    'This code expires in 10 minutes. If you did not request this, please ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; background: #070913; color: #f8fafc; padding: 28px; border-radius: 16px; border: 1px solid #334155;">
      <div style="font-size: 13px; font-weight: 700; color: #f7b500; letter-spacing: 0.06em; text-transform: uppercase;">${brand}</div>
      <h2 style="margin: 8px 0 12px; font-size: 20px; color: #ffffff;">Password Reset Verification Code</h2>
      <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 10px;">
        Hello <strong>${greetingName}</strong>, use the 6-digit code below to set a new password:
      </p>
      <p style="font-size: 13px; color: #94a3b8; line-height: 1.6; margin: 0 0 18px;">
        Password အသစ်ပြောင်းလဲရန် အောက်ပါ ဂဏန်း ၆ လုံး အတည်ပြုကုဒ်ကို ထည့်သွင်းပါ —
      </p>
      <div style="background: #0f172a; border: 1px solid #f7b500; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 18px;">
        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 800; letter-spacing: 0.28em; color: #f7b500;">${params.code}</span>
      </div>
      <p style="font-size: 12px; color: #94a3b8; margin: 0;">
        This code expires in <strong>10 minutes</strong>. Do not share this code with anyone.
      </p>
    </div>
  `;

  const transportCfg = resolveSmtpTransport(params.adminSmtp);
  if (transportCfg) {
    try {
      const transporter = nodemailer.createTransport({
        host: transportCfg.host,
        port: transportCfg.port,
        secure: transportCfg.secure,
        auth: {
          user: transportCfg.user,
          pass: transportCfg.pass,
        },
      });
      await transporter.sendMail({
        from: transportCfg.from,
        to: params.to,
        subject,
        text: textBody,
        html: htmlBody,
      });
      return { ok: true, provider: 'gmail_smtp' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to send email via SMTP' };
    }
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    try {
      const fromAddr = (process.env.RESEND_FROM || `${brand} <onboarding@resend.dev>`).trim();
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [params.to],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (resp.ok) {
        return { ok: true, provider: 'resend' };
      }
      const errTxt = await resp.text();
      return { ok: false, error: errTxt || 'Resend email failed' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Resend request failed' };
    }
  }

  return {
    ok: false,
    notConfigured: true,
    error: 'Gmail SMTP is not configured yet.',
  };
}
