"use client";

import { forwardRef } from "react";
import { CloseIcon } from "./icons";

export type PriceBand = { id: string; label: string; min: number; max: number };

/** Fasce sul prezzo finale (centesimi, estremi inclusi). */
export const PRICE_BANDS: PriceBand[] = [
  { id: "fino-50", label: "Fino a € 50", min: 0, max: 5000 },
  { id: "50-100", label: "€ 51 – 100", min: 5001, max: 10000 },
  { id: "100-300", label: "€ 101 – 300", min: 10001, max: 30000 },
  { id: "oltre-300", label: "Oltre € 300", min: 30001, max: Number.POSITIVE_INFINITY },
];

export type Filters = {
  regions: string[];
  price: string | null;
  large: boolean;
  promo: boolean;
};

export const NO_FILTERS: Filters = { regions: [], price: null, large: false, promo: false };

export function countFilters(f: Filters): number {
  return f.regions.length + (f.price ? 1 : 0) + (f.large ? 1 : 0) + (f.promo ? 1 : 0);
}

type Props = {
  filters: Filters;
  onChange: (next: Filters) => void;
  regions: string[];
  bands: PriceBand[];
  hasLarge: boolean;
  hasPromo: boolean;
  resultCount: number;
  onClose: () => void;
};

/** Pannello filtri dal basso: <dialog> nativo, quindi focus, Esc e sfondo sono gestiti dal browser. */
export const FiltersSheet = forwardRef<HTMLDialogElement, Props>(function FiltersSheet(
  { filters, onChange, regions, bands, hasLarge, hasPromo, resultCount, onClose },
  ref,
) {
  const toggleRegion = (r: string) =>
    onChange({
      ...filters,
      regions: filters.regions.includes(r) ? filters.regions.filter((x) => x !== r) : [...filters.regions, r],
    });

  return (
    <dialog
      ref={ref}
      className="v-sheet"
      aria-labelledby="v-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // tocco sullo sfondo
      }}
    >
      <div className="v-sheet-head">
        <h2 id="v-sheet-title" className="v-sheet-title">
          Filtri
        </h2>
        <button type="button" className="v-icon-btn" onClick={onClose} aria-label="Chiudi i filtri">
          <CloseIcon />
        </button>
      </div>

      <div className="v-sheet-body">
        <div className="v-fieldset" role="group" aria-labelledby="f-regione">
          <p id="f-regione" className="v-legend">Regione</p>
          <div className="v-chips">
            {regions.map((r) => (
              <button
                key={r}
                type="button"
                className="v-chip"
                aria-pressed={filters.regions.includes(r)}
                onClick={() => toggleRegion(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {bands.length > 0 && (
          <div className="v-fieldset" role="group" aria-labelledby="f-prezzo">
            <p id="f-prezzo" className="v-legend">Prezzo</p>
            <div className="v-chips">
              {bands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="v-chip"
                  aria-pressed={filters.price === b.id}
                  onClick={() => onChange({ ...filters, price: filters.price === b.id ? null : b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {(hasLarge || hasPromo) && (
          <div className="v-fieldset" role="group" aria-labelledby="f-solo">
            <p id="f-solo" className="v-legend">Mostra solo</p>
            <div className="v-chips">
              {hasLarge && (
                <button
                  type="button"
                  className="v-chip"
                  aria-pressed={filters.large}
                  onClick={() => onChange({ ...filters, large: !filters.large })}
                >
                  Grandi formati
                </button>
              )}
              {hasPromo && (
                <button
                  type="button"
                  className="v-chip"
                  aria-pressed={filters.promo}
                  onClick={() => onChange({ ...filters, promo: !filters.promo })}
                >
                  In promozione
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="v-sheet-foot">
        <button type="button" className="v-btn" onClick={() => onChange(NO_FILTERS)} disabled={countFilters(filters) === 0}>
          Azzera
        </button>
        <button type="button" className="v-btn" data-primary="true" onClick={onClose}>
          {resultCount === 0 ? "Nessun vino" : resultCount === 1 ? "Mostra 1 vino" : `Mostra ${resultCount} vini`}
        </button>
      </div>
    </dialog>
  );
});
