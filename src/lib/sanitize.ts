/**
 * Input sanitization + basic spam / profanity filter.
 * Output is escaped by React (no innerHTML with user data anywhere).
 */

const PROFANITY = [
  "fuck", "shit", "bitch", "asshole", "bastard", "dick", "pussy", "whore", "slut",
  "nigger", "nigga", "faggot", "retard", "cunt", "motherfucker", "porn", "xxx",
  "viagra", "casino", "crypto giveaway", "free money", "click here", "buy now",
];

const SPAM_PATTERNS = [
  /https?:\/\//gi, // links
  /www\./gi,
  /(.)\1{7,}/g, // repeated chars aaaaaaaa
];

export function cleanString(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  // Strip control chars except newline/tab, trim, collapse excessive whitespace
  let s = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  s = s.trim().replace(/\s{3,}/g, "  ");
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

export function validateFeedback(input: {
  senderName: unknown;
  recipient: unknown;
  content: unknown;
  honeypot?: unknown;
}): { ok: boolean; error?: string; senderName?: string; recipient?: string; content?: string; honeypotTriggered?: boolean } {
  // Honeypot: bots fill hidden field
  if (typeof input.honeypot === "string" && input.honeypot.trim().length > 0) {
    return { ok: true, honeypotTriggered: true };
  }

  const senderName = cleanString(input.senderName, 50);
  const recipient = cleanString(input.recipient, 60);
  const content = cleanString(input.content, 1500);

  if (!senderName) return { ok: false, error: "Your name is required (max 50 characters)." };
  if (!recipient) return { ok: false, error: "Who is this feedback for? (required, max 60 characters)." };
  if (!content) return { ok: false, error: "Feedback content is required (max 1500 characters)." };
  if (typeof input.senderName === "string" && input.senderName.length > 50)
    return { ok: false, error: "Your name must be 50 characters or less." };
  if (typeof input.recipient === "string" && input.recipient.length > 60)
    return { ok: false, error: "Recipient must be 60 characters or less." };
  if (typeof input.content === "string" && input.content.length > 1500)
    return { ok: false, error: "Feedback must be 1500 characters or less." };

  const combined = `${senderName} ${recipient} ${content}`.toLowerCase();

  // Profanity filter (basic)
  for (const word of PROFANITY) {
    if (combined.includes(word)) {
      return { ok: false, error: "Your feedback contains words that aren't allowed. Please rephrase." };
    }
  }

  // Spam: too many links
  const linkCount = (content.match(/https?:\/\//gi) || []).length;
  if (linkCount >= 2) return { ok: false, error: "Links are not allowed in feedback." };

  // Spam: repeated characters
  if (/(.)\1{9,}/.test(content)) return { ok: false, error: "Please write your feedback normally." };

  // Spam: ALL CAPS shouting (more than 80% caps and long)
  const letters = content.replace(/[^a-zA-Z]/g, "");
  if (letters.length > 20) {
    const caps = letters.replace(/[^A-Z]/g, "").length;
    if (caps / letters.length > 0.85) return { ok: false, error: "Please don't write in all caps." };
  }

  return { ok: true, senderName, recipient, content };
}

export const ALLOWED_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🔥", "👏", "🙏"] as const;
export type AllowedEmoji = (typeof ALLOWED_EMOJIS)[number];

export function isAllowedEmoji(e: unknown): e is AllowedEmoji {
  return typeof e === "string" && (ALLOWED_EMOJIS as readonly string[]).includes(e);
}
