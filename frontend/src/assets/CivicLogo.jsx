export function CivicLogo({ className = 'h-9 w-9' }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Civic Connect Logo"
    >
      <defs>
        <linearGradient id="ccGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f70f5" />
          <stop offset="100%" stopColor="#0dc6a9" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill="url(#ccGrad)" />
      <path
        d="M24 10C18.477 10 14 14.477 14 20C14 27.5 24 38 24 38C24 38 34 27.5 34 20C34 14.477 29.523 10 24 10Z"
        fill="white"
        fillOpacity="0.95"
      />
      <circle cx="24" cy="20" r="4.5" fill="#0f70f5" />
      <path
        d="M11 36.5H37"
        stroke="white"
        strokeOpacity="0.6"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
