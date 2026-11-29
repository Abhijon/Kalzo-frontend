import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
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

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M3 37V10Q3 3 10 3H37"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8 32V14Q8 8 14 8H32"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M14 8Q16 4 20 5Q18 8 14 8Z"
        fill="currentColor"
        opacity="0.85"
      />
      <circle cx="14" cy="14" r="2.4" fill="currentColor" />
      <circle cx="14" cy="14" r="1" fill="var(--ks-paper, #f7ecd0)" />
    </svg>
  );
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16">
      <path
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.75}
        d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="13" height="13">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7h16M9 7V5h6v2M8 7l1 12h6l1-12"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"
      />
      <circle cx="12" cy="10" r="2.5" fill="currentColor" />
    </svg>
  );
}

function WaitingMark() {
  return (
    <svg className="ksalon-waiting" viewBox="0 0 92 78" aria-hidden="true" fill="none">
      <path
        d="M18 74V34Q18 10 46 10Q74 10 74 34V74"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M46 28c-8-10-22-3-16 9 4 8 16 15 16 15s12-7 16-15c6-12-8-19-16-9z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M46 12v7M28 18l4 6M64 18l-4 6M18 32l6 3M74 32l-6 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CardShell({
  children,
  empty = false,
}: {
  children: ReactNode;
  empty?: boolean;
}) {
  return (
    <li className={`ksalon-card${empty ? " ksalon-card--empty" : ""}`}>
      <span className="ksalon-knob" aria-hidden="true" />
      <div className="ksalon-frame">
        <div className="ksalon-mat">
          <CornerOrnament className="ksalon-orn ksalon-orn--tl" />
          <CornerOrnament className="ksalon-orn ksalon-orn--tr" />
          <CornerOrnament className="ksalon-orn ksalon-orn--bl" />
          <CornerOrnament className="ksalon-orn ksalon-orn--br" />
          {children}
        </div>
      </div>
    </li>
  );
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
  const [toast, setToast] = useState<string | null>(null);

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

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleRemove = async (artistId: string, name: string) => {
    try {
      const updated = items.filter((f) => f.artist_id !== artistId);
      setItems(updated);
      setCachedFavorites(updated);
      setToast(`${name} removed from favourites`);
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

  const countLabel = loading
    ? "Gathering your collection…"
    : items.length
      ? `${items.length} saved artist${items.length > 1 ? "s" : ""}`
      : "No saved artists yet";

  return (
    <section className="ksalon">
      <header className="ksalon-head">
        <p className="ksalon-kicker">Private collection</p>
        <h1 className="ksalon-title">My Favourite Artists</h1>
        <p className="ksalon-sub" aria-live="polite">
          {countLabel}
        </p>
      </header>

      {loading ? (
        <div className="ksalon-loading" role="status">
          <span className="ksalon-knob" aria-hidden="true" />
          <p>Hanging your plaques…</p>
        </div>
      ) : (
        <ul className="ksalon-wall">
          {items.map((f) => {
            const name = f.stage_name ?? "Kalzo artist";
            return (
              <CardShell key={f.artist_id}>
                <button
                  type="button"
                  className="ksalon-heart"
                  aria-label={`Remove ${name} from favourites`}
                  onClick={() => void handleRemove(f.artist_id, name)}
                >
                  <HeartIcon filled />
                  <span className="ksalon-tip">
                    <TrashIcon />
                    <span className="ksalon-tip-text">Remove from Favourites</span>
                  </span>
                </button>

                <div className="ksalon-avatar">
                  {f.photo_url && !brokenImages[f.artist_id] ? (
                    <img
                      src={f.photo_url}
                      alt=""
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [f.artist_id]: true }))
                      }
                    />
                  ) : (
                    <span className="ksalon-avatar-fallback">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>

                <p className="ksalon-cat">{f.discipline || "Artist"}</p>
                <h2 className="ksalon-name">{name}</h2>
                <p className="ksalon-city">
                  <PinIcon />
                  {f.base_city || "Pan-India"}
                </p>
                <p className="ksalon-price">
                  From <b>₹{Number(f.rate_inr || 0).toLocaleString("en-IN")}</b>{" "}
                  <small>/HR</small>
                </p>

                <Link
                  to="/"
                  search={{ artist: f.artist_id, from: "favorites" }}
                  className="ksalon-btn"
                >
                  View Artist
                </Link>
              </CardShell>
            );
          })}

          <CardShell empty>
            <WaitingMark />
            <h2 className="ksalon-empty-title">Your collection is waiting</h2>
            <span className="ksalon-rule" aria-hidden="true" />
            <p className="ksalon-empty-copy">Discover artists to add to your collection.</p>
            <Link to="/" hash="finder" className="ksalon-btn">
              Explore Artists
            </Link>
          </CardShell>
        </ul>
      )}

      <div className={`ksalon-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </section>
  );
}
