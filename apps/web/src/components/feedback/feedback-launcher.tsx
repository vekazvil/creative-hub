'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';

// The modal carries the capture/crop/upload code — keep it out of the initial
// bundle and fetch it the first time someone actually opens it.
const FeedbackModal = dynamic(() => import('./feedback-modal').then((m) => m.FeedbackModal), {
  ssr: false,
  loading: () => <ModalChunkLoading />,
});

/** Shown while the modal's code downloads on first open (slow networks). */
function ModalChunkLoading() {
  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/20 print:hidden">
      <span className="rounded-full bg-white p-3 text-primary shadow-lg dark:bg-zinc-900">
        <Loader2 className="size-5 animate-spin" aria-label="Loading feedback form" />
      </span>
    </div>
  );
}

export function FeedbackLauncher({
  name,
  email,
  files,
}: {
  name: string;
  email: string;
  files: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* A circle at rest; hovering (or keyboard focus) slides the label out.
          The width tween runs on the grid column so the text unfolds instead
          of popping in. Sits above every app dialog (they top out at
          z-[110]) so feedback can be sent from inside one; the feedback modal
          itself goes higher still (z-[130]/[140]). */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Send feedback"
        className="fb-fab fb-launch-in group fixed right-5 bottom-5 z-[120] grid h-12 grid-cols-[3rem_0fr] items-center rounded-full bg-primary text-white shadow-lg shadow-primary/30 transition-[grid-template-columns,background-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:grid-cols-[3rem_1fr] hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/30 focus-visible:grid-cols-[3rem_1fr] focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95 dark:shadow-black/40 dark:focus-visible:ring-offset-zinc-950 print:hidden"
      >
        <span className="flex h-12 w-12 items-center justify-center">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className="fb-fab-icon"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </span>
        <span className="min-w-0 overflow-hidden">
          <span className="fb-fab-label block pr-5 text-sm font-semibold whitespace-nowrap">
            Feedback
          </span>
        </span>
      </button>

      {open && (
        <FeedbackModal
          defaultName={name}
          defaultEmail={email}
          files={files}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
