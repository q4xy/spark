import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../lib/types';
import { cn } from '../lib/utils';

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-[90] flex flex-col items-end gap-2 md:bottom-5">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning' || toast.tone === 'danger'
              ? AlertCircle
              : Info;
        return (
          <div
            key={toast.id}
            className={cn(
              'animate-msg-in pointer-events-auto flex max-w-xs items-center gap-2.5 rounded-xl border bg-[#182229] px-3.5 py-2.5 text-[13px] text-[#E9EDEF] shadow-lg shadow-black/40',
              toast.tone === 'success' && 'border-[#00A884]/45',
              toast.tone === 'warning' && 'border-[#F59E0B]/45',
              toast.tone === 'danger' && 'border-[#EF4444]/45',
              (!toast.tone || toast.tone === 'neutral') && 'border-[#222E35]'
            )}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0',
                toast.tone === 'success' && 'text-[#00A884]',
                toast.tone === 'warning' && 'text-[#F59E0B]',
                toast.tone === 'danger' && 'text-[#EF4444]',
                (!toast.tone || toast.tone === 'neutral') && 'text-[#8696A0]'
              )}
            />
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="ml-1 rounded p-0.5 text-[#667781] hover:text-[#E9EDEF]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
