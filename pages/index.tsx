import Head from "next/head";
import Link from "next/link";
import React, { useState, FormEvent, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { toast } from "react-hot-toast";
import {
  SearchIcon,
  DocumentSearchIcon,
  ShareIcon,
  MicrophoneIcon,
  ClipboardCopyIcon,
  PhotographIcon,
  MenuAlt2Icon,
  DocumentTextIcon,
  BookmarkIcon,
} from "@heroicons/react/outline";
import { BookmarkIcon as BookmarkSolidIcon } from "@heroicons/react/solid";
import { ArrowSmRightIcon } from "@heroicons/react/solid";
import { AnimatePresence, motion } from "framer-motion";

import {
  ResizablePanel,
  Header,
  Footer,
  TitleListSkeleton,
  AbstractSkeleton,
  AbstractDisplay,
} from "@/components";
import { useTranslation } from "@/hooks/useTranslation";
import { useDismiss } from "@/hooks/useDismiss";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";
import { tools } from "@/lib/tools-config";
import {
  trackGenerateTitles,
  trackGenerateAbstract,
  trackCopyTitle,
  trackShareTitle,
  trackVoiceInputUsed,
  trackSeoModeToggle,
} from "@/lib/gtag";

const fetchOptions = {
  method: "POST",
  headers: { "Content-Type": "application/json" },
};

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error;
    }
    if (typeof data?.error?.message === "string" && data.error.message.trim()) {
      return data.error.message;
    }
  } catch {
    // Non-JSON error body (e.g. HTML 502/504)
  }
  return fallback;
}

export default function Home(): JSX.Element {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const { isTitleSaved, toggleSaveTitle } = useSavedWorkspace();
  const [loading, setLoading] = useState<boolean>(false);
  const [abstractLoading, setAbstractLoading] = useState<boolean>(false);
  const [seoEnabled, setSeoEnabled] = useState<boolean>(false);
  const [generatedTitles, setGeneratedTitles] = useState<string>("");
  const [text, setText] = useState<string>("");
  const [abstract, setAbstract] = useState<string>("");
  const [selectedTitle, setSelectedTitle] = useState<string>("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [showShareMenu, setShowShareMenu] = useState<number | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(false);
  const [seoKeywords, setSeoKeywords] = useState<string[]>([]);
  const shareMenuRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const titlesAbortRef = useRef<AbortController | null>(null);
  const abstractAbortRef = useRef<AbortController | null>(null);
  const hasGeneratedRef = useRef<boolean>(false);

  // Dismiss the share menu on outside click / Escape
  useDismiss(shareMenuRef, showShareMenu !== null, () =>
    setShowShareMenu(null),
  );

  // Prefill topic from the URL (?topic=) so shared links work
  useEffect(() => {
    if (!router.isReady) return;
    const topic = router.query.topic;
    if (typeof topic === "string" && topic.trim()) {
      setText(topic);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  // Check for speech recognition support on mount & clean up on unmount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      setSpeechSupported(!!SpeechRecognition);
    }
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      titlesAbortRef.current?.abort();
      abstractAbortRef.current?.abort();
    };
  }, []);

  // Load recent searches from localStorage on mount safely
  useEffect(() => {
    try {
      const saved = localStorage.getItem("recentSearches");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentSearches(
            parsed.filter((item): item is string => typeof item === "string"),
          );
        }
      }
    } catch {
      // Corrupted localStorage entry - reset cleanly
      try {
        localStorage.removeItem("recentSearches");
      } catch {
        // Ignore restricted storage errors
      }
    }
  }, []);

  // Save search to recent searches
  const saveSearch = (query: string) => {
    setRecentSearches((prev) => {
      const updated = [query, ...prev.filter((s) => s !== query)].slice(0, 5);
      try {
        localStorage.setItem("recentSearches", JSON.stringify(updated));
      } catch {
        // Ignore storage quota/privacy mode errors
      }
      return updated;
    });
  };

  const copyToClipboard = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(successMessage);
      return true;
    } catch {
      toast.error("Failed to copy to clipboard");
      return false;
    }
  };

  const shareOnTwitter = (title: string) => {
    trackShareTitle("twitter", title);
    const shareText = `Check out this article idea: "${title}" - Generated by Article Idea Generator`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      shareText,
    )}&url=${encodeURIComponent("https://www.articleideagenerator.com")}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const shareOnLinkedIn = (title: string) => {
    trackShareTitle("linkedin", title);
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
      "https://www.articleideagenerator.com",
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const startVoiceInput = () => {
    if (!speechSupported) {
      toast.error(t("errors.voiceNotSupported"));
      return;
    }

    trackVoiceInputUsed();

    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore prior recognition abort error
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;

    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      toast.success(t("success.speakNow"));
    };

    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript;
      if (typeof transcript === "string" && transcript.trim()) {
        setText(transcript);
        toast.success(t("success.voiceCaptured"));
      }
    };

    recognition.onerror = (event: any) => {
      setIsListening(false);
      if (event.error === "aborted") return;
      if (event.error === "no-speech") {
        toast.error(t("errors.noSpeech"));
      } else if (event.error === "not-allowed") {
        toast.error(t("errors.micDenied"));
      } else {
        toast.error(`${t("errors.voiceError")}: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      toast.error(t("errors.couldNotStart"));
    }
  };

  const generateArticleTitle = async (): Promise<void> => {
    if (!text.trim()) {
      toast.error(t("errors.enterTopic"));
      return;
    }

    titlesAbortRef.current?.abort();
    const controller = new AbortController();
    titlesAbortRef.current = controller;

    hasGeneratedRef.current = true;
    setGeneratedTitles("");
    setAbstract("");
    setSelectedTitle("");
    setSeoKeywords([]);
    setLoading(true);
    saveSearch(text.trim());
    trackGenerateTitles(text.trim(), seoEnabled);
    // Keep the searched topic in the URL (matches the SearchAction JSON-LD)
    router.replace(
      {
        pathname: router.pathname,
        query: { ...router.query, topic: text.trim() },
      },
      undefined,
      { shallow: true },
    );

    const prompt = seoEnabled
      ? `Generate exactly 4 SEO-optimized article titles for the topic: "${text.trim()}".

Requirements:
- Each title should be attention-grabbing and click-worthy
- Include relevant keywords naturally
- Keep titles between 50-60 characters for optimal SEO
- Use power words and emotional triggers
- Make them specific and actionable
- Number each title (1., 2., 3., 4.)

Also identify exactly 4 must-have SEO keywords for this topic that writers should include in their articles.

Format your response EXACTLY like this:
TITLES:
1. [First title]
2. [Second title]
3. [Third title]
4. [Fourth title]

KEYWORDS: keyword1, keyword2, keyword3, keyword4`
      : `Generate exactly 4 professional article titles for the topic: "${text.trim()}".

Requirements:
- Clear and informative titles
- Accurately represent the content
- Engaging but not clickbait
- Professional tone
- Number each title (1., 2., 3., 4.)

Also identify exactly 4 relevant keywords for this topic that writers should consider including in their articles.

Format your response EXACTLY like this:
TITLES:
1. [First title]
2. [Second title]
3. [Third title]
4. [Fourth title]

KEYWORDS: keyword1, keyword2, keyword3, keyword4`;

    try {
      const response = await fetch("/api/generate", {
        ...fetchOptions,
        signal: controller.signal,
        body: JSON.stringify({ prompt }),
      });

      if (!response.ok) {
        const message = await parseErrorMessage(
          response,
          t("errors.failedGenerate"),
        );
        throw new Error(message);
      }

      const data = await response.json();
      if (!data.choices || !data.choices[0]?.message?.content) {
        throw new Error(t("errors.failedGenerate"));
      }

      const responseContent: string = data.choices[0].message.content;

      // Parse the response to extract titles and keywords
      const keywordsMatch = responseContent.match(/KEYWORDS:\s*(.+)/i);
      if (keywordsMatch) {
        const keywords = keywordsMatch[1]
          .split(",")
          .map((k: string) => k.trim())
          .filter((k: string) => k.length > 0)
          .slice(0, 4);
        setSeoKeywords(keywords);
      }

      // Extract just the titles portion
      const titlesMatch = responseContent.match(
        /TITLES:\s*([\s\S]*?)(?=\n\s*KEYWORDS:|$)/i,
      );
      if (titlesMatch) {
        setGeneratedTitles(titlesMatch[1].trim());
      } else {
        setGeneratedTitles(responseContent.replace(/KEYWORDS:.+/i, "").trim());
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Generation error:", error);
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t("errors.failedGenerate"),
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  };

  const generateAbstractForArticles = async (title: string): Promise<void> => {
    if (!title.trim()) {
      toast.error(t("errors.generateFirst"));
      return;
    }

    abstractAbortRef.current?.abort();
    const controller = new AbortController();
    abstractAbortRef.current = controller;

    // Clear prior abstract so an error never leaves a stale abstract under the new title
    setAbstract("");
    setSelectedTitle(title);
    trackGenerateAbstract(title);

    const prompt = `Write a compelling abstract for: "${title}"

STRICT RULES - DO NOT USE these overused AI phrases:
❌ "delve into", "landscape", "realm", "navigating", "pivotal", "robust", "comprehensive", "harness", "leverage", "unlock", "embark", "journey", "dive deep", "it's important to note", "revolutionize", "game-changer", "cutting-edge", "seamless", "empower", "transform", "unveil", "uncover"

❌ NO meta phrases like: "This article explores", "We will discuss", "This piece examines", "In this post"

INSTEAD, write like a human:
✅ Use simple, direct language
✅ Start with the actual topic, not what the article does
✅ Write 120-180 words
✅ Use active voice and concrete examples
✅ Be conversational but professional
✅ Focus on what readers will learn or gain
✅ Use contractions (it's, you'll, we're) when natural
✅ Vary sentence length

Format: Just the abstract text, nothing else.`;

    setAbstractLoading(true);
    try {
      const response = await fetch("/api/generate", {
        ...fetchOptions,
        signal: controller.signal,
        body: JSON.stringify({ prompt }),
      });

      if (!response.ok) {
        const message = await parseErrorMessage(
          response,
          t("errors.failedAbstract"),
        );
        throw new Error(message);
      }

      const data = await response.json();
      if (!data.choices || !data.choices[0]?.message?.content) {
        throw new Error(t("errors.failedAbstract"));
      }

      setAbstract(data.choices[0].message.content);
      toast.success(t("success.abstractGenerated"));
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t("errors.failedAbstract"),
      );
      console.error("Error generating abstract:", error);
    } finally {
      if (!controller.signal.aborted) {
        setAbstractLoading(false);
      }
    }
  };

  // Only re-generate on SEO toggle when titles have already been generated
  useEffect(() => {
    if (hasGeneratedRef.current && text.trim()) {
      generateArticleTitle();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seoEnabled]);

  return (
    <div className="flex flex-col items-center m-0 min-h-screen">
      <Head>
        <title>
          Article Idea Generator - Free Blog Topic & Content Ideas Generator
        </title>
        <meta
          name="description"
          content="Free AI-powered idea generator for articles, blog topics & content ideas. Generate 5 engaging titles instantly. Best topic generator for writers, bloggers & content creators. No signup required."
        />
        <meta
          name="keywords"
          content="article idea generator, idea generator, topic generator, blog topic generator, blog ideas generator, article ideas, content ideas generator, writing topic generator, random topic generator, blog content idea generator, article topic generator"
        />
        <meta name="author" content="Article Idea Generator" />
        <meta
          name="robots"
          content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
        />
        <link rel="canonical" href="https://www.articleideagenerator.com" />
        <link
          rel="alternate"
          hrefLang="en"
          href="https://www.articleideagenerator.com"
        />
        <link
          rel="alternate"
          hrefLang="x-default"
          href="https://www.articleideagenerator.com"
        />

        {/* Open Graph */}
        <meta property="og:site_name" content="Article Idea Generator" />
        <meta property="og:url" content="https://www.articleideagenerator.com" />
        <meta property="og:type" content="website" />
        <meta
          property="og:title"
          content="Article Idea Generator - Free Blog Topic & Content Ideas Generator"
        />
        <meta
          property="og:description"
          content="Free AI-powered idea generator for articles, blog topics & content ideas. Generate 5 engaging titles instantly. Best topic generator for writers, bloggers & content creators."
        />
        <meta
          property="og:image"
          content="https://www.articleideagenerator.com/og-image.png"
        />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta
          property="og:image:alt"
          content="Article Idea Generator - AI-Powered Title Generation"
        />
        <meta property="og:locale" content="en_US" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="Article Idea Generator - Free AI Title Generator"
        />
        <meta
          name="twitter:description"
          content="Free AI-powered article title generator that creates SEO-optimized, engaging titles instantly. Beat writer's block with AI."
        />
        <meta
          name="twitter:image"
          content="https://www.articleideagenerator.com/og-image.png"
        />

        {/* Structured Data - JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebApplication",
                  "@id": "https://www.articleideagenerator.com/#app",
                  name: "Article Idea Generator",
                  alternateName: [
                    "Blog Topic Generator",
                    "Content Ideas Generator",
                    "Topic Generator",
                  ],
                  applicationCategory: "UtilityApplication",
                  operatingSystem: "Web Browser",
                  browserRequirements: "Requires JavaScript",
                  offers: {
                    "@type": "Offer",
                    price: "0",
                    priceCurrency: "USD",
                  },
                  description:
                    "Free AI-powered idea generator for articles, blog topics & content ideas. Generate 5 engaging titles instantly. Best topic generator for writers and bloggers.",
                  url: "https://www.articleideagenerator.com",
                  author: {
                    "@type": "Organization",
                    name: "Article Idea Generator",
                    url: "https://www.articleideagenerator.com",
                  },
                  featureList: [
                    "AI-powered idea generator",
                    "Blog topic generator",
                    "Article ideas generator",
                    "SEO-optimized titles",
                    "Content ideas in seconds",
                    "Abstract generation",
                    "Voice input",
                    "Dark mode",
                    "Free to use - no signup",
                  ],
                },
                {
                  "@type": "HowTo",
                  "@id": "https://www.articleideagenerator.com/#howto",
                  name: "How to Generate Article Ideas with AI",
                  description:
                    "Learn how to use the Article Idea Generator to create SEO-optimized article titles in seconds.",
                  totalTime: "PT1M",
                  step: [
                    {
                      "@type": "HowToStep",
                      position: 1,
                      name: "Enter your topic",
                      text: "Type your topic or keyword into the search box (e.g., 'machine learning', 'healthy recipes')",
                    },
                    {
                      "@type": "HowToStep",
                      position: 2,
                      name: "Generate titles",
                      text: "Click the 'Generate Ideas' button or press Enter to get AI-generated article titles",
                    },
                    {
                      "@type": "HowToStep",
                      position: 3,
                      name: "Choose your favorite",
                      text: "Review the 5 generated titles and click to copy your favorite one",
                    },
                    {
                      "@type": "HowToStep",
                      position: 4,
                      name: "Generate abstract (optional)",
                      text: "Click 'Generate Abstract' to get a summary for your chosen title",
                    },
                  ],
                },
                {
                  "@type": "WebSite",
                  "@id": "https://www.articleideagenerator.com/#website",
                  url: "https://www.articleideagenerator.com",
                  name: "Article Idea Generator",
                  alternateName: "Blog Topic Generator",
                  description:
                    "Free AI idea generator for blog topics, article ideas & content creation",
                  potentialAction: {
                    "@type": "SearchAction",
                    target: {
                      "@type": "EntryPoint",
                      urlTemplate:
                        "https://www.articleideagenerator.com/?topic={search_term_string}",
                    },
                    "query-input": "required name=search_term_string",
                  },
                },
              ],
            }),
          }}
        />
      </Head>

      <Header />

      <main
        id="main-content"
        className="flex flex-col items-center pt-8 sm:pt-14 w-full px-4 lg:px-0 max-w-screen-md flex-grow pb-8"
      >
        <h1
          className="font-display text-2xl font-bold text-gray-900 dark:text-zinc-300 leading-tight mb-2 text-center sm:text-4xl lg:text-5xl xl:text-6xl"
        >
          {t("home.title")}
        </h1>
        <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 mb-6 text-center">
          {t("home.subtitle")}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            generateArticleTitle();
          }}
          className="flex w-full mt-5 transition-shadow ease-linear hover:shadow-lg focus-within:shadow-lg focus-within:ring-2 focus-within:ring-violet-500 rounded-full border border-accent-500 dark:border-accent-500 p-1.5 pl-3.5 sm:pl-5 items-center bg-white dark:bg-dark-card"
        >
          <SearchIcon
            className="h-5 w-5 mr-2.5 sm:mr-3 flex-shrink-0 text-accent-500 dark:text-gray-100"
            aria-hidden="true"
          />
          <input
            onChange={(e) => setText(e.target.value)}
            value={text}
            type="search"
            name="topic"
            enterKeyHint="search"
            className="flex-grow min-w-0 focus:outline-none dark:text-white bg-transparent text-gray-700 py-2 text-sm sm:text-base caret-violet-500 dark:caret-violet-400 placeholder:text-gray-400 dark:placeholder:text-gray-500"
            placeholder={t("home.placeholder")}
            id="search-box"
            aria-label={t("home.placeholder")}
            autoComplete="off"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={isListening || loading}
              className={`mr-2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition focus:outline-none focus:ring-2 focus:ring-violet-500 ${
                isListening
                  ? "bg-red-500 hover:bg-red-600 animate-pulse"
                  : "hover:bg-gray-100 dark:hover:bg-zinc-700"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
              aria-label={isListening ? "Listening…" : "Use voice input"}
              title={isListening ? "Listening…" : "Speak your topic"}
            >
              <MicrophoneIcon
                aria-hidden="true"
                className={`h-5 w-5 ${
                  isListening
                    ? "text-white"
                    : "text-accent-500 dark:text-gray-100"
                }`}
              />
            </button>
          )}
          <button
            className="border dark:border-zinc-600 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-violet-500 hover:bg-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 dark:ring-offset-black transition disabled:opacity-50 disabled:cursor-not-allowed"
            id="submit"
            aria-label="Generate article titles"
            disabled={loading}
          >
            <ArrowSmRightIcon className="w-6 h-6 text-white" />
          </button>
        </form>

        {recentSearches.length > 0 && (
          <div className="w-full mt-4">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
              {t("recentSearches.title")}:
            </p>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((search, idx) => (
                <button
                  key={idx}
                  onClick={() => setText(search)}
                  className="px-3 py-1.5 text-xs sm:text-sm bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 focus:outline-none focus:ring-2 focus:ring-violet-500 rounded-full transition text-gray-700 dark:text-gray-300"
                >
                  {search}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex w-full max-w-screen-md items-center justify-between mt-6 sm:mt-8 mb-2 px-1">
          <label
            htmlFor="bordered-checkbox-1"
            className="flex items-center cursor-pointer text-xs sm:text-sm md:text-base"
          >
            <input
              type="checkbox"
              id="bordered-checkbox-1"
              name="bordered-checkbox"
              checked={seoEnabled}
              onChange={() => {
                setSeoEnabled((prev) => {
                  const newValue = !prev;
                  trackSeoModeToggle(newValue);
                  return newValue;
                });
              }}
              className="peer opacity-0 absolute h-8 w-8 cursor-pointer"
              disabled={loading}
            />
            <div className="bg-transparent border-2 rounded-md border-violet-400 w-5 h-5 flex justify-center items-center mr-2 cursor-pointer flex-shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-black">
              {seoEnabled && (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="4"
                  stroke="#4f46e5"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m4.5 12.75 6 6 9-13.5"
                  />
                </svg>
              )}
            </div>
            <span className="select-none cursor-pointer break-words">
              {t("home.seoToggle")}
            </span>
          </label>
          {loading && (
            <div role="status" aria-live="polite">
              <span className="sr-only">Loading</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                className="w-6 h-6 animate-spin text-gray-600 dark:text-gray-100"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
                />
              </svg>
            </div>
          )}
        </div>

        <div className="h-px max-w-screen-md w-full border-b dark:border-dark-border"></div>

        <ResizablePanel>
          <AnimatePresence mode="wait">
            <motion.div className="space-y-4 my-5">
              {loading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <TitleListSkeleton count={4} />
                </motion.div>
              )}
              {generatedTitles && !loading && (
                <>
                  {/* SEO Keywords Display */}
                  {seoKeywords.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="w-full bg-zinc-100 dark:bg-darkOffset rounded-md p-3 sm:p-4 border border-zinc-200 dark:border-dark-border"
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={2}
                          stroke="currentColor"
                          className="w-4 h-4 text-accent-500 dark:text-gray-100 flex-shrink-0"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 6h.008v.008H6V6z"
                          />
                        </svg>
                        <span className="text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-300">
                          {t("home.seoKeywords")}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 sm:gap-2">
                        {seoKeywords.map((keyword, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              copyToClipboard(
                                keyword,
                                t("success.keywordCopied"),
                              );
                            }}
                            className="px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs bg-white dark:bg-dark-card hover:bg-gray-100 dark:hover:bg-zinc-700 border border-zinc-300 dark:border-dark-border rounded-full transition text-zinc-700 dark:text-zinc-300 font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-500 active:scale-95"
                            title={t("home.clickToCopyKeyword")}
                          >
                            {keyword}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                  <p className="text-xs text-center font-semibold text-gray-600 dark:text-gray-400">
                    {t("home.copyHint")}
                  </p>
                  {(() => {
                    const parsedTitles = generatedTitles
                      .split("\n")
                      .map((line) =>
                        line
                          .trim()
                          .replace(/"/g, "")
                          .replace(/^\d+\.\s*/, "")
                          .trim(),
                      )
                      .filter(Boolean);

                    return parsedTitles.map((cleanTitle, index) => {
                      const charCount = cleanTitle.length;
                      const isOptimalLength =
                        charCount >= 50 && charCount <= 60;
                      const isLastCard =
                        parsedTitles.length > 1 &&
                        index === parsedTitles.length - 1;

                      return (
                        <div className="flex flex-col gap-2" key={index}>
                          <div className="w-full bg-zinc-100 dark:bg-darkOffset dark:text-gray-100 rounded-lg p-3.5 hover:border-violet-400 dark:hover:border-violet-500 transition-colors border-zinc-200 border dark:border-dark-border">
                            <div className="flex flex-col gap-3">
                              <button
                                type="button"
                                className="w-full cursor-copy text-left rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                                onClick={async () => {
                                  const ok = await copyToClipboard(
                                    cleanTitle,
                                    t("success.copied"),
                                  );
                                  if (ok) trackCopyTitle(cleanTitle);
                                }}
                                aria-label={`Copy title: ${cleanTitle}`}
                              >
                                <span className="block text-zinc-900 dark:text-zinc-100 font-bold break-words mb-1.5">
                                  {cleanTitle}
                                </span>
                                <span className="flex items-center gap-2 text-xs">
                                  <span
                                    className={`${
                                      isOptimalLength
                                        ? "text-green-700 dark:text-green-400 font-medium"
                                        : "text-gray-600 dark:text-gray-400"
                                    }`}
                                  >
                                    {charCount} {t("home.characters")}{" "}
                                    {isOptimalLength &&
                                      `✓ ${t("home.optimalSeo")}`}
                                  </span>
                                </span>
                              </button>

                              {/* Clear Creator Action Bar — symmetric 2-column grid on mobile, inline row on desktop */}
                              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-1.5 pt-3 border-t border-zinc-200/80 dark:border-dark-border">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    generateAbstractForArticles(cleanTitle);
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/50 rounded-lg sm:rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                  aria-label={`Generate abstract for ${cleanTitle}`}
                                  disabled={loading || abstractLoading}
                                >
                                  <DocumentSearchIcon
                                    className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">Write Abstract</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await copyToClipboard(
                                      cleanTitle,
                                      t("success.copied"),
                                    );
                                    if (ok) trackCopyTitle(cleanTitle);
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-400 dark:hover:border-violet-500 rounded-lg sm:rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                                >
                                  <ClipboardCopyIcon
                                    className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Copy</span>
                                </button>

                                {(() => {
                                  const saved = isTitleSaved(cleanTitle);
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nowSaved = toggleSaveTitle(
                                          cleanTitle,
                                          { topic: text, seoEnabled },
                                        );
                                        toast.success(
                                          nowSaved
                                            ? "Saved to your Workspace!"
                                            : "Removed from Saved Workspace",
                                        );
                                      }}
                                      aria-pressed={saved}
                                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium rounded-lg sm:rounded-md border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                                        saved
                                          ? "text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 border-violet-300 dark:border-violet-700"
                                          : "text-zinc-700 dark:text-zinc-200 bg-white dark:bg-dark-card border-zinc-200 dark:border-dark-border hover:border-violet-400 dark:hover:border-violet-500"
                                      }`}
                                    >
                                      {saved ? (
                                        <BookmarkSolidIcon
                                          className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <BookmarkIcon
                                          className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>{saved ? "Saved" : "Save"}</span>
                                    </button>
                                  );
                                })()}

                                <div
                                  className="relative sm:order-last sm:ml-auto"
                                  ref={
                                    showShareMenu === index
                                      ? shareMenuRef
                                      : undefined
                                  }
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setShowShareMenu(
                                        showShareMenu === index ? null : index,
                                      );
                                    }}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:bg-zinc-50 dark:hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg sm:rounded-md transition-colors"
                                    aria-label="Share title"
                                    aria-expanded={showShareMenu === index}
                                  >
                                    <ShareIcon
                                      className="h-4 w-4 sm:h-3.5 sm:w-3.5 flex-shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>Share</span>
                                  </button>
                                  {showShareMenu === index && (
                                    <div
                                      className={`absolute right-0 bg-white dark:bg-dark-card rounded-lg shadow-lg border border-zinc-200 dark:border-dark-border z-20 min-w-[148px] w-full sm:w-40 ${
                                        isLastCard
                                          ? "bottom-full mb-1.5"
                                          : "mt-1.5"
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          shareOnTwitter(cleanTitle);
                                          setShowShareMenu(null);
                                        }}
                                        className="w-full px-4 py-2.5 sm:py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-violet-500 flex items-center gap-2 rounded-t-lg"
                                      >
                                        <svg
                                          className="w-4 h-4"
                                          fill="currentColor"
                                          viewBox="0 0 24 24"
                                          aria-hidden="true"
                                        >
                                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                                        </svg>
                                        Twitter
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          shareOnLinkedIn(cleanTitle);
                                          setShowShareMenu(null);
                                        }}
                                        className="w-full px-4 py-2.5 sm:py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-violet-500 flex items-center gap-2 rounded-b-lg"
                                      >
                                        <svg
                                          className="w-4 h-4"
                                          fill="currentColor"
                                          viewBox="0 0 24 24"
                                          aria-hidden="true"
                                        >
                                          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                                        </svg>
                                        LinkedIn
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <Link
                                  href={`/tools/cover-image-generator?title=${encodeURIComponent(
                                    cleanTitle.slice(0, 200),
                                  )}`}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-400 dark:hover:border-violet-500 hover:text-violet-700 dark:hover:text-violet-300 rounded-lg sm:rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                                >
                                  <PhotographIcon
                                    className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">Create Cover</span>
                                </Link>

                                <Link
                                  href={`/tools/title-case?text=${encodeURIComponent(
                                    cleanTitle.slice(0, 300),
                                  )}`}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-400 dark:hover:border-violet-500 hover:text-violet-700 dark:hover:text-violet-300 rounded-lg sm:rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                                >
                                  <MenuAlt2Icon
                                    className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">Format Case</span>
                                </Link>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </>
              )}

              {abstractLoading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <AbstractSkeleton />
                </motion.div>
              )}

              {abstract && !abstractLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                >
                  <AbstractDisplay
                    abstract={abstract}
                    title={selectedTitle}
                    onRegenerate={() =>
                      generateAbstractForArticles(selectedTitle)
                    }
                    isRegenerating={abstractLoading}
                  />
                </motion.div>
              )}
            </motion.div>
          </AnimatePresence>
        </ResizablePanel>

        {/* Compact Creator Workflow Strip — visible right when results are ready */}
        {generatedTitles && !loading && (
          <section
            aria-label="Next steps for your article"
            className="w-full max-w-screen-md mt-8 px-4"
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/20 dark:to-purple-900/20 rounded-xl border border-violet-200/70 dark:border-violet-800/70">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-zinc-100">
                    Continue your publishing workflow
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                    Turn your favorite title into a cover image, check word count, or shorten your article link.
                  </p>
                </div>
                <Link
                  href="/tools"
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap"
                >
                  All {tools.filter((tool) => tool.available).length} tools
                  <ArrowSmRightIcon className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Link
                  href={`/tools/cover-image-generator${
                    selectedTitle
                      ? `?title=${encodeURIComponent(selectedTitle.slice(0, 200))}`
                      : ""
                  }`}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-500 transition-colors"
                >
                  <PhotographIcon
                    className="w-5 h-5 text-violet-600 dark:text-violet-400 flex-shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-900 dark:text-zinc-100 truncate">
                      Cover Image
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                      Design blog cover PNG
                    </div>
                  </div>
                </Link>
                <Link
                  href="/tools/word-counter"
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-500 transition-colors"
                >
                  <DocumentTextIcon
                    className="w-5 h-5 text-violet-600 dark:text-violet-400 flex-shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-900 dark:text-zinc-100 truncate">
                      Word Counter
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                      Reading time &amp; keywords
                    </div>
                  </div>
                </Link>
                <Link
                  href="/tools/url-shortener"
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border hover:border-violet-500 transition-colors"
                >
                  <ShareIcon
                    className="w-5 h-5 text-violet-600 dark:text-violet-400 flex-shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-900 dark:text-zinc-100 truncate">
                      URL Shortener
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                      Short links &amp; click stats
                    </div>
                  </div>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* SEO Content Sections - Only show when no results and not loading */}
        {!generatedTitles && !loading && (
          <section className="w-full max-w-screen-md mt-12 sm:mt-16 px-4">
            <h2
              className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-zinc-200 mb-6 text-center font-display"
            >
              {t("howItWorks.title")}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 sm:gap-6 mb-12">
              <div className="text-center">
                <div className="w-12 h-12 bg-violet-100 dark:bg-violet-900 rounded-full flex items-center justify-center mx-auto mb-3">
                  <span className="text-violet-600 dark:text-violet-300 font-bold text-xl">
                    1
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-zinc-200 mb-2 text-base sm:text-lg">
                  {t("howItWorks.step1Title")}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t("howItWorks.step1Desc")}
                </p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-violet-100 dark:bg-violet-900 rounded-full flex items-center justify-center mx-auto mb-3">
                  <span className="text-violet-600 dark:text-violet-300 font-bold text-xl">
                    2
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-zinc-200 mb-2 text-base sm:text-lg">
                  {t("howItWorks.step2Title")}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t("howItWorks.step2Desc")}
                </p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-violet-100 dark:bg-violet-900 rounded-full flex items-center justify-center mx-auto mb-3">
                  <span className="text-violet-600 dark:text-violet-300 font-bold text-xl">
                    3
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-zinc-200 mb-2 text-base sm:text-lg">
                  {t("howItWorks.step3Title")}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t("howItWorks.step3Desc")}
                </p>
              </div>
            </div>

            {/* Tools Promo Section */}
            <div className="mt-8 p-6 bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/20 dark:to-purple-900/20 rounded-xl border border-violet-100 dark:border-violet-800">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-zinc-200 text-lg">
                    {t("home.toolsPromoTitle")}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {t("home.toolsPromoDesc")}
                  </p>
                </div>
                <Link
                  href="/tools"
                  className="flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg font-medium transition-colors whitespace-nowrap"
                >
                  {t("home.exploreTools")}
                  <ArrowSmRightIcon className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
