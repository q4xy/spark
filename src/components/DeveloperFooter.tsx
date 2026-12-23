import { DEVELOPER_CREDIT_NAME, DEVELOPER_CREDIT_URL } from '../lib/constants';
import { cn } from '../lib/utils';

interface DeveloperFooterProps {
  className?: string;
}

export function DeveloperFooter({ className }: DeveloperFooterProps) {
  return (
    <p className={cn('text-center text-xs text-[#667781]', className)}>
      Developed by{' '}
      <a
        href={DEVELOPER_CREDIT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#8696A0] underline decoration-[#222E35] underline-offset-2 transition-colors hover:text-[#E9EDEF]"
      >
        {DEVELOPER_CREDIT_NAME}
      </a>
    </p>
  );
}
