import { Check, CheckCheck, Clock } from 'lucide-react';
import type { MessageStatus } from '../lib/types';
import { cn } from '../lib/utils';

interface StatusTicksProps {
  status?: MessageStatus;
  className?: string;
}

export function StatusTicks({ status = 'sent', className }: StatusTicksProps) {
  if (status === 'queued') {
    return (
      <Clock
        className={cn('h-3.5 w-3.5 shrink-0 text-[#8B97A4]', className)}
        strokeWidth={2}
        aria-label="Queued offline"
      />
    );
  }
  if (status === 'sent') {
    return (
      <Check
        className={cn('h-3.5 w-3.5 shrink-0 text-[#8B97A4]', className)}
        strokeWidth={2.2}
        aria-label="Sent"
      />
    );
  }
  if (status === 'delivered') {
    return (
      <CheckCheck
        className={cn('h-3.5 w-3.5 shrink-0 text-[#9BA6B2]', className)}
        strokeWidth={2.2}
        aria-label="Delivered"
      />
    );
  }
  return (
    <CheckCheck
      className={cn('h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]', className)}
      strokeWidth={2.2}
      aria-label="Read"
    />
  );
}
