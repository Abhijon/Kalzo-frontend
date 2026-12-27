import { describe, expect, it } from "vitest";
import { ART_FORM_ARTWORK, FALLBACK_ARTWORK, resolveArtistArtwork } from "./artistArtwork";

/** The live catalogue from GET /art-forms. */
const CATALOGUE: Record<string, string[]> = {
  Musicians: [
    "Classical vocalist",
    "Ghazal singer",
    "Sufi singer",
    "Guitarist",
    "Tabla player",
    "Flautist",
    "Sitar player",
    "Keyboard player",
    "Band",
  ],
  "Folk singers": ["Rajasthani folk", "Punjabi folk", "Baul", "Lavani", "Bhajan / devotional"],
  Dancers: ["Kathak", "Bharatanatyam", "Odissi", "Bollywood", "Contemporary", "Folk dance"],
  DJs: ["Wedding DJ", "Club DJ", "Bollywood DJ"],
  "Band baja": ["Brass band", "Dhol", "Shehnai"],
  Poets: ["Shayari", "Spoken word", "Kavi sammelan"],
  Comedians: ["Stand-up", "Mimicry", "Improv"],
  Magicians: ["Stage magic", "Close-up magic", "Kids' magic"],
  "Special acts": ["Fire act", "Puppetry", "Acrobatics"],
  "Mehendi artists": ["Bridal mehendi", "Arabic mehendi"],
  Anchors: ["Wedding anchor", "Corporate host"],
  Artists: ["Live painter", "Caricaturist", "Sketch artist"],
  Caterers: [
    "Wedding catering",
    "Live food counters",
    "Regional & festive cuisine",
    "Cocktail & canapés",
  ],
};

describe("artist artwork", () => {
  it("gives every art form its own artwork", () => {
    expect(Object.keys(ART_FORM_ARTWORK).sort()).toEqual(Object.keys(CATALOGUE).sort());
    const defaults = Object.values(ART_FORM_ARTWORK).map((a) => a.default);
    expect(new Set(defaults).size).toBe(13);
    expect(defaults).not.toContain(FALLBACK_ARTWORK);
  });

  it.each(Object.entries(CATALOGUE))("resolves %s and all its specialities", (artForm, names) => {
    const artwork = ART_FORM_ARTWORK[artForm]!;
    expect(resolveArtistArtwork(artForm).src).toBe(artwork.default);
    for (const name of names) {
      const own = artwork.specialities?.[name];
      expect(resolveArtistArtwork(artForm, name)).toEqual(
        own ? { src: own, match: "speciality" } : { src: artwork.default, match: "art-form" },
      );
    }
  });

  it("only maps specialities that exist in the catalogue", () => {
    for (const [artForm, artwork] of Object.entries(ART_FORM_ARTWORK))
      for (const name of Object.keys(artwork.specialities ?? {}))
        expect(CATALOGUE[artForm]).toContain(name);
  });

  it("ignores case and spacing", () => {
    expect(resolveArtistArtwork(" musicians ", "SITAR  player").match).toBe("speciality");
  });

  it("does not match a speciality from another art form", () => {
    expect(resolveArtistArtwork("Poets", "Guitarist").match).toBe("art-form");
  });

  it.each([undefined, null, "", "Models", "constructor", "__proto__", "../../evil.svg"])(
    "falls back for unknown art form %s",
    (value) => {
      expect(resolveArtistArtwork(value, "Guitarist")).toEqual({
        src: FALLBACK_ARTWORK,
        match: "fallback",
      });
    },
  );
});
