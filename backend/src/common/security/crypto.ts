import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(env.OAUTH_ENCRYPTION_KEY).digest();
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Malformed encrypted secret payload');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveAesKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return decrypted.toString('utf8');
}

export interface AccessTokenClaims {
  sub: string;
  role: 'USER' | 'PLATFORM_MOD' | 'PLATFORM_ADMIN';
  emailVerified: boolean;
  username: string;
}

export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'social-music-platform',
  });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'social-music-platform',
  });
  if (typeof decoded === 'string' || !decoded.sub) {
    throw new Error('Invalid access token payload');
  }
  return decoded as unknown as AccessTokenClaims;
}

export function generateTotpSecretBase32(bytes = 20): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function verifyTotpCode(secretBase32: string, code: string, windowSteps = 1): boolean {
  const normalized = code.trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  const key = decodeBase32(secretBase32);
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const counter = BigInt(currentStep + offset);
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(counter);
    const hmac = crypto.createHmac('sha1', key).update(msg).digest();
    const lastByte = hmac[hmac.length - 1] ?? 0;
    const pos = lastByte & 0x0f;
    const bin =
      (((hmac[pos] ?? 0) & 0x7f) << 24) |
      (((hmac[pos + 1] ?? 0) & 0xff) << 16) |
      (((hmac[pos + 2] ?? 0) & 0xff) << 8) |
      ((hmac[pos + 3] ?? 0) & 0xff);
    const otp = String(bin % 1_000_000).padStart(6, '0');
    if (crypto.timingSafeEqual(Buffer.from(otp), Buffer.from(normalized))) {
      return true;
    }
  }
  return false;
}

/**
 * Determine whether an account suspension is currently active (indefinite if no expiry is set).
 */
export function isSuspensionActive(suspendedUntil: Date | null): boolean {
  return !suspendedUntil || suspendedUntil > new Date();
}
