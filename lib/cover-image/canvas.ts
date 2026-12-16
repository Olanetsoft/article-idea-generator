// ============================================================================
// Cover Image Generator - Canvas Drawing Utilities
// ============================================================================

import type { CoverSettings, Font } from "./constants";
import { SIZE_PRESETS, GRADIENT_PRESETS, DEV_ICONS, FONTS } from "./constants";
import type { BackgroundSettings, ImageFilters } from "./editor-types";
import { drawPattern } from "./patterns";

type CanvasContext = CanvasRenderingContext2D;

const MIN_CUSTOM_DIMENSION = 100;
const MAX_CUSTOM_DIMENSION = 4000;

function clampDimension(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(MAX_CUSTOM_DIMENSION, Math.max(MIN_CUSTOM_DIMENSION, Math.round(value)));
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get current size dimensions from settings
 */
export function getCurrentSize(settings: CoverSettings): {
  width: number;
  height: number;
  name: string;
} {
  if (settings.sizePreset === "custom") {
    return {
      width: clampDimension(settings.customWidth, 1600),
      height: clampDimension(settings.customHeight, 900),
      name: "Custom",
    };
  }
  const preset = SIZE_PRESETS.find((s) => s.id === settings.sizePreset);
  return preset || SIZE_PRESETS[0];
}

/**
 * Get gradient CSS string for preview
 */
export function getGradientCSS(settings: CoverSettings): string {
  if (settings.useCustomGradient) {
    return `linear-gradient(${settings.gradientAngle}deg, ${settings.customGradientStart} 0%, ${settings.customGradientEnd} 100%)`;
  }

  const gradient = GRADIENT_PRESETS.find(
    (g) => g.id === settings.gradientPreset,
  );
  if (!gradient) return "linear-gradient(135deg, #667eea 0%, #764ba2 100%)";

  const colorStops =
    gradient.colors.length === 2
      ? `${gradient.colors[0]} 0%, ${gradient.colors[1]} 100%`
      : `${gradient.colors[0]} 0%, ${gradient.colors[1]} 50%, ${gradient.colors[2]} 100%`;

  return `linear-gradient(${settings.gradientAngle}deg, ${colorStops})`;
}

/**
 * Adjust hex color brightness
 */
export function adjustColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/**
 * Get font configuration by ID
 */
export function getFontById(fontId: string): Font {
  return FONTS.find((f) => f.id === fontId) || FONTS[0];
}

/**
 * Build CSS/Canvas filter string from image filter settings
 */
function buildImageFilterString(filters?: ImageFilters): string {
  if (!filters) return "none";
  const parts: string[] = [];
  if (filters.brightness !== 100) parts.push(`brightness(${filters.brightness}%)`);
  if (filters.contrast !== 100) parts.push(`contrast(${filters.contrast}%)`);
  if (filters.saturation !== 100) parts.push(`saturate(${filters.saturation}%)`);
  if (filters.blur > 0) parts.push(`blur(${filters.blur}px)`);
  if (filters.grayscale > 0) parts.push(`grayscale(${filters.grayscale}%)`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

function addRoundedRectPath(
  ctx: CanvasContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }
}

// ============================================================================
// Canvas Drawing Functions
// ============================================================================

/**
 * Draw gradient background on canvas matching CSS linear-gradient angle
 */
function drawGradientBackground(
  ctx: CanvasContext,
  settings: CoverSettings,
  width: number,
  height: number,
): void {
  const gradient = settings.useCustomGradient
    ? { colors: [settings.customGradientStart, settings.customGradientEnd] }
    : GRADIENT_PRESETS.find((g) => g.id === settings.gradientPreset);

  if (!gradient) return;

  // CSS linear-gradient angles measure clockwise from north (0deg = bottom-to-top)
  const rad = (settings.gradientAngle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const halfLen = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;

  const x1 = width / 2 - dx * halfLen;
  const y1 = height / 2 - dy * halfLen;
  const x2 = width / 2 + dx * halfLen;
  const y2 = height / 2 + dy * halfLen;

  const grd = ctx.createLinearGradient(x1, y1, x2, y2);
  gradient.colors.forEach((color, index) => {
    grd.addColorStop(index / (gradient.colors.length - 1), color);
  });

  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draw uploaded or preset background image with object-cover, filters, and overlay.
 * Returns true if the image drew successfully, false otherwise.
 */
async function drawBackgroundImage(
  ctx: CanvasContext,
  backgroundSettings: BackgroundSettings,
  width: number,
  height: number,
): Promise<boolean> {
  if (backgroundSettings.type !== "image" || !backgroundSettings.image) {
    return false;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;
      if (!imgW || !imgH) {
        resolve(false);
        return;
      }

      // Expand slightly when blurred so blur edges don't feather transparently
      const blurPad =
        backgroundSettings.imageFilters?.blur > 0
          ? backgroundSettings.imageFilters.blur * 2
          : 0;
      const targetW = width + blurPad * 2;
      const targetH = height + blurPad * 2;

      // object-cover scaling
      const scale = Math.max(targetW / imgW, targetH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = (width - drawW) / 2;
      const drawY = (height - drawH) / 2;

      ctx.save();
      ctx.filter = buildImageFilterString(backgroundSettings.imageFilters);
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Color overlay
      if (backgroundSettings.overlay?.enabled) {
        ctx.save();
        ctx.fillStyle = backgroundSettings.overlay.color;
        ctx.globalAlpha = Math.max(
          0,
          Math.min(1, backgroundSettings.overlay.opacity),
        );
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = backgroundSettings.image!;
  });
}

/**
 * Draw card overlay for card theme
 */
function drawCardOverlay(
  ctx: CanvasContext,
  width: number,
  height: number,
): void {
  const cardPadding = 40;
  const cardWidth = width - cardPadding * 2;
  const cardHeight = height - cardPadding * 2;

  ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
  addRoundedRectPath(ctx, cardPadding, cardPadding, cardWidth, cardHeight, 20);
  ctx.fill();
}

/**
 * Calculate icon position based on theme
 */
function getIconPosition(
  settings: CoverSettings,
  width: number,
  height: number,
  iconSize: number,
): { x: number; y: number } {
  switch (settings.theme) {
    case "modern":
      return { x: settings.padding, y: height / 2 - iconSize / 2 };
    case "corner":
      return { x: width - settings.padding - iconSize, y: settings.padding };
    default:
      return { x: width / 2 - iconSize / 2, y: settings.padding + 20 };
  }
}

/**
 * Draw icon or custom logo on canvas
 */
async function drawIcon(
  ctx: CanvasContext,
  settings: CoverSettings,
  currentFont: Font,
  width: number,
  height: number,
): Promise<void> {
  const iconSize = settings.logoSize;
  const { x: iconX, y: iconY } = getIconPosition(
    settings,
    width,
    height,
    iconSize,
  );

  if (settings.customLogo) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const naturalW = img.naturalWidth || iconSize;
        const naturalH = img.naturalHeight || iconSize;
        const scale = Math.min(iconSize / naturalW, iconSize / naturalH);
        const drawW = naturalW * scale;
        const drawH = naturalH * scale;
        const drawX = iconX + (iconSize - drawW) / 2;
        const drawY = iconY + (iconSize - drawH) / 2;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = settings.customLogo!;
    });
  }

  if (settings.devIcon !== "none") {
    const icon = DEV_ICONS.find((i) => i.id === settings.devIcon);
    if (icon?.icon) {
      ctx.save();

      // Draw circle background
      ctx.fillStyle = "rgba(255,255,255,0.2)";
      ctx.beginPath();
      ctx.arc(
        iconX + iconSize / 2,
        iconY + iconSize / 2,
        iconSize / 2,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // Draw icon text (first 2 chars as fallback)
      ctx.fillStyle = settings.textColor;
      ctx.font = `700 ${iconSize * 0.4}px ${currentFont.family}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        icon.name.substring(0, 2).toUpperCase(),
        iconX + iconSize / 2,
        iconY + iconSize / 2,
      );

      ctx.restore();
    }
  }
}

/**
 * Calculate text position and alignment based on theme
 */
function getTextConfig(
  settings: CoverSettings,
  width: number,
  height: number,
): { x: number; startY: number; align: CanvasTextAlign; maxWidth: number } {
  const padding = settings.padding;
  const maxWidth = Math.max(100, width - padding * 2);
  const hasIcon = Boolean(settings.devIcon !== "none" || settings.customLogo);

  switch (settings.theme) {
    case "modern": {
      const leftOffset = hasIcon ? settings.logoSize + 40 : 0;
      return {
        x: padding + leftOffset,
        startY: height / 2,
        align: "left",
        maxWidth: Math.max(100, maxWidth - leftOffset),
      };
    }
    case "corner":
      return {
        x: padding,
        startY: height - padding,
        align: "left",
        maxWidth,
      };
    case "bold":
      return {
        x: width / 2,
        startY: hasIcon ? settings.padding + settings.logoSize + 50 : height / 2,
        align: "center",
        maxWidth,
      };
    default: {
      const x =
        settings.textAlign === "center"
          ? width / 2
          : settings.textAlign === "right"
            ? width - padding
            : padding;
      const startY = hasIcon
        ? settings.padding + settings.logoSize + 50
        : height / 2;
      return { x, startY, align: settings.textAlign, maxWidth };
    }
  }
}

/**
 * Wrap text to fit within max width (preserving explicit line breaks)
 */
function wrapText(
  ctx: CanvasContext,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(" ");
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

/**
 * Draw text content on canvas
 */
async function drawText(
  ctx: CanvasContext,
  settings: CoverSettings,
  currentFont: Font,
  width: number,
  height: number,
): Promise<void> {
  const {
    x: textX,
    startY,
    align,
    maxWidth,
  } = getTextConfig(settings, width, height);
  const fontSize =
    settings.theme === "bold" ? settings.fontSize * 1.3 : settings.fontSize;
  const lineHeight = fontSize * 1.2;
  const hasIcon = Boolean(settings.devIcon !== "none" || settings.customLogo);

  // Set up font and measure title lines
  ctx.font = `${currentFont.weight} ${fontSize}px ${currentFont.family}`;
  ctx.textAlign = align;
  ctx.fillStyle = settings.textColor;

  const titleLines = wrapText(ctx, settings.title, maxWidth);

  // Measure wrapped subtitle lines
  const subtitleFontSize = fontSize * 0.4;
  const subtitleLineHeight = subtitleFontSize * 1.35;
  let subtitleLines: string[] = [];
  if (settings.subtitle) {
    ctx.font = `400 ${subtitleFontSize}px ${currentFont.family}`;
    subtitleLines = wrapText(ctx, settings.subtitle, maxWidth);
  }

  // Calculate total block height for vertical positioning
  const authorFontSize = fontSize * 0.35;
  let totalHeight = titleLines.length * lineHeight;
  if (subtitleLines.length > 0) {
    totalHeight += 12 + subtitleLines.length * subtitleLineHeight;
  }
  if (settings.showAuthor && settings.author) {
    totalHeight += 28 + authorFontSize;
  }

  // Calculate starting baseline Y position
  let currentY: number;
  if (settings.theme === "corner") {
    const minTopY = settings.padding + fontSize * 0.85;
    currentY = Math.max(
      minTopY,
      height - settings.padding - totalHeight + fontSize * 0.85,
    );
  } else if (settings.theme === "modern") {
    currentY = Math.max(
      settings.padding + fontSize * 0.85,
      (height - totalHeight) / 2 + fontSize * 0.85,
    );
  } else if (hasIcon) {
    // Center below the top icon without overlapping it
    const availableTop = startY;
    const availableHeight = Math.max(0, height - settings.padding - availableTop);
    const centeredBelowIcon =
      availableTop + Math.max(0, (availableHeight - totalHeight) / 2) + fontSize * 0.85;
    currentY = Math.max(availableTop + fontSize * 0.85, centeredBelowIcon);
  } else {
    currentY = (height - totalHeight) / 2 + fontSize * 0.85;
  }

  // Restore title font before drawing
  ctx.font = `${currentFont.weight} ${fontSize}px ${currentFont.family}`;

  // Draw title lines based on theme
  if (settings.theme === "outlined") {
    ctx.strokeStyle = settings.textColor;
    ctx.lineWidth = 2;
    for (const line of titleLines) {
      ctx.strokeText(line, textX, currentY);
      currentY += lineHeight;
    }
  } else if (settings.theme === "gradient-text") {
    const gradient = ctx.createLinearGradient(
      0,
      currentY - fontSize,
      0,
      currentY + totalHeight,
    );
    gradient.addColorStop(0, settings.textColor);
    gradient.addColorStop(1, adjustColor(settings.textColor, -50));
    ctx.fillStyle = gradient;
    for (const line of titleLines) {
      ctx.fillText(line, textX, currentY);
      currentY += lineHeight;
    }
  } else {
    for (const line of titleLines) {
      ctx.fillText(line, textX, currentY);
      currentY += lineHeight;
    }
  }

  // Draw wrapped subtitle
  if (subtitleLines.length > 0) {
    currentY += 12;
    ctx.font = `400 ${subtitleFontSize}px ${currentFont.family}`;
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = settings.textColor;
    for (const line of subtitleLines) {
      ctx.fillText(line, textX, currentY);
      currentY += subtitleLineHeight;
    }
    ctx.globalAlpha = 1;
  }

  // Draw author
  if (settings.showAuthor && settings.author) {
    currentY += 28;
    ctx.font = `400 ${authorFontSize}px ${currentFont.family}`;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = settings.textColor;
    ctx.fillText(`by ${settings.author}`, textX, currentY);
    ctx.globalAlpha = 1;
  }
}

// ============================================================================
// Main Drawing Function
// ============================================================================

/**
 * Draw complete cover image on canvas
 */
export async function drawCoverImage(
  canvas: HTMLCanvasElement,
  settings: CoverSettings,
  currentFont: Font,
  backgroundSettings?: BackgroundSettings,
): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  const { width, height } = getCurrentSize(settings);
  canvas.width = width;
  canvas.height = height;

  ctx.save();

  // Clip to rounded corners when border radius is configured
  if (settings.borderRadius > 0) {
    addRoundedRectPath(ctx, 0, 0, width, height, settings.borderRadius);
    ctx.clip();
  }

  // 1. Draw background image (with filters + overlay) or gradient fallback
  const drewImage = backgroundSettings
    ? await drawBackgroundImage(ctx, backgroundSettings, width, height)
    : false;
  if (!drewImage) {
    drawGradientBackground(ctx, settings, width, height);
  }

  // 2. Draw pattern overlay
  if (settings.pattern !== "none") {
    drawPattern(ctx, settings.pattern, width, height, settings.patternOpacity);
  }

  // 3. Draw card overlay for card theme
  if (settings.theme === "card") {
    drawCardOverlay(ctx, width, height);
  }

  // 4. Draw icon or custom logo
  if (settings.devIcon !== "none" || settings.customLogo) {
    await drawIcon(ctx, settings, currentFont, width, height);
  }

  // 5. Draw text content
  await drawText(ctx, settings, currentFont, width, height);

  ctx.restore();
}
