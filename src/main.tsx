import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Studio } from "./Studio";
import { Bio } from "./Bio";
import { api } from "./api";
import type { Profile } from "./profile";
import "./styles.css";

function PublicProfile({ handle }: { handle: string }) {
  const [profile, setProfile] = useState<Profile | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api<{ profile: Profile }>("profiles/" + encodeURIComponent(handle))
      .then((data) => {
        if (live) {
          setProfile(data.profile);
          document.title = (data.profile.name || handle) + " · larped";
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [handle]);
  if (profile) return <Bio handle={handle} profile={profile} />;
  return (
    <main className="waiting">
      <a className="wordmark" href="/">
        larped<span>.</span>
      </a>
      <p role="status">{error || "Ładowanie profilu…"}</p>
      {error && <a href="/dashboard">Otwórz studio</a>}
    </main>
  );
}
const route = location.pathname.split("/").filter(Boolean).join("/");
createRoot(document.getElementById("root")!).render(
  ["dashboard", "register", "login", "studio", "admin"].includes(route) ? (
    <Studio />
  ) : (
    <PublicProfile handle={route || "cvx"} />
  ),
);
