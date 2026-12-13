import { syncSlackDigests } from '@creative-hub/jobs';
import { NextResponse, type NextRequest } from 'next/server';

import { getAiClient, logAiCall } from '@/lib/ai';
import { getDb } from '@/lib/db';

// The daily read of the project channels on Slack (read only): what was said since yesterday is
// folded into each project's running summary, the assistants' context. Called by Vercel Cron
// once a day; needs CRON_SECRET. Running it more often is harmless: it reads only what is new.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const result = await syncSlackDigests(getDb(), getAiClient(), {
    budgetMs: 50_000,
    onUsage: (usage) => logAiCall(usage, 'system', 'slack_digest'),
  });
  return NextResponse.json(result);
}
