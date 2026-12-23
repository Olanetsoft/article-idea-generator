/**
 * Configuration for all tools in the /tools section
 */

import type { Tool, ToolCategory, ToolCategoryMeta, ToolIcon } from "@/types";

export type { Tool, ToolCategory, ToolCategoryMeta, ToolIcon };

export const TOOL_CATEGORIES: ToolCategoryMeta[] = [
  {
    id: "writing",
    label: "Writing & SEO",
    description: "Polish headlines, count words, reading time, and keyword density",
  },
  {
    id: "media",
    label: "Images & Media",
    description: "Create blog cover images and remove image backgrounds in-browser",
  },
  {
    id: "links",
    label: "Links & Sharing",
    description:
      "Shorten URLs with analytics, generate custom QR codes, and share creator support links",
  },
  {
    id: "utilities",
    label: "Documents & Dev",
    description: "Sign PDFs privately in your browser and format JSON cleanly",
  },
];

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  writing: "Writing & SEO",
  media: "Images & Media",
  links: "Links & Sharing",
  utilities: "Documents & Dev",
};

export const tools: Tool[] = [
  {
    id: "cover-image-generator",
    nameKey: "tools.coverImage.name",
    descriptionKey: "tools.coverImage.description",
    href: "/tools/cover-image-generator",
    icon: "photograph",
    category: "media",
    available: true,
    relatedToolIds: [
      "background-remover",
      "title-case-converter",
      "url-shortener",
    ],
  },
  {
    id: "background-remover",
    nameKey: "tools.backgroundRemover.name",
    descriptionKey: "tools.backgroundRemover.description",
    href: "/tools/background-remover",
    icon: "scissors",
    category: "media",
    available: true,
    relatedToolIds: [
      "cover-image-generator",
      "pdf-signer",
      "qr-code-generator",
    ],
  },
  {
    id: "title-case-converter",
    nameKey: "tools.titleCase.name",
    descriptionKey: "tools.titleCase.description",
    href: "/tools/title-case",
    icon: "text",
    category: "writing",
    available: true,
    relatedToolIds: [
      "word-counter",
      "cover-image-generator",
      "url-shortener",
    ],
  },
  {
    id: "word-counter",
    nameKey: "tools.wordCounter.name",
    descriptionKey: "tools.wordCounter.description",
    href: "/tools/word-counter",
    icon: "document",
    category: "writing",
    available: true,
    relatedToolIds: [
      "title-case-converter",
      "cover-image-generator",
      "url-shortener",
    ],
  },
  {
    id: "url-shortener",
    nameKey: "tools.urlShortener.name",
    descriptionKey: "tools.urlShortener.description",
    href: "/tools/url-shortener",
    icon: "link",
    category: "links",
    available: true,
    relatedToolIds: [
      "qr-code-generator",
      "cover-image-generator",
      "word-counter",
    ],
  },
  {
    id: "qr-code-generator",
    nameKey: "tools.qrCode.name",
    descriptionKey: "tools.qrCode.description",
    href: "/tools/qr-code-generator",
    icon: "qrcode",
    category: "links",
    available: true,
    relatedToolIds: [
      "url-shortener",
      "cover-image-generator",
      "pdf-signer",
    ],
  },
  {
    id: "buy-me-a-malt",
    nameKey: "tools.buyMeAMalt.name",
    descriptionKey: "tools.buyMeAMalt.description",
    href: "https://buymeamalt.com/",
    icon: "gift",
    category: "links",
    available: true,
    external: true,
  },
  {
    id: "pdf-signer",
    nameKey: "tools.pdfSigner.name",
    descriptionKey: "tools.pdfSigner.description",
    href: "/tools/pdf-signer",
    icon: "pencil",
    category: "utilities",
    available: true,
    relatedToolIds: [
      "background-remover",
      "qr-code-generator",
      "url-shortener",
    ],
  },
  {
    id: "json-formatter",
    nameKey: "tools.jsonFormatter.name",
    descriptionKey: "tools.jsonFormatter.description",
    href: "/tools/json-formatter",
    icon: "code",
    category: "utilities",
    available: true,
    relatedToolIds: [
      "url-shortener",
      "title-case-converter",
      "word-counter",
    ],
  },
];

/**
 * Returns contextually related available tools for a given tool ID,
 * honoring curated next-step recommendations first and filling remaining
 * slots with same-category tools before falling back to other tools.
 */
export function getRelatedTools(currentToolId: string, maxTools = 3): Tool[] {
  const available = tools.filter(
    (tool) => tool.available && tool.id !== currentToolId,
  );
  const currentTool = tools.find((tool) => tool.id === currentToolId);

  const selected: Tool[] = [];
  const seen = new Set<string>();

  const addIfNew = (tool: Tool | undefined) => {
    if (tool && tool.available && tool.id !== currentToolId && !seen.has(tool.id)) {
      selected.push(tool);
      seen.add(tool.id);
    }
  };

  // 1. Curated next-step tools for this workflow
  if (currentTool?.relatedToolIds) {
    for (const id of currentTool.relatedToolIds) {
      addIfNew(available.find((tool) => tool.id === id));
      if (selected.length >= maxTools) return selected;
    }
  }

  // 2. Same category fallback
  if (currentTool) {
    for (const tool of available) {
      if (tool.category === currentTool.category) {
        addIfNew(tool);
        if (selected.length >= maxTools) return selected;
      }
    }
  }

  // 3. Remaining available tools
  for (const tool of available) {
    addIfNew(tool);
    if (selected.length >= maxTools) break;
  }

  return selected;
}
