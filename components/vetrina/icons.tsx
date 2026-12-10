// Icone minime, in linea: nessuna libreria.
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, "aria-hidden": true };

export function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" {...base}>
      <circle cx="7" cy="7" r="5" />
      <path d="m11 11 3.5 3.5" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" {...base}>
      <path d="m3.5 3.5 9 9m0-9-9 9" />
    </svg>
  );
}

export function FilterIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" {...base}>
      <path d="M2 4h12M4.5 8h7M7 12h2" />
    </svg>
  );
}

/** La stellina a quattro punte del separatore "— ✦ —". */
export function Star() {
  return (
    <svg viewBox="0 0 10 10" aria-hidden>
      <path fill="currentColor" d="M5 0c.35 2.6 2.4 4.65 5 5-2.6.35-4.65 2.4-5 5-.35-2.6-2.4-4.65-5-5 2.6-.35 4.65-2.4 5-5Z" />
    </svg>
  );
}
