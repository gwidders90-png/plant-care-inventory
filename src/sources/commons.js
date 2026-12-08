// Wikimedia Commons: freely licensed images with author and licence. Free, no key.
import { stripHtml } from './http.js';

const API = 'https://commons.wikimedia.org/w/api.php';

export const commons = {
  id: 'commons',
  name: 'Wikimedia Commons',
  kinds: ['images'],
  enabled: () => true,

  async searchImages(q, { fetchJson }) {
    const params = new URLSearchParams({
      action: 'query', format: 'json', origin: '*',
      generator: 'search', gsrsearch: `filetype:bitmap ${q}`, gsrnamespace: '6', gsrlimit: '12',
      prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '640',
    });
    const data = await fetchJson(`${API}?${params}`);
    const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    return pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info) return null;
        const meta = info.extmetadata ?? {};
        const license = meta.LicenseShortName?.value;
        if (!license) return null; // only images with licence information
        return {
          source: 'Wikimedia Commons',
          url: info.thumburl ?? info.url,
          thumbUrl: info.thumburl ?? info.url,
          credit: stripHtml(meta.Artist?.value) || 'Unknown author',
          license: stripHtml(license),
          licenseUrl: meta.LicenseUrl?.value ?? null,
          sourceUrl: info.descriptionurl ?? null,
          title: (p.title ?? '').replace(/^File:/, ''),
        };
      })
      .filter(Boolean);
  },
};
