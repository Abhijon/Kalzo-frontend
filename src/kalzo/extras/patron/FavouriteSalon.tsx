import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Heart, MapPin, Trash2 } from "lucide-react";
import { api, favoritesListFrom } from "@/lib/api";
import "./favourite-salon.css";

export type Favourite = {
  artist_id: string;
  list?: string;
  stage_name: string | null;
  discipline: string;
  base_city: string | null;
  rate_inr: number | null;
  photo_url?: string;
};

let memoryFavoritesCache: Favourite[] | null = null;

export function getCachedFavorites(): Favourite[] | null {
  if (memoryFavoritesCache && memoryFavoritesCache.length > 0) return memoryFavoritesCache;
  if (typeof window !== "undefined") {
    try {
      const stored = sessionStorage.getItem("kalzo_favorites_cache_v1");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          memoryFavoritesCache = parsed;
          return parsed;
        }
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function setCachedFavorites(favs: Favourite[]): void {
  memoryFavoritesCache = favs;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem("kalzo_favorites_cache_v1", JSON.stringify(favs));
    } catch {
      /* ignore */
    }
  }
}

function formatCount(n: number) {
  return String(n).padStart(2, "0");
}

export function FavouriteSalon({
  favorites: initialFavorites,
  onRemove,
}: {
  favorites?: Favourite[];
  onRemove?: (artistId: string) => void;
}) {
  const [items, setItems] = useState<Favourite[]>(() => {
    if (initialFavorites !== undefined) return initialFavorites;
    return getCachedFavorites() ?? [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (initialFavorites !== undefined) return false;
    return !getCachedFavorites();
  });
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [removeFor, setRemoveFor] = useState<string | null>(null);

  useEffect(() => {
    if (initialFavorites !== undefined) {
      setItems(initialFavorites);
      setLoading(false);
      setCachedFavorites(initialFavorites);
    }
  }, [initialFavorites]);

  useEffect(() => {
    if (initialFavorites !== undefined) return;
    let cancelled = false;
    async function fetchFavorites() {
      try {
        if (!getCachedFavorites()) setLoading(true);
        const res = await api.favorites.list();
        if (!cancelled && !res.error && res.data) {
          const list = favoritesListFrom(res.data);
          const mapped: Favourite[] = list.map((f) => ({
            artist_id: f.artist.id,
            list: "look",
            stage_name: f.artist.stage_name || f.artist.legal_name || "Kalzo artist",
            discipline: f.artist.discipline || "Performance",
            base_city: f.artist.base_city || f.artist.current_city || "",
            rate_inr: f.artist.rate_inr || 0,
            photo_url: f.artist.photo_url || f.artist.art_photo_url || "",
          }));
          setItems(mapped);
          setCachedFavorites(mapped);
        }
      } catch (e) {
        console.error("Failed to load favorites", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchFavorites();
    return () => {
      cancelled = true;
    };
  }, [initialFavorites]);

  useEffect(() => {
    const handleFavToggled = (e: Event) => {
      const custom = e as CustomEvent<{ id: string; isAdded: boolean }>;
      if (!custom.detail || custom.detail.isAdded) return;
      const id = custom.detail.id;
      setItems((prev) => {
        const updated = prev.filter((f) => f.artist_id !== id);
        setCachedFavorites(updated);
        return updated;
      });
    };
    window.addEventListener("kalzo:favorite-toggled", handleFavToggled);
    return () => window.removeEventListener("kalzo:favorite-toggled", handleFavToggled);
  }, []);

  const handleRemove = async (artistId: string) => {
    try {
      const updated = items.filter((f) => f.artist_id !== artistId);
      setItems(updated);
      setCachedFavorites(updated);
      setRemoveFor(null);
      onRemove?.(artistId);
      if (typeof window !== "undefined") {
        try {
          const stored = JSON.parse(window.localStorage.getItem("kalzo-saved") || "{}");
          delete stored[artistId];
          window.localStorage.setItem("kalzo-saved", JSON.stringify(stored));
          window.dispatchEvent(
            new CustomEvent("kalzo:favorite-toggled", { detail: { id: artistId, isAdded: false } }),
          );
        } catch {
          /* ignore */
        }
      }
      await api.favorites.remove(artistId);
    } catch (err) {
      console.error("Failed to remove favorite", err);
    }
  };

  const countText =
    items.length === 1
      ? `${formatCount(1)} SAVED ARTIST`
      : `${formatCount(items.length)} SAVED ARTISTS`;

  return (
    <section className="ksalon">
      <header className="ksalon-head">
        <Link to="/" className="ksalon-back">
          ← Back to Kalzo
        </Link>
        <div className="ksalon-count" aria-live="polite">
          <Heart size={12} aria-hidden="true" fill="currentColor" strokeWidth={1.5} />
          <span>{loading ? "LOADING…" : countText}</span>
        </div>
      </header>

      {loading ? (
        <div className="ksalon-empty-full" role="status">
          <p className="ksalon-empty-title">Hanging your plaques…</p>
          <p className="ksalon-empty-copy">Fetching artists from your private collection.</p>
        </div>
      ) : (
        <ul className="ksalon-wall">
          {items.map((f) => (
            <li key={f.artist_id} className="ksalon-plaque">
              <span className="ksalon-nail" aria-hidden="true" />

              {removeFor === f.artist_id ? (
                <div className="ksalon-tip" role="dialog" aria-label="Remove favourite">
                  <button
                    type="button"
                    className="ksalon-tip-remove"
                    onClick={() => void handleRemove(f.artist_id)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    Remove from Favourites
                  </button>
                  <button
                    type="button"
                    className="ksalon-tip-keep"
                    onClick={() => setRemoveFor(null)}
                  >
                    Keep
                  </button>
                </div>
              ) : null}

              <div className="ksalon-frame">
                <div className="ksalon-mat">
                  <span className="ksalon-corner ksalon-corner--tl" aria-hidden="true" />
                  <span className="ksalon-corner ksalon-corner--tr" aria-hidden="true" />
                  <span className="ksalon-corner ksalon-corner--bl" aria-hidden="true" />
                  <span className="ksalon-corner ksalon-corner--br" aria-hidden="true" />

                  <button
                    type="button"
                    className="ksalon-heart"
                    aria-label={`Remove ${f.stage_name ?? "artist"} from favourites`}
                    onClick={() =>
                      setRemoveFor((cur) => (cur === f.artist_id ? null : f.artist_id))
                    }
                  >
                    <Heart size={14} aria-hidden="true" fill="currentColor" strokeWidth={1.5} />
                  </button>

                  <div className="ksalon-cameo">
                    {f.photo_url && !brokenImages[f.artist_id] ? (
                      <img
                        src={f.photo_url}
                        alt=""
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [f.artist_id]: true }))
                        }
                      />
                    ) : (
                      <span>{(f.stage_name || "K").slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>

                  <p className="ksalon-craft">
                    <span className="ksalon-craft-rule" aria-hidden="true" />
                    <span className="ksalon-craft-label">{f.discipline || "Artist"}</span>
                    <span className="ksalon-craft-rule" aria-hidden="true" />
                  </p>

                  <h2 className="ksalon-name">{f.stage_name ?? "Kalzo artist"}</h2>

                  <p className="ksalon-place">
                    <MapPin size={12} aria-hidden="true" strokeWidth={2} />
                    {f.base_city || "Pan-India"}
                  </p>

                  <p className="ksalon-rate">
                    From ₹{Number(f.rate_inr || 0).toLocaleString("en-IN")}
                    <span> /hr</span>
                  </p>

                  <Link
                    to="/"
                    search={{ artist: f.artist_id, from: "favorites" }}
                    className="ksalon-open ksalon-open--full"
                  >
                    View artist
                  </Link>
                </div>
              </div>
            </li>
          ))}

          <li className="ksalon-plaque ksalon-plaque--slot">
            <span className="ksalon-nail" aria-hidden="true" />
            <div className="ksalon-frame ksalon-frame--slot">
              <div className="ksalon-mat ksalon-mat--slot">
                <span className="ksalon-corner ksalon-corner--tl" aria-hidden="true" />
                <span className="ksalon-corner ksalon-corner--tr" aria-hidden="true" />
                <span className="ksalon-corner ksalon-corner--bl" aria-hidden="true" />
                <span className="ksalon-corner ksalon-corner--br" aria-hidden="true" />

                <div className="ksalon-slot-arch" aria-hidden="true">
                  <span className="ksalon-rays" />
                  <Heart size={26} strokeWidth={1.5} />
                </div>
                <p className="ksalon-slot-title">Your collection is waiting</p>
                <p className="ksalon-slot-copy">Discover artists to add to your collection.</p>
                <Link to="/" className="ksalon-open ksalon-open--full">
                  Explore artists
                </Link>
              </div>
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}
