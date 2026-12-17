import {
  AtSign,
  CircleCheck,
  Compass,
  KeyRound,
  Link2,
  ListChecks,
  MessageCircle,
  Send,
  ShieldCheck,
  Shirt,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react';

import type { HelpGuide, HelpTone } from '@/lib/help/types';

const ICONS: Record<HelpGuide['icon'], LucideIcon> = {
  send: Send,
  compass: Compass,
  list: ListChecks,
  chat: MessageCircle,
  link: Link2,
  check: CircleCheck,
  users: Users,
  key: KeyRound,
  at: AtSign,
  shirt: Shirt,
  star: Star,
  shield: ShieldCheck,
};

export function HelpIcon({ name, className }: { name: HelpGuide['icon']; className?: string }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden className={className} strokeWidth={1.75} />;
}

/** A guide's colours: the card itself, the square its icon sits in, and the quiet text on it. */
export const TONES: Record<HelpTone, { card: string; chip: string; quiet: string }> = {
  peach: { card: 'bg-peach text-ink', chip: 'bg-tangerine text-ink', quiet: 'text-ink/75' },
  sky: { card: 'bg-sky text-ink', chip: 'bg-iris text-white', quiet: 'text-ink/75' },
  white: {
    card: 'bg-white text-ink border border-hairline',
    chip: 'bg-field text-ink',
    quiet: 'text-subtle',
  },
  pine: { card: 'bg-pine text-white', chip: 'bg-mint text-white', quiet: 'text-white/80' },
  plum: { card: 'bg-plum text-white', chip: 'bg-mauve text-white', quiet: 'text-white/80' },
};
