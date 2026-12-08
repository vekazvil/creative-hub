'use client';

import { MessageCircle } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { askAboutWork } from '@/app/(app)/work/actions';
import { StatusChat, type StatusMsg } from '@/components/request/status-chat';

/** The one task the work chat is about right now; null means every project. */
export type WorkTopic = { id: string; name: string };

const Scope = createContext<{
  topic: WorkTopic | null;
  setTopic: (topic: WorkTopic | null) => void;
} | null>(null);

/** Holds what the chat is about, so a task card and the chat next to it agree. */
export function WorkScope({ children }: { children: ReactNode }) {
  const [topic, setTopic] = useState<WorkTopic | null>(null);
  const value = useMemo(() => ({ topic, setTopic }), [topic]);
  return <Scope.Provider value={value}>{children}</Scope.Provider>;
}

/** On a task card: makes the chat talk about this task. */
export function AskAboutTask({ task }: { task: WorkTopic }) {
  const scope = useContext(Scope);
  if (!scope) return null;
  const on = scope.topic?.id === task.id;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => scope.setTopic(on ? null : task)}
      className="inline-flex items-center gap-1 text-[14px] font-medium text-primary hover:underline"
    >
      <MessageCircle className="size-3.5" aria-hidden />
      {on ? 'Asking about this' : 'Ask about this'}
    </button>
  );
}

export function WorkChat(props: {
  messages: StatusMsg[];
  title: string;
  intro: string;
  suggestions: string[];
  help?: { can: string[]; elsewhere?: string };
}) {
  const scope = useContext(Scope);
  return (
    <StatusChat
      {...props}
      ask={askAboutWork}
      scope={scope && { current: scope.topic, allLabel: 'All projects', onChange: scope.setTopic }}
    />
  );
}
