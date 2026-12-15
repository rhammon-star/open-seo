/** AI assistants identified by the referrer domain (GA4 `sessionSource`).
 *  Google AI Overviews / AI Mode arrive as google / organic and are not here. */
export const AI_ASSISTANTS = [
  {
    name: "ChatGPT",
    patterns: ["chatgpt.com", "chat.openai.com", "openai.com"],
  },
  { name: "Gemini", patterns: ["gemini.google.com", "bard.google.com"] },
  { name: "Perplexity", patterns: ["perplexity"] },
  { name: "Copilot", patterns: ["copilot.microsoft.com", "copilot.com"] },
  { name: "Claude", patterns: ["claude.ai"] },
  { name: "DeepSeek", patterns: ["deepseek"] },
  { name: "Meta AI", patterns: ["meta.ai"] },
  { name: "Grok", patterns: ["grok.com", "x.ai"] },
  { name: "You.com", patterns: ["you.com"] },
  { name: "Phind", patterns: ["phind.com"] },
] as const;

/** Returns the assistant for a session source, or null when it is not AI. */
export function assistantForSource(source: string): string | null {
  const value = source.toLowerCase();
  for (const assistant of AI_ASSISTANTS) {
    if (assistant.patterns.some((pattern) => value.includes(pattern))) {
      return assistant.name;
    }
  }
  return null;
}

/** RE2 pattern (partial match) that selects every known AI source in GA4. */
export const AI_SOURCE_REGEX = AI_ASSISTANTS.flatMap((a) => a.patterns)
  .map((pattern) => pattern.replaceAll(".", "\\."))
  .join("|");
