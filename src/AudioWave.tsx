import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
export function AudioWave({
  analyser,
  playing,
  muted,
}: {
  analyser: React.RefObject<AnalyserNode | null>;
  playing: boolean;
  muted: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let raf = 0,
      width = 0,
      height = 0;
    const spectrum = new Uint8Array(128),
      waveform = new Uint8Array(256);
    const smooth = new Float32Array(34);
    const resize = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      width = Math.max(1, r.width);
      height = Math.max(1, r.height);
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const node = analyser.current;
      const live = playing && !muted && node !== null && !reduced;
      if (live) {
        node.getByteFrequencyData(spectrum);
        node.getByteTimeDomainData(waveform);
      }
      const bars = smooth.length,
        step = width / bars,
        mid = height / 2;
      ctx.fillStyle = getComputedStyle(el).color;
      for (let i = 0; i < bars; i++) {
        const envelope = Math.pow(Math.sin((Math.PI * (i + 0.5)) / bars), 0.65);
        const bin = Math.min(
          110,
          Math.floor(1 + Math.pow(i / (bars - 1), 1.8) * 100),
        );
        const target = live
          ? Math.pow(spectrum[bin] / 255, 1.3) * (0.72 + envelope * 0.28)
          : (0.12 +
              0.46 * Math.sin(i * 2.7) ** 2 +
              0.19 * Math.cos(i * 0.43) ** 2) *
            envelope;
        smooth[i] = live ? smooth[i] + (target - smooth[i]) * 0.28 : target;
        const h = Math.max(2, height * 0.87 * smooth[i] * envelope);
        ctx.beginPath();
        ctx.roundRect(
          i * step + step * 0.18,
          mid - h / 2,
          Math.max(1.3, step * 0.56),
          h,
          1.5,
        );
        ctx.fill();
      }
      if (live) {
        ctx.beginPath();
        ctx.strokeStyle = "#d2e7ffc7";
        ctx.lineWidth = 1.1;
        ctx.shadowColor = "#79afff";
        ctx.shadowBlur = 6;
        for (let i = 0; i < 64; i++) {
          const x = (i * width) / 63;
          const y =
            mid +
            ((waveform[i * 4] - 128) / 128) *
              height *
              0.42 *
              Math.sin((Math.PI * i) / 63);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      if (live) raf = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(() => {
      resize();
      if (!playing || muted || reduced) draw();
    });
    observer.observe(el);
    resize();
    draw();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [analyser, playing, muted, reduced]);
  return (
    <canvas
      className={`audio-wave${playing && !muted ? " active" : ""}`}
      ref={canvas}
      aria-hidden="true"
    />
  );
}
