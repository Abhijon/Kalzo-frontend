import { resolveArtistArtwork } from "./artistArtwork";

interface DecorativeArtistArtworkProps {
  artForm: string;
  speciality?: string;
}

/**
 * Engraving in the card's upper-right corner. Purely decorative: the art form and
 * speciality are already written on the card, so it stays hidden from screen readers.
 *
 * The movement lives inside each SVG. Browsers do not pass prefers-reduced-motion into
 * an <img>, so that preference is honoured here by asking for the file's #still view.
 */
export function DecorativeArtistArtwork({ artForm, speciality }: DecorativeArtistArtworkProps) {
  const { src, match } = resolveArtistArtwork(artForm, speciality);
  return (
    <span className="kartist-artwork" aria-hidden="true" data-artwork-match={match}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={`${src}#still`} />
        <img src={src} alt="" width={560} height={216} loading="lazy" decoding="async" />
      </picture>
    </span>
  );
}
