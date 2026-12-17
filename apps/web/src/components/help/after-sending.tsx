import { cn } from '@/lib/utils';

const PIPE = [
  ['Project number', 'Every request gets its number the moment it is sent, e.g. 01.10.'],
  [
    'Monday item',
    'On the Creative Projects board in “Brief & Planning”, with its steps as subitems, e.g. Kickoff → Copy → Design.',
  ],
  ['Drive folder', 'With the brief from the template and the files that were uploaded.'],
  ['Slack channel', 'For the creative team, with the brief and the links.'],
  ['Email', 'To the requester, with the links to follow it.'],
] as const;

/**
 * What the app does on its own when a request is sent, and what changes when the deadline is
 * close. The same for every role; only an admin is told that their own urgent work skips
 * approval, and a guest is not sent to a page they don't have.
 */
export function AfterSending({ admin, guest = false }: { admin: boolean; guest?: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {PIPE.map(([title, text], i) => (
          <li
            key={title}
            className="relative flex flex-col gap-3 rounded-[18px] border border-hairline bg-white p-5"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white tabular-nums">
              {i + 1}
            </span>
            <span className="text-[17px] leading-tight font-medium text-ink">{title}</span>
            <span className="text-sm leading-[1.45] text-subtle">{text}</span>
            {i < PIPE.length - 1 && (
              <span
                aria-hidden
                className="absolute top-6 -right-[11px] z-10 hidden text-base font-bold text-tangerine lg:block"
              >
                →
              </span>
            )}
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-2">
        <Lane
          tone="sky"
          tag="5 working days or more"
          title="Normal"
          text="Goes straight to the creative team. The project is set up at once."
        />
        <Lane
          tone="peach"
          tag="Under 5 working days"
          title="Urgent or Bomberazo"
          text={`${
            guest
              ? 'Waits until the PM or creative manager approves it.'
              : 'Waits on “To approve” until the PM or creative manager decides.'
          } Then the project is set up the same way.${
            admin ? ' An admin’s own urgent request skips this step.' : ''
          }`}
        />
      </div>
      <p className="rounded-[18px] border border-hairline bg-white px-6 py-5 text-[15px] leading-[1.5] text-subtle">
        The deadline decides it, counted in Texas working days. The form says so before you send: “3
        working days in Texas until the first deadline. That’s under the normal 5 days, so the PM or
        creative manager approves it first.”
      </p>
    </div>
  );
}

function Lane({
  tone,
  tag,
  title,
  text,
}: {
  tone: 'sky' | 'peach';
  tag: string;
  title: string;
  text: string;
}) {
  return (
    <div className={cn('flex flex-col rounded-[18px] p-7', tone === 'sky' ? 'bg-sky' : 'bg-peach')}>
      <p className="text-[13px] font-semibold tracking-[0.04em] text-ink/70 uppercase">{tag}</p>
      <h3 className="mt-8 text-[30px] leading-[1.1] font-light tracking-[-0.03em] text-ink">
        {title}
      </h3>
      <p className="mt-2 text-[15px] leading-[1.5] text-ink">{text}</p>
    </div>
  );
}
