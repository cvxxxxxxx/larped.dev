import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, Eye, Hash, Headphones, Pause, Play, Volume2, VolumeX, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const profile = {
  name: "cvx",
  uid: "0001",
  discord: "https://discord.com/app",
  track: "Night, Blooming Jasmine",
};

function LarpedMark() {
  return <svg className="larped-mark" width="34" height="34" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="larped-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e5efff"/><stop offset="1" stopColor="#70a7ff"/></linearGradient></defs><path d="M12 12h12v34h29L43 56H12z" fill="url(#larped-metal)"/><path d="M31 12h20v17L31 48V33l11-12H31z" fill="#80adff"/></svg>;
}

type BadgeKind = "owner" | "early" | "founder" | "media" | "music" | "motion";
const badges: { type: BadgeKind; label: string }[] = [
  {type:"owner",label:"Owner"}, {type:"founder",label:"Founder"}, {type:"early",label:"First profile"},
  {type:"media",label:"Custom media"}, {type:"music",label:"Audio visualizer"}, {type:"motion",label:"Animated profile"}
];
function Badge({ type, label }: { type: BadgeKind; label: string }) {
  const glyphs: Record<BadgeKind, ReactNode> = {
    owner: <><path d="m4 8 4 3.2L12 4l4 7.2L20 8l-1.6 10H5.6L4 8Z"/><path d="M7 21h10"/><circle cx="12" cy="4" r="1.25" fill="currentColor" stroke="none"/></>,
    founder: <><path d="M12 2.8 20.5 8v8L12 21.2 3.5 16V8Z"/><path d="m12 6.7 5.3 5.3-5.3 5.3L6.7 12Z" fill="currentColor" stroke="none"/><path d="M12 3v3.7m0 10.6V21"/></>,
    early: <><path d="m12 2.5 8.3 4.8v9.4L12 21.5l-8.3-4.8V7.3L12 2.5Z"/><path d="m12 6.5 1.4 4.1 4.2 1.4-4.2 1.4-1.4 4.1-1.4-4.1L6.4 12l4.2-1.4L12 6.5Z" fill="currentColor" stroke="none"/></>,
    media: <><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="8.5" cy="9" r="1.5" fill="currentColor" stroke="none"/><path d="m4 17 5.2-5 3.2 3.1 4.3-5 3.8 4.1"/></>,
    music: <><path d="M3 12h3l2.2-6 3.6 12 3.6-12 2.2 6H21"/><path d="M5 4h14M5 20h14" strokeOpacity=".42"/></>,
    motion: <><path d="m13.5 2-9 12h6.9l-1 8 9.1-12h-7Z"/><path d="M4 5h4M16 19h4" strokeOpacity=".55"/></>
  };
  return <span className={`profile-badge badge-${type}`} tabIndex={0} aria-label={label}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{glyphs[type]}</svg>
    <span className="badge-tooltip" aria-hidden="true">{label}</span>
  </span>;
}

function AudioWave({ analyser, playing, muted }: { analyser: React.RefObject<AnalyserNode | null>; playing: boolean; muted: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let raf=0, width=0, height=0;
    const spectrum=new Uint8Array(128), waveform=new Uint8Array(256);
    const smooth=new Float32Array(34);
    const resize=()=>{const r=el.getBoundingClientRect();const dpr=Math.min(devicePixelRatio||1,2);width=Math.max(1,r.width);height=Math.max(1,r.height);el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);};
    const draw=()=>{
      ctx.clearRect(0,0,width,height);
      const node=analyser.current;
      const live=playing&&!muted&&node!==null&&!reduced;
      if(live){node.getByteFrequencyData(spectrum);node.getByteTimeDomainData(waveform);}
      const bars=smooth.length, step=width/bars, mid=height/2;
      const gradient=ctx.createLinearGradient(0,0,width,0);gradient.addColorStop(0,"#78aaff20");gradient.addColorStop(.24,"#80abff88");gradient.addColorStop(.63,"#a5d4ffdd");gradient.addColorStop(1,"#799bff30");ctx.fillStyle=gradient;
      for(let i=0;i<bars;i++){
        const envelope=Math.pow(Math.sin(Math.PI*(i+.5)/bars),.65);
        const bin=Math.min(110,Math.floor(1+Math.pow(i/(bars-1),1.8)*100));
        const target=live?Math.pow(spectrum[bin]/255,1.3)*(.72+envelope*.28):(.055+.055*Math.sin(i*.7)**2)*envelope;
        smooth[i]+=(target-smooth[i])*(live?.28:.12);
        const h=Math.max(2,height*.87*smooth[i]*envelope);
        ctx.beginPath();ctx.roundRect(i*step+step*.18,mid-h/2,Math.max(1.3,step*.56),h,1.5);ctx.fill();
      }
      if(live){
        ctx.beginPath();ctx.strokeStyle="#d2e7ffc7";ctx.lineWidth=1.1;ctx.shadowColor="#79afff";ctx.shadowBlur=6;
        for(let i=0;i<64;i++){const x=i*width/63;const y=mid+(waveform[i*4]-128)/128*height*.42*Math.sin(Math.PI*i/63);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
        ctx.stroke();ctx.shadowBlur=0;
      }
      if(live)raf=requestAnimationFrame(draw);
    };
    const observer=new ResizeObserver(()=>{resize();if(!playing||muted||reduced)draw();});observer.observe(el);resize();draw();
    return ()=>{observer.disconnect();cancelAnimationFrame(raf);};
  },[analyser,playing,muted,reduced]);
  return <canvas className={`audio-wave${playing&&!muted?" active":""}`} ref={canvas} aria-hidden="true"/>;
}

function CursorFX() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = canvas.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    type Particle = { x: number; y: number; vx: number; vy: number; life: number; size: number };
    const sparks: Particle[] = [];
    let targetX = -100, targetY = -100, x = -100, y = -100, active = false, interactive = false, initialized = false, ring = 0, lastX = -100, lastY = -100, lastSpawn = 0, frame = 0;
    let width = 0, height = 0;
    const resize = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2); width = innerWidth; height = innerHeight; el.width = width * dpr; el.height = height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const spawn = (px: number, py: number, n: number, burst = false) => {
      for (let i = 0; i < n; i++) { const theta = Math.random() * Math.PI * 2; const speed = (burst ? 1.5 : .25) + Math.random() * (burst ? 3.4 : 1.2); sparks.push({x: px, y: py, vx: Math.cos(theta) * speed, vy: Math.sin(theta) * speed, life: 1, size: .6 + Math.random() * 1.6}); }
      if (sparks.length > 70) sparks.splice(0, sparks.length - 70);
    };
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      active = true; targetX = e.clientX; targetY = e.clientY;
      if (!initialized) { x = targetX; y = targetY; lastX = x; lastY = y; initialized = true; }
      interactive = e.target instanceof Element && Boolean(e.target.closest("a,button,input,[tabindex='0']"));
      const now = performance.now();
      if (now - lastSpawn > 24 && Math.hypot(targetX-lastX,targetY-lastY)>7) { spawn(targetX,targetY,2); lastSpawn=now; lastX=targetX; lastY=targetY; }
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const leave = () => { active = false; initialized = false; };
    const down = (e: globalThis.PointerEvent) => { if(e.pointerType === "mouse") { ring = 1; spawn(e.clientX,e.clientY,12,true); if (!frame) frame = requestAnimationFrame(draw); } };
    function draw() {
      frame = 0; ctx!.clearRect(0,0,width,height);
      if (active) {
        x += (targetX-x)*.24; y += (targetY-y)*.24;
        const glow=ctx!.createRadialGradient(x,y,0,x,y,interactive?41:27); glow.addColorStop(0,"rgba(109,166,255,.13)");glow.addColorStop(1,"rgba(109,166,255,0)");ctx!.fillStyle=glow;ctx!.fillRect(x-42,y-42,84,84);
        ctx!.strokeStyle=interactive?"rgba(164,205,255,.78)":"rgba(147,193,255,.42)";ctx!.lineWidth=1;ctx!.beginPath();ctx!.arc(x,y,interactive?16:9,0,Math.PI*2);ctx!.stroke();
      }
      if(ring>0) { ctx!.strokeStyle=`rgba(157,201,255,${ring*.65})`;ctx!.lineWidth=1;ctx!.beginPath();ctx!.arc(targetX,targetY,10+(1-ring)*36,0,Math.PI*2);ctx!.stroke();ring=Math.max(0,ring-.055); }
      for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.x+=p.vx;p.y+=p.vy;p.vx*=.96;p.vy*=.96;p.life-=.035;if(p.life<=0){sparks.splice(i,1);continue;}ctx!.fillStyle=`rgba(153,196,255,${p.life*.8})`;ctx!.shadowBlur=7;ctx!.shadowColor="#6ea9ff";ctx!.beginPath();ctx!.arc(p.x,p.y,p.size*p.life,0,Math.PI*2);ctx!.fill();ctx!.shadowBlur=0;}
      if(active || sparks.length || ring>0) frame=requestAnimationFrame(draw);
    }
    resize(); window.addEventListener("resize",resize); window.addEventListener("pointermove",move,{passive:true}); window.addEventListener("pointerdown",down,{passive:true}); document.documentElement.addEventListener("pointerleave",leave); window.addEventListener("blur",leave);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize",resize);window.removeEventListener("pointermove",move);window.removeEventListener("pointerdown",down);document.documentElement.removeEventListener("pointerleave",leave);window.removeEventListener("blur",leave); };
  }, []);
  return <canvas ref={canvas} className="cursor-fx" aria-hidden="true"/>;
}

function DiscordGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="discord-glyph">
      <path d="M19.7 5.2a18.7 18.7 0 0 0-4.6-1.4l-.6 1.2a17.2 17.2 0 0 0-5 0L8.9 3.8a18.7 18.7 0 0 0-4.6 1.4C1.4 9.5.6 13.8 1 18.1a18.8 18.8 0 0 0 5.7 2.9l1.2-2a12 12 0 0 1-1.9-.9l.5-.4a13.4 13.4 0 0 0 11 0l.5.4a12 12 0 0 1-1.9.9l1.2 2a18.8 18.8 0 0 0 5.7-2.9c.5-5-.8-9.2-3.3-12.9ZM8.7 14.8c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm6.6 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z" />
    </svg>
  );
}

function TiltPanel({ children, className = "", delay = 0, strength = 7, label }: {
  children: ReactNode;
  className?: string;
  delay?: number;
  strength?: number;
  label: string;
}) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLElement>(null);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== "mouse" || !panel.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    panel.current.style.setProperty("--rx", `${(0.5 - y) * strength * 2}deg`);
    panel.current.style.setProperty("--ry", `${(x - 0.5) * strength * 2}deg`);
    panel.current.style.setProperty("--mx", `${x * 100}%`);
    panel.current.style.setProperty("--my", `${y * 100}%`);
    panel.current.dataset.tilt = "active";
  }

  function reset() {
    if (!panel.current) return;
    panel.current.style.setProperty("--rx", "0deg");
    panel.current.style.setProperty("--ry", "0deg");
    delete panel.current.dataset.tilt;
  }

  return (
    <motion.div className="tilt-wrap" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay, ease: [0.2, 0.7, 0.2, 1] }} onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset}>
      <section ref={panel} className={`panel tilt-panel ${className}`} aria-label={label}>{children}<div className="tilt-glare" aria-hidden="true" /></section>
    </motion.div>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function App() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState("");
  const [views, setViews] = useState<{ views:number; recorded:number; ownerBonus:number } | null>(null);

  useEffect(() => {
    let cancelled = false, started=false, finished=false;
    let timer:number|undefined;
    const controller=new AbortController();
    const setCount=(data: { views?: number; recorded?:number; ownerBonus?:number; ticket?: string })=>{
      if(!cancelled&&typeof data.views==="number"&&typeof data.recorded==="number"&&typeof data.ownerBonus==="number")setViews({views:data.views,recorded:data.recorded,ownerBonus:data.ownerBonus});
    };
    let ticket:string|undefined;
    const submit=()=>{
      if(cancelled||finished||!ticket||document.visibilityState!=="visible")return;
      finished=true;
      void fetch("/api/views/cvx",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"X-Visit-Ticket":ticket},signal:controller.signal}).then(r=>{if(!r.ok)throw new Error("Unavailable");return r.json();}).then(setCount).catch(()=>undefined);
    };
    const schedule=()=>{window.clearTimeout(timer);if(!finished&&ticket&&document.visibilityState==="visible")timer=window.setTimeout(submit,4200);};
    const registerVisit=()=>{
      if(document.visibilityState!=="visible"){window.clearTimeout(timer);return;}
      if(started){schedule();return;}
      started=true;
      void fetch("/api/views/cvx",{credentials:"same-origin",cache:"no-store",signal:controller.signal}).then(r=>{if(!r.ok)throw new Error("Unavailable");return r.json();}).then(data=>{setCount(data);if(cancelled)return;ticket=typeof data.ticket==="string"?data.ticket:undefined;if(ticket)schedule();else finished=true;}).catch(()=>undefined);
    };
    registerVisit();document.addEventListener("visibilitychange",registerVisit);
    return ()=>{cancelled=true;controller.abort();window.clearTimeout(timer);document.removeEventListener("visibilitychange",registerVisit);};
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (reduced) video.pause();
    else void video.play().catch(() => undefined);
  }, [reduced]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    try {
      if (!audioContext.current && typeof AudioContext !== "undefined") {
        try {
          const context = new AudioContext();
          const analyser = context.createAnalyser();
          analyser.fftSize=256;analyser.smoothingTimeConstant=.78;
          const source=context.createMediaElementSource(audio);
          source.connect(analyser);analyser.connect(context.destination);
          audioContext.current=context;analyserRef.current=analyser;
        } catch { /* Playback is still available if the browser lacks a visualizer. */ }
      }
      if(audioContext.current?.state==="suspended")await audioContext.current.resume();
      await audio.play();
    } catch { setToast("Unable to play audio."); }
  }

  async function copyUid() {
    try {
      await navigator.clipboard.writeText(profile.uid);
      setCopied(true);
      setToast("UID copied");
    } catch { setToast(profile.uid); }
  }

  function seek(value: number) {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = (value / 100) * duration;
    setProgress(value);
  }

  return (
    <div className="site-shell">
      <video ref={videoRef} className="ambient-video" autoPlay={!reduced} loop muted playsInline aria-hidden="true">
        <source src="/media/ambient.mp4" type="video/mp4" />
      </video>
      <div className="backdrop-wash" aria-hidden="true" />
      <div className="ambient-glow" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <CursorFX />

      <header className="topbar">
        <a className="brand" href="/" aria-label="larped home">
          <span className="brand-mark"><LarpedMark /></span>
          <span>larped<span className="brand-dot">.</span></span>
        </a>
        <a className="top-link" href="/cvx/" aria-label="larped.xyz/cvx">larped.xyz<span>/cvx</span></a>
      </header>

      <main className="page-wrap">
        <TiltPanel className="hero-card" strength={6.2} label="cvx profile">
          <div className="hero-banner">
            <img className="banner-image" src="/media/cvx-banner.webp" alt="Black and white hands reaching toward one another" />
            <div className="banner-shade" aria-hidden="true" />
            <div className="profile-stats">
              <div className="stat-pill views-pill" title={views?`${views.recorded} counted visits + ${views.ownerBonus} owner bonus`:"Loading profile views"} tabIndex={0}><Eye size={14} strokeWidth={1.8} /><span aria-live="polite">{views === null ? "—" : new Intl.NumberFormat("en-US").format(views.views)}</span><span className="stat-label">views</span></div>
              <button className="stat-pill uid-button" onClick={copyUid} type="button" title="Copy profile UID"><Hash size={14} strokeWidth={1.8} /><span className="stat-label">UID</span><strong>{profile.uid}</strong>{copied ? <Check size={12} /> : <Copy size={12} />}</button>
            </div>
          </div>
          <div className="hero-body">
            <div className="avatar-wrap"><div className="avatar-aura" aria-hidden="true"/><img src="/media/cvx-avatar.webp" className="avatar" alt="cvx profile avatar" /></div>
            <div className="hero-identity">
              <div className="identity-top">
                <div className="identity-name"><div className="name-row"><h1>{profile.name}</h1><div className="badges">{badges.map(badge=><Badge key={badge.type} {...badge}/>)}</div></div><p className="handle">@{profile.name}</p></div>
              </div>
            </div>
          </div>
        </TiltPanel>

        <div className="content-grid">
          <TiltPanel className="section-card links-panel" delay={.1} strength={6} label="Social links">
            <h2 className="section-title">Links</h2>
            <a className="link-card discord-link" href={profile.discord} target="_blank" rel="noreferrer" aria-label="Open Discord">
              <span className="link-icon discord-icon"><DiscordGlyph /></span>
              <strong>Discord</strong>
              <ArrowUpRight size={17} className="link-arrow" />
            </a>
          </TiltPanel>

          <TiltPanel className="section-card music-panel" delay={.18} strength={6} label="Music player">
            <div className="music-heading"><h2 className="section-title">Music</h2><AudioWave analyser={analyserRef} playing={playing} muted={muted}/></div>
            <div className="track-row"><span className="track-icon"><Headphones size={22} strokeWidth={1.7} /></span><div className="track-copy"><h3>{profile.track}</h3></div></div>
            <audio ref={audioRef} src="/media/night-blooming-jasmine.mp3" preload="metadata" onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(event) => { const audio = event.currentTarget; setCurrent(audio.currentTime); setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0); }} onEnded={() => setPlaying(false)} />
            <div className="player-controls"><button className="play-button" type="button" onClick={togglePlayback} aria-label={playing ? "Pause music" : "Play music"}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</button><span className="time-readout">{formatTime(current)}</span><input aria-label="Seek in track" className="seek" type="range" min="0" max="100" value={progress} onChange={(event) => seek(Number(event.target.value))} style={{ "--progress": `${progress}%` } as CSSProperties} /><span className="time-readout">{formatTime(duration)}</span><button className="volume-button" type="button" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { const audio = audioRef.current; if (!audio) return; audio.muted = !audio.muted; setMuted(audio.muted); }}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button></div>
          </TiltPanel>
        </div>
        <footer className="page-footer"><span>© {new Date().getFullYear()} larped.</span></footer>
      </main>
      <AnimatePresence>{toast && <div className="toast-position"><motion.div className="toast" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: .18 }}><Check size={15} />{toast}</motion.div></div>}</AnimatePresence>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
