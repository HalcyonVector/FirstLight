/** The mark: three days of stars, each square bigger than the last. Also drawn in app/icon.svg. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="logomark">
      <rect x="1" y="18" width="5" height="5" fill="var(--before)" />
      <rect x="4" y="10" width="8" height="8" fill="currentColor" />
      <rect x="11" y="0" width="13" height="13" fill="var(--hit)" />
    </svg>
  );
}
