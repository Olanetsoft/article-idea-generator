/**
 * Client-side PDF signing and export utility.
 *
 * Handles:
 * - Direct data URL decoding without fetch() (avoids Service Worker / CSP failures)
 * - Universal image embedding (PNG, JPEG, WebP, GIF, SVG, AVIF via canvas fallback)
 * - Vector checkmark drawing (fixes WinAnsi encoding crash on "✓")
 * - Unicode-safe text rendering (sanitizes bidi/NBSP marks; falls back to high-DPI canvas PNG)
 * - Encrypted / permissions-protected / non-standard / rotated PDFs via PDF.js fallback
 */

import type { PDFDocument as PDFDocumentType, PDFPage } from "pdf-lib";
import type { ToolType } from "./constants";

export interface PlacedElement {
  id: string;
  type: ToolType;
  /** X position in unscaled PDF points (top-left origin, matching zoom=1 viewport) */
  x: number;
  /** Y position in unscaled PDF points (top-left origin, matching zoom=1 viewport) */
  y: number;
  /** Width in unscaled PDF points */
  width: number;
  /** Height in unscaled PDF points */
  height: number;
  /** 1-based page number */
  page: number;
  content: string;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  strokeWidth?: number;
  rotation?: number;
}

/**
 * Decode a data: URL directly into raw bytes without calling fetch().
 * Using fetch() on data: URLs can fail in production when intercepted by a
 * Service Worker (e.g. Workbox cross-origin catch-all routes) or strict CSP.
 */
export function decodeDataUrl(dataUrl: string): {
  mimeType: string;
  bytes: Uint8Array;
} {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex === -1) {
    throw new Error("Invalid data URL");
  }

  const header = dataUrl.slice(5, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const parts = header.split(";");
  const mimeType = (parts[0] || "application/octet-stream").toLowerCase();
  const isBase64 = parts.some((p) => p.toLowerCase() === "base64");

  if (isBase64) {
    const cleanBase64 = payload.replace(/\s/g, "");
    const binaryString = atob(cleanBase64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return { mimeType, bytes };
  }

  const decoded = decodeURIComponent(payload);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) {
    bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return { mimeType, bytes };
}

/**
 * Strip invisible Unicode directional/BOM markers and normalize special spaces
 * (which Date.prototype.toLocaleDateString() can insert in certain locales)
 * so standard WinAnsi fonts can encode common dates and text cleanly.
 */
export function sanitizeForWinAnsi(text: string): string {
  return text
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u00A0\u202F\u2007]/g, " ")
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\t/g, "  ");
}

/**
 * Parse a CSS color string (#RGB, #RRGGBB, rgb(), rgba()) into normalized
 * [r, g, b] channels in [0, 1]. Never returns NaN or out-of-range values.
 */
export function parseColorChannels(
  color: string | undefined,
  fallback: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  if (!color) return fallback;
  const trimmed = color.trim();

  const clamp01 = (v: number) =>
    Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

  if (trimmed.startsWith("rgb")) {
    const match = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (match) {
      return [
        clamp01(parseInt(match[1], 10) / 255),
        clamp01(parseInt(match[2], 10) / 255),
        clamp01(parseInt(match[3], 10) / 255),
      ];
    }
    return fallback;
  }

  if (trimmed.startsWith("#")) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [clamp01(r / 255), clamp01(g / 255), clamp01(b / 255)];
      }
    }
  }

  return fallback;
}

/**
 * Rasterize any browser-supported image data URL (WebP, GIF, SVG, AVIF, BMP,
 * or non-standard PNG/JPEG) into standard 8-bit PNG bytes via an offscreen canvas.
 */
async function rasterizeDataUrlToPngBytes(
  dataUrl: string,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const width = Math.max(1, img.naturalWidth || img.width || 300);
        const height = Math.max(1, img.naturalHeight || img.height || 150);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not initialize 2D canvas context"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const pngDataUrl = canvas.toDataURL("image/png");
        canvas.width = 0;
        canvas.height = 0;
        resolve(decodeDataUrl(pngDataUrl).bytes);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Failed to decode image data"));
    img.src = dataUrl;
  });
}

/**
 * Embed any image data URL into a PDFDocument safely without fetch().
 */
async function embedImageDataUrl(pdfDoc: PDFDocumentType, dataUrl: string) {
  const { mimeType, bytes } = decodeDataUrl(dataUrl);

  if (mimeType === "image/png") {
    try {
      return await pdfDoc.embedPng(bytes);
    } catch {
      const pngBytes = await rasterizeDataUrlToPngBytes(dataUrl);
      return await pdfDoc.embedPng(pngBytes);
    }
  }

  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    try {
      return await pdfDoc.embedJpg(bytes);
    } catch {
      const pngBytes = await rasterizeDataUrlToPngBytes(dataUrl);
      return await pdfDoc.embedPng(pngBytes);
    }
  }

  // WebP, GIF, SVG, BMP, AVIF, etc. -> convert to standard PNG via canvas
  const pngBytes = await rasterizeDataUrlToPngBytes(dataUrl);
  return await pdfDoc.embedPng(pngBytes);
}

/**
 * Render Unicode text that cannot be encoded in WinAnsi to a crisp high-DPI
 * transparent PNG so international names, symbols, and emojis never fail export.
 */
function renderUnicodeTextToPngBytes(
  text: string,
  width: number,
  height: number,
  fontSize: number,
  options: { bold?: boolean; centered?: boolean; paddingX?: number },
): Uint8Array {
  const scale = 3;
  const safeWidth = Math.max(1, Math.ceil(width));
  const safeHeight = Math.max(1, Math.ceil(height));
  const canvas = document.createElement("canvas");
  canvas.width = safeWidth * scale;
  canvas.height = safeHeight * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context for text");
  }

  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, safeWidth, safeHeight);
  ctx.fillStyle = "#000000";
  ctx.font = `${options.bold ? "bold " : ""}${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  ctx.textBaseline = "middle";

  if (options.centered) {
    ctx.textAlign = "center";
    ctx.fillText(text, safeWidth / 2, safeHeight / 2);
  } else {
    ctx.textAlign = "left";
    ctx.fillText(text, options.paddingX ?? 4, safeHeight / 2);
  }

  const pngDataUrl = canvas.toDataURL("image/png");
  canvas.width = 0;
  canvas.height = 0;
  return decodeDataUrl(pngDataUrl).bytes;
}

/**
 * Rebuild a PDF into a clean unencrypted upright PDFDocument by rendering each
 * page with pdfjs-dist. Used as a fallback when pdf-lib cannot load/save the
 * source PDF directly (e.g. encrypted/permissions-locked PDFs, malformed xrefs,
 * or pages with non-zero /Rotate transforms).
 */
async function rebuildPdfWithPdfJs(
  sourceBytes: ArrayBuffer,
  PDFDocument: typeof import("pdf-lib").PDFDocument,
): Promise<PDFDocumentType> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(sourceBytes.slice(0)),
    isEvalSupported: false,
  });
  const srcPdf = await loadingTask.promise;

  try {
    const outDoc = await PDFDocument.create();

    for (let pageNum = 1; pageNum <= srcPdf.numPages; pageNum++) {
      const srcPage = await srcPdf.getPage(pageNum);
      try {
        const baseViewport = srcPage.getViewport({ scale: 1 });
        const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
        // 2x DPI for sharp text, capped at 2400px longest side to stay memory-safe
        const renderScale = Math.min(2, 2400 / maxDim);
        const renderViewport = srcPage.getViewport({ scale: renderScale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(renderViewport.width));
        canvas.height = Math.max(1, Math.round(renderViewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Could not initialize 2D canvas context");
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await srcPage.render({
          canvasContext: ctx,
          viewport: renderViewport,
        }).promise;

        const jpgDataUrl = canvas.toDataURL("image/jpeg", 0.92);
        canvas.width = 0;
        canvas.height = 0;

        const { bytes: jpgBytes } = decodeDataUrl(jpgDataUrl);
        const embeddedPage = await outDoc.embedJpg(jpgBytes);
        const outPage = outDoc.addPage([
          baseViewport.width,
          baseViewport.height,
        ]);
        outPage.drawImage(embeddedPage, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      } finally {
        srcPage.cleanup();
      }
    }

    return outDoc;
  } finally {
    await srcPdf.destroy();
  }
}

/**
 * Draw all placed elements onto a PDFDocument and serialize it to bytes.
 */
async function applyElementsAndSave(
  pdfDoc: PDFDocumentType,
  elements: PlacedElement[],
  pdfLib: typeof import("pdf-lib"),
): Promise<Uint8Array> {
  const { rgb, StandardFonts, LineCapStyle } = pdfLib;
  const pages = pdfDoc.getPages();

  let helveticaFont: Awaited<ReturnType<PDFDocumentType["embedFont"]>> | null =
    null;
  let helveticaBoldFont: Awaited<
    ReturnType<PDFDocumentType["embedFont"]>
  > | null = null;

  const getFont = async (bold = false) => {
    if (bold) {
      if (!helveticaBoldFont) {
        helveticaBoldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      }
      return helveticaBoldFont;
    }
    if (!helveticaFont) {
      helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    }
    return helveticaFont;
  };

  const toRgb = (color?: string, fallback?: [number, number, number]) => {
    const [r, g, b] = parseColorChannels(color, fallback);
    return rgb(r, g, b);
  };

  const drawTextSafely = async (
    page: PDFPage,
    rawText: string,
    rect: { x: number; y: number; width: number; height: number },
    fontSize: number,
    options: { bold?: boolean; centered?: boolean; paddingX?: number } = {},
  ) => {
    const cleaned = sanitizeForWinAnsi(rawText);
    if (!cleaned.trim()) return;

    const font = await getFont(options.bold);
    let canEncodeWinAnsi = true;
    try {
      font.encodeText(cleaned);
    } catch {
      canEncodeWinAnsi = false;
    }

    if (canEncodeWinAnsi) {
      let textX = rect.x + (options.paddingX ?? 4);
      if (options.centered) {
        const textWidth = font.widthOfTextAtSize(cleaned, fontSize);
        textX = rect.x + Math.max(0, (rect.width - textWidth) / 2);
      }
      const textY = rect.y + (rect.height - fontSize * 0.72) / 2;
      page.drawText(cleaned, {
        x: textX,
        y: textY,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
    } else {
      const pngBytes = renderUnicodeTextToPngBytes(
        cleaned,
        rect.width,
        rect.height,
        fontSize,
        options,
      );
      const textImg = await pdfDoc.embedPng(pngBytes);
      page.drawImage(textImg, {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      });
    }
  };

  for (const element of elements) {
    const page = pages[element.page - 1];
    if (!page) continue;

    // Respect CropBox origin & dimensions so coordinates align with PDF.js viewport
    const cropBox = page.getCropBox();
    const x = cropBox.x + element.x;
    const y = cropBox.y + cropBox.height - (element.y + element.height);
    const width = Math.max(1, element.width);
    const height = Math.max(1, element.height);

    if (
      (element.type === "signature" || element.type === "image") &&
      element.content.startsWith("data:")
    ) {
      const image = await embedImageDataUrl(pdfDoc, element.content);
      // Match CSS `object-contain` used in the editor preview
      const imgAspect = image.width / Math.max(1, image.height);
      const boxAspect = width / Math.max(1, height);
      let drawWidth = width;
      let drawHeight = height;
      if (imgAspect > boxAspect) {
        drawHeight = width / imgAspect;
      } else {
        drawWidth = height * imgAspect;
      }
      const drawX = x + (width - drawWidth) / 2;
      const drawY = y + (height - drawHeight) / 2;

      page.drawImage(image, {
        x: drawX,
        y: drawY,
        width: drawWidth,
        height: drawHeight,
      });
    } else if (element.type === "text" || element.type === "date") {
      await drawTextSafely(
        page,
        element.content,
        { x, y, width, height },
        element.fontSize || 14,
        { paddingX: 6 },
      );
    } else if (element.type === "checkbox") {
      // Draw a crisp vector checkmark (WinAnsi cannot encode U+2713 "✓")
      const stroke = Math.max(1.5, Math.min(width, height) * 0.14);
      const checkColor = rgb(0.086, 0.639, 0.29);
      const startX = x + width * 0.2;
      const startY = y + height * 0.5;
      const midX = x + width * 0.42;
      const midY = y + height * 0.25;
      const endX = x + width * 0.82;
      const endY = y + height * 0.78;

      page.drawLine({
        start: { x: startX, y: startY },
        end: { x: midX, y: midY },
        thickness: stroke,
        color: checkColor,
        lineCap: LineCapStyle.Round,
      });
      page.drawLine({
        start: { x: midX, y: midY },
        end: { x: endX, y: endY },
        thickness: stroke,
        color: checkColor,
        lineCap: LineCapStyle.Round,
      });
    } else if (element.type === "highlight") {
      page.drawRectangle({
        x,
        y,
        width,
        height,
        color: toRgb(element.color || "rgba(255, 255, 0, 0.4)", [1, 1, 0]),
        opacity: 0.4,
      });
    } else if (element.type === "circle") {
      const radiusX = width / 2;
      const radiusY = height / 2;
      page.drawEllipse({
        x: x + radiusX,
        y: y + radiusY,
        xScale: radiusX,
        yScale: radiusY,
        borderColor: toRgb(element.color || "#FF0000", [1, 0, 0]),
        borderWidth: element.strokeWidth || 2,
      });
    } else if (element.type === "rectangle") {
      page.drawRectangle({
        x,
        y,
        width,
        height,
        borderColor: toRgb(element.color || "#0000FF", [0, 0, 1]),
        borderWidth: element.strokeWidth || 2,
      });
    } else if (element.type === "line" || element.type === "strikethrough") {
      const fallback: [number, number, number] =
        element.type === "strikethrough" ? [1, 0, 0] : [0, 0, 0];
      page.drawLine({
        start: { x, y: y + height / 2 },
        end: { x: x + width, y: y + height / 2 },
        color: toRgb(element.color, fallback),
        thickness: element.strokeWidth || 2,
      });
    } else if (element.type === "arrow") {
      const color = toRgb(element.color || "#000000", [0, 0, 0]);
      const thickness = element.strokeWidth || 2;
      const arrowSize = Math.min(10, width * 0.4, height * 0.8);
      const endX = x + width;
      const midY = y + height / 2;

      page.drawLine({
        start: { x, y: midY },
        end: { x: Math.max(x, endX - arrowSize * 0.5), y: midY },
        color,
        thickness,
      });
      page.drawLine({
        start: { x: endX - arrowSize, y: midY + arrowSize / 2 },
        end: { x: endX, y: midY },
        color,
        thickness,
        lineCap: LineCapStyle.Round,
      });
      page.drawLine({
        start: { x: endX - arrowSize, y: midY - arrowSize / 2 },
        end: { x: endX, y: midY },
        color,
        thickness,
        lineCap: LineCapStyle.Round,
      });
    } else if (element.type === "initials") {
      await drawTextSafely(
        page,
        element.content,
        { x, y, width, height },
        element.fontSize || 24,
        { bold: true, centered: true },
      );
    } else if (element.type === "fullname") {
      await drawTextSafely(
        page,
        element.content,
        { x, y, width, height },
        element.fontSize || 14,
        { paddingX: 6 },
      );
    }
  }

  return pdfDoc.save();
}

/**
 * Save a PDF with all placed elements baked in.
 *
 * Uses a vector-preserving pdf-lib path first, and automatically falls back to
 * rebuilding the pages via pdfjs-dist if the source PDF is encrypted, uses
 * non-standard syntax pdf-lib cannot parse/save, or has rotated annotated pages.
 */
export async function saveSignedPdf(
  pdfFile: File,
  elements: PlacedElement[],
): Promise<Uint8Array> {
  const pdfLib = await import("pdf-lib");
  const { PDFDocument } = pdfLib;
  const existingPdfBytes = await pdfFile.arrayBuffer();

  // Fast lossless vector path
  let needsFallback = false;
  try {
    const pdfDoc = await PDFDocument.load(existingPdfBytes, {
      updateMetadata: false,
    });

    // Check if any annotated page has a non-zero /Rotate transform
    const pages = pdfDoc.getPages();
    const hasRotatedAnnotatedPage = elements.some((el) => {
      const page = pages[el.page - 1];
      if (!page) return false;
      const angle = ((page.getRotation().angle % 360) + 360) % 360;
      return angle !== 0;
    });

    if (hasRotatedAnnotatedPage) {
      needsFallback = true;
    } else {
      return await applyElementsAndSave(pdfDoc, elements, pdfLib);
    }
  } catch (vectorError) {
    console.warn(
      "Direct pdf-lib save failed, falling back to PDF.js rebuild:",
      vectorError,
    );
    needsFallback = true;
  }

  if (needsFallback) {
    const rebuiltDoc = await rebuildPdfWithPdfJs(existingPdfBytes, PDFDocument);
    return await applyElementsAndSave(rebuiltDoc, elements, pdfLib);
  }

  throw new Error("Failed to save PDF");
}
