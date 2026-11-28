import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { openProfileAuth } from "@/kalzo/extras/ProfileEntry";
import { kalzoHead } from "@/lib/routeHead";

export const Route = createFileRoute("/profile")({
  staticData: { sitemap: false },
  validateSearch: (
    s: Record<string, unknown>,
  ): { mode?: "create" | "login"; audience?: "artist" | "patron" } => ({
    mode: s["mode"] === "login" ? "login" : "create",
    audience: s["audience"] === "artist" ? "artist" : s["audience"] === "patron" ? "patron" : undefined,
  }),
  head: () => kalzoHead("Your profile", "Sign up or log in to your Kalzo artist or client account.", true),
  component: Profile,
});

/** Deep links land on home so the gate overlays the vintage UI, then go to the panel after auth. */
function Profile() {
  const { mode, audience } = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const resolve = async () => {
      const { data, error: authError } = await api.auth.getUser();
      if (!active) return;
      if (authError) throw authError;
      if (data?.user) {
        const role = (data.user.role as string | undefined)?.toUpperCase();
        const dest = role === "ARTIST" ? "/artist/profile" : "/account";
        await navigate({ to: dest, replace: true });
        return;
      }
      await navigate({ to: "/", replace: true });
      openProfileAuth({ mode: mode ?? "create", audience });
    };
    void resolve().catch((e) => {
      if (active) setError(e instanceof Error ? e.message : "Could not open sign-in.");
    });
    return () => {
      active = false;
    };
  }, [audience, mode, navigate]);

  return (
    <main className="kl-account">
      <div className="kl-inner">
        <h1>Your Kalzo profile</h1>
        {error ? <p role="alert">{error}</p> : <p>Opening your account…</p>}
      </div>
    </main>
  );
}
