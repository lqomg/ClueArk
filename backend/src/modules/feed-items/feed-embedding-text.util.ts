const MAX_TITLE_CHARS = 512;
const MAX_SUMMARY_CHARS = 4096;
const MAX_EMBEDDING_CHARS = 4608;

function normalizeText(value: unknown, maxChars: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

export function buildFeedItemEmbeddingText(input: {
  title?: unknown;
  summary?: unknown;
  social?: { authoredText?: unknown } | null;
}): string {
  const title = normalizeText(input.title, MAX_TITLE_CHARS);
  const authoredText = normalizeText(input.social?.authoredText, MAX_SUMMARY_CHARS);
  const summary = authoredText || normalizeText(input.summary, MAX_SUMMARY_CHARS);

  if (!summary || summary.toLocaleLowerCase() === title.toLocaleLowerCase()) {
    return title;
  }
  if (!title) return summary.slice(0, MAX_EMBEDDING_CHARS);

  return `${title}\n${summary}`.slice(0, MAX_EMBEDDING_CHARS);
}
