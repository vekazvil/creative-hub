import { NextResponse, type NextRequest } from 'next/server';

import { ensureMondayWebhooks } from '@/lib/monday-webhook';

// Adds the webhooks a board is missing (never removes any). Run by hand, once per board, with
// the CRON_SECRET: POST /api/monday/webhook/setup?board=<id>. Safe to run again.
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const board = request.nextUrl.searchParams.get('board') ?? '';
  if (!/^\d{1,20}$/.test(board))
    return NextResponse.json({ error: 'Pass ?board=<Monday board id>' }, { status: 400 });
  try {
    return NextResponse.json(await ensureMondayWebhooks(board));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed' },
      { status: 400 },
    );
  }
}
