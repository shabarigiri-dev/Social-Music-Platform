/**
 * Basic profanity & unsafe-link screening adapter (EXT-007).
 */
const BLOCKED_PHRASES = [
  'javascript:',
  'data:text/html',
  '<script',
  'onerror=',
  'onload=',
];

const PROFANE_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'whore'];

export function sanitizeUserText(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code !== 0x7f) || code === 0x09 || code === 0x0a || code === 0x0d) {
      out += ch;
    }
  }
  return out.trim();
}

export function screenChatMessage(input: string): { allowed: boolean; reason?: string; sanitized: string } {
  const sanitized = sanitizeUserText(input);
  const lower = sanitized.toLowerCase();
  for (const phrase of BLOCKED_PHRASES) {
    if (lower.includes(phrase)) {
      return { allowed: false, reason: 'Unsafe script or URI scheme is not permitted', sanitized };
    }
  }
  for (const word of PROFANE_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(lower)) {
      return { allowed: false, reason: 'Message violates community language guidelines', sanitized };
    }
  }
  return { allowed: true, sanitized };
}
