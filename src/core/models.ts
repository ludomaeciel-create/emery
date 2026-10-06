// The chat models Emery offers, per provider. The Settings window and the
// model chip in the chat both read this list. Any other model name can still
// be typed in Settings.

export type Provider = "gemini" | "anthropic" | "openai";

export const PROVIDERS: { id: Provider; name: string; keyName: string }[] = [
  { id: "gemini", name: "Google", keyName: "gemini-api-key" },
  { id: "anthropic", name: "Anthropic", keyName: "anthropic-api-key" },
  { id: "openai", name: "OpenAI", keyName: "openai-api-key" },
];

export const MODELS: Record<Provider, [id: string, label: string][]> = {
  gemini: [
    ["gemini-flash-latest", "Gemini Flash"],
    ["gemini-flash-lite-latest", "Gemini Flash-Lite"],
    ["gemini-pro-latest", "Gemini Pro"],
  ],
  anthropic: [
    ["claude-opus-5", "Claude Opus 5"],
    ["claude-sonnet-5", "Claude Sonnet 5"],
    ["claude-haiku-4-5", "Claude Haiku 4.5"],
  ],
  openai: [
    ["gpt-5.5", "GPT-5.5"],
    ["gpt-5.4-mini", "GPT-5.4 mini"],
    ["gpt-5.4-nano", "GPT-5.4 nano"],
  ],
};

/** The settings field holding the chosen model for each provider. */
export const MODEL_FIELD = {
  gemini: "geminiModel",
  anthropic: "model",
  openai: "openaiModel",
} as const;
