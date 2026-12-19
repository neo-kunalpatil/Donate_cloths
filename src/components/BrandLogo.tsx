export function BrandLogo({
  size = 'md',
  stacked = false,
  light = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  stacked?: boolean;
  light?: boolean;
}) {
  const iconClass = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-11 h-11';
  const textClass =
    size === 'sm'
      ? 'text-lg font-extrabold tracking-tight'
      : size === 'lg'
        ? 'text-3xl font-extrabold tracking-tight'
        : 'text-[22px] font-extrabold leading-[1.08] tracking-tight';

  return (
    <div
      className={`flex items-center ${stacked ? 'flex-col text-center gap-2' : 'gap-2.5'}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconClass} shrink-0 drop-shadow-sm`}
        aria-hidden="true"
      >
        <path
          d="M12 39C12 36.2386 14.2386 34 17 34H47C50.3137 34 53 36.6863 53 40V46C53 48.7614 50.7614 51 48 51H18C14.6863 51 12 48.3137 12 45V39Z"
          fill="#2563EB"
        />
        <path
          d="M12 40H53V43.5H12V40Z"
          fill="#1D4ED8"
        />
        <path
          d="M10 29C10 26.2386 12.2386 24 15 24H49C51.7614 24 54 26.2386 54 29V34C54 36.7614 51.7614 39 49 39H15C12.2386 39 10 36.7614 10 34V29Z"
          fill="#60A5FA"
        />
        <path
          d="M15 24H45C48.3137 24 51 26.6863 51 30C51 33.3137 48.3137 36 45 36H15C11.6863 36 9 33.3137 9 30C9 26.6863 11.6863 24 15 24Z"
          fill="#93C5FD"
        />
        <path
          d="M17 15L42 12C46.5 11.5 50 14.8 50 19.2C50 23.1 47 26.3 43.1 26.7L18.5 29.5C14.2 30 10.5 26.6 10.5 22.3C10.5 18.6 13.3 15.4 17 15Z"
          fill="#BFDBFE"
        />
        <path
          d="M18 19.5H41.5"
          stroke="#EFF6FF"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M16 30H43"
          stroke="#3B82F6"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M17 45H46"
          stroke="#1E40AF"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
      <span
        className={`font-display whitespace-nowrap shrink-0 ${textClass} ${
          light ? 'text-white' : 'text-[#0F172A]'
        }`}
      >
        {stacked ? (
          <>
            Blanket
            <br />
            Run
          </>
        ) : (
          'Blanket Run'
        )}
      </span>
    </div>
  );
}
