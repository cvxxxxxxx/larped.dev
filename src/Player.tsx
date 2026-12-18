import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Captions,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AudioWave } from "./AudioWave";
import type { Profile } from "./profile";

const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
export function Player({ profile: p }: { profile: Profile }) {
  const audio = useRef<HTMLAudioElement>(null);
  const context = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(0),
    [duration, setDuration] = useState(0);
  const [lyrics, setLyrics] = useState(true),
    [error, setError] = useState("");
  const [plain, setPlain] = useState(false);
  const lines = useMemo(
    () =>
      p.lyrics
        .split(/\r?\n/)
        .flatMap((line) => {
          const match = line.match(
            /^\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\]\s*(.*)$/,
          );
          return match
            ? [
                {
                  time: Number(match[1]) * 60 + Number(match[2]),
                  text: match[3],
                },
              ]
            : [];
        })
        .sort((a, b) => a.time - b.time),
    [p.lyrics],
  );
  const active = lines.filter((line) => line.time <= current).at(-1);
  useEffect(
    () => () => {
      if (context.current) void context.current.close();
    },
    [],
  );
  async function toggle() {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    setError("");
    try {
      if (!plain && !context.current && typeof AudioContext !== "undefined") {
        const ctx = new AudioContext();
        context.current = ctx;
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        ctx.createMediaElementSource(el).connect(node);
        node.connect(ctx.destination);
        analyser.current = node;
      }
      if (context.current?.state === "suspended")
        await context.current.resume();
      await el.play();
    } catch {
      setError("Nie udało się odtworzyć pliku.");
    }
  }
  function failed() {
    if (!plain && p.audio.startsWith("https://")) {
      if (context.current) void context.current.close();
      context.current = null;
      analyser.current = null;
      setPlain(true);
      setError("");
      setPlaying(false);
    } else setError("Plik audio jest niedostępny.");
  }
  return (
    <section className="record-player" aria-label="Odtwarzacz">
      <div className="track">
        <span className="record-art">
          <AudioLines size={22} />
        </span>
        <div>
          <strong>{p.track || "Utwór"}</strong>
          {p.artist && <small>{p.artist}</small>}
        </div>
        {p.lyrics && (
          <button
            className="icon lyric-toggle"
            aria-pressed={lyrics}
            aria-label="Tekst utworu"
            onClick={() => setLyrics(!lyrics)}
          >
            <Captions />
          </button>
        )}
      </div>
      <div className="transport">
        <button
          className="play"
          onClick={toggle}
          aria-label={playing ? "Pauza" : "Odtwórz"}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <div className="timeline">
          <AudioWave
            analyser={analyser}
            playing={playing && !plain}
            muted={muted}
          />
          <input
            aria-label="Pozycja utworu"
            type="range"
            min="0"
            max={duration || 1}
            step=".1"
            value={current}
            disabled={!duration}
            onChange={(e) => {
              if (audio.current)
                audio.current.currentTime = Number(e.target.value);
            }}
          />
        </div>
        <button
          className="icon"
          aria-label={muted ? "Włącz dźwięk" : "Wycisz"}
          onClick={() => setMuted(!muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
      <div className="times">
        <span>{clock(current)}</span>
        <span>{clock(duration)}</span>
      </div>
      <audio
        key={String(plain)}
        ref={audio}
        muted={muted}
        crossOrigin={plain ? undefined : "anonymous"}
        src={p.audio}
        preload="metadata"
        onError={failed}
        onLoadedMetadata={(e) =>
          setDuration(
            Number.isFinite(e.currentTarget.duration)
              ? e.currentTarget.duration
              : 0,
          )
        }
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      {error && <small role="status">{error}</small>}
      {p.lyrics && lyrics && (
        <div className="lyrics">
          {lines.length ? active?.text || "♪" : p.lyrics}
        </div>
      )}
    </section>
  );
}
