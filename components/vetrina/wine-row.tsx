"use client";

import { useId, useState } from "react";
import { BADGE_LABEL, formatEuro, type PublicWine } from "@/lib/listino";

/**
 * Jost disegna la Ÿ con la dieresi spostata a destra (difetto del font, presente anche nella
 * carta stampata): la si compone con una Y e una dieresi centrata. Lo screen reader legge il carattere vero.
 */
function Glyphs({ text }: { text: string }) {
  const parts = text.split(/([ÿŸ])/g);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        part === "ÿ" || part === "Ÿ" ? (
          <span key={i}>
            <span className="v-y" aria-hidden>
              {part === "ÿ" ? "y" : "Y"}
            </span>
            <span className="v-sr">{part}</span>
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** Le parti tra virgolette “…” vanno in corsivo, come nella carta stampata. */
function NameParts({ name }: { name: string }) {
  const parts = name.split(/(“[^”]*”)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("“") ? (
          <i key={i}>
            <Glyphs text={part} />
          </i>
        ) : (
          <Glyphs key={i} text={part} />
        ),
      )}
    </>
  );
}

export function WineRow({ wine }: { wine: PublicWine }) {
  const [open, setOpen] = useState(false);
  const descId = useId();
  const expandable = !!wine.description;

  const content = (
    <>
      <div className="v-main">
        <p className="v-producer">
          <Glyphs text={wine.producer} /> · <Glyphs text={wine.origin} />
        </p>
        <p className="v-name">
          <NameParts name={wine.name} />
          {wine.vintage != null && <span className="v-vintage">{wine.vintage}</span>}
          {wine.format && <span className="v-format">{wine.format}</span>}
          {expandable && (
            <span className="v-more" aria-hidden>
              +
            </span>
          )}
        </p>
        {wine.grapes.length > 0 && <p className="v-grapes">{wine.grapes.join(" · ")}</p>}
        {(wine.promoTitle || wine.badge) && (
          <div className="v-badges">
            {wine.promoTitle && (
              <span className="v-badge" data-kind="promo">
                {wine.promoTitle}
              </span>
            )}
            {wine.badge && (
              <span className="v-badge" data-kind={wine.badge === "LOW_STOCK" ? "low" : "out"}>
                {BADGE_LABEL[wine.badge]}
              </span>
            )}
          </div>
        )}
      </div>
      <p className="v-price">
        {wine.listPriceCents != null ? (
          <>
            <s className="v-price-old">
              <span className="v-sr">Prezzo di listino </span>
              {formatEuro(wine.listPriceCents)}
            </s>
            <span>
              <span className="v-sr">Prezzo in promozione </span>
              {formatEuro(wine.priceCents)}
            </span>
          </>
        ) : (
          formatEuro(wine.priceCents)
        )}
      </p>
    </>
  );

  return (
    <li className="v-item" data-soldout={wine.badge === "SOLD_OUT" || undefined}>
      {expandable ? (
        <button
          type="button"
          className="v-row"
          aria-expanded={open}
          aria-controls={descId}
          onClick={() => setOpen((o) => !o)}
        >
          {content}
        </button>
      ) : (
        <div className="v-row">{content}</div>
      )}
      {expandable && (
        <p id={descId} className="v-desc" hidden={!open}>
          {wine.description}
        </p>
      )}
    </li>
  );
}
