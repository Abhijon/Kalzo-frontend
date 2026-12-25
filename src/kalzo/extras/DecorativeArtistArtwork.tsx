import { resolveArtistArtwork } from "./artistArtwork";

interface DecorativeArtistArtworkProps {
  artForm: string;
  speciality?: string;
}

/**
 * Engraving in the card's upper-right corner. Purely decorative: the art form and
 * speciality are already written on the card, so it stays hidden from screen readers.
 */
export function DecorativeArtistArtwork({ artForm, speciality }: DecorativeArtistArtworkProps) {
  const { src, match } = resolveArtistArtwork(artForm, speciality);
  return (
    <span className="kartist-artwork" aria-hidden="true" data-artwork-match={match}>
      <img src={src} alt="" width={560} height={216} loading="lazy" decoding="async" />
    </span>
  );
}
