// Small fetch wrapper for external sources: timeout, identifying User-Agent, JSON parsing.
// Only plant search terms are ever sent (constitution Principle IV).

export const USER_AGENT = 'PlantCareInventory/1.0 (self-hosted personal garden app)';

export class SourceError extends Error {}

export function makeFetchJson(fetchImpl = globalThis.fetch) {
  return async function fetchJson(url, { timeoutMs = 8000, headers = {} } = {}) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new SourceError(err?.name === 'TimeoutError' ? 'timed out' : 'could not be reached');
    }
    if (!res.ok) throw new SourceError(`responded with HTTP ${res.status}`);
    try {
      return await res.json();
    } catch {
      throw new SourceError('returned an unreadable response');
    }
  };
}

/** Strip HTML tags/entities from text supplied by external sources. */
export function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(text, max = 1200) {
  if (!text || text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastStop = cut.lastIndexOf('. ');
  return (lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : cut) + ' …';
}
