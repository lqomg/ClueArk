/** Parse model JSON (optional ```json fence or thinking tags) */
export function parseJsonContent(text: string): unknown {
  let t = text.trim();
  t = t.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/im.exec(t);
  if (fence) t = fence[1].trim();
  return JSON.parse(t) as unknown;
}
