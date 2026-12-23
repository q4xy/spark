import { useEffect, useState } from 'react';
import { cn, getInitials } from '../lib/utils';

interface AvatarProps {
  name: string;
  color: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-13 w-13 text-[15px]',
  xl: 'h-16 w-16 text-lg',
};

const DOT_MAP = {
  xs: 'h-2 w-2 border-[1.5px]',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

export function Avatar({
  name,
  color,
  src,
  size = 'md',
  online = false,
  className,
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImage = Boolean(src) && !imgFailed;

  return (
    <div
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-full font-semibold tracking-tight text-[#ECEEF0] select-none',
          SIZE_MAP[size]
        )}
        style={{ backgroundColor: color }}
        aria-hidden="true"
      >
        {showImage ? (
          <img
            src={src}
            alt={name}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          getInitials(name)
        )}
      </div>
      {online && (
        <span
          className={cn(
            'absolute right-0 bottom-0 rounded-full border-[#111B21] bg-[#00A884]',
            DOT_MAP[size]
          )}
          title="Online"
        />
      )}
    </div>
  );
}
