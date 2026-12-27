/**
 * Decorative engraving for each art form (and, where useful, speciality).
 *
 * This is the only place that decides which artwork a card shows. Artist data is
 * used purely as a lookup key into these explicit maps, never to build a URL.
 * To add a speciality: put an SVG in assets/royal-vintage/artwork (560x216,
 * subject in the right-hand 250px) and add one line below.
 */
import anchors from "@/assets/royal-vintage/artwork/anchors.svg";
import artists from "@/assets/royal-vintage/artwork/artists.svg";
import bandBaja from "@/assets/royal-vintage/artwork/band-baja.svg";
import bandBajaBrass from "@/assets/royal-vintage/artwork/band-baja-brass.svg";
import bandBajaDhol from "@/assets/royal-vintage/artwork/band-baja-dhol.svg";
import bandBajaShehnai from "@/assets/royal-vintage/artwork/band-baja-shehnai.svg";
import caterers from "@/assets/royal-vintage/artwork/caterers.svg";
import caterersCocktail from "@/assets/royal-vintage/artwork/caterers-cocktail.svg";
import comedians from "@/assets/royal-vintage/artwork/comedians.svg";
import dancers from "@/assets/royal-vintage/artwork/dancers.svg";
import dancersBharatanatyam from "@/assets/royal-vintage/artwork/dancers-bharatanatyam.svg";
import dancersContemporary from "@/assets/royal-vintage/artwork/dancers-contemporary.svg";
import dancersKathak from "@/assets/royal-vintage/artwork/dancers-kathak.svg";
import djs from "@/assets/royal-vintage/artwork/djs.svg";
import djsClub from "@/assets/royal-vintage/artwork/djs-club.svg";
import djsWedding from "@/assets/royal-vintage/artwork/djs-wedding.svg";
import folkSingers from "@/assets/royal-vintage/artwork/folk-singers.svg";
import folkSingersEktara from "@/assets/royal-vintage/artwork/folk-singers-ektara.svg";
import heritage from "@/assets/royal-vintage/artwork/heritage.svg";
import magicians from "@/assets/royal-vintage/artwork/magicians.svg";
import mehendiArtists from "@/assets/royal-vintage/artwork/mehendi-artists.svg";
import musicians from "@/assets/royal-vintage/artwork/musicians.svg";
import musiciansFlute from "@/assets/royal-vintage/artwork/musicians-flute.svg";
import musiciansGuitar from "@/assets/royal-vintage/artwork/musicians-guitar.svg";
import musiciansKeyboard from "@/assets/royal-vintage/artwork/musicians-keyboard.svg";
import musiciansSitar from "@/assets/royal-vintage/artwork/musicians-sitar.svg";
import musiciansTabla from "@/assets/royal-vintage/artwork/musicians-tabla.svg";
import musiciansVocal from "@/assets/royal-vintage/artwork/musicians-vocal.svg";
import poets from "@/assets/royal-vintage/artwork/poets.svg";
import specialActs from "@/assets/royal-vintage/artwork/special-acts.svg";
import specialActsAcrobatics from "@/assets/royal-vintage/artwork/special-acts-acrobatics.svg";
import specialActsFire from "@/assets/royal-vintage/artwork/special-acts-fire.svg";
import specialActsPuppetry from "@/assets/royal-vintage/artwork/special-acts-puppetry.svg";

export type ArtworkMatch = "speciality" | "art-form" | "fallback";

interface ArtFormArtwork {
  /** Shown for the art form and for any speciality without its own artwork. */
  default: string;
  specialities?: Record<string, string>;
}

/** Keys are the names returned by GET /art-forms; matching ignores case and spacing. */
export const ART_FORM_ARTWORK: Record<string, ArtFormArtwork> = {
  Musicians: {
    default: musicians,
    specialities: {
      "Classical vocalist": musiciansVocal,
      "Ghazal singer": musiciansVocal,
      "Sufi singer": musiciansVocal,
      Guitarist: musiciansGuitar,
      "Tabla player": musiciansTabla,
      Flautist: musiciansFlute,
      "Sitar player": musiciansSitar,
      "Keyboard player": musiciansKeyboard,
    },
  },
  "Folk singers": {
    default: folkSingers,
    specialities: {
      "Punjabi folk": bandBajaDhol,
      Baul: folkSingersEktara,
    },
  },
  Dancers: {
    default: dancers,
    specialities: {
      Kathak: dancersKathak,
      Bharatanatyam: dancersBharatanatyam,
      Bollywood: dancersContemporary,
      Contemporary: dancersContemporary,
    },
  },
  DJs: {
    default: djs,
    specialities: {
      "Wedding DJ": djsWedding,
      "Club DJ": djsClub,
    },
  },
  "Band baja": {
    default: bandBaja,
    specialities: {
      "Brass band": bandBajaBrass,
      Dhol: bandBajaDhol,
      Shehnai: bandBajaShehnai,
    },
  },
  Poets: { default: poets },
  Comedians: { default: comedians },
  Magicians: { default: magicians },
  "Special acts": {
    default: specialActs,
    specialities: {
      "Fire act": specialActsFire,
      Puppetry: specialActsPuppetry,
      Acrobatics: specialActsAcrobatics,
    },
  },
  "Mehendi artists": { default: mehendiArtists },
  Anchors: { default: anchors },
  Artists: { default: artists },
  Caterers: {
    default: caterers,
    specialities: {
      "Cocktail & canapés": caterersCocktail,
    },
  },
};

/** Neutral mandala and diya for art forms that have no artwork yet. */
export const FALLBACK_ARTWORK = heritage;

const normalise = (value: string | null | undefined) =>
  (value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

// Maps (not plain objects) so values such as "constructor" can never match.
const LOOKUP = new Map(
  Object.entries(ART_FORM_ARTWORK).map(([artForm, artwork]) => [
    normalise(artForm),
    {
      default: artwork.default,
      specialities: new Map(
        Object.entries(artwork.specialities ?? {}).map(([name, src]) => [normalise(name), src]),
      ),
    },
  ]),
);

/** Speciality artwork, else the art form's artwork, else the neutral fallback. */
export function resolveArtistArtwork(
  artForm: string | null | undefined,
  speciality?: string | null,
): { src: string; match: ArtworkMatch } {
  const form = LOOKUP.get(normalise(artForm));
  if (!form) return { src: FALLBACK_ARTWORK, match: "fallback" };
  const special = form.specialities.get(normalise(speciality));
  return special ? { src: special, match: "speciality" } : { src: form.default, match: "art-form" };
}
