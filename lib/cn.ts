/** Unisce classi CSS saltando i valori vuoti (come `clsx`, senza dipendenze). */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
