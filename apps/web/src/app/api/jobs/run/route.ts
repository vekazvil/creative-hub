import { NextResponse, type NextRequest } from 'next/server';

import { processDueJobs, syncForNotifications } from '@/lib/jobs';
import { workBoardId, workOn } from '@/lib/my-work';

// Retries and anything left in the outbox, then the Monday reads behind notifications. Called
// by Vercel Cron and by the GitHub Actions schedule (every 5 minutes, since Hobby cron runs
// once a day), whose curl waits 90 s. Needs CRON_SECRET.
export const maxDuration = 90;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const start = Date.now();
  const processed = await processDueJobs({ max: 20, budgetMs: 35_000 });
  const { teamRead, assigned, boardTasks } = await syncForNotifications({
    boardId: workOn() ? workBoardId() : null,
    deadline: start + 60_000,
  });
  return NextResponse.json({ processed, teamRead, assigned, boardTasks });
}
