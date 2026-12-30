import type { AudioPreset, CompressorSettings, EQSettings } from "../types";

export const AUDIO_CATEGORIES: { id: AudioPreset["category"]; label: string }[] = [
  { id: "vocal", label: "Vocal & Podcast Chains" },
  { id: "creative", label: "Creative Voice & SFX" },
  { id: "mastering", label: "Mastering & Dynamics" },
  { id: "cleanup", label: "Noise & Cleanup" },
];

type Row = [name: string, description: string, low: number, mid: number, high: number, threshold: number, ratio: number, gate: number, gain: number, reverb: number];

function preset(
  category: AudioPreset["category"],
  index: number,
  [name, description, low, mid, high, threshold, ratio, gate, gain, reverb]: Row,
): AudioPreset {
  const eq: EQSettings = {
    lowGain: low,
    lowFreq: category === "creative" ? 250 : 160,
    midGain: mid,
    midFreq: category === "creative" ? 1800 : 1200,
    midQ: category === "creative" ? 1.4 : 1,
    highGain: high,
    highFreq: category === "creative" ? 4500 : 7000,
  };
  const comp: CompressorSettings = {
    enabled: threshold !== 0,
    threshold: threshold === 0 ? -24 : threshold,
    ratio: ratio === 0 ? 2 : ratio,
    attack: category === "mastering" ? 0.02 : 0.005,
    release: category === "mastering" ? 0.18 : 0.2,
    knee: category === "mastering" ? 8 : 12,
  };
  return {
    id: `audio-${category}-${String(index + 1).padStart(2, "0")}`,
    name,
    category,
    description,
    gainDb: gain,
    pan: 0,
    eq,
    compressor: comp,
    gateDb: gate,
    reverb,
  };
}

const VOCAL: Row[] = [
  ["Broadcast Voice", "Authoritative radio-ready voice", 1.5, 2, 1.5, -22, 3.5, -52, 2.5, 0],
  ["Crisp Dialogue", "Clear film and video dialogue", -1, 3, 2.5, -20, 3, -48, 2, 0],
  ["De-Essed Warmth", "Warm tone with softened sibilance", 2.5, 1, -3, -22, 3, -50, 2, 0],
  ["Studio Condenser", "Polished studio microphone sound", 1, 2, 3, -24, 2.5, -55, 1.5, 0],
  ["Podcast Host", "Full, friendly spoken-word chain", 2, 2.5, 1, -20, 4, -45, 2.5, 0],
  ["Podcast Guest", "Lighter podcast presence", 0.5, 2, 1.5, -21, 3, -46, 2, 0],
  ["YouTube Creator", "Bright and punchy creator voice", 1, 3, 3, -20, 4, -45, 3, 0],
  ["Narration Deep", "Deep documentary narrator", 3.5, 1.5, 0.5, -24, 3, -55, 2.5, 0],
  ["Storyteller Intimate", "Close, soft acoustic storytelling", 1.5, 1, 0.5, -25, 2, -58, 1.5, 6],
  ["Voiceover Trailer", "Huge cinematic trailer voice", 3, 2.5, 1, -26, 5, -50, 4, 10],
];

const CREATIVE: Row[] = [
  ["Telephone", "Narrow band phone call tone", -18, 8, -14, -26, 4, -50, 1, 0],
  ["Radio", "Vintage AM/FM broadcast", -12, 6, -8, -28, 6, -48, 2, 0],
  ["Megaphone", "Honky stadium megaphone", -18, 12, -10, -24, 6, -46, 3, 8],
  ["Underwater", "Muffled submerged sound", -4, -6, -18, -24, 2, -55, 0, 20],
  ["Cathedral Reverb", "Vast stone hall ambience", -2, 0, -2, 0, 0, -60, 0, 72],
  ["Old Timey Radio", "Crackly 1930s receiver", -20, 10, -16, -26, 7, -44, 2, 0],
  ["Walkie Talkie", "Compressed handheld radio", -14, 9, -12, -30, 8, -42, 3, 0],
  ["Robot Vocoder", "Metallic synthetic voice", 4, 8, -4, -28, 8, -45, 2, 12],
  ["Cinema Hall", "Empty movie theater tail", -1, 1, 0, 0, 0, -60, 0, 35],
  ["Dream Echo", "Lush ambient vocal wash", -3, -2, -6, -22, 2, -52, 0, 60],
];

const MASTERING: Row[] = [
  ["Loudness Maximizer", "Loud, controlled final master", 1, 1.5, 2, -24, 8, -70, 6, 0],
  ["Gentle Glue", "Transparent bus compression", 0, 0.5, 0.5, -18, 2, -70, 1.5, 0],
  ["Bass Boost", "Low-end weight and punch", 7, -1, 1, -20, 3, -70, 3, 0],
  ["Punchy Drums", "Transient attack and low punch", 4, 2, 1.5, -22, 5, -70, 3.5, 0],
  ["Warm Vinyl", "Soft analog curve and roll-off", 2.5, 0.5, -2.5, -20, 2.5, -65, 2, 4],
  ["Bright Pop", "Airy modern pop master", -1, 2, 5, -24, 4, -68, 3, 0],
  ["Cinematic Wide", "Dynamic wide soundtrack balance", 2, 1, 2, -20, 3, -68, 2.5, 8],
  ["Club Master", "Dense energetic club sound", 4.5, 2, 3, -26, 8, -70, 5, 0],
  ["Acoustic Natural", "Light-touch acoustic mastering", 0.5, 0.5, 1, -16, 2, -70, 1, 0],
  ["Prism Sparkle", "Excited high-end detail", -1, 1.5, 6, -22, 3, -68, 2.5, 0],
];

const CLEANUP: Row[] = [
  ["Hum Remover", "Cut 60Hz hum and rumble", 0, 0, 0, 0, 0, -58, 0, 0],
  ["Rumble Filter", "Remove low-frequency handling noise", -18, 0, 0, 0, 0, -65, 1, 0],
  ["Hiss Reducer", "Tame high-frequency tape hiss", 0, 0, -10, 0, 0, -42, 1, 0],
  ["Wind Cut", "Reduce low-mid wind buffeting", -12, -3, 0, -20, 2, -40, 0, 0],
  ["Room Tone Clean", "Quiet noisy recordings", 0, 1, 0, -22, 3, -34, 2, 0],
  ["AC Noise Gate", "Strong gate for air-conditioning", 0, 0.5, 0, -20, 3, -30, 2, 0],
  ["Mic Handling", "Reduce thumps and desk knocks", -14, 0, 0, -18, 3, -35, 1, 0],
  ["Conference Room", "Distant meeting room clarity", -2, 3, 1.5, -22, 4, -38, 3, 0],
  ["Field Recording", "Outdoor ambience control", -6, 1.5, -3, -18, 2.5, -36, 1.5, 0],
  ["Interview Rescue", "Salvage quiet or uneven speech", 0.5, 3, 1.5, -30, 5, -40, 6, 0],
];

function build(category: AudioPreset["category"], rows: Row[]): AudioPreset[] {
  return rows.map((row, i) => preset(category, i, row));
}

export const AUDIO_PRESETS: AudioPreset[] = [
  ...build("vocal", VOCAL),
  ...build("creative", CREATIVE),
  ...build("mastering", MASTERING),
  ...build("cleanup", CLEANUP),
];

export const SFX_NAMES = ["Whoosh", "Click", "Ambient Pad", "Metronome", "Riser", "Impact", "Chime", "Sub Drop"] as const;
