export const effectNames = {
  grain: "Ziarno",
  scan: "Linie CRT",
  halo: "Poświata",
  stars: "Gwiazdy",
  vignette: "Winieta",
  shimmer: "Połysk nicku",
  float: "Pływający avatar",
  orbit: "Orbita",
};
export type Effect = keyof typeof effectNames;
export type Profile = {
  name: string;
  bio: string;
  text: string;
  avatar: string;
  banner: string;
  backdrop: "ink" | "stone" | "forest" | "dusk" | "image" | "video";
  background: string;
  accent: string;
  effects: Effect[];
  links: { label: string; url: string }[];
  audio: string;
  track: string;
  artist: string;
  lyrics: string;
};
export const defaultTrack = "/media/night-blooming-jasmine.mp3";
export const emptyProfile: Profile = {
  name: "",
  bio: "",
  text: "",
  avatar: "",
  banner: "",
  backdrop: "ink",
  background: "",
  accent: "#bfd8bc",
  effects: ["grain"],
  links: [],
  audio: "",
  track: "",
  artist: "",
  lyrics: "",
};
export const cvxProfile: Profile = {
  ...emptyProfile,
  name: "cvx",
  avatar: "/media/cvx-avatar.webp",
  banner: "/media/cvx-banner.webp",
  backdrop: "video",
  background: "/media/ambient.mp4",
  accent: "#a9c8ec",
  effects: ["grain", "halo"],
  links: [{ label: "Discord", url: "https://discord.com/app" }],
  audio: defaultTrack,
  track: "Night, Blooming Jasmine",
};
export const reserved = new Set([
  "api",
  "admin",
  "dashboard",
  "register",
  "login",
  "media",
  "fonts",
  "callback",
  "assets",
  "studio",
  "cvx",
  "privacy",
  "favicon",
]);
export const validHandle = (value: string) =>
  typeof value === "string" && /^[a-z0-9][a-z0-9_-]{1,23}$/.test(value);
export function safeUrl(value: string, media = false) {
  if (
    media &&
    [
      defaultTrack,
      "/media/cvx-avatar.webp",
      "/media/cvx-banner.webp",
      "/media/ambient.mp4",
    ].includes(value)
  )
    return true;
  try {
    const url = new URL(value);
    return (
      value.startsWith("https://") &&
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export function validateProfile(data: Profile): string {
  if (!data || typeof data !== "object") return "Brak danych profilu.";
  const limits = {
    name: 64,
    bio: 240,
    text: 2000,
    track: 100,
    artist: 100,
    lyrics: 10000,
  };
  for (const [key, max] of Object.entries(limits)) {
    const value = data[key as keyof typeof limits];
    if (typeof value !== "string" || value.length > max)
      return "Sprawdź długość tekstu.";
  }
  for (const key of ["background", "avatar", "banner", "audio"] as const) {
    const value = data[key];
    if (
      typeof value !== "string" ||
      value.length > 2048 ||
      (value && !safeUrl(value, true))
    )
      return "Podaj bezpośredni adres HTTPS do pliku.";
  }
  if (
    !["ink", "stone", "forest", "dusk", "image", "video"].includes(
      data.backdrop,
    ) ||
    typeof data.accent !== "string" ||
    !/^#[a-f0-9]{6}$/i.test(data.accent)
  )
    return "Sprawdź ustawienia wyglądu.";
  if (["image", "video"].includes(data.backdrop) && !data.background)
    return "Dodaj adres tła.";
  if (
    !Array.isArray(data.effects) ||
    data.effects.length > 8 ||
    data.effects.some(
      (key) => typeof key !== "string" || !Object.hasOwn(effectNames, key),
    )
  )
    return "Nieznany efekt.";
  if (
    !Array.isArray(data.links) ||
    data.links.length > 24 ||
    data.links.some(
      (link) =>
        !link ||
        typeof link.label !== "string" ||
        !link.label.trim() ||
        link.label.length > 60 ||
        typeof link.url !== "string" ||
        link.url.length > 2048 ||
        !safeUrl(link.url),
    )
  )
    return "Każdy link wymaga nazwy i adresu HTTPS (do 24 linków).";
  return "";
}
