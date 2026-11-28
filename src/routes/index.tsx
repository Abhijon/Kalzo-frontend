import { createFileRoute } from "@tanstack/react-router";
import { Kalzo } from "@/kalzo/Kalzo";
import { SiteFooter } from "@/kalzo/extras/SiteFooter";
import { publicArtists } from "@/lib/artists.functions";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  validateSearch: (
    s: Record<string, unknown>,
  ): { artist?: string; screen?: string; book?: string; from?: string } => ({
    artist: typeof s["artist"] === "string" ? s["artist"] : undefined,
    screen: typeof s["screen"] === "string" ? s["screen"] : undefined,
    book: typeof s["book"] === "string" ? s["book"] : undefined,
    from: typeof s["from"] === "string" ? s["from"] : undefined,
  }),
  loader: async () => {
    try {
      const artists = await publicArtists();
      return { artists: Array.isArray(artists) ? artists : [] };
    } catch {
      return { artists: [] };
    }
  },
  head: () => ({
    meta: [
      { title: "Kalzo – the house of live arts" },
      { name: "description", content: "Find, watch and book live performers and artists near you with Kalzo." },
      { property: "og:title", content: "Kalzo – the house of live arts" },
      { property: "og:description", content: "Find, watch and book live performers and artists near you with Kalzo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { artists } = Route.useLoaderData();
  return (
    <>
      <Kalzo initialArtists={artists} />
      <SiteFooter />
    </>
  );
}
