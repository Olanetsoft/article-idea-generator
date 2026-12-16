import type { NextApiRequest, NextApiResponse } from "next";
import { getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

export type ChatGPTAgent = "user" | "system";

interface ChatGPTMessage {
  role: ChatGPTAgent;
  content: string;
}

interface RequestPayload {
  model: string;
  messages: ChatGPTMessage[];
  temperature: number;
  max_tokens: number;
  presence_penalty?: number;
  frequency_penalty?: number;
}

const MAX_TOPIC_LENGTH = 500;
const MAX_PROMPT_LENGTH = 1500;

const TITLES_SYSTEM_PROMPT =
  "You are an expert blog editor and SEO strategist. Generate clear, engaging, original article titles strictly relevant to the user's topic. Follow the requested output format exactly.";

const ABSTRACT_SYSTEM_PROMPT =
  "You are a seasoned technical and editorial writer. Write a concise, compelling, accurate article abstract for the given title. Do not fabricate statistics or unrelated claims.";

function buildServerMessages(body: Record<string, unknown>): {
  messages?: ChatGPTMessage[];
  error?: string;
} {
  const { mode, topic, title, seoEnabled, prompt } = body;

  // Preferred structured mode (server controls all prompts)
  if (mode === "titles") {
    if (typeof topic !== "string" || !topic.trim()) {
      return { error: "Topic is required" };
    }
    const cleanTopic = topic.trim();
    if (cleanTopic.length > MAX_TOPIC_LENGTH) {
      return { error: `Topic must be under ${MAX_TOPIC_LENGTH} characters` };
    }

    const userPrompt = seoEnabled
      ? `Generate 4 SEO-friendly, compelling article titles for the topic: "${cleanTopic}". Include strong target keywords naturally. Format as a numbered list (1. through 4.), one title per line, with no extra commentary.`
      : `Generate 4 creative, engaging article titles for the topic: "${cleanTopic}". Format as a numbered list (1. through 4.), one title per line, with no extra commentary.`;

    return {
      messages: [
        { role: "system", content: TITLES_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    };
  }

  if (mode === "abstract") {
    if (typeof title !== "string" || !title.trim()) {
      return { error: "Title is required" };
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length > MAX_TOPIC_LENGTH) {
      return { error: `Title must be under ${MAX_TOPIC_LENGTH} characters` };
    }

    return {
      messages: [
        { role: "system", content: ABSTRACT_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Write a well-structured 2-3 paragraph article abstract for the following article title: "${cleanTitle}".`,
        },
      ],
    };
  }

  // Backward-compatible prompt mode (strictly bounded; ignores any caller-supplied systemMessage)
  if (typeof prompt !== "string" || !prompt.trim()) {
    return { error: "No prompt in the request" };
  }

  const cleanPrompt = prompt.trim();
  if (cleanPrompt.length > MAX_PROMPT_LENGTH) {
    return { error: `Prompt must be under ${MAX_PROMPT_LENGTH} characters` };
  }

  const isAbstractPrompt = /abstract/i.test(cleanPrompt);
  return {
    messages: [
      {
        role: "system",
        content: isAbstractPrompt ? ABSTRACT_SYSTEM_PROMPT : TITLES_SYSTEM_PROMPT,
      },
      { role: "user", content: cleanPrompt },
    ],
  };
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Prefer server-only OPENAI_API_KEY; fall back to legacy env var name for zero-downtime migration
  const apiKey =
    process.env.OPENAI_API_KEY ||
    process.env.NEXT_PUBLIC_ENV_VARIABLE_OPEN_AI_API_KEY;

  if (!apiKey) {
    console.error("Missing OPENAI_API_KEY environment variable");
    return res.status(500).json({ error: "AI service is not configured" });
  }

  // Rate limiting via bounded centralized store (10 requests per minute per IP)
  const ip = getClientIP(
    req.headers as Record<string, string | string[] | undefined>,
    req.socket.remoteAddress,
  );
  const rateLimit = checkRateLimit(ip, RateLimits.generate);
  const rateLimitHeaders = getRateLimitHeaders(rateLimit);
  Object.entries(rateLimitHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (!rateLimit.success) {
    return res.status(429).json({
      error: "Rate limit exceeded. Please try again in a minute.",
      retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
    });
  }

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const { messages, error: validationError } = buildServerMessages(
    req.body as Record<string, unknown>,
  );
  if (validationError || !messages) {
    return res.status(400).json({ error: validationError || "Invalid request" });
  }

  const payload: RequestPayload = {
    model: "gpt-4o-mini",
    messages,
    temperature: 0.8,
    max_tokens: 1000,
    presence_penalty: 0.1,
    frequency_penalty: 0.2,
  };

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const upstreamStatus = response.status;
      console.error("OpenAI API error status:", upstreamStatus);
      if (upstreamStatus === 429) {
        return res.status(429).json({
          error: "AI service is busy. Please try again in a moment.",
        });
      }
      return res.status(502).json({
        error: "Failed to generate content. Please try again.",
      });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    console.error("OpenAI API error:", error);
    return res.status(500).json({ error: "Failed to generate content" });
  }
};

export default handler;
