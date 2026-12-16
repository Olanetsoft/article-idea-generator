import type { CoverSettings } from "@/lib/cover-image/constants";

export interface SavedTitleItem {
  id: string;
  title: string;
  topic?: string;
  seoEnabled?: boolean;
  createdAt: string;
}

export interface SavedAbstractItem {
  id: string;
  title: string;
  abstract: string;
  createdAt: string;
}

export interface SavedCoverPresetItem {
  id: string;
  name: string;
  title: string;
  settings: Partial<CoverSettings>;
  createdAt: string;
}

export interface SavedWorkspaceData {
  version: 1;
  titles: SavedTitleItem[];
  abstracts: SavedAbstractItem[];
  coverPresets: SavedCoverPresetItem[];
}

export const WORKSPACE_UPDATED_EVENT = "aig-workspace-updated";
const STORAGE_PREFIX = "aig_workspace_v1:";
const MAX_ITEMS_PER_SECTION = 100;

export const EMPTY_WORKSPACE: SavedWorkspaceData = {
  version: 1,
  titles: [],
  abstracts: [],
  coverPresets: [],
};

function getStorageKey(scopeId: string): string {
  return `${STORAGE_PREFIX}${scopeId || "guest"}`;
}

export function createWorkspaceItemId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function sanitizeString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function sanitizeWorkspaceData(raw: unknown): SavedWorkspaceData {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_WORKSPACE, titles: [], abstracts: [], coverPresets: [] };
  }

  const record = raw as Record<string, unknown>;

  const titles: SavedTitleItem[] = Array.isArray(record.titles)
    ? record.titles
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          id: sanitizeString(item.id, 64) || createWorkspaceItemId("title"),
          title: sanitizeString(item.title, 300),
          topic: sanitizeString(item.topic, 200) || undefined,
          seoEnabled: Boolean(item.seoEnabled),
          createdAt:
            sanitizeString(item.createdAt, 64) || new Date().toISOString(),
        }))
        .filter((item) => item.title.length > 0)
        .slice(0, MAX_ITEMS_PER_SECTION)
    : [];

  const abstracts: SavedAbstractItem[] = Array.isArray(record.abstracts)
    ? record.abstracts
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          id: sanitizeString(item.id, 64) || createWorkspaceItemId("abs"),
          title: sanitizeString(item.title, 300),
          abstract: sanitizeString(item.abstract, 4000),
          createdAt:
            sanitizeString(item.createdAt, 64) || new Date().toISOString(),
        }))
        .filter((item) => item.title.length > 0 && item.abstract.length > 0)
        .slice(0, MAX_ITEMS_PER_SECTION)
    : [];

  const coverPresets: SavedCoverPresetItem[] = Array.isArray(record.coverPresets)
    ? record.coverPresets
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => {
          const rawSettings =
            item.settings && typeof item.settings === "object"
              ? { ...(item.settings as Partial<CoverSettings>), customLogo: null }
              : {};
          return {
            id: sanitizeString(item.id, 64) || createWorkspaceItemId("cover"),
            name: sanitizeString(item.name, 120) || "Untitled Cover Preset",
            title: sanitizeString(item.title, 200),
            settings: rawSettings,
            createdAt:
              sanitizeString(item.createdAt, 64) || new Date().toISOString(),
          };
        })
        .slice(0, MAX_ITEMS_PER_SECTION)
    : [];

  return {
    version: 1,
    titles,
    abstracts,
    coverPresets,
  };
}

export function loadWorkspace(scopeId = "guest"): SavedWorkspaceData {
  if (typeof window === "undefined") return EMPTY_WORKSPACE;

  try {
    const raw = window.localStorage.getItem(getStorageKey(scopeId));
    if (raw) {
      return sanitizeWorkspaceData(JSON.parse(raw));
    }

    // If a signed-in user opens Saved Workspace for the first time on this device,
    // inherit any guest items they saved before signing in.
    if (scopeId !== "guest") {
      const guestRaw = window.localStorage.getItem(getStorageKey("guest"));
      if (guestRaw) {
        const guestData = sanitizeWorkspaceData(JSON.parse(guestRaw));
        if (
          guestData.titles.length > 0 ||
          guestData.abstracts.length > 0 ||
          guestData.coverPresets.length > 0
        ) {
          saveWorkspace(guestData, scopeId);
          return guestData;
        }
      }
    }
  } catch (err) {
    console.error("Failed to load saved workspace:", err);
  }

  return { ...EMPTY_WORKSPACE, titles: [], abstracts: [], coverPresets: [] };
}

export function saveWorkspace(
  data: SavedWorkspaceData,
  scopeId = "guest",
): void {
  if (typeof window === "undefined") return;

  try {
    const sanitized = sanitizeWorkspaceData(data);
    window.localStorage.setItem(
      getStorageKey(scopeId),
      JSON.stringify(sanitized),
    );
    window.dispatchEvent(
      new CustomEvent(WORKSPACE_UPDATED_EVENT, { detail: { scopeId } }),
    );
  } catch (err) {
    console.error("Failed to persist saved workspace:", err);
  }
}
