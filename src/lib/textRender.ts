import { clamp, type TextProps } from "./types";
import { hexToRgba } from "./utils";

interface LineLayout {
  text: string;
  width: number;
}

function fontString(text: TextProps, px: number): string {
  return `${text.italic ? "italic " : ""}${text.fontWeight} ${px}px ${text.fontFamily}`;
}

function wrapText(ctx: CanvasRenderingContext2D, content: string, maxWidth: number): string[] {
  const paragraphs = content.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) current = test;
      else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Draw a text layer on a transparent canvas (virtual stage size). Used by the WebGL layer uploader
 * and the offline exporter, so preview and export share identical typography and animation.
 */
export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  props: TextProps,
  localTime: number,
  duration: number,
): void {
  ctx.clearRect(0, 0, W, H);
  const progress = clamp(localTime / Math.max(0.001, duration), 0, 1);
  const px = props.fontSize * (W / 1920);
  let content = props.content;
  if (props.uppercase) content = content.toUpperCase();
  if (props.typewriter) {
    const count = Math.floor(progress * (content.length + Math.max(2, duration * 5)));
    content = content.slice(0, Math.min(content.length, count));
  }
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const font = fontString(props, px);
  ctx.font = font;
  // letterSpacing is supported in modern browsers; ignore where unavailable.
  const anyCtx = ctx as unknown as { letterSpacing?: string };
  const spacing = props.letterSpacing * (W / 1920);
  try {
    anyCtx.letterSpacing = `${spacing}px`;
  } catch {
    // Optional API.
  }
  // Force a temporary font application after letterSpacing.
  ctx.font = font;

  const maxWidth = W * 0.86;
  const rawLines = wrapText(ctx, content, maxWidth);
  const lineH = px * props.lineHeight;
  const extraSpacing = spacing * Math.max(0, (rawLines[0]?.length ?? 1) - 1);
  const widths = rawLines.map((l) => Math.min(maxWidth, ctx.measureText(l).width + (spacing ? spacing * Math.max(0, l.length - 1) : 0)));
  void extraSpacing;
  const blockW = Math.max(1, ...widths);
  const blockH = Math.max(lineH, rawLines.length * lineH);
  const pad = props.padding * (W / 1920);
  const boxW = blockW + pad * 2;
  const boxH = blockH + pad * 1.2;
  const cx = W / 2;
  const cy = H / 2;
  const boxX = props.align === "left" ? cx - boxW / 2 : props.align === "right" ? cx - boxW / 2 : cx - boxW / 2;

  // Background box.
  if (props.bgOpacity > 0.001) {
    ctx.fillStyle = hexToRgba(props.bgColor, props.bgOpacity);
    roundRect(ctx, boxX, cy - boxH / 2, boxW, boxH, Math.max(6, px * 0.16));
    ctx.fill();
  }

  // Accent bar for left-aligned lower thirds.
  if (props.align === "left" && props.accentColor) {
    ctx.fillStyle = props.accentColor;
    roundRect(ctx, boxX, cy - boxH / 2, Math.max(5, px * 0.07), boxH, Math.max(3, px * 0.035));
    ctx.fill();
  }

  if (props.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.72)";
    ctx.shadowBlur = Math.max(6, px * 0.16);
    ctx.shadowOffsetY = Math.max(3, px * 0.055);
  } else {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  const karaoke = Boolean(props.karaoke) && props.accentColor;
  const allWords = rawLines.join(" ").split(/\s+/).filter(Boolean);
  const karaokeIndex = karaoke ? Math.floor(progress * allWords.length * 1.05) : -1;

  let wordCounter = 0;
  ctx.textBaseline = "middle";
  rawLines.forEach((line, i) => {
    const y = cy - blockH / 2 + lineH * (i + 0.5);
    const width = widths[i];
    let x = props.align === "left" ? cx - blockW / 2 : props.align === "right" ? cx + blockW / 2 - width : cx - width / 2;
    if (karaoke && props.accentColor) {
      // Draw word by word so words already spoken get the accent color.
      ctx.textAlign = "left";
      const words = line.split(/\s+/).filter(Boolean);
      for (const word of words) {
        const w = ctx.measureText(word).width;
        ctx.fillStyle = wordCounter <= karaokeIndex ? props.accentColor : props.color;
        ctx.fillText(word, x, y);
        wordCounter += 1;
        x += w + spacing + ctx.measureText(" ").width;
      }
    } else {
      ctx.fillStyle = props.color;
      ctx.fillText(line, x, y);
    }
  });
  ctx.restore();
}

export function textLayerLines(props: TextProps, W: number, H: number): number {
  const px = props.fontSize * (W / 1920);
  const charsPerLine = Math.max(8, Math.floor((W * 0.84) / Math.max(1, px * 0.56)));
  return Math.max(1, Math.ceil(props.content.length / charsPerLine));
}
