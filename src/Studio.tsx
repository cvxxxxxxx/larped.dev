import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronRight,
  CircleUserRound,
  Eye,
  Image,
  Link2,
  LogOut,
  Monitor,
  Plus,
  Radio,
  Shield,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { api } from "./api";
import { Bio } from "./Bio";
import { Login } from "./Login";
import {
  cvxProfile,
  defaultTrack,
  effectNames,
  emptyProfile,
  validHandle,
  validateProfile,
  type Effect,
  type Profile,
} from "./profile";

type RecordData = {
  handle: string;
  revision: number;
  profile: Profile;
  hidden: boolean;
};
type Me = { signedIn: boolean; admin?: boolean; record?: RecordData };
const tabs = [
  ["Profil", CircleUserRound],
  ["Linki", Link2],
  ["Wygląd", Image],
  ["Muzyka", AudioLines],
] as const;
const platforms =
  "Instagram TikTok Discord YouTube Spotify SoundCloud Twitch Telegram X Bluesky GitHub GitLab Reddit Pinterest LinkedIn Bandcamp Facebook Snapchat Threads Mastodon Steam Kick".split(
    " ",
  );
const presets = [
  ["ink", "Atrament"],
  ["stone", "Grafit"],
  ["forest", "Las"],
  ["dusk", "Zmierzch"],
] as const;
const guest: Profile = {
  ...emptyProfile,
  banner: cvxProfile.banner,
  audio: defaultTrack,
  track: cvxProfile.track,
};
type Draft = { profile: Profile; handle: string; revision: number | null };
function readDraft(key: string): Draft | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function Field({
  label,
  value,
  onChange,
  limit,
  large = false,
  hint = "",
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  limit?: number;
  large?: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  const props = {
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
    maxLength: limit,
    placeholder: hint,
    disabled,
  };
  return (
    <label className="field">
      <span>
        {label}
        {limit && (
          <small>
            {value.length}/{limit}
          </small>
        )}
      </span>
      {large ? <textarea {...props} rows={3} /> : <input {...props} />}
    </label>
  );
}
export function Studio() {
  const [me, setMe] = useState<Me | null>(null),
    [profile, setProfile] = useState<Profile>(guest),
    [handle, setHandle] = useState("");
  const [section, setSection] = useState("Profil"),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState(false),
    [previewOpen, setPreviewOpen] = useState(false),
    [dirty, setDirty] = useState(false);
  const [login, setLogin] = useState(
      ["/login", "/register"].includes(location.pathname.replace(/\/$/, "")),
    ),
    [target, setTarget] = useState(""),
    [retry, setRetry] = useState(0);
  const [storageKey, setStorageKey] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [customTrack, setCustomTrack] = useState(false);
  const load = useCallback(async () => {
    const user = await api<Me>("me");
    const key = "larped:draft:" + (user.record?.handle || "new");
    const saved = readDraft(key),
      record = user.record;
    const draft =
      saved && saved.revision === (record?.revision ?? null) ? saved : null;
    const data = draft?.profile || record?.profile || guest;
    setProfile(data);
    setHandle(draft?.handle || record?.handle || "");
    setMe(user);
    setStorageKey(key);
    setCustomTrack(!!data.audio && data.audio !== defaultTrack);
    setDirty(!!draft);
    setStatus(record?.hidden ? "Profil został ukryty." : "");
  }, []);
  useEffect(() => {
    void load().catch((e) => setStatus(e.message));
  }, [load, retry]);
  const loggedIn = useCallback(() => {
    setLogin(false);
    void load().catch((e) => setStatus(e.message));
  }, [load]);
  useEffect(() => {
    if (login) dialog.current?.showModal();
    else dialog.current?.close();
  }, [login]);
  useEffect(() => {
    if (!dirty || !storageKey) return;
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          profile,
          handle,
          revision: me?.record?.revision ?? null,
        }),
      );
    } catch {
      /* Storage may be disabled. */
    }
  }, [dirty, storageKey, profile, handle, me]);
  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile((p) => ({ ...p, [key]: value }));
    setDirty(true);
    setStatus("");
  }
  function editLink(i: number, key: "label" | "url", value: string) {
    change(
      "links",
      profile.links.map((link, n) =>
        n === i ? { ...link, [key]: value } : link,
      ),
    );
  }
  function moveLink(i: number, by: number) {
    const links = [...profile.links];
    [links[i], links[i + by]] = [links[i + by], links[i]];
    change("links", links);
  }
  async function publish() {
    if (!me?.signedIn) {
      setLogin(true);
      return;
    }
    if (!validHandle(handle)) {
      setSection("Profil");
      setStatus("Nick wymaga 2–24 znaków: a–z, cyfry, _ lub -.");
      return;
    }
    const issue = validateProfile(profile);
    if (issue) {
      setStatus(issue);
      return;
    }
    setBusy(true);
    try {
      const { revision } = await api<{ revision: number }>("me", "PUT", {
        handle,
        profile,
        revision: me.record?.revision ?? null,
      });
      setDirty(false);
      setMe({ ...me, record: { handle, profile, revision, hidden: false } });
      setStorageKey("larped:draft:" + handle);
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      setStatus("Opublikowano zmiany.");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await api("logout", "POST", {});
      sessionStorage.removeItem(storageKey);
      location.assign("/dashboard");
    } catch (e) {
      setStatus((e as Error).message);
    }
  }
  async function moderate(hidden: boolean) {
    setBusy(true);
    try {
      await api("admin/visibility", "POST", { handle: target, hidden });
      setStatus(hidden ? "Profil ukryty." : "Profil przywrócony.");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="studio">
      <header className="bar">
        <div className="brand-group">
          <a href="/" className="wordmark">
            larped<span>.</span>
          </a>
          <i />
          <span>Studio</span>
        </div>
        <div className="actions">
          {me && !me.signedIn && (
            <button className="login-link" onClick={() => setLogin(true)}>
              Zaloguj się
            </button>
          )}
          {me?.signedIn && (
            <button className="icon" aria-label="Wyloguj" onClick={logout}>
              <LogOut size={17} />
            </button>
          )}
          <button
            className="mobile-preview icon"
            aria-label="Przełącz podgląd"
            aria-pressed={previewOpen}
            onClick={() => setPreviewOpen(!previewOpen)}
          >
            <Eye />
          </button>
          <button
            className="primary"
            disabled={!me || busy || me.record?.hidden}
            onClick={publish}
          >
            {busy ? "Zapisywanie…" : "Opublikuj"}
            <ArrowUpRight size={16} />
          </button>
        </div>
      </header>
      <div className="workspace">
        <section className="editor">
          <div className="editor-title">
            <div className="title-icon">
              <Radio />
            </div>
            <div>
              <h1>Studio profilu</h1>
              {me?.record ? (
                <a href={"/" + handle} target="_blank" rel="noreferrer">
                  larped.xyz/{handle} <ArrowUpRight size={12} />
                </a>
              ) : (
                <span>larped.xyz/{handle || "twój-nick"}</span>
              )}
            </div>
          </div>
          <nav className="tabs" aria-label="Sekcje edytora">
            {tabs.map(([label, Icon]) => (
              <button
                key={label}
                aria-current={section === label ? "page" : undefined}
                onClick={() => setSection(label)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
            {me?.admin && (
              <button
                aria-label="Administracja"
                aria-current={section === "Admin" ? "page" : undefined}
                onClick={() => setSection("Admin")}
              >
                <Shield size={16} />
              </button>
            )}
          </nav>
          <fieldset
            disabled={!me || busy || me?.record?.hidden}
            className="fields"
          >
            <legend>{section}</legend>
            {section === "Profil" && (
              <>
                <Field
                  label="Nick w adresie"
                  value={handle}
                  disabled={!!me?.record}
                  limit={24}
                  hint="twój-nick"
                  onChange={(v) => {
                    setHandle(v.toLowerCase());
                    setDirty(true);
                    setStatus("");
                  }}
                />
                <Field
                  label="Nazwa wyświetlana"
                  value={profile.name}
                  limit={64}
                  onChange={(v) => change("name", v)}
                  hint="Jak się podpisujesz?"
                />
                <Field
                  label="Bio"
                  value={profile.bio}
                  large
                  limit={240}
                  onChange={(v) => change("bio", v)}
                />
                <Field
                  label="Avatar"
                  value={profile.avatar}
                  onChange={(v) => change("avatar", v)}
                  hint="https://…"
                />
                <details>
                  <summary>
                    Dodatkowy tekst <ChevronRight size={16} />
                  </summary>
                  <Field
                    label="Tekst pod linkami i muzyką"
                    value={profile.text}
                    large
                    limit={2000}
                    onChange={(v) => change("text", v)}
                  />
                </details>
              </>
            )}
            {section === "Linki" && (
              <>
                <div className="section-heading">
                  <h2>Linki społecznościowe</h2>
                  <small>{profile.links.length}/24</small>
                </div>
                <datalist id="platforms">
                  {platforms.map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
                {profile.links.map((link, i) => (
                  <div className="link-edit" key={i}>
                    <div className="link-head">
                      <Link2 size={16} />
                      <input
                        aria-label={"Nazwa linku " + (i + 1)}
                        list="platforms"
                        maxLength={60}
                        placeholder="Platforma lub własna nazwa"
                        value={link.label}
                        onChange={(e) => editLink(i, "label", e.target.value)}
                      />
                      <button
                        className="icon"
                        disabled={!i}
                        aria-label="Przenieś wyżej"
                        onClick={() => moveLink(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        className="icon"
                        disabled={i === profile.links.length - 1}
                        aria-label="Przenieś niżej"
                        onClick={() => moveLink(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        className="icon"
                        aria-label="Usuń link"
                        onClick={() =>
                          change(
                            "links",
                            profile.links.filter((_, n) => n !== i),
                          )
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <input
                      aria-label={"Adres linku " + (i + 1)}
                      placeholder="https://…"
                      value={link.url}
                      onChange={(e) => editLink(i, "url", e.target.value)}
                    />
                  </div>
                ))}
                <button
                  className="secondary"
                  disabled={profile.links.length >= 24}
                  onClick={() =>
                    change("links", [...profile.links, { label: "", url: "" }])
                  }
                >
                  <Plus size={16} /> Dodaj link
                </button>
              </>
            )}
            {section === "Wygląd" && (
              <>
                <h2>Tło profilu</h2>
                <div className="presets">
                  {presets.map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={profile.backdrop === id}
                      onClick={() => change("backdrop", id)}
                    >
                      <i className={"bg-" + id} />
                      {label}
                    </button>
                  ))}
                </div>
                <label className="field">
                  <span>Źródło tła</span>
                  <select
                    value={profile.backdrop}
                    onChange={(e) =>
                      change("backdrop", e.target.value as Profile["backdrop"])
                    }
                  >
                    {presets.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                    <option value="image">Obraz z linku</option>
                    <option value="video">Wideo z linku</option>
                  </select>
                </label>
                {["video", "image"].includes(profile.backdrop) && (
                  <Field
                    label="Adres pliku tła"
                    value={profile.background}
                    onChange={(v) => change("background", v)}
                    hint="https://…"
                  />
                )}
                <Field
                  label="Baner"
                  value={profile.banner}
                  onChange={(v) => change("banner", v)}
                  hint="https://…"
                />
                <label className="color">
                  <span>Kolor akcentu</span>
                  <input
                    aria-label="Kolor akcentu"
                    type="color"
                    value={profile.accent}
                    onChange={(e) => change("accent", e.target.value)}
                  />
                </label>
                <h2>Efekty</h2>
                <div className="effects">
                  {Object.entries(effectNames).map(([id, label]) => {
                    const key = id as Effect,
                      checked = profile.effects.includes(key);
                    return (
                      <button
                        key={id}
                        aria-pressed={checked}
                        onClick={() =>
                          change(
                            "effects",
                            checked
                              ? profile.effects.filter((e) => e !== key)
                              : [...profile.effects, key],
                          )
                        }
                      >
                        {label}
                        <span>
                          {checked ? <Check size={12} /> : <Plus size={12} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {section === "Muzyka" && (
              <>
                <label className="field">
                  <span>Utwór</span>
                  <select
                    value={
                      customTrack ? "custom" : profile.audio ? "stock" : "none"
                    }
                    onChange={(e) => {
                      const stock = e.target.value === "stock";
                      setCustomTrack(e.target.value === "custom");
                      change("audio", stock ? defaultTrack : "");
                      change("track", stock ? cvxProfile.track : "");
                    }}
                  >
                    <option value="none">Bez muzyki</option>
                    <option value="stock">{cvxProfile.track}</option>
                    <option value="custom">Własny utwór z linku</option>
                  </select>
                </label>
                {customTrack && (
                  <Field
                    label="Bezpośredni adres audio"
                    value={profile.audio}
                    onChange={(v) => change("audio", v)}
                    hint="https://…/utwor.mp3"
                  />
                )}
                {(profile.audio || customTrack) && (
                  <>
                    <Field
                      label="Tytuł"
                      value={profile.track}
                      onChange={(v) => change("track", v)}
                      limit={100}
                    />
                    <Field
                      label="Wykonawca"
                      value={profile.artist}
                      onChange={(v) => change("artist", v)}
                      limit={100}
                    />
                    <Field
                      label="Tekst utworu"
                      large
                      limit={10000}
                      value={profile.lyrics}
                      onChange={(v) => change("lyrics", v)}
                      hint="[00:12.50] Pierwszy wers"
                    />
                    <small>
                      Wklej tekst lub dodaj czas [mm:ss.xx], aby wersy zmieniały
                      się z muzyką.
                    </small>
                  </>
                )}
              </>
            )}
            {section === "Admin" && me?.admin && (
              <>
                <h2>Widoczność profilu</h2>
                <Field
                  label="Nick profilu"
                  value={target}
                  onChange={setTarget}
                />
                <div className="actions">
                  <button
                    className="secondary"
                    disabled={!validHandle(target)}
                    onClick={() => moderate(true)}
                  >
                    Ukryj profil
                  </button>
                  <button
                    className="secondary"
                    disabled={!validHandle(target)}
                    onClick={() => moderate(false)}
                  >
                    Przywróć
                  </button>
                </div>
              </>
            )}
          </fieldset>
          <div className="save-state" role="status">
            {status ||
              (dirty ? "Zmiany robocze" : me?.record ? "Opublikowano" : "")}
            {!me && status && (
              <button
                className="text-button"
                onClick={() => setRetry((n) => n + 1)}
              >
                Ponów
              </button>
            )}
          </div>
        </section>
        <aside className={"preview" + (previewOpen ? " open" : "")}>
          <div className="preview-head">
            <span>
              <i />
              Podgląd
            </span>
            <div>
              <button
                className="icon"
                aria-label="Szeroki podgląd"
                aria-pressed={!phone}
                onClick={() => setPhone(false)}
              >
                <Monitor />
              </button>
              <button
                className="icon"
                aria-label="Wąski podgląd"
                aria-pressed={phone}
                onClick={() => setPhone(true)}
              >
                <Smartphone />
              </button>
              <button
                className="mobile-preview icon"
                aria-label="Zamknij podgląd"
                onClick={() => setPreviewOpen(false)}
              >
                <X />
              </button>
            </div>
          </div>
          <div className={"preview-screen" + (phone ? " phone" : "")}>
            <Bio profile={profile} handle={handle} preview />
          </div>
        </aside>
      </div>
      <dialog ref={dialog} onClose={() => setLogin(false)}>
        <div className="dialog-top">
          <h2>Zaloguj się</h2>
          <button
            className="icon"
            aria-label="Zamknij"
            onClick={() => setLogin(false)}
          >
            <X />
          </button>
        </div>
        {login && <Login onLogin={loggedIn} />}
      </dialog>
    </main>
  );
}
