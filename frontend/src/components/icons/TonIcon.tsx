export interface TokenIconProps {
  className?: string;
  size?: number;
}

export function GramIcon({ className = 'w-5 h-5', size }: TokenIconProps) {
  const style = size ? { width: size, height: size } : undefined;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 align-middle ${className}`}
      style={style}
      aria-label="GRAM"
    >
      <defs>
        <linearGradient id="gramDiamondBase" x1="8" y1="10" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6CD4FF" />
          <stop offset="42%" stopColor="#30A1F5" />
          <stop offset="100%" stopColor="#0055E6" />
        </linearGradient>
        <linearGradient id="gramTopFacet" x1="16" y1="10" x2="48" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B8ECFF" />
          <stop offset="100%" stopColor="#30A1F5" />
        </linearGradient>
        <linearGradient id="gramRightFacet" x1="40" y1="18" x2="58" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#268BFF" />
          <stop offset="100%" stopColor="#0039C2" />
        </linearGradient>
        <linearGradient id="gramLeftFacet" x1="6" y1="24" x2="32" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B7BFF" />
          <stop offset="100%" stopColor="#0044D6" />
        </linearGradient>
      </defs>

      <path
        d="M19.5 11.5C20.4 10.5 21.7 10 23 10H41C42.3 10 43.6 10.5 44.5 11.5L56.8 26.2C58.2 27.9 58.1 30.4 56.6 32L34.4 55.2C33.1 56.6 30.9 56.6 29.6 55.2L7.4 32C5.9 30.4 5.8 27.9 7.2 26.2L19.5 11.5Z"
        fill="url(#gramDiamondBase)"
      />
      <path d="M21 11.5H43L48 26.5H16L21 11.5Z" fill="url(#gramTopFacet)" opacity="0.72" />
      <path d="M7.5 28.5L18.5 26.5L32 54.5L7.5 28.5Z" fill="url(#gramLeftFacet)" opacity="0.75" />
      <path d="M56.5 28.5L45.5 26.5L32 54.5L56.5 28.5Z" fill="url(#gramRightFacet)" opacity="0.82" />
      <path
        d="M38.5 19.5C39.3 25.4 41.6 27.7 47.5 28.5C41.6 29.3 39.3 31.6 38.5 37.5C37.7 31.6 35.4 29.3 29.5 28.5C35.4 27.7 37.7 25.4 38.5 19.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export const TonIcon = GramIcon;
export default GramIcon;
 
