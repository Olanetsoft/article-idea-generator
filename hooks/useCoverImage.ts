// ============================================================================
// Cover Image Generator - Custom Hook
// ============================================================================

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { useRouter } from "next/router";
import { toast } from "react-hot-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";
import { trackToolUsage } from "@/lib/gtag";
import {
  CoverSettings,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  SIZE_PRESETS,
  GRADIENT_PRESETS,
  PATTERNS,
  FONTS,
  THEMES,
  TEMPLATES,
  TabId,
} from "@/lib/cover-image/constants";
import {
  getCurrentSize,
  getFontById,
  drawCoverImage,
} from "@/lib/cover-image/canvas";
import {
  BackgroundSettings,
  DEFAULT_IMAGE_FILTERS,
} from "@/lib/cover-image/editor-types";

const INITIAL_BACKGROUND_SETTINGS: BackgroundSettings = {
  type: "gradient",
  image: null,
  imageFilters: DEFAULT_IMAGE_FILTERS,
  overlay: {
    enabled: false,
    color: "#000000",
    opacity: 0.3,
  },
};

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Failed to export canvas as PNG"));
      }
    }, "image/png");
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface UseCoverImageReturn {
  // State
  settings: CoverSettings;
  backgroundSettings: BackgroundSettings;
  activeTab: TabId;
  isGenerating: boolean;
  isDownloadingAll: boolean;
  showTemplates: boolean;
  fileInputRef: React.RefObject<HTMLInputElement>;

  // Computed values
  currentSize: ReturnType<typeof getCurrentSize>;
  currentFont: ReturnType<typeof getFontById>;

  // Setters
  setBackgroundSettings: React.Dispatch<
    React.SetStateAction<BackgroundSettings>
  >;
  setActiveTab: (tab: TabId) => void;
  setShowTemplates: (show: boolean) => void;

  // Actions
  updateSetting: <K extends keyof CoverSettings>(
    key: K,
    value: CoverSettings[K],
  ) => void;
  applyTemplate: (templateId: string) => void;
  handleLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeLogo: () => void;
  handleDownload: () => Promise<void>;
  handleDownloadAll: () => Promise<void>;
  handleRandomize: () => void;
  handleReset: () => void;
  handleCopySettings: () => void;
  saveSettings: () => void;
}

export function useCoverImage(): UseCoverImageReturn {
  const { t } = useTranslation();
  const router = useRouter();
  const { saveCoverPreset, getCoverPresetById } = useSavedWorkspace();

  // State
  const [settings, setSettings] = useState<CoverSettings>(DEFAULT_SETTINGS);
  const [backgroundSettings, setBackgroundSettings] =
    useState<BackgroundSettings>(INITIAL_BACKGROUND_SETTINGS);
  const [activeTab, setActiveTab] = useState<TabId>("content");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasTrackedUsage = useRef(false);
  const appliedQueryRef = useRef<string | null>(null);

  // Load settings from localStorage on mount, then honor ?title= / ?subtitle= handoff params
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Don't restore custom logo from storage (it's a data URL)
        setSettings((prev) => ({ ...prev, ...parsed, customLogo: null }));
      }
    } catch (e) {
      console.error("Failed to load settings:", e);
    }
  }, []);

  // Pre-fill title/subtitle or restore a saved cover preset (?preset=<id>)
  useEffect(() => {
    if (!router.isReady) return;
    const rawPreset = router.query.preset;
    const presetId = typeof rawPreset === "string" ? rawPreset.trim() : "";
    const rawTitle = router.query.title;
    const rawSubtitle = router.query.subtitle;
    const queryTitle =
      typeof rawTitle === "string" ? rawTitle.trim().slice(0, 200) : "";
    const querySubtitle =
      typeof rawSubtitle === "string" ? rawSubtitle.trim().slice(0, 240) : "";
    const queryKey = `${presetId}|${queryTitle}|${querySubtitle}`;

    if (
      (presetId || queryTitle || querySubtitle) &&
      appliedQueryRef.current !== queryKey
    ) {
      appliedQueryRef.current = queryKey;
      if (presetId) {
        const preset = getCoverPresetById(presetId);
        if (preset) {
          setSettings((prev) => ({
            ...prev,
            ...preset.settings,
            customLogo: null,
          }));
          toast.success(`Loaded preset "${preset.name}"`);
          return;
        }
      }
      setSettings((prev) => ({
        ...prev,
        ...(queryTitle ? { title: queryTitle } : {}),
        ...(querySubtitle ? { subtitle: querySubtitle } : {}),
      }));
    }
  }, [
    router.isReady,
    router.query.preset,
    router.query.title,
    router.query.subtitle,
    getCoverPresetById,
  ]);

  // Computed values
  const currentSize = useMemo(() => getCurrentSize(settings), [settings]);
  const currentFont = useMemo(
    () => getFontById(settings.font),
    [settings.font],
  );

  // Generic setting updater
  const updateSetting = useCallback(
    <K extends keyof CoverSettings>(key: K, value: CoverSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  // Save settings to localStorage AND add a reusable preset to Saved Workspace
  const saveSettings = useCallback(() => {
    try {
      const toSave = { ...settings, customLogo: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
      saveCoverPreset(settings);
      toast.success("Saved to your Workspace!");
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  }, [settings, saveCoverPreset]);

  // Apply a template
  const applyTemplate = useCallback(
    (templateId: string) => {
      const template = TEMPLATES.find((t) => t.id === templateId);
      if (template) {
        setSettings((prev) => ({ ...prev, ...template.settings }));
        setShowTemplates(false);
        toast.success(t("tools.coverImage.templateApplied"));
      }
    },
    [t],
  );

  // Handle logo upload
  const handleLogoUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        toast.error("Please upload an image file.");
        e.target.value = "";
        return;
      }

      // Max 5MB
      if (file.size > 5 * 1024 * 1024) {
        toast.error(t("tools.coverImage.logoTooLarge"));
        e.target.value = "";
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        updateSetting("customLogo", event.target?.result as string);
        updateSetting("devIcon", "none");
        toast.success(t("tools.coverImage.logoUploaded"));
      };
      reader.onerror = () => {
        toast.error("Failed to read logo file.");
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    },
    [updateSetting, t],
  );

  // Remove custom logo
  const removeLogo = useCallback(() => {
    updateSetting("customLogo", null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [updateSetting]);

  // Download current size
  const handleDownload = useCallback(async () => {
    if (!hasTrackedUsage.current) {
      trackToolUsage("cover_image_generator", "download");
      hasTrackedUsage.current = true;
    }

    setIsGenerating(true);

    try {
      const canvas = document.createElement("canvas");
      await drawCoverImage(canvas, settings, currentFont, backgroundSettings);

      const blob = await canvasToPngBlob(canvas);
      triggerBlobDownload(
        blob,
        `cover-${settings.sizePreset}-${Date.now()}.png`,
      );

      toast.success(t("tools.coverImage.downloadSuccess"));
    } catch (error) {
      console.error("Failed to generate image:", error);
      toast.error(t("tools.coverImage.downloadError"));
    } finally {
      setIsGenerating(false);
    }
  }, [settings, currentFont, backgroundSettings, t]);

  // Download all sizes packaged into a single ZIP file
  const handleDownloadAll = useCallback(async () => {
    if (!hasTrackedUsage.current) {
      trackToolUsage("cover_image_generator", "download_all");
      hasTrackedUsage.current = true;
    }

    setIsDownloadingAll(true);

    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      for (const sizePreset of SIZE_PRESETS) {
        if (sizePreset.id === "custom") continue;

        const canvas = document.createElement("canvas");
        const tempSettings = { ...settings, sizePreset: sizePreset.id };
        await drawCoverImage(
          canvas,
          tempSettings,
          currentFont,
          backgroundSettings,
        );

        const blob = await canvasToPngBlob(canvas);
        zip.file(
          `cover-${sizePreset.id}-${sizePreset.width}x${sizePreset.height}.png`,
          blob,
        );
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerBlobDownload(zipBlob, `cover-images-all-sizes-${Date.now()}.zip`);

      toast.success(t("tools.coverImage.downloadAllSuccess"));
    } catch (error) {
      console.error("Failed to download all:", error);
      toast.error(t("tools.coverImage.downloadError"));
    } finally {
      setIsDownloadingAll(false);
    }
  }, [settings, currentFont, backgroundSettings, t]);

  // Randomize settings
  const handleRandomize = useCallback(() => {
    const randomGradient =
      GRADIENT_PRESETS[Math.floor(Math.random() * GRADIENT_PRESETS.length)];
    const randomPattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
    const randomFont = FONTS[Math.floor(Math.random() * FONTS.length)];
    const randomTheme = THEMES[Math.floor(Math.random() * THEMES.length)];

    setSettings((prev) => ({
      ...prev,
      gradientPreset: randomGradient.id,
      pattern: randomPattern.id,
      font: randomFont.id,
      theme: randomTheme.id,
      gradientAngle: Math.floor(Math.random() * 360),
    }));

    toast.success(t("tools.coverImage.randomized"));
  }, [t]);

  // Reset to defaults
  const handleReset = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setBackgroundSettings(INITIAL_BACKGROUND_SETTINGS);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    toast.success(t("tools.coverImage.reset"));
  }, [t]);

  // Copy settings to clipboard
  const handleCopySettings = useCallback(async () => {
    const exportSettings = { ...settings, customLogo: null };
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(exportSettings, null, 2),
      );
      toast.success(t("tools.coverImage.settingsCopied"));
    } catch (error) {
      console.error("Failed to copy settings:", error);
      toast.error("Failed to copy settings to clipboard");
    }
  }, [settings, t]);

  return {
    // State
    settings,
    backgroundSettings,
    activeTab,
    isGenerating,
    isDownloadingAll,
    showTemplates,
    fileInputRef,

    // Computed
    currentSize,
    currentFont,

    // Setters
    setBackgroundSettings,
    setActiveTab,
    setShowTemplates,

    // Actions
    updateSetting,
    applyTemplate,
    handleLogoUpload,
    removeLogo,
    handleDownload,
    handleDownloadAll,
    handleRandomize,
    handleReset,
    handleCopySettings,
    saveSettings,
  };
}
