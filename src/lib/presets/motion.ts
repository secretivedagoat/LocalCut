import type { MotionPreset } from "../types";

export const MOTION_CATEGORIES: { id: MotionPreset["category"]; label: string }[] = [
  { id: "shake", label: "Camera Shakes" },
  { id: "flash", label: "Flashes & Strobes" },
  { id: "motion", label: "Speed Ramp & Ken Burns" },
];

const shake = (name: string, description: string, ampX: number, ampY: number, rot: number, freq: number, decay: boolean): MotionPreset => ({
  id: `motion-shake-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  name,
  category: "shake",
  kind: "shake",
  description,
  params: { ampX, ampY, rot, freq, decay: decay ? 1 : 0 },
});

const flash = (name: string, description: string, color: string, peak: number, strobe: number, decay: boolean): MotionPreset => ({
  id: `motion-flash-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  name,
  category: "flash",
  kind: "flash",
  description,
  params: { color, peak, strobe, decay: decay ? 1 : 0 },
});

export const MOTION_PRESETS: MotionPreset[] = [
  shake("Handheld Micro", "Subtle organic handheld drift", 6, 8, 0.35, 1.2, false),
  shake("Handheld Walk", "Relaxed walking camera sway", 14, 18, 0.7, 1.7, false),
  shake("Earthquake", "Heavy low-frequency ground shake", 42, 46, 2.2, 3.2, true),
  shake("Bass Hit", "Short punch on the downbeat", 26, 30, 1.6, 9, true),
  shake("Impact Jolt", "Sharp single impact recoil", 36, 22, 3.2, 12, true),
  shake("Turbulence", "Fast aircraft cabin rattle", 18, 24, 1.1, 8, false),
  shake("Vertigo Zoom", "Dizzy rotating push", 16, 16, 4.5, 1.4, false),
  shake("Rocket Launch", "Building rumble with strong thrust", 34, 38, 1.8, 5, true),
  shake("Drone Hover", "Tiny high-frequency motor vibration", 3, 4, 0.2, 11, false),
  shake("Action Punch", "Aggressive fight-scene hit", 48, 34, 4, 10, true),
  shake("Skate Cam", "Loose rolling street vibration", 12, 15, 0.9, 6, false),
  shake("Car Chase", "Rapid engine and road judder", 24, 20, 1.3, 7, false),
  shake("Heartbeat Pulse", "Rhythmic thumping pulse", 9, 11, 0.25, 2.4, false),
  shake("Storm Gust", "Swirling wind buffeting", 22, 28, 1.5, 1.1, false),
  shake("Glitch Shake", "Digital stutter jerk", 30, 10, 2.4, 14, true),

  flash("White Impact Flash", "Clean white hit flash", "#ffffff", 100, 0, true),
  flash("Red Alert", "Urgent red strobe burst", "#ef4444", 90, 4, false),
  flash("Paparazzi Strobe", "Rapid camera flashes", "#ffffff", 85, 10, false),
  flash("Exposure Pulse", "Soft breathing exposure pulse", "#fff7ed", 35, 2, false),
  flash("Light Leak Flash", "Warm orange flash wash", "#fb923c", 85, 0, true),
  flash("Blue Lightning", "Cold electric double flash", "#93c5fd", 95, 3, true),
  flash("Golden Hit", "Gold accent flash", "#fbbf24", 75, 0, true),
  flash("Pink Pop", "Playful magenta flash", "#f472b6", 70, 2, true),
  flash("Green Screen Glitch", "Cyber green flicker", "#4ade80", 65, 7, false),
  flash("Crime Scene", "Police red-blue alternation", "#ef4444", 80, 5, false),
  flash("Soft White Blink", "Subtle blink transition", "#ffffff", 40, 1, true),
  flash("Disco Strobe", "Fast party strobe burst", "#e879f9", 90, 12, false),
  flash("Sunrise Warm", "Slow warm exposure swell", "#fdba74", 55, 0, true),
  flash("Cyan Glitch", "Digital cyan pulse", "#22d3ee", 70, 6, false),
  flash("Blackout Flicker", "Dramatic light cut flicker", "#000000", 95, 3, false),

  {
    id: "motion-ramp-slow-mo-drop", name: "Slow-Mo Drop", category: "motion", kind: "speedRamp",
    description: "Fast start dropping into dramatic slow motion", params: { points: "0:2.0,0.35:0.9,0.55:0.25,0.8:0.25,1:1.6" },
  },
  {
    id: "motion-ramp-speed-up", name: "Speed Up", category: "motion", kind: "speedRamp",
    description: "Gentle ramp from real-time to fast motion", params: { points: "0:0.6,0.3:1.0,0.7:2.5,1:4.0" },
  },
  {
    id: "motion-ramp-whip", name: "Whip Ramp", category: "motion", kind: "speedRamp",
    description: "Normal to extremely fast whip then settle", params: { points: "0:1.0,0.35:1.0,0.5:6.0,0.65:1.0,1:1.0" },
  },
  {
    id: "motion-ramp-bullet-time", name: "Bullet Time", category: "motion", kind: "speedRamp",
    description: "Freeze-like center with normal ends", params: { points: "0:1.5,0.25:0.8,0.5:0.15,0.75:0.8,1:1.5" },
  },
  {
    id: "motion-ramp-montage", name: "Montage Rush", category: "motion", kind: "speedRamp",
    description: "Accelerating montage build", params: { points: "0:1.0,0.4:1.5,0.7:3.0,0.9:5.0,1:5.0" },
  },
  {
    id: "motion-ramp-breathe", name: "Breathe In / Out", category: "motion", kind: "speedRamp",
    description: "Slow, fast, slow rhythmic ramp", params: { points: "0:0.8,0.2:0.4,0.5:2.0,0.8:0.4,1:0.8" },
  },
  {
    id: "motion-kb-zoom-in", name: "Ken Burns Zoom In", category: "motion", kind: "kenBurns",
    description: "Slow push toward the subject", params: { fromScale: 100, toScale: 128, fromX: 0, toX: 0, fromY: 0, toY: 0, fromRot: 0, toRot: 0 },
  },
  {
    id: "motion-kb-zoom-out", name: "Ken Burns Zoom Out", category: "motion", kind: "kenBurns",
    description: "Slow pull back to reveal the scene", params: { fromScale: 130, toScale: 100, fromX: 0, toX: 0, fromY: 0, toY: 0, fromRot: 0, toRot: 0 },
  },
  {
    id: "motion-kb-pan-left", name: "Ken Burns Pan Left", category: "motion", kind: "kenBurns",
    description: "Drift across a landscape from right to left", params: { fromScale: 122, toScale: 122, fromX: 80, toX: -80, fromY: 0, toY: 0, fromRot: 0, toRot: 0 },
  },
  {
    id: "motion-kb-tilt-reveal", name: "Ken Burns Tilt Reveal", category: "motion", kind: "kenBurns",
    description: "Tilt upward while slowly zooming in", params: { fromScale: 112, toScale: 132, fromX: 0, toX: 0, fromY: 70, toY: -60, fromRot: -1.5, toRot: 1.5 },
  },
];
