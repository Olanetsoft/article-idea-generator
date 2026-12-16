import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts";
import type { CoverSettings } from "@/lib/cover-image/constants";
import {
  EMPTY_WORKSPACE,
  WORKSPACE_UPDATED_EVENT,
  createWorkspaceItemId,
  loadWorkspace,
  sanitizeWorkspaceData,
  saveWorkspace,
  type SavedAbstractItem,
  type SavedCoverPresetItem,
  type SavedTitleItem,
  type SavedWorkspaceData,
} from "@/lib/workspace-storage";

export function useSavedWorkspace() {
  const { user } = useAuth();
  const scopeId = user?.id ?? "guest";
  const [workspace, setWorkspace] =
    useState<SavedWorkspaceData>(EMPTY_WORKSPACE);
  const [isLoaded, setIsLoaded] = useState(false);

  const reload = useCallback(() => {
    setWorkspace(loadWorkspace(scopeId));
    setIsLoaded(true);
  }, [scopeId]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSync = () => {
      setWorkspace(loadWorkspace(scopeId));
    };
    window.addEventListener(WORKSPACE_UPDATED_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(WORKSPACE_UPDATED_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [scopeId]);

  const updateAndPersist = useCallback(
    (updater: (prev: SavedWorkspaceData) => SavedWorkspaceData) => {
      const current = loadWorkspace(scopeId);
      const next = sanitizeWorkspaceData(updater(current));
      saveWorkspace(next, scopeId);
      setWorkspace(next);
      return next;
    },
    [scopeId],
  );

  const isTitleSaved = useCallback(
    (title: string) => {
      const normalized = title.trim().toLowerCase();
      return workspace.titles.some(
        (item) => item.title.trim().toLowerCase() === normalized,
      );
    },
    [workspace.titles],
  );

  const toggleSaveTitle = useCallback(
    (title: string, meta?: { topic?: string; seoEnabled?: boolean }) => {
      const normalized = title.trim().toLowerCase();
      let saved = false;
      updateAndPersist((prev) => {
        const exists = prev.titles.some(
          (item) => item.title.trim().toLowerCase() === normalized,
        );
        if (exists) {
          saved = false;
          return {
            ...prev,
            titles: prev.titles.filter(
              (item) => item.title.trim().toLowerCase() !== normalized,
            ),
          };
        }
        saved = true;
        const newItem: SavedTitleItem = {
          id: createWorkspaceItemId("title"),
          title: title.trim(),
          topic: meta?.topic?.trim() || undefined,
          seoEnabled: meta?.seoEnabled,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          titles: [newItem, ...prev.titles],
        };
      });
      return saved;
    },
    [updateAndPersist],
  );

  const removeTitle = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        titles: prev.titles.filter((item) => item.id !== id),
      }));
    },
    [updateAndPersist],
  );

  const isAbstractSaved = useCallback(
    (title: string, abstract: string) => {
      const normTitle = title.trim().toLowerCase();
      const normAbstract = abstract.trim().toLowerCase();
      return workspace.abstracts.some(
        (item) =>
          item.title.trim().toLowerCase() === normTitle &&
          item.abstract.trim().toLowerCase() === normAbstract,
      );
    },
    [workspace.abstracts],
  );

  const toggleSaveAbstract = useCallback(
    (title: string, abstract: string) => {
      const normTitle = title.trim().toLowerCase();
      const normAbstract = abstract.trim().toLowerCase();
      let saved = false;
      updateAndPersist((prev) => {
        const exists = prev.abstracts.some(
          (item) =>
            item.title.trim().toLowerCase() === normTitle &&
            item.abstract.trim().toLowerCase() === normAbstract,
        );
        if (exists) {
          saved = false;
          return {
            ...prev,
            abstracts: prev.abstracts.filter(
              (item) =>
                !(
                  item.title.trim().toLowerCase() === normTitle &&
                  item.abstract.trim().toLowerCase() === normAbstract
                ),
            ),
          };
        }
        saved = true;
        const newItem: SavedAbstractItem = {
          id: createWorkspaceItemId("abs"),
          title: title.trim() || "Untitled Article",
          abstract: abstract.trim(),
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          abstracts: [newItem, ...prev.abstracts],
        };
      });
      return saved;
    },
    [updateAndPersist],
  );

  const removeAbstract = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        abstracts: prev.abstracts.filter((item) => item.id !== id),
      }));
    },
    [updateAndPersist],
  );

  const saveCoverPreset = useCallback(
    (settings: CoverSettings, customName?: string): SavedCoverPresetItem => {
      const { customLogo: _ignoredLogo, ...serializable } = settings;
      const newItem: SavedCoverPresetItem = {
        id: createWorkspaceItemId("cover"),
        name:
          customName?.trim() ||
          settings.title.trim().slice(0, 60) ||
          "Cover Image Preset",
        title: settings.title.trim(),
        settings: serializable,
        createdAt: new Date().toISOString(),
      };
      updateAndPersist((prev) => ({
        ...prev,
        coverPresets: [newItem, ...prev.coverPresets],
      }));
      return newItem;
    },
    [updateAndPersist],
  );

  const removeCoverPreset = useCallback(
    (id: string) => {
      updateAndPersist((prev) => ({
        ...prev,
        coverPresets: prev.coverPresets.filter((item) => item.id !== id),
      }));
    },
    [updateAndPersist],
  );

  const getCoverPresetById = useCallback(
    (id: string) => {
      const current = loadWorkspace(scopeId);
      return current.coverPresets.find((item) => item.id === id) || null;
    },
    [scopeId],
  );

  const importWorkspaceJson = useCallback(
    (jsonText: string): number => {
      const parsed = JSON.parse(jsonText);
      const imported = sanitizeWorkspaceData(parsed);
      let addedCount = 0;

      updateAndPersist((prev) => {
        const existingTitles = new Set(
          prev.titles.map((t) => t.title.toLowerCase()),
        );
        const newTitles = imported.titles.filter(
          (t) => !existingTitles.has(t.title.toLowerCase()),
        );

        const existingAbstracts = new Set(
          prev.abstracts.map((a) => `${a.title.toLowerCase()}::${a.abstract.toLowerCase()}`),
        );
        const newAbstracts = imported.abstracts.filter(
          (a) =>
            !existingAbstracts.has(
              `${a.title.toLowerCase()}::${a.abstract.toLowerCase()}`,
            ),
        );

        const existingPresetIds = new Set(prev.coverPresets.map((p) => p.id));
        const newPresets = imported.coverPresets.filter(
          (p) => !existingPresetIds.has(p.id),
        );

        addedCount =
          newTitles.length + newAbstracts.length + newPresets.length;

        return {
          version: 1,
          titles: [...newTitles, ...prev.titles],
          abstracts: [...newAbstracts, ...prev.abstracts],
          coverPresets: [...newPresets, ...prev.coverPresets],
        };
      });

      return addedCount;
    },
    [updateAndPersist],
  );

  const clearWorkspace = useCallback(() => {
    updateAndPersist(() => ({
      version: 1,
      titles: [],
      abstracts: [],
      coverPresets: [],
    }));
  }, [updateAndPersist]);

  const totalCount = useMemo(
    () =>
      workspace.titles.length +
      workspace.abstracts.length +
      workspace.coverPresets.length,
    [workspace],
  );

  return {
    scopeId,
    isSignedIn: Boolean(user),
    isLoaded,
    titles: workspace.titles,
    abstracts: workspace.abstracts,
    coverPresets: workspace.coverPresets,
    totalCount,
    workspace,
    isTitleSaved,
    toggleSaveTitle,
    removeTitle,
    isAbstractSaved,
    toggleSaveAbstract,
    removeAbstract,
    saveCoverPreset,
    removeCoverPreset,
    getCoverPresetById,
    importWorkspaceJson,
    clearWorkspace,
  };
}
