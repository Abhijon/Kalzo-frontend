import { createFileRoute } from "@tanstack/react-router";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { FavouriteSalon } from "@/kalzo/extras/patron/FavouriteSalon";
import { kalzoHead } from "@/lib/routeHead";

export const Route = createFileRoute("/favorites")({
  staticData: { sitemap: false },
  head: () =>
    kalzoHead(
      "Your Favorites · House of Kalzo",
      "Your private collection of preserved Kalzo performers and artists.",
      true,
    ),
  component: FavoritesPage,
});

function FavoritesPage() {
  return (
    <AccountShell audience="patron" title="Your Curated Collection">
      <FavouriteSalon />
    </AccountShell>
  );
}
