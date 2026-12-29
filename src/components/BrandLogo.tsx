interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill="#15202E"
          stroke="#F5B731"
          strokeWidth="3"
        />
        <path d="M32 14L48 32L32 50L16 32L32 14Z" fill="#F5B731" />
        <path d="M32 23L40 32L32 41L24 32L32 23Z" fill="#0B111A" />
      </svg>
      <span
        className={`font-display font-black tracking-tight text-white ${
          compact ? 'text-lg' : 'text-xl'
        }`}
      >
        Gold<span className="text-[#F5B731]">rift</span>
      </span>
    </div>
  );
}
