import { useState } from 'react';
import { cn } from '../lib/utils';

interface SparkLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-16 w-16 rounded-2xl',
};

const SVG_SIZE = {
  sm: 'h-4.5 w-4.5',
  md: 'h-5.5 w-5.5',
  lg: 'h-7 w-7',
  xl: 'h-9 w-9',
};

export function SparkLogo({ size = 'md', className }: SparkLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#222E35] bg-[#0B141A]',
        SIZE_MAP[size],
        className
      )}
    >
      {!imgError ? (
        <img
          src="/spark-logo.png"
          alt="Spark"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <svg viewBox="0 0 64 64" fill="none" className={SVG_SIZE[size]} aria-label="Spark">
          <path d="M36 6L15 36H30L26 58L49 27H34L36 6Z" fill="var(--accent-2)" />
        </svg>
      )}
    </div>
  );
}
