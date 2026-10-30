// Visits that come from AI assistants (ChatGPT, Perplexity, Copilot, Gemini…), for Analytics.
// Detected from the referrer host, or from ?utm_source=… which ChatGPT and others add to the
// links they show (many of them send no referrer).
// To add an assistant: add its domains to AI_ASSISTANTS.

export const AI_ASSISTANTS = [
  { name: 'ChatGPT', domains: ['chatgpt.com', 'chat.openai.com', 'openai.com'] },
  { name: 'Perplexity', domains: ['perplexity.ai'] },
  { name: 'Copilot', domains: ['copilot.microsoft.com', 'copilot.cloud.microsoft', 'copilot.com'] },
  { name: 'Gemini', domains: ['gemini.google.com', 'bard.google.com'] },
  { name: 'Claude', domains: ['claude.ai'] },
  { name: 'Meta AI', domains: ['meta.ai'] },
  { name: 'Grok', domains: ['grok.com'] },
  { name: 'DeepSeek', domains: ['deepseek.com'] },
  { name: 'Mistral', domains: ['chat.mistral.ai'] },
  { name: 'You.com', domains: ['you.com'] },
  { name: 'Phind', domains: ['phind.com'] },
  { name: 'Poe', domains: ['poe.com'] },
];

/** "ChatGPT", "Perplexity"… for a referrer host (or URL), or ''. */
export function aiAssistantOf(host) {
  let h = String(host || '').toLowerCase().trim();
  try { if (h.includes('/')) h = new URL(h).hostname; } catch { return ''; }
  h = h.replace(/^www\./, '');
  if (!h) return '';
  return AI_ASSISTANTS.find((a) => a.domains.some((d) => h === d || h.endsWith(`.${d}`)))?.name || '';
}

/**
 * Referrer to record for a visit: the browser's, or one made from ?utm_source when an AI
 * assistant sent the visitor without a referrer ("chatgpt.com", "perplexity"…).
 */
export function visitReferrer(referrer, utmSource) {
  if (referrer) return referrer;
  const u = String(utmSource || '').toLowerCase().trim();
  if (!/^[a-z0-9.-]{2,60}$/.test(u)) return '';
  const byName = AI_ASSISTANTS.find((a) => a.name.toLowerCase().replace(/[^a-z]/g, '') === u.replace(/[^a-z]/g, ''));
  const host = byName ? byName.domains[0] : u;
  return aiAssistantOf(host) ? `https://${host}/` : '';
}
