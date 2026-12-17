import { Play } from 'lucide-react';

import { helpCards } from '@/lib/help/cards';
import type { HelpPack } from '@/lib/help/types';

import { AfterSending } from './after-sending';
import { HelpBrowser, HelpSection } from './help-browser';
import { HelpPractice } from './help-practice';
import { HelpQuiz } from './help-quiz';

/**
 * The Help page of one reader, from their pack: guides, what happens after sending, a brief to
 * practise on, a short quiz, videos and common questions. The same page serves people with an
 * account and guests; what differs is the pack.
 */
export function HelpPage({ pack, guest = false }: { pack: HelpPack; guest?: boolean }) {
  const jumps = [
    { id: 'guides', label: 'Guides' },
    // The parts for approvers and admins, when this reader has them.
    ...pack.groups.slice(1).map((g) => ({ id: `guides-${g.audience}`, label: g.title })),
    { id: 'after-sending', label: 'After you send' },
    ...(pack.practice ? [{ id: 'practice', label: 'Practice a brief' }] : []),
    ...(pack.quiz.length ? [{ id: 'quiz', label: 'Check yourself' }] : []),
    ...(pack.videos.length ? [{ id: 'videos', label: 'Videos' }] : []),
    ...(pack.faqs.length ? [{ id: 'questions', label: 'Common questions' }] : []),
  ];
  return (
    <HelpBrowser
      role={pack.role}
      base={pack.base}
      groups={helpCards(pack)}
      faqs={pack.faqs}
      jumps={jumps}
      contact={pack.contact}
      guest={guest}
    >
      <HelpSection
        id="after-sending"
        title="One click, and the team has everything"
        lead="When a request is sent, the app sets up the project on its own. Nothing is copied by hand: the team starts from a complete brief, in the tools they already use, and the status on their board shows back here."
      >
        <AfterSending admin={pack.admin} guest={guest} />
      </HelpSection>

      {pack.practice && (
        <HelpSection
          id="practice"
          title="Practice a brief"
          lead="Pick a made-up job and add what the team needs to start. Nothing is sent."
        >
          <HelpPractice fields={pack.practice.fields} scenarios={pack.practice.scenarios} />
        </HelpSection>
      )}

      {pack.quiz.length > 0 && (
        <HelpSection
          id="quiz"
          title="Check yourself"
          lead="A few real situations. Each answer is explained, right or wrong."
        >
          <HelpQuiz questions={pack.quiz} />
        </HelpSection>
      )}

      {pack.videos.length > 0 && (
        <HelpSection
          id="videos"
          title="Watch it done"
          lead="Short recordings of the same steps. They open in Loom, in a new tab."
        >
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pack.videos.map((video) => (
              <li key={video.url}>
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex h-full items-start gap-4 rounded-[18px] border border-hairline bg-white p-5 transition-colors outline-none hover:bg-field/60 focus-visible:ring-4 focus-visible:ring-ink/15"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-transform duration-300 ease-(--ease-apple) group-hover:scale-105">
                    <Play aria-hidden className="size-4 translate-x-px fill-current" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[16px] font-medium text-ink">{video.title}</span>
                    <span className="mt-1 block text-sm leading-[1.45] text-subtle">
                      {video.text}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </HelpSection>
      )}
    </HelpBrowser>
  );
}
