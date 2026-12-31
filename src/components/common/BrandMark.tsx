export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M16 2.5L27 7.2V15.4C27 22.1 22.3 27.6 16 29.5C9.7 27.6 5 22.1 5 15.4V7.2L16 2.5Z"
        fill="#101722"
        stroke="#20C997"
        strokeWidth="1.75"
      />
      <path d="M10.5 13H21.5M10.5 18.5H21.5M16 9V22.5" stroke="#263345" strokeWidth="1.25" />
      <rect x="13.5" y="13.5" width="5" height="5" stroke="#20C997" strokeWidth="1.5" />
    </svg>
  );
}
