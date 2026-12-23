/**
 * Tool-related types
 */

export type ToolIcon =
  | "document"
  | "calculator"
  | "chart"
  | "clock"
  | "qrcode"
  | "text"
  | "code"
  | "link"
  | "photograph"
  | "pencil"
  | "scissors"
  | "gift";

export type ToolCategory = "writing" | "media" | "links" | "utilities";

export interface ToolCategoryMeta {
  id: ToolCategory;
  label: string;
  description: string;
}

export interface Tool {
  id: string;
  nameKey: string;
  descriptionKey: string;
  href: string;
  icon: ToolIcon;
  category: ToolCategory;
  available: boolean;
  /** Opens in a new tab when linking to an external partner/companion tool */
  external?: boolean;
  /** Ordered IDs of contextually relevant next-step tools */
  relatedToolIds?: string[];
}

export interface ToolCardProps {
  nameKey: string;
  descriptionKey: string;
  href: string;
  icon: ToolIcon;
  category?: ToolCategory;
  available?: boolean;
  external?: boolean;
}
