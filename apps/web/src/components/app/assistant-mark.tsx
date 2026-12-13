import { cn } from '@/lib/utils';

import { HubIcon } from './hub-icon';

/** The mark of Creative Hub's assistant: a spark on a violet tile. `lg` opens a new chat. */
export function AssistantMark({
  size = 'sm',
  className,
}: {
  size?: 'sm' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-iris text-white',
        size === 'lg' ? 'size-[52px] rounded-[14px]' : 'size-7 rounded-lg',
        className,
      )}
    >
      {size === 'lg' ? <HubIcon name="spark-lg" box={26} /> : <HubIcon name="spark" box={15} />}
    </span>
  );
}
