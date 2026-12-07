import { OpenAiTranscriber } from '@creative-hub/connectors';
import { WORK_TYPES } from '@creative-hub/core';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { ACCESS_COOKIE, hasAccess } from '@/lib/access-key';

import { logAiCall } from '@/lib/ai';
import { getBrands } from '@/lib/brands';
import { env } from '@/lib/env';
import { getActiveLink } from '@/lib/public-links';
import { getPublicRequest } from '@/lib/requests/data';
import { getSession } from '@/lib/session';

/** Under Vercel's 4.5 MB request limit; the button stops recording long before this. */
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MAX_KEYWORDS = 100;

/** English terms the team says inside Spanish sentences, and the other way round. */
const TEAM_TERMS = [
  'sell sheet',
  'spec sheet',
  'one pager',
  'brief',
  'deadline',
  'first draft',
  'final files',
  'SKU',
  'mockup',
  'render',
  'banner',
  'retractable banner',
  'booth',
  'trade show',
  'shelf talker',
  'end cap',
  'POS',
  'OOH',
  'CTA',
  'key visual',
  'social media',
  'post',
  'reel',
  'packaging',
  'label',
  'e-commerce',
  'Amazon',
  'Walmart',
  'Pizza Expo',
  'foodservice',
  'retail',
  'La Costeña',
  'Monday',
  'Brandfolder',
];

let transcriber: OpenAiTranscriber | undefined;

function getTranscriber() {
  const { OPENAI_API_KEY, OPENAI_TRANSCRIBE_MODEL } = env();
  if (!OPENAI_API_KEY) return undefined;
  transcriber ??= new OpenAiTranscriber({ apiKey: OPENAI_API_KEY, model: OPENAI_TRANSCRIBE_MODEL });
  return transcriber;
}

async function keywords(): Promise<string[]> {
  const brands = await getBrands().catch(() => []);
  const words = [
    ...TEAM_TERMS,
    ...brands.flatMap((b) => [b.name, ...(b.short ? [b.short] : [])]),
    ...WORK_TYPES.flatMap((t) => t.name.split(/:|,| or /)).map((w) => w.trim()),
    ...brands.flatMap((b) => b.aliases),
  ];
  const seen = new Set<string>();
  return words
    .filter((w) => w.length > 1 && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()))
    .slice(0, MAX_KEYWORDS);
}

/** Speech to text for the microphone buttons. Body: form data with `audio` and optional `language`. */
export async function POST(request: Request) {
  // Signed in, or on a public link's draft (its token and request id, like file uploads).
  const session = await getSession();
  let who = session?.user.email;
  if (!who) {
    const url = new URL(request.url);
    const token = url.searchParams.get('token');
    const requestId = url.searchParams.get('request');
    if (token && requestId && (await hasAccess((await cookies()).get(ACCESS_COOKIE)?.value))) {
      const link = await getActiveLink(token);
      const own = await getPublicRequest(link.id, requestId);
      if (own.request.status === 'draft') who = `link:${requestId}`;
    }
  }
  if (!who) return NextResponse.json({ error: 'Sign in to use the microphone.' }, { status: 401 });
  const ai = getTranscriber();
  if (!ai) return NextResponse.json({ error: 'Voice input is not set up yet.' }, { status: 503 });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_AUDIO_BYTES)
    return NextResponse.json({ error: 'That recording is too long.' }, { status: 413 });

  const body = await request.formData();
  const audio = body.get('audio');
  const language = body.get('language');
  if (!(audio instanceof File) || audio.size === 0)
    return NextResponse.json({ error: 'We could not hear anything.' }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES)
    return NextResponse.json({ error: 'That recording is too long.' }, { status: 413 });

  try {
    const { text, usage } = await ai.transcribe({
      audio,
      language: language === 'es' || language === 'en' ? language : undefined,
      keywords: await keywords(),
    });
    await logAiCall(usage, who, 'voice.transcribe').catch(() => {});
    return NextResponse.json({ text });
  } catch (err) {
    console.error('voice.transcribe failed', err);
    return NextResponse.json(
      { error: 'We could not understand that. Try again.' },
      { status: 502 },
    );
  }
}
