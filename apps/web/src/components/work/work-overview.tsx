import { todayInTexas } from '@creative-hub/core';

import { BoardTasks } from '@/components/work/board-tasks';
import { TaskCard } from '@/components/work/task-card';
import { WorkChat, WorkScope } from '@/components/work/work-scope';
import { listWorkMessages, loadWork, toCard, workOn } from '@/lib/my-work';

/**
 * The start of the Chat tab (what was "My work"): the person's open tasks on the team's
 * board, who is blocking them, and a chat about all of them. One project is opened on the
 * left for its own chat.
 */
export async function WorkOverview({ user }: { user: { email: string; name: string } }) {
  if (!workOn())
    return (
      <p className="mt-2 text-[17px] text-muted-foreground">
        Monday isn’t connected here, so there are no tasks to show.
      </p>
    );

  let view: Awaited<ReturnType<typeof loadWork>> | undefined;
  try {
    view = await loadWork(user);
  } catch (error) {
    console.error('my work: board read failed', error);
  }
  const today = todayInTexas();
  const own = view ? view.tasks.map((t) => toCard(view, t, true)) : [];
  const ownIds = new Set(own.map((c) => c.id));
  const rest = view?.all
    ? view.all.filter((t) => !ownIds.has(t.id)).map((t) => toCard(view, t, false))
    : [];
  const blocked = own.filter((c) => c.blockers.length).length;

  return (
    <>
      <h1 className="text-[28px] leading-tight font-semibold sm:text-[32px]">Your tasks</h1>
      <p className="mt-1 max-w-2xl text-[16px] text-muted-foreground">
        {!view
          ? 'The board could not be read right now. Try again in a moment.'
          : !view.onMonday
            ? 'Nobody on Monday has your email, so your tasks can’t be found. An admin can check that your Monday account uses the same email.'
            : own.length
              ? `${own.length} open ${own.length === 1 ? 'task' : 'tasks'} on the team’s board${blocked ? `, ${blocked} waiting on someone` : ''}. Open a project on the left to chat about it.`
              : 'Nothing open with your name on the team’s board. Open a project on the left to chat about it.'}
      </p>

      <WorkScope>
        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-10">
            {own.length > 0 && (
              <ul className="space-y-3">
                {own.map((c) => (
                  <TaskCard key={c.id} card={c} today={today} />
                ))}
              </ul>
            )}
            {view?.all && (
              <section>
                <h2 className="text-[22px] font-semibold">Everyone’s open tasks</h2>
                <p className="mt-1 text-[15px] text-muted-foreground">
                  You see these because you are an admin.
                </p>
                <BoardTasks cards={rest} today={today} />
              </section>
            )}
          </div>
          <WorkChat
            messages={(await listWorkMessages(user.email)).map((m) => ({
              role: m.role as 'user' | 'assistant',
              content: m.content,
            }))}
            title="Ask about your work"
            intro="Ask what is on your plate, what is due first, or who you are waiting on."
            help={{
              can: [
                'What is on your plate, what is due first, what is late',
                'Who or what is blocking a task',
                'A task’s link, priority, last update on Monday and its Slack channel',
                ...(view?.role === 'admin'
                  ? ['Any task or person on the board (you are an admin)']
                  : []),
              ],
              elsewhere:
                'Pick a task with “Ask about this” to talk about that one; clear the chip to ask about everything. For one project’s brief, files and Slack, open it on the left.',
            }}
            suggestions={[
              'What do I have this week?',
              'Who is blocking me?',
              'What should I do first?',
              ...(view?.role === 'admin' ? ['What is late on the board?'] : []),
            ]}
          />
        </div>
      </WorkScope>
    </>
  );
}
