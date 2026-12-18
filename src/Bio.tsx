import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  Eye,
  Link2,
  Music2,
  Radio,
  Video,
  Camera,
  MessageCircle,
  Code2,
} from "lucide-react";
import { Player } from "./Player";
import { safeUrl, type Profile } from "./profile";
import { useViews } from "./useViews";

function linkIcon(label: string) {
  if (/discord|telegram|reddit/i.test(label)) return <MessageCircle />;
  if (/spotify|soundcloud|bandcamp/i.test(label)) return <Music2 />;
  if (/youtube|twitch|tiktok/i.test(label)) return <Video />;
  if (/instagram|pinterest/i.test(label)) return <Camera />;
  if (/github|gitlab/i.test(label)) return <Code2 />;
  return <Link2 />;
}
export function Bio({
  profile: p,
  handle,
  preview = false,
}: {
  profile: Profile;
  handle: string;
  preview?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const views = useViews(handle, preview);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      if (mq.matches) el.pause();
      else void el.play().catch(() => {});
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [p.background, p.backdrop]);
  const bg = safeUrl(p.background, true) ? p.background : undefined;
  const name = p.name || handle || "Twój profil";
  return (
    <div
      className={[
        "bio",
        preview ? "mini" : "public",
        "bg-" + p.backdrop,
        ...p.effects.map((f) => "fx-" + f),
      ].join(" ")}
      style={{ "--accent": p.accent } as CSSProperties}
    >
      {bg && p.backdrop === "video" && (
        <video
          className="scenery"
          ref={video}
          src={bg}
          muted
          loop
          playsInline
          aria-hidden="true"
        />
      )}
      {bg && p.backdrop === "image" && (
        <img className="scenery" src={bg} alt="" />
      )}
      <div className="texture" aria-hidden="true" />
      <div className="stars" aria-hidden="true" />
      {!preview && (
        <nav className="public-nav">
          <a className="wordmark" href="/">
            larped<span>.</span>
          </a>
          <a href="/dashboard">
            Studio <ArrowUpRight size={15} />
          </a>
        </nav>
      )}
      <article className="bio-card">
        <div className="cover">
          {p.banner && safeUrl(p.banner, true) && <img src={p.banner} alt="" />}
          <span className="cover-line" />
        </div>
        <div className="bio-inner">
          <div className="avatar">
            {p.avatar && safeUrl(p.avatar, true) ? (
              <img src={p.avatar} alt="" />
            ) : (
              <span>{Array.from(name)[0]?.toUpperCase()}</span>
            )}
          </div>
          <div className="identity">
            <h1>{name}</h1>
            {handle === "cvx" && (
              <span title="Właściciel · UID 0001">
                <BadgeCheck size={20} />
              </span>
            )}
          </div>
          <div className="bio-meta">
            <span>@{handle || "nick"}</span>
            {handle === "cvx" && (
              <button
                className="uid"
                title="Kopiuj UID"
                onClick={() => {
                  void navigator.clipboard
                    .writeText("0001")
                    .then(() => setCopied(true))
                    .catch(() => setCopied(false));
                }}
              >
                {copied ? "Skopiowano" : "UID 0001"}
              </button>
            )}
            {views && (
              <span
                title={
                  views.ownerBonus
                    ? "Licznik obejmuje bonus właściciela (+200)."
                    : "Wyświetlenia"
                }
              >
                <Eye size={13} />
                {views.views.toLocaleString("pl-PL")}
              </span>
            )}
          </div>
          {p.bio && <p className="description">{p.bio}</p>}
          {p.links.length > 0 && (
            <div className="social-list">
              {p.links
                .filter((link) => safeUrl(link.url))
                .map((link, i) => (
                  <a
                    key={i}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer ugc"
                  >
                    {linkIcon(link.label)}
                    <b>{link.label}</b>
                    <ArrowUpRight size={15} />
                  </a>
                ))}
            </div>
          )}
          {p.audio && safeUrl(p.audio, true) && (
            <Player key={p.audio} profile={p} />
          )}
          {p.text && <div className="extra-text">{p.text}</div>}
        </div>
      </article>
      <div className="signature">
        <Radio size={13} /> larped.
      </div>
    </div>
  );
}
