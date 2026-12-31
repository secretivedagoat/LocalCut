import type { FontEntry, TextPreset, TextProps } from "../types";

export const BUILTIN_FONTS: FontEntry[] = [
  // Sans (11)
  { id: "f-inter", name: "Inter", category: "sans", stack: "'Inter', 'Helvetica Neue', Arial, sans-serif" },
  { id: "f-helvetica", name: "Helvetica Neue", category: "sans", stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { id: "f-arial", name: "Arial", category: "sans", stack: "Arial, Helvetica, sans-serif" },
  { id: "f-avenir", name: "Avenir Next", category: "sans", stack: "'Avenir Next', 'Segoe UI', sans-serif" },
  { id: "f-futura", name: "Futura", category: "sans", stack: "Futura, 'Century Gothic', sans-serif" },
  { id: "f-gill", name: "Gill Sans", category: "sans", stack: "'Gill Sans', 'Trebuchet MS', sans-serif" },
  { id: "f-trebuchet", name: "Trebuchet MS", category: "sans", stack: "'Trebuchet MS', sans-serif" },
  { id: "f-verdana", name: "Verdana", category: "sans", stack: "Verdana, Geneva, sans-serif" },
  { id: "f-tahoma", name: "Tahoma", category: "sans", stack: "Tahoma, sans-serif" },
  { id: "f-segoe", name: "Segoe UI", category: "sans", stack: "'Segoe UI', Roboto, sans-serif" },
  { id: "f-system", name: "System Geometric", category: "sans", stack: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  // Serif (9)
  { id: "f-georgia", name: "Georgia", category: "serif", stack: "Georgia, 'Times New Roman', serif" },
  { id: "f-playfair", name: "Playfair Display", category: "serif", stack: "'Playfair Display', Georgia, serif" },
  { id: "f-times", name: "Times New Roman", category: "serif", stack: "'Times New Roman', Times, serif" },
  { id: "f-baskerville", name: "Baskerville", category: "serif", stack: "Baskerville, 'Palatino Linotype', serif" },
  { id: "f-garamond", name: "Garamond", category: "serif", stack: "Garamond, Georgia, serif" },
  { id: "f-palatino", name: "Palatino", category: "serif", stack: "'Palatino Linotype', Palatino, serif" },
  { id: "f-didot", name: "Didot", category: "serif", stack: "Didot, 'Bodoni MT', serif" },
  { id: "f-bodoni", name: "Bodoni MT", category: "serif", stack: "'Bodoni MT', Didot, serif" },
  { id: "f-book-antiqua", name: "Book Antiqua", category: "serif", stack: "'Book Antiqua', Palatino, serif" },
  // Display (9)
  { id: "f-impact", name: "Impact", category: "display", stack: "Impact, Haettenschweiler, sans-serif" },
  { id: "f-arial-black", name: "Arial Black", category: "display", stack: "'Arial Black', Impact, sans-serif" },
  { id: "f-anton", name: "Anton", category: "display", stack: "Anton, Impact, sans-serif" },
  { id: "f-oswald", name: "Oswald", category: "display", stack: "Oswald, 'Arial Narrow', sans-serif" },
  { id: "f-bebas", name: "Bebas Neue", category: "display", stack: "'Bebas Neue', Impact, sans-serif" },
  { id: "f-copperplate", name: "Copperplate", category: "display", stack: "Copperplate, 'Copperplate Gothic Light', fantasy" },
  { id: "f-rockwell", name: "Rockwell", category: "display", stack: "Rockwell, 'Courier New', serif" },
  { id: "f-franklin", name: "Franklin Gothic", category: "display", stack: "'Franklin Gothic Medium', 'Arial Narrow', sans-serif" },
  { id: "f-haettenschweiler", name: "Haettenschweiler", category: "display", stack: "Haettenschweiler, Impact, sans-serif" },
  // Mono (6)
  { id: "f-courier", name: "Courier New", category: "mono", stack: "'Courier New', Courier, monospace" },
  { id: "f-sfmono", name: "SF Mono", category: "mono", stack: "'SFMono-Regular', Menlo, monospace" },
  { id: "f-consolas", name: "Consolas", category: "mono", stack: "Consolas, 'Courier New', monospace" },
  { id: "f-menlo", name: "Menlo", category: "mono", stack: "Menlo, Consolas, monospace" },
  { id: "f-lucida-console", name: "Lucida Console", category: "mono", stack: "'Lucida Console', Monaco, monospace" },
  { id: "f-monaco", name: "Monaco", category: "mono", stack: "Monaco, Menlo, monospace" },
  // Script (7)
  { id: "f-brush", name: "Brush Script MT", category: "script", stack: "'Brush Script MT', 'Segoe Script', cursive" },
  { id: "f-segoe-script", name: "Segoe Script", category: "script", stack: "'Segoe Script', 'Brush Script MT', cursive" },
  { id: "f-snell", name: "Snell Roundhand", category: "script", stack: "'Snell Roundhand', 'Apple Chancery', cursive" },
  { id: "f-lucida-hand", name: "Lucida Handwriting", category: "script", stack: "'Lucida Handwriting', 'Segoe Script', cursive" },
  { id: "f-comic", name: "Comic Sans MS", category: "script", stack: "'Comic Sans MS', 'Segoe Print', cursive" },
  { id: "f-chancery", name: "Apple Chancery", category: "script", stack: "'Apple Chancery', 'Snell Roundhand', cursive" },
  { id: "f-corsiva", name: "Monotype Corsiva", category: "script", stack: "'Monotype Corsiva', 'Brush Script MT', cursive" },
];

const FONT = (id: string) => BUILTIN_FONTS.find((f) => f.id === id)?.stack ?? BUILTIN_FONTS[0].stack;

const TITLE_NAMES: [string, string, string][] = [
  ["Blockbuster", "Bold cinematic trailer opener", "COMING THIS SUMMER"],
  ["Editorial Serif", "Magazine-style elegant title", "A Story Worth Telling"],
  ["Minimal Opener", "Quiet, airy title card", "chapter one"],
  ["Fashion Statement", "High-contrast uppercase editorial", "NEW COLLECTION"],
  ["Neon Night", "Glowing late-night title", "AFTER HOURS"],
  ["Retro Marquee", "Vintage cinema lettering", "NOW SHOWING"],
  ["Documentary", "Understated lower-title intro", "The Quiet Coast"],
  ["Vlog Pop", "Playful creator intro", "WELCOME BACK!"],
  ["Luxury Gold", "Refined gold serif title", "Timeless"],
  ["Action Slam", "Hard-hitting impact title", "NO LIMITS"],
];

const LOWER_NAMES: [string, string, string][] = [
  ["News Ticker", "Broadcast-style identification", "ALEX MORGAN • FIELD REPORTER"],
  ["Modern Minimal", "Clean lower third with accent bar", "Maya Chen  /  Creative Director"],
  ["Bold Block", "Confident color block credit", "JORDAN LEE — HOST"],
  ["Elegant Line", "Thin serif caption with rule", "Featuring  ·  Elena Ross"],
  ["Social Handle", "Pill badge for social tags", "@vespercut.studio"],
  ["Location Tag", "Travel-style place caption", "LISBON, PORTUGAL"],
  ["Interview", "Two-line name and role", "DR. SAM PATEL\nMarine Biologist"],
  ["Podcast", "Studio credit with wave accent", "EPISODE 42  ·  THE CREATIVE HOUR"],
  ["Sports Score", "Energetic match caption", "HOME 2 — 1 AWAY  |  78'"],
  ["Product Callout", "Soft launch label", "Introducing VesperCut 2.0"],
];

const CAPTION_NAMES: [string, string, string][] = [
  ["Karaoke Pop", "Word-by-word accent karaoke", "Create, edit, and express everything in your browser"],
  ["Word Pop", "Bouncy single-word emphasis", "This changes everything"],
  ["Cinema Subtitle", "Classic film caption", "We were never supposed to find this place."],
  ["Typewriter", "Character-by-character reveal", "Every frame tells a story..."],
  ["Clean White", "High-legibility social caption", "Three tips for better edits"],
  ["Highlight Box", "Keyword-focused caption", "The secret is in the pacing"],
  ["Documentary", "Serif subtitle with soft shadow", "The tide turns twice a day."],
  ["Bold Impact", "Punchy uppercase caption", "WAIT FOR IT"],
  ["Podcast Clip", "Compact two-line caption", "And that is how the idea started."],
  ["Neon Outline", "Glowing caption style", "Turn up the night"],
];

const OVERLAY_NAMES: [string, string, string][] = [
  ["Breaking Badge", "Breaking-news stamp", "BREAKING"],
  ["Countdown", "Big numeric timer", "10"],
  ["Now Playing", "Music track overlay", "NOW PLAYING · MIDNIGHT DRIVE"],
  ["Subscribe", "Animated-style call to action", "SUBSCRIBE"],
  ["Episode Badge", "Series numbering stamp", "EP. 01"],
  ["Sale Tag", "Retail promo badge", "50% OFF"],
  ["Live Indicator", "Live broadcast bug", "● LIVE"],
  ["Quote Card", "Editorial pull quote", "“Make it simple, but significant.”"],
  ["Progress Timer", "Timecode style marker", "00:42 / 01:30"],
  ["Date Stamp", "Vintage camera date", "JUN 14 2026"],
];

function buildTextPresets(
  category: TextPreset["category"],
  names: [string, string, string][],
  indexOffset: number,
): TextPreset[] {
  return names.map(([name, description, content], i) => {
    const n = indexOffset + i;
    const accent = ["#facc15", "#7c3aed", "#22d3ee", "#fb7185", "#a3e635", "#f97316", "#60a5fa", "#f472b6", "#e879f9", "#34d399"][i % 10];
    let style: Partial<TextProps>;
    let transform: Partial<{ x: number; y: number }> = { x: 0, y: 0 };
    switch (category) {
      case "title":
        style = [
          { fontFamily: FONT("f-impact"), fontSize: 148, uppercase: true, letterSpacing: 4, color: "#ffffff", shadow: true },
          { fontFamily: FONT("f-playfair"), fontSize: 132, italic: false, fontWeight: 700, color: "#ffffff", letterSpacing: 1 },
          { fontFamily: FONT("f-avenir"), fontSize: 92, fontWeight: 300, uppercase: true, letterSpacing: 18, color: "#ffffff" },
          { fontFamily: FONT("f-didot"), fontSize: 118, fontWeight: 700, uppercase: true, letterSpacing: 8, color: "#111111", bgColor: "#ffffff", bgOpacity: 1 },
          { fontFamily: FONT("f-anton"), fontSize: 156, uppercase: true, color: "#f0abfc", accentColor: "#22d3ee", shadow: true, letterSpacing: 3 },
          { fontFamily: FONT("f-rockwell"), fontSize: 124, fontWeight: 700, uppercase: true, color: "#fef3c7", accentColor: "#f59e0b", bgColor: "#451a03", bgOpacity: 0.75 },
          { fontFamily: FONT("f-georgia"), fontSize: 108, fontWeight: 400, italic: true, color: "#f8fafc", letterSpacing: 1 },
          { fontFamily: FONT("f-futura"), fontSize: 138, fontWeight: 800, uppercase: true, color: "#ffffff", accentColor: accent, shadow: false },
          { fontFamily: FONT("f-baskerville"), fontSize: 138, fontWeight: 500, color: "#fde68a", letterSpacing: 10, uppercase: true },
          { fontFamily: FONT("f-arial-black"), fontSize: 150, fontWeight: 900, uppercase: true, italic: true, color: "#ffffff", accentColor: "#ef4444" },
        ][i];
        transform = i % 3 === 0 ? { x: 0, y: -30 } : i % 3 === 1 ? { x: 0, y: 40 } : { x: 0, y: 0 };
        break;
      case "lower": {
        const bgs = ["#111827", "#7c3aed", "#f97316", "#ffffff", "#0f172a", "#0ea5e9", "#111827", "#be123c", "#065f46", "#4338ca"];
        style = {
          fontFamily: i % 4 === 3 ? FONT("f-playfair") : i % 3 === 0 ? FONT("f-avenir") : FONT("f-helvetica"),
          fontSize: i === 3 ? 54 : 50,
          fontWeight: i % 4 === 3 ? 500 : 700,
          uppercase: i % 3 === 1,
          letterSpacing: i === 2 ? 3 : 1,
          color: i === 3 ? "#ffffff" : i === 4 ? "#0f172a" : "#ffffff",
          accentColor: accent,
          bgColor: bgs[i],
          bgOpacity: i === 3 ? 0.86 : 0.94,
          align: "left",
          padding: i === 3 ? 22 : 26,
          shadow: false,
          italic: i === 3,
        };
        // Left-aligned boxes grow with their text, so keep them well inside the frame edge.
        transform = { x: -340, y: 390 };
        break;
      }
      case "caption":
        style = [
          { fontFamily: FONT("f-avenir"), fontSize: 58, fontWeight: 800, bgOpacity: 0, karaoke: true, accentColor: "#facc15", shadow: true },
          { fontFamily: FONT("f-arial-black"), fontSize: 70, fontWeight: 900, uppercase: true, accentColor: "#a855f7", karaoke: true, color: "#ffffff" },
          { fontFamily: FONT("f-georgia"), fontSize: 54, fontWeight: 500, italic: true, bgOpacity: 0, shadow: true },
          { fontFamily: FONT("f-courier"), fontSize: 56, fontWeight: 700, typewriter: true, bgOpacity: 1, bgColor: "#000000", shadow: false, align: "left" },
          { fontFamily: FONT("f-helvetica"), fontSize: 58, fontWeight: 700, bgOpacity: 1, bgColor: "#000000", padding: 20, shadow: false },
          { fontFamily: FONT("f-avenir"), fontSize: 56, fontWeight: 800, bgOpacity: 1, bgColor: "#facc15", color: "#111111", accentColor: "#ef4444", shadow: false },
          { fontFamily: FONT("f-garamond"), fontSize: 56, fontWeight: 500, bgOpacity: 0, shadow: true },
          { fontFamily: FONT("f-impact"), fontSize: 78, fontWeight: 400, uppercase: true, bgOpacity: 0, color: "#fef08a", shadow: true },
          { fontFamily: FONT("f-segoe"), fontSize: 52, fontWeight: 600, bgOpacity: 1, bgColor: "#1e1b4b", padding: 22, shadow: false },
          { fontFamily: FONT("f-futura"), fontSize: 64, fontWeight: 700, color: "#ffffff", accentColor: "#22d3ee", bgOpacity: 0, shadow: true, uppercase: false },
        ][i] as Partial<TextProps>;
        transform = { x: 0, y: 410 };
        break;
      default:
        style = [
          { fontFamily: FONT("f-impact"), fontSize: 72, uppercase: true, color: "#ffffff", bgColor: "#dc2626", bgOpacity: 1, padding: 22, align: "center", shadow: false },
          { fontFamily: FONT("f-arial-black"), fontSize: 180, color: "#ffffff", bgColor: "#111827", bgOpacity: 0.85, padding: 28, shadow: false },
          { fontFamily: FONT("f-avenir"), fontSize: 46, fontWeight: 600, color: "#ffffff", bgColor: "#111827", bgOpacity: 0.82, padding: 20, align: "left", uppercase: true, letterSpacing: 3 },
          { fontFamily: FONT("f-impact"), fontSize: 76, uppercase: true, color: "#111111", bgColor: "#facc15", bgOpacity: 1, padding: 20, shadow: false },
          { fontFamily: FONT("f-bebas"), fontSize: 62, uppercase: true, letterSpacing: 4, color: "#ffffff", accentColor: "#f472b6", bgColor: "#111827", bgOpacity: 0.9, padding: 18 },
          { fontFamily: FONT("f-arial-black"), fontSize: 82, uppercase: true, color: "#ffffff", accentColor: "#ef4444", bgColor: "#dc2626", bgOpacity: 1, padding: 20, shadow: false },
          { fontFamily: FONT("f-avenir"), fontSize: 44, fontWeight: 800, color: "#ffffff", bgColor: "#dc2626", bgOpacity: 1, padding: 16, uppercase: true, letterSpacing: 2 },
          { fontFamily: FONT("f-playfair"), fontSize: 64, italic: true, color: "#ffffff", bgColor: "#111827", bgOpacity: 0.7, padding: 28, shadow: false },
          { fontFamily: FONT("f-courier"), fontSize: 52, fontWeight: 700, color: "#ffffff", bgColor: "#111827", bgOpacity: 0.85, padding: 16, align: "left" },
          { fontFamily: FONT("f-courier"), fontSize: 50, fontWeight: 700, color: "#f97316", bgColor: "#000000", bgOpacity: 0.8, padding: 15, align: "left", letterSpacing: 2 },
        ][i] as Partial<TextProps>;
        transform = i < 2 ? { x: 0, y: -430 } : i < 5 ? { x: 0, y: 0 } : i < 8 ? { x: i === 6 ? -660 : 0, y: i === 6 ? -410 : 0 } : { x: i === 9 ? 720 : 0, y: i === 9 ? 430 : 0 };
    }
    return {
      id: `txt-${category}-${String(n + 1).padStart(2, "0")}`,
      name,
      category,
      description,
      content,
      style: style as Partial<TextProps>,
      transform,
    };
  });
}

export const TEXT_PRESETS: TextPreset[] = [
  ...buildTextPresets("title", TITLE_NAMES, 0),
  ...buildTextPresets("lower", LOWER_NAMES, 10),
  ...buildTextPresets("caption", CAPTION_NAMES, 20),
  ...buildTextPresets("overlay", OVERLAY_NAMES, 30),
];

export const TEXT_CATEGORIES: { id: TextPreset["category"]; label: string }[] = [
  { id: "title", label: "Titles & Openers" },
  { id: "lower", label: "Lower Thirds & Callouts" },
  { id: "caption", label: "Captions & Subtitles" },
  { id: "overlay", label: "Badges, Timers & Overlays" },
];
