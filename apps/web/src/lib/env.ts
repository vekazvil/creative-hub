import 'server-only';

import { parseAllowedDomains } from '@creative-hub/core';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z.url(),
  AUTH_ALLOWED_EMAIL_DOMAINS: z.string().optional(),
  /** Token of the public link offered on the sign-in page to people without an account. */
  GUEST_LINK_TOKEN: z
    .string()
    .regex(/^[A-Za-z0-9]{8,32}$/)
    .optional()
    .or(z.literal('')),
  /**
   * Key for the public pages (/l, /track), at least 16 characters. Unset: those pages stay
   * locked. Read directly by lib/access-key.ts, also in the proxy.
   */
  GUEST_ACCESS_KEY: z.string().optional(),
  /** e.g. https://vilorefoods.monday.com, to link a sent request to its Monday item. */
  MONDAY_ACCOUNT_URL: z.url().optional().or(z.literal('')),
  /** The team's real Master Board, read only, for "done before" cards on What do you need?. */
  MONDAY_HISTORY_BOARD_ID: z.string().regex(/^\d+$/).optional().or(z.literal('')),
  /**
   * Who may approve urgent requests (deadline under 5 working days), comma-separated emails,
   * e.g. Ana and Nabor. Empty: anyone signed in, for the demo.
   */
  URGENT_APPROVERS: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-5.4-mini'),
  /**
   * The model of the general chat ("Ask about projects") only. It reads the whole board in one
   * go, where a larger model is clearly more exact. Empty: the same as OPENAI_MODEL.
   */
  OPENAI_CHAT_MODEL: z.string().optional(),
  /** Speech to text for the microphone buttons (chat, describe box, new request). */
  OPENAI_TRANSCRIBE_MODEL: z.string().default('gpt-transcribe'),
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return {
    ...parsed.data,
    allowedEmailDomains: parseAllowedDomains(parsed.data.AUTH_ALLOWED_EMAIL_DOMAINS),
  };
}

let cached: ReturnType<typeof load> | undefined;

/** Validated server environment. Read lazily so `next build` works without secrets. */
export function env() {
  cached ??= load();
  return cached;
}
