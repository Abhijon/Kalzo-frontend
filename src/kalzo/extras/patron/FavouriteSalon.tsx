import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Heart, Mic, Music, Drum, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, favoritesListFrom } from "@/lib/api";

export type Favourite = {
  artist_id: string;
  list?: string;
  stage_name: string | null;
  discipline: string;
  base_city: string | null;
  rate_inr: number | null;
  photo_url?: string;
};

const icon = (d: string) =>
  /sing|vocal|ghazal|sufi/i.test(d)
    ? Mic
    : /danc/i.test(d)
      ? Sparkles
      : /drum|tabla|percuss/i.test(d)
        ? Drum
        : Music;

let memoryFavoritesCache: Favourite[] | null = null;

export function getCachedFavorites(): Favourite[] | null {
  if (memoryFavoritesCache && memoryFavoritesCache.length > 0) {
    return memoryFavoritesCache;
  }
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
    } catch {}
  }
  return null;
}

export function setCachedFavorites(favs: Favourite[]): void {
  memoryFavoritesCache = favs;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem("kalzo_favorites_cache_v1", JSON.stringify(favs));
    } catch {}
  }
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
    const cached = getCachedFavorites();
    return !cached;
  });
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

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
        if (!getCachedFavorites()) {
          setLoading(true);
        }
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
      if (!custom.detail) return;
      const { id, isAdded } = custom.detail;
      if (!isAdded) {
        setItems((prev) => {
          const updated = prev.filter((f) => f.artist_id !== id);
          setCachedFavorites(updated);
          return updated;
        });
      }
    };
    window.addEventListener("kalzo:favorite-toggled", handleFavToggled);
    return () => window.removeEventListener("kalzo:favorite-toggled", handleFavToggled);
  }, []);

  const handleRemove = async (artistId: string) => {
    try {
      const updated = items.filter((f) => f.artist_id !== artistId);
      setItems(updated);
      setCachedFavorites(updated);
      onRemove?.(artistId);

      // Remove from localStorage
      if (typeof window !== "undefined") {
        try {
          const stored = JSON.parse(window.localStorage.getItem("kalzo-saved") || "{}");
          delete stored[artistId];
          window.localStorage.setItem("kalzo-saved", JSON.stringify(stored));
          window.dispatchEvent(
            new CustomEvent("kalzo:favorite-toggled", { detail: { id: artistId, isAdded: false } }),
          );
        } catch {}
      }

      await api.favorites.remove(artistId);
    } catch (err) {
      console.error("Failed to remove favorite", err);
    }
  };

  const categories = ["All", ...Array.from(new Set(items.map((f) => f.discipline || "Other")))];
  const [cat, setCat] = useState("All");
  const filteredList = items.filter((f) => cat === "All" || (f.discipline || "Other") === cat);

  return (
    <section className="kf-salon">
      {/* Grand Dossier Marquee Header */}
      <div className="kf-salon-marquee">
        <div className="kf-marquee-kicker">
          <span>❦</span> THE HOUSE OF KALZO · PRIVATE SALON <span>❦</span>
        </div>
        <h2 className="kf-marquee-title">Your Curated Kalakars</h2>
        <p className="kf-marquee-sub">
          A personal diary of master performers, musicians, and dancers, preserved for your intimate mehfils and grand celebrations.
        </p>
        <div className="kf-marquee-stat-pill">
          <Heart size={14} className="fill-[#9C3A22] text-[#9C3A22]" />
          <span>{items.length} {items.length === 1 ? "ARTIST PRESERVED" : "ARTISTS PRESERVED"}</span>
          {categories.length > 2 && (
            <>
              <span className="opacity-40">·</span>
              <span>{categories.length - 1} DISCIPLINES</span>
            </>
          )}
        </div>
      </div>

      {items.length > 0 && categories.length > 2 && (
        <nav className="kf-cats" aria-label="Filter by discipline">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className={`kf-cat-pill ${cat === c ? "on" : ""}`}
              onClick={() => setCat(c)}
            >
              {c} ({c === "All" ? items.length : items.filter((f) => (f.discipline || "Other") === c).length})
            </button>
          ))}
        </nav>
      )}

      {loading ? (
        <div className="kf-empty-wrap">
          <div className="kf-empty-icon animate-pulse">
            <Heart size={26} className="text-[#2A1D18]" />
          </div>
          <h3 className="kf-empty-title">Gathering your private diary…</h3>
          <p className="kf-empty-desc">Connecting with the House of Kalzo archives.</p>
        </div>
      ) : filteredList.length ? (
        <div className="kf-grid">
          {filteredList.map((f, i) => {
            const I = icon(f.discipline);
            return (
              <article
                className="kf-card-v2"
                key={f.artist_id}
                style={{ animationDelay: `${i * 90}ms` }}
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.location.href = `/?artist=${encodeURIComponent(f.artist_id)}&from=favorites`;
                  }
                }}
              >
                {/* Vintage Corner Cuts */}
                <span className="kf-corner kf-tl" aria-hidden="true" />
                <span className="kf-corner kf-tr" aria-hidden="true" />
                <span className="kf-corner kf-bl" aria-hidden="true" />
                <span className="kf-corner kf-br" aria-hidden="true" />

                {/* Top Badge Strip */}
                <div className="kf-card-header">
                  <span className="kf-discipline-badge">
                    <I size={13} className="text-[#8A6D3B]" />
                    {f.discipline}
                  </span>
                  <span className="kf-saved-badge">
                    <Heart size={12} className="fill-[#9C3A22] text-[#9C3A22]" />
                    SAVED
                  </span>
                </div>

                {/* Main Identity: Generous Cameo Portrait + Name & Meta */}
                <div className="kf-card-body">
                  <div className="kf-portrait-frame">
                    {f.photo_url && !brokenImages[f.artist_id] ? (
                      <img
                        src={f.photo_url}
                        alt={f.stage_name ?? "Artist"}
                        className="kf-portrait-img"
                        onError={() => {
                          setBrokenImages((prev) => ({ ...prev, [f.artist_id]: true }));
                        }}
                      />
                    ) : (
                      <div className="kf-portrait-fallback">
                        <I size={32} />
                      </div>
                    )}
                  </div>
                  <div className="kf-identity-info">
                    <h3 className="kf-artist-name">{f.stage_name ?? "Kalzo Artist"}</h3>
                    <p className="kf-artist-origin">
                      <span className="kf-dot-gold" />
                      {f.base_city || "Pan-India"}
                    </p>
                    <div className="kf-verified-seal">
                      <span>✓ Verified Kalakar</span>
                    </div>
                  </div>
                </div>

                {/* Delicate Vintage Divider */}
                <div className="kf-filigree-divider" aria-hidden="true">
                  <span className="kf-line" />
                  <span className="kf-gem">❦</span>
                  <span className="kf-line" />
                </div>

                {/* Pricing Plaque */}
                <div className="kf-rate-strip">
                  <span className="kf-rate-label">COMMENCING RATE</span>
                  <span className="kf-rate-val">
                    ₹{Number(f.rate_inr || 3000).toLocaleString("en-IN")}
                    <small> / hour</small>
                  </span>
                </div>

                {/* Action CTAs */}
                <div className="kf-card-actions" onClick={(e) => e.stopPropagation()}>
                  <Link
                    to="/"
                    search={{ artist: f.artist_id, from: "favorites" }}
                    onClick={(e) => e.stopPropagation()}
                    className="kf-btn-invite"
                  >
                    VIEW PROFILE ROOM →
                  </Link>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemove(f.artist_id);
                    }}
                    className="kf-btn-remove"
                  >
                    <Trash2 size={12} /> Remove from saved
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="kf-empty-wrap">
          <div className="kf-empty-icon" aria-hidden="true">
            <Heart size={28} className="fill-[#9C3A22] text-[#9C3A22]" />
          </div>
          <h3 className="kf-empty-title">Your private salon awaits</h3>
          <p className="kf-empty-desc">
            Save verified artists from their profile rooms or finder posters to compare and line them up for your forthcoming mehfils.
          </p>
          <Link
            to="/"
            className="kf-btn-invite inline-block mt-3 px-8 py-3 text-center"
            style={{ width: "auto" }}
          >
            DISCOVER LIVE KALAKARS →
          </Link>
        </div>
      )}
    </section>
  );
}
