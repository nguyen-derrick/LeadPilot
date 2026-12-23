/** Four-point star. Marks every part of the app that AI writes. */
export function Sparkle({ size = 18, twin = false }: { size?: number; twin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {twin ? (
        <>
          <path d="M10 4c.9 5.1 2.9 7.1 8 8-5.1.9-7.1 2.9-8 8-.9-5.1-2.9-7.1-8-8 5.1-.9 7.1-2.9 8-8Z" />
          <path d="M19 2c.35 2 1.1 2.7 3 3-1.9.3-2.65 1-3 3-.35-2-1.1-2.7-3-3 1.9-.3 2.65-1 3-3Z" />
        </>
      ) : (
        <path d="M12 2c1.1 6.7 3.3 8.9 10 10-6.7 1.1-8.9 3.3-10 10-1.1-6.7-3.3-8.9-10-10 6.7-1.1 8.9-3.3 10-10Z" />
      )}
    </svg>
  );
}

/** One path that splits in two. Marks the step decided by rules. */
export function Fork({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    >
      <path d="M12 21v-6c0-3-6-3-6-7V4M12 15c0-3 6-3 6-7V4M3 7l3-3 3 3M15 7l3-3 3 3" />
    </svg>
  );
}

export function Plane() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 3 2.8 9.6a.6.6 0 0 0 0 1.1l7.2 3.2 3.2 7.3a.6.6 0 0 0 1.1 0z" fill="currentColor" />
      <path d="m10 13.9 4.3-4.3" stroke="var(--brand)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Up or down, with the word for anyone not seeing the arrow. */
export function Arrow({ up }: { up: boolean }) {
  return (
    <>
      <svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
        <path d={up ? "M5 1 9.5 9h-9z" : "M5 9 .5 1h9z"} />
      </svg>
      <span className="sr-only">{up ? "Raises the score:" : "Lowers the score:"}</span>
    </>
  );
}
