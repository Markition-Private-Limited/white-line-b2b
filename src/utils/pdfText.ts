import type { jsPDF } from "jspdf";

const ARABIC_RE = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const SCALE = 4;

export interface PdfTextOptions {
  size: number;
  bold?: boolean;
  color?: [number, number, number];
  /** Wrap width in mm. */
  maxWidth?: number;
  align?: "left" | "right";
}

/**
 * Draws user-supplied text into a jsPDF page and returns the vertical space it used (mm).
 *
 * jsPDF's built-in fonts have no Arabic glyphs and do not shape or reorder right-to-left text, so
 * text that contains Arabic is rendered by the browser onto a canvas (which shapes it correctly
 * with the page's Noto Sans Arabic / system font) and placed as an image. Latin-only text stays
 * real, selectable PDF text.
 */
export function drawPdfText(pdf: jsPDF, value: unknown, x: number, y: number, options: PdfTextOptions): number {
  const text = value == null || value === "" ? "—" : String(value);
  const { size, bold = false, color = [31, 41, 55], maxWidth, align = "left" } = options;
  const lineHeight = size * 0.5;

  pdf.setFont("helvetica", bold ? "bold" : "normal");
  pdf.setFontSize(size);
  pdf.setTextColor(color[0], color[1], color[2]);

  if (!ARABIC_RE.test(text) || typeof document === "undefined") {
    const lines = (maxWidth ? pdf.splitTextToSize(text, maxWidth) : [text]) as string[];
    pdf.text(lines, x, y, { align });
    return lines.length * lineHeight;
  }

  const pxPerMm = 3.7795 * SCALE;
  const fontPx = size * 1.333 * SCALE;
  const font = `${bold ? "700" : "400"} ${fontPx}px 'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif`;
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return lineHeight;
  probe.font = font;

  // Greedy word wrap using the canvas's own measurements.
  const limitPx = (maxWidth ?? 90) * pxPerMm;
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && probe.measureText(candidate).width > limitPx) { lines.push(current); current = word; } else { current = candidate; }
  }
  if (current) lines.push(current);

  const widest = Math.min(Math.max(...lines.map((l) => probe.measureText(l).width)), limitPx);
  const lineHeightPx = fontPx * 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(widest) + 2;
  canvas.height = Math.ceil(lineHeightPx * lines.length);
  const ctx = canvas.getContext("2d");
  if (!ctx) return lineHeight;
  ctx.font = font;
  ctx.fillStyle = `rgb(${color.join(",")})`;
  ctx.textBaseline = "middle";
  // Arabic paragraphs read right to left: lines are flush right inside the box.
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  lines.forEach((line, i) => ctx.fillText(line, canvas.width - 1, lineHeightPx * i + lineHeightPx / 2));

  const widthMm = canvas.width / pxPerMm;
  const heightMm = canvas.height / pxPerMm;
  const left = align === "right" ? x - widthMm : x;
  pdf.addImage(canvas.toDataURL("image/png"), "PNG", left, y - size * 0.35, widthMm, heightMm);
  return heightMm;
}
