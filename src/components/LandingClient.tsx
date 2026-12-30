"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ArrowRight, VesperCutLogo, VesperCutWordmark, PlayIcon, Sparkle } from "./Brand";
import { VideoModal } from "./VideoModal";
import { drawDemoFrame } from "@/lib/demo";
import { storeHandoffFiles } from "@/lib/storage";

type FeatureIcon = "timeline" | "audio" | "effects" | "text" | "transitions" | "controls" | "layouts" | "export" | "more";

interface Feature {
  icon: FeatureIcon;
  title: string;
  copy: string;
  tool: string;
  tone: string;
}

const FEATURES: Feature[] = [
  { icon: "timeline", title: "Timeline Editing", copy: "Trim, split, and arrange with precision.", tool: "timeline", tone: "violet" },
  { icon: "audio", title: "Audio Tools", copy: "Clean, enhance, and mix your sound.", tool: "audio", tone: "indigo" },
  { icon: "effects", title: "Effects & Filters", copy: "Set the mood with professional effects.", tool: "effects", tone: "rose" },
  { icon: "text", title: "Text & Graphics", copy: "Add titles, captions, and more.", tool: "text", tone: "amber" },
  { icon: "transitions", title: "Transitions", copy: "Make your edits flow naturally.", tool: "transitions", tone: "sky" },
  { icon: "controls", title: "Advanced Controls", copy: "Fine-tune every detail.", tool: "controls", tone: "emerald" },
  { icon: "layouts", title: "Custom Layouts", copy: "Arrange your workspace your way.", tool: "layouts", tone: "slate" },
  { icon: "export", title: "Export in Any Format", copy: "H.264, WebM, WAV, MP3, GIF.", tool: "export", tone: "violet" },
  { icon: "more", title: "And So Much More...", copy: "Keyframes, chroma key, speed ramps.", tool: "more", tone: "indigo" },
];

function FeatureGlyph({ icon }: { icon: FeatureIcon }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (icon) {
    case "timeline":
      return <svg {...common}><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M7 6v12M12 6v12M17 6v12M2.5 10h4.5M8 14h4M13 9h4M17 14h4.5" /></svg>;
    case "audio":
      return <svg {...common}><path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" /></svg>;
    case "effects":
      return <svg {...common}><path d="m12 2 2.2 6.3L20.5 10l-6.3 1.7L12 18l-2.2-6.3L3.5 10l6.3-1.7L12 2Z" /><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z" /></svg>;
    case "text":
      return <svg {...common}><path d="M5 6V4h14v2M12 4v16M8.5 20h7" /></svg>;
    case "transitions":
      return <svg {...common}><rect x="3" y="5" width="8" height="14" rx="2" /><rect x="13" y="5" width="8" height="14" rx="2" /><path d="M9.5 12h5" /></svg>;
    case "controls":
      return <svg {...common}><path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h7M15 17h5" /><circle cx="16" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="13" cy="17" r="2" /></svg>;
    case "layouts":
      return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11M15 9v11" /></svg>;
    case "export":
      return <svg {...common}><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" /></svg>;
    default:
      return <svg {...common}><path d="m12 3 1.6 4.6L18 9.2l-4.4 1.6L12 15.4l-1.6-4.6L6 9.2l4.4-1.6L12 3ZM18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2ZM5.5 14l.6 1.7 1.7.6-1.7.6L5.5 19l-.6-1.7-1.7-.6 1.7-.6.6-1.7Z" /></svg>;
  }
}

function FeatureVisual({ icon }: { icon: FeatureIcon }) {
  switch (icon) {
    case "timeline":
      return (
        <div className="fv fv-timeline">
          <div className="fv-scene fv-scene-sunset"><span className="fv-sun" /><span className="fv-mountain m1" /><span className="fv-mountain m2" /></div>
          <div className="fv-track-row"><i /><i /><i /><b /></div>
          <div className="fv-playhead" />
        </div>
      );
    case "audio":
      return (
        <div className="fv fv-audio">
          {Array.from({ length: 34 }).map((_, i) => (
            <span key={i} style={{ height: `${18 + Math.abs(Math.sin(i * 0.7) * 58) + (i % 5) * 4}%` }} />
          ))}
          <div className="fv-audio-line" />
        </div>
      );
    case "effects":
      return (
        <div className="fv fv-effects">
          <div className="fv-scene fv-scene-night"><span className="fv-moon" /><span className="fv-mountain m1" /><span className="fv-mountain m2" /></div>
          <div className="fv-effect-chip">✦ Cinematic</div>
        </div>
      );
    case "text":
      return (
        <div className="fv fv-text">
          <div className="fv-text-card"><span className="fv-aa">Aa</span><span className="fv-caret" /></div>
          <div className="fv-text-lines"><i /><i /></div>
        </div>
      );
    case "transitions":
      return (
        <div className="fv fv-transitions">
          <div className="fv-scene fv-scene-sunset" />
          <div className="fv-scene fv-scene-night"><span className="fv-moon" /></div>
          <div className="fv-transition-arrow">⇄</div>
        </div>
      );
    case "controls":
      return (
        <div className="fv fv-controls">
          {[62, 35, 78, 46].map((v, i) => (
            <div className="fv-slider" key={i}><span style={{ width: `${v}%` }} /><b style={{ left: `${v}%` }} /></div>
          ))}
        </div>
      );
    case "layouts":
      return (
        <div className="fv fv-layouts">
          <div className="fv-win"><div className="fv-win-bar"><i /><i /><i /></div><div className="fv-win-body"><span /><span /><span /><span /></div></div>
        </div>
      );
    case "export":
      return (
        <div className="fv fv-export">
          <div className="fv-export-pill"><span>MP4</span><span>WEBM</span></div>
          <div className="fv-export-btn"><ArrowRight size={18} /></div>
          <div className="fv-export-arc" />
        </div>
      );
    default:
      return (
        <div className="fv fv-more">
          <Sparkle size={64} />
          <Sparkle size={26} className="fv-more-a" />
          <Sparkle size={18} className="fv-more-b" />
        </div>
      );
  }
}

function HeroPreview({ onDropFiles }: { onDropFiles: (files: File[]) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      const t = 1.7 + ((performance.now() - start) / 1000) * 0.4;
      drawDemoFrame(ctx, canvas.width, canvas.height, t);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) onDropFiles(files);
  };

  return (
    <div className="hero-visual-wrap">
      <div className="hero-glow-orb orb-a" />
      <div className="hero-glow-orb orb-b" />
      <div
        className={`hero-preview-card ${dragOver ? "is-dragover" : ""}`}
        style={{ transform: `perspective(1300px) rotateY(${-17 + tilt.x}deg) rotateX(${5 + tilt.y}deg) rotateZ(-1.6deg)` }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 8, y: ((e.clientY - r.top) / r.height - 0.5) * 6 });
        }}
        onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        aria-label="VesperCut Studio preview. Drop a video or audio file here to open it in the editor."
      >
        <div className="hp-topbar">
          <span className="hp-brand"><VesperCutLogo size={14} /> VesperCut</span>
          <span className="hp-dots"><i /><i /><i /></span>
          <span className="hp-export">Export</span>
        </div>
        <div className="hp-body">
          <div className="hp-rail">
            <span className="hp-tab active">Media</span><span className="hp-tab">Audio</span><span className="hp-tab">Effects</span>
            <div className="hp-import">Import</div>
            <div className="hp-thumbs">{Array.from({ length: 6 }).map((_, i) => <i key={i} className={`hp-thumb t${i % 4}`} />)}</div>
          </div>
          <div className="hp-center">
            <div className="hp-player"><canvas ref={canvasRef} width={640} height={360} /><span className="hp-play">▶</span></div>
            <div className="hp-transport"><span>⏮</span><span>▶</span><span>⏭</span><em>00:00 / 00:12</em><span className="hp-aspect">16:9</span></div>
          </div>
          <div className="hp-inspector">
            <div className="hp-insp-tabs"><b>Transform</b><span>Effects</span><span>AI Tools</span></div>
            <label>Scale <em>100%</em></label>
            <div className="hp-slider"><i style={{ width: "68%" }} /><b style={{ left: "68%" }} /></div>
            <label>Position <em>X 0 &nbsp; Y 0</em></label>
            <div className="hp-slider"><i style={{ width: "50%" }} /><b style={{ left: "50%" }} /></div>
            <label>Rotation <em>0°</em></label>
            <div className="hp-slider"><i style={{ width: "30%" }} /><b style={{ left: "30%" }} /></div>
            <label>Blend Mode <em>Normal</em></label>
            <label>Opacity <em>100</em></label>
            <div className="hp-slider"><i style={{ width: "100%" }} /><b style={{ left: "100%" }} /></div>
          </div>
        </div>
        <div className="hp-timeline">
          <div className="hp-ruler">{["0:00", "0:02", "0:04", "0:06", "0:08", "0:10", "0:12"].map((t) => <span key={t}>{t}</span>)}</div>
          <div className="hp-track video"><span className="hp-tl-label">V1</span><div className="hp-clip c1" /><div className="hp-clip c2" /><div className="hp-clip c3" /><i className="hp-ph" /></div>
          <div className="hp-track wave"><span className="hp-tl-label">A1</span><div className="hp-wave">{Array.from({ length: 54 }).map((_, i) => <i key={i} style={{ height: `${25 + Math.abs(Math.sin(i * 0.55) * 65) + (i % 4) * 3}%` }} />)}</div><i className="hp-ph" /></div>
        </div>
        <div className="hp-floating-badge"><span className="hp-badge-icon">✓</span><span>A complete editor.<br />No uploads. Ever.</span></div>
        <div className="hp-drop-hint">{dragOver ? "Drop to open in Studio →" : "Drop a video or audio file to start"}</div>
      </div>
      <Sparkle size={42} className="hero-star star-one" filled={false} />
      <Sparkle size={24} className="hero-star star-two" />
      <Sparkle size={18} className="hero-star star-three" />
      <div className="hp-floating-chip"><span className="chip-dot" /> 60fps WebGL compositor</div>
    </div>
  );
}

export function LandingClient() {
  const router = useRouter();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [videoOpen, setVideoOpen] = useState(false);
  const [dropNotice, setDropNotice] = useState<string>("");

  useEffect(() => {
    const saved = window.localStorage.getItem("vespercut:landing-theme");
    if (saved === "dark" || saved === "light") setTheme(saved);
    try {
      const studio = JSON.parse(window.localStorage.getItem("vespercut:settings:v1") ?? "null") as { theme?: string } | null;
      if (!saved && (studio?.theme === "dark" || studio?.theme === "light")) setTheme(studio.theme);
    } catch {
      // Ignore malformed local settings.
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    window.localStorage.setItem("vespercut:landing-theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === "light" ? "dark" : "light"));

  const handleDropFiles = async (files: File[]) => {
    const media = files.filter((f) => /^(video|audio)\//.test(f.type) || /\.(mp4|webm|mov|mkv|mp3|wav|ogg|flac|m4a)$/i.test(f.name));
    if (media.length === 0) {
      setDropNotice("Drop a video or audio file to open it in Studio.");
      window.setTimeout(() => setDropNotice(""), 2800);
      return;
    }
    setDropNotice("Opening your file in Studio…");
    await storeHandoffFiles(media);
    router.push("/editor?handoff=1");
  };

  return (
    <div className="landing">
      <header className="landing-header">
        <Link href="/" className="landing-brand" aria-label="VesperCut home">
          <VesperCutWordmark />
        </Link>
        <nav className="landing-nav" aria-label="Primary">
          <a href="#features">Features <span className="nav-caret">⌄</span></a>
          <a href="#templates">Templates <span className="nav-caret">⌄</span></a>
          <a href="#resources">Resources <span className="nav-caret">⌄</span></a>
          <a href="#about">About</a>
        </nav>
        <div className="landing-actions">
          <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}>
            {theme === "light" ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            )}
          </button>
          <Link href="/editor" className="pill-btn dark">Open Studio <ArrowRight size={15} /></Link>
        </div>
      </header>

      <main>
        <section className="hero" id="about">
          <div className="hero-ambient" aria-hidden="true" />
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="hero-kicker"><Sparkle size={14} /> Private by design · Free and open source</div>
              <h1 className="hero-title">
                Create, Edit,<br /><em>Express.</em>
              </h1>
              <p className="hero-sub">All in your browser.</p>
              <p className="hero-body">
                A powerful, zero-upload video &amp; audio editor built for creators, dreamers, and storytellers.
              </p>
              <div className="hero-cta-row">
                <Link href="/editor" className="pill-btn dark hero-cta">Open Studio <ArrowRight size={16} /></Link>
                <button type="button" className="play-circle" onClick={() => setVideoOpen(true)} aria-label="Watch the 60-second walkthrough">
                  <PlayIcon size={17} />
                </button>
                <span className="play-caption">Watch the 60s tour</span>
              </div>
              <div className="trust-strip">
                <div className="trust-item">
                  <span className="trust-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M13 2 4.5 13.2H11L9.8 22 19.5 10.2H13L13 2Z" /></svg></span>
                  <span><b>60fps WebGL Engine</b><small>Hardware-accelerated compositing</small></span>
                </div>
                <div className="trust-item">
                  <span className="trust-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5" /></svg></span>
                  <span><b>Your Privacy Our Priority</b><small>Files never leave your device</small></span>
                </div>
                <div className="trust-item">
                  <span className="trust-icon"><svg width="24" height="22" viewBox="0 0 26 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M13 6.5C10.5 3 3 3.5 3 9.5c0 4.5 4 7.5 10 11 6-3.5 10-6.5 10-11 0-6-7.5-6.5-10-3ZM13 6.5c0-2 1.5-4 4-4.5M13 6.5c0-2-1.5-4-4-4.5" /></svg></span>
                  <span><b>Unlimited Creativity</b><small>No watermarks. No limits. Ever.</small></span>
                </div>
              </div>
            </div>
            <div className="hero-right">
              <HeroPreview onDropFiles={handleDropFiles} />
              {dropNotice && <div className="hero-drop-notice" role="status">{dropNotice}</div>}
            </div>
          </div>
          <div className="hero-bottom-hint" aria-hidden="true">
            <span>Scroll to explore</span><i />
          </div>
        </section>

        <section className="features" id="features">
          <div className="section-decor decor-right" aria-hidden="true" />
          <div className="section-decor decor-left" aria-hidden="true" />
          <Sparkle size={30} className="features-star" />
          <div className="section-inner">
            <span className="eyebrow">The complete creative toolkit</span>
            <h2 className="section-title">Everything you need,<br /><em>in one place.</em></h2>
            <p className="section-sub">Go from idea to masterpiece with powerful, easy-to-use tools.</p>
            <div className="bento-grid">
              {FEATURES.map((f, i) => (
                <Link key={f.title} href={`/editor?tool=${f.tool}`} className={`bento-card tone-${f.tone} ${i === 8 ? "bento-cta" : ""}`}>
                  <div className="bento-top">
                    <span className="bento-glyph"><FeatureGlyph icon={f.icon} /></span>
                    <FeatureVisual icon={f.icon} />
                  </div>
                  <div className="bento-bottom">
                    <div>
                      <h3>{f.title}</h3>
                      <p>{f.copy}</p>
                    </div>
                    <span className="bento-arrow"><ArrowRight size={15} /></span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="templates-strip" id="templates">
          <div className="section-inner templates-inner">
            <div>
              <span className="eyebrow">Built-in creative library</span>
              <h2 className="section-title small">200+ presets. <em>Zero setup.</em></h2>
              <p className="section-sub left">40+ text templates, 40+ transitions, 40+ WebGL looks, 40+ camera shakes &amp; flashes, and 40+ audio chains. Import custom fonts and preset packs at any time.</p>
            </div>
            <div className="template-stats">
              <div><b>40+</b><span>Text &amp; motion templates</span></div>
              <div><b>40+</b><span>Transitions</span></div>
              <div><b>40+</b><span>Shaders &amp; LUTs</span></div>
              <div><b>40+</b><span>Audio DSP chains</span></div>
              <div><b>40+</b><span>Shakes, flashes &amp; ramps</span></div>
              <div><b>35+</b><span>Built-in fonts</span></div>
            </div>
          </div>
        </section>

        <section className="landing-cta" id="resources">
          <div className="landing-cta-card">
            <Sparkle size={36} className="cta-star" />
            <span className="eyebrow">Open source · MIT licensed</span>
            <h2>Your next video starts <em>right here.</em></h2>
            <p>No accounts. No uploads. No watermarks. Just open the Studio and create.</p>
            <div className="cta-row">
              <Link href="/editor" className="pill-btn dark">Open Studio <ArrowRight size={16} /></Link>
              <Link href="/editor?demo=1" className="pill-btn outline">Load the demo project</Link>
              <button type="button" className="pill-btn outline" onClick={() => setVideoOpen(true)}><PlayIcon size={13} /> Watch walkthrough</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-brand"><VesperCutWordmark compact /><p>Zero-upload video editing and audio production, built entirely for your browser.</p></div>
        <div className="footer-links">
          <a href="#features">Features</a>
          <a href="#templates">Templates</a>
          <Link href="/editor">Studio</Link>
          <a href="https://github.com/secretivedagoat/VesperCut" target="_blank" rel="noreferrer">GitHub ↗</a>
          <span>MIT License</span>
        </div>
        <p className="footer-copy">© {new Date().getFullYear()} VesperCut contributors. Built with Next.js, WebGL2 and the Web Audio API.</p>
      </footer>

      <VideoModal open={videoOpen} onClose={() => setVideoOpen(false)} />
    </div>
  );
}
