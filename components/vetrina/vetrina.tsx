"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PublicListino, PublicSection, PublicWine } from "@/lib/listino";
import { haystack, matches, normalize } from "@/lib/search";
import { AutoRefresh } from "./auto-refresh";
import { FiltersSheet, NO_FILTERS, PRICE_BANDS, countFilters, type Filters } from "./filters-sheet";
import { CloseIcon, FilterIcon, SearchIcon, Star } from "./icons";
import { Logo } from "./logo";
import { WineRow } from "./wine-row";

export type VenuePublicInfo = {
  name: string;
  address: string | null;
  website: string | null;
  footerNote: string | null;
};

type Sub = { key: string; subtitle: string | null; wines: PublicWine[] };
type Group = { id: string; title: string; subs: Sub[] };

const THEME_COLOR = { DINNER: "#F5F0E6", LATE: "#111109" } as const;
const EDITION_COLOR = { natale: "#10261B" } as const;

/** Sezioni consecutive con lo stesso titolo ("Bollicine") formano un blocco con le sue sottosezioni. */
function buildGroups(sections: PublicSection[]): Group[] {
  const groups: Group[] = [];
  const used = new Set<string>();
  for (const s of sections) {
    const last = groups.at(-1);
    if (last && normalize(last.title) === normalize(s.title)) {
      last.subs.push({ key: s.key, subtitle: s.subtitle, wines: s.wines });
      continue;
    }
    let id = `sezione-${normalize(s.title).replace(/ /g, "-") || "vini"}`;
    for (let n = 2; used.has(id); n++) id = `${id}-${n}`;
    used.add(id);
    groups.push({ id, title: s.title, subs: [{ key: s.key, subtitle: s.subtitle, wines: s.wines }] });
  }
  return groups;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Vetrina({
  listino,
  venue,
  serverNow,
  edition,
}: {
  listino: PublicListino;
  venue: VenuePublicInfo;
  serverNow: string;
  /** Listino speciale: nome sotto il titolo e colori propri (vetrina.css, data-edition). */
  edition?: { key: "natale"; label: string };
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

  const groups = useMemo(() => buildGroups(listino.sections), [listino.sections]);
  const allWines = useMemo(() => listino.sections.flatMap((s) => s.wines), [listino.sections]);
  const searchIndex = useMemo(() => new Map(allWines.map((w) => [w.id, haystack(w)])), [allWines]);

  const regions = useMemo(
    () => [...new Set(allWines.map((w) => w.region))].sort((a, b) => a.localeCompare(b, "it")),
    [allWines],
  );
  const bands = useMemo(
    () => PRICE_BANDS.filter((b) => allWines.some((w) => w.priceCents >= b.min && w.priceCents <= b.max)),
    [allWines],
  );
  const hasLarge = allWines.some((w) => w.largeFormat);
  const hasPromo = allWines.some((w) => w.promoTitle);

  // Una promo può finire (o un filtro sparire) dopo un aggiornamento: si tolgono i filtri che non hanno più senso.
  const effective = useMemo<Filters>(
    () => ({
      regions: filters.regions.filter((r) => regions.includes(r)),
      price: filters.price && bands.some((b) => b.id === filters.price) ? filters.price : null,
      large: filters.large && hasLarge,
      promo: filters.promo && hasPromo,
    }),
    [filters, regions, bands, hasLarge, hasPromo],
  );
  const filterCount = countFilters(effective);
  const filtering = query.trim() !== "" || filterCount > 0;

  const isMatch = useCallback(
    (w: PublicWine) => {
      if (effective.regions.length > 0 && !effective.regions.includes(w.region)) return false;
      if (effective.price) {
        const band = PRICE_BANDS.find((b) => b.id === effective.price);
        if (band && (w.priceCents < band.min || w.priceCents > band.max)) return false;
      }
      if (effective.large && !w.largeFormat) return false;
      if (effective.promo && !w.promoTitle) return false;
      return matches(searchIndex.get(w.id) ?? "", query);
    },
    [effective, query, searchIndex],
  );

  const visibleGroups = useMemo(() => {
    if (!filtering) return groups;
    return groups
      .map((g) => ({ ...g, subs: g.subs.map((s) => ({ ...s, wines: s.wines.filter(isMatch) })).filter((s) => s.wines.length > 0) }))
      .filter((g) => g.subs.length > 0);
  }, [groups, filtering, isMatch]);

  const resultCount = useMemo(
    () => visibleGroups.reduce((n, g) => n + g.subs.reduce((m, s) => m + s.wines.length, 0), 0),
    [visibleGroups],
  );

  // Altezza della barra fissa → margine di scorrimento delle sezioni.
  useEffect(() => {
    const bar = barRef.current;
    const root = rootRef.current;
    if (!bar || !root) return;
    const ro = new ResizeObserver(() => root.style.setProperty("--bar-h", `${bar.offsetHeight}px`));
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  // Le schede seguono lo scorrimento.
  const [activeId, setActiveId] = useState<string | undefined>(groups[0]?.id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0;
      let current = visibleGroups[0]?.id;
      for (const g of visibleGroups) {
        const el = document.getElementById(g.id);
        if (el && el.getBoundingClientRect().top - barBottom <= 48) current = g.id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [visibleGroups]);

  // Cambiando ricerca o filtri, se si è già in fondo alla carta si torna all'inizio dei risultati.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const anchor = anchorRef.current;
    if (!anchor) return;
    const top = anchor.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "auto" });
  }, [query, effective]);

  const goTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    setActiveId(id);
  };

  const resetAll = () => {
    setQuery("");
    setFilters(NO_FILTERS);
  };

  const mode = listino.mode === "LATE" ? "late" : "dinner";
  const showHighlights = !filtering && listino.highlights.length > 0;

  return (
    <div ref={rootRef} className="vetrina" data-mode={mode} data-edition={edition?.key}>
      <meta name="theme-color" content={edition ? EDITION_COLOR[edition.key] : THEME_COLOR[listino.mode]} />
      <AutoRefresh nextChangeAt={listino.nextChangeAt} serverNow={serverNow} />

      <header className="v-wrap v-hero">
        <h1 className="v-sr">
          Carta Vini · {edition && `${edition.label} · `}
          {venue.name}
        </h1>
        <Logo className="v-logo" title={venue.name} />
        <span className="v-hero-rule" aria-hidden />
        <p className="v-hero-title" aria-hidden>
          Carta Vini
        </p>
        {edition && (
          <p className="v-hero-edition" aria-hidden>
            {edition.label}
          </p>
        )}
      </header>

      <div ref={anchorRef} />
      <div ref={barRef} className="v-bar" hidden={allWines.length === 0}>
        <div className="v-wrap">
          <div className="v-bar-row" role="search">
            <label className="v-search">
              <span className="v-sr">Cerca un vino</span>
              <SearchIcon />
              <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Cerca nella carta"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur(); // chiude la tastiera
                }}
              />
              {query && (
                <button type="button" className="v-search-clear" onClick={() => setQuery("")} aria-label="Cancella la ricerca">
                  <CloseIcon />
                </button>
              )}
            </label>
            <button
              type="button"
              className="v-filter-btn"
              data-active={filterCount > 0}
              onClick={() => sheetRef.current?.showModal()}
              aria-haspopup="dialog"
            >
              <FilterIcon />
              Filtri
              {filterCount > 0 && (
                <span className="v-filter-count">
                  {filterCount}
                  <span className="v-sr"> attivi</span>
                </span>
              )}
            </button>
          </div>

          {visibleGroups.length > 1 ? (
            <nav className="v-tabs" aria-label="Sezioni della carta">
              {visibleGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="v-tab"
                  aria-current={activeId === g.id ? "true" : undefined}
                  onClick={() => goTo(g.id)}
                >
                  {g.title}
                </button>
              ))}
            </nav>
          ) : (
            <div style={{ height: 10 }} />
          )}

          {filtering && (
            <div className="v-active-filters" aria-live="polite">
              <span>{resultCount === 1 ? "1 vino" : `${resultCount} vini`}</span>
              <button type="button" className="v-link-btn" onClick={resetAll}>
                Azzera
              </button>
            </div>
          )}
        </div>
      </div>

      <main className="v-wrap">
        {showHighlights && (
          <section className="v-group" aria-labelledby="in-evidenza">
            <h2 id="in-evidenza" className="v-title">
              <span className="v-title-main">In evidenza</span>
              <span className="v-title-rule" aria-hidden />
            </h2>
            <ul className="v-list">
              {listino.highlights.map((w) => (
                <WineRow key={w.id} wine={w} />
              ))}
            </ul>
          </section>
        )}

        {visibleGroups.map((g, gi) => (
          <div key={g.id}>
            {(gi > 0 || showHighlights) && (
              <div className="v-sep" aria-hidden>
                <Star />
              </div>
            )}
            <section id={g.id} className="v-group" aria-labelledby={`${g.id}-t`}>
              <h2 id={`${g.id}-t`} className="v-title">
                <span className="v-title-main">{g.title}</span>
                {g.subs[0].subtitle && <span className="v-title-sub">/ {g.subs[0].subtitle}</span>}
                <span className="v-title-rule" aria-hidden />
              </h2>
              {g.subs.map((s, si) => (
                <div key={s.key}>
                  {si > 0 && s.subtitle && <h3 className="v-sub">{s.subtitle}</h3>}
                  <ul className="v-list">
                    {s.wines.map((w) => (
                      <WineRow key={w.id} wine={w} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          </div>
        ))}

        {allWines.length === 0 && (
          <div className="v-empty" role="status">
            <p>La carta è in aggiornamento: chiedi pure al personale.</p>
          </div>
        )}

        {filtering && resultCount === 0 && allWines.length > 0 && (
          <div className="v-empty" role="status">
            <p>Nessun vino corrisponde alla ricerca</p>
            <button type="button" className="v-link-btn" onClick={resetAll}>
              Azzera ricerca e filtri
            </button>
          </div>
        )}
      </main>

      <footer className="v-wrap v-footer">
        <div className="v-sep" style={{ paddingTop: 0 }} aria-hidden>
          <Star />
        </div>
        <p className="v-footer-name">{venue.name}</p>
        {venue.address && <p className="v-footer-line">{venue.address}</p>}
        {venue.website && (
          <p className="v-footer-line">
            <a href={`https://${venue.website.replace(/^https?:\/\//, "")}`} rel="noopener">
              {venue.website.replace(/^https?:\/\//, "")}
            </a>
          </p>
        )}
        {venue.footerNote && <p className="v-footer-note">{venue.footerNote}</p>}
      </footer>

      <FiltersSheet
        ref={sheetRef}
        filters={effective}
        onChange={setFilters}
        regions={regions}
        bands={bands}
        hasLarge={hasLarge}
        hasPromo={hasPromo}
        resultCount={resultCount}
        onClose={() => sheetRef.current?.close()}
      />
    </div>
  );
}
