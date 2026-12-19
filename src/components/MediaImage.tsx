import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

export function MediaImage({
  src,
  alt,
  className = '',
  fallbackClassName = 'bg-[#E2E8F0] text-[#475569]',
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center ${fallbackClassName} ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="h-6 w-6 opacity-70" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
