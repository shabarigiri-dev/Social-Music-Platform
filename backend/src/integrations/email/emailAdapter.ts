import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
}

export interface IEmailAdapter {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Local development email adapter (AD-004c).
 * Writes verification/notification previews into LOCAL_EMAIL_DIR in local dev only.
 */
class LocalEmailAdapter implements IEmailAdapter {
  public async send(message: EmailMessage): Promise<void> {
    const dir = path.resolve(process.cwd(), env.LOCAL_EMAIL_DIR);
    await fs.mkdir(dir, { recursive: true });
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    await fs.writeFile(
      path.join(dir, fileName),
      JSON.stringify(
        {
          to: message.to,
          subject: message.subject,
          body: message.body,
          sentAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      'utf8',
    );
  }
}

/**
 * Redacted console adapter for ephemeral staging environments without an SMTP/API key.
 * Never logs raw tokens, passwords, or secrets.
 */
class ConsoleEmailAdapter implements IEmailAdapter {
  public async send(message: EmailMessage): Promise<void> {
    const domain = message.to.includes('@') ? message.to.split('@')[1] : 'unknown';
    console.info(
      JSON.stringify({
        level: 'info',
        channel: 'email_console_adapter',
        recipientDomain: domain,
        subject: message.subject,
        sentAt: new Date().toISOString(),
      }),
    );
  }
}

/**
 * Free-tier transactional email adapter via Resend HTTPS API ($0 / 3,000 emails/mo, no credit card).
 */
class ResendEmailAdapter implements IEmailAdapter {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  public async send(message: EmailMessage): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.body,
      }),
    });
    if (!res.ok) {
      throw new Error(`Resend API error (${res.status})`);
    }
  }
}

export function createEmailAdapter(): IEmailAdapter {
  if (env.EMAIL_DRIVER === 'resend' || (env.EMAIL_DRIVER === 'managed' && env.RESEND_API_KEY)) {
    if (!env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY is required when EMAIL_DRIVER=resend.');
    }
    return new ResendEmailAdapter(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  if (env.EMAIL_DRIVER === 'console' || env.EMAIL_DRIVER === 'managed') {
    return new ConsoleEmailAdapter();
  }
  return new LocalEmailAdapter();
}
